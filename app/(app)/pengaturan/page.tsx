import Link from "next/link";
import { aksiBrand, aksiCabut, aksiHapusAplikasi, aksiHapusBrand, aksiKeluar, aksiPutus } from "@/app/aksi";
import { Form, Salin, TombolYakin } from "@/components/Form";
import { IkonPlatform, Lambang } from "@/components/Ikon";
import { SakelarIzin } from "@/components/Sakelar";
import { ContohCaption, FormAplikasi, FormToken } from "@/components/Pengaturan";
import { brandAktif } from "@/lib/aktif";
import { ambilBrand, isiBrand } from "@/lib/brand";
import { aplikasiMeta, semuaAkun } from "@/lib/akun";
import { NAMA_ASISTEN } from "@/lib/asisten";
import { wajibMasuk } from "@/lib/auth";
import { publikHttps } from "@/lib/env";
import { klienAktif, sumberMcp } from "@/lib/oauth";
import { NAMA, PLATFORM, type Platform } from "@/lib/platform";
import { lengkapWib } from "@/lib/waktu";

export const metadata = { title: "Pengaturan" };
const IZIN: Record<Platform, string> = {
  instagram: "Akun bisnis atau kreator. Izin: instagram_business_basic, instagram_business_content_publish, dan instagram_business_manage_messages untuk DM. Tambahkan instagram_business_manage_insights bila ingin melihat statistik.",
  facebook: "Halaman, bukan profil pribadi. Izin: pages_show_list, pages_manage_posts, pages_read_engagement, dan pages_messaging untuk DM. Tambahkan read_insights bila ingin melihat jumlah dilihat.",
  threads: "Izin: threads_basic dan threads_content_publish. Tambahkan threads_manage_insights bila ingin melihat statistik.",
};

const MASUK = "Masuk dengan password aplikasi ini, lalu pilih Izinkan.";
const PANDUAN = [
  { id: "claude", w: "jingga", ket: "Web, HP, desktop, dan Claude Code", langkah: [
    "Di Claude, buka pengaturan konektor.", "Tambahkan konektor buatan sendiri, lalu tempel alamat di atas.", MASUK,
  ], catatan: "" },
  { id: "chatgpt", w: "ungu", ket: "Ditambahkan lewat web", langkah: [
    <>Buka <a href="https://chatgpt.com/plugins" target="_blank" rel="noreferrer">chatgpt.com/plugins</a>, klik tanda plus, lalu pilih Add custom MCP server.</>,
    "Beri nama Meja Konten, tempel alamat di atas, dan pilih OAuth.", "Setujui peringatannya, lalu pilih Create as a plugin.", MASUK,
    "Di chat baru, ketik @ lalu pilih Meja Konten.",
  ], catatan: "OpenAI membuka fitur ini untuk paket Business, Enterprise, dan Edu. Di paket lain, menunya bisa tidak muncul atau hanya bisa membaca." },
  { id: "gemini", w: "biru", ket: "Aplikasi Gemini dan Gemini CLI", langkah: [
    <>Buka <a href="https://gemini.google.com/customize/connectors" target="_blank" rel="noreferrer">pengaturan konektor Gemini</a> di web, lalu pilih + Custom.</>,
    "Tempel alamat di atas, pilih Next, centang peringatannya, lalu Connect.", MASUK, "Di chat, ketik @ lalu pilih Meja Konten.",
  ], catatan: <>Google membuka fitur ini bertahap, jadi menunya bisa belum ada di akunmu. Alternatifnya Gemini CLI: jalankan <code>gemini mcp add --transport http meja-konten {"<alamat>"}</code>, lalu ketik <code>/mcp auth meja-konten</code>.</> },
] as const;

const BAGIAN = { brand: "Brand", ai: "Asisten AI", akun: "Akun" };

export default async function Pengaturan({ searchParams }: { searchParams: Promise<{ bagian?: string }> }) {
  await wajibMasuk();
  const { bagian: minta = "" } = await searchParams;
  const bagian = Object.hasOwn(BAGIAN, minta) ? minta : "brand";
  const { aktif, semua } = await brandAktif();
  const [b, akun, klien, app, isi] = await Promise.all([ambilBrand(aktif.id), semuaAkun(aktif.id), klienAktif(), aplikasiMeta(), isiBrand(aktif.id)]);
  const banyak = semua.length > 1;
  return (
    <div className="kolom">
      <h1>Pengaturan</h1>
      <nav className="saring" aria-label="Bagian pengaturan">
        {Object.entries(BAGIAN).map(([k, n]) => <Link key={k} href={`/pengaturan?bagian=${k}`} aria-current={k === bagian ? "page" : undefined}>{n}</Link>)}
      </nav>
      {/* key per brand: tanpa itu isian brand sebelumnya tertinggal setelah berganti, lalu bisa tersimpan ke brand yang salah. */}
      {bagian === "brand" && <><section className="lembar" key={b.id}>
        <div><h2>{b.nama ? `Tentang ${b.nama}` : "Ceritakan brand kamu"}</h2><p className="redup">Asisten AI membaca ini sebelum menulis.</p></div>
        <Form aksi={aksiBrand}>
          <input type="hidden" name="brand" value={b.id} />
          <div className="tumpuk">
            <div><label htmlFor="nama">Nama brand</label><input id="nama" name="nama" defaultValue={b.nama} required maxLength={80} /></div>
            <div><label htmlFor="gaya">Gaya bahasa</label><textarea id="gaya" name="gaya_bahasa" rows={3} defaultValue={b.gaya_bahasa} placeholder="Santai, pakai aku dan kamu, kalimat pendek" /></div>
            <div><label htmlFor="audiens">Audiens</label><textarea id="audiens" name="audiens" rows={2} defaultValue={b.audiens} /></div>
            <div><label htmlFor="terlarang">Kata terlarang <span className="redup">(pisahkan dengan koma)</span></label><textarea id="terlarang" name="kata_terlarang" rows={2} defaultValue={b.kata_terlarang.join(", ")} /></div>
            <ContohCaption awal={b.contoh_caption} />
            <div><label htmlFor="catatan">Catatan lain</label><textarea id="catatan" name="catatan" rows={2} defaultValue={b.catatan} /></div>
            <div><button className="tombol utama">Simpan profil</button></div>
          </div>
        </Form>
      </section>
      <section className="lembar" key={`hapus-${b.id}`}>
        <div><h2>Brand lain</h2><p className="redup">{banyak ? `Kamu punya ${semua.length} brand. Ganti lewat nama brand di atas menu.` : "Kelola beberapa brand atau proyek dari satu aplikasi."}</p></div>
        <div className="baris"><Link className="tombol" href="/brand/baru">Tambah brand</Link></div>
        {banyak && <Form aksi={aksiHapusBrand}>
          <input type="hidden" name="brand" value={b.id} />
          <TombolYakin label={`Hapus ${aktif.nama}`} className="tombol bahaya" value="hapus" ya="Ya, hapus permanen"
            tanya={`Hapus ${aktif.nama} beserta ${isi.konten} konten, ${isi.media} media, pesan, dan sambungan akunnya? Hanya catatan riwayat yang tersisa. Ini tidak bisa dibatalkan.`} />
        </Form>}
      </section></>}

      {bagian === "ai" && <>
        <section className="lembar">
          <div><h2>Sambungkan asisten AI</h2><p className="redup">Alamat ini sama untuk Claude, ChatGPT, dan Gemini.</p></div>
          <div className="baris"><code className="alamat">{sumberMcp()}</code><Salin teks={sumberMcp()} label="Salin alamat" /></div>
          {!publikHttps() && <p className="peringatan">Alamat ini belum publik, jadi belum bisa dijangkau asisten AI di web dan HP. Deploy aplikasinya dulu.</p>}
        </section>
        <ul className="daftar">
          {PANDUAN.map((g) => {
            const ada = klien.filter((k) => k.asisten === g.id);
            return (
              <li key={g.id} className="akun-baris">
                <div className="akun-atas">
                  <Lambang g="pesan" w={g.w} />
                  <div><strong>{NAMA_ASISTEN[g.id]}</strong><span className="redup kecil">{g.ket}</span></div>
                  {ada.length > 0 && <span className="status terbit">Tersambung</span>}
                </div>
                {ada.map((k) => <Sambungan key={k.id} k={k} />)}
                <details><summary>{ada.length ? "Sambungkan di perangkat lain" : "Cara menyambungkan"}</summary>
                  <div className="tumpuk rapat">
                    <ol className="langkah">{g.langkah.map((l, n) => <li key={n}><span>{l}</span></li>)}</ol>
                    {g.catatan && <p className="redup kecil">{g.catatan}</p>}
                  </div>
                </details>
              </li>
            );
          })}
          {klien.filter((k) => k.asisten === "ai").map((k) => (
            <li key={k.id} className="akun-baris">
              <div className="akun-atas"><Lambang g="pesan" w="merah-muda" /><div><strong>{k.nama}</strong><span className="redup kecil">Asisten lain</span></div><span className="status terbit">Tersambung</span></div>
              <Sambungan k={k} />
            </li>
          ))}
        </ul>
        <p className="redup kecil">Asisten AI bisa menulis draf. Menyetujui konten dan mengirim balasan pesan tetap hanya kamu.</p>
      </>}

      {bagian === "akun" && <section key={b.id}>
        <div><h2>Akun media sosial{banyak && ` ${aktif.nama}`}</h2><p className="redup">Token dibuat di Meta for Developers. Setelah disimpan, token dienkripsi dan tidak ditampilkan lagi.</p></div>
        <ul className="daftar">
          {PLATFORM.map((p) => {
            const a = akun.find((x) => x.platform === p);
            return (
              <li key={p} className={`akun-baris ${p}`}>
                <div className="akun-atas">
                  <IkonPlatform p={p} />
                  <div><strong>{NAMA[p]}</strong><span className="redup kecil">{a?.nama ?? "Belum tersambung"}</span></div>
                  {a && <span className={`status ${a.kesalahan ? "gagal" : "terbit"}`}>{a.kesalahan ? "Bermasalah" : "Tersambung"}</span>}
                </div>
                {a?.kesalahan && <p className="galat">{a.kesalahan}</p>}
                {a ? (
                  <details><summary>Kelola</summary>
                    <div className="tumpuk">
                      <p className="redup kecil">{a.kedaluwarsa ? `Token berlaku sampai ${lengkapWib(a.kedaluwarsa)}, diperpanjang otomatis.` : p === "facebook" ? "Token Halaman diperiksa setiap hari." : "Masa berlaku token diketahui setelah pemeriksaan pertama, dalam 24 jam."}</p>
                      <FormToken brand={b.id} p={p} ganti />
                      <Form aksi={aksiPutus}><input type="hidden" name="brand" value={b.id} /><input type="hidden" name="platform" value={p} /><TombolYakin label="Putuskan akun" tanya="Putuskan akun ini?" ya="Ya, putuskan" value="putus" /></Form>
                    </div>
                  </details>
                ) : (
                  <details><summary>Sambungkan</summary>
                    <div className="tumpuk rapat"><p className="redup kecil">{IZIN[p]}</p><FormToken brand={b.id} p={p} ganti={false} /></div>
                  </details>
                )}
              </li>
            );
          })}
        </ul>
        <div><h2>Aplikasi Meta</h2><p className="redup">{banyak && "Dipakai bersama semua brand. "}Isi sebelum menyambungkan Facebook, supaya tokennya tahan lama. Salin dari App settings &gt; Basic di Meta.</p></div>
        <div className="lembar">
          {app ? <>
            <div className="antara"><div><strong>{app.nama}</strong><p className="redup kecil">App ID {app.app_id}</p></div><span className="status terbit">Tersimpan</span></div>
            <details><summary>Kelola</summary>
              <div className="tumpuk"><FormAplikasi appId={app.app_id} /><Form aksi={aksiHapusAplikasi}><TombolYakin label="Hapus App ID" tanya="Hapus App ID dan Secret?" ya="Ya, hapus" value="hapus" /></Form></div>
            </details>
          </> : <FormAplikasi />}
        </div>
      </section>}
      <form action={aksiKeluar}><button className="tombol">Keluar dari aplikasi</button></form>
    </div>
  );
}

function Sambungan({ k }: { k: Awaited<ReturnType<typeof klienAktif>>[number] }) {
  return (
    <div className="sambungan">
      <SakelarIzin id={k.id} nama={k.nama} nyala={k.bolehJadwal} />
      <details><summary>Kelola</summary>
        <Form aksi={aksiCabut}>
          <input type="hidden" name="id" value={k.id} />
          <div className="antara"><span className="redup kecil">{k.nama}, tersambung sejak {lengkapWib(k.dibuat_pada)}</span>
            <TombolYakin label="Putuskan sambungan" nama={`Putuskan ${k.nama}`} tanya={`Putuskan ${k.nama}?`} ya="Ya, putuskan" value="cabut" /></div>
        </Form>
      </details>
    </div>
  );
}
