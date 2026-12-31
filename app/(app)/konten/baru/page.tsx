import { aksiKontenBaru } from "@/app/aksi";
import { Form } from "@/components/Form";
import { wajibMasuk } from "@/lib/auth";
import { NAMA, PLATFORM } from "@/lib/platform";

export const metadata = { title: "Tulis konten" };
export default async function Baru() {
  await wajibMasuk();
  return (
    <div className="kolom">
      <h1>Tulis konten</h1>
      <p className="redup">Untuk konten buatan AI, tulis topiknya di chat Claude. Drafnya akan muncul di sini.</p>
      <Form aksi={aksiKontenBaru}>
        <div className="tumpuk">
          <div><label htmlFor="topik">Topik</label><input id="topik" name="topik" required maxLength={200} /></div>
          <div><label htmlFor="tujuan">Tujuan <span className="redup">(opsional)</span></label><input id="tujuan" name="tujuan" maxLength={500} /></div>
          <div><label htmlFor="catatan">Catatan <span className="redup">(opsional)</span></label><textarea id="catatan" name="catatan" rows={3} maxLength={5000} /></div>
          <fieldset className="polos"><legend className="label">Platform</legend>
            <div className="baris">{PLATFORM.map((p) => <label key={p} className="centang"><input type="checkbox" name="platform" value={p} defaultChecked /> {NAMA[p]}</label>)}</div>
          </fieldset>
          <div><button className="tombol utama">Lanjut menulis</button></div>
        </div>
      </Form>
    </div>
  );
}
