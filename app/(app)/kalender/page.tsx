import Link from "next/link";
import { aksiDraf } from "@/app/aksi";
import { Form } from "@/components/Form";
import { IkonPlatform } from "@/components/Ikon";
import { Cap, StatusChip } from "@/components/Kartu";
import { wajibMasuk } from "@/lib/auth";
import { drafAntara, type Draf } from "@/lib/konten";
import { dariWib, formatTanggal, geserBulan, geserHari, jamWib, keInputWib, seninDari, tanggalSah, tanggalWib } from "@/lib/waktu";

export const metadata = { title: "Kalender" };
type Cari = { mode?: string; tanggal?: string };

export default async function Kalender({ searchParams }: { searchParams: Promise<Cari> }) {
  await wajibMasuk();
  const c = await searchParams;
  const hariIni = tanggalWib(new Date());
  const tanggal = tanggalSah(c.tanggal) ? c.tanggal : hariIni;
  const bulanan = c.mode === "bulan";
  const awal = seninDari(bulanan ? `${tanggal.slice(0, 7)}-01` : tanggal);
  const akhirBulan = geserHari(geserBulan(tanggal, 1), -1);
  const jumlah = bulanan ? Math.ceil((Date.parse(akhirBulan) - Date.parse(awal) + 86_400_000) / (7 * 86_400_000)) * 7 : 7;
  const hari = Array.from({ length: jumlah }, (_, i) => geserHari(awal, i));
  const draf = await drafAntara(dariWib(`${awal}T00:00`)!, dariWib(`${geserHari(awal, jumlah)}T00:00`)!);
  const per = new Map<string, Draf[]>();
  for (const d of draf) {
    const t = tanggalWib((d.terbit_pada ?? d.jadwal)!);
    per.set(t, [...(per.get(t) ?? []), d]);
  }
  const url = (mode: string, t: string) => `/kalender?mode=${mode}&tanggal=${t}`;
  const mode = bulanan ? "bulan" : "minggu";
  const geser = (n: number) => (bulanan ? geserBulan(tanggal, n) : geserHari(awal, 7 * n));
  const judul = bulanan ? formatTanggal(tanggal, { month: "long", year: "numeric" })
    : `${formatTanggal(awal, { day: "numeric", month: "short" })} – ${formatTanggal(hari[6], { day: "numeric", month: "short", year: "numeric" })}`;

  return (
    <>
      <header className="kepala">
        <h1>Kalender</h1>
        <nav className="saring" aria-label="Tampilan">
          <Link href={url("minggu", tanggal)} aria-current={!bulanan ? "page" : undefined}>Per minggu</Link>
          <Link href={url("bulan", tanggal)} aria-current={bulanan ? "page" : undefined}>Per bulan</Link>
        </nav>
      </header>
      <div className="antara navigasi">
        <Link className="tombol" href={url(mode, geser(-1))} aria-label="Sebelumnya">←</Link>
        <h2>{judul}</h2>
        <Link className="tombol" href={url(mode, geser(1))} aria-label="Berikutnya">→</Link>
      </div>
      {bulanan ? (
        <>
          <div className="bulan">
            {["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"].map((h) => <span key={h} className="nama-hari">{h}</span>)}
            {hari.map((t) => {
              const isi = per.get(t) ?? [];
              return (
                <Link key={t} href={url("bulan", t)} scroll={false}
                  className={`sel${t.slice(0, 7) !== tanggal.slice(0, 7) ? " luar" : ""}${t === hariIni ? " kini" : ""}`}
                  aria-current={t === tanggal ? "date" : undefined}
                  aria-label={`${formatTanggal(t, { day: "numeric", month: "long" })}, ${isi.length} konten`}>
                  <span>{Number(t.slice(8))}</span>
                  <span className="titik-titik">{isi.slice(0, 4).map((d) => <IkonPlatform key={d.id} p={d.platform} />)}</span>
                </Link>
              );
            })}
          </div>
          <Hari t={tanggal} isi={per.get(tanggal) ?? []} kini={tanggal === hariIni} />
        </>
      ) : <div className="minggu">{hari.map((t) => <Hari key={t} t={t} isi={per.get(t) ?? []} kini={t === hariIni} />)}</div>}
    </>
  );
}

function Hari({ t, isi, kini }: { t: string; isi: Draf[]; kini: boolean }) {
  return (
    <section className="hari">
      <h3>{formatTanggal(t, { weekday: "long", day: "numeric", month: "short" })}{kini && <span className="kini-label"> Hari ini</span>}</h3>
      {isi.length === 0 ? <p className="redup kecil">Belum ada konten</p> : (
        <ul className="daftar">{isi.map((d) => (
          <li key={d.id} className="acara">
            <time>{jamWib((d.terbit_pada ?? d.jadwal)!)}</time>
            <div>
              <Link href={`/konten/${d.konten_id}?p=${d.platform}`}><strong>{d.topik}</strong></Link>
              <div className="baris rapat"><Cap p={d.platform} /><StatusChip s={d.status} /></div>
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
        ))}</ul>
      )}
    </section>
  );
}
