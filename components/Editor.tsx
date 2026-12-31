"use client";
import { useActionState, useEffect, useState } from "react";
import { aksiSimpanDraf } from "@/app/aksi";
import { BATAS_TEKS, hitungKarakter, kataTerlarangDalam, NAMA, periksa, type MediaRingkas, type Platform, type Status } from "@/lib/platform";
import { kirimForm, Pesan, Salin, TombolYakin } from "./Form";
import { Unggah } from "./Unggah";

export type DrafEditor = {
  id: string; versi: number; platform: Platform; teks: string; status: Status; media: MediaRingkas[]; pembuka_lain: string[]; jadwal: string;
};
const pakai = (m: MediaRingkas, p: Platform) => `/media/${p === "instagram" && m.berkas_ig ? m.berkas_ig : m.berkas}`;

export function Thumb({ m, src }: { m: MediaRingkas; src?: string }) {
  const s = src ?? `/media/${m.berkas}`;
  return m.jenis === "video"
    ? <video src={`${s}#t=0.1`} preload="metadata" muted playsInline aria-label={m.nama_asli} />
    : <img src={s} alt={m.nama_asli} loading="lazy" />;
}

export function Editor({ d, pustaka, terlarang, tersambung, akun }: {
  d: DrafEditor; pustaka: MediaRingkas[]; terlarang: string[]; tersambung: boolean; akun: string;
}) {
  const [teks, setTeks] = useState(d.teks);
  const [media, setMedia] = useState(d.media);
  const [jadwal, setJadwal] = useState(d.jadwal);
  const [h, kirim, jalan] = useActionState(aksiSimpanDraf, {});
  const { platform: p } = d;
  const n = hitungKarakter(p, teks);
  const salah = periksa(p, teks, media);
  const kena = kataTerlarangDalam(teks, terlarang);
  const berubah = teks !== d.teks || media.map((m) => m.id).join() !== d.media.map((m) => m.id).join();

  useEffect(() => {
    if (!berubah) return;
    const tahan = (e: BeforeUnloadEvent) => e.preventDefault();
    addEventListener("beforeunload", tahan);
    return () => removeEventListener("beforeunload", tahan);
  }, [berubah]);

  const ganti = (i: number, j: number) => setMedia((l) => {
    const b = [...l];
    [b[i], b[j]] = [b[j], b[i]];
    return b;
  });

  return (
    <form className="editor" onSubmit={(e) => { e.preventDefault(); kirimForm(e, kirim); }}>
      <input type="hidden" name="id" value={d.id} />
      <input type="hidden" name="versi" value={d.versi} />
      {media.map((m) => <input key={m.id} type="hidden" name="media" value={m.id} />)}

      <fieldset disabled={jalan} className="polos tumpuk">
        <div>
          <div className="antara">
            <label htmlFor={`t-${d.id}`}>Teks</label>
            <span className={n > BATAS_TEKS[p] ? "hitung lebih" : "hitung"}>{n}/{BATAS_TEKS[p]}</span>
          </div>
          <textarea id={`t-${d.id}`} name="teks" value={teks} rows={9} onChange={(e) => setTeks(e.target.value)} />
        </div>

        {d.pembuka_lain.length > 0 && (
          <details>
            <summary>Ganti pembuka ({d.pembuka_lain.length} pilihan)</summary>
            <div className="tumpuk rapat">
              {d.pembuka_lain.map((b) => (
                <button key={b} type="button" className="pilihan" onClick={() => setTeks((t) => t.replace(/^[^\n]*/, () => b))}>{b}</button>
              ))}
              <p className="redup kecil">Pilihan mengganti baris pertama teks.</p>
            </div>
          </details>
        )}

        <div>
          <span className="label">Media</span>
          {media.length > 0 && (
            <ul className="rak">
              {media.map((m, i) => (
                <li key={m.id}>
                  <Thumb m={m} />
                  <div className="rak-aksi">
                    <button type="button" disabled={i === 0} onClick={() => ganti(i, i - 1)} aria-label={`Majukan ${m.nama_asli}`}>←</button>
                    <button type="button" onClick={() => setMedia(media.filter((x) => x.id !== m.id))} aria-label={`Lepas ${m.nama_asli}`}>Lepas</button>
                    <button type="button" disabled={i === media.length - 1} onClick={() => ganti(i, i + 1)} aria-label={`Mundurkan ${m.nama_asli}`}>→</button>
                  </div>
                </li>
              ))}
            </ul>
          )}
          <div className="baris">
            <Unggah selesai={(m) => setMedia((l) => [...l, m])} />
          </div>
          {pustaka.some((m) => !media.some((x) => x.id === m.id)) && (
            <details>
              <summary>Pilih dari pustaka</summary>
              <ul className="rak">
                {pustaka.filter((m) => !media.some((x) => x.id === m.id)).map((m) => (
                  <li key={m.id}><button type="button" className="ambil" onClick={() => setMedia([...media, m])} aria-label={`Pakai ${m.nama_asli}`}><Thumb m={m} /></button></li>
                ))}
              </ul>
            </details>
          )}
        </div>

        <details>
          <summary>Pratinjau {NAMA[p]}</summary>
          <Pratinjau p={p} teks={teks} media={media} akun={akun} />
        </details>

        {kena.length > 0 && <p className="peringatan">Memuat kata terlarang: {kena.join(", ")}</p>}
        {salah.length > 0 && teks + media.length !== "0" && <ul className="peringatan">{salah.map((s) => <li key={s}>{s}</li>)}</ul>}

        <div className="baris">
          <button className="tombol" name="aksi" value="simpan" disabled={!berubah}>Simpan</button>
          <Salin teks={teks} />
        </div>

        <div className="setuju">
          <label htmlFor={`j-${d.id}`}>Jadwal terbit (WIB)</label>
          <input id={`j-${d.id}`} type="datetime-local" name="jadwal" value={jadwal} onChange={(e) => setJadwal(e.target.value)} />
          <div className="baris">
            <button className="tombol utama" name="aksi" value="jadwalkan" disabled={salah.length > 0 || !jadwal}>
              {d.status === "terjadwal" ? "Simpan jadwal" : "Setujui dan jadwalkan"}
            </button>
            {d.status === "draf" && <button className="tombol" name="aksi" value="setujui" disabled={salah.length > 0}>Setujui saja</button>}
            {tersambung && salah.length === 0 && (
              <TombolYakin label="Terbitkan sekarang" tanya={`Terbit ke ${akun}?`} ya="Ya, terbitkan" value="sekarang" />
            )}
          </div>
          {!tersambung && <p className="redup kecil">Akun {NAMA[p]} belum tersambung. Saat jadwal tiba, konten muncul di Beranda untuk kamu terbitkan sendiri.</p>}
        </div>
      </fieldset>
      <Pesan h={h} />
    </form>
  );
}

export function Pratinjau({ p, teks, media, akun }: { p: Platform; teks: string; media: MediaRingkas[]; akun: string }) {
  const gambar = media.length > 0 && (
    <div className="geser" tabIndex={0} role="group" aria-label="Media postingan">
      {media.map((m) => m.jenis === "video"
        ? <video key={m.id} src={pakai(m, p)} controls playsInline preload="metadata" />
        : <img key={m.id} src={pakai(m, p)} alt={m.nama_asli} />)}
    </div>
  );
  const isi = <p className="pratinjau-teks">{teks || "Teks akan tampil di sini."}</p>;
  return (
    <article className="pratinjau">
      <header>{akun}</header>
      {p === "instagram" ? <>{gambar}{isi}</> : <>{isi}{gambar}</>}
    </article>
  );
}
