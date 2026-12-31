import { env } from "../env";
import type { Platform } from "../platform";
import { meta, MetaGalat } from "./http";
import type { Kredensial } from "./penerbit";

/** null berarti Meta tidak memberikan angkanya, bukan nol. */
export type Angka = { dilihat: number | null; jangkauan: number | null; suka: number | null; komentar: number | null; dibagikan: number | null; disimpan: number | null };
export type HasilAngka = { angka: Angka; /** Sebagian angka tidak terbaca karena izin. */ kurang: string | null };

type Metrik = { name: string; values?: { value?: unknown }[]; total_value?: { value?: unknown } };
type Peta = Record<string, number>;
const bulat = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.round(v) : null);
const izinKurang = (e: unknown): e is MetaGalat => e instanceof MetaGalat && (e.kode === 10 || e.kode === 200);

/** Meta menolak seluruh permintaan bila satu nama tidak berlaku untuk jenis postingan itu, jadi diulang satu per satu. */
async function bertahap<T extends object>(nama: string[], minta: (nama: string[]) => Promise<T>): Promise<T> {
  try {
    return await minta(nama);
  } catch (e) {
    if (!(e instanceof MetaGalat) || e.kode !== 100) throw e;
    if (nama.length === 1) return {} as T;
  }
  const hasil = {} as T;
  for (const n of nama) Object.assign(hasil, await bertahap([n], minta));
  return hasil;
}

const wawasan = (url: string, token: string, metrik: string[]) => bertahap<Peta>(metrik, async (m) => {
  const r = await meta<{ data?: Metrik[] }>("GET", url, token, { metric: m.join(",") });
  const peta: Peta = {};
  for (const x of r.data ?? []) {
    const v = bulat(x.total_value?.value ?? x.values?.at(-1)?.value);
    if (v !== null) peta[x.name] = v;
  }
  return peta;
});

const jumlah = (...a: (number | undefined)[]) => {
  const ada = a.filter((x) => x !== undefined);
  return ada.length ? ada.reduce((x, y) => x + y, 0) : null;
};

export async function ambilAngka(platform: Platform, k: Kredensial, id: string): Promise<HasilAngka> {
  if (platform === "instagram") {
    const p = await wawasan(`${env.igBase}/${id}/insights`, k.token, ["views", "reach", "likes", "comments", "shares", "saved"]);
    return { kurang: null, angka: { dilihat: p.views ?? null, jangkauan: p.reach ?? null, suka: p.likes ?? null, komentar: p.comments ?? null, dibagikan: p.shares ?? null, disimpan: p.saved ?? null } };
  }
  if (platform === "threads") {
    const p = await wawasan(`${env.threadsBase}/${id}/insights`, k.token, ["views", "likes", "replies", "reposts", "quotes", "shares"]);
    return { kurang: null, angka: { dilihat: p.views ?? null, jangkauan: null, suka: p.likes ?? null, komentar: p.replies ?? null, dibagikan: jumlah(p.reposts, p.quotes, p.shares), disimpan: null } };
  }
  type Ringkas = { summary?: { total_count?: number } };
  type Isi = { reactions?: Ringkas; comments?: Ringkas; shares?: { count?: number } };
  const r = await bertahap(["reactions.summary(total_count).limit(0)", "comments.summary(true).limit(0)", "shares"], async (f) => {
    const x = await meta<Isi>("GET", `${env.fbBase}/${id}`, k.token, { fields: f.join(",") });
    // Facebook tidak menyertakan shares selama belum ada yang membagikan.
    return f.includes("shares") ? { ...x, shares: { count: x.shares?.count ?? 0 } } : x;
  });
  // Jumlah dilihat butuh izin tersendiri. Tanpa izin itu, suka dan komentar tetap dipakai.
  let kurang: string | null = null;
  const p = await wawasan(`${env.fbBase}/${id}/insights`, k.token, ["post_media_view"]).catch((e): Peta => {
    if (!izinKurang(e)) throw e;
    kurang = e.message;
    return {};
  });
  return { kurang, angka: {
    dilihat: p.post_media_view ?? null, jangkauan: null, suka: bulat(r.reactions?.summary?.total_count),
    komentar: bulat(r.comments?.summary?.total_count), dibagikan: bulat(r.shares?.count), disimpan: null,
  } };
}
