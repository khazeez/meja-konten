-- Persetujuan menyimpan persis isi yang disetujui, dan penerbit hanya mengirim isi yang cocok dengannya.
create table persetujuan (
  id uuid primary key default gen_random_uuid(),
  draf_id uuid not null references draf on delete cascade,
  teks text not null,
  media jsonb not null,
  sidik text not null,
  pelaku text not null,
  waktu timestamptz not null default now(),
  batal_pada timestamptz,
  batal_sebab text
);
create index on persetujuan (draf_id, waktu);
alter table persetujuan enable row level security;
do $$
declare r text;
begin
  foreach r in array array['anon', 'authenticated'] loop
    if exists (select 1 from pg_roles where rolname = r) then
      execute format('revoke all on table persetujuan from %I', r);
    end if;
  end loop;
end $$;

alter table draf drop constraint draf_status_check;
alter table draf add constraint draf_status_check
  check (status in ('draf', 'ditolak', 'disetujui', 'terjadwal', 'memproses', 'terbit', 'gagal'));
alter table draf add persetujuan_id uuid references persetujuan on delete set null,
  add catatan_revisi text;

-- Riwayat mencatat pelaku dan tetap ada setelah drafnya dihapus, jadi keterangannya disalin.
alter table riwayat drop constraint riwayat_draf_id_fkey,
  add pelaku text, add brand_id int, add topik text, add platform text, add sidik text;
update riwayat r set brand_id = k.brand_id, topik = k.topik, platform = d.platform
  from draf d join konten k on k.id = d.konten_id where d.id = r.draf_id;

-- Izin per sambungan AI. Mati sampai pemilik menyalakannya di Pengaturan.
alter table oauth_klien add boleh_jadwal boolean not null default false;

-- Isi yang dulu disetujui tidak tersimpan, jadi yang belum terbit perlu disetujui ulang. Jadwalnya menjadi usulan.
insert into riwayat (draf_id, kejadian, pelaku, brand_id, topik, platform)
  select d.id, 'Dikembalikan ke draf untuk disetujui ulang', 'Sistem', k.brand_id, k.topik, d.platform
  from draf d join konten k on k.id = d.konten_id where d.status in ('disetujui', 'terjadwal') and d.kirim_mulai is null;
update draf set status = 'draf', usulan_jadwal = coalesce(jadwal, usulan_jadwal), jadwal = null, container_id = null, container_pada = null,
  coba_lagi_pada = null, percobaan = 0, kesalahan = null, versi = versi + 1
  where status in ('disetujui', 'terjadwal') and kirim_mulai is null;
