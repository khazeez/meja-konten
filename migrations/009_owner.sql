-- Orang yang boleh masuk. Password tetap satu di environment variable, dipakai bersama.
create table owner (
  id int generated always as identity primary key,
  nama text not null,
  username text not null unique
);
alter table owner enable row level security;
do $$
declare r text;
begin
  foreach r in array array['anon', 'authenticated'] loop
    if exists (select 1 from pg_roles where rolname = r) then
      execute format('revoke all on table owner from %I', r);
    end if;
  end loop;
end $$;

-- Kosong untuk sesi yang dibuat sebelum ada username.
alter table sesi add owner_id int references owner on delete cascade;
