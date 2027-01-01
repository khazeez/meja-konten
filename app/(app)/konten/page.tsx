import Link from "next/link";
import { KartuTopik, perTopik } from "@/components/Kartu";
import { brandAktif } from "@/lib/aktif";
import { wajibMasuk } from "@/lib/auth";
import { daftarDraf } from "@/lib/konten";
import type { Status } from "@/lib/platform";

export const metadata = { title: "Konten" };
const SARING: Record<string, { nama: string; status: Status[]; kosong: string }> = {
  draf: { nama: "Draf", status: ["draf"], kosong: "Tidak ada draf. Semuanya sudah beres." },
  terjadwal: { nama: "Terjadwal", status: ["terjadwal", "memproses", "disetujui"], kosong: "Belum ada yang dijadwalkan." },
  terbit: { nama: "Terbit", status: ["terbit"], kosong: "Belum ada yang terbit." },
  ditolak: { nama: "Ditolak", status: ["ditolak"], kosong: "Tidak ada yang ditolak." },
  gagal: { nama: "Gagal", status: ["gagal"], kosong: "Tidak ada yang gagal." },
};

export default async function DaftarKonten({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  await wajibMasuk();
  const { status = "" } = await searchParams;
  const aktif = Object.hasOwn(SARING, status) ? SARING[status] : null;
  const draf = await daftarDraf((await brandAktif()).aktif.id, aktif?.status ?? null);
  return (
    <>
      <header className="kepala">
        <h1>Konten</h1>
        <div className="baris empat"><Link className="tombol" href="/persetujuan">Persetujuan</Link><Link className="tombol" href="/ide">Ide</Link><Link className="tombol" href="/pustaka">Foto dan video</Link><Link className="tombol utama" href="/konten/baru">Tulis konten</Link></div>
      </header>
      <nav className="saring" aria-label="Saring status">
        <Link href="/konten" aria-current={!aktif ? "page" : undefined}>Semua</Link>
        {Object.entries(SARING).map(([k, s]) => <Link key={k} href={`/konten?status=${k}`} aria-current={aktif === s ? "page" : undefined}>{s.nama}</Link>)}
      </nav>
      {draf.length ? <ul className="daftar">{perTopik(draf).map((t) => <KartuTopik key={t[0].konten_id} draf={t} />)}</ul>
        : <p className="kosong">{aktif?.kosong ?? "Belum ada konten. Kirim satu topik ke asisten AI, atau tulis sendiri."}</p>}
    </>
  );
}
