import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { env } from "./env";

export const acak = (byte = 32) => randomBytes(byte).toString("base64url");
export const hash = (s: string) => createHash("sha256").update(s).digest("hex");
export const samaAman = (a: string, b: string) =>
  timingSafeEqual(createHash("sha256").update(a).digest(), createHash("sha256").update(b).digest());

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
