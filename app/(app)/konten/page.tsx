import Link from "next/link";
import { KartuTopik, perTopik } from "@/components/Kartu";
import { wajibMasuk } from "@/lib/auth";
import { daftarDraf } from "@/lib/konten";
import { LABEL_STATUS, type Status } from "@/lib/platform";

export const metadata = { title: "Konten" };
const SARING: Status[] = ["draf", "disetujui", "terjadwal", "terbit", "gagal"];

export default async function DaftarKonten({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  await wajibMasuk();
  const { status } = await searchParams;
  const aktif = SARING.find((s) => s === status) ?? null;
  const draf = await daftarDraf(aktif ? (aktif === "terjadwal" ? ["terjadwal", "memproses"] : [aktif]) : null);
  return (
    <>
      <header className="kepala">
        <h1>Konten</h1>
        <div className="baris"><Link className="tombol" href="/pustaka">Pustaka media</Link><Link className="tombol utama" href="/konten/baru">Tulis konten</Link></div>
      </header>
      <nav className="saring" aria-label="Saring status">
        <Link href="/konten" aria-current={!aktif ? "page" : undefined}>Semua</Link>
        {SARING.map((s) => <Link key={s} href={`/konten?status=${s}`} aria-current={aktif === s ? "page" : undefined}>{LABEL_STATUS[s]}</Link>)}
      </nav>
      {draf.length ? <ul className="daftar">{perTopik(draf).map((t) => <KartuTopik key={t[0].konten_id} draf={t} />)}</ul>
        : <p className="kosong">{aktif ? `Tidak ada konten berstatus ${LABEL_STATUS[aktif].toLowerCase()}.` : "Belum ada konten. Minta Claude membuatnya dari satu topik, atau tulis sendiri."}</p>}
    </>
  );
}
