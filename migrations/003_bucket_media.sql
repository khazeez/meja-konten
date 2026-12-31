-- Tempat foto dan video di Supabase Storage. Dilewati di PostgreSQL biasa.
do $$
begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('meja-konten', 'meja-konten', true, 52428800, array['image/jpeg','image/png','image/webp','video/mp4','video/quicktime'])
    on conflict (id) do nothing;
  end if;
end $$;
