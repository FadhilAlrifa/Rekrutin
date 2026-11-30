-- ============================================================================
-- STOCKO SMART INVENTORY & POS - TABEL PENGELUARAN (EXPENSES & CASHFLOW)
-- Jalankan query ini di Supabase Dashboard -> SQL Editor -> New Query
-- ============================================================================

-- 1. Tabel `expenses` untuk pencatatan biaya operasional, belanja stok, gaji, & utilitas
CREATE TABLE IF NOT EXISTS public.expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id text,
  tanggal date NOT NULL DEFAULT CURRENT_DATE,
  judul_pengeluaran text NOT NULL,
  kategori text NOT NULL DEFAULT 'Operasional'
    CHECK (kategori IN ('Bahan Baku', 'Operasional', 'Gaji/Upah', 'Utilitas', 'Lainnya')),
  nominal numeric NOT NULL DEFAULT 0 CHECK (nominal >= 0),
  catatan text DEFAULT '',
  outlet text DEFAULT 'Utama',
  created_by text DEFAULT 'Admin',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 2. Indeks untuk percepatan filter periode & isolasi per perusahaan (company_id)
CREATE INDEX IF NOT EXISTS idx_expenses_tanggal
  ON public.expenses (tanggal DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_expenses_company_tanggal
  ON public.expenses (company_id, tanggal DESC);

-- 3. Aktifkan Row-Level Security (RLS)
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;

-- Kebijakan akses dasar yang selaras dengan arsitektur Stocko (Admin & Staf login)
-- Catatan: filter `company_id` juga diterapkan pada layer service aplikasi per workspace.
DROP POLICY IF EXISTS "Allow read expenses" ON public.expenses;
CREATE POLICY "Allow read expenses" ON public.expenses
  FOR SELECT TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Allow insert expenses" ON public.expenses;
CREATE POLICY "Allow insert expenses" ON public.expenses
  FOR INSERT TO anon, authenticated
  WITH CHECK (true);

DROP POLICY IF EXISTS "Allow update expenses" ON public.expenses;
CREATE POLICY "Allow update expenses" ON public.expenses
  FOR UPDATE TO anon, authenticated
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "Allow delete expenses" ON public.expenses;
CREATE POLICY "Allow delete expenses" ON public.expenses
  FOR DELETE TO anon, authenticated
  USING (true);
