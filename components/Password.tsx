"use client";
import { useState } from "react";
export function Password({ id = "password", baru }: { id?: string; baru?: boolean }) {
  const [lihat, setLihat] = useState(false);
  return (
    <div className="sandi">
      <input id={id} name={id} type={lihat ? "text" : "password"} autoComplete={baru ? "new-password" : "current-password"} minLength={baru ? 8 : undefined} maxLength={200} required />
      <button type="button" onClick={() => setLihat(!lihat)} aria-pressed={lihat} aria-label="Tampilkan password">{lihat ? "Tutup" : "Lihat"}</button>
    </div>
  );
}
