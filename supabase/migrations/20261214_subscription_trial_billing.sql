-- ============================================================================
-- STOCKO SAAS SUBSCRIPTION, 14-DAY FREE TRIAL (FITUR PRO), MONTHLY/YEARLY
-- BILLING, & HARD-LOCK EXPIRY GUARD (SERVER TIME)
-- Jalankan di Supabase Dashboard -> SQL Editor -> New Query
-- 100% aman & idempotent (boleh dijalankan ulang).
-- ============================================================================

-- 1. Tabel status langganan per perusahaan (`company_subscriptions`)
CREATE TABLE IF NOT EXISTS public.company_subscriptions (
  company_id text PRIMARY KEY,
  plan_id text NOT NULL DEFAULT 'pro'
    CHECK (plan_id IN ('starter', 'pro', 'enterprise')),
  preferred_plan_id text NOT NULL DEFAULT 'pro'
    CHECK (preferred_plan_id IN ('starter', 'pro', 'enterprise')),
  billing_cycle text NOT NULL DEFAULT 'monthly'
    CHECK (billing_cycle IN ('monthly', 'yearly')),
  status text NOT NULL DEFAULT 'trialing'
    CHECK (status IN ('trialing', 'active', 'expired')),
  trial_started_at timestamptz NOT NULL DEFAULT now(),
  trial_ends_at timestamptz NOT NULL DEFAULT (now() + interval '14 days'),
  current_period_start timestamptz NOT NULL DEFAULT now(),
  current_period_end timestamptz NOT NULL DEFAULT (now() + interval '14 days'),
  payment_method text NOT NULL DEFAULT 'qris',
  last_paid_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_company_subscriptions_status_end
  ON public.company_subscriptions (status, current_period_end);

-- 2. Tabel riwayat tagihan / invoice berlangganan (`subscription_invoices`)
--    Struktur siap integrasi langsung dengan Midtrans / Xendit / Duitku di fase berikutnya
CREATE TABLE IF NOT EXISTS public.subscription_invoices (
  id text PRIMARY KEY,
  company_id text NOT NULL REFERENCES public.company_subscriptions(company_id) ON DELETE CASCADE,
  plan_id text NOT NULL CHECK (plan_id IN ('starter', 'pro', 'enterprise')),
  billing_cycle text NOT NULL CHECK (billing_cycle IN ('monthly', 'yearly')),
  amount numeric NOT NULL DEFAULT 0 CHECK (amount >= 0),
  payment_method text NOT NULL DEFAULT 'qris',
  payment_provider text NOT NULL DEFAULT 'manual_qris',
  payment_reference text DEFAULT '',
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'waiting_verification', 'paid', 'cancelled')),
  period_days integer NOT NULL DEFAULT 30,
  paid_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Pastikan constraint status pada instalasi eksisting mengizinkan 'waiting_verification'
ALTER TABLE public.subscription_invoices
  DROP CONSTRAINT IF EXISTS subscription_invoices_status_check;
ALTER TABLE public.subscription_invoices
  ADD CONSTRAINT subscription_invoices_status_check
  CHECK (status IN ('pending', 'waiting_verification', 'paid', 'cancelled'));

CREATE INDEX IF NOT EXISTS idx_subscription_invoices_company
  ON public.subscription_invoices (company_id, created_at DESC);

-- 3. RLS Ketat: user hanya boleh BACA langganan & invoice perusahaannya sendiri.
--    Semua perubahan (buat trial, buat invoice, konfirmasi bayar) wajib lewat RPC SECURITY DEFINER
--    agar tanggal masa aktif tidak dapat dimanipulasi dari browser.
ALTER TABLE public.company_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscription_invoices ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Company read own subscription" ON public.company_subscriptions;
CREATE POLICY "Company read own subscription" ON public.company_subscriptions
  FOR SELECT TO authenticated
  USING (company_subscriptions.company_id = public.get_my_company_id());

DROP POLICY IF EXISTS "Company read own invoices" ON public.subscription_invoices;
CREATE POLICY "Company read own invoices" ON public.subscription_invoices
  FOR SELECT TO authenticated
  USING (subscription_invoices.company_id = public.get_my_company_id());

-- 4. RPC: Ambil atau inisialisasi otomatis Uji Coba Gratis 14 Hari (Fitur Pro)
--    Menghitung status & sisa hari langsung dari waktu server Postgres (`now()`).
CREATE OR REPLACE FUNCTION public.get_or_init_my_subscription(
  p_preferred_plan text DEFAULT 'pro',
  p_billing_cycle text DEFAULT 'monthly',
  p_payment_method text DEFAULT 'qris'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_company_id text := public.get_my_company_id();
  v_preferred text := CASE
    WHEN lower(COALESCE(p_preferred_plan, 'pro')) IN ('starter', 'pro', 'enterprise')
      THEN lower(p_preferred_plan)
    ELSE 'pro'
  END;
  v_trial_plan text := CASE
    WHEN v_preferred = 'enterprise' THEN 'enterprise'
    ELSE 'pro'
  END;
  v_cycle text := CASE
    WHEN lower(COALESCE(p_billing_cycle, 'monthly')) = 'yearly' THEN 'yearly'
    ELSE 'monthly'
  END;
  v_method text := COALESCE(NULLIF(trim(p_payment_method), ''), 'qris');
  v_sub public.company_subscriptions%ROWTYPE;
  v_now timestamptz := now();
  v_is_locked boolean := false;
  v_days_remaining integer := 0;
  v_invoices jsonb := '[]'::jsonb;
BEGIN
  IF auth.uid() IS NULL OR v_company_id IS NULL OR v_company_id = '' THEN
    RAISE EXCEPTION 'Unauthorized: login diperlukan.';
  END IF;

  INSERT INTO public.company_subscriptions (
    company_id,
    plan_id,
    preferred_plan_id,
    billing_cycle,
    status,
    trial_started_at,
    trial_ends_at,
    current_period_start,
    current_period_end,
    payment_method
  )
  VALUES (
    v_company_id,
    v_trial_plan,
    v_preferred,
    v_cycle,
    'trialing',
    v_now,
    v_now + interval '14 days',
    v_now,
    v_now + interval '14 days',
    v_method
  )
  ON CONFLICT (company_id) DO NOTHING;

  SELECT * INTO v_sub
  FROM public.company_subscriptions
  WHERE company_id = v_company_id;

  -- Kunci otomatis jika melewati batas masa aktif (`current_period_end`)
  IF v_now > v_sub.current_period_end THEN
    v_is_locked := true;
    v_days_remaining := 0;
    IF v_sub.status <> 'expired' THEN
      UPDATE public.company_subscriptions
      SET status = 'expired', updated_at = v_now
      WHERE company_id = v_company_id
      RETURNING * INTO v_sub;
    END IF;
  ELSE
    v_is_locked := false;
    v_days_remaining := GREATEST(0, ceil(extract(epoch FROM (v_sub.current_period_end - v_now)) / 86400.0)::integer);
  END IF;

  SELECT COALESCE(jsonb_agg(to_jsonb(inv) ORDER BY inv.created_at DESC), '[]'::jsonb)
  INTO v_invoices
  FROM (
    SELECT *
    FROM public.subscription_invoices
    WHERE company_id = v_company_id
    ORDER BY created_at DESC
    LIMIT 20
  ) inv;

  RETURN jsonb_build_object(
    'subscription', to_jsonb(v_sub),
    'server_now', v_now,
    'is_locked', v_is_locked,
    'days_remaining', v_days_remaining,
    'invoices', v_invoices
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_or_init_my_subscription(text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_or_init_my_subscription(text, text, text) TO authenticated;

-- 5. RPC: Buat Invoice Perpanjangan / Upgrade Paket (Bulanan / Tahunan) — Khusus Superadmin
CREATE OR REPLACE FUNCTION public.create_subscription_invoice(
  p_plan_id text,
  p_billing_cycle text DEFAULT 'monthly',
  p_payment_method text DEFAULT 'qris'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_company_id text := public.get_my_company_id();
  v_role text;
  v_plan text := lower(COALESCE(p_plan_id, 'pro'));
  v_cycle text := CASE WHEN lower(COALESCE(p_billing_cycle, 'monthly')) = 'yearly' THEN 'yearly' ELSE 'monthly' END;
  v_method text := COALESCE(NULLIF(trim(p_payment_method), ''), 'qris');
  v_amount numeric;
  v_days integer;
  v_inv_id text;
  v_inv public.subscription_invoices%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: login diperlukan.';
  END IF;

  SELECT COALESCE(ctx.role, 'superadmin') INTO v_role
  FROM public.get_my_staff_context() ctx
  LIMIT 1;

  IF lower(COALESCE(v_role, 'superadmin')) <> 'superadmin' THEN
    RAISE EXCEPTION 'Forbidden: hanya Admin/Owner yang dapat mengelola langganan.';
  END IF;

  IF v_plan NOT IN ('starter', 'pro', 'enterprise') THEN
    RAISE EXCEPTION 'Paket tidak valid.';
  END IF;

  -- Pastikan baris subscription sudah ada
  PERFORM public.get_or_init_my_subscription(v_plan, v_cycle, v_method);

  -- Harga dihitung di server (tidak bisa dimanipulasi dari client)
  v_amount := CASE
    WHEN v_plan = 'starter' AND v_cycle = 'yearly' THEN 758400
    WHEN v_plan = 'starter' THEN 79000
    WHEN v_plan = 'pro' AND v_cycle = 'yearly' THEN 1910400
    WHEN v_plan = 'pro' THEN 199000
    WHEN v_plan = 'enterprise' AND v_cycle = 'yearly' THEN 3350400
    ELSE 349000
  END;

  v_days := CASE WHEN v_cycle = 'yearly' THEN 365 ELSE 30 END;
  v_inv_id := 'INV-' || to_char(now(), 'YYYYMMDD') || '-' || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 6));

  INSERT INTO public.subscription_invoices (
    id,
    company_id,
    plan_id,
    billing_cycle,
    amount,
    payment_method,
    payment_provider,
    status,
    period_days
  )
  VALUES (
    v_inv_id,
    v_company_id,
    v_plan,
    v_cycle,
    v_amount,
    v_method,
    'manual_qris',
    'pending',
    v_days
  )
  RETURNING * INTO v_inv;

  RETURN to_jsonb(v_inv);
END;
$$;

REVOKE ALL ON FUNCTION public.create_subscription_invoice(text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_subscription_invoice(text, text, text) TO authenticated;

-- 6. RPC Customer: Kirim konfirmasi sudah bayar (status -> 'waiting_verification')
--    PENTING: Tidak langsung membuka/memperpanjang akses akun! Hanya Tim Admin STOCKO
--    yang dapat menyetujui setelah mengecek mutasi rekening/QRIS.
CREATE OR REPLACE FUNCTION public.submit_subscription_payment_confirmation(
  p_invoice_id text,
  p_payment_reference text DEFAULT ''
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_company_id text := public.get_my_company_id();
  v_role text;
  v_inv public.subscription_invoices%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: login diperlukan.';
  END IF;

  SELECT COALESCE(ctx.role, 'superadmin') INTO v_role
  FROM public.get_my_staff_context() ctx
  LIMIT 1;

  IF lower(COALESCE(v_role, 'superadmin')) <> 'superadmin' THEN
    RAISE EXCEPTION 'Forbidden: hanya Admin/Owner usaha yang dapat mengirim konfirmasi pembayaran.';
  END IF;

  SELECT * INTO v_inv
  FROM public.subscription_invoices
  WHERE id = p_invoice_id
    AND company_id = v_company_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invoice tidak ditemukan.';
  END IF;

  IF v_inv.status <> 'paid' THEN
    UPDATE public.subscription_invoices
    SET
      status = 'waiting_verification',
      payment_reference = COALESCE(
        NULLIF(trim(p_payment_reference), ''),
        NULLIF(trim(v_inv.payment_reference), ''),
        'MENUNGGU-VERIFIKASI'
      )
    WHERE id = v_inv.id;
  END IF;

  RETURN public.get_or_init_my_subscription(v_inv.plan_id, v_inv.billing_cycle, v_inv.payment_method);
END;
$$;

REVOKE ALL ON FUNCTION public.submit_subscription_payment_confirmation(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_subscription_payment_confirmation(text, text) TO authenticated;

-- 7. RPC KHUSUS ADMIN STOCKO (Supabase SQL Editor / service_role ONLY — TIDAK BISA DIPANGGIL CUSTOMER!)
--    Cara pakai setelah cek mutasi uang masuk:
--      SELECT public.approve_subscription_invoice_by_stocko_admin('INV-20261214-XXXXXX');
CREATE OR REPLACE FUNCTION public.approve_subscription_invoice_by_stocko_admin(
  p_invoice_id text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now timestamptz := now();
  v_inv public.subscription_invoices%ROWTYPE;
  v_sub public.company_subscriptions%ROWTYPE;
  v_base_start timestamptz;
  v_next_end timestamptz;
BEGIN
  SELECT * INTO v_inv
  FROM public.subscription_invoices
  WHERE id = p_invoice_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invoice % tidak ditemukan.', p_invoice_id;
  END IF;

  IF v_inv.status = 'paid' THEN
    RETURN jsonb_build_object(
      'success', true,
      'already_paid', true,
      'invoice_id', v_inv.id,
      'company_id', v_inv.company_id
    );
  END IF;

  UPDATE public.subscription_invoices
  SET
    status = 'paid',
    paid_at = v_now
  WHERE id = v_inv.id;

  SELECT * INTO v_sub
  FROM public.company_subscriptions
  WHERE company_id = v_inv.company_id;

  v_base_start := CASE
    WHEN v_sub.status = 'active' AND v_sub.current_period_end > v_now THEN v_sub.current_period_end
    ELSE v_now
  END;

  v_next_end := v_base_start + make_interval(days => COALESCE(v_inv.period_days, 30));

  UPDATE public.company_subscriptions
  SET
    plan_id = v_inv.plan_id,
    preferred_plan_id = v_inv.plan_id,
    billing_cycle = v_inv.billing_cycle,
    status = 'active',
    current_period_start = v_now,
    current_period_end = v_next_end,
    payment_method = v_inv.payment_method,
    last_paid_at = v_now,
    updated_at = v_now
  WHERE company_id = v_inv.company_id
  RETURNING * INTO v_sub;

  RETURN jsonb_build_object(
    'success', true,
    'invoice_id', v_inv.id,
    'company_id', v_inv.company_id,
    'plan_id', v_sub.plan_id,
    'billing_cycle', v_sub.billing_cycle,
    'active_until', v_sub.current_period_end
  );
END;
$$;

REVOKE ALL ON FUNCTION public.approve_subscription_invoice_by_stocko_admin(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.approve_subscription_invoice_by_stocko_admin(text) FROM anon;
REVOKE ALL ON FUNCTION public.approve_subscription_invoice_by_stocko_admin(text) FROM authenticated;

-- Cabut akses fungsi lama confirm_subscription_invoice_payment dari customer (mencegah aktivasi mandiri)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_proc WHERE proname = 'confirm_subscription_invoice_payment'
  ) THEN
    REVOKE ALL ON FUNCTION public.confirm_subscription_invoice_payment(text, text) FROM PUBLIC;
    REVOKE ALL ON FUNCTION public.confirm_subscription_invoice_payment(text, text) FROM anon;
    REVOKE ALL ON FUNCTION public.confirm_subscription_invoice_payment(text, text) FROM authenticated;
  END IF;
END $$;
