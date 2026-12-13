-- ============================================================================
-- STOCKO ADMIN RESET / UPDATE EMPLOYEE PASSWORD RPC
-- Jalankan di Supabase Dashboard -> SQL Editor -> New Query
-- Mengizinkan Superadmin mengubah kata sandi karyawan pada company_id yang sama
-- langsung pada auth.users tanpa mengekspos service_role key ke frontend.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

CREATE OR REPLACE FUNCTION public.admin_update_employee_password(
  target_user_id uuid,
  new_password text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, extensions
AS $$
DECLARE
  caller_id uuid := auth.uid();
  caller_role text;
  caller_company text;
  target_role text;
  target_company text;
BEGIN
  IF caller_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: login diperlukan.';
  END IF;

  IF new_password IS NULL OR length(trim(new_password)) < 6 THEN
    RAISE EXCEPTION 'Kata sandi baru minimal 6 karakter.';
  END IF;

  -- Cek peran & company_id pemanggil dari public.user_roles (bukan dari JWT user_metadata)
  SELECT ur.role, COALESCE(NULLIF(ur.company_id, ''), caller_id::text)
  INTO caller_role, caller_company
  FROM public.user_roles ur
  WHERE ur.id = caller_id
  LIMIT 1;

  IF lower(COALESCE(caller_role, '')) <> 'superadmin' THEN
    RAISE EXCEPTION 'Forbidden: hanya Admin (superadmin) yang dapat mengubah kata sandi karyawan.';
  END IF;

  -- Cek target karyawan
  SELECT ur.role, COALESCE(NULLIF(ur.company_id, ''), '')
  INTO target_role, target_company
  FROM public.user_roles ur
  WHERE ur.id = target_user_id
  LIMIT 1;

  IF target_role IS NULL THEN
    RAISE EXCEPTION 'Karyawan tidak ditemukan.';
  END IF;

  IF lower(target_role) = 'superadmin' THEN
    RAISE EXCEPTION 'Kata sandi akun Superadmin tidak dapat diubah melalui fungsi ini.';
  END IF;

  IF target_company <> '' AND caller_company <> '' AND target_company <> caller_company THEN
    RAISE EXCEPTION 'Forbidden: karyawan bukan bagian dari perusahaan Anda.';
  END IF;

  UPDATE auth.users
  SET
    encrypted_password = extensions.crypt(new_password, extensions.gen_salt('bf')),
    updated_at = now()
  WHERE id = target_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Akun autentikasi karyawan tidak ditemukan.';
  END IF;

  RETURN jsonb_build_object('success', true, 'user_id', target_user_id);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_update_employee_password(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_update_employee_password(uuid, text) TO authenticated;
