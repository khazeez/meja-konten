import { aksiKontenBaru } from "@/app/aksi";
import { Form } from "@/components/Form";
import { IkonPlatform } from "@/components/Ikon";
import { brandAktif } from "@/lib/aktif";
import { wajibMasuk } from "@/lib/auth";
import { ambilIde, catatanIde } from "@/lib/ide";
import { NAMA, PLATFORM } from "@/lib/platform";
import { formatTanggal, tanggalSah, tanggalWib } from "@/lib/waktu";

export const metadata = { title: "Tulis konten" };
export default async function Baru({ searchParams }: { searchParams: Promise<{ tanggal?: string; ide?: string }> }) {
  await wajibMasuk();
  const { aktif, semua } = await brandAktif();
  const { tanggal: minta, ide: dari } = await searchParams;
  const ide = typeof dari === "string" ? await ambilIde(aktif.id, dari).catch(() => null) : null;
  const tanggal = tanggalSah(minta) && minta >= tanggalWib(new Date()) ? minta : null;
  return (
    <div className="kolom">
      <header>
        {semua.length > 1 && <p className="redup kecil">{aktif.nama}</p>}
        <h1>Mau posting tentang apa?</h1>
        <p className="redup">Mau dibuatkan AI? Kirim topiknya ke Claude, ChatGPT, atau Gemini, dan drafnya muncul di Beranda.</p>
        {tanggal && <p className="sukses">Untuk {formatTanggal(tanggal, { weekday: "long", day: "numeric", month: "long" })}</p>}
      </header>
      <Form aksi={aksiKontenBaru}>
        <input type="hidden" name="brand" value={aktif.id} />
        {ide && <input type="hidden" name="ide" value={ide.id} />}
        {tanggal && <input type="hidden" name="tanggal" value={tanggal} />}
        <div className="tumpuk lega">
          <div><label htmlFor="topik">Topik</label><input id="topik" name="topik" defaultValue={ide?.judul} required maxLength={200} placeholder="Menu baru: es kopi pandan" /></div>
          <fieldset className="polos"><legend className="label">Terbit di mana?</legend>
            <div className="chip-baris">{PLATFORM.map((p) => <label key={p} className="chip"><input type="checkbox" name="platform" value={p} defaultChecked /><span><IkonPlatform p={p} />{NAMA[p]}</span></label>)}</div>
          </fieldset>
          <details open={!!ide}>
            <summary>Tambah tujuan atau catatan</summary>
            <div className="tumpuk">
              <div><label htmlFor="tujuan">Tujuan</label><input id="tujuan" name="tujuan" maxLength={500} /></div>
              <div><label htmlFor="catatan">Catatan</label><textarea id="catatan" name="catatan" rows={3} maxLength={5000} defaultValue={ide ? catatanIde(ide) : undefined} /></div>
            </div>
          </details>
          <div><button className="tombol utama">Lanjut menulis</button></div>
        </div>
      </Form>
    </div>
  );
}
