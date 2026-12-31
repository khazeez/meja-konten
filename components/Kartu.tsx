import Link from "next/link";
import { aksiHapusKonten } from "@/app/aksi";
import type { Draf } from "@/lib/konten";
import { LABEL_STATUS, NAMA, periksa, type Platform, type Status } from "@/lib/platform";
import { lengkapWib } from "@/lib/waktu";
import { Thumb } from "./Editor";
import { Form, TombolYakin } from "./Form";
import { IkonPlatform } from "./Ikon";

export const Cap = ({ p }: { p: Platform }) => <span className="cap"><IkonPlatform p={p} />{NAMA[p]}</span>;
export const StatusChip = ({ s }: { s: Status }) => <span className={`status ${s}`}>{LABEL_STATUS[s]}</span>;

export function perTopik(draf: Draf[]): Draf[][] {
  const m = new Map<string, Draf[]>();
  for (const d of draf) m.set(d.konten_id, [...(m.get(d.konten_id) ?? []), d]);
  return [...m.values()];
}

/** Yang paling butuh perhatian menentukan status satu topik. */
const URUTAN: Status[] = ["gagal", "draf", "memproses", "terjadwal", "disetujui", "terbit", "ditolak"];

function ringkasan(draf: Draf[], s: Status): string {
  const sama = draf.filter((d) => d.status === s);
  const waktu = (d: Draf) => d.terbit_pada ?? d.jadwal;
  if (s === "gagal") return `${sama.map((d) => NAMA[d.platform]).join(", ")} gagal terbit`;
  if (s === "ditolak") return "Tidak dipakai";
  if (s === "draf") {
    if (sama.some((d) => d.catatan_revisi)) return "Kamu minta revisi";
    if (sama.every((d) => !d.teks.trim() && !d.media.length)) return "Belum ada tulisan";
    const kurang = sama.find((d) => periksa(d.platform, d.teks, d.media).length);
    if (!kurang) return "Menunggu persetujuanmu";
    return kurang.platform === "instagram" && !kurang.media.length ? "Instagram butuh foto atau video" : `${NAMA[kurang.platform]} belum lengkap`;
  }
  const awal = sama.map(waktu).filter((w): w is Date => !!w).sort((a, b) => a.getTime() - b.getTime())[0];
  if (s === "memproses") return "Sedang dikirim";
  if (!awal) return "Disetujui, belum dijadwalkan";
  return s === "terbit" ? `Terbit ${lengkapWib(awal)}` : `Akan terbit ${lengkapWib(awal)}`;
}

/** Hapus satu topik beserta semua versinya. */
export function HapusKonten({ id, topik, terbit, ringkas }: { id: string; topik: string; terbit: boolean; ringkas?: boolean }) {
  return (
    <Form aksi={aksiHapusKonten} className={ringkas ? "hapus" : undefined}>
      <input type="hidden" name="id" value={id} />
      {!ringkas && <input type="hidden" name="pulang" value="ya" />}
      <TombolYakin value="hapus" ya="Ya, hapus" nama={`Hapus ${topik}`} className={ringkas ? "sampah" : "tombol bahaya"}
        tanya={terbit ? "Hapus dari aplikasi? Postingan yang sudah terbit tetap ada." : "Hapus untuk semua platform?"}
        label={ringkas ? <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M10 7V4.5h4V7M7 7l.8 12.5h8.4L17 7M10.3 10.5v5.5M13.7 10.5v5.5" /></svg> : "Hapus konten"} />
    </Form>
  );
}

/** Satu topik, satu baris, beserta semua platformnya. */
export function KartuTopik({ draf }: { draf: Draf[] }) {
  const [awal] = draf;
  const media = draf.flatMap((d) => d.media)[0];
  const status = URUTAN.find((s) => draf.some((d) => d.status === s))!;
  const tuju = draf.find((d) => d.status === status)!;
  return (
    <li className="baris-topik">
      <Link href={`/konten/${awal.konten_id}?p=${tuju.platform}`} className="topik">
        <span className="topik-media">{media && <Thumb m={media} />}</span>
        <span className="topik-isi"><strong>{awal.topik}</strong><span className="redup">{ringkasan(draf, status)}</span></span>
        <span className="ikon-baris">{draf.map((d) => <IkonPlatform key={d.id} p={d.platform} />)}</span>
        <StatusChip s={status} />
      </Link>
      <HapusKonten id={awal.konten_id} topik={awal.topik} terbit={draf.some((d) => d.status === "terbit")} ringkas />
    </li>
  );
}
