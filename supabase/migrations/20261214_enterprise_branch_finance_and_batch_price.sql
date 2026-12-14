-- ============================================================================
-- STOCKO FULL-SYSTEM DATABASE SYNC, ENTERPRISE BRANCH FINANCE, FEFO BATCH PRICE,
-- & MULTI-TENANT RLS HARDENING
-- Jalankan di Supabase Dashboard -> SQL Editor -> New Query
-- 100% aman untuk data eksisting & idempotent (boleh dijalankan ulang).
-- Prasyarat urutan: jalankan setelah 20261212_multi_warehouse_enterprise.sql
-- dan 20261213_multi_tenant_rls_hardening.sql.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 0. Pastikan helper multi-tenant tersedia (idempotent)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_my_company_id()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT COALESCE(
    (SELECT ctx.company_id FROM public.get_my_staff_context() ctx LIMIT 1),
    (SELECT NULLIF(au.raw_user_meta_data ->> 'company_id', '') FROM auth.users au WHERE au.id = auth.uid() LIMIT 1),
    auth.uid()::text
  );
$$;

CREATE OR REPLACE FUNCTION public.auto_assign_company_id()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.company_id IS NULL OR NEW.company_id = '' THEN
    NEW.company_id := public.get_my_company_id();
  END IF;
  RETURN NEW;
END;
$$;

-- ----------------------------------------------------------------------------
-- 1. Pastikan kolom stok `ingredients` mendukung angka desimal (BOM F&B)
--    dan kolom harga/tanggal/multi-tenant lengkap
-- ----------------------------------------------------------------------------
ALTER TABLE public.ingredients
  ADD COLUMN IF NOT EXISTS company_id text,
  ADD COLUMN IF NOT EXISTS unit_price numeric DEFAULT 0,
  ADD COLUMN IF NOT EXISTS min_stock_threshold numeric,
  ADD COLUMN IF NOT EXISTS initial_purchase_price numeric DEFAULT 0,
  ADD COLUMN IF NOT EXISTS current_market_price numeric DEFAULT 0,
  ADD COLUMN IF NOT EXISTS entry_date date,
  ADD COLUMN IF NOT EXISTS expiry_date date;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'ingredients' AND column_name = 'stock'
      AND data_type IN ('integer', 'smallint', 'bigint')
  ) THEN
    ALTER TABLE public.ingredients ALTER COLUMN stock TYPE numeric USING stock::numeric;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'ingredients' AND column_name = 'min_limit'
      AND data_type IN ('integer', 'smallint', 'bigint')
  ) THEN
    ALTER TABLE public.ingredients ALTER COLUMN min_limit TYPE numeric USING min_limit::numeric;
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 2. Pastikan kolom Ritel & multi-tenant pada `products` & `merchant_settings`
-- ----------------------------------------------------------------------------
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS company_id text,
  ADD COLUMN IF NOT EXISTS sku text,
  ADD COLUMN IF NOT EXISTS unit text DEFAULT 'pcs',
  ADD COLUMN IF NOT EXISTS variant_label text,
  ADD COLUMN IF NOT EXISTS purchase_price numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS stock numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS min_stock_threshold numeric NOT NULL DEFAULT 5,
  ADD COLUMN IF NOT EXISTS product_mode text NOT NULL DEFAULT 'fnb';

DO $$
BEGIN
  IF to_regclass('public.merchant_settings') IS NOT NULL THEN
    ALTER TABLE public.merchant_settings
      ADD COLUMN IF NOT EXISTS business_type text NOT NULL DEFAULT 'fnb',
      ADD COLUMN IF NOT EXISTS fnb_service_mode text NOT NULL DEFAULT 'dine_in_take_away';
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 3. Tambah kolom cabang (`outlet_name` & `location_id`) pada `transactions`
--    agar Laporan Penjualan & Analisis Untung per cabang Enterprise tersimpan di cloud
-- ----------------------------------------------------------------------------
ALTER TABLE public.transactions
  ADD COLUMN IF NOT EXISTS company_id text,
  ADD COLUMN IF NOT EXISTS outlet_name text,
  ADD COLUMN IF NOT EXISTS location_id text;

CREATE INDEX IF NOT EXISTS idx_transactions_company_location
  ON public.transactions (company_id, location_id, created_at DESC);

-- ----------------------------------------------------------------------------
-- 4. Perbaikan tabel `expenses`: tambah `location_id`, trigger `company_id`,
--    & tutup sisa policy terbuka lama dari migrasi 20261130
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  IF to_regclass('public.expenses') IS NOT NULL THEN
    ALTER TABLE public.expenses
      ADD COLUMN IF NOT EXISTS company_id text,
      ADD COLUMN IF NOT EXISTS location_id text;

    CREATE INDEX IF NOT EXISTS idx_expenses_company_location
      ON public.expenses (company_id, location_id, tanggal DESC);

    DROP TRIGGER IF EXISTS trg_expenses_auto_company ON public.expenses;
    CREATE TRIGGER trg_expenses_auto_company
      BEFORE INSERT ON public.expenses
      FOR EACH ROW EXECUTE FUNCTION public.auto_assign_company_id();

    ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;

    DROP POLICY IF EXISTS "Allow read expenses" ON public.expenses;
    DROP POLICY IF EXISTS "Allow insert expenses" ON public.expenses;
    DROP POLICY IF EXISTS "Allow update expenses" ON public.expenses;
    DROP POLICY IF EXISTS "Allow delete expenses" ON public.expenses;
    DROP POLICY IF EXISTS "Allow all expenses" ON public.expenses;
    DROP POLICY IF EXISTS "Tenant scoped expenses" ON public.expenses;
    DROP POLICY IF EXISTS "Company isolated expenses" ON public.expenses;

    CREATE POLICY "Company isolated expenses" ON public.expenses
      FOR ALL TO authenticated
      USING (expenses.company_id = public.get_my_company_id())
      WITH CHECK (expenses.company_id = public.get_my_company_id());
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 5. Tutup celah policy lama `"Allow all access orders"` pada tabel `orders`
--    (di migrasi 20261213 sebelumnya salah nama drop "Allow all orders")
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  IF to_regclass('public.orders') IS NOT NULL THEN
    ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS "Allow all access orders" ON public.orders;
    DROP POLICY IF EXISTS "Allow all orders" ON public.orders;
    DROP POLICY IF EXISTS "Company isolated orders" ON public.orders;

    CREATE POLICY "Company isolated orders" ON public.orders
      FOR ALL TO authenticated
      USING (orders.company_id = public.get_my_company_id())
      WITH CHECK (orders.company_id = public.get_my_company_id());
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 6. Perbaikan tabel `ingredient_batches`: tambah `purchase_price` per batch
--    FEFO & isolasi multi-tenant `company_id`
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  IF to_regclass('public.ingredient_batches') IS NOT NULL THEN
    ALTER TABLE public.ingredient_batches
      ADD COLUMN IF NOT EXISTS purchase_price numeric NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS company_id text;

    -- Backfill company_id & purchase_price dari tabel ingredients
    UPDATE public.ingredient_batches b
    SET
      company_id = COALESCE(NULLIF(b.company_id, ''), i.company_id),
      purchase_price = CASE
        WHEN COALESCE(b.purchase_price, 0) > 0 THEN b.purchase_price
        ELSE COALESCE(NULLIF(i.initial_purchase_price, 0), NULLIF(i.current_market_price, 0), i.unit_price, 0)
      END
    FROM public.ingredients i
    WHERE i.id::text = b.ingredient_id;

    CREATE INDEX IF NOT EXISTS idx_ingredient_batches_company_fefo
      ON public.ingredient_batches (company_id, ingredient_id, expiry_date ASC NULLS LAST, created_at ASC);

    DROP TRIGGER IF EXISTS trg_ingredient_batches_auto_company ON public.ingredient_batches;
    CREATE TRIGGER trg_ingredient_batches_auto_company
      BEFORE INSERT ON public.ingredient_batches
      FOR EACH ROW EXECUTE FUNCTION public.auto_assign_company_id();

    ALTER TABLE public.ingredient_batches ENABLE ROW LEVEL SECURITY;

    DROP POLICY IF EXISTS "Allow read ingredient_batches" ON public.ingredient_batches;
    DROP POLICY IF EXISTS "Allow manage ingredient_batches" ON public.ingredient_batches;
    DROP POLICY IF EXISTS "Company isolated ingredient_batches" ON public.ingredient_batches;

    CREATE POLICY "Company isolated ingredient_batches" ON public.ingredient_batches
      FOR ALL TO authenticated
      USING (ingredient_batches.company_id = public.get_my_company_id())
      WITH CHECK (ingredient_batches.company_id = public.get_my_company_id());
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 7. Perbaikan `user_roles`: pastikan role `finance` diizinkan & tambahkan
--    policy DELETE untuk Superadmin satu perusahaan (agar hapus karyawan lancar)
--    Catatan: policy SELECT dibiarkan tetap mendukung lookup username saat login.
-- ----------------------------------------------------------------------------
ALTER TABLE public.user_roles
  ADD COLUMN IF NOT EXISTS company_id text,
  ADD COLUMN IF NOT EXISTS location_id text,
  ADD COLUMN IF NOT EXISTS location_type text,
  ADD COLUMN IF NOT EXISTS full_name text,
  ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'active',
  ADD COLUMN IF NOT EXISTS outlet_name text DEFAULT 'Cabang Utama - Makassar',
  ADD COLUMN IF NOT EXISTS deactivated_at timestamptz,
  ADD COLUMN IF NOT EXISTS deactivated_reason text;

DO $$
DECLARE
  con_rec record;
  replaced_role_check boolean := false;
BEGIN
  -- Jika ada CHECK constraint lama pada kolom role yang belum mengizinkan 'finance', perbarui
  FOR con_rec IN
    SELECT c.conname
    FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    JOIN pg_namespace n ON n.oid = t.relnamespace
    WHERE n.nspname = 'public'
      AND t.relname = 'user_roles'
      AND c.contype = 'c'
      AND pg_get_constraintdef(c.oid) ILIKE '%role%'
      AND pg_get_constraintdef(c.oid) NOT ILIKE '%location_type%'
      AND pg_get_constraintdef(c.oid) NOT ILIKE '%finance%'
  LOOP
    EXECUTE format('ALTER TABLE public.user_roles DROP CONSTRAINT IF EXISTS %I;', con_rec.conname);
    replaced_role_check := true;
  END LOOP;

  IF replaced_role_check THEN
    ALTER TABLE public.user_roles DROP CONSTRAINT IF EXISTS user_roles_role_check;
    ALTER TABLE public.user_roles
      ADD CONSTRAINT user_roles_role_check
      CHECK (lower(role) IN ('superadmin', 'kasir', 'stocker', 'finance'));
  END IF;
END $$;

ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Only superadmin same company can delete user_roles" ON public.user_roles;
CREATE POLICY "Only superadmin same company can delete user_roles" ON public.user_roles
  FOR DELETE TO authenticated
  USING (
    lower(COALESCE(user_roles.role, '')) <> 'superadmin'
    AND EXISTS (
      SELECT 1 FROM public.get_my_staff_context() ctx
      WHERE lower(ctx.role) = 'superadmin'
        AND ctx.company_id = COALESCE(NULLIF(user_roles.company_id, ''), user_roles.id::text)
    )
  );

-- ----------------------------------------------------------------------------
-- 8. Hardening Multi-Tenant (`company_id` + trigger + RLS) untuk tabel pendukung
--    (seasonal_events, audit_logs, stock_movements, employee_login_sessions,
--     ingredient_price_history, product_purchase_price_history, menu_recipes,
--     stock_logs, restock_logs, daily_sales_history)
-- ----------------------------------------------------------------------------

-- 8a. seasonal_events (izinkan baca event global company_id IS NULL, tulis terisolasi per perusahaan)
DO $$
BEGIN
  IF to_regclass('public.seasonal_events') IS NOT NULL THEN
    ALTER TABLE public.seasonal_events ADD COLUMN IF NOT EXISTS company_id text;
    CREATE INDEX IF NOT EXISTS idx_seasonal_events_company ON public.seasonal_events (company_id, start_date);

    DROP TRIGGER IF EXISTS trg_seasonal_events_auto_company ON public.seasonal_events;
    CREATE TRIGGER trg_seasonal_events_auto_company
      BEFORE INSERT ON public.seasonal_events
      FOR EACH ROW EXECUTE FUNCTION public.auto_assign_company_id();

    ALTER TABLE public.seasonal_events ENABLE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS "Allow all access seasonal_events" ON public.seasonal_events;
    DROP POLICY IF EXISTS "Company isolated seasonal_events" ON public.seasonal_events;

    CREATE POLICY "Company isolated seasonal_events" ON public.seasonal_events
      FOR ALL TO authenticated
      USING (seasonal_events.company_id = public.get_my_company_id() OR seasonal_events.company_id IS NULL)
      WITH CHECK (seasonal_events.company_id = public.get_my_company_id());
  END IF;
END $$;

-- 8b. audit_logs, stock_movements, employee_login_sessions
DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['audit_logs', 'stock_movements', 'employee_login_sessions']
  LOOP
    IF to_regclass('public.' || tbl) IS NOT NULL THEN
      EXECUTE format('ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS company_id text;', tbl);
      EXECUTE format('CREATE INDEX IF NOT EXISTS idx_%s_company_id ON public.%I (company_id);', tbl, tbl);

      EXECUTE format('DROP TRIGGER IF EXISTS trg_%s_auto_company ON public.%I;', tbl, tbl);
      EXECUTE format(
        'CREATE TRIGGER trg_%s_auto_company BEFORE INSERT ON public.%I FOR EACH ROW EXECUTE FUNCTION public.auto_assign_company_id();',
        tbl, tbl
      );

      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl);
      EXECUTE format('DROP POLICY IF EXISTS "Allow all access %s" ON public.%I;', tbl, tbl);
      EXECUTE format('DROP POLICY IF EXISTS "Company isolated %s" ON public.%I;', tbl, tbl);
      EXECUTE format(
        'CREATE POLICY "Company isolated %s" ON public.%I FOR ALL TO authenticated USING (company_id = public.get_my_company_id()) WITH CHECK (company_id = public.get_my_company_id());',
        tbl, tbl
      );
    END IF;
  END LOOP;

  -- Backfill employee_login_sessions.company_id dari user_roles
  IF to_regclass('public.employee_login_sessions') IS NOT NULL THEN
    UPDATE public.employee_login_sessions s
    SET company_id = COALESCE(NULLIF(ur.company_id, ''), ur.id::text)
    FROM public.user_roles ur
    WHERE lower(ur.email) = lower(s.email)
      AND (s.company_id IS NULL OR s.company_id = '');
  END IF;
END $$;

-- 8c. ingredient_price_history, menu_recipes, stock_logs, restock_logs, product_purchase_price_history
DO $$
DECLARE
  tbl text;
BEGIN
  -- Backfill & harden tabel relasi bahan/produk
  IF to_regclass('public.ingredient_price_history') IS NOT NULL THEN
    ALTER TABLE public.ingredient_price_history ADD COLUMN IF NOT EXISTS company_id text;
    UPDATE public.ingredient_price_history h
    SET company_id = i.company_id
    FROM public.ingredients i
    WHERE i.id::text = h.ingredient_id::text AND (h.company_id IS NULL OR h.company_id = '');

    DROP POLICY IF EXISTS "Allow read price history" ON public.ingredient_price_history;
    DROP POLICY IF EXISTS "Allow insert price history" ON public.ingredient_price_history;
  END IF;

  IF to_regclass('public.menu_recipes') IS NOT NULL THEN
    ALTER TABLE public.menu_recipes ADD COLUMN IF NOT EXISTS company_id text;
    UPDATE public.menu_recipes r
    SET company_id = p.company_id
    FROM public.products p
    WHERE p.id::text = r.product_id::text AND (r.company_id IS NULL OR r.company_id = '');

    DROP POLICY IF EXISTS "Allow manage menu recipes" ON public.menu_recipes;
  END IF;

  IF to_regclass('public.stock_logs') IS NOT NULL THEN
    ALTER TABLE public.stock_logs ADD COLUMN IF NOT EXISTS company_id text;
    UPDATE public.stock_logs l
    SET company_id = i.company_id
    FROM public.ingredients i
    WHERE i.id::text = l.ingredient_id::text AND (l.company_id IS NULL OR l.company_id = '');

    DROP POLICY IF EXISTS "Allow manage stock logs" ON public.stock_logs;
  END IF;

  IF to_regclass('public.restock_logs') IS NOT NULL THEN
    ALTER TABLE public.restock_logs ADD COLUMN IF NOT EXISTS company_id text;
    UPDATE public.restock_logs l
    SET company_id = i.company_id
    FROM public.ingredients i
    WHERE i.id::text = l.ingredient_id::text AND (l.company_id IS NULL OR l.company_id = '');
  END IF;

  IF to_regclass('public.product_purchase_price_history') IS NOT NULL THEN
    ALTER TABLE public.product_purchase_price_history ADD COLUMN IF NOT EXISTS company_id text;
    UPDATE public.product_purchase_price_history h
    SET company_id = p.company_id
    FROM public.products p
    WHERE p.id::text = h.product_id::text AND (h.company_id IS NULL OR h.company_id = '');

    DROP POLICY IF EXISTS "Allow all access product_purchase_price_history" ON public.product_purchase_price_history;
  END IF;

  FOREACH tbl IN ARRAY ARRAY[
    'ingredient_price_history',
    'menu_recipes',
    'stock_logs',
    'restock_logs',
    'product_purchase_price_history'
  ]
  LOOP
    IF to_regclass('public.' || tbl) IS NOT NULL THEN
      EXECUTE format('CREATE INDEX IF NOT EXISTS idx_%s_company_id ON public.%I (company_id);', tbl, tbl);
      EXECUTE format('DROP TRIGGER IF EXISTS trg_%s_auto_company ON public.%I;', tbl, tbl);
      EXECUTE format(
        'CREATE TRIGGER trg_%s_auto_company BEFORE INSERT ON public.%I FOR EACH ROW EXECUTE FUNCTION public.auto_assign_company_id();',
        tbl, tbl
      );
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl);
      EXECUTE format('DROP POLICY IF EXISTS "Company isolated %s" ON public.%I;', tbl, tbl);
      EXECUTE format(
        'CREATE POLICY "Company isolated %s" ON public.%I FOR ALL TO authenticated USING (company_id = public.get_my_company_id()) WITH CHECK (company_id = public.get_my_company_id());',
        tbl, tbl
      );
    END IF;
  END LOOP;
END $$;

-- 8d. daily_sales_history: cegah tabrakan UNIQUE (sales_date, menu_id) antar perusahaan
DO $$
BEGIN
  IF to_regclass('public.daily_sales_history') IS NOT NULL THEN
    ALTER TABLE public.daily_sales_history
      ADD COLUMN IF NOT EXISTS company_id text NOT NULL DEFAULT '';

    ALTER TABLE public.daily_sales_history
      DROP CONSTRAINT IF EXISTS daily_sales_history_date_menu_unique;

    IF NOT EXISTS (
      SELECT 1 FROM pg_constraint
      WHERE conname = 'daily_sales_history_company_date_menu_unique'
    ) THEN
      ALTER TABLE public.daily_sales_history
        ADD CONSTRAINT daily_sales_history_company_date_menu_unique
        UNIQUE (company_id, sales_date, menu_id);
    END IF;

    CREATE INDEX IF NOT EXISTS idx_daily_sales_history_company_date
      ON public.daily_sales_history (company_id, sales_date DESC);

    DROP TRIGGER IF EXISTS trg_daily_sales_history_auto_company ON public.daily_sales_history;
    CREATE TRIGGER trg_daily_sales_history_auto_company
      BEFORE INSERT ON public.daily_sales_history
      FOR EACH ROW EXECUTE FUNCTION public.auto_assign_company_id();

    ALTER TABLE public.daily_sales_history ENABLE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS "Allow read daily_sales_history" ON public.daily_sales_history;
    DROP POLICY IF EXISTS "Allow manage daily_sales_history" ON public.daily_sales_history;
    DROP POLICY IF EXISTS "Company isolated daily_sales_history" ON public.daily_sales_history;

    CREATE POLICY "Company isolated daily_sales_history" ON public.daily_sales_history
      FOR ALL TO authenticated
      USING (daily_sales_history.company_id = public.get_my_company_id())
      WITH CHECK (daily_sales_history.company_id = public.get_my_company_id());
  END IF;
END $$;
