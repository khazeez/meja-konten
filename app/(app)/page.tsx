import Link from "next/link";
import { aksiDraf } from "@/app/aksi";
import { Form, Salin } from "@/components/Form";
import { IkonPlatform, Lambang } from "@/components/Ikon";
import { Cap, KartuTopik, perTopik } from "@/components/Kartu";
import { brandAktif } from "@/lib/aktif";
import { ambilBrand } from "@/lib/brand";
import { semuaAkun } from "@/lib/akun";
import { ASISTEN, NAMA_ASISTEN } from "@/lib/asisten";
import { ownerKini, wajibMasuk } from "@/lib/auth";
import { q } from "@/lib/db";
import { daftarPercakapan } from "@/lib/inbox";
import { daftarDraf, drafAntara, type Draf } from "@/lib/konten";
import { klienAktif } from "@/lib/oauth";
import { angkaRingkas } from "@/lib/angka";
import { adaOwner } from "@/lib/owner";
import { NAMA } from "@/lib/platform";
import { ringkasStatistik } from "@/lib/statistik";
import { dariWib, formatTanggal, geserHari, jamWib, keInputWib, seninDari, tanggalWib } from "@/lib/waktu";

export const metadata = { title: "Beranda" };

export default async function Beranda() {
  await wajibMasuk();
  const { id } = (await brandAktif()).aktif;
  const kini = new Date();
  const hari = tanggalWib(kini);
  const jam = Number(keInputWib(kini).slice(11, 13));
  const salam = jam < 4 ? "malam" : jam < 11 ? "pagi" : jam < 15 ? "siang" : jam < 18 ? "sore" : "malam";
  const senin = seninDari(hari);
  const [draf, setuju, gagal, pekan, akun, percakapan, detak, brand, klien, statistik, saya, ada] = await Promise.all([
    daftarDraf(id, ["draf"], 30), daftarDraf(id, ["disetujui"]), daftarDraf(id, ["gagal"]),
    drafAntara(id, dariWib(`${senin}T00:00`)!, dariWib(`${geserHari(senin, 7)}T00:00`)!), semuaAkun(id), daftarPercakapan(id),
    q<{ hidup: boolean }>("select waktu > now() - interval '3 minutes' hidup from detak"), ambilBrand(id), klienAktif(), ringkasStatistik(id, 30), ownerKini(), adaOwner(),
  ]);
  const manual = setuju.filter((d) => d.jadwal && d.jadwal <= kini);
  const tampil = pekan.filter((d) => ["terjadwal", "memproses", "terbit"].includes(d.status))
    .map((d) => ({ d, waktu: (d.terbit_pada ?? d.jadwal)! }));
  const berikut: { waktu: Date; draf: Draf[] }[] = [];
  for (const { d, waktu } of tampil.filter((x) => x.d.status !== "terbit")) {
    const sama = berikut.find((b) => b.draf[0].konten_id === d.konten_id && b.waktu.getTime() === waktu.getTime());
    if (sama) sama.draf.push(d);
    else berikut.push({ waktu, draf: [d] });
  }
  const pesan = percakapan.filter((p) => p.belum_dibaca);
  const topik = perTopik([...gagal, ...draf.filter((d) => !gagal.some((g) => g.konten_id === d.konten_id))]);
  const akunMasalah = akun.filter((a) => a.kesalahan || (a.kedaluwarsa && a.kedaluwarsa.getTime() - kini.getTime() < 7 * 86_400_000));
  const siap = [
    { ok: !!(brand.gaya_bahasa || brand.contoh_caption.length), judul: "Isi profil brand", isi: "Tulis gaya bahasa dan contoh caption, supaya tulisan AI mirip gayamu.", tombol: "Isi profil", href: "/pengaturan" },
    { ok: klien.length > 0, judul: "Hubungkan AI penulis", isi: "Pilih Claude, ChatGPT, atau Gemini. Kamu minta konten di chat, drafnya masuk ke sini.", tombol: "Hubungkan AI", href: "/pengaturan?bagian=ai" },
    { ok: akun.length > 0, judul: "Hubungkan akun media sosial", isi: "Supaya konten yang kamu setujui terbit otomatis. Boleh nanti, sementara kamu bisa posting sendiri.", tombol: "Hubungkan akun", href: "/pengaturan?bagian=akun" },
  ];
  const lanjut = siap.findIndex((s) => !s.ok);
  const tunggu = draf.filter((d) => !d.catatan_revisi && (d.teks.trim() || d.media.length)).length;
  const adaTugas = topik.length + manual.length + pesan.length + akunMasalah.length > 0;

  return (
    <div className="tengah">
      <header className="kepala">
        <div>
          <h1>Selamat {salam}{saya && `, ${saya.nama}`}</h1>
          <p className="redup">{formatTanggal(hari, { weekday: "long", day: "numeric", month: "long" })}</p>
          {!ada && <Link className="kecil" href="/pengaturan?bagian=profil">Isi nama dan username kamu</Link>}
        </div>
        <Link className="tombol utama" href="/konten/baru">Tulis konten</Link>
      </header>

      {!detak[0]?.hidup && <p className="peringatan">Penjadwal belum aktif, jadi konten belum bisa terbit otomatis. {process.env.VERCEL ? "Di laptop, jalankan" : "Jalankan"} <code>{process.env.VERCEL ? "npm run jadwal" : "npm run worker"}</code>.</p>}

      <nav className="angka" aria-label="Ringkasan">
        <Link href="/konten?status=draf"><Lambang g="pena" /><span>Draf</span><strong>{perTopik(draf).length}</strong></Link>
        <Link href="/konten?status=terjadwal"><Lambang g="jam" /><span>Terjadwal minggu ini</span><strong>{tampil.filter((x) => x.d.status !== "terbit").length}</strong></Link>
        <Link href="/konten?status=terbit"><Lambang g="kirim" /><span>Terbit minggu ini</span><strong>{tampil.filter((x) => x.d.status === "terbit").length}</strong></Link>
        <Link href="/inbox"><Lambang g="pesan" w={pesan.length ? "jingga" : undefined} /><span>Pesan baru</span><strong>{pesan.length}</strong></Link>
      </nav>

      {tunggu > 0 && (
        <Link href="/persetujuan" className="tunggu"><Lambang g="peringatan" w="jingga" />
          <span><strong>{tunggu} draf menunggu persetujuanmu</strong><span className="redup">Periksa, lalu setujui atau minta revisi.</span></span><span aria-hidden="true">→</span>
        </Link>
      )}

      {lanjut >= 0 && (
        <section className="mulai">
          <div><h2>Sebelum mulai</h2><p className="redup">{siap.filter((s) => !s.ok).length === 1 ? "Tinggal satu langkah lagi." : `Tinggal ${siap.filter((s) => !s.ok).length} langkah lagi.`}</p></div>
          <ol>{siap.map((s, i) => (
            <li key={s.href} className={s.ok ? "selesai" : i === lanjut ? "lanjut" : ""}>
              <span className="nomor" aria-hidden="true">{s.ok ? <svg viewBox="0 0 24 24"><path d="m6 12.5 4 4 8-9" /></svg> : i + 1}</span>
              <div><strong>{s.judul}</strong>{!s.ok && <p className="redup">{s.isi}</p>}</div>
              {s.ok ? <span className="tanda-selesai">Selesai</span> : <Link className={i === lanjut ? "tombol utama" : "tombol"} href={s.href}>{s.tombol}</Link>}
            </li>
          ))}</ol>
        </section>
      )}

      <section>
        <div className="antara"><h2>Statistik 30 hari terakhir</h2><Link href="/statistik" className="kecil">Lihat semua</Link></div>
        <nav className="angka tiga" aria-label="Statistik 30 hari terakhir">
          <Link href="/statistik"><Lambang g="mata" /><span>Dilihat</span><strong>{angkaRingkas(statistik.total.dilihat)}</strong></Link>
          <Link href="/statistik"><Lambang g="suka" /><span>Suka</span><strong>{angkaRingkas(statistik.total.suka)}</strong></Link>
          <Link href="/statistik"><Lambang g="pesan" /><span>Komentar</span><strong>{angkaRingkas(statistik.total.komentar)}</strong></Link>
        </nav>
        {!statistik.terukur && <p className="redup kecil">{akun.length ? "Angkanya muncul setelah ada konten yang terbit lewat aplikasi." : "Angkanya muncul setelah akun media sosial terhubung dan ada konten yang terbit lewat aplikasi."}</p>}
      </section>

      <section>
        <div className="antara"><h2>Asisten AI</h2><Link href="/pengaturan?bagian=ai" className="kecil">{klien.length ? "Kelola" : "Sambungkan"}</Link></div>
        <ul className="asisten">
          {ASISTEN.map((ai) => {
            const ada = klien.some((k) => k.asisten === ai);
            return (
              <li key={ai}><Link href="/pengaturan?bagian=ai" className={ada ? "ada" : ""}>
                <Lambang g={ada ? "cek" : "pesan"} w={ada ? "hijau" : undefined} /><span><strong>{NAMA_ASISTEN[ai]}</strong><small>{ada ? "Tersambung" : "Belum tersambung"}</small></span>
              </Link></li>
            );
          })}
        </ul>
        {klien.some((k) => k.asisten === "ai") && <p className="redup kecil">Tersambung juga: {[...new Set(klien.filter((k) => k.asisten === "ai").map((k) => k.nama))].join(", ")}</p>}
      </section>

      <div className="dua">
      <section>
        <h2>Perlu kamu cek</h2>
        {adaTugas ? (
          <ul className="daftar">
            {akunMasalah.map((a) => (
              <li key={a.platform}><Link href="/pengaturan?bagian=akun" className="topik">
                <IkonPlatform p={a.platform} /><span className="topik-isi"><strong>Akun {NAMA[a.platform]} perlu disambungkan lagi</strong><span className="redup">{a.kesalahan ?? "Token habis kurang dari 7 hari lagi."}</span></span>
              </Link></li>
            ))}
            {manual.map((d) => (
              <li key={d.id} className="tugas">
                <div className="antara"><strong>{d.topik}</strong><Cap p={d.platform} /></div>
                <p className="redup">Sudah waktunya terbit. Salin, tempel di {NAMA[d.platform]}, lalu tandai selesai.</p>
                <Form aksi={aksiDraf}>
                  <input type="hidden" name="id" value={d.id} />
                  <div className="baris"><Salin teks={d.teks} /><button className="tombol utama" name="aksi" value="tandai-terbit">Sudah terbit</button><Link className="kecil" href={`/konten/${d.konten_id}?p=${d.platform}`}>Buka</Link></div>
                </Form>
              </li>
            ))}
            {topik.map((t) => <KartuTopik key={t[0].konten_id} draf={t} />)}
            {pesan.slice(0, 3).map((p) => (
              <li key={p.id}><Link href={`/inbox/${p.id}`} className="topik">
                <IkonPlatform p={p.platform} /><span className="topik-isi"><strong>{p.peserta_nama} mengirim pesan</strong><span className="redup satu-baris">{p.cuplikan}</span></span>
              </Link></li>
            ))}
            {pesan.length > 3 && <li><Link href="/inbox">Lihat {pesan.length} pesan baru</Link></li>}
          </ul>
        ) : (
          <div className="kosong">
            <p><strong>Tidak ada yang perlu dicek.</strong></p>
            <p>{klien.length ? "Punya ide baru? Kirim satu topik ke AI, dan drafnya muncul di sini." : "Punya ide baru? Tulis konten pertamamu."}</p>
          </div>
        )}
      </section>

      <section>
        <div className="antara"><h2>Minggu ini</h2><Link href="/kalender" className="kecil">Buka kalender</Link></div>
        <div className="pekan">
          {Array.from({ length: 7 }, (_, i) => geserHari(senin, i)).map((t) => {
            const isi = tampil.filter((x) => tanggalWib(x.waktu) === t);
            return (
              <Link key={t} href={`/kalender?tanggal=${t}`} className={t === hari ? "kini" : t < hari ? "lewat" : ""}
                aria-current={t === hari ? "date" : undefined}
                aria-label={`${formatTanggal(t, { weekday: "long", day: "numeric", month: "long" })}, ${isi.length} konten`}>
                <span className="pekan-hari">{formatTanggal(t, { weekday: "short" })}</span>
                <span className="pekan-tgl">{Number(t.slice(8))}</span>
                <span className="pekan-isi">{isi.slice(0, 3).map((x) => <IkonPlatform key={x.d.id} p={x.d.platform} />)}{isi.length > 3 && <small>+{isi.length - 3}</small>}</span>
              </Link>
            );
          })}
        </div>
        {berikut.length > 0 && (
          <ol className="garis-waktu">{berikut.slice(0, 5).map(({ draf: [d, ...lain], waktu }) => (
            <li key={d.id}><Link href={`/konten/${d.konten_id}?p=${d.platform}`}>
              <time>{tanggalWib(waktu) === hari ? "Hari ini" : formatTanggal(tanggalWib(waktu), { weekday: "long" })}, {jamWib(waktu)}</time>
              <strong className="satu-baris">{d.topik}</strong><span className="ikon-baris">{[d, ...lain].map((x) => <IkonPlatform key={x.id} p={x.platform} />)}</span>
            </Link></li>
          ))}</ol>
        )}
      </section>
      </div>
    </div>
  );
}
