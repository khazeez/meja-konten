create table brand (
  id int primary key default 1 check (id = 1),
  nama text not null default '',
  gaya_bahasa text not null default '',
  audiens text not null default '',
  kata_terlarang text[] not null default '{}',
  contoh_caption text[] not null default '{}',
  catatan text not null default ''
);
insert into brand (id) values (1);

create table konten (
  id uuid primary key default gen_random_uuid(),
  topik text not null,
  tujuan text not null default '',
  catatan text not null default '',
  sumber text not null check (sumber in ('claude', 'manual')),
  dibuat_pada timestamptz not null default now()
);

create table draf (
  id uuid primary key default gen_random_uuid(),
  konten_id uuid not null references konten on delete cascade,
  platform text not null check (platform in ('instagram', 'facebook', 'threads')),
  teks text not null default '',
  pembuka_lain text[] not null default '{}',
  status text not null default 'draf'
    check (status in ('draf', 'disetujui', 'terjadwal', 'memproses', 'terbit', 'gagal')),
  versi int not null default 1,
  usulan_jadwal timestamptz,
  jadwal timestamptz,
  kesalahan text,
  percobaan int not null default 0,
  coba_lagi_pada timestamptz,
  dikunci_sampai timestamptz,
  container_id text,
  container_pada timestamptz,
  -- Diisi tepat sebelum perintah terbit dikirim. Selama terisi tanpa remote_id,
  -- hasilnya belum pasti dan harus diperiksa sebelum mengirim ulang.
  kirim_mulai timestamptz,
  remote_id text,
  permalink text,
  terbit_pada timestamptz,
  diubah_pada timestamptz not null default now(),
  unique (konten_id, platform),
  check (status <> 'terjadwal' or jadwal is not null)
);
create index on draf (status, jadwal);

create table media (
  id uuid primary key default gen_random_uuid(),
  berkas text not null unique,
  berkas_ig text,
  nama_asli text not null,
  jenis text not null check (jenis in ('gambar', 'video')),
  ukuran bigint not null,
  lebar int,
  tinggi int,
  dibuat_pada timestamptz not null default now()
);
create table draf_media (
  draf_id uuid not null references draf on delete cascade,
  media_id uuid not null references media on delete restrict,
  urutan int not null,
  primary key (draf_id, media_id)
);

create table riwayat (
  id bigserial primary key,
  draf_id uuid not null references draf on delete cascade,
  kejadian text not null,
  waktu timestamptz not null default now()
);
create index on riwayat (draf_id, waktu);

create table akun (
  platform text primary key check (platform in ('instagram', 'facebook', 'threads')),
  remote_id text not null,
  nama text not null,
  token_enc text not null,
  kedaluwarsa timestamptz,
  dicek_pada timestamptz,
  kesalahan text,
  inbox_dicek_pada timestamptz,
  inbox_kesalahan text,
  tersambung_pada timestamptz not null default now()
);

create table percakapan (
  id uuid primary key default gen_random_uuid(),
  platform text not null,
  remote_id text not null,
  peserta_id text not null,
  peserta_nama text not null,
  terakhir_pada timestamptz not null,
  dibaca_pada timestamptz,
  unique (platform, remote_id)
);
create table pesan (
  id uuid primary key default gen_random_uuid(),
  percakapan_id uuid not null references percakapan on delete cascade,
  remote_id text not null,
  dari_kita boolean not null,
  teks text not null,
  waktu timestamptz not null,
  unique (percakapan_id, remote_id)
);
create table balasan (
  id uuid primary key default gen_random_uuid(),
  percakapan_id uuid not null references percakapan on delete cascade,
  teks text not null,
  status text not null default 'draf'
    check (status in ('draf', 'mengirim', 'terkirim', 'gagal', 'tidak_pasti')),
  kesalahan text,
  dibuat_pada timestamptz not null default now()
);

create table sesi (hash text primary key, kedaluwarsa timestamptz not null);
create table login_gagal (ip text not null, waktu timestamptz not null default now());

create table oauth_klien (
  id text primary key,
  nama text not null,
  redirect_uris text[] not null,
  dibuat_pada timestamptz not null default now()
);
create table oauth_kode (
  hash text primary key,
  klien_id text not null references oauth_klien on delete cascade,
  redirect_uri text not null,
  challenge text not null,
  kedaluwarsa timestamptz not null
);
create table oauth_token (
  hash text primary key,
  jenis text not null check (jenis in ('akses', 'refresh')),
  klien_id text not null references oauth_klien on delete cascade,
  kedaluwarsa timestamptz not null
);

create table detak (id int primary key check (id = 1), waktu timestamptz not null);
