"use client";
import { useActionState, useState } from "react";
import { aksiAplikasi, aksiSambung, aksiTelegram } from "@/app/aksi";
import type { Platform } from "@/lib/platform";
import { kirimForm, Pesan } from "./Form";
import { kabari } from "./Toast";

const denganKabar = (aksi: typeof aksiSambung): typeof aksiSambung => async (s, f) => {
  const r = await aksi(s, f);
  if (r.ok) kabari(r.ok);
  return r;
};
/** Peramban mengabaikan "off" dan mengisi password yang tersimpan; "new-password" mencegahnya. */
const RAHASIA = { type: "password", autoComplete: "new-password", "data-1p-ignore": true, "data-lpignore": "true", "data-bwignore": true } as const;
const sambung = denganKabar(aksiSambung);
const aplikasi = denganKabar(aksiAplikasi);

export function FormToken({ brand, p, ganti }: { brand: number; p: Platform; ganti: boolean }) {
  const [h, kirim, jalan] = useActionState(sambung, {});
  return (
    <form className="tumpuk rapat" onSubmit={(e) => { e.preventDefault(); kirimForm(e, kirim); }}>
      <input type="hidden" name="brand" value={brand} />
      <input type="hidden" name="platform" value={p} />
      <label htmlFor={`token-${p}`}>{ganti ? "Token baru" : "Token akses"}</label>
      <input id={`token-${p}`} name="token" {...RAHASIA} placeholder="Tempel token dari Meta" required />
      {h.halaman && (
        <><label htmlFor="halaman">Pilih Halaman</label>
          <select id="halaman" name="halaman">{h.halaman.map((x) => <option key={x.id} value={x.id}>{x.nama}</option>)}</select></>
      )}
      <div><button className="tombol utama" disabled={jalan}>{jalan ? "Memeriksa ke Meta" : h.halaman ? "Sambungkan Halaman ini" : ganti ? "Ganti token" : "Sambungkan"}</button></div>
      <Pesan h={h} />
    </form>
  );
}

const telegram = denganKabar(aksiTelegram);
export function FormBot({ ganti }: { ganti: boolean }) {
  const [h, kirim, jalan] = useActionState(telegram, {});
  return (
    <form className="tumpuk rapat" onSubmit={(e) => { e.preventDefault(); kirimForm(e, kirim); }}>
      <input type="hidden" name="aksi" value="bot" />
      <label htmlFor="token-bot">{ganti ? "Token bot baru" : "Token bot"}</label>
      <input id="token-bot" name="token" {...RAHASIA} placeholder="Tempel token dari BotFather" required />
      <div><button className="tombol utama" disabled={jalan}>{jalan ? "Memeriksa ke Telegram" : "Simpan"}</button></div>
      <Pesan h={h} />
    </form>
  );
}

export function FormAplikasi({ ganti }: { ganti: boolean }) {
  const [h, kirim, jalan] = useActionState(aplikasi, {});
  return (
    <form className="tumpuk rapat" onSubmit={(e) => { e.preventDefault(); kirimForm(e, kirim); }}>
      <label htmlFor="app-id">{ganti ? "App ID baru" : "App ID"}</label>
      <input id="app-id" name="app_id" inputMode="numeric" autoComplete="off" placeholder="Contoh: 123456789012345" required />
      <label htmlFor="app-secret">{ganti ? "App Secret baru" : "App Secret"}</label>
      <input id="app-secret" name="app_secret" {...RAHASIA} placeholder="Tempel App Secret dari Meta" required />
      <div><button className="tombol utama" disabled={jalan}>{jalan ? "Memeriksa ke Meta" : "Simpan"}</button></div>
      <Pesan h={h} />
    </form>
  );
}

export function ContohCaption({ awal }: { awal: string[] }) {
  const [isi, setIsi] = useState(() => (awal.length ? awal : [""]).map((t, i) => ({ k: i, t })));
  return (
    <details className="contoh" open={!awal.length}><summary>Contoh caption{awal.length > 0 && ` (${awal.length})`}</summary>
    <div className="tumpuk rapat">
      <p className="redup kecil">Tempel 5–10 caption yang kamu suka. AI akan meniru gayanya.</p>
      <div className="contoh-isi">{isi.map((c, i) => (
        <div key={c.k}>
          <textarea name="contoh" rows={3} defaultValue={c.t} aria-label={`Contoh caption ${i + 1}`} />
          {isi.length > 1 && <button type="button" className="teks" onClick={() => setIsi(isi.filter((x) => x.k !== c.k))}>Hapus contoh {i + 1}</button>}
        </div>
      ))}</div>
      <div><button type="button" className="tombol" onClick={() => setIsi([...isi, { k: Math.max(...isi.map((x) => x.k)) + 1, t: "" }])}>Tambah contoh</button></div>
    </div>
    </details>
  );
}
