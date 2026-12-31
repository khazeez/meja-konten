"use client";
import Link from "next/link";
import { useState } from "react";
import { NAMA, type Platform } from "@/lib/platform";

/** "sekarang": aplikasi yang menerbitkan. "setujui": disetujui dulu, lalu pemilik menerbitkan sendiri. */
export type CaraPosting = "sekarang" | "setujui";

/** Tombol posting yang selalu terlihat. Akun yang belum tersambung diberi jalan lain, bukan disembunyikan. */
export function PostingSekarang({ p, akun, tersambung, mati, pilih }: {
  p: Platform; akun: string; tersambung: boolean; mati: boolean;
  /** Tanpa ini, tombolnya mengirim form tempat ia berada. */
  pilih?: (cara: CaraPosting) => void;
}) {
  const [buka, setBuka] = useState(false);
  if (!buka) return <button type="button" className="tombol buka-posting" disabled={mati} onClick={() => setBuka(true)}>Posting sekarang</button>;
  const cara: CaraPosting = tersambung ? "sekarang" : "setujui";
  const tanya = tersambung ? `Terbit ke ${akun} sekarang?` : `Akun ${NAMA[p]} belum tersambung, jadi aplikasi belum bisa memostingnya.`;
  return (
    <div className="posting" role="group" aria-label={tanya}>
      <p>{tanya}</p>
      <div className="baris">
        {!tersambung && <Link className="tombol" href="/pengaturan?bagian=akun">Sambungkan akun</Link>}
        <button type={pilih ? "button" : "submit"} className="tombol" name="aksi" value={cara} disabled={mati} autoFocus onClick={pilih && (() => { setBuka(false); pilih(cara); })}>
          {tersambung ? "Ya, terbitkan" : "Setujui, saya posting sendiri"}
        </button>
        <button type="button" className="teks" onClick={() => setBuka(false)}>Batal</button>
      </div>
    </div>
  );
}
