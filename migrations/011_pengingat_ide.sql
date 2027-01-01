-- Pengingat Telegram. Token bot dienkripsi dengan ENCRYPTION_KEY.
create table telegram (
  id int primary key default 1 check (id = 1),
  token_enc text not null,
  bot text not null,
  kesalahan text
);
create table telegram_chat (
  chat_id bigint primary key,
  owner_id int not null unique references owner on delete cascade
);
-- Satu baris per hal yang sudah diberitahukan, supaya tidak dikirim berulang.
create table pemberitahuan (
  draf_id uuid not null references draf on delete cascade,
  jenis text not null,
  penanda bigint not null,
  waktu timestamptz not null default now(),
  primary key (draf_id, jenis, penanda)
);

create table ide (
  id uuid primary key default gen_random_uuid(),
  brand_id int not null references brand on delete cascade,
  judul text not null,
  sudut text not null default '',
  sumber text not null default '',
  kecocokan text check (kecocokan in ('tinggi', 'sedang', 'rendah')),
  risiko text not null default '',
  pembuat text not null,
  -- Terisi bila sudah dijadikan konten. Kontennya dihapus, idenya tersedia lagi.
  konten_id uuid references konten on delete set null,
  dibuat_pada timestamptz not null default now()
);
create index on ide (brand_id, dibuat_pada);
create index on ide (konten_id);

do $$
declare t text; r text;
begin
  foreach t in array array['telegram', 'telegram_chat', 'pemberitahuan', 'ide'] loop
    execute format('alter table %I enable row level security', t);
    foreach r in array array['anon', 'authenticated'] loop
      if exists (select 1 from pg_roles where rolname = r) then
        execute format('revoke all on table %I from %I', t, r);
      end if;
    end loop;
  end loop;
end $$;
