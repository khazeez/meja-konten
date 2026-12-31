import { q, tx } from "./db";
import { Galat } from "./galat";
import { pelakuKini } from "./owner";
import * as gudang from "./gudang";

export type IsiBrand = {
  nama: string; gaya_bahasa: string; audiens: string; kata_terlarang: string[]; contoh_caption: string[]; catatan: string;
};
export type Brand = IsiBrand & { id: number };
/** `perlu`: jumlah hal yang menunggu dicek, supaya masalah di brand lain tetap kelihatan. */
export type BrandRingkas = { id: number; nama: string; perlu: number };

export const daftarBrand = () => q<BrandRingkas>(
  `select b.id, coalesce(nullif(b.nama, ''), 'Brand tanpa nama') nama, (
     (select count(distinct k.id) from konten k join draf d on d.konten_id = k.id where k.brand_id = b.id and d.status = 'gagal')
     + (select count(*) from draf d join konten k on k.id = d.konten_id where k.brand_id = b.id and d.status = 'draf' and d.catatan_revisi is null
         and (d.teks ~ '\S' or exists (select 1 from draf_media where draf_id = d.id)))
     + (select count(*) from akun where brand_id = b.id and kesalahan is not null)
     + (select count(*) from percakapan p where p.brand_id = b.id and exists (
         select 1 from pesan where percakapan_id = p.id and not dari_kita and waktu > coalesce(p.dibaca_pada, '-infinity')))
   )::int perlu from brand b order by b.id`);

export async function ambilBrand(id: number): Promise<Brand> {
  const [b] = Number.isSafeInteger(id) && id > 0 && id < 2 ** 31 ? await q<Brand>("select * from brand where id = $1", [id]) : [];
  if (!b) throw new Galat("Brand tidak ditemukan. Muat ulang halaman.");
  return b;
}

function namaSah(nama: string) {
  const n = nama.trim();
  if (!n) throw new Galat("Nama brand masih kosong.");
  if (n.length > 80) throw new Galat("Nama brand maksimal 80 karakter.");
  return n;
}
async function pastikanNamaBebas(nama: string, kecuali = 0) {
  if ((await q("select 1 from brand where lower(nama) = lower($1) and id <> $2", [nama, kecuali])).length) throw new Galat("Sudah ada brand dengan nama itu.");
}

export async function buatBrand(mentah: string): Promise<number> {
  const nama = namaSah(mentah);
  await pastikanNamaBebas(nama);
  return (await q<{ id: number }>("insert into brand (nama) values ($1) returning id", [nama]))[0].id;
}

export async function simpanBrand(id: number, b: IsiBrand) {
  await ambilBrand(id);
  const nama = namaSah(b.nama);
  await pastikanNamaBebas(nama, id);
  await q(
    `update brand set nama = $1, gaya_bahasa = $2, audiens = $3, kata_terlarang = $4, contoh_caption = $5, catatan = $6 where id = $7`,
    [nama, b.gaya_bahasa, b.audiens, b.kata_terlarang, b.contoh_caption, b.catatan, id]);
}

export const isiBrand = async (id: number) => (await q<{ konten: number; media: number }>(
  "select (select count(*)::int from konten where brand_id = $1) konten, (select count(*)::int from media where brand_id = $1) media", [id]))[0];

/** Menghapus brand beserta seluruh isinya. Postingan yang sudah terbit di media sosial tidak ikut terhapus. */
export async function hapusBrand(id: number) {
  await ambilBrand(id);
  const berkas = await tx(async (q) => {
    // Semua baris dikunci, supaya dua penghapusan bersamaan tidak menghabiskan brand.
    if ((await q("select id from brand order by id for update")).length < 2) throw new Galat("Ini satu-satunya brand, jadi tidak bisa dihapus.");
    const draf = await q<{ status: string }>("select d.status from draf d join konten k on k.id = d.konten_id where k.brand_id = $1 for update of d", [id]);
    if (draf.some((d) => d.status === "memproses")) throw new Galat("Ada konten yang sedang dikirim. Coba lagi sebentar.");
    await q(`insert into riwayat (draf_id, kejadian, pelaku, brand_id, topik, platform)
      select d.id, 'Dihapus bersama brand', $2, k.brand_id, k.topik, d.platform from draf d join konten k on k.id = d.konten_id where k.brand_id = $1`, [id, pelakuKini()]);
    await q("delete from konten where brand_id = $1", [id]);
    const m = await q<{ berkas: string; berkas_ig: string | null }>("delete from media where brand_id = $1 returning berkas, berkas_ig", [id]);
    await q("delete from percakapan where brand_id = $1", [id]);
    await q("delete from akun where brand_id = $1", [id]);
    await q("delete from brand where id = $1", [id]);
    return m.flatMap((x) => [x.berkas, x.berkas_ig]).filter((b): b is string => !!b);
  });
  // Datanya sudah terhapus; berkas yang tertinggal tidak boleh membuatnya tampak gagal.
  if (berkas.length) await gudang.hapus(berkas).catch((e) => console.error("Berkas brand belum terhapus:", e instanceof Error ? e.message : e));
}
