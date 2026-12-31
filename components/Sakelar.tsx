"use client";
import { startTransition, useActionState, useOptimistic } from "react";
import { aksiIzin, type Hasil } from "@/app/aksi";
import { Pesan } from "./Form";
import { kabari } from "./Toast";

/** Izin satu sambungan AI. Langsung berlaku saat digeser, dan kembali sendiri bila gagal disimpan. */
export function SakelarIzin({ id, nama, nyala }: { id: string; nama: string; nyala: boolean }) {
  const [tampil, setTampil] = useOptimistic(nyala);
  const [h, kirim, jalan] = useActionState(async (s: Hasil, f: FormData) => {
    const r = await aksiIzin(s, f);
    if (r.ok) kabari(r.ok);
    return r;
  }, {});
  return (
    <div>
      <button type="button" role="switch" aria-checked={tampil} className="sakelar" disabled={jalan} onClick={() => startTransition(() => {
        const f = new FormData();
        f.set("id", id);
        f.set("aksi", tampil ? "mati" : "nyala");
        setTampil(!tampil);
        kirim(f);
      })}>
        <span className="sakelar-isi"><strong>Boleh atur jadwal, posting, dan hapus</strong><span className="redup kecil">Yang diposting hanya konten yang sudah kamu setujui</span></span>
        <span className="sakelar-rel" aria-hidden="true" />
        <span className="hanya-pembaca">untuk {nama}</span>
      </button>
      <Pesan h={h} />
    </div>
  );
}
