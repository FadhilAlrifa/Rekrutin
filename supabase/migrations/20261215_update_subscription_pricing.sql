-- ============================================================================
-- STOCKO MIGRATION: UPDATE HARGA PAKET LANGGANAN (DISKON 20% TAHUNAN)
-- Standard/Starter : Rp79.000/bln  | Rp758.400/tahun  (diskon 20%)
-- Pro              : Rp199.000/bln | Rp1.910.400/tahun (diskon 20%)
-- Enterprise       : Rp349.000/bln | Rp3.350.400/tahun (diskon 20%)
-- Jalankan file ini di Supabase SQL Editor agar nominal invoice server-side sinkron.
-- ============================================================================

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
