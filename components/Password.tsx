"use client";
import { useState } from "react";
export function Password() {
  const [lihat, setLihat] = useState(false);
  return (
    <div className="sandi">
      <input id="password" name="password" type={lihat ? "text" : "password"} autoComplete="current-password" required autoFocus />
      <button type="button" onClick={() => setLihat(!lihat)} aria-pressed={lihat} aria-label="Tampilkan password">{lihat ? "Tutup" : "Lihat"}</button>
    </div>
  );
}
