"use client";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import type { MediaRingkas } from "@/lib/platform";

function kirim(berkas: File, maju: (p: number) => void) {
  // XHR dipakai karena fetch belum melaporkan kemajuan unggahan.
  return new Promise<MediaRingkas>((ok, gagal) => {
    const x = new XMLHttpRequest();
    x.open("POST", "/api/media");
    x.setRequestHeader("x-nama-berkas", encodeURIComponent(berkas.name));
    x.setRequestHeader("content-type", "application/octet-stream");
    x.upload.onprogress = (e) => e.lengthComputable && maju(Math.round((e.loaded / e.total) * 100));
    x.onerror = () => gagal(new Error("Koneksi terputus saat mengunggah."));
    x.onload = () => {
      let r: (MediaRingkas & { galat?: string }) | null = null;
      try { r = JSON.parse(x.responseText); } catch { /* ditangani di bawah */ }
      if (x.status === 200 && r) ok(r);
      else gagal(new Error(r?.galat ?? "Unggahan gagal. Coba lagi."));
    };
    x.send(berkas);
  });
}

export function Unggah({ selesai }: { selesai?: (m: MediaRingkas) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const [proses, setProses] = useState("");
  const [galat, setGalat] = useState("");
  async function pilih(daftar: FileList | null) {
    const semua = [...(daftar ?? [])];
    setGalat("");
    for (const [i, b] of semua.entries()) {
      const ke = semua.length > 1 ? ` ${i + 1} dari ${semua.length}` : "";
      setProses(`Mengunggah${ke}`);
      try {
        selesai?.(await kirim(b, (p) => setProses(p === 100 ? `Memproses${ke}` : `Mengunggah${ke}, ${p}%`)));
      } catch (e) {
        setGalat(`${b.name}: ${(e as Error).message}`);
        break;
      }
    }
    setProses("");
    if (input.current) input.current.value = "";
    router.refresh();
  }
  return (
    <div>
      <input ref={input} type="file" hidden multiple accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime"
        onChange={(e) => pilih(e.target.files)} />
      <button type="button" className="tombol" disabled={!!proses} onClick={() => input.current?.click()}>
        <span aria-live="polite">{proses || "Unggah foto atau video"}</span>
      </button>
      {galat && <p className="galat" role="alert">{galat}</p>}
    </div>
  );
}
