import { ambilBrand } from "./brand";
import { q } from "./db";
import { Galat } from "./galat";

export const KECOCOKAN = ["tinggi", "sedang", "rendah"] as const;
export type IsiIde = { judul: string; sudut?: string; sumber?: string; kecocokan?: (typeof KECOCOKAN)[number] | null; risiko?: string };
export type Ide = { id: string; brand_id: number; judul: string; sudut: string; sumber: string; kecocokan: string | null; risiko: string; pembuat: string; konten_id: string | null; dibuat_pada: Date };

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
function tautanSah(s: string) {
  if (!s) return "";
  if (!URL.canParse(s) || !/^https?:$/.test(new URL(s).protocol)) throw new Galat("Link sumber harus diawali https://.");
  return s;
}

export async function simpanIde(brandId: number, i: IsiIde, pembuat: string): Promise<string> {
  await ambilBrand(brandId);
  const judul = i.judul.trim();
  if (!judul) throw new Galat("Judul idenya masih kosong.");
  if (judul.length > 200) throw new Galat("Judul ide maksimal 200 karakter.");
  const [b] = await q<{ id: string }>(
    "insert into ide (brand_id, judul, sudut, sumber, kecocokan, risiko, pembuat) values ($1,$2,$3,$4,$5,$6,$7) returning id",
    [brandId, judul, (i.sudut ?? "").trim().slice(0, 2000), tautanSah((i.sumber ?? "").trim().slice(0, 1000)), i.kecocokan || null, (i.risiko ?? "").trim().slice(0, 500), pembuat]);
  return b.id;
}
/** Yang belum dipakai lebih dulu. */
export const daftarIde = (brandId: number, batas = 200) => q<Ide>(
  "select * from ide where brand_id = $1 order by konten_id is not null, dibuat_pada desc limit $2", [brandId, batas]);

export async function ambilIde(brandId: number, id: string): Promise<Ide> {
  const [i] = UUID.test(id) ? await q<Ide>("select * from ide where id = $1 and brand_id = $2", [id, brandId]) : [];
  if (!i) throw new Galat("Ide tidak ditemukan di brand ini.");
  return i;
}
export const pakaiIde = (brandId: number, id: string, kontenId: string) =>
  q("update ide set konten_id = $3 where id = $1 and brand_id = $2", [id, brandId, kontenId]);
export const hapusIde = (brandId: number, id: string) => UUID.test(id) ? q("delete from ide where id = $1 and brand_id = $2", [id, brandId]) : Promise.resolve([]);
/** Bahan dari ide untuk mengisi catatan konten baru. */
export const catatanIde = (i: Ide) => [i.sudut, i.sumber && `Sumber: ${i.sumber}`, i.risiko && `Perlu diperhatikan: ${i.risiko}`].filter(Boolean).join("\n");
