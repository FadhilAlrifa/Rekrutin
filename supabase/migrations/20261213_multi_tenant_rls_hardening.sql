-- ============================================================================
-- STOCKO MULTI-TENANT RLS HARDENING (products, ingredients, transactions, orders, expenses)
-- Jalankan di Supabase Dashboard -> SQL Editor -> New Query
-- Aman untuk data existing: menambahkan company_id, backfill otomatis dari
-- merchant_settings, trigger auto-fill saat INSERT, lalu mengaktifkan RLS.
-- ============================================================================

-- 1. Tambah kolom company_id pada tabel inti jika belum ada
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS company_id text;
ALTER TABLE public.ingredients ADD COLUMN IF NOT EXISTS company_id text;
ALTER TABLE public.transactions ADD COLUMN IF NOT EXISTS company_id text;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS company_id text;

CREATE INDEX IF NOT EXISTS idx_products_company_id ON public.products (company_id);
CREATE INDEX IF NOT EXISTS idx_ingredients_company_id ON public.ingredients (company_id);
CREATE INDEX IF NOT EXISTS idx_transactions_company_id ON public.transactions (company_id);
CREATE INDEX IF NOT EXISTS idx_orders_company_id ON public.orders (company_id);

-- 2. Backfill company_id data existing dari manifest merchant_settings
UPDATE public.products p
SET company_id = replace(ms.id, 'workspace:', '')
FROM public.merchant_settings ms
WHERE ms.id LIKE 'workspace:%'
  AND (p.company_id IS NULL OR p.company_id = '')
  AND (ms.updated_by::jsonb -> 'productIds') ? p.id::text;

UPDATE public.ingredients i
SET company_id = replace(ms.id, 'workspace:', '')
FROM public.merchant_settings ms
WHERE ms.id LIKE 'workspace:%'
  AND (i.company_id IS NULL OR i.company_id = '')
  AND (ms.updated_by::jsonb -> 'ingredientIds') ? i.id::text;

UPDATE public.transactions t
SET company_id = replace(ms.id, 'workspace:', '')
FROM public.merchant_settings ms
WHERE ms.id LIKE 'workspace:%'
  AND (t.company_id IS NULL OR t.company_id = '')
  AND (ms.updated_by::jsonb -> 'transactionIds') ? t.id::text;

UPDATE public.orders o
SET company_id = replace(ms.id, 'workspace:', '')
FROM public.merchant_settings ms
WHERE ms.id LIKE 'workspace:%'
  AND (o.company_id IS NULL OR o.company_id = '')
  AND (ms.updated_by::jsonb -> 'orderIds') ? o.id::text;

-- Helper aman: jika user belum punya baris di user_roles, fallback ke metadata company_id lalu auth.uid()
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

-- 3. Trigger otomatis isi company_id saat INSERT dari client authenticated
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

DROP TRIGGER IF EXISTS trg_products_auto_company ON public.products;
CREATE TRIGGER trg_products_auto_company
  BEFORE INSERT ON public.products
  FOR EACH ROW EXECUTE FUNCTION public.auto_assign_company_id();

DROP TRIGGER IF EXISTS trg_ingredients_auto_company ON public.ingredients;
CREATE TRIGGER trg_ingredients_auto_company
  BEFORE INSERT ON public.ingredients
  FOR EACH ROW EXECUTE FUNCTION public.auto_assign_company_id();

DROP TRIGGER IF EXISTS trg_transactions_auto_company ON public.transactions;
CREATE TRIGGER trg_transactions_auto_company
  BEFORE INSERT ON public.transactions
  FOR EACH ROW EXECUTE FUNCTION public.auto_assign_company_id();

DROP TRIGGER IF EXISTS trg_orders_auto_company ON public.orders;
CREATE TRIGGER trg_orders_auto_company
  BEFORE INSERT ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.auto_assign_company_id();

-- 4. Aktifkan RLS ketat per company_id menggunakan public.get_my_staff_context()
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ingredients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;

-- PRODUCTS
DROP POLICY IF EXISTS "Allow all products" ON public.products;
DROP POLICY IF EXISTS "Company isolated products" ON public.products;
CREATE POLICY "Company isolated products" ON public.products
  FOR ALL TO authenticated
  USING (products.company_id = public.get_my_company_id())
  WITH CHECK (products.company_id = public.get_my_company_id());

-- INGREDIENTS
DROP POLICY IF EXISTS "Allow all ingredients" ON public.ingredients;
DROP POLICY IF EXISTS "Company isolated ingredients" ON public.ingredients;
CREATE POLICY "Company isolated ingredients" ON public.ingredients
  FOR ALL TO authenticated
  USING (ingredients.company_id = public.get_my_company_id())
  WITH CHECK (ingredients.company_id = public.get_my_company_id());

-- TRANSACTIONS
DROP POLICY IF EXISTS "Allow all transactions" ON public.transactions;
DROP POLICY IF EXISTS "Company isolated transactions" ON public.transactions;
CREATE POLICY "Company isolated transactions" ON public.transactions
  FOR ALL TO authenticated
  USING (transactions.company_id = public.get_my_company_id())
  WITH CHECK (transactions.company_id = public.get_my_company_id());

-- ORDERS
DROP POLICY IF EXISTS "Allow all orders" ON public.orders;
DROP POLICY IF EXISTS "Company isolated orders" ON public.orders;
CREATE POLICY "Company isolated orders" ON public.orders
  FOR ALL TO authenticated
  USING (orders.company_id = public.get_my_company_id())
  WITH CHECK (orders.company_id = public.get_my_company_id());

-- EXPENSES
DROP POLICY IF EXISTS "Allow all expenses" ON public.expenses;
DROP POLICY IF EXISTS "Company isolated expenses" ON public.expenses;
CREATE POLICY "Company isolated expenses" ON public.expenses
  FOR ALL TO authenticated
  USING (expenses.company_id = public.get_my_company_id())
  WITH CHECK (expenses.company_id = public.get_my_company_id());
