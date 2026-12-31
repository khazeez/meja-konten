"use client";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import type { MediaRingkas } from "@/lib/platform";

type Jawaban = MediaRingkas & { galat?: string; url?: string };
const GAGAL = "Unggahan gagal. Coba lagi.";
const TIPE: Record<string, string> = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", mp4: "video/mp4", mov: "video/quicktime" };

async function minta(url: string, isi: unknown): Promise<Jawaban> {
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(isi) });
  const j = (await r.json().catch(() => null)) as Jawaban | null;
  if (!r.ok || !j) throw new Error(j?.galat ?? GAGAL);
  return j;
}

/** XHR dipakai karena fetch belum melaporkan kemajuan unggahan. */
function kirimBerkas(metode: string, url: string, berkas: File, kepala: Record<string, string>, maju: (p: number) => void) {
  return new Promise<Jawaban | null>((ok, gagal) => {
    const x = new XMLHttpRequest();
    x.open(metode, url);
    for (const [k, v] of Object.entries(kepala)) x.setRequestHeader(k, v);
    x.upload.onprogress = (e) => e.lengthComputable && maju(Math.round((e.loaded / e.total) * 100));
    x.onerror = () => gagal(new Error("Koneksi terputus saat mengunggah."));
    x.onload = () => {
      let r: Jawaban | null = null;
      try { r = JSON.parse(x.responseText); } catch { /* ditangani di bawah */ }
      if (x.status >= 200 && x.status < 300) ok(r);
      else gagal(new Error(r?.galat ?? GAGAL));
    };
    x.send(berkas);
  });
}

async function kirim(brand: number, berkas: File, maju: (p: number) => void): Promise<MediaRingkas> {
  const { url, id } = await minta("/api/media/mulai", { ukuran: berkas.size });
  if (url) {
    const tipe = berkas.type || TIPE[berkas.name.split(".").pop()?.toLowerCase() ?? ""] || "application/octet-stream";
    await kirimBerkas("PUT", url, berkas, { "content-type": tipe }, maju);
    return minta("/api/media/selesai", { id, nama: berkas.name, brand });
  }
  const r = await kirimBerkas("POST", "/api/media", berkas, {
    "x-nama-berkas": encodeURIComponent(berkas.name), "x-brand": String(brand), "content-type": "application/octet-stream",
  }, maju);
  if (!r) throw new Error(GAGAL);
  return r;
}

export function Unggah({ brand, selesai, luas }: { brand: number; selesai?: (m: MediaRingkas) => void; luas?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const [proses, setProses] = useState("");
  const [galat, setGalat] = useState("");
  const [seret, setSeret] = useState(false);
  async function pilih(daftar: FileList | null) {
    const semua = [...(daftar ?? [])];
    setGalat("");
    for (const [i, b] of semua.entries()) {
      const ke = semua.length > 1 ? ` ${i + 1} dari ${semua.length}` : "";
      setProses(`Mengunggah${ke}`);
      try {
        // Dikirim dulu di baris sendiri: isi selesai?.(...) tidak dijalankan sama sekali bila selesai tidak ada.
        const m = await kirim(brand, b, (p) => setProses(p === 100 ? `Memproses${ke}` : `Mengunggah${ke}, ${p}%`));
        selesai?.(m);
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
      <button type="button" className={luas ? `jatuhkan${seret ? " seret" : ""}` : "tombol"} disabled={!!proses} onClick={() => input.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setSeret(true); }} onDragLeave={() => setSeret(false)}
        onDrop={(e) => { e.preventDefault(); setSeret(false); pilih(e.dataTransfer.files); }}>
        <span aria-live="polite">{proses || (luas ? "Pilih foto atau video" : "Tambah foto atau video")}</span>
        {luas && !proses && <small>atau seret ke sini</small>}
      </button>
      {galat && <p className="galat" role="alert">{galat}</p>}
    </div>
  );
}
