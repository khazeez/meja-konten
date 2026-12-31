import Link from "next/link";
import { aksiHapusMedia } from "@/app/aksi";
import { Thumb } from "@/components/Editor";
import { Form, TombolYakin } from "@/components/Form";
import { Unggah } from "@/components/Unggah";
import { brandAktif } from "@/lib/aktif";
import { wajibMasuk } from "@/lib/auth";
import { daftarMedia } from "@/lib/media";

export const metadata = { title: "Foto dan video" };
export default async function Pustaka() {
  await wajibMasuk();
  const { id } = (await brandAktif()).aktif;
  const media = await daftarMedia(id);
  return (
    <>
      <header className="kepala"><div><Link href="/konten" className="kembali">← Konten</Link><h1>Foto dan video</h1></div><Unggah brand={id} /></header>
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
