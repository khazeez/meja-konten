import Link from "next/link";
import { aksiDraf } from "@/app/aksi";
import { Form, Salin } from "@/components/Form";
import { IkonPlatform } from "@/components/Ikon";
import { BarisDraf, KartuTopik, perTopik, StatusChip } from "@/components/Kartu";
import { semuaAkun } from "@/lib/akun";
import { wajibMasuk } from "@/lib/auth";
import { q } from "@/lib/db";
import { daftarPercakapan } from "@/lib/inbox";
import { ambilBrand, daftarDraf, drafAntara } from "@/lib/konten";
import { klienAktif } from "@/lib/oauth";
import { NAMA, PLATFORM } from "@/lib/platform";
import { dariWib, formatTanggal, geserHari, jamWib, keInputWib, seninDari, tanggalWib } from "@/lib/waktu";

export const metadata = { title: "Beranda" };

export default async function Beranda() {
  await wajibMasuk();
  const kini = new Date();
  const hari = tanggalWib(kini);
  const jam = Number(keInputWib(kini).slice(11, 13));
  const salam = jam < 4 ? "malam" : jam < 11 ? "pagi" : jam < 15 ? "siang" : jam < 18 ? "sore" : "malam";
  const senin = seninDari(hari);
  const [draf, setuju, gagal, pekan, akun, percakapan, detak, brand, klien] = await Promise.all([
    daftarDraf(["draf"], 30), daftarDraf(["disetujui"]), daftarDraf(["gagal"]),
    drafAntara(dariWib(`${senin}T00:00`)!, dariWib(`${geserHari(senin, 7)}T00:00`)!), semuaAkun(), daftarPercakapan(),
    q<{ hidup: boolean }>("select waktu > now() - interval '3 minutes' hidup from detak"), ambilBrand(), klienAktif(),
  ]);
  const manual = setuju.filter((d) => d.jadwal && d.jadwal <= kini);
  const tampil = pekan.filter((d) => ["terjadwal", "memproses", "terbit"].includes(d.status))
    .map((d) => ({ d, waktu: (d.terbit_pada ?? d.jadwal)! }));
  const hariIni = tampil.filter((x) => tanggalWib(x.waktu) === hari);
  const berikut = perTopik(tampil.filter((x) => x.d.status === "terjadwal" && tanggalWib(x.waktu) > hari).map((x) => x.d)).slice(0, 5);
  const akan = hariIni.filter((x) => x.d.status !== "terbit").length;
  const pesan = percakapan.filter((p) => p.belum_dibaca);
  const topik = perTopik(draf);
  const siap = [
    { ok: !!(brand.gaya_bahasa || brand.contoh_caption.length), judul: "Isi profil brand", isi: "Supaya gaya tulisan Claude mirip gayamu.", href: "/pengaturan" },
    { ok: klien.length > 0, judul: "Sambungkan Claude", isi: "Supaya draf dari chat masuk ke sini.", href: "/pengaturan#claude" },
    { ok: akun.length > 0, judul: "Sambungkan akun", isi: "Supaya konten terbit sendiri sesuai jadwal.", href: "/pengaturan#akun" },
  ];

  return (
    <>
      <header className="kepala">
        <div>
          <p className="redup">{formatTanggal(hari, { weekday: "long", day: "numeric", month: "long" })}</p>
          <h1 className="besar">Selamat {salam}{brand.nama && `, ${brand.nama}`}</h1>
        </div>
        <Link className="tombol utama" href="/konten/baru">Tulis konten</Link>
      </header>

      {!detak[0]?.hidup && <p className="peringatan">Penjadwal tidak berjalan, jadi konten belum akan terbit otomatis. {process.env.VERCEL ? "Pasang cron Supabase dari laptop dengan" : "Jalankan"} <code>{process.env.VERCEL ? "npm run jadwal" : "npm run worker"}</code>.</p>}

      <section className="pekan" aria-label="Jadwal pekan ini">
        {Array.from({ length: 7 }, (_, i) => geserHari(senin, i)).map((t) => {
          const isi = tampil.filter((x) => tanggalWib(x.waktu) === t);
          return (
            <Link key={t} href={`/kalender?mode=minggu&tanggal=${t}`} className={t === hari ? "kini" : t < hari ? "lewat" : ""}
              aria-current={t === hari ? "date" : undefined}
              aria-label={`${formatTanggal(t, { weekday: "long", day: "numeric", month: "long" })}, ${isi.length} konten`}>
              <span className="pekan-hari">{formatTanggal(t, { weekday: "short" })}</span>
              <span className="pekan-tgl">{Number(t.slice(8))}</span>
              <span className="pekan-isi">
                {isi.slice(0, 3).map((x) => <span key={x.d.id}><IkonPlatform p={x.d.platform} /><time>{jamWib(x.waktu)}</time></span>)}
                {isi.length > 3 && <small>+{isi.length - 3}</small>}
              </span>
            </Link>
          );
        })}
      </section>

      <div className="dua">
        <div className="tumpuk lega">
          {siap.some((s) => !s.ok) && (
            <section className="mulai">
              <h2>Siapkan mejamu</h2>
              <ol>{siap.map((s) => (
                <li key={s.href} className={s.ok ? "beres" : ""}>
                  <span className="cek" aria-hidden="true">{s.ok && <svg viewBox="0 0 24 24"><path d="m6 12.5 4 4 8-9" /></svg>}</span>
                  {s.ok ? <div><strong>{s.judul}</strong><p>Selesai</p></div> : <Link href={s.href}><strong>{s.judul}</strong><p>{s.isi}</p></Link>}
                </li>
              ))}</ol>
            </section>
          )}

          {gagal.length > 0 && <section><h2>Gagal terbit <span className="jumlah merah">{gagal.length}</span></h2><ul className="daftar">{gagal.map((d) => <BarisDraf key={d.id} d={d} />)}</ul></section>}

          {manual.length > 0 && (
            <section>
              <h2>Waktunya kamu terbitkan <span className="jumlah">{manual.length}</span></h2>
              <ul className="daftar">{manual.map((d) => (
                <BarisDraf key={d.id} d={{ ...d, kesalahan: null }}>
                  <Form aksi={aksiDraf} className="kartu-aksi">
                    <input type="hidden" name="id" value={d.id} />
                    <div className="baris"><Salin teks={d.teks} /><button className="tombol" name="aksi" value="tandai-terbit">Sudah saya terbitkan</button></div>
                  </Form>
                </BarisDraf>
              ))}</ul>
            </section>
          )}

          <section>
            <h2>Menunggu persetujuan {topik.length > 0 && <span className="jumlah">{topik.length}</span>}</h2>
            {topik.length ? <ul className="daftar">{topik.map((t) => <KartuTopik key={t[0].konten_id} draf={t} />)}</ul> : (
              <div className="kosong">
                <p><strong>Tidak ada draf yang menunggu.</strong></p>
                <p>{klien.length ? "Kirim satu topik ke Claude, dan drafnya muncul di sini." : "Tulis konten pertamamu, atau sambungkan Claude untuk membuatnya dari satu topik."}</p>
                <Link className="tombol" href="/konten/baru">Tulis konten</Link>
              </div>
            )}
          </section>

          {berikut.length > 0 && <section><h2>Berikutnya pekan ini</h2><ul className="daftar">{berikut.map((t) => <KartuTopik key={t[0].konten_id} draf={t} />)}</ul></section>}
        </div>

        <aside className="tumpuk lega">
          <section className="panel">
            <h2>Hari ini</h2>
            {hariIni.length ? (
              <><p className="redup kecil">{akan ? `${akan} konten lagi akan terbit` : "Semua sudah terbit"}</p>
                <ol className="garis-waktu">{hariIni.map(({ d, waktu }) => (
                  <li key={d.id} className={d.status}><time>{jamWib(waktu)}</time>
                    <Link href={`/konten/${d.konten_id}#${d.platform}`}><strong>{d.topik}</strong><span><IkonPlatform p={d.platform} />{NAMA[d.platform]}<StatusChip s={d.status} /></span></Link></li>
                ))}</ol></>
            ) : <p className="redup">Tidak ada jadwal. <Link href="/kalender">Lihat kalender</Link></p>}
          </section>
          {pesan.length > 0 && (
            <section className="panel">
              <h2>Pesan baru <span className="jumlah">{pesan.length}</span></h2>
              <ul className="pesan">{pesan.slice(0, 4).map((p) => (
                <li key={p.id}><Link href={`/inbox/${p.id}`}><IkonPlatform p={p.platform} /><div><strong>{p.peserta_nama}</strong><p className="satu-baris">{p.cuplikan}</p></div></Link></li>
              ))}</ul>
              {pesan.length > 4 && <Link href="/inbox">Lihat semua pesan</Link>}
            </section>
          )}
          <section className="panel">
            <h2>Akun</h2>
            <ul className="akun">{PLATFORM.map((p) => {
              const a = akun.find((x) => x.platform === p);
              const segera = a?.kedaluwarsa && a.kedaluwarsa.getTime() - kini.getTime() < 7 * 86_400_000;
              return (
                <li key={p}><IkonPlatform p={p} /><div><strong>{NAMA[p]}</strong>
                  {a?.kesalahan ? <p className="galat-teks">{a.kesalahan}</p> : segera ? <p className="galat-teks">Token habis kurang dari 7 hari lagi</p> : a ? <p>{a.nama}</p> : null}</div>
                  {(!a || a.kesalahan || segera) && <Link href="/pengaturan#akun" aria-label={`${a ? "Periksa" : "Sambungkan"} ${NAMA[p]}`}>{a ? "Periksa" : "Sambungkan"}</Link>}</li>
              );
            })}</ul>
          </section>
        </aside>
      </div>
    </>
  );
}
