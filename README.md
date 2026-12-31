# Meja Konten

Satu topik di chat Claude menjadi draf untuk Instagram, Halaman Facebook, dan Threads. Kamu menyetujui, lalu konten terbit otomatis sesuai jadwal.

## Menjalankan di komputer sendiri

Butuh Node.js 22 ke atas dan satu proyek Supabase khusus untuk aplikasi ini.

1. Jalankan `npm install`, lalu `npm run setup` untuk membuat `.env`.
2. Di dashboard Supabase, buka **Database Settings > SSL Configuration**, unduh sertifikat, dan simpan di folder ini sebagai `supabase-ca.crt`.
3. Jalankan `npm run sambung`, tempel connection string **Session pooler** dari tombol **Connect**, lalu ketik password database.
4. Jalankan:

```
npm run migrate
npm run dev
```

Buka http://localhost:3000. Password ada di `.env`, baris `ADMIN_PASSWORD`. Di terminal kedua, jalankan penjadwal:

```
npm run worker
```

Semua tabel ditutup dari Data API Supabase. Aplikasi hanya memakai koneksi langsung dari server.

## Memasang di server

Claude dan Meta harus bisa menjangkau aplikasi lewat HTTPS, jadi perlu server dan domain.

1. Arahkan domain ke alamat IP server, dan pasang Docker di server.
2. Salin proyek ini ke server, lalu jalankan `npm run setup` (atau salin `.env.example` menjadi `.env` dan isi sendiri).
3. Di `.env`, isi `PUBLIC_URL=https://konten.domainmu.com` dan `DOMAIN=konten.domainmu.com`. `DATABASE_URL` dan `supabase-ca.crt` sama seperti di komputer sendiri.
4. Jalankan `docker compose up -d --build`. Sertifikat HTTPS dibuat otomatis oleh Caddy.

Foto dan video tersimpan di server, bukan di Supabase. Cadangkan `.env`, database, dan volume `media`. Jika `ENCRYPTION_KEY` hilang, semua akun harus disambungkan ulang.

## Menyambungkan Claude

1. Isi **Pengaturan > Profil brand**, termasuk 5–10 contoh caption.
2. Di Claude, tambahkan konektor buatan sendiri dengan alamat `https://konten.domainmu.com/mcp`.
3. Masuk dengan password aplikasi, lalu pilih **Izinkan**.
4. Coba: "Buatkan konten tentang menu baru kami, es kopi pandan 22 ribu, untuk semua platform."

Claude hanya bisa membuat draf, mengusulkan jadwal, dan menyiapkan balasan. Tidak ada alat untuk menyetujui atau menerbitkan.

## Menyambungkan akun Meta

Buat aplikasi di Meta for Developers, buat token untuk akunmu sendiri, lalu tempel di **Pengaturan > Akun media sosial**. Izin yang dibutuhkan tertulis di sana.

- **Instagram dan Threads:** token berumur panjang diperpanjang otomatis.
- **Facebook:** isi `META_APP_ID` dan `META_APP_SECRET` supaya token pendek ditukar otomatis menjadi token panjang.

Tanpa akun tersambung, aplikasi tetap berguna: saat jadwal tiba, konten muncul di Beranda untuk disalin dan diterbitkan sendiri.

## Jika pengiriman gagal

Gangguan sementara dicoba lagi hingga tiga kali. Jika koneksi putus saat mengirim, aplikasi memeriksa Meta dulu sebelum mengulang. Jika hasilnya tetap tidak pasti, aplikasi berhenti dan meminta kamu mengecek akun, supaya konten tidak terbit dua kali. Jadwal yang terlewat lebih dari 6 jam tidak diterbitkan mendadak.

## Pengembangan

```
npm run typecheck
TEST_DATABASE_URL=postgres://postgres@127.0.0.1:5432/konten_test npm test
```

Tes memakai server Meta tiruan dan PostgreSQL lokal, jangan proyek Supabase. Databasenya harus dibuat dulu dan namanya berakhiran `_test`.

| Folder | Isi |
| --- | --- |
| `app/` | Halaman, OAuth, dan endpoint MCP |
| `lib/konten.ts` | Aturan draf, persetujuan, dan jadwal |
| `lib/terbit.ts` | Penerbitan dan pencegahan posting ganda |
| `lib/meta/` | Koneksi per platform |
| `lib/mcp.ts` | Alat yang tersedia untuk Claude |
| `worker/` | Penjadwal: terbit, token, dan inbox |
