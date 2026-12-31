import { metaTiruan } from "./meta-tiruan";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

/** Basis data uji dikosongkan setiap kali, jadi namanya wajib berakhiran _test. */
export async function siapkan(skema: string) {
  const url = process.env.TEST_DATABASE_URL;
  if (!url || !new URL(url).pathname.endsWith("_test")) throw new Error("Isi TEST_DATABASE_URL dengan database berakhiran _test.");
  const m = await metaTiruan();
  Object.assign(process.env, {
    DATABASE_URL: `${url}?options=-c%20search_path%3D${skema}`, PUBLIC_URL: "https://konten.test", ADMIN_PASSWORD: "x",
    ENCRYPTION_KEY: Buffer.alloc(32, 7).toString("base64"), MEDIA_DIR: mkdtempSync(path.join(tmpdir(), "konten-")),
    META_IG_BASE: m.url, META_FB_BASE: m.url, META_THREADS_BASE: m.url,
  });
  const { q, pool } = await import("@/lib/db");
  await q(`drop schema if exists ${skema} cascade`);
  await q(`create schema ${skema}`);
  const { readdir, readFile } = await import("node:fs/promises");
  for (const f of (await readdir("migrations")).sort()) await q(await readFile(`migrations/${f}`, "utf8"));
  return { m, q, tutup: async () => { m.tutup(); await q(`drop schema ${skema} cascade`); await pool.end(); } };
}
