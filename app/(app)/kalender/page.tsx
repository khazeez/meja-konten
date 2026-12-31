import Link from "next/link";
import { aksiDraf } from "@/app/aksi";
import { Form } from "@/components/Form";
import { KalenderBulan, type IsiHari } from "@/components/KalenderBulan";
import { Cap, StatusChip } from "@/components/Kartu";
import { brandAktif } from "@/lib/aktif";
import { wajibMasuk } from "@/lib/auth";
import { drafAntara, type Draf } from "@/lib/konten";
import { PLATFORM } from "@/lib/platform";
import { dariWib, formatTanggal, geserBulan, geserHari, jamWib, keInputWib, seninDari, tanggalSah, tanggalWib } from "@/lib/waktu";

export const metadata = { title: "Kalender" };

export default async function Kalender({ searchParams }: { searchParams: Promise<{ tanggal?: string }> }) {
  await wajibMasuk();
  const { tanggal: minta } = await searchParams;
  const hariIni = tanggalWib(new Date());
  const tanggal = tanggalSah(minta) ? minta : hariIni;
  const bulan = tanggal.slice(0, 7);
  const awal = seninDari(`${bulan}-01`);
  const akhirBulan = geserHari(geserBulan(tanggal, 1), -1);
  const jumlah = Math.ceil((Date.parse(akhirBulan) - Date.parse(awal) + 86_400_000) / (7 * 86_400_000)) * 7;
  const hari = Array.from({ length: jumlah }, (_, i) => geserHari(awal, i));
  const draf = await drafAntara((await brandAktif()).aktif.id, dariWib(`${awal}T00:00`)!, dariWib(`${geserHari(awal, jumlah)}T00:00`)!);
  const per = new Map<string, Draf[]>();
  for (const d of draf) {
    const t = tanggalWib((d.terbit_pada ?? d.jadwal)!);
    per.set(t, [...(per.get(t) ?? []), d]);
  }
  const isi: Record<string, IsiHari> = {};
  for (const [t, l] of per) {
    isi[t] = {
      jumlah: l.length,
      nada: l.some((d) => d.status === "gagal") ? "gagal" : l.every((d) => d.status === "terbit") ? "selesai" : "akan",
      platform: PLATFORM.filter((p) => l.some((d) => d.platform === p)),
      daftar: <ul className="daftar">{l.map((d) => <Acara key={d.id} d={d} />)}</ul>,
    };
  }
  const tulis = Object.fromEntries(hari.filter((t) => t >= hariIni).map((t) =>
    [t, <Link key={t} className="tombol" href={`/konten/baru?tanggal=${t}`}>Tulis untuk tanggal ini</Link>]));
  // Pindah bulan membuka hari ini bila ada di bulan itu, selain itu tanggal satu.
  const tuju = (n: number) => {
    const t = geserBulan(tanggal, n);
    return `/kalender?tanggal=${t.slice(0, 7) === hariIni.slice(0, 7) ? hariIni : t}`;
  };

  return (
    <>
      <header className="kepala">
        <h1>{formatTanggal(tanggal, { month: "long", year: "numeric" })}</h1>
        <nav className="baris geser-bulan" aria-label="Pindah bulan">
          <Link className="tombol" href={tuju(-1)} aria-label="Bulan sebelumnya">←</Link>
          <Link className="tombol" href={`/kalender?tanggal=${hariIni}`}>Hari ini</Link>
          <Link className="tombol" href={tuju(1)} aria-label="Bulan berikutnya">→</Link>
        </nav>
      </header>
      <KalenderBulan hari={hari} isi={isi} bulan={bulan} hariIni={hariIni} awal={tanggal} kosong={tulis} />
    </>
  );
}

function Acara({ d }: { d: Draf }) {
  return (
    <li className="acara">
      <time>{jamWib((d.terbit_pada ?? d.jadwal)!)}</time>
      <div>
        <Link href={`/konten/${d.konten_id}?p=${d.platform}`}><strong>{d.topik}</strong></Link>
        <div className="baris"><Cap p={d.platform} /><StatusChip s={d.status} /></div>
        {["terjadwal", "disetujui"].includes(d.status) && (
          <details><summary>Pindahkan jadwal</summary>
            <Form aksi={aksiDraf}>
              <input type="hidden" name="id" value={d.id} />
              <div className="baris">
                <input type="datetime-local" name="jadwal" aria-label="Jadwal baru (WIB)" defaultValue={keInputWib(d.jadwal!)} required />
                <button className="tombol" name="aksi" value="pindah">Simpan</button>
              </div>
            </Form>
          </details>
        )}
      </div>
    </li>
  );
}
