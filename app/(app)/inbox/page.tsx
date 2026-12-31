import Link from "next/link";
import { Cap } from "@/components/Kartu";
import { semuaAkun } from "@/lib/akun";
import { wajibMasuk } from "@/lib/auth";
import { daftarPercakapan } from "@/lib/inbox";
import { NAMA } from "@/lib/platform";
import { lengkapWib } from "@/lib/waktu";

export const metadata = { title: "Inbox" };
export default async function Inbox() {
  await wajibMasuk();
  const [daftar, akun] = await Promise.all([daftarPercakapan(), semuaAkun()]);
  const ada = akun.filter((a) => a.platform !== "threads");
  return (
    <>
      <header className="kepala"><h1>Inbox</h1></header>
      {ada.filter((a) => a.inbox_kesalahan).map((a) => <p key={a.platform} className="peringatan">DM {NAMA[a.platform]} tidak bisa dibaca. {a.inbox_kesalahan}</p>)}
      {daftar.length ? (
        <ul className="daftar">{daftar.map((p) => (
          <li key={p.id} className="kartu"><Link className="kartu-tautan" href={`/inbox/${p.id}`}><div className="kartu-teks">
            <div className="baris rapat"><Cap p={p.platform} />{p.belum_dibaca && <span className="status terjadwal">Baru</span>}{p.balasan_siap && <span className="status draf">Balasan siap</span>}</div>
            <strong>{p.peserta_nama}</strong><p className="cuplikan">{p.cuplikan}</p><p className="kecil redup">{lengkapWib(p.terakhir_pada)}</p>
          </div></Link></li>
        ))}</ul>
      ) : <p className="kosong">{ada.length ? "Belum ada pesan. Inbox diperbarui setiap 5 menit." : <>Sambungkan Instagram atau Halaman Facebook di <Link href="/pengaturan#akun">Pengaturan</Link> untuk melihat DM.</>}</p>}
      <p className="redup kecil">DM Threads hanya bisa dibuka lewat aplikasi Threads.</p>
    </>
  );
}
