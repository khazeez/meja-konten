# Plan platform konten AI untuk IG, FB, dan Threads

28 Des 2026 · @Nabi

## Ringkasan

Platform ini mengubah satu topik menjadi konten untuk Instagram, Halaman Facebook, dan Threads. Setelah disetujui, konten terbit otomatis sesuai jadwal.

- **Pengguna:** satu orang, untuk akun sendiri.
- **Pembuat teks:** Claude, lewat konektor MCP dari chat Claude.
- **Penerbitan:** API resmi Meta, tanpa bot atau login password.
- **Kendali:** tidak ada konten yang terbit tanpa persetujuan.
- **Di luar cakupan awal:** akun klien, profil pribadi Facebook, iklan, dan pembuatan video.

## Alur kerja

1. **Isi brief:** topik, tujuan, platform, dan catatan pendukung, ditulis di chat Claude.
2. **Generate:** Claude membuat versi berbeda untuk tiap platform, sesuai gaya bahasa yang tersimpan.
3. **Edit:** ubah sendiri, atau minta versi lebih pendek, lebih santai, atau dengan pembuka lain.
4. **Tambah media:** unggah foto atau video.
5. **Setujui dan jadwalkan:** pilih tanggal dan jam dalam WIB.
6. **Terbit:** sistem mengirim konten ke Meta dan mencatat hasilnya.
7. **Jika gagal:** sistem mencoba lagi, lalu memberi tahu penyebabnya. Sebelum mengulang, sistem memeriksa status supaya konten tidak terbit dua kali.

## Fitur

### Versi pertama

| Fitur | Yang bisa dilakukan |
| --- | --- |
| Profil brand | Menyimpan gaya bahasa, audiens, kata terlarang, dan contoh caption |
| Generator konten | Claude membuat caption, pembuka, ajakan, dan hashtag di chat, lalu menyimpannya sebagai draf |
| Editor | Pratinjau, hitung karakter, dan edit manual; revisi AI lewat chat Claude |
| Pustaka media | Mengunggah serta memakai ulang foto dan video |
| Persetujuan | Status draf, disetujui, terjadwal, terbit, atau gagal |
| Kalender | Melihat dan memindahkan jadwal mingguan atau bulanan |
| Terbit otomatis | Mengirim ke Instagram, Halaman Facebook, dan Threads |
| Koneksi akun | Melihat status token dan memperpanjangnya sebelum habis |

### Tampilan

Tampilan dirancang untuk HP lebih dulu, dengan lima menu berbahasa Indonesia.

- **Beranda:** konten yang menunggu persetujuan, jadwal hari ini, dan pesan baru.
- **Konten:** kartu draf dengan pratinjau per platform dan tombol Setujui, Ubah, atau Hapus.
- **Kalender:** jadwal mingguan dan bulanan.
- **Inbox:** pesan Instagram dan Halaman Facebook dalam satu daftar.
- **Pengaturan:** profil brand dan status koneksi akun.

### Inbox DM

Claude bisa membaca, merangkum, dan menyiapkan balasan. Balasan baru terkirim setelah disetujui.

| Platform | Baca dan balas DM | Catatan |
| --- | --- | --- |
| Instagram | Bisa | [Standard Access untuk akun sendiri](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-instagram-login/messaging-api); permintaan pesan yang tidak aktif 30 hari [tidak ikut terbaca](https://developers.facebook.com/docs/instagram-platform/instagram-api-with-instagram-login/conversations-api) |
| Halaman Facebook | Bisa | [Tanpa App Review untuk Halaman sendiri](https://developers.facebook.com/documentation/business-messaging/messenger-platform/overview) |
| Threads | Belum ditemukan API resminya | Dibuka lewat aplikasi Threads |

Batas balas standar adalah [24 jam sejak pesan terakhir pengguna](https://developers.facebook.com/documentation/business-messaging/messenger-platform/policy.md). Dokumentasi Meta tidak seragam soal batas Standard Access, jadi akses DM diuji lebih dulu sebelum Inbox dibangun.

### Pengembangan berikutnya

- **Ide konten mingguan:** satu tema menjadi rencana tujuh hari.
- **Daur ulang konten:** artikel atau video panjang menjadi beberapa postingan.
- **Template gambar:** teks dari Claude dimasukkan ke desain carousel.
- **Analitik:** performa tiap postingan dan saran topik berikutnya.
- **Generate di dalam platform:** tombol generate tanpa membuka Claude, memakai Claude API berbayar.

## Teknologi

Satu aplikasi web dengan satu proses penjadwal sudah cukup untuk pemakaian pribadi.

| Bagian | Pilihan | Alasan |
| --- | --- | --- |
| Aplikasi web | Next.js | Tampilan dan server dalam satu proyek, nyaman dibuka di HP |
| Database | PostgreSQL | Menyimpan brand, konten, jadwal, dan riwayat terbit |
| Penjadwal | Proses terpisah di server | Tetap berjalan saat HP atau laptop mati |
| Media | Penyimpanan dengan link publik | Meta mengambil file media dari link tersebut |
| Pembuat teks | Akun Claude pribadi lewat server MCP | Tanpa biaya API; server MCP harus bisa diakses dari internet publik |

### Aturan tiap platform

| Platform | Syarat akun | Batas utama |
| --- | --- | --- |
| Instagram | Akun bisnis atau kreator | [100 posting API per 24 jam](https://developers.facebook.com/documentation/instagram-platform/content-publishing.md), gambar harus JPEG |
| Facebook | Halaman, bukan profil pribadi | Perlu izin [pages\_manage\_posts](https://developers.facebook.com/docs/pages-api/posts) |
| Threads | Akun Threads | [250 posting API per 24 jam](https://developers.facebook.com/documentation/threads/overview), [teks maksimal 500 karakter](https://developers.facebook.com/documentation/threads/posts) |

### Platform tambahan

Platform ditambahkan satu per satu setelah IG, Facebook, dan Threads stabil. Setiap platform menjadi modul terpisah, sehingga draf, kalender, dan konektor Claude tidak perlu dibuat ulang.

| Platform | Kesulitan | Syarat utama |
| --- | --- | --- |
| LinkedIn (profil pribadi) | Mudah | [Izin Share on LinkedIn](https://learn.microsoft.com/en-gb/linkedin/shared/authentication/getting-access); login ulang sekitar tiap 60 hari |
| X | Mudah, berbayar | [US$0,015 per posting, US$0,20 jika berisi link](https://docs.x.com/x-api/getting-started/pricing) |
| YouTube | Sedang | [100 unggahan API per hari](https://developers.google.com/youtube/data/guides/quota_and_compliance_audits); aturan video publik untuk proyek belum terverifikasi perlu diuji |
| TikTok | Sulit untuk posting langsung | [Hanya tampil privat sampai lolos audit](https://developers.tiktok.com/doc/content-posting-api-get-started); alternatifnya kirim sebagai draf |

### Keamanan

- Token Meta hanya disimpan di server, dalam bentuk terenkripsi.
- Aplikasi memakai login, dan pendaftaran umum ditutup.
- Konektor MCP memakai login. Claude hanya bisa membuat draf dan mengusulkan jadwal; persetujuan dilakukan di platform.

## Tahapan

Tahap 1 dan 2 bisa dipakai tanpa koneksi Meta: hasilnya tinggal disalin ke aplikasi masing-masing.

1. **Server MCP dan draf:** profil brand, penyimpanan draf, dan koneksi ke Claude. Selesai jika satu topik di chat menghasilkan tiga draf di platform.
2. **Pengelolaan konten:** draf, media, persetujuan, dan kalender. Selesai jika konten seminggu bisa disiapkan sekaligus.
3. **Instagram:** koneksi akun dan terbit otomatis. Selesai jika foto dan Reels uji coba terbit tepat waktu.
4. **Facebook dan Threads:** koneksi dan token masing-masing. Selesai jika satu konten terbit di ketiga platform.
5. **Pengembangan:** Inbox DM lebih dulu, lalu platform tambahan, analitik, template gambar, dan Claude API jika dibutuhkan.

## Biaya

Pembuatan teks memakai jatah akun Claude, jadi pengeluaran utama kemungkinan server.

| Komponen | Perkiraan |
| --- | --- |
| Claude API | US$0 di versi pertama; sekitar US$0,06 per 100 kali generate jika nanti ditambahkan |
| API Meta | Gratis |
| Server, database, dan media | Tergantung penyedia, belum dipilih |
| Domain | Opsional |

Hitungan Claude API memakai asumsi 1.500 token input dan 800 token output per generate, dengan [tarif Haiku 5.5](https://www.developersdigest.tech/models/claude-haiku-5-5) US$0,10 dan US$0,50 per 1 juta token. Cek [halaman harga resmi](https://platform.claude.com/docs/en/about-claude/pricing) sebelum mulai.

## Risiko

| Risiko | Penanganan |
| --- | --- |
| Token Meta habis, sehingga posting berhenti | Perpanjangan otomatis dan peringatan. Token Instagram dari dashboard [berlaku 60 hari](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-instagram-login/get-started) |
| Claude menulis fakta yang salah | Persetujuan manual, dan klaim atau angka wajib berasal dari brief |
| Konten terasa seragam | Contoh caption asli di profil brand dan variasi pembuka |
| Meta mengubah API | Koneksi tiap platform dibuat terpisah agar mudah diperbaiki |

## Yang perlu disiapkan

- [ ] 5–10 contoh caption dengan gaya yang disukai
- [ ] Akun Claude (akun gratis dibatasi satu konektor buatan sendiri)
- [ ] Akun Instagram bisnis atau kreator
- [ ] Halaman Facebook
- [ ] Akun Threads
- [ ] Akun Meta for Developers (untuk tahap 3)
- [ ] Server dengan alamat HTTPS publik (untuk tahap 1) dan penyimpanan media (untuk tahap 2)

## Yang belum diputuskan

- Niche dan audiens konten
- Bahasa: Indonesia saja atau dua bahasa
- Jumlah posting per minggu
- Anggaran server per bulan
