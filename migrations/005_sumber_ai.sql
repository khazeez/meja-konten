-- Konten bisa dibuat dari beberapa asisten AI, bukan hanya Claude.
alter table konten drop constraint if exists konten_sumber_check;
alter table konten add constraint konten_sumber_check check (sumber in ('claude', 'chatgpt', 'gemini', 'ai', 'manual'));
