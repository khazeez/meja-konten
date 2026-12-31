# Meja Konten

Satu topik di chat Claude, ChatGPT, atau Gemini menjadi draf untuk Instagram, Halaman Facebook, dan Threads. Kamu menyetujui, lalu konten terbit otomatis sesuai jadwal.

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

Buka http://localhost:3000. Password awal ada di `.env`, baris `ADMIN_PASSWORD`. Setelah diganti di **Pengaturan > Profil**, tiap orang memakai passwordnya sendiri. Lupa password? Jalankan `update owner set password_hash = null where username = '...'` di SQL Editor Supabase, lalu masuk dengan password awal. Username bebas saat pertama masuk, lalu buat di **Pengaturan > Profil**. Lupa username? Jalankan `select username from owner` di SQL Editor Supabase. Di terminal kedua, jalankan penjadwal:

```
npm run worker
```

Semua tabel ditutup dari Data API Supabase. Aplikasi hanya memakai koneksi langsung dari server.

## Memasang di Vercel

Paket gratis Vercel (Hobby) hanya untuk pemakaian pribadi nonkomersial.

1. Di Supabase, buka **Project Settings > API Keys** dan salin satu **Secret key**.
2. Di Vercel, pilih **Add New > Project**, lalu impor repo GitHub ini.
3. Di **Environment Variables**, isi `DATABASE_URL`, `ADMIN_PASSWORD`, dan `ENCRYPTION_KEY` dengan nilai yang sama seperti di `.env`, lalu `SUPABASE_SECRET_KEY` dari langkah 1. Pilih **Deploy**.
4. Setelah alamatnya jadi, pasang penjadwal dari komputer sendiri:

```
npm run jadwal -- https://nama-proyek.vercel.app
```

Cron Supabase lalu memanggil aplikasi tiap menit untuk menerbitkan konten, memperpanjang token, dan mengambil DM. Ulangi langkah 4 jika alamat atau `ENCRYPTION_KEY` berubah. Jangan jalankan `npm run worker` bersamaan.

Foto dan video disimpan di bucket publik `meja-konten` dengan nama acak, maksimal 50 MB per berkas. Bucket dibuat oleh `npm run migrate`.

Jika memakai domain sendiri, isi juga `PUBLIC_URL`.

## Memasang di server sendiri

Claude dan Meta harus bisa menjangkau aplikasi lewat HTTPS, jadi perlu server dan domain.

1. Arahkan domain ke alamat IP server, dan pasang Docker di server.
2. Salin proyek ini ke server, lalu jalankan `npm run setup` (atau salin `.env.example` menjadi `.env` dan isi sendiri).
3. Di `.env`, isi `PUBLIC_URL=https://konten.domainmu.com` dan `DOMAIN=konten.domainmu.com`. `DATABASE_URL` dan `supabase-ca.crt` sama seperti di komputer sendiri.
4. Jalankan `docker compose up -d --build`. Sertifikat HTTPS dibuat otomatis oleh Caddy.

Foto dan video tersimpan di server, kecuali `SUPABASE_SECRET_KEY` diisi. Cadangkan `.env`, database, dan volume `media`. Jika `ENCRYPTION_KEY` hilang, semua akun harus disambungkan ulang.

## Beberapa brand

Klik nama brand di atas menu untuk berganti atau menambah brand. Konten, jadwal, pesan, foto, dan akun media sosial terpisah per brand; sambungan AI dan Aplikasi Meta dipakai bersama. Satu akun media sosial hanya bisa tersambung ke satu brand.

Bila ada beberapa brand, sebutkan namanya ke AI, misalnya "Buatkan konten untuk Kopi Kita tentang…". Kalau tidak disebut, AI diminta bertanya dulu.

## Menyambungkan asisten AI

1. Isi **Pengaturan > Brand**, termasuk 5–10 contoh caption.
2. Buka **Pengaturan > Asisten AI**, salin alamatnya (`https://alamat-aplikasi/mcp`), lalu ikuti langkah untuk Claude, ChatGPT, atau Gemini.
3. Masuk dengan password aplikasi, lalu pilih **Izinkan**.
4. Coba: "Buatkan konten tentang menu baru kami, es kopi pandan 22 ribu, untuk semua platform."

ChatGPT membatasi konektor buatan sendiri menurut paket, dan Gemini membukanya bertahap menurut akun dan wilayah.

Asisten bisa membuat draf, mengusulkan jadwal, dan menyiapkan balasan. Bila kamu menggeser sakelar **Boleh atur jadwal dan posting** di sebuah sambungan, asisten itu juga bisa menjadwalkan, membatalkan jadwal, dan menerbitkan konten yang sudah kamu setujui. Sambungan baru belum punya izin ini. Tidak ada alat untuk menyetujui konten atau mengirim balasan.

## Persetujuan

Draf baru muncul di **Konten > Persetujuan**. Kamu bisa menyetujui, meminta revisi dengan catatan, atau menolak, satu per satu atau sekaligus.

- Isi yang disetujui disimpan. Bila teks atau media berubah, persetujuan batal dan draf harus disetujui lagi. Mengganti jadwal tidak membatalkannya.
- Tepat sebelum terbit, server mencocokkan isi dengan yang disetujui dan memeriksa lagi batas platform serta kata terlarang.
- Riwayat mencatat siapa, apa, dan kapan, dan tetap ada setelah draf dihapus.

## Menyambungkan akun Meta

Buat aplikasi di Meta for Developers, buat token untuk akunmu sendiri, lalu tempel di **Pengaturan > Akun**. Izin yang dibutuhkan tertulis di sana.

- **Instagram dan Threads:** token berumur panjang diperpanjang otomatis.
- **Facebook:** isi App ID dan App Secret di **Aplikasi Meta**, di halaman yang sama, supaya token pendek ditukar otomatis menjadi token panjang.

Tanpa akun tersambung, aplikasi tetap berguna: saat jadwal tiba, konten muncul di Beranda untuk disalin dan diterbitkan sendiri.

## Statistik

Halaman **Statistik** menampilkan jumlah dilihat, suka, komentar, dan dibagikan untuk konten yang terbit lewat aplikasi. Ringkasannya tampil di Beranda. Asisten AI bisa membacanya lewat `lihat_statistik`.

- Token perlu izin tambahan: `instagram_business_manage_insights`, `threads_manage_insights`, dan `read_insights` untuk Facebook. Tanpa izin ini, konten tetap bisa terbit.
- Angka dibaca tiap 6 jam selama dua hari pertama, lalu sekali sehari sampai 90 hari.
- Konten yang kamu posting sendiri tidak ikut dihitung.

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
| `lib/brand.ts` | Daftar brand, profil, dan penghapusan |
| `lib/konten.ts` | Aturan draf, persetujuan, dan jadwal. Fungsi berakhiran `OlehAi` adalah satu-satunya yang boleh dipanggil MCP untuk mengubah draf |
| `lib/terbit.ts` | Penerbitan dan pencegahan posting ganda |
| `lib/statistik.ts` | Pengambilan dan ringkasan angka postingan |
| `lib/meta/` | Koneksi per platform |
| `lib/mcp.ts` | Alat yang tersedia untuk asisten AI |
| `lib/gudang.ts` | Penyimpanan media: Supabase Storage atau disk |
| `lib/putaran.ts` | Penjadwal untuk Vercel, dipanggil cron |
| `worker/` | Penjadwal yang berjalan terus, untuk server sendiri |
