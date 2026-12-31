"use client";
import { useRouter, useSearchParams } from "next/navigation";
import type { ReactNode } from "react";
import type { Platform } from "@/lib/platform";
import { formatTanggal } from "@/lib/waktu";
import { IkonPlatform } from "./Ikon";

export type IsiHari = { jumlah: number; nada: "akan" | "selesai" | "gagal"; platform: Platform[]; daftar: ReactNode };
const KET = { akan: "", selesai: ", semua sudah terbit", gagal: ", ada yang gagal" };

/** Semua isi bulan ini sudah dikirim server, jadi memilih tanggal tidak perlu memuat ulang. */
export function KalenderBulan({ hari, isi, bulan, hariIni, awal, kosong }: {
  hari: string[]; isi: Record<string, IsiHari>; bulan: string; hariIni: string; awal: string; kosong: Record<string, ReactNode>;
}) {
  const router = useRouter();
  const minta = useSearchParams().get("tanggal");
  // Alamat halaman menjadi satu-satunya sumber tanggal terpilih, jadi tombol kembali dan "Hari ini" selalu cocok.
  const pilih = minta && hari.includes(minta) ? minta : awal;
  const buka = (t: string) => {
    const url = `/kalender?tanggal=${t}`;
    if (t.slice(0, 7) === bulan) history.replaceState(null, "", url);
    else router.push(url, { scroll: false });
  };
  const dipilih = isi[pilih];
  return (
    <div className="kalender">
      <div className="bulan">
        {["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"].map((h) => <span key={h} className="nama-hari">{h}</span>)}
        {hari.map((t) => {
          const x = isi[t];
          return (
            <button key={t} type="button" onClick={() => buka(t)} aria-pressed={t === pilih}
              className={`sel${t.slice(0, 7) !== bulan ? " luar" : ""}${t === hariIni ? " kini" : ""}`}
              aria-label={`${formatTanggal(t, { weekday: "long", day: "numeric", month: "long" })}${t === hariIni ? ", hari ini" : ""}, ${x ? `${x.jumlah} postingan${KET[x.nada]}` : "kosong"}`}>
              <span className="sel-tgl">{Number(t.slice(8))}</span>
              {x && <span className={`sel-jumlah ${x.nada}`}>{x.jumlah}</span>}
              {x && <span className="ikon-baris">{x.platform.map((p) => <IkonPlatform key={p} p={p} />)}</span>}
            </button>
          );
        })}
      </div>
      <section className="hari" aria-live="polite">
        <div>
          <h2>{formatTanggal(pilih, { weekday: "long", day: "numeric", month: "long" })}</h2>
          <p className="redup kecil">{pilih === hariIni && "Hari ini, "}{dipilih ? `${dipilih.jumlah} postingan` : "belum ada postingan"}</p>
        </div>
        {dipilih?.daftar}
        {kosong[pilih]}
      </section>
    </div>
  );
}
