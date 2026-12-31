"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { startTransition, useActionState, useState, type ReactNode } from "react";
import { aksiPersetujuan, type Hasil } from "@/app/aksi";
import { NAMA, type Platform } from "@/lib/platform";
import { Pesan } from "./Form";
import { IkonPlatform } from "./Ikon";
import { PostingSekarang } from "./Posting";
import { kabari } from "./Toast";

export type Usulan = {
  id: string; versi: number; topik: string; platform: Platform; href: string; salah: string[]; catatan: string | null;
  jadwal: string; lewat: string | null; tersambung: boolean; akun: string; pratinjau: ReactNode;
};
type Putusan = "setujui" | "sekarang" | "revisi" | "tolak" | "pulihkan";

export function DaftarPersetujuan({ brand, tunggu, revisi, ditolak }: { brand: number; tunggu: Usulan[]; revisi: Usulan[]; ditolak: Usulan[] }) {
  const [centang, setCentang] = useState<string[]>([]);
  const [jadwal, setJadwal] = useState<Record<string, string>>({});
  /** Draf yang sedang ditulisi catatan revisi. */
  const [tulis, setTulis] = useState<string[]>([]);
  const [catatan, setCatatan] = useState("");
  const router = useRouter();
  const [h, kirim, jalan] = useActionState(async (s: Hasil, f: FormData) => {
    const r = await aksiPersetujuan(s, f);
    if (r.ok) { kabari(r.ok); setCentang([]); setTulis([]); setCatatan(""); }
    const lanjut = f.get("lanjut");
    if (r.ok && lanjut) router.push(String(lanjut));
    return r;
  }, {});

  const pilih = tunggu.filter((u) => centang.includes(u.id));
  const waktu = (u: Usulan) => jadwal[u.id] ?? u.jadwal;
  const putuskan = (aksi: Putusan, l: Usulan[], sendiri?: boolean) => {
    const f = new FormData();
    f.set("brand", String(brand));
    f.set("aksi", aksi);
    f.set("catatan", catatan);
    for (const u of l) { f.append("draf", `${u.id}:${u.versi}`); f.set(`jadwal-${u.id}`, sendiri ? "" : waktu(u)); }
    // Posting sendiri dilanjutkan di halaman kontennya, tempat tulisan dan fotonya bisa disalin.
    if (sendiri) f.set("lanjut", l[0].href);
    startTransition(() => kirim(f));
  };
  const mulaiTulis = (l: Usulan[]) => { setTulis(l.map((u) => u.id)); setCatatan(""); };
  const formCatatan = (l: Usulan[]) => (
    <div className="tumpuk rapat catatan-revisi">
      <label htmlFor="catatan-revisi">Apa yang perlu diperbaiki{l.length > 1 && ` di ${l.length} draf ini`}?</label>
      <textarea id="catatan-revisi" rows={3} maxLength={1000} value={catatan} autoFocus onChange={(e) => setCatatan(e.target.value)} placeholder="Pembukanya terlalu panjang, sebutkan harganya" />
      <div className="baris">
        <button type="button" className="tombol utama" disabled={!catatan.trim()} onClick={() => putuskan("revisi", l)}>Kirim catatan</button>
        <button type="button" className="tombol" onClick={() => setTulis([])}>Batal</button>
      </div>
    </div>
  );
  const kepala = (u: Usulan) => <><IkonPlatform p={u.platform} /><span className="topik-isi"><strong>{u.topik}</strong><span className="redup">{NAMA[u.platform]}</span></span></>;
  const banyak = tulis.length > 1;

  return (
    <fieldset className="polos tumpuk lega" disabled={jalan}>
      <Pesan h={h} />
      {tunggu.length ? (
        <ul className="usulan">
          {tunggu.map((u) => (
            <li key={u.id} className="lembar">
              <label className="usulan-atas">
                <input type="checkbox" checked={centang.includes(u.id)} aria-label={`Pilih ${u.topik}, ${NAMA[u.platform]}`}
                  onChange={(e) => setCentang((l) => (e.target.checked ? [...l, u.id] : l.filter((x) => x !== u.id)))} />
                {kepala(u)}
              </label>
              {u.pratinjau}
              {u.salah.length > 0 && <ul className="peringatan">{u.salah.map((s) => <li key={s}>{s}</li>)}</ul>}
              {!u.salah.length && <div>
                <label htmlFor={`j-${u.id}`}>Jadwal terbit (WIB)</label>
                <input id={`j-${u.id}`} className="waktu" type="datetime-local" value={waktu(u)} onChange={(e) => setJadwal((j) => ({ ...j, [u.id]: e.target.value }))} />
                <p className="redup kecil">{u.lewat && !waktu(u) ? `Usulan ${u.lewat} sudah lewat. ` : ""}{!waktu(u) ? "Kosong berarti disetujui dulu, dijadwalkan nanti." : u.tersambung ? "Terbit otomatis pada waktu ini." : `Akun ${NAMA[u.platform]} belum tersambung, jadi kamu diingatkan untuk posting sendiri.`}</p>
              </div>}
              {!banyak && tulis[0] === u.id ? formCatatan([u]) : (
                <div className="baris usulan-aksi">
                  <button type="button" className="tombol utama" disabled={u.salah.length > 0} onClick={() => putuskan("setujui", [u])}>{waktu(u) ? "Setujui dan jadwalkan" : "Setujui"}</button>
                  <PostingSekarang p={u.platform} akun={u.akun} tersambung={u.tersambung} mati={u.salah.length > 0} pilih={(cara) => putuskan(cara, [u], cara === "setujui")} />
                  <button type="button" className="tombol" onClick={() => mulaiTulis([u])}>Minta revisi</button>
                  <button type="button" className="tombol" onClick={() => putuskan("tolak", [u])}>Tolak</button>
                  <Link className="kecil" href={u.href}>Ubah sendiri</Link>
                </div>
              )}
            </li>
          ))}
        </ul>
      ) : <div className="kosong"><p><strong>Tidak ada yang menunggu.</strong></p><p>Draf baru dari AI muncul di sini untuk kamu periksa.</p></div>}

      {pilih.length > 0 && (
        <div className="bilah-pilih" role="region" aria-label="Aksi untuk yang dipilih">
          {banyak ? formCatatan(tunggu.filter((u) => tulis.includes(u.id))) : <>
            <span><strong>{pilih.length} dipilih</strong></span>
            <button type="button" className="tombol utama" onClick={() => putuskan("setujui", pilih)}>Setujui</button>
            <button type="button" className="tombol" onClick={() => mulaiTulis(pilih)}>Revisi</button>
            <button type="button" className="tombol" onClick={() => putuskan("tolak", pilih)}>Tolak</button>
            <button type="button" className="teks" onClick={() => setCentang([])}>Batal</button>
          </>}
        </div>
      )}

      {revisi.length > 0 && <section>
        <div><h2>Sedang direvisi</h2><p className="redup kecil">Kembali ke antrean setelah teks atau fotonya diubah. Asisten AI bisa membaca catatan ini.</p></div>
        <ul className="daftar">{revisi.map((u) => (
          <li key={u.id}><Link className="topik" href={u.href}><IkonPlatform p={u.platform} /><span className="topik-isi"><strong>{u.topik}</strong><span className="redup">{u.catatan}</span></span></Link></li>
        ))}</ul>
      </section>}
      {ditolak.length > 0 && <details><summary>Ditolak ({ditolak.length})</summary>
        <ul className="daftar">{ditolak.map((u) => (
          <li key={u.id} className="topik">{kepala(u)}<button type="button" className="tombol" onClick={() => putuskan("pulihkan", [u])}>Pulihkan</button></li>
        ))}</ul>
      </details>}
    </fieldset>
  );
}
