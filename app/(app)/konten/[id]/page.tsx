import Link from "next/link";
import { notFound } from "next/navigation";
import { aksiDraf } from "@/app/aksi";
import { Editor, Pratinjau, type SaranWaktu } from "@/components/Editor";
import { Form, Salin, TombolYakin } from "@/components/Form";
import { HapusKonten } from "@/components/Kartu";
import { PapanDraf } from "@/components/PapanDraf";
import { IkutBrand } from "@/components/PilihBrand";
import { Segarkan } from "@/components/Segarkan";
import { NAMA_ASISTEN } from "@/lib/asisten";
import { brandAktif } from "@/lib/aktif";
import { ambilBrand } from "@/lib/brand";
import { BISA_HAPUS } from "@/lib/meta/penerbit";
import { semuaAkun } from "@/lib/akun";
import { wajibMasuk } from "@/lib/auth";
import { ambilKonten, riwayatDraf, uuidSah, type Draf } from "@/lib/konten";
import { daftarMedia } from "@/lib/media";
import { angkaPenuh } from "@/lib/angka";
import { angkaKonten } from "@/lib/statistik";
import { alasanDitahan, NAMA, type Platform } from "@/lib/platform";
import { geserHari, jamWib, keInputWib, lengkapWib, tanggalWib } from "@/lib/waktu";

export const metadata = { title: "Ubah konten" };

export default async function Detail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ p?: string }> }) {
  await wajibMasuk();
  const [{ id }, { p }] = await Promise.all([params, searchParams]);
  if (!uuidSah(id)) notFound();
  const [data, riwayat, { aktif, semua }] = await Promise.all([ambilKonten(id), riwayatDraf(id), brandAktif()]);
  if (!data) notFound();
  const { konten, draf } = data;
  // Akun, foto, dan aturan mengikuti brand pemilik konten, apa pun brand yang sedang aktif.
  const milik = konten.brand_id;
  const [brand, media, akun, angka] = await Promise.all([ambilBrand(milik), daftarMedia(milik), semuaAkun(milik), angkaKonten(id)]);
  const pustaka = media.map(({ id, berkas, berkas_ig, nama_asli, jenis }) => ({ id, berkas, berkas_ig, nama_asli, jenis }));
  const berjalan = draf.some((d) => d.status === "memproses" || (d.status === "terjadwal" && d.jadwal!.getTime() < Date.now() + 60_000));

  return (
    <>
      <IkutBrand id={milik} perlu={milik !== aktif.id} />
      <Segarkan aktif={berjalan} />
      <header className="kepala">
        <Link href="/konten" className="kembali">← Konten</Link>
        <div><h1>{konten.topik}</h1>
        <p className="redup">{semua.length > 1 && brand.nama && `${brand.nama} · `}{konten.sumber === "manual" ? "Ditulis manual" : `Dibuat ${NAMA_ASISTEN[konten.sumber]}`}, {lengkapWib(konten.dibuat_pada)}</p>
        </div>
        <HapusKonten id={id} topik={konten.topik} terbit={draf.some((d) => d.status === "terbit")} />
      </header>
      {(konten.tujuan || konten.catatan) && (
        <details className="brief"><summary>Tujuan dan catatan</summary>
          {konten.tujuan && <p><strong>Tujuan:</strong> {konten.tujuan}</p>}
          {konten.catatan && <p className="pratinjau-teks">{konten.catatan}</p>}
        </details>
      )}
      <PapanDraf awal={p} tab={draf.map((d) => {
          const a = akun.find((x) => x.platform === d.platform);
          const nama = a?.nama ?? (brand.nama || NAMA[d.platform]);
          const pasti = !d.kirim_mulai;
          const bisaEdit = ["draf", "disetujui", "terjadwal", "gagal"].includes(d.status) && pasti;
          const log = riwayat.filter((r) => r.draf_id === d.id);
          return { id: d.id, p: d.platform, status: d.status, isi: (
            <section className="lembar">
              {d.status === "terjadwal" && <p className="sukses">Akan terbit <strong>{lengkapWib(d.jadwal!)} WIB</strong></p>}
              {d.status === "memproses" && <p className="sukses">Sedang dikirim ke {NAMA[d.platform]}.</p>}
              {d.status === "disetujui" && <p className="sukses">{d.jadwal ? `Diingatkan ${lengkapWib(d.jadwal)} WIB` : "Disetujui, tapi belum dijadwalkan."}</p>}
              {d.status === "disetujui" && !a && <PostingSendiri d={d} />}
              {d.status === "terbit" && <p className="sukses">Terbit {lengkapWib(d.terbit_pada!)} WIB{d.permalink && <>. <a href={d.permalink} target="_blank" rel="noreferrer">Lihat postingan</a></>}</p>}
              {d.status === "terbit" && <AngkaPos a={angka.find((x) => x.draf_id === d.id)} otomatis={!!d.remote_id && !!a} />}
              {d.catatan_revisi && <p className="peringatan"><strong>Catatan revisimu:</strong> {d.catatan_revisi}</p>}
              {d.status === "ditolak" && <p className="peringatan">Draf ini ditolak atau dihapus. Pulihkan di halaman <Link href="/persetujuan">Persetujuan</Link>.</p>}
              {d.kesalahan && <p className={d.status === "gagal" ? "galat" : "peringatan"}>{d.kesalahan}</p>}
              {d.status === "gagal" && <Perbaiki d={d} pasti={pasti} />}
              {bisaEdit ? (
                <Editor key={`${d.id}-${d.versi}`} brand={milik} pustaka={pustaka} terlarang={brand.kata_terlarang} tersambung={!!a} akun={nama} saran={saranWaktu(d)}
                  saudara={draf.filter((x) => x.id !== d.id && x.status === "draf").map((x) => ({ id: x.id, versi: x.versi, platform: x.platform, siap: !alasanDitahan(x.platform, x.teks, x.media, brand.kata_terlarang).length, tanpaMedia: !x.media.length }))}
                  d={{
                    id: d.id, versi: d.versi, platform: d.platform, teks: d.teks, status: d.status, media: d.media, pembuka_lain: d.pembuka_lain,
                    jadwal: waktuAwal(d),
                  }} />
              ) : <Pratinjau p={d.platform} teks={d.teks} media={d.media} akun={nama} />}
              <details className="lainnya"><summary>Opsi lain</summary>
              <Tindakan d={d} tersambung={!!a} />
              {log.length > 0 && (
                <><h3>Riwayat</h3><ul className="riwayat">{log.map((r, i) => <li key={i}><time>{lengkapWib(r.waktu)}</time> {r.kejadian}{r.pelaku && <span className="redup"> · {r.pelaku}</span>}</li>)}</ul></>
              )}
              </details>
            </section>
          ) };
        })} />
    </>
  );
}

function AngkaPos({ a, otomatis }: { a?: Awaited<ReturnType<typeof angkaKonten>>[number]; otomatis: boolean }) {
  if (!a) return otomatis ? <p className="redup kecil">Jumlah dilihat, suka, dan komentar muncul di sini setelah angkanya dibaca.</p> : null;
  const isi = ([["Dilihat", a.dilihat], ["Jangkauan", a.jangkauan], ["Suka", a.suka], ["Komentar", a.komentar], ["Dibagikan", a.dibagikan], ["Disimpan", a.disimpan]] as const).filter(([, n]) => n !== null);
  return (
    <div>
      <dl className="angka-pos">{isi.map(([nama, n]) => <div key={nama}><dt>{nama}</dt><dd>{angkaPenuh(n)}</dd></div>)}</dl>
      <p className="redup kecil">Dibaca {lengkapWib(a.diambil_pada)}. <Link href="/statistik">Lihat semua statistik</Link></p>
    </div>
  );
}

function waktuAwal(d: Draf) {
  const w = d.jadwal ?? d.usulan_jadwal;
  return w && w.getTime() > Date.now() ? keInputWib(w) : "";
}

/** Pilihan waktu sekali ketuk. */
function saranWaktu(d: Draf): SaranWaktu[] {
  const kini = new Date();
  const hari = tanggalWib(kini);
  const u = d.usulan_jadwal && d.usulan_jadwal > kini ? d.usulan_jadwal : null;
  const l: SaranWaktu[] = u ? [{ label: `Saran: ${lengkapWib(u)}`, nilai: keInputWib(u) }] : [];
  if (jamWib(kini) < "18.30") l.push({ label: "Hari ini 19.00", nilai: `${hari}T19:00` });
  l.push({ label: "Besok 09.00", nilai: `${geserHari(hari, 1)}T09:00` }, { label: "Besok 19.00", nilai: `${geserHari(hari, 1)}T19:00` });
  return l.filter((x, i) => l.findIndex((y) => y.nilai === x.nilai) === i);
}

function Perbaiki({ d, pasti }: { d: Draf; pasti: boolean }) {
  return (
    <Form aksi={aksiDraf}>
      <input type="hidden" name="id" value={d.id} />
      {!pasti && <input type="hidden" name="dicek" value="ya" />}
      <div className="baris">
        {pasti ? <button className="tombol utama" name="aksi" value="coba-lagi">Coba kirim lagi</button> : <>
          <TombolYakin label="Belum terbit, kirim ulang" tanya={`Sudah kamu cek di ${NAMA[d.platform]}?`} ya="Ya, kirim ulang" value="coba-lagi" />
          <TombolYakin label="Belum terbit, ubah dulu" tanya={`Sudah kamu cek di ${NAMA[d.platform]}?`} ya="Ya, ubah" value="ke-draf" />
        </>}
        <button className="tombol" name="aksi" value="tandai-terbit">Ternyata sudah terbit</button>
      </div>
    </Form>
  );
}

const SITUS: Record<Platform, string> = { instagram: "https://www.instagram.com/", facebook: "https://www.facebook.com/", threads: "https://www.threads.com/" };

/** Untuk akun yang belum tersambung: semua yang dibutuhkan untuk memosting dengan tangan. */
function PostingSendiri({ d }: { d: Draf }) {
  return (
    <Form aksi={aksiDraf} className="posting">
      <input type="hidden" name="id" value={d.id} />
      <p><strong>Posting sendiri ke {NAMA[d.platform]}</strong></p>
      <p className="redup kecil">Salin tulisannya{d.media.length > 0 && ", simpan fotonya"}, lalu posting di {NAMA[d.platform]}. Setelah itu tandai di sini.</p>
      <div className="baris">
        <Salin teks={d.teks} label="Salin tulisan" />
        {d.media.map((m, i) => (
          <a key={m.id} className="tombol" href={`/media/${d.platform === "instagram" && m.berkas_ig ? m.berkas_ig : m.berkas}`} target="_blank" rel="noreferrer">Buka {m.jenis === "video" ? "video" : "foto"}{d.media.length > 1 && ` ${i + 1}`}</a>
        ))}
        <a className="tombol" href={SITUS[d.platform]} target="_blank" rel="noreferrer">Buka {NAMA[d.platform]}</a>
        <button className="tombol" name="aksi" value="tandai-terbit">Sudah saya posting</button>
      </div>
    </Form>
  );
}

function Tindakan({ d, tersambung }: { d: Draf; tersambung: boolean }) {
  if (d.status === "memproses") return null;
  return (
    <Form aksi={aksiDraf}>
      <input type="hidden" name="id" value={d.id} />
      <input type="hidden" name="konten" value={d.konten_id} />
      <div className="baris">
        {d.status === "disetujui" && tersambung && <button className="tombol" name="aksi" value="tandai-terbit">Tandai sudah terbit</button>}
        {d.status === "terbit" && d.remote_id && tersambung && BISA_HAPUS[d.platform] && <TombolYakin label={`Hapus dari ${NAMA[d.platform]}`} className="tombol bahaya" tanya={`Hapus permanen postingan ini dari ${NAMA[d.platform]}? Tidak bisa dibatalkan.`} ya="Ya, hapus permanen" value="hapus-postingan" />}
        {["disetujui", "terjadwal"].includes(d.status) && <button className="tombol" name="aksi" value="ke-draf">Batalkan jadwal</button>}
        <TombolYakin label={d.status === "terbit" ? "Hapus catatan di sini" : `Hapus versi ${NAMA[d.platform]} saja`} tanya={d.status === "terbit" ? "Hapus catatan ini? Postingan aslinya tetap ada." : "Hapus versi ini?"} ya="Ya, hapus" value="hapus" />
      </div>
      {d.status === "terbit" && !BISA_HAPUS[d.platform] && <p className="redup kecil">Postingan {NAMA[d.platform]} hanya bisa dihapus langsung di aplikasinya{d.permalink && <>, <a href={d.permalink} target="_blank" rel="noreferrer">buka postingannya</a></>}.</p>}
    </Form>
  );
}
