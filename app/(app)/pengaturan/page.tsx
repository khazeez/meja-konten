import Link from "next/link";
import { aksiBrand, aksiCabut, aksiHapusAplikasi, aksiKeluar, aksiPutus } from "@/app/aksi";
import { Form, Salin, TombolYakin } from "@/components/Form";
import { IkonPlatform } from "@/components/Ikon";
import { ContohCaption, FormAplikasi, FormToken } from "@/components/Pengaturan";
import { aplikasiMeta, semuaAkun } from "@/lib/akun";
import { wajibMasuk } from "@/lib/auth";
import { publikHttps } from "@/lib/env";
import { ambilBrand } from "@/lib/konten";
import { klienAktif, sumberMcp } from "@/lib/oauth";
import { NAMA, PLATFORM, type Platform } from "@/lib/platform";
import { lengkapWib } from "@/lib/waktu";

export const metadata = { title: "Pengaturan" };
const IZIN: Record<Platform, string> = {
  instagram: "Akun bisnis atau kreator. Izin: instagram_business_basic, instagram_business_content_publish, dan instagram_business_manage_messages untuk DM.",
  facebook: "Halaman, bukan profil pribadi. Izin: pages_show_list, pages_manage_posts, pages_read_engagement, dan pages_messaging untuk DM.",
  threads: "Izin: threads_basic dan threads_content_publish.",
};

const BAGIAN = { brand: "Brand", claude: "Claude", akun: "Akun" };

export default async function Pengaturan({ searchParams }: { searchParams: Promise<{ bagian?: string }> }) {
  await wajibMasuk();
  const { bagian: minta = "" } = await searchParams;
  const bagian = Object.hasOwn(BAGIAN, minta) ? minta : "brand";
  const [b, akun, klien, app] = await Promise.all([ambilBrand(), semuaAkun(), klienAktif(), aplikasiMeta()]);
  return (
    <div className="kolom">
      <h1>Pengaturan</h1>
      <nav className="saring" aria-label="Bagian pengaturan">
        {Object.entries(BAGIAN).map(([k, n]) => <Link key={k} href={`/pengaturan?bagian=${k}`} aria-current={k === bagian ? "page" : undefined}>{n}</Link>)}
      </nav>
      {bagian === "brand" && <section className="lembar">
        <div><h2>Ceritakan brand kamu</h2><p className="redup">Claude membaca ini sebelum menulis.</p></div>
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
      </section>}

      {bagian === "claude" && <section className="lembar">
        <div><h2>Sambungkan Claude</h2><p className="redup">Setelah tersambung, cukup kirim topik di chat Claude.</p></div>
        <ol className="langkah">
          <li>Salin alamat di bawah.</li>
          <li>Di Claude, buka pengaturan konektor, lalu tambahkan konektor buatan sendiri dengan alamat itu.</li>
          <li>Masuk dengan password aplikasi ini, lalu pilih Izinkan.</li>
        </ol>
        <div className="baris"><code className="alamat">{sumberMcp()}</code><Salin teks={sumberMcp()} label="Salin alamat" /></div>
        {!publikHttps() && <p className="peringatan">Alamat ini belum publik, jadi Claude di web dan HP belum bisa menjangkaunya. Isi PUBLIC_URL dengan alamat HTTPS server.</p>}
        {klien.map((k) => (
          <Form key={k.id} aksi={aksiCabut} className="antara">
            <span>{k.nama}, tersambung {lengkapWib(k.dibuat_pada)}</span>
            <input type="hidden" name="id" value={k.id} />
            <TombolYakin label="Cabut" tanya="Cabut akses?" ya="Ya, cabut" value="cabut" />
          </Form>
        ))}
      </section>}

      {bagian === "akun" && <section>
        <div><h2>Akun media sosial</h2><p className="redup">Token dibuat di Meta for Developers. Setelah disimpan, token dienkripsi dan tidak ditampilkan lagi.</p></div>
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
                      <FormToken p={p} ganti />
                      <Form aksi={aksiPutus}><input type="hidden" name="platform" value={p} /><TombolYakin label="Putuskan akun" tanya="Putuskan akun ini?" ya="Ya, putuskan" value="putus" /></Form>
                    </div>
                  </details>
                ) : (
                  <details><summary>Sambungkan</summary>
                    <div className="tumpuk rapat"><p className="redup kecil">{IZIN[p]}</p><FormToken p={p} ganti={false} /></div>
                  </details>
                )}
              </li>
            );
          })}
        </ul>
        <div><h2>Aplikasi Meta</h2><p className="redup">Isi sebelum menyambungkan Facebook, supaya tokennya tahan lama. Salin dari App settings &gt; Basic di Meta.</p></div>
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
