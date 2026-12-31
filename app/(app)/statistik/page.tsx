import Link from "next/link";
import { Grafik } from "@/components/Grafik";
import { IkonPlatform, Lambang } from "@/components/Ikon";
import { brandAktif } from "@/lib/aktif";
import { semuaAkun } from "@/lib/akun";
import { angkaRingkas } from "@/lib/angka";
import { wajibMasuk } from "@/lib/auth";
import { NAMA } from "@/lib/platform";
import { RENTANG, ringkasStatistik } from "@/lib/statistik";
import { lengkapWib } from "@/lib/waktu";

export const metadata = { title: "Statistik" };
const TAMPIL = 10;

export default async function Statistik({ searchParams }: { searchParams: Promise<{ hari?: string }> }) {
  await wajibMasuk();
  const { hari } = await searchParams;
  const rentang = RENTANG.find((r) => String(r) === hari) ?? 30;
  const { id } = (await brandAktif()).aktif;
  const [{ pos, grafik, total, terukur, manual }, akun] = await Promise.all([ringkasStatistik(id, rentang), semuaAkun(id)]);
  const kurang = akun.filter((a) => a.statistik_kesalahan);
  const baris = pos.filter((p) => p.diambil_pada).map((p) => (
    <li key={p.draf_id}><Link href={`/konten/${p.konten_id}?p=${p.platform}`} className="topik">
      <IkonPlatform p={p.platform} />
      <span className="topik-isi"><strong className="satu-baris">{p.topik}</strong><span className="redup">{NAMA[p.platform]}, {lengkapWib(p.terbit_pada)}</span>
        <span className="redup">{angkaRingkas(p.suka)} suka · {angkaRingkas(p.komentar)} komentar</span></span>
      <span className="nilai"><strong>{angkaRingkas(p.dilihat)}</strong><small>dilihat</small></span>
    </Link></li>
  ));

  return (
    <div className="tengah">
      <header className="kepala"><div><h1>Statistik</h1><p className="redup">Konten yang terbit dalam {rentang} hari terakhir.</p></div></header>
      <nav className="saring" aria-label="Rentang waktu">
        {RENTANG.map((r) => <Link key={r} href={`/statistik?hari=${r}`} aria-current={r === rentang ? "page" : undefined}>{r} hari</Link>)}
      </nav>

      {kurang.map((a) => (
        <p key={a.platform} className="peringatan">Sebagian angka {NAMA[a.platform]} belum bisa dibaca. {a.statistik_kesalahan} Kontenmu tetap bisa terbit. <Link href="/pengaturan?bagian=akun">Buka pengaturan akun</Link></p>
      ))}

      {terukur > 0 ? <>
        <div className="angka" role="group" aria-label="Ringkasan">
          <div><Lambang g="mata" w="biru" /><span>Dilihat</span><strong>{angkaRingkas(total.dilihat)}</strong></div>
          <div><Lambang g="suka" w="merah-muda" /><span>Suka</span><strong>{angkaRingkas(total.suka)}</strong></div>
          <div><Lambang g="pesan" w="ungu" /><span>Komentar</span><strong>{angkaRingkas(total.komentar)}</strong></div>
          <div><Lambang g="kirim" w="jingga" /><span>Dibagikan</span><strong>{angkaRingkas(total.dibagikan)}</strong></div>
        </div>
        {total.dilihat !== null && (
          <section className="lembar">
            <div><h2>Tambahan dilihat per {rentang === 90 ? "minggu" : "hari"}</h2><p className="redup kecil">Dicatat pada hari aplikasi membaca angkanya.</p></div>
            <Grafik key={rentang} data={grafik} nama={`Tambahan dilihat per ${rentang === 90 ? "minggu" : "hari"}`} satuan="dilihat" />
          </section>
        )}
        <section>
          <h2>Paling banyak dilihat</h2>
          <ul className="daftar">{baris.slice(0, TAMPIL)}</ul>
          {baris.length > TAMPIL && <details><summary>Lihat {baris.length - TAMPIL} lainnya</summary><ul className="daftar">{baris.slice(TAMPIL)}</ul></details>}
        </section>
        <p className="redup kecil">Angka Instagram bisa terlambat sampai 48 jam. Tanda – berarti platform tidak memberikan angkanya.</p>
      </> : (
        <div className="kosong">
          {!akun.length ? <><p><strong>Sambungkan akun dulu</strong></p><p>Setelah akun tersambung dan kontenmu terbit lewat aplikasi, jumlah dilihat, suka, dan komentarnya muncul di sini.</p><Link className="tombol utama" href="/pengaturan?bagian=akun">Sambungkan akun</Link></>
            : pos.length > manual ? <><p><strong>Angkanya sedang diambil</strong></p><p>Biasanya muncul beberapa menit setelah konten terbit. Instagram bisa butuh sampai 48 jam.</p></>
            : <><p><strong>Belum ada yang bisa dihitung</strong></p><p>Belum ada konten yang terbit lewat aplikasi dalam {rentang} hari terakhir.</p></>}
        </div>
      )}
      {manual > 0 && <p className="redup kecil">{manual} konten yang kamu posting sendiri tidak ikut dihitung, karena aplikasi tidak tahu postingannya.</p>}
    </div>
  );
}
