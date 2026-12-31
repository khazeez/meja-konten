import Link from "next/link";
import { aksiHapusMedia } from "@/app/aksi";
import { Thumb } from "@/components/Editor";
import { Form, TombolYakin } from "@/components/Form";
import { IkutBrand } from "@/components/PilihBrand";
import { Unggah } from "@/components/Unggah";
import { brandAktif } from "@/lib/aktif";
import { wajibMasuk } from "@/lib/auth";
import { penyimpananSiap } from "@/lib/gudang";
import { daftarMedia } from "@/lib/media";

export const metadata = { title: "Foto dan video" };
export default async function Pustaka({ searchParams }: { searchParams: Promise<{ brand?: string }> }) {
  const minta = Number((await searchParams).brand);
  await wajibMasuk(minta ? `/pustaka?brand=${minta}` : undefined);
  const { aktif, semua } = await brandAktif();
  // Tautan dari asisten AI menyebut brandnya, supaya berkas tidak masuk ke brand lain.
  const { id } = semua.find((b) => b.id === minta) ?? aktif;
  const media = await daftarMedia(id);
  return (
    <>
      <IkutBrand id={id} perlu={id !== aktif.id} />
      <header className="kepala"><div><Link href="/konten" className="kembali">← Konten</Link><h1>Foto dan video</h1></div><Unggah brand={id} /></header>
      {!penyimpananSiap() && <p className="peringatan">Foto dan video belum bisa diunggah karena penyimpanannya belum diaktifkan. Di Supabase, buka Project Settings &gt; API Keys dan salin Secret key. Di Vercel, tambahkan sebagai <code>SUPABASE_SECRET_KEY</code> di Environment Variables, lalu deploy ulang.</p>}
      <p className="redup">Semua yang pernah kamu unggah. Ukurannya otomatis disesuaikan untuk tiap platform.</p>
      {media.length ? (
        <ul className="galeri">{media.map((m) => (
          <li key={m.id}>
            <Thumb m={m} />
            <p className="satu-baris" title={m.nama_asli}>{m.nama_asli}</p>
            <p className="kecil redup">{ukuran(Number(m.ukuran))}, {m.dipakai ? `dipakai ${m.dipakai} kali` : "belum dipakai"}</p>
            {m.dipakai === 0 && <Form aksi={aksiHapusMedia}><input type="hidden" name="id" value={m.id} /><TombolYakin label="Hapus" tanya="Hapus media ini?" ya="Ya, hapus" value="hapus" /></Form>}
          </li>
        ))}</ul>
      ) : <p className="kosong">Belum ada media. Unggah foto atau video untuk dipakai di konten.</p>}
    </>
  );
}

const ukuran = (b: number) =>
  b < 1_048_576 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1_048_576).toFixed(1).replace(".", ",")} MB`;
