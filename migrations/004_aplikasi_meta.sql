-- App ID dan App Secret Meta, diisi dari halaman Pengaturan.
create table aplikasi_meta (
  id int primary key default 1 check (id = 1),
  app_id text not null,
  nama text not null,
  secret_enc text not null,
  diubah_pada timestamptz not null default now()
);
-- Ditutup dari Data API Supabase, sama seperti tabel lain.
alter table aplikasi_meta enable row level security;
do $$
declare r text;
begin
  foreach r in array array['anon', 'authenticated'] loop
    if exists (select 1 from pg_roles where rolname = r) then
      execute format('revoke all on table aplikasi_meta from %I', r);
    end if;
  end loop;
end $$;
