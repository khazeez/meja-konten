import { readFileSync } from "node:fs";
import { attachDatabasePool } from "@vercel/functions";
import pg from "pg";
import { env } from "./env";
import { Galat } from "./galat";

export type Q = <T = Record<string, unknown>>(sql: string, params?: unknown[]) => Promise<T[]>;

const CA_BAWAAN = "./supabase-ca.crt";

/** Database di luar mesin ini wajib lewat TLS yang identitasnya diperiksa, karena menyimpan token dan DM. */
export function setelanKoneksi(alamat: string, berkasCa: string): pg.PoolConfig {
  if (/:\[[^\]]*\]@/.test(alamat)) {
    throw new Galat("Password database Supabase belum diisi di .env (ini bukan password login aplikasi). Jalankan: npm run sambung");
  }
  let u: URL;
  try {
    u = new URL(alamat);
  } catch {
    throw new Galat("DATABASE_URL tidak terbaca. Jika password memuat simbol, ganti dengan password huruf dan angka saja.");
  }
  // Tanpa titik berarti nama container di jaringan Docker yang sama.
  const lokal = ["127.0.0.1", "[::1]"].includes(u.hostname) || !u.hostname.includes(".");
  if (lokal && !berkasCa) return { connectionString: alamat };
  const berkas = berkasCa || CA_BAWAAN;
  let ca: string;
  try {
    ca = readFileSync(/* turbopackIgnore: true */ berkas, "utf8");
  } catch {
    throw new Galat(`Sertifikat database tidak ditemukan di ${berkas}. Unduh dari dashboard Supabase (Database Settings, SSL Configuration), lalu simpan dengan nama itu.`);
  }
  // Parameter ssl di alamat akan menimpa setelan di bawah, jadi dibuang.
  for (const k of [...u.searchParams.keys()]) if (k.startsWith("ssl") || k === "uselibpqcompat") u.searchParams.delete(k);
  return { connectionString: u.toString(), ssl: { ca, rejectUnauthorized: true } };
}

/** Penjelasan untuk masalah database yang bisa diperbaiki pengguna, atau null bila bukan itu sebabnya. */
export function jelaskanGalatDb(e: unknown): string | null {
  if (e instanceof Galat) return e.message;
  const { code = "", message = "" } = (e ?? {}) as { code?: string; message?: string };
  if (code === "42P01") return "Tabel database belum dibuat. Jalankan: npm run migrate";
  if (code === "28P01" || code === "28000") return "Supabase menolak password database di .env (ini bukan password login aplikasi). Jalankan: npm run sambung";
  if (/CERT|SELF_SIGNED|UNABLE_TO/.test(code)) return "Sertifikat database tidak cocok. Unduh ulang dari dashboard Supabase.";
  if (/tenant|user not found/i.test(message)) return "Proyek Supabase tidak ditemukan. Salin ulang connection string-nya ke .env.";
  if (/^(ECONNREFUSED|ENOTFOUND|EAI_AGAIN|ETIMEDOUT|ENETUNREACH|EHOSTUNREACH|ECONNRESET)$/.test(code) || /timeout/i.test(message)) {
    return "Database tidak bisa dihubungi. Periksa DATABASE_URL di .env, dan pastikan proyek Supabase tidak sedang dijeda.";
  }
  return null;
}

const g = globalThis as { _pool?: pg.Pool; _alamat?: string };
export const pool: pg.Pool = new Proxy({} as pg.Pool, {
  get(_, k) {
    // .env bisa berubah saat server pengembangan berjalan, jadi koneksi lama harus diganti.
    const alamat = env.databaseUrl;
    if (!g._pool || g._alamat !== alamat) {
      const setelan = setelanKoneksi(alamat, env.databaseCaFile);
      g._pool?.end().catch(() => {});
      g._alamat = alamat;
      g._pool = new pg.Pool({
        ...setelan,
        // Web dan penjadwal berbagi jatah 15 koneksi pooler Supabase.
        max: Number(process.env.DB_POOL_MAX) || 8,
        connectionTimeoutMillis: 10_000,
        // Membuka koneksi ke server yang jauh butuh sekitar satu detik, jadi koneksi menganggur dipertahankan.
        // Di Vercel sebaliknya: server bisa dibekukan, jadi koneksi ditutup sebelum itu.
        idleTimeoutMillis: process.env.VERCEL ? 5_000 : 300_000,
        keepAlive: true,
      });
      if (process.env.VERCEL) attachDatabasePool(g._pool);
      g._pool.on("error", (e) => console.error("Koneksi database terputus:", e.message));
    }
    const v = Reflect.get(g._pool, k);
    return typeof v === "function" ? v.bind(g._pool) : v;
  },
});

export const q: Q = async (sql, params) => (await pool.query(sql, params)).rows as never;

export async function tx<T>(fn: (q: Q) => Promise<T>): Promise<T> {
  const c = await pool.connect();
  try {
    await c.query("begin");
    const hasil = await fn(async (sql, params) => (await c.query(sql, params)).rows as never);
    await c.query("commit");
    return hasil;
  } catch (e) {
    await c.query("rollback").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}
