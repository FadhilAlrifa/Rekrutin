-- ============================================================================
-- STOCKO ENTERPRISE - LOCATION-AWARE STOCKER & MULTI-WAREHOUSE INVENTORY
-- Jalankan di Supabase Dashboard -> SQL Editor -> New Query
-- ============================================================================

-- 1. Tabel Lokasi (1 Central Warehouse + N Outlet Cabang per perusahaan)
CREATE TABLE IF NOT EXISTS public.locations (
  id text PRIMARY KEY,
  company_id text NOT NULL,
  name text NOT NULL,
  type text NOT NULL CHECK (type IN ('warehouse', 'outlet')),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Pastikan maksimal hanya ada 1 Central Warehouse per company_id
CREATE UNIQUE INDEX IF NOT EXISTS idx_locations_one_warehouse_per_company
  ON public.locations (company_id)
  WHERE type = 'warehouse';

CREATE INDEX IF NOT EXISTS idx_locations_company
  ON public.locations (company_id, type);

-- 2. Penambahan kolom company_id & lokasi pada tabel user_roles (tetap 1 role 'stocker')
ALTER TABLE public.user_roles
  ADD COLUMN IF NOT EXISTS company_id text,
  ADD COLUMN IF NOT EXISTS location_id text,
  ADD COLUMN IF NOT EXISTS location_type text CHECK (location_type IN ('warehouse', 'outlet'));

-- Backfill company_id dari auth.users.raw_user_meta_data jika belum terisi
UPDATE public.user_roles ur
SET company_id = COALESCE(
  NULLIF(au.raw_user_meta_data ->> 'company_id', ''),
  ur.id::text
)
FROM auth.users au
WHERE au.id = ur.id
  AND (ur.company_id IS NULL OR ur.company_id = '');

-- Auto-populate company_id saat row user_roles baru dibuat oleh trigger signup
CREATE OR REPLACE FUNCTION public.sync_user_role_company_id()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  meta_company_id text;
BEGIN
  IF NEW.company_id IS NULL OR NEW.company_id = '' THEN
    SELECT NULLIF(au.raw_user_meta_data ->> 'company_id', '')
      INTO meta_company_id
    FROM auth.users au
    WHERE au.id = NEW.id;

    NEW.company_id := COALESCE(meta_company_id, NEW.id::text);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_user_role_company_id ON public.user_roles;
CREATE TRIGGER trg_sync_user_role_company_id
  BEFORE INSERT ON public.user_roles
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_user_role_company_id();

-- 3. Tabel Stok per Lokasi (Memisahkan stok Warehouse vs masing-masing Outlet)
CREATE TABLE IF NOT EXISTS public.location_stocks (
  id text PRIMARY KEY,
  company_id text NOT NULL,
  location_id text NOT NULL REFERENCES public.locations(id) ON DELETE CASCADE,
  item_type text NOT NULL CHECK (item_type IN ('ingredient', 'product')),
  item_id text NOT NULL,
  item_name text NOT NULL,
  unit text NOT NULL DEFAULT 'pcs',
  stock_qty numeric NOT NULL DEFAULT 0 CHECK (stock_qty >= 0),
  min_limit numeric NOT NULL DEFAULT 5,
  unit_cost numeric NOT NULL DEFAULT 0,
  expiry_date date,
  batches jsonb NOT NULL DEFAULT '[]'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT location_stocks_unique_item UNIQUE (location_id, item_type, item_id)
);

CREATE INDEX IF NOT EXISTS idx_location_stocks_company_loc
  ON public.location_stocks (company_id, location_id);

-- 4. Tabel Transfer Stok (Request, Push, In-Transit, Crosscheck & Discrepancy)
CREATE TABLE IF NOT EXISTS public.stock_transfers (
  id text PRIMARY KEY,
  company_id text NOT NULL,
  transfer_number text NOT NULL,
  from_location_id text NOT NULL REFERENCES public.locations(id),
  to_location_id text NOT NULL REFERENCES public.locations(id),
  from_location_name text NOT NULL,
  to_location_name text NOT NULL,
  status text NOT NULL DEFAULT 'requested'
    CHECK (status IN ('requested', 'in_transit', 'received', 'discrepancy_pending', 'discrepancy_resolved', 'cancelled')),
  requested_by text DEFAULT '',
  shipped_by text DEFAULT '',
  received_by text DEFAULT '',
  resolved_by text DEFAULT '',
  shipped_at timestamptz,
  received_at timestamptz,
  resolved_at timestamptz,
  notes text DEFAULT '',
  items jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_stock_transfers_company_status
  ON public.stock_transfers (company_id, status, created_at DESC);

-- 5. Row-Level Security (RLS) berbasis company_id & location_id
ALTER TABLE public.locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.location_stocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_transfers ENABLE ROW LEVEL SECURITY;

-- Helper aman membaca role, company_id (dari kolom DB, bukan user_metadata), & location user login
CREATE OR REPLACE FUNCTION public.get_my_staff_context()
RETURNS TABLE (role text, company_id text, location_id text, location_type text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    COALESCE(ur.role, 'superadmin')::text,
    COALESCE(NULLIF(ur.company_id, ''), auth.uid()::text)::text,
    ur.location_id::text,
    ur.location_type::text
  FROM public.user_roles ur
  WHERE ur.id = auth.uid()
  LIMIT 1;
$$;

-- Hardening RLS user_roles: hanya superadmin di perusahaan yang sama yang boleh mengubah role/lokasi staf
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow update user_roles" ON public.user_roles;
DROP POLICY IF EXISTS "Only superadmin same company can update user_roles" ON public.user_roles;
CREATE POLICY "Only superadmin same company can update user_roles" ON public.user_roles
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.get_my_staff_context() ctx
      WHERE ctx.role = 'superadmin'
        AND ctx.company_id = COALESCE(NULLIF(user_roles.company_id, ''), user_roles.id::text)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.get_my_staff_context() ctx
      WHERE ctx.role = 'superadmin'
        AND ctx.company_id = COALESCE(NULLIF(user_roles.company_id, ''), user_roles.id::text)
    )
  );

DROP POLICY IF EXISTS "Locations read own company or location" ON public.locations;
CREATE POLICY "Locations read own company or location" ON public.locations
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.get_my_staff_context() ctx
      WHERE ctx.company_id = locations.company_id
    )
  );

DROP POLICY IF EXISTS "Locations manage by superadmin" ON public.locations;
CREATE POLICY "Locations manage by superadmin" ON public.locations
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.get_my_staff_context() ctx
      WHERE ctx.company_id = locations.company_id AND ctx.role = 'superadmin'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.get_my_staff_context() ctx
      WHERE ctx.company_id = locations.company_id AND ctx.role = 'superadmin'
    )
  );

DROP POLICY IF EXISTS "Location stocks scoped read" ON public.location_stocks;
CREATE POLICY "Location stocks scoped read" ON public.location_stocks
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.get_my_staff_context() ctx
      WHERE ctx.company_id = location_stocks.company_id
        AND (ctx.role IN ('superadmin', 'finance') OR ctx.location_id = location_stocks.location_id)
    )
  );

DROP POLICY IF EXISTS "Location stocks scoped write" ON public.location_stocks;
CREATE POLICY "Location stocks scoped write" ON public.location_stocks
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.get_my_staff_context() ctx
      WHERE ctx.company_id = location_stocks.company_id
        AND (ctx.role = 'superadmin' OR ctx.location_id = location_stocks.location_id)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.get_my_staff_context() ctx
      WHERE ctx.company_id = location_stocks.company_id
        AND (ctx.role = 'superadmin' OR ctx.location_id = location_stocks.location_id)
    )
  );

DROP POLICY IF EXISTS "Stock transfers scoped read" ON public.stock_transfers;
CREATE POLICY "Stock transfers scoped read" ON public.stock_transfers
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.get_my_staff_context() ctx
      WHERE ctx.company_id = stock_transfers.company_id
        AND (
          ctx.role IN ('superadmin', 'finance')
          OR ctx.location_id = stock_transfers.from_location_id
          OR ctx.location_id = stock_transfers.to_location_id
        )
    )
  );

DROP POLICY IF EXISTS "Stock transfers scoped write" ON public.stock_transfers;
CREATE POLICY "Stock transfers scoped write" ON public.stock_transfers
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.get_my_staff_context() ctx
      WHERE ctx.company_id = stock_transfers.company_id
        AND (
          ctx.role = 'superadmin'
          OR ctx.location_id = stock_transfers.from_location_id
          OR ctx.location_id = stock_transfers.to_location_id
        )
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.get_my_staff_context() ctx
      WHERE ctx.company_id = stock_transfers.company_id
        AND (
          ctx.role = 'superadmin'
          OR ctx.location_id = stock_transfers.from_location_id
          OR ctx.location_id = stock_transfers.to_location_id
        )
    )
  );

-- 6. Hardening RLS tabel expenses agar terisolasi per company_id (bukan USING (true))
DO $$
BEGIN
  IF to_regclass('public.expenses') IS NOT NULL THEN
    DROP POLICY IF EXISTS "Allow read expenses" ON public.expenses;
    DROP POLICY IF EXISTS "Allow insert expenses" ON public.expenses;
    DROP POLICY IF EXISTS "Allow update expenses" ON public.expenses;
    DROP POLICY IF EXISTS "Allow delete expenses" ON public.expenses;
    DROP POLICY IF EXISTS "Tenant scoped expenses" ON public.expenses;

    CREATE POLICY "Tenant scoped expenses" ON public.expenses
      FOR ALL TO authenticated
      USING (
        EXISTS (
          SELECT 1 FROM public.get_my_staff_context() ctx
          WHERE ctx.company_id = expenses.company_id
        )
      )
      WITH CHECK (
        EXISTS (
          SELECT 1 FROM public.get_my_staff_context() ctx
          WHERE ctx.company_id = expenses.company_id
        )
      );
  END IF;
END $$;
