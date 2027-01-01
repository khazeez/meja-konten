import { createWriteStream } from "node:fs";
import { mkdir, open, rename, rm, stat } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import sharp from "sharp";
import { ambilBerkas } from "./ambil";
import { ambilBrand } from "./brand";
import { q } from "./db";
import { env } from "./env";
import { Galat } from "./galat";
import * as gudang from "./gudang";
import type { MediaRingkas } from "./platform";
import { acak } from "./rahasia";

const MB = 1024 * 1024;
// Paket gratis Supabase membatasi 50 MB per berkas.
export const maksBerkas = () => (gudang.diSupabase() ? 50 : 300) * MB;
const MAKS_FOTO = 40 * MB;
const IG_MIN = 4 / 5;
const IG_MAKS = 1.91;

export type Media = MediaRingkas & { ukuran: string; lebar: number | null; tinggi: number | null; dibuat_pada: Date; dipakai: number };

export const daftarMedia = (brandId: number, limit = 200) => q<Media>(
  `select m.*, (select count(*)::int from draf_media d where d.media_id = m.id) dipakai
   from media m where brand_id = $1 order by dibuat_pada desc limit $2`, [brandId, limit]);

export const terlaluBesar = () => new Galat(`Ukuran berkas melebihi ${maksBerkas() / MB} MB.`);

/** Jenis ditentukan dari isi berkas, bukan dari namanya. */
function ekstensiVideo(kepala: Buffer): "mp4" | "mov" | null {
  const merek = kepala.toString("latin1", 8, 12);
  if (kepala.toString("latin1", 4, 8) !== "ftyp" || /^(hei|hev|mif|msf|avi)/.test(merek)) return null;
  return merek === "qt  " ? "mov" : "mp4";
}

/** Unggahan lewat server, untuk penyimpanan di disk. */
export async function simpanMedia(brandId: number, aliran: ReadableStream<Uint8Array>, namaAsli: string): Promise<MediaRingkas> {
  await ambilBrand(brandId);
  await mkdir(path.resolve(env.mediaDir), { recursive: true });
  const nama = acak(18);
  const sementara = gudang.lokasi(`.${nama}.unggah`);
  try {
    let total = 0;
    await pipeline(
      Readable.fromWeb(aliran as never),
      async function* (sumber: AsyncIterable<Buffer>) {
        for await (const b of sumber) {
          total += b.length;
          if (total > maksBerkas()) throw terlaluBesar();
          yield b;
        }
      },
      createWriteStream(sementara),
    );
    if (total === 0) throw new Galat("Berkas kosong.");

    const kepala = Buffer.alloc(12);
    const f = await open(sementara);
    await f.read(kepala, 0, 12, 0);
    await f.close();
    const ext = ekstensiVideo(kepala);
    if (ext) {
      await rename(sementara, gudang.lokasi(`${nama}.${ext}`));
      return await catat(brandId, `${nama}.${ext}`, null, namaAsli, "video", total);
    }
    if (total > MAKS_FOTO) throw new Galat("Ukuran foto melebihi 40 MB.");
    return await simpanFoto(brandId, sementara, nama, namaAsli);
  } finally {
    await rm(sementara, { force: true });
  }
}

/** Menyelesaikan unggahan yang dikirim browser langsung ke Supabase. */
export async function terimaUnggahan(brandId: number, id: string, namaAsli: string): Promise<MediaRingkas> {
  const nama = acak(18);
  try {
    await ambilBrand(brandId);
    const [kepala, ukuran] = await Promise.all([gudang.bacaKepala(id), gudang.info(id)]);
    const ext = ekstensiVideo(kepala);
    if (ext) {
      await gudang.pindah(id, `${nama}.${ext}`);
      return await catat(brandId, `${nama}.${ext}`, null, namaAsli, "video", ukuran);
    }
    if (ukuran > MAKS_FOTO) throw new Galat("Ukuran foto melebihi 40 MB.");
    const hasil = await simpanFoto(brandId, await gudang.unduh(id), nama, namaAsli);
    await gudang.hapus([id]);
    return hasil;
  } catch (e) {
    await gudang.hapus([id]);
    throw e;
  }
}

const fotoDikenal = (k: Buffer) => k.toString("hex", 0, 3) === "ffd8ff" || k.toString("latin1", 1, 4) === "PNG" || k.toString("latin1", 8, 12) === "WEBP";

/** Mengambil foto atau video dari tautan publik, untuk asisten AI. */
export async function simpanDariTautan(brandId: number, url: string, namaAsli?: string): Promise<MediaRingkas> {
  if (!gudang.penyimpananSiap()) throw new Galat("Penyimpanan foto dan video belum diaktifkan di server.");
  await ambilBrand(brandId);
  const isi = await ambilBerkas(url, 50 * MB);
  const nama = acak(18);
  const asli = namaAsli?.trim() || decodeURI(new URL(url).pathname.split("/").at(-1) ?? "") || "media";
  const ext = ekstensiVideo(isi.subarray(0, 12));
  if (!ext) {
    if (!fotoDikenal(isi)) throw new Galat("Isinya bukan foto JPG, PNG, atau WebP, dan bukan video MP4 atau MOV.");
    if (isi.length > MAKS_FOTO) throw new Galat("Ukuran foto melebihi 40 MB.");
    return simpanFoto(brandId, isi, nama, asli);
  }
  await gudang.tulis(`${nama}.${ext}`, isi);
  return catat(brandId, `${nama}.${ext}`, null, asli, "video", isi.length);
}

export async function simpanGambar(brandId: number, isi: Buffer, nama: string) {
  if (!gudang.penyimpananSiap()) throw new Galat("Penyimpanan foto dan video belum diaktifkan di server.");
  return simpanFoto(brandId, isi, acak(18), nama);
}

async function simpanFoto(brandId: number, sumber: string | Buffer, nama: string, namaAsli: string) {
  // Semua foto menjadi JPEG karena Instagram hanya menerima JPEG. Metadata lokasi ikut terbuang.
  const { data, info } = await sharp(sumber).rotate().resize(2048, 2048, { fit: "inside", withoutEnlargement: true })
    .flatten({ background: "#fff" }).toColourspace("srgb").jpeg({ quality: 88 }).toBuffer({ resolveWithObject: true })
    .catch(() => {
      throw new Galat("Berkas tidak bisa dibaca. Gunakan foto JPG, PNG, atau WebP, atau video MP4 atau MOV.");
    });
  await gudang.tulis(`${nama}.jpg`, data);
  // Rasio di luar batas Instagram diberi tepi putih, bukan dipotong.
  const rasio = info.width / info.height;
  let berkasIg: string | null = null;
  if (rasio < IG_MIN || rasio > IG_MAKS) {
    berkasIg = `${nama}-ig.jpg`;
    const [w, h] = rasio < IG_MIN ? [Math.ceil(info.height * IG_MIN), info.height] : [info.width, Math.ceil(info.width / IG_MAKS)];
    await gudang.tulis(berkasIg, await sharp(data).resize(w, h, { fit: "contain", background: "#fff" }).jpeg({ quality: 88 }).toBuffer());
  }
  return catat(brandId, `${nama}.jpg`, berkasIg, namaAsli, "gambar", info.size, info.width, info.height);
}

async function catat(brandId: number, berkas: string, ig: string | null, asli: string, jenis: string, ukuran: number, w?: number, h?: number) {
  const [m] = await q<MediaRingkas>(
    `insert into media (berkas, berkas_ig, nama_asli, jenis, ukuran, lebar, tinggi, brand_id) values ($1,$2,$3,$4,$5,$6,$7,$8)
     returning id, berkas, berkas_ig, nama_asli, jenis`, [berkas, ig, asli.slice(0, 200), jenis, ukuran, w ?? null, h ?? null, brandId]);
  return m;
}

export async function hapusMedia(id: string) {
  const [m] = await q<{ berkas: string; berkas_ig: string | null }>(
    "delete from media where id = $1 and not exists (select 1 from draf_media where media_id = $1) returning berkas, berkas_ig", [id]);
  if (!m) throw new Galat("Media masih dipakai di sebuah draf.");
  await gudang.hapus([m.berkas, m.berkas_ig].filter((b): b is string => !!b));
}

export const namaBerkasSah = (berkas: string) => /^[\w-]+\.(jpg|mp4|mov)$/.test(berkas);
export async function infoBerkas(berkas: string) {
  if (!namaBerkasSah(berkas)) return null;
  const p = gudang.lokasi(berkas);
  const s = await stat(p).catch(() => null);
  const tipe = gudang.TIPE[berkas.split(".")[1] as "jpg"];
  return s?.isFile() ? { path: p, ukuran: s.size, tipe } : null;
}
