import Link from "next/link";
import { notFound } from "next/navigation";
import { aksiBalas } from "@/app/aksi";
import { Form } from "@/components/Form";
import { Cap } from "@/components/Kartu";
import { IkutBrand } from "@/components/PilihBrand";
import { brandAktif } from "@/lib/aktif";
import { wajibMasuk } from "@/lib/auth";
import { ambilPercakapan, bisaDibalas, tandaiDibaca } from "@/lib/inbox";
import { lengkapWib } from "@/lib/waktu";

export const metadata = { title: "Percakapan" };
export default async function Obrolan({ params }: { params: Promise<{ id: string }> }) {
  await wajibMasuk();
  const { id } = await params;
  const [data, { aktif }] = await Promise.all([ambilPercakapan(id), brandAktif()]);
  if (!data) notFound();
  await tandaiDibaca(id);
  const { percakapan: p, pesan, balasan } = data;
  const rancangan = balasan.find((b) => b.status === "draf") ?? balasan[0];
  const bisa = bisaDibalas(p.masuk_terakhir);
  return (
    <div className="kolom">
      <IkutBrand id={p.brand_id} perlu={p.brand_id !== aktif.id} />
      <header className="kepala"><Link href="/inbox" className="kembali">← Pesan</Link><h1>{p.peserta_nama}</h1><Cap p={p.platform} /></header>
      <ol className="obrolan">{pesan.map((m) => (
        <li key={m.id} className={m.dari_kita ? "kita" : ""}><p>{m.teks}</p><time>{lengkapWib(m.waktu)}</time></li>
      ))}</ol>
      {rancangan?.kesalahan && <p className="galat">{rancangan.kesalahan}</p>}
      <Form aksi={aksiBalas} key={rancangan?.id ?? `kosong-${pesan.length}`}>
        <input type="hidden" name="id" value={id} />
        <div className="tumpuk">
          <div>
            <label htmlFor="teks">{rancangan ? "Balasan yang disiapkan" : "Balasan"}</label>
            <textarea id="teks" name="teks" rows={4} defaultValue={rancangan?.teks ?? ""} required />
          </div>
          {bisa ? <div className="baris"><button className="tombol utama" name="aksi" value="kirim">Kirim balasan</button><button className="tombol" name="aksi" value="simpan">Simpan dulu</button></div>
            : <p className="peringatan">Sudah lewat 24 jam sejak pesan terakhir, jadi Meta tidak mengizinkan balasan dari sini. Balas lewat aplikasi aslinya.</p>}
        </div>
      </Form>
    </div>
  );
}
