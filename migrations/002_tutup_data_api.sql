-- Supabase membuka skema public lewat Data API. Aplikasi ini hanya memakai koneksi langsung,
-- jadi semua tabelnya ditutup: RLS aktif tanpa policy, dan hak akses peran publik dicabut.
-- Tabel disebut satu per satu supaya tabel lain di proyek yang sama tidak ikut berubah.
do $$
declare t text; r text;
begin
  foreach t in array array['migrasi', 'brand', 'konten', 'draf', 'media', 'draf_media', 'riwayat', 'akun', 'percakapan', 'pesan',
    'balasan', 'sesi', 'login_gagal', 'oauth_klien', 'oauth_kode', 'oauth_token', 'detak'] loop
    continue when to_regclass(t) is null;
    execute format('alter table %I enable row level security', t);
    foreach r in array array['anon', 'authenticated'] loop
      if exists (select 1 from pg_roles where rolname = r) then
        execute format('revoke all on table %I from %I', t, r);
      end if;
    end loop;
  end loop;
end $$;
