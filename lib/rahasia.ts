import { createCipheriv, createDecipheriv, createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { env } from "./env";

export const acak = (byte = 32) => randomBytes(byte).toString("base64url");
export const hash = (s: string) => createHash("sha256").update(s).digest("hex");
export const samaAman = (a: string, b: string) =>
  timingSafeEqual(createHash("sha256").update(a).digest(), createHash("sha256").update(b).digest());

const turunkan = (password: string, garam: Buffer) => new Promise<Buffer>((ok, gagal) =>
  scrypt(password.normalize("NFKC"), garam, 32, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }, (e, k) => (e ? gagal(e) : ok(k))));
/** Hash password satu arah: tidak bisa dibaca kembali, hanya bisa dicocokkan. */
export async function hashPassword(password: string) {
  const garam = randomBytes(16);
  return `scrypt:${garam.toString("base64url")}:${(await turunkan(password, garam)).toString("base64url")}`;
}
export async function cocokPassword(password: string, tersimpan: string) {
  const [jenis, garam, kunci] = tersimpan.split(":");
  if (jenis !== "scrypt" || !garam || !kunci) return false;
  const k = Buffer.from(kunci, "base64url");
  return k.length === 32 && timingSafeEqual(await turunkan(password, Buffer.from(garam, "base64url")), k);
}

export function enkripsi(teks: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", env.encryptionKey, iv);
  const isi = Buffer.concat([c.update(teks, "utf8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), isi]).toString("base64");
}

export function dekripsi(data: string): string {
  const b = Buffer.from(data, "base64");
  const d = createDecipheriv("aes-256-gcm", env.encryptionKey, b.subarray(0, 12));
  d.setAuthTag(b.subarray(12, 28));
  return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString("utf8");
}
