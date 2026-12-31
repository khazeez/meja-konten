import Link from "next/link";
import { IkonPlatform } from "@/components/Ikon";
import { semuaAkun } from "@/lib/akun";
import { brandAktif } from "@/lib/aktif";
import { wajibMasuk } from "@/lib/auth";
import { daftarPercakapan } from "@/lib/inbox";
import { NAMA } from "@/lib/platform";
import { lengkapWib } from "@/lib/waktu";

export const metadata = { title: "Pesan" };
export default async function Inbox() {
  await wajibMasuk();
  const { id } = (await brandAktif()).aktif;
  const [daftar, akun] = await Promise.all([daftarPercakapan(id), semuaAkun(id)]);
  const ada = akun.filter((a) => a.platform !== "threads");
  return (
    <>
      <header className="kepala"><h1>Pesan</h1></header>
      {ada.filter((a) => a.inbox_kesalahan).map((a) => <p key={a.platform} className="peringatan">DM {NAMA[a.platform]} tidak bisa dibaca. {a.inbox_kesalahan}</p>)}
      {daftar.length ? (
        <ul className="daftar">{daftar.map((p) => (
          <li key={p.id}><Link className="topik" href={`/inbox/${p.id}`}>
            <IkonPlatform p={p.platform} />
            <span className="topik-isi"><strong>{p.peserta_nama}</strong><span className="redup satu-baris">{p.cuplikan}</span><span className="redup kecil">{lengkapWib(p.terakhir_pada)}</span></span>
            {p.balasan_siap ? <span className="status draf">Balasan siap</span> : p.belum_dibaca && <span className="status terjadwal">Baru</span>}
          </Link></li>
        ))}</ul>
      ) : <p className="kosong">{ada.length ? "Belum ada pesan. Pesan diperbarui setiap 5 menit." : <>Sambungkan Instagram atau Halaman Facebook di <Link href="/pengaturan?bagian=akun">Pengaturan</Link> untuk melihat DM.</>}</p>}
      <p className="redup kecil">DM Threads hanya bisa dibuka lewat aplikasi Threads.</p>
    </>
  );
}
