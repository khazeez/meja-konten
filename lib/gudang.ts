import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { env } from "./env";
import { Galat } from "./galat";
import { acak } from "./rahasia";

/** Tempat menyimpan foto dan video: Supabase Storage bila kuncinya terisi, selain itu disk server. */
export const BUCKET = "meja-konten";
export const diSupabase = () => !!env.supabaseSecret;
/** Disk Vercel tidak bisa ditulisi, jadi di sana kunci Supabase wajib ada. */
export const penyimpananSiap = () => diSupabase() || !process.env.VERCEL;

const klien = () => createClient(env.supabaseUrl, env.supabaseSecret, { auth: { persistSession: false, autoRefreshToken: false } }).storage.from(BUCKET);
export const lokasi = (berkas: string) => path.join(/* turbopackIgnore: true */ path.resolve(env.mediaDir), berkas);

const urlSupabase = (berkas: string) => `${env.supabaseUrl}/storage/v1/object/public/${BUCKET}/${berkas}`;
/** Alamat yang diambil Meta. */
export const urlPublik = (berkas: string) => (diSupabase() ? urlSupabase(berkas) : `${env.publicUrl}/media/${berkas}`);

function periksa<T>(r: { data: T; error: { message: string } | null }): NonNullable<T> {
  if (r.error || !r.data) {
    console.error("Supabase Storage:", r.error?.message);
    throw new Galat("Penyimpanan media Supabase menolak permintaan. Periksa SUPABASE_SECRET_KEY.");
  }
  return r.data as NonNullable<T>;
}

export const TIPE = { jpg: "image/jpeg", mp4: "video/mp4", mov: "video/quicktime" };
export async function tulis(berkas: string, isi: Buffer) {
  if (diSupabase()) {
    periksa(await klien().upload(berkas, isi, { contentType: TIPE[path.extname(berkas).slice(1) as "jpg"], cacheControl: "31536000" }));
    return;
  }
  await mkdir(path.dirname(lokasi(berkas)), { recursive: true });
  await writeFile(lokasi(berkas), isi);
}

export async function hapus(berkas: string[]) {
  if (diSupabase()) {
    // Supabase menerima paling banyak 1000 berkas per permintaan.
    for (let i = 0; i < berkas.length; i += 1000) {
      const { error } = await klien().remove(berkas.slice(i, i + 1000));
      if (error) console.error("Gagal menghapus media:", error.message);
    }
  } else for (const b of berkas) await rm(lokasi(b), { force: true });
}

const AWALAN = "masuk/";
export const idUnggahSah = (id: unknown): id is string => typeof id === "string" && /^masuk\/[\w-]{24}$/.test(id);

/** Browser mengunggah langsung ke Supabase, karena server Vercel membatasi ukuran permintaan. */
export async function mulaiUnggah() {
  const id = AWALAN + acak(18);
  return { id, url: periksa(await klien().createSignedUploadUrl(id)).signedUrl };
}
export async function bacaKepala(id: string) {
  const r = await fetch(urlSupabase(id), { headers: { range: "bytes=0-11" }, cache: "no-store" });
  if (!r.ok) throw new Galat("Unggahan tidak ditemukan. Coba unggah lagi.");
  return Buffer.from(await r.arrayBuffer()).subarray(0, 12);
}
export async function info(id: string) {
  return Number(periksa(await klien().info(id)).size ?? 0);
}
export const unduh = async (id: string) => Buffer.from(await periksa(await klien().download(id)).arrayBuffer());
export const baca = (berkas: string) => (diSupabase() ? unduh(berkas) : readFile(lokasi(berkas)));
export const pindah = async (dari: string, ke: string) => { periksa(await klien().move(dari, ke)); };
