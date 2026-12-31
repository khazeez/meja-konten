import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { q } from "./db";
import { env, publikHttps } from "./env";
import { Galat } from "./galat";
import { acak, hash, samaAman } from "./rahasia";

const COOKIE = "sesi";
const UMUR_HARI = 30;

/** Di-cache per permintaan, karena layout dan halaman sama-sama memeriksanya. */
export const sudahMasuk = cache(async (): Promise<boolean> => {
  const t = (await cookies()).get(COOKIE)?.value;
  if (!t) return false;
  return (await q("select 1 from sesi where hash = $1 and kedaluwarsa > now()", [hash(t)])).length > 0;
});

/** Wajib dipanggil di setiap halaman, action, dan route pribadi. */
export async function wajibMasuk(lanjut?: string) {
  if (!(await sudahMasuk())) redirect(lanjut ? `/masuk?lanjut=${encodeURIComponent(lanjut)}` : "/masuk");
}

export async function masuk(password: string) {
  // Entri terakhir ditulis oleh reverse proxy kita sendiri, jadi tidak bisa dipalsukan pengunjung.
  const ip = (await headers()).get("x-forwarded-for")?.split(",").at(-1)?.trim() ?? "lokal";
  await q("delete from login_gagal where waktu < now() - interval '15 minutes'");
  const [{ n }] = await q<{ n: number }>("select count(*)::int n from login_gagal where ip = $1", [ip]);
  if (n >= 10) throw new Galat("Terlalu banyak percobaan. Coba lagi 15 menit lagi.");
  if (!samaAman(password, env.adminPassword)) {
    await q("insert into login_gagal (ip) values ($1)", [ip]);
    throw new Galat("Password salah.");
  }
  const token = acak();
  await q("delete from sesi where kedaluwarsa < now()");
  await q("insert into sesi values ($1, now() + $2 * interval '1 day')", [hash(token), UMUR_HARI]);
  (await cookies()).set(COOKIE, token, {
    httpOnly: true, sameSite: "lax", secure: publikHttps(), path: "/", maxAge: UMUR_HARI * 86_400,
  });
}

export async function keluar() {
  const jar = await cookies();
  const t = jar.get(COOKIE)?.value;
  if (t) await q("delete from sesi where hash = $1", [hash(t)]);
  jar.delete(COOKIE);
}
