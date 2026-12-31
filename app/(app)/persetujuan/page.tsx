import Link from "next/link";
import { Pratinjau } from "@/components/Editor";
import { DaftarPersetujuan } from "@/components/Persetujuan";
import { brandAktif } from "@/lib/aktif";
import { semuaAkun } from "@/lib/akun";
import { wajibMasuk } from "@/lib/auth";
import { ambilBrand } from "@/lib/brand";
import { daftarDraf, type Draf } from "@/lib/konten";
import { alasanDitahan, NAMA } from "@/lib/platform";
import { keInputWib, lengkapWib } from "@/lib/waktu";

export const metadata = { title: "Persetujuan" };

export default async function Persetujuan() {
  await wajibMasuk();
  const { aktif } = await brandAktif();
  const [brand, akun, semua] = await Promise.all([ambilBrand(aktif.id), semuaAkun(aktif.id), daftarDraf(aktif.id, ["draf", "ditolak"], 200)]);
  // Draf kosong belum bisa dinilai, jadi tetap di halaman Konten saja.
  const draf = semua.filter((d) => d.teks.trim() || d.media.length);
  const kini = Date.now();
  const nama = (d: Draf) => akun.find((a) => a.platform === d.platform)?.nama ?? (brand.nama || NAMA[d.platform]);
  const isi = (d: Draf) => {
    const lewat = !!d.usulan_jadwal && d.usulan_jadwal.getTime() <= kini;
    return {
      id: d.id, versi: d.versi, topik: d.topik, platform: d.platform, href: `/konten/${d.konten_id}?p=${d.platform}`,
      salah: alasanDitahan(d.platform, d.teks, d.media, brand.kata_terlarang), catatan: d.catatan_revisi,
      jadwal: d.usulan_jadwal && !lewat ? keInputWib(d.usulan_jadwal) : "",
      lewat: lewat ? lengkapWib(d.usulan_jadwal!) : null,
      tersambung: akun.some((a) => a.platform === d.platform), akun: nama(d),
      pratinjau: <Pratinjau p={d.platform} teks={d.teks} media={d.media} akun={nama(d)} />,
    };
  };
  const pilih = (f: (d: Draf) => boolean) => draf.filter(f).map(isi);
  return (
    <div className="tengah">
      <header>
        <Link href="/konten" className="kembali">← Konten</Link>
        <h1>Menunggu persetujuan</h1>
        <p className="redup">Yang kamu setujui dikunci persis seperti di sini. Kalau teks atau fotonya berubah, kamu diminta menyetujui lagi.</p>
      </header>
      <DaftarPersetujuan key={aktif.id} brand={aktif.id} tunggu={pilih((d) => d.status === "draf" && !d.catatan_revisi)}
        revisi={pilih((d) => d.status === "draf" && !!d.catatan_revisi)} ditolak={pilih((d) => d.status === "ditolak")} />
    </div>
  );
}
