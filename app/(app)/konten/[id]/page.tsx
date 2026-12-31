import { notFound } from "next/navigation";
import { aksiDraf } from "@/app/aksi";
import { Editor, Pratinjau } from "@/components/Editor";
import { Form, TombolYakin } from "@/components/Form";
import { Cap, StatusChip } from "@/components/Kartu";
import { Segarkan } from "@/components/Segarkan";
import { semuaAkun } from "@/lib/akun";
import { wajibMasuk } from "@/lib/auth";
import { ambilBrand, ambilKonten, riwayatDraf, uuidSah, type Draf } from "@/lib/konten";
import { daftarMedia } from "@/lib/media";
import { NAMA } from "@/lib/platform";
import { keInputWib, lengkapWib } from "@/lib/waktu";

export const metadata = { title: "Ubah konten" };

export default async function Detail({ params }: { params: Promise<{ id: string }> }) {
  await wajibMasuk();
  const { id } = await params;
  if (!uuidSah(id)) notFound();
  const [data, brand, media, akun, riwayat] = await Promise.all([ambilKonten(id), ambilBrand(), daftarMedia(), semuaAkun(), riwayatDraf(id)]);
  if (!data) notFound();
  const { konten, draf } = data;
  const pustaka = media.map(({ id, berkas, berkas_ig, nama_asli, jenis }) => ({ id, berkas, berkas_ig, nama_asli, jenis }));
  const berjalan = draf.some((d) => d.status === "memproses" || (d.status === "terjadwal" && d.jadwal!.getTime() < Date.now() + 60_000));

  return (
    <>
      <Segarkan aktif={berjalan} />
      <header className="kepala"><div>
        <h1>{konten.topik}</h1>
        <p className="redup">{konten.sumber === "claude" ? "Dibuat Claude" : "Ditulis manual"}, {lengkapWib(konten.dibuat_pada)}</p>
      </div></header>
      {(konten.tujuan || konten.catatan) && (
        <details className="brief"><summary>Brief</summary>
          {konten.tujuan && <p><strong>Tujuan:</strong> {konten.tujuan}</p>}
          {konten.catatan && <p className="pratinjau-teks">{konten.catatan}</p>}
        </details>
      )}
      <div className="papan">
        {draf.map((d) => {
          const a = akun.find((x) => x.platform === d.platform);
          const nama = a?.nama ?? (brand.nama || NAMA[d.platform]);
          const pasti = !d.kirim_mulai;
          const bisaEdit = ["draf", "disetujui", "terjadwal", "gagal"].includes(d.status) && pasti;
          const log = riwayat.filter((r) => r.draf_id === d.id);
          return (
            <section key={d.id} id={d.platform} className={`lembar ${d.platform}`}>
              <div className="antara"><Cap p={d.platform} /><StatusChip s={d.status} /></div>
              {d.status === "terjadwal" && <p>Akan terbit {lengkapWib(d.jadwal!)} WIB</p>}
              {d.status === "terbit" && <p>Terbit {lengkapWib(d.terbit_pada!)} WIB{d.permalink && <>. <a href={d.permalink} target="_blank" rel="noreferrer">Lihat postingan</a></>}</p>}
              {d.kesalahan && <p className={d.status === "gagal" ? "galat" : "peringatan"}>{d.kesalahan}</p>}
              {bisaEdit ? (
                <Editor key={`${d.id}-${d.versi}`} pustaka={pustaka} terlarang={brand.kata_terlarang} tersambung={!!a} akun={nama}
                  d={{
                    id: d.id, versi: d.versi, platform: d.platform, teks: d.teks, status: d.status, media: d.media, pembuka_lain: d.pembuka_lain,
                    jadwal: waktuAwal(d),
                  }} />
              ) : <Pratinjau p={d.platform} teks={d.teks} media={d.media} akun={nama} />}
              <Tindakan d={d} pasti={pasti} />
              {log.length > 0 && (
                <details><summary>Riwayat</summary><ul className="riwayat">{log.map((r, i) => <li key={i}><time>{lengkapWib(r.waktu)}</time> {r.kejadian}</li>)}</ul></details>
              )}
            </section>
          );
        })}
      </div>
    </>
  );
}

function waktuAwal(d: Draf) {
  const w = d.jadwal ?? d.usulan_jadwal;
  return w && w.getTime() > Date.now() ? keInputWib(w) : "";
}

function Tindakan({ d, pasti }: { d: Draf; pasti: boolean }) {
  if (d.status === "memproses") return null;
  return (
    <Form aksi={aksiDraf} className="tindakan">
      <input type="hidden" name="id" value={d.id} />
      <input type="hidden" name="konten" value={d.konten_id} />
      {d.status === "gagal" && !pasti && <input type="hidden" name="dicek" value="ya" />}
      <div className="baris">
        {d.status === "gagal" && pasti && <button className="tombol" name="aksi" value="coba-lagi">Coba kirim lagi</button>}
        {d.status === "gagal" && !pasti && <>
          <TombolYakin label="Belum terbit, kirim ulang" tanya={`Sudah kamu cek di ${NAMA[d.platform]}?`} ya="Ya, kirim ulang" value="coba-lagi" />
          <TombolYakin label="Belum terbit, ubah dulu" tanya={`Sudah kamu cek di ${NAMA[d.platform]}?`} ya="Ya, ubah" value="ke-draf" />
        </>}
        {["disetujui", "gagal"].includes(d.status) && <button className="tombol" name="aksi" value="tandai-terbit">Tandai sudah terbit</button>}
        {["disetujui", "terjadwal"].includes(d.status) && <button className="tombol" name="aksi" value="ke-draf">Batalkan persetujuan</button>}
        <TombolYakin label="Hapus" tanya={d.status === "terbit" ? "Hapus catatan ini? Postingan aslinya tetap ada." : "Hapus versi ini?"} ya="Ya, hapus" value="hapus" />
      </div>
    </Form>
  );
}
