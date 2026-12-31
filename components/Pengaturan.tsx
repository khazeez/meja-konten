"use client";
import { useActionState, useState } from "react";
import { aksiSambung } from "@/app/aksi";
import type { Platform } from "@/lib/platform";
import { kirimForm, Pesan } from "./Form";

export function FormToken({ p, ganti }: { p: Platform; ganti: boolean }) {
  const [h, kirim, jalan] = useActionState(aksiSambung, {});
  return (
    <form className="tumpuk rapat" onSubmit={(e) => { e.preventDefault(); kirimForm(e, kirim); }}>
      <input type="hidden" name="platform" value={p} />
      <label htmlFor={`token-${p}`}>{ganti ? "Token baru" : "Token akses"}</label>
      <input id={`token-${p}`} name="token" type="password" autoComplete="off" required />
      {h.halaman && (
        <><label htmlFor="halaman">Pilih Halaman</label>
          <select id="halaman" name="halaman">{h.halaman.map((x) => <option key={x.id} value={x.id}>{x.nama}</option>)}</select></>
      )}
      <div><button className="tombol" disabled={jalan}>{jalan ? "Memeriksa ke Meta" : h.halaman ? "Sambungkan Halaman ini" : ganti ? "Ganti token" : "Sambungkan"}</button></div>
      <Pesan h={h} />
    </form>
  );
}

export function ContohCaption({ awal }: { awal: string[] }) {
  const [isi, setIsi] = useState(() => (awal.length ? awal : [""]).map((t, i) => ({ k: i, t })));
  return (
    <div className="tumpuk rapat">
      <span className="label">Contoh caption</span>
      <p className="redup kecil">Isi 5–10 caption yang kamu suka supaya gaya Claude mendekati gayamu.</p>
      {isi.map((c, i) => (
        <div key={c.k}>
          <textarea name="contoh" rows={3} defaultValue={c.t} aria-label={`Contoh caption ${i + 1}`} />
          {isi.length > 1 && <button type="button" className="teks" onClick={() => setIsi(isi.filter((x) => x.k !== c.k))}>Hapus contoh {i + 1}</button>}
        </div>
      ))}
      <div><button type="button" className="tombol" onClick={() => setIsi([...isi, { k: Math.max(...isi.map((x) => x.k)) + 1, t: "" }])}>Tambah contoh</button></div>
    </div>
  );
}
