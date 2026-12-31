"use client";
export default function Rusak({ reset }: { reset: () => void }) {
  return <div className="kosong"><h1>Ada yang tidak beres</h1><p>Server tidak bisa memuat halaman ini. Pastikan database berjalan, lalu coba lagi.</p><button className="tombol" onClick={reset}>Coba lagi</button></div>;
}
