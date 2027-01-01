import Link from "next/link";
import { aksiBrand, aksiCabut, aksiHapusAplikasi, aksiHapusBrand, aksiKeluar, aksiOwner, aksiPassword, aksiPutus, aksiTelegram } from "@/app/aksi";
import { Form, Salin, TombolYakin } from "@/components/Form";
import { IkonPlatform, Lambang } from "@/components/Ikon";
import { SakelarIzin } from "@/components/Sakelar";
import { ContohCaption, FormAplikasi, FormBot, FormToken } from "@/components/Pengaturan";
import { Password } from "@/components/Password";
import { brandAktif } from "@/lib/aktif";
import { ambilBrand, isiBrand } from "@/lib/brand";
import { aplikasiMeta, semuaAkun } from "@/lib/akun";
import { NAMA_ASISTEN } from "@/lib/asisten";
import { ownerKini, wajibMasuk } from "@/lib/auth";
import { publikHttps } from "@/lib/env";
import { klienAktif, sumberMcp } from "@/lib/oauth";
import { adaOwner } from "@/lib/owner";
import { NAMA, PLATFORM, type Platform } from "@/lib/platform";
import { statusTelegram } from "@/lib/telegram";
import { lengkapWib } from "@/lib/waktu";

export const metadata = { title: "Pengaturan" };
const IZIN: Record<Platform, string> = {
  instagram: "Akun bisnis atau kreator. Izin: instagram_business_basic, instagram_business_content_publish, dan instagram_business_manage_messages untuk DM. Tambahkan instagram_business_manage_insights bila ingin melihat statistik.",
  facebook: "Halaman, bukan profil pribadi. Izin: pages_show_list, pages_manage_posts, pages_read_engagement, dan pages_messaging untuk DM. Tambahkan read_insights bila ingin melihat jumlah dilihat.",
  threads: "Izin: threads_basic dan threads_content_publish. Tambahkan threads_manage_insights bila ingin melihat statistik, dan threads_delete supaya AI bisa menghapus postingan.",
};

const MASUK = "Masuk dengan username dan password aplikasi ini, lalu pilih Izinkan.";
const PANDUAN = [
  { id: "claude", ket: "Web, HP, desktop, dan Claude Code", langkah: [
    "Di Claude, buka pengaturan konektor.", "Tambahkan konektor buatan sendiri, lalu tempel alamat di atas.", MASUK,
  ], catatan: "" },
  { id: "chatgpt", ket: "Ditambahkan lewat web", langkah: [
    <>Buka <a href="https://chatgpt.com/plugins" target="_blank" rel="noreferrer">chatgpt.com/plugins</a>, klik tanda plus, lalu pilih Add custom MCP server.</>,
    "Beri nama Meja Konten, tempel alamat di atas, dan pilih OAuth.", "Setujui peringatannya, lalu pilih Create as a plugin.", MASUK,
    "Di chat baru, ketik @ lalu pilih Meja Konten.",
  ], catatan: "OpenAI membuka fitur ini untuk paket Business, Enterprise, dan Edu. Di paket lain, menunya bisa tidak muncul atau hanya bisa membaca." },
  { id: "gemini", ket: "Aplikasi Gemini dan Gemini CLI", langkah: [
    <>Buka <a href="https://gemini.google.com/customize/connectors" target="_blank" rel="noreferrer">pengaturan konektor Gemini</a> di web, lalu pilih + Custom.</>,
    "Tempel alamat di atas, pilih Next, centang peringatannya, lalu Connect.", MASUK, "Di chat, ketik @ lalu pilih Meja Konten.",
  ], catatan: <>Google membuka fitur ini bertahap, jadi menunya bisa belum ada di akunmu. Alternatifnya Gemini CLI: jalankan <code>gemini mcp add --transport http meja-konten {"<alamat>"}</code>, lalu ketik <code>/mcp auth meja-konten</code>.</> },
] as const;

const BAGIAN = { brand: "Brand", ai: "Asisten AI", akun: "Akun", profil: "Profil" };

export default async function Pengaturan({ searchParams }: { searchParams: Promise<{ bagian?: string }> }) {
  await wajibMasuk();
  const { bagian: minta = "" } = await searchParams;
  const bagian = Object.hasOwn(BAGIAN, minta) ? minta : "brand";
  const { aktif, semua } = await brandAktif();
  const [b, akun, klien, app, isi, saya, ada] = await Promise.all([ambilBrand(aktif.id), semuaAkun(aktif.id), klienAktif(), aplikasiMeta(), isiBrand(aktif.id), ownerKini(), adaOwner()]);
  const banyak = semua.length > 1;
  const tg = bagian === "profil" ? await statusTelegram(saya?.id ?? null) : null;
  return (
    <div className="kolom atur">
      <header className="kepala"><h1>Pengaturan</h1><form action={aksiKeluar}><button className="teks">Keluar</button></form></header>
      <nav className="saring" aria-label="Bagian pengaturan">
        {Object.entries(BAGIAN).map(([k, n]) => <Link key={k} href={`/pengaturan?bagian=${k}`} aria-current={k === bagian ? "page" : undefined}>{n}</Link>)}
      </nav>
      {/* key per brand: tanpa itu isian brand sebelumnya tertinggal setelah berganti, lalu bisa tersimpan ke brand yang salah. */}
      {bagian === "brand" && <><section className="lembar" key={b.id}>
        <div><h2>{b.nama ? `Tentang ${b.nama}` : "Ceritakan brand kamu"}</h2><p className="redup kecil">Asisten AI membaca ini sebelum menulis.</p></div>
        <Form aksi={aksiBrand}>
          <input type="hidden" name="brand" value={b.id} />
          <div className="isian-brand">
            <div className="penuh"><label htmlFor="nama">Nama brand</label><input id="nama" name="nama" defaultValue={b.nama} required maxLength={80} /></div>
            <div><label htmlFor="gaya">Gaya bahasa</label><textarea id="gaya" name="gaya_bahasa" rows={2} defaultValue={b.gaya_bahasa} placeholder="Santai, pakai aku dan kamu, kalimat pendek" /></div>
            <div><label htmlFor="audiens">Audiens</label><textarea id="audiens" name="audiens" rows={2} defaultValue={b.audiens} placeholder="Mahasiswa dan pekerja muda di Bandung" /></div>
            <div><label htmlFor="terlarang">Kata terlarang</label><textarea id="terlarang" name="kata_terlarang" rows={2} defaultValue={b.kata_terlarang.join(", ")} placeholder="termurah, dijamin (pisahkan dengan koma)" /></div>
            <div><label htmlFor="catatan">Catatan lain</label><textarea id="catatan" name="catatan" rows={2} defaultValue={b.catatan} placeholder="Buka setiap hari jam 8 sampai 22" /></div>
            <div className="penuh"><ContohCaption awal={b.contoh_caption} /></div>
          </div>
          <div className="baris aksi-utama"><button className="tombol utama">Simpan profil</button></div>
        </Form>
      </section>
      <section className="lembar brand-lain" key={`hapus-${b.id}`}>
        <div className="antara">
          <div><h2>Brand lain</h2><p className="redup kecil">{banyak ? `Kamu punya ${semua.length} brand. Ganti lewat nama brand di atas menu.` : "Kelola beberapa brand dari satu aplikasi."}</p></div>
          <Link className="tombol" href="/brand/baru">Tambah brand</Link>
        </div>
        {banyak && <Form aksi={aksiHapusBrand}>
          <input type="hidden" name="brand" value={b.id} />
          <TombolYakin label={`Hapus ${aktif.nama}`} className="tombol bahaya" value="hapus" ya="Ya, hapus permanen"
            tanya={`Hapus ${aktif.nama} beserta ${isi.konten} konten, ${isi.media} media, pesan, dan sambungan akunnya? Hanya catatan riwayat yang tersisa. Ini tidak bisa dibatalkan.`} />
        </Form>}
      </section></>}

      {bagian === "profil" && <><section className="lembar">
        <div><h2>Profil kamu</h2><p className="redup kecil">Nama dipakai untuk menyapa di Beranda. Username dipakai saat masuk, bersama passwordmu.</p></div>
        {!saya && ada ? <p className="peringatan">Keluar dulu, lalu masuk lagi dengan username kamu.</p> : <Form aksi={aksiOwner} key={saya?.id}>
          <div className="isian-brand">
            <div><label htmlFor="nama-saya">Nama panggilan</label><input id="nama-saya" name="nama" defaultValue={saya?.nama} required maxLength={40} autoComplete="given-name" placeholder="Nama kamu" /></div>
            <div><label htmlFor="username">Username</label><input id="username" name="username" defaultValue={saya?.username} required minLength={3} maxLength={30} autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} placeholder="Tanpa spasi" /></div>
          </div>
          <div className="baris aksi-utama"><button className="tombol utama">Simpan</button></div>
        </Form>}
      </section>
      <ul className="daftar">
      {saya && <Baris ikon={<Lambang g="kunci" />} nama="Ganti password" ket={`Hanya untuk ${saya.nama}`} status={null} aksi="Ganti">
        <p className="redup kecil">Setelah diganti, perangkat lain yang memakai akunmu harus masuk lagi.</p>
        <Form aksi={aksiPassword} kosongkan>
          <input type="text" name="username" autoComplete="username" defaultValue={saya.username} hidden />
          <div className="isian-brand">
            <div><label htmlFor="password_lama">Password sekarang</label><Password id="password_lama" /></div>
            <div><label htmlFor="password_baru">Password baru</label><Password id="password_baru" baru /><p className="redup kecil">Minimal 8 karakter.</p></div>
          </div>
          <div className="baris"><button className="tombol utama">Ganti password</button></div>
        </Form>
      </Baris>}
      <Baris ikon={<Lambang g={tg?.terhubung && !tg.kesalahan ? "cek" : "lonceng"} w={tg?.terhubung && !tg.kesalahan ? "hijau" : undefined} />} nama="Pengingat Telegram" ket="Draf menunggu, waktunya posting, dan gagal terbit" aksi="Sambungkan"
        status={tg?.kesalahan ? <span className="status gagal">Bermasalah</span> : tg?.terhubung ? <span className="status terbit">Tersambung</span> : null} bawah={tg?.kesalahan ? <p className="galat">{tg.kesalahan}</p> : null}>
        {!tg || tg.kesalahan ? <>
          <ol className="langkah"><li><span>Di Telegram, buka <a href="https://t.me/BotFather" target="_blank" rel="noreferrer">BotFather</a>, lalu kirim /newbot dan ikuti langkahnya.</span></li><li><span>Salin token yang diberikan, lalu tempel di sini.</span></li></ol>
          <FormBot ganti={!!tg} />
        </> : !tg.tautan ? <p className="peringatan">Keluar dulu, lalu masuk lagi dengan username kamu.</p> : tg.terhubung ? <p className="redup kecil">Pengingat untukmu dikirim lewat @{tg.bot}.</p> : <>
          <ol className="langkah"><li><span>Buka botnya, lalu tekan Start.</span></li><li><span>Kembali ke sini dan tekan Sudah.</span></li></ol>
          <Form aksi={aksiTelegram}><div className="baris"><a className="tombol" href={tg.tautan} target="_blank" rel="noreferrer">Buka @{tg.bot}</a><button className="tombol utama" name="aksi" value="hubungkan">Sudah</button></div></Form>
        </>}
        {tg && <Form aksi={aksiTelegram}><div className="baris">
          {tg.terhubung && <button className="tombol" name="aksi" value="putus">Matikan untukku</button>}
          <TombolYakin label="Hapus bot" tanya="Hapus bot? Pengingat berhenti untuk semua orang." ya="Ya, hapus" value="hapus-bot" />
        </div></Form>}
      </Baris>
      <Baris ikon={<Lambang g="unduh" />} nama="Cadangan data" ket="Unduh salinan konten, brand, ide, dan foto" status={null} aksi="Unduh">
        <p className="redup kecil">Berisi semua brand dalam satu file ZIP. Token, password, dan isi pesan tidak ikut. Simpan di tempat aman, karena aplikasi belum bisa memasukkannya kembali secara otomatis.</p>
        <div className="baris"><a className="tombol utama" href="/api/cadangan?media" download>Dengan foto dan video</a><a className="tombol" href="/api/cadangan" download>Tulisan saja</a></div>
      </Baris>
      </ul></>}

      {bagian === "ai" && <>
        <section className="lembar">
          <div className="antara">
            <div><h2>Alamat sambungan</h2><p className="redup kecil">Sama untuk semua asisten AI.</p></div>
            <div className="baris"><code className="alamat">{sumberMcp()}</code><Salin teks={sumberMcp()} label="Salin alamat" /></div>
          </div>
          {!publikHttps() && <p className="peringatan">Alamat ini belum publik, jadi belum bisa dijangkau asisten AI di web dan HP. Deploy aplikasinya dulu.</p>}
        </section>
        <ul className="daftar">
          {PANDUAN.map((g) => {
            const ada = klien.filter((k) => k.asisten === g.id);
            const cara = (
              <div className="tumpuk rapat">
                <ol className="langkah">{g.langkah.map((l, n) => <li key={n}><span>{l}</span></li>)}</ol>
                {g.catatan && <p className="redup kecil">{g.catatan}</p>}
              </div>
            );
            return (
              <Baris key={g.id} ikon={<Lambang g={ada.length ? "cek" : "pesan"} w={ada.length ? "hijau" : undefined} />} nama={NAMA_ASISTEN[g.id]} ket={g.ket} aksi="Sambungkan"
                status={ada.length ? <span className="status terbit">Tersambung</span> : null} bawah={ada.map((k) => <SakelarIzin key={k.id} id={k.id} nama={k.nama} nyala={k.bolehJadwal} />)}>
                {ada.map((k) => <Putuskan key={k.id} k={k} />)}
                {ada.length ? <details><summary>Sambungkan di perangkat lain</summary>{cara}</details> : cara}
              </Baris>
            );
          })}
          {klien.filter((k) => k.asisten === "ai").map((k) => (
            <Baris key={k.id} ikon={<Lambang g="cek" w="hijau" />} nama={k.nama} ket="Asisten lain" status={<span className="status terbit">Tersambung</span>}
              bawah={<SakelarIzin id={k.id} nama={k.nama} nyala={k.bolehJadwal} />}><Putuskan k={k} /></Baris>
          ))}
        </ul>
        <p className="redup kecil">Asisten AI bisa menulis draf. Menyetujui konten dan mengirim balasan pesan tetap hanya kamu.</p>
      </>}

      {bagian === "akun" && <section key={b.id}>
        <p className="redup kecil">{banyak && `Akun untuk ${aktif.nama}. `}Token dibuat di Meta for Developers. Setelah disimpan, token dienkripsi dan tidak ditampilkan lagi.</p>
        <ul className="daftar">
          {PLATFORM.map((p) => {
            const a = akun.find((x) => x.platform === p);
            return (
              <Baris key={p} kelas={p} ikon={<IkonPlatform p={p} />} nama={NAMA[p]} ket={a?.nama ?? "Belum tersambung"} aksi="Sambungkan"
                status={a ? <span className={`status ${a.kesalahan ? "gagal" : "terbit"}`}>{a.kesalahan ? "Bermasalah" : "Tersambung"}</span> : null}
                bawah={a?.kesalahan ? <p className="galat">{a.kesalahan}</p> : null}>
                {a ? <>
                  <p className="redup kecil">{a.kedaluwarsa ? `Token berlaku sampai ${lengkapWib(a.kedaluwarsa)}, diperpanjang otomatis.` : p === "facebook" ? "Token Halaman diperiksa setiap hari." : "Masa berlaku token diketahui setelah pemeriksaan pertama, dalam 24 jam."}</p>
                  <FormToken brand={b.id} p={p} ganti />
                  <Form aksi={aksiPutus}><input type="hidden" name="brand" value={b.id} /><input type="hidden" name="platform" value={p} /><TombolYakin label="Putuskan akun" tanya="Putuskan akun ini?" ya="Ya, putuskan" value="putus" /></Form>
                </> : <><p className="redup kecil">{IZIN[p]}</p><FormToken brand={b.id} p={p} ganti={false} /></>}
              </Baris>
            );
          })}
          <Baris ikon={<Lambang g="tautan" />} nama="Aplikasi Meta" ket={app ? `${app.nama}, App ID ${app.app_id}` : "Isi dulu sebelum menyambungkan Facebook"} aksi="Isi"
            status={app ? <span className="status terbit">Tersimpan</span> : null}>
            <p className="redup kecil">{banyak && "Dipakai bersama semua brand. "}Membuat token Facebook tahan lama. Salin dari App settings &gt; Basic di Meta.</p>
            <FormAplikasi ganti={!!app} />
            {app && <Form aksi={aksiHapusAplikasi}><TombolYakin label="Hapus App ID" tanya="Hapus App ID dan Secret?" ya="Ya, hapus" value="hapus" /></Form>}
          </Baris>
        </ul>
      </section>}
    </div>
  );
}

/** Satu baris yang terbuka saat diklik, supaya halaman tetap pendek. `bawah` selalu terlihat. */
function Baris({ ikon, nama, ket, status, aksi, kelas = "", bawah, children }: {
  ikon: React.ReactNode; nama: string; ket: string; status: React.ReactNode; aksi?: string; kelas?: string; bawah?: React.ReactNode; children: React.ReactNode;
}) {
  return (
    <li className={`akun-baris ${kelas}`}>
      <details className="lipat">
        <summary>{ikon}<span className="akun-nama"><strong>{nama}</strong><span className="redup kecil">{ket}</span></span>{status ?? <span className="ajakan">{aksi}</span>}</summary>
        <div className="lipat-isi">{children}</div>
      </details>
      {bawah && <div className="lipat-bawah">{bawah}</div>}
    </li>
  );
}

function Putuskan({ k }: { k: Awaited<ReturnType<typeof klienAktif>>[number] }) {
  return (
    <Form aksi={aksiCabut}>
      <input type="hidden" name="id" value={k.id} />
      <div className="antara"><span className="redup kecil">{k.nama}, tersambung sejak {lengkapWib(k.dibuat_pada)}</span>
        <TombolYakin label="Putuskan sambungan" nama={`Putuskan ${k.nama}`} tanya={`Putuskan ${k.nama}?`} ya="Ya, putuskan" value="cabut" /></div>
    </Form>
  );
}
