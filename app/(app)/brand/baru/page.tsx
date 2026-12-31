import Link from "next/link";
import { aksiBrandBaru } from "@/app/aksi";
import { Form } from "@/components/Form";
import { wajibMasuk } from "@/lib/auth";

export const metadata = { title: "Tambah brand" };
export default async function BrandBaru() {
  await wajibMasuk();
  return (
    <div className="kolom">
      <header>
        <Link href="/" className="kembali">← Beranda</Link>
        <h1>Tambah brand</h1>
        <p className="redup">Tiap brand punya konten, jadwal, pesan, foto, dan akun media sosial sendiri.</p>
      </header>
      <Form aksi={aksiBrandBaru}>
        <div className="tumpuk">
          <div><label htmlFor="nama">Nama brand atau proyek</label><input id="nama" name="nama" required maxLength={80} autoComplete="off" placeholder="Kopi Kita" /></div>
          <div><button className="tombol utama">Buat brand</button></div>
        </div>
      </Form>
    </div>
  );
}
