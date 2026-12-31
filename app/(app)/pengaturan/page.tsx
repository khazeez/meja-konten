import { aksiBrand, aksiCabut, aksiKeluar, aksiPutus } from "@/app/aksi";
import { Form, Salin, TombolYakin } from "@/components/Form";
import { Cap } from "@/components/Kartu";
import { ContohCaption, FormToken } from "@/components/Pengaturan";
import { semuaAkun } from "@/lib/akun";
import { wajibMasuk } from "@/lib/auth";
import { publikHttps } from "@/lib/env";
import { ambilBrand } from "@/lib/konten";
import { klienAktif, sumberMcp } from "@/lib/oauth";
import { PLATFORM, type Platform } from "@/lib/platform";
import { lengkapWib } from "@/lib/waktu";

export const metadata = { title: "Pengaturan" };
const IZIN: Record<Platform, string> = {
  instagram: "Akun bisnis atau kreator. Izin: instagram_business_basic, instagram_business_content_publish, dan instagram_business_manage_messages untuk DM.",
  facebook: "Halaman, bukan profil pribadi. Izin: pages_show_list, pages_manage_posts, pages_read_engagement, dan pages_messaging untuk DM.",
  threads: "Izin: threads_basic dan threads_content_publish.",
};

export default async function Pengaturan() {
  await wajibMasuk();
  const [b, akun, klien] = await Promise.all([ambilBrand(), semuaAkun(), klienAktif()]);
  return (
    <div className="kolom">
      <h1>Pengaturan</h1>
      <section>
        <h2>Profil brand</h2>
        <Form aksi={aksiBrand}>
          <div className="tumpuk">
            <div><label htmlFor="nama">Nama brand</label><input id="nama" name="nama" defaultValue={b.nama} /></div>
            <div><label htmlFor="gaya">Gaya bahasa</label><textarea id="gaya" name="gaya_bahasa" rows={3} defaultValue={b.gaya_bahasa} placeholder="Santai, pakai aku dan kamu, kalimat pendek" /></div>
            <div><label htmlFor="audiens">Audiens</label><textarea id="audiens" name="audiens" rows={2} defaultValue={b.audiens} /></div>
            <div><label htmlFor="terlarang">Kata terlarang <span className="redup">(pisahkan dengan koma)</span></label><textarea id="terlarang" name="kata_terlarang" rows={2} defaultValue={b.kata_terlarang.join(", ")} /></div>
            <ContohCaption awal={b.contoh_caption} />
            <div><label htmlFor="catatan">Catatan lain</label><textarea id="catatan" name="catatan" rows={2} defaultValue={b.catatan} /></div>
            <div><button className="tombol utama">Simpan profil</button></div>
          </div>
        </Form>
      </section>

      <section id="claude">
        <h2>Claude</h2>
        <p>Di Claude, buka pengaturan konektor, tambahkan konektor buatan sendiri, lalu tempel alamat ini.</p>
        <div className="baris"><code className="alamat">{sumberMcp()}</code><Salin teks={sumberMcp()} label="Salin alamat" /></div>
        {!publikHttps() && <p className="peringatan">Alamat ini belum publik, jadi Claude di web dan HP belum bisa menjangkaunya. Isi PUBLIC_URL dengan alamat HTTPS server.</p>}
        {klien.map((k) => (
          <Form key={k.id} aksi={aksiCabut} className="antara">
            <span>{k.nama}, tersambung {lengkapWib(k.dibuat_pada)}</span>
            <input type="hidden" name="id" value={k.id} />
            <TombolYakin label="Cabut" tanya="Cabut akses?" ya="Ya, cabut" value="cabut" />
          </Form>
        ))}
      </section>

      <section id="akun">
        <h2>Akun media sosial</h2>
        <p className="redup">Buat token di dashboard Meta for Developers. Token disimpan terenkripsi dan tidak pernah ditampilkan lagi.</p>
        {PLATFORM.map((p) => {
          const a = akun.find((x) => x.platform === p);
          return (
            <div key={p} className={`lembar ${p}`}>
              <div className="antara"><Cap p={p} /><span className={`status ${a ? (a.kesalahan ? "gagal" : "terbit") : "draf"}`}>{a ? (a.kesalahan ? "Bermasalah" : "Tersambung") : "Belum tersambung"}</span></div>
              {a ? <>
                <p><strong>{a.nama}</strong></p>
                {a.kesalahan && <p className="galat">{a.kesalahan}</p>}
                <p className="redup kecil">{a.kedaluwarsa ? `Token berlaku sampai ${lengkapWib(a.kedaluwarsa)}, diperpanjang otomatis.` : p === "facebook" ? "Token Halaman diperiksa setiap hari." : "Masa berlaku token akan diketahui setelah pemeriksaan pertama, dalam 24 jam."}</p>
                <details><summary>Ganti token</summary><FormToken p={p} ganti /></details>
                <Form aksi={aksiPutus}><input type="hidden" name="platform" value={p} /><TombolYakin label="Putuskan" tanya="Putuskan akun ini?" ya="Ya, putuskan" value="putus" /></Form>
              </> : <><p className="redup kecil">{IZIN[p]}</p><FormToken p={p} ganti={false} /></>}
            </div>
          );
        })}
      </section>
      <form action={aksiKeluar}><button className="tombol">Keluar</button></form>
    </div>
  );
}
