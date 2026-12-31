"use client";
import { startTransition, useActionState, useRef, useState, type ReactNode } from "react";
import type { Hasil } from "@/app/aksi";
import { kabari } from "./Toast";

type Aksi = (h: Hasil, f: FormData) => Promise<Hasil>;

export function Pesan({ h }: { h: Hasil }) {
  if (h.galat) return <p className="galat" role="alert">{h.galat}</p>;
  return null;
}

/** Form dengan pesan hasil dan tombol yang terkunci selama proses. Isian tidak hilang saat gagal. */
export function Form({ aksi, children, className, kosongkan }: { aksi: Aksi; children: ReactNode; className?: string; /** Isian dihapus setelah berhasil. */ kosongkan?: boolean }) {
  const form = useRef<HTMLFormElement>(null);
  const [h, kirim, jalan] = useActionState(async (s: Hasil, f: FormData) => {
    const r = await aksi(s, f);
    if (r.ok) kabari(r.ok);
    if (r.ok && kosongkan) form.current?.reset();
    return r;
  }, {});
  return (
    <form
      ref={form}
      className={className}
      onSubmit={(e) => {
        e.preventDefault();
        kirimForm(e, kirim);
      }}
    >
      <fieldset disabled={jalan} className="polos">{children}</fieldset>
      <Pesan h={h} />
    </form>
  );
}

/** Mengirim lewat onSubmit, karena React mengosongkan isian setelah action={...} selesai. */
export function kirimForm(e: React.FormEvent<HTMLFormElement>, kirim: (f: FormData) => void) {
  const f = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
  startTransition(() => kirim(f));
}

/** Tombol yang meminta konfirmasi di tempat sebelum mengirim form. */
export function TombolYakin({ label, tanya, ya, value, className = "tombol", mati, nama }: {
  label: ReactNode; tanya: string; ya: string; value: string; className?: string; mati?: boolean; nama?: string;
}) {
  const [buka, setBuka] = useState(false);
  if (!buka) return <button type="button" className={className} disabled={mati} aria-label={nama} title={nama} onClick={() => setBuka(true)}>{label}</button>;
  return (
    <span className="yakin" role="group" aria-label={tanya}>
      <span>{tanya}</span>
      <button className="tombol bahaya" name="aksi" value={value} autoFocus>{ya}</button>
      <button type="button" className="tombol" onClick={() => setBuka(false)}>Batal</button>
    </span>
  );
}

export function Salin({ teks, label = "Salin teks", className = "tombol" }: { teks: string; label?: string; className?: string }) {
  const [s, setS] = useState<"" | "ok" | "gagal">("");
  return (
    <button type="button" className={className} onClick={async () => {
      try {
        await navigator.clipboard.writeText(teks);
        setS("ok");
      } catch {
        setS("gagal");
      }
      setTimeout(() => setS(""), 2000);
    }}>
      <span aria-live="polite">{s === "ok" ? "Tersalin" : s === "gagal" ? "Gagal menyalin" : label}</span>
    </button>
  );
}
