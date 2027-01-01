import path from "node:path";
import { renderAsync } from "@resvg/resvg-js";
import sharp from "sharp";
import { q } from "./db";
import { Galat } from "./galat";
import { baca } from "./gudang";
import { simpanGambar } from "./media";

export const UKURAN_GAMBAR = { potret: [1080, 1350], persegi: [1080, 1080], cerita: [1080, 1920], lanskap: [1200, 630] } as const;
export const MAKS_SVG = 200_000;
const HURUF = ["PlusJakartaSans_400Regular", "PlusJakartaSans_600SemiBold", "PlusJakartaSans_800ExtraBold", "PlayfairDisplay_700Bold", "Caveat_700Bold"];
const berkasHuruf = () => HURUF.map((f) => path.join(/* turbopackIgnore: true */ process.cwd(), "fonts", `${f}.ttf`));
const MEDIA = /^media:([0-9a-f-]{36})$/i;

/** Hanya bentuk, teks, warna, dan foto milik brand sendiri. Apa pun yang bisa menjalankan atau mengambil sesuatu dari luar ditolak. */
export function periksaSvg(svg: string): string[] {
  if (Buffer.byteLength(svg) > MAKS_SVG) throw new Galat("SVG terlalu besar, maksimal 200 KB.");
  if (!/^\s*<svg[\s>]/i.test(svg)) throw new Galat("Isinya harus SVG utuh yang diawali <svg.");
  const larang: [RegExp, string][] = [
    [/<!|<\?/, "deklarasi, komentar, atau CDATA"], [/\\/, "garis miring terbalik"],
    [/<\s*(?:[\w-]+:)?(script|foreignobject|iframe|a|use|animate\w*|set|handler|listener|feimage)[\s/>]/i, "elemen script, tautan, use, atau animasi"],
    [/[\s"'/]on\w+\s*=/i, "atribut yang menjalankan perintah"], [/@import|@font-face|javascript:/i, "sumber dari luar"],
  ];
  for (const [pola, sebab] of larang) if (pola.test(svg)) throw new Galat(`SVG ditolak karena berisi ${sebab}.`);
  for (const [, isi] of svg.matchAll(/url\(([^)]*)\)?/gi)) if (!/^\s*["']?#[\w-]+["']?\s*$/.test(isi)) throw new Galat("SVG ditolak karena mengambil sumber dari luar.");
  const id = new Set<string>();
  const href = [...svg.matchAll(/href\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)];
  if (href.length !== (svg.match(/href/gi)?.length ?? 0)) throw new Galat("SVG ditolak karena href-nya tidak jelas.");
  for (const h of href) {
    const v = h[1] ?? h[2] ?? "";
    const m = MEDIA.exec(v);
    if (m) id.add(m[1].toLowerCase());
    else if (!/^#[\w-]+$/.test(v)) throw new Galat("SVG ditolak karena berisi tautan. Untuk foto, pakai href=\"media:<media_id>\" dari daftar_media.");
  }
  if (id.size > 5) throw new Galat("Maksimal 5 foto dalam satu gambar.");
  return [...id];
}

async function sisipkanFoto(brandId: number, svg: string, id: string[]) {
  if (!id.length) return svg;
  const foto = await q<{ id: string; berkas: string }>("select id, berkas from media where brand_id = $1 and jenis = 'gambar' and id = any($2::uuid[])", [brandId, id]);
  if (foto.length !== id.length) throw new Galat("Ada foto yang tidak ditemukan di brand ini. Pakai media_id foto dari daftar_media.");
  const isi = new Map(await Promise.all(foto.map(async (f) => {
    const b = await sharp(await baca(f.berkas)).resize(1600, 1600, { fit: "inside", withoutEnlargement: true }).jpeg({ quality: 85 }).toBuffer();
    return [f.id, `data:image/jpeg;base64,${b.toString("base64")}`] as const;
  })));
  return svg.replace(/media:([0-9a-f-]{36})/gi, (utuh, x: string) => isi.get(x.toLowerCase()) ?? utuh);
}

/** Ukuran kanvas ditentukan aplikasi, bukan SVG-nya, supaya hasilnya pas untuk platform dan tidak bisa meledak besarnya. */
export function pasKanvas(svg: string, [w, h]: readonly [number, number] | readonly number[]) {
  return svg.replace(/<svg([^>]*)>/i, (_, atribut: string) => {
    const ada = /\sviewBox\s*=/i.test(atribut);
    const bersih = atribut.replace(/\s(width|height|preserveAspectRatio)\s*=\s*("[^"]*"|'[^']*')/gi, "").replace(/\/$/, "");
    return `<svg${bersih} width="${w}" height="${h}"${ada ? "" : ` viewBox="0 0 ${w} ${h}"`} preserveAspectRatio="xMidYMid slice">`;
  });
}

export async function buatGambar(brandId: number, svg: string, ukuran: keyof typeof UKURAN_GAMBAR, nama: string) {
  const foto = periksaSvg(svg);
  const siap = pasKanvas(await sisipkanFoto(brandId, svg, foto), UKURAN_GAMBAR[ukuran]);
  const png = await renderAsync(siap, {
    font: { fontFiles: berkasHuruf(), loadSystemFonts: false, defaultFontFamily: "Plus Jakarta Sans", sansSerifFamily: "Plus Jakarta Sans", serifFamily: "Playfair Display", cursiveFamily: "Caveat" },
  }).then((r) => Buffer.from(r.asPng()), (e: unknown) => {
    throw new Galat(`SVG tidak bisa digambar: ${String(e instanceof Error ? e.message : e).slice(0, 200)}`);
  });
  const media = await simpanGambar(brandId, png, nama);
  const contoh = await sharp(png).resize(720, 720, { fit: "inside" }).jpeg({ quality: 75 }).toBuffer();
  return { media, contoh: contoh.toString("base64") };
}
