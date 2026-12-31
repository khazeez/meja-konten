-- Password tiap orang, tersimpan sebagai hash scrypt. Kosong berarti belum dibuat, jadi masih memakai ADMIN_PASSWORD.
alter table owner add password_hash text;
