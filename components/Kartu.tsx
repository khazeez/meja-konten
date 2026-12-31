import Link from "next/link";
import type { Draf } from "@/lib/konten";
import { LABEL_STATUS, NAMA, periksa, type Platform, type Status } from "@/lib/platform";
import { lengkapWib } from "@/lib/waktu";
import { Thumb } from "./Editor";
import { IkonPlatform } from "./Ikon";

export const Cap = ({ p }: { p: Platform }) => <span className="cap"><IkonPlatform p={p} />{NAMA[p]}</span>;
export const StatusChip = ({ s }: { s: Status }) => <span className={`status ${s}`}>{LABEL_STATUS[s]}</span>;

export function perTopik(draf: Draf[]): Draf[][] {
  const m = new Map<string, Draf[]>();
  for (const d of draf) m.set(d.konten_id, [...(m.get(d.konten_id) ?? []), d]);
  return [...m.values()];
}

function keterangan(d: Draf) {
  if (d.terbit_pada) return lengkapWib(d.terbit_pada);
  if (d.status === "gagal") return "Perlu diperiksa";
  if (d.jadwal) return lengkapWib(d.jadwal);
  if (d.status !== "draf") return "Belum dijadwalkan";
  if (!d.teks.trim() && !d.media.length) return "Belum ada teks";
  if (d.platform === "instagram" && !d.media.length) return "Butuh foto atau video";
  if (periksa(d.platform, d.teks, d.media).length) return "Perlu diperbaiki";
  return d.usulan_jadwal ? `Usulan ${lengkapWib(d.usulan_jadwal)}` : "Siap disetujui";
}

/** Satu topik beserta semua versinya, supaya topik yang sama tidak tampil berulang. */
export function KartuTopik({ draf }: { draf: Draf[] }) {
  const [awal] = draf;
  const media = draf.flatMap((d) => d.media)[0];
  return (
    <li className="kartu topik">
      <Link href={`/konten/${awal.konten_id}`} className="kartu-tautan">
        <div className="kartu-teks">
          <strong className="topik-judul">{awal.topik}</strong>
          <p className="cuplikan">{draf.find((d) => d.teks.trim())?.teks ?? "Belum ada teks"}</p>
        </div>
        {media && <div className="kartu-media"><Thumb m={media} /></div>}
      </Link>
      <ul className="versi">{draf.map((d) => (
        <li key={d.id}><Link href={`/konten/${d.konten_id}#${d.platform}`}>
          <IkonPlatform p={d.platform} /><span className="versi-nama">{NAMA[d.platform]}</span><span className="versi-ket">{keterangan(d)}</span><StatusChip s={d.status} />
        </Link></li>
      ))}</ul>
    </li>
  );
}

export function BarisDraf({ d, children }: { d: Draf; children?: React.ReactNode }) {
  const waktu = d.terbit_pada ?? d.jadwal;
  return (
    <li className="kartu">
      <Link href={`/konten/${d.konten_id}#${d.platform}`} className="kartu-tautan">
        <div className="kartu-teks">
          <div className="baris rapat"><Cap p={d.platform} /><StatusChip s={d.status} /></div>
          <strong>{d.topik}</strong>
          <p className="cuplikan">{d.teks || "Belum ada teks"}</p>
          {waktu && <p className="kecil redup">{lengkapWib(waktu)}</p>}
          {d.kesalahan && <p className="kecil galat-teks">{d.kesalahan}</p>}
        </div>
        {d.media[0] && <div className="kartu-media"><Thumb m={d.media[0]} /></div>}
      </Link>
      {children}
    </li>
  );
}
