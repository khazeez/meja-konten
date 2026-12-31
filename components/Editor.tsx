"use client";
import { useActionState, useEffect, useState } from "react";
import { aksiSimpanDraf } from "@/app/aksi";
import { alasanDitahan, BATAS_TEKS, hitungKarakter, NAMA, type MediaRingkas, type Platform, type Status } from "@/lib/platform";
import { kirimForm, Pesan, Salin, TombolYakin } from "./Form";
import { useKotor } from "./PapanDraf";
import { kabari } from "./Toast";
import { Unggah } from "./Unggah";

export type DrafEditor = {
  id: string; versi: number; platform: Platform; teks: string; status: Status; media: MediaRingkas[]; pembuka_lain: string[]; jadwal: string;
};
/** Versi platform lain dari topik yang sama. */
export type Saudara = { id: string; versi: number; platform: Platform; siap: boolean; tanpaMedia: boolean };
export type SaranWaktu = { label: string; nilai: string };
const pakai = (m: MediaRingkas, p: Platform) => `/media/${p === "instagram" && m.berkas_ig ? m.berkas_ig : m.berkas}`;
const sebut = (l: Saudara[]) => l.map((s) => NAMA[s.platform]).join(" dan ");

export function Thumb({ m, src }: { m: MediaRingkas; src?: string }) {
  const s = src ?? `/media/${m.berkas}`;
  return m.jenis === "video"
    ? <video src={`${s}#t=0.1`} preload="metadata" muted playsInline aria-label={m.nama_asli} />
    : <img src={s} alt={m.nama_asli} loading="lazy" />;
}

export function Editor({ d, brand, pustaka, terlarang, tersambung, akun, saudara, saran }: {
  d: DrafEditor; brand: number; pustaka: MediaRingkas[]; terlarang: string[]; tersambung: boolean; akun: string; saudara: Saudara[]; saran: SaranWaktu[];
}) {
  const [teks, setTeks] = useState(d.teks);
  const [media, setMedia] = useState(d.media);
  const [sendiri, setSendiri] = useState(d.jadwal);
  const [waktu, setWaktu] = useState(() =>
    !d.jadwal ? (saran[0]?.nilai ?? "sendiri") : saran.some((s) => s.nilai === d.jadwal) ? d.jadwal : "sendiri");
  const [h, kirim, jalan] = useActionState(async (s: Awaited<ReturnType<typeof aksiSimpanDraf>>, f: FormData) => {
    const r = await aksiSimpanDraf(s, f);
    if (r.ok) kabari(r.ok);
    return r;
  }, {});
  const [lihat, setLihat] = useState(false);
  const { kotor, tandai } = useKotor();
  const { platform: p } = d;
  const n = hitungKarakter(p, teks);
  const salah = alasanDitahan(p, teks, media, terlarang);
  const berubah = teks !== d.teks || media.map((m) => m.id).join() !== d.media.map((m) => m.id).join();
  const kosong = !teks.trim() && !media.length;
  const jadwal = waktu === "sendiri" ? sendiri : waktu;
  const sisa = pustaka.filter((m) => !media.some((x) => x.id === m.id));
  const bersih = saudara.filter((s) => !kotor.includes(s.id));
  const tanpaMedia = bersih.filter((s) => s.tanpaMedia);
  const ikut = d.status === "draf" ? bersih.filter((s) => s.siap) : [];

  useEffect(() => {
    tandai(d.id, berubah);
    if (!berubah) return;
    const tahan = (e: BeforeUnloadEvent) => e.preventDefault();
    addEventListener("beforeunload", tahan);
    return () => { removeEventListener("beforeunload", tahan); tandai(d.id, false); };
  }, [berubah, d.id, tandai]);

  const ganti = (i: number, j: number) => setMedia((l) => {
    const b = [...l];
    [b[i], b[j]] = [b[j], b[i]];
    return b;
  });

  return (
    <div className="meja">
      <form className="editor" onSubmit={(e) => { e.preventDefault(); kirimForm(e, kirim); }}>
        <input type="hidden" name="id" value={d.id} />
        <input type="hidden" name="versi" value={d.versi} />
        {media.map((m) => <input key={m.id} type="hidden" name="media" value={m.id} />)}

        <fieldset disabled={jalan} className="polos tumpuk lega">
          <div>
            <div className="antara">
              <label htmlFor={`t-${d.id}`}>Tulisan</label>
              <Salin teks={teks} label="Salin" className="teks" />
            </div>
            <textarea id={`t-${d.id}`} name="teks" value={teks} rows={7} placeholder="Tulis di sini" onChange={(e) => setTeks(e.target.value)} />
            <p className={n > BATAS_TEKS[p] ? "hitung lebih" : "hitung"}>{n} dari {BATAS_TEKS[p].toLocaleString("id-ID")} karakter</p>
            {d.pembuka_lain.length > 0 && (
              <details>
                <summary>Coba pembuka lain</summary>
                <div className="tumpuk rapat">
                  {d.pembuka_lain.map((b) => (
                    <button key={b} type="button" className="pilihan" onClick={() => setTeks((t) => t.replace(/^[^\n]*/, () => b))}>{b}</button>
                  ))}
                  <p className="redup kecil">Baris pertama tulisanmu akan diganti.</p>
                </div>
              </details>
            )}
          </div>

          <div>
            <span className="label">Foto atau video{p !== "instagram" && <span className="redup"> (opsional)</span>}</span>
            {media.length > 0 && (
              <ul className="rak">
                {media.map((m, i) => (
                  <li key={m.id}>
                    <Thumb m={m} />
                    <button type="button" className="lepas" onClick={() => setMedia(media.filter((x) => x.id !== m.id))} aria-label={`Lepas ${m.nama_asli}`} title="Lepas">×</button>
                    {media.length > 1 && (
                      <div className="rak-aksi">
                        <button type="button" disabled={i === 0} onClick={() => ganti(i, i - 1)} aria-label={`Majukan ${m.nama_asli}`}>←</button>
                        <button type="button" disabled={i === media.length - 1} onClick={() => ganti(i, i + 1)} aria-label={`Mundurkan ${m.nama_asli}`}>→</button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
            <Unggah brand={brand} luas={!media.length} selesai={(m) => setMedia((l) => [...l, m])} />
            {media.length > 0 && tanpaMedia.length > 0 && (
              <button className="teks" name="aksi" value="bagikan-media">Pakai juga di {sebut(tanpaMedia)}</button>
            )}
            {sisa.length > 0 && (
              <details>
                <summary>Pilih yang pernah diunggah</summary>
                <ul className="rak">
                  {sisa.map((m) => (
                    <li key={m.id}><button type="button" className="ambil" onClick={() => setMedia([...media, m])} aria-label={`Pakai ${m.nama_asli}`}><Thumb m={m} /></button></li>
                  ))}
                </ul>
              </details>
            )}
          </div>

          <fieldset className="polos">
            <legend className="label">Kapan terbit?</legend>
            <div className="chip-baris">
              {tersambung && <Chip nama={d.id} nilai="sekarang" pilih={waktu} ubah={setWaktu}>Sekarang</Chip>}
              {saran.map((s) => <Chip key={s.nilai} nama={d.id} nilai={s.nilai} pilih={waktu} ubah={setWaktu}>{s.label}</Chip>)}
              <Chip nama={d.id} nilai="sendiri" pilih={waktu} ubah={setWaktu}>Pilih waktu</Chip>
            </div>
            {waktu === "sendiri"
              ? <input className="waktu" type="datetime-local" name="jadwal" aria-label="Tanggal dan jam (WIB)" value={sendiri} onChange={(e) => setSendiri(e.target.value)} />
              : <input type="hidden" name="jadwal" value={jadwal} />}
            {ikut.length > 0 && waktu !== "sekarang" && (
              <label className="centang"><input type="checkbox" name="ikut" value={ikut.map((s) => `${s.id}:${s.versi}`).join()} /> Jadwalkan {sebut(ikut)} juga di waktu ini</label>
            )}
            {!tersambung && <p className="redup kecil">Akun {NAMA[p]} belum tersambung. Saat waktunya tiba, kamu diingatkan di Beranda untuk menerbitkannya sendiri.</p>}
          </fieldset>

          {berubah && ["disetujui", "terjadwal"].includes(d.status) && <p className="peringatan">Isinya berubah dari yang kamu setujui. Menyimpan akan membatalkan jadwal; Jadwalkan berarti menyetujui isi yang baru.</p>}
          {salah.length > 0 && <ul className={kosong ? "redup kecil" : "peringatan"}>{salah.map((s) => <li key={s}>{s}</li>)}</ul>}
            <div className="baris aksi-utama">
              {waktu === "sekarang"
                ? <TombolYakin className="tombol utama" label="Terbitkan sekarang" tanya={`Terbit ke ${akun}?`} ya="Ya, terbitkan" value="sekarang" mati={salah.length > 0} />
                : <button className="tombol utama" name="aksi" value="jadwalkan" disabled={salah.length > 0 || !jadwal}>{d.status === "terjadwal" && !berubah ? "Simpan jadwal" : d.status === "draf" || berubah ? "Setujui dan jadwalkan" : "Jadwalkan"}</button>}
              {berubah && <button className="tombol" name="aksi" value="simpan">Simpan dulu</button>}
            </div>
        </fieldset>
        <Pesan h={h} />
      </form>
      <aside className={lihat ? "samping buka" : "samping"}>
        <button type="button" className="tombol" aria-expanded={lihat} onClick={() => setLihat(!lihat)}>{lihat ? "Tutup pratinjau" : "Lihat pratinjau"}</button>
        <span className="label">Pratinjau</span>
        <Pratinjau p={p} teks={teks} media={media} akun={akun} />
      </aside>
    </div>
  );
}

function Chip({ nama, nilai, pilih, ubah, children }: { nama: string; nilai: string; pilih: string; ubah: (v: string) => void; children: React.ReactNode }) {
  return <label className="chip"><input type="radio" name={`waktu-${nama}`} checked={pilih === nilai} onChange={() => ubah(nilai)} /><span>{children}</span></label>;
}

export function Pratinjau({ p, teks, media, akun }: { p: Platform; teks: string; media: MediaRingkas[]; akun: string }) {
  const gambar = media.length > 0 && (
    <div className="geser" tabIndex={0} role="group" aria-label="Media postingan">
      {media.map((m) => m.jenis === "video"
        ? <video key={m.id} src={pakai(m, p)} controls playsInline preload="metadata" />
        : <img key={m.id} src={pakai(m, p)} alt={m.nama_asli} />)}
    </div>
  );
  const isi = <p className="pratinjau-teks">{teks || <span className="redup">Tulisanmu akan tampil di sini.</span>}</p>;
  return (
    <article className="pratinjau">
      <header><span className="avatar" aria-hidden="true">{akun.replace("@", "").slice(0, 1).toUpperCase()}</span>{akun}</header>
      {p === "instagram" ? <>{gambar || <div className="tanpa-foto">Belum ada foto</div>}{isi}</> : <>{isi}{gambar}</>}
    </article>
  );
}
