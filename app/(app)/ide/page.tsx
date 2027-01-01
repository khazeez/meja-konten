import Link from "next/link";
import { aksiHapusIde, aksiIde } from "@/app/aksi";
import { Form, TombolYakin } from "@/components/Form";
import { brandAktif } from "@/lib/aktif";
import { wajibMasuk } from "@/lib/auth";
import { daftarIde, type Ide } from "@/lib/ide";

export const metadata = { title: "Ide" };
const COCOK: Record<string, string> = { tinggi: "Cocok sekali", sedang: "Cukup cocok", rendah: "Kurang cocok" };

export default async function BankIde() {
  await wajibMasuk();
  const { aktif } = await brandAktif();
  const ide = await daftarIde(aktif.id);
  const baru = ide.filter((i) => !i.konten_id);
  const dipakai = ide.filter((i) => i.konten_id);
  return (
    <div className="tengah">
      <header>
        <Link href="/konten" className="kembali">← Konten</Link>
        <h1>Ide</h1>
        <p className="redup">Tampung dulu di sini, jadikan konten kapan saja. Asisten AI juga bisa menyimpan ide ke daftar ini.</p>
      </header>
      <section className="lembar" key={aktif.id}>
        <Form aksi={aksiIde} kosongkan>
          <input type="hidden" name="brand" value={aktif.id} />
          <div className="tumpuk rapat">
            <label htmlFor="judul">Ide baru</label>
            <div className="ide-baru"><input id="judul" name="judul" required maxLength={200} autoComplete="off" placeholder="Cerita di balik resep es kopi pandan" /><button className="tombol utama">Simpan</button></div>
            <details><summary>Tambah sudut atau link</summary>
              <div className="isian-brand">
                <div><label htmlFor="sudut">Sudut konten</label><textarea id="sudut" name="sudut" rows={2} maxLength={2000} placeholder="Dari sisi barista yang gagal tujuh kali" /></div>
                <div><label htmlFor="sumber">Link sumber</label><input id="sumber" name="sumber" type="url" maxLength={1000} placeholder="https://" /></div>
              </div>
            </details>
          </div>
        </Form>
      </section>
      {baru.length ? <ul className="ide">{baru.map((i) => <Kartu key={i.id} i={i} />)}</ul>
        : <div className="kosong"><p><strong>Belum ada ide yang tersimpan.</strong></p><p>Tulis di atas, atau minta Claude: “carikan 5 ide konten lalu simpan ke Meja Konten”.</p></div>}
      {dipakai.length > 0 && <details><summary>Sudah jadi konten ({dipakai.length})</summary>
        <ul className="daftar">{dipakai.map((i) => <li key={i.id}><Link className="topik" href={`/konten/${i.konten_id}`}><span className="topik-isi"><strong>{i.judul}</strong>{i.sudut && <span className="redup">{i.sudut}</span>}</span></Link></li>)}</ul>
      </details>}
    </div>
  );
}

function Kartu({ i }: { i: Ide }) {
  return (
    <li className="lembar">
      <div>
        <h2>{i.judul}</h2>
        {i.sudut && <p>{i.sudut}</p>}
        <p className="redup kecil">{[i.kecocokan && COCOK[i.kecocokan], `dari ${i.pembuat}`].filter(Boolean).join(", ")}{i.sumber && <>. <a href={i.sumber} target="_blank" rel="noreferrer">Buka sumber</a></>}</p>
        {i.risiko && <p className="peringatan kecil">{i.risiko}</p>}
      </div>
      <Form aksi={aksiHapusIde}>
        <input type="hidden" name="brand" value={i.brand_id} /><input type="hidden" name="id" value={i.id} />
        <div className="baris"><Link className="tombol utama" href={`/konten/baru?ide=${i.id}`}>Jadikan draf</Link>
          <TombolYakin label="Hapus" nama={`Hapus ${i.judul}`} tanya="Hapus ide ini?" ya="Ya, hapus" value="hapus" /></div>
      </Form>
    </li>
  );
}
