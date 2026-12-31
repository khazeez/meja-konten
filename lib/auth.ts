import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { q } from "./db";
import { publikHttps } from "./env";
import { Galat } from "./galat";
import { cariOwner, gantiPassword, passwordCocok, type Owner } from "./owner";
import { acak, hash } from "./rahasia";

const COOKIE = "sesi";
const UMUR_HARI = 30;

/** Di-cache per permintaan, karena layout dan halaman sama-sama memeriksanya. */
const sesiKini = cache(async (): Promise<{ owner: Owner | null } | null> => {
  const t = (await cookies()).get(COOKIE)?.value;
  if (!t) return null;
  const [s] = await q<{ owner: Owner | null }>(
    `select case when o.id is not null then json_build_object('id', o.id, 'nama', o.nama, 'username', o.username) end owner
     from sesi s left join owner o on o.id = s.owner_id where s.hash = $1 and s.kedaluwarsa > now()`, [hash(t)]);
  return s ?? null;
});
export const sudahMasuk = async () => !!(await sesiKini());
/** Orang yang login. Kosong untuk sesi lama, atau selama belum ada username. */
export const ownerKini = async () => (await sesiKini())?.owner ?? null;
export async function kaitkanSesi(ownerId: number) {
  const t = (await cookies()).get(COOKIE)?.value;
  if (t) await q("update sesi set owner_id = $2 where hash = $1", [hash(t), ownerId]);
}

/** Wajib dipanggil di setiap halaman, action, dan route pribadi. */
export async function wajibMasuk(lanjut?: string) {
  if (!(await sudahMasuk())) redirect(lanjut ? `/masuk?lanjut=${encodeURIComponent(lanjut)}` : "/masuk");
}

/** Memeriksa password dengan batas percobaan per alamat, supaya tidak bisa ditebak berulang-ulang. */
async function periksa(cek: () => Promise<boolean>, pesan: string) {
  // Entri terakhir ditulis oleh reverse proxy kita sendiri, jadi tidak bisa dipalsukan pengunjung.
  const ip = (await headers()).get("x-forwarded-for")?.split(",").at(-1)?.trim() ?? "lokal";
  await q("delete from login_gagal where waktu < now() - interval '15 minutes'");
  const [{ n }] = await q<{ n: number }>("select count(*)::int n from login_gagal where ip = $1", [ip]);
  if (n >= 10) throw new Galat("Terlalu banyak percobaan. Coba lagi 15 menit lagi.");
  if (await cek()) return;
  await q("insert into login_gagal (ip) values ($1)", [ip]);
  throw new Galat(pesan);
}

/** Setelah diganti, perangkat lain milik orang ini harus masuk lagi. */
export async function ubahPassword(lama: string, baru: string) {
  const owner = await ownerKini();
  if (!owner) throw new Galat("Keluar dulu, lalu masuk lagi dengan username kamu.");
  await periksa(() => passwordCocok(owner.id, lama), "Password sekarang salah.");
  await gantiPassword(owner.id, baru);
  await q("delete from sesi where owner_id = $1 and hash <> $2", [owner.id, hash((await cookies()).get(COOKIE)?.value ?? "")]);
}

export async function masuk(username: string, password: string) {
  const owner = await cariOwner(username);
  await periksa(async () => (await passwordCocok(owner?.id ?? null, password)) && owner !== undefined, "Username atau password salah.");
  const token = acak();
  await q("delete from sesi where kedaluwarsa < now()");
  await q("insert into sesi (hash, kedaluwarsa, owner_id) values ($1, now() + $2 * interval '1 day', $3)", [hash(token), UMUR_HARI, owner?.id ?? null]);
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
