-- Angka terakhir tiap postingan per hari (WIB). Kosong berarti Meta tidak memberikannya, bukan nol.
create table statistik (
  draf_id uuid not null references draf on delete cascade,
  hari date not null,
  dilihat bigint, jangkauan bigint, suka bigint, komentar bigint, dibagikan bigint, disimpan bigint,
  diambil_pada timestamptz not null default now(),
  primary key (draf_id, hari)
);
alter table statistik enable row level security;
do $$
declare r text;
begin
  foreach r in array array['anon', 'authenticated'] loop
    if exists (select 1 from pg_roles where rolname = r) then
      execute format('revoke all on table statistik from %I', r);
    end if;
  end loop;
end $$;

alter table draf add statistik_dicek_pada timestamptz;
-- Terpisah dari akun.kesalahan: izin statistik yang kurang tidak boleh menghentikan penerbitan.
alter table akun add statistik_kesalahan text, add statistik_jeda timestamptz;
