"use client";
import { useState } from "react";
import { angkaPenuh, angkaRingkas, skala } from "@/lib/angka";
import type { Batang } from "@/lib/statistik";

/** Grafik batang satu seri. Panah kiri dan kanan memilih batang, sama seperti menyorotnya. */
export function Grafik({ data, nama, satuan }: { data: Batang[]; nama: string; satuan: string }) {
  const [pilih, setPilih] = useState<number | null>(null);
  const garis = skala(Math.max(...data.map((d) => d.nilai)));
  const atas = garis.at(-1)!;
  const puncak = data.reduce((a, d, i) => (d.nilai > data[a].nilai ? i : a), 0);
  const tengah = Math.floor((data.length - 1) / 2);
  const x = (i: number) => ((i + 0.5) / data.length) * 100;
  const s = pilih === null ? null : data[pilih];
  const tombol = (e: React.KeyboardEvent) => {
    const kini = pilih ?? data.length - 1;
    const ke = { ArrowLeft: kini - 1, ArrowRight: kini + 1, Home: 0, End: data.length - 1 }[e.key];
    if (e.key === "Escape") setPilih(null);
    if (ke === undefined) return;
    e.preventDefault();
    setPilih(Math.min(data.length - 1, Math.max(0, ke)));
  };
  return (
    <>
      <div className="grafik">
        <div className="grafik-y" aria-hidden="true">{garis.map((g) => <span key={g} style={{ bottom: `${(g / atas) * 100}%` }}>{angkaRingkas(g)}</span>)}</div>
        <div className="grafik-bidang" role="group" tabIndex={0} aria-label={`${nama}. Tekan panah kiri atau kanan untuk membaca angkanya.`}
          onKeyDown={tombol} onFocus={(e) => e.target.matches(":focus-visible") && setPilih((v) => v ?? data.length - 1)} onBlur={() => setPilih(null)} onPointerLeave={() => setPilih(null)}>
          {garis.map((g) => <i key={g} className="grafik-garis" style={{ bottom: `${(g / atas) * 100}%` }} />)}
          <div className="grafik-batang" aria-hidden="true">
            {data.map((d, i) => (
              <span key={d.mulai} className={pilih === i ? "sorot" : ""} onPointerEnter={() => setPilih(i)} onPointerDown={() => setPilih(i)}>
                {d.nilai > 0 && <b style={{ height: `${(d.nilai / atas) * 100}%` }} />}
              </span>
            ))}
          </div>
          {s ? (
            <div className="grafik-info" style={{ left: `${x(pilih!)}%`, transform: `translateX(-${x(pilih!)}%)` }}><strong>{angkaPenuh(s.nilai)}</strong> {satuan}<small>{s.label}</small></div>
          ) : data[puncak].nilai > 0 && (
            <span className="grafik-puncak" aria-hidden="true" style={{ left: `${x(puncak)}%`, bottom: `${(data[puncak].nilai / atas) * 100}%`, transform: `translateX(-${x(puncak)}%)` }}>{angkaRingkas(data[puncak].nilai)}</span>
          )}
          <span className="hanya-pembaca" aria-live="polite">{s && `${s.label}: ${angkaPenuh(s.nilai)} ${satuan}`}</span>
        </div>
        <div className="grafik-x" aria-hidden="true">{[0, tengah, data.length - 1].map((i) => <span key={i}>{data[i].label.split(" – ")[0]}</span>)}</div>
      </div>
      <details><summary>Lihat sebagai tabel</summary>
        <table className="tabel"><thead><tr><th scope="col">{data[0].label.includes("–") ? "Minggu" : "Tanggal"}</th><th scope="col">Tambahan dilihat</th></tr></thead>
          <tbody>{[...data].reverse().map((d) => <tr key={d.mulai}><td>{d.label}</td><td>{angkaPenuh(d.nilai)}</td></tr>)}</tbody></table>
      </details>
    </>
  );
}
