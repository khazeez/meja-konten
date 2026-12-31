import { AsyncLocalStorage } from "node:async_hooks";
import { q, tx } from "./db";
import { env } from "./env";
import { Galat } from "./galat";
import { cocokPassword, hashPassword, samaAman } from "./rahasia";

export type Owner = { id: number; nama: string; username: string };
const MAKS_PASSWORD = 200;
const rapikan = (u: string) => u.trim().toLowerCase();

const konteks = new AsyncLocalStorage<string>();
/** Menjalankan aksi atas nama orang yang login, supaya riwayat mencatat siapa yang melakukannya. */
export const sebagai = <T>(nama: string | undefined, fn: () => Promise<T>) => (nama ? konteks.run(nama, fn) : fn());
export const pelakuKini = () => konteks.getStore() ?? "Pemilik";

export const adaOwner = async () => (await q("select 1 from owner limit 1")).length > 0;

/** null berarti belum ada satu pun username, jadi password saja yang menentukan. undefined berarti tidak dikenal. */
export async function cariOwner(username: string): Promise<Owner | null | undefined> {
  const [o] = await q<Owner>("select id, nama, username from owner where username = $1", [rapikan(username)]);
  return o ?? ((await adaOwner()) ? undefined : null);
}

/** Password milik orang itu bila sudah dibuat. Selama belum, ADMIN_PASSWORD yang berlaku. */
export async function passwordCocok(id: number | null, password: string) {
  if (password.length > MAKS_PASSWORD) return false;
  const [o] = id === null ? [] : await q<{ password_hash: string | null }>("select password_hash from owner where id = $1", [id]);
  return o?.password_hash ? cocokPassword(password, o.password_hash) : samaAman(password, env.adminPassword);
}

export async function gantiPassword(id: number, baru: string) {
  if (baru.length < 8) throw new Galat("Password baru minimal 8 karakter.");
  if (baru.length > MAKS_PASSWORD) throw new Galat(`Password maksimal ${MAKS_PASSWORD} karakter.`);
  await q("update owner set password_hash = $2 where id = $1", [id, await hashPassword(baru)]);
}

/** Mengubah profil orang yang login. Tanpa `id`, membuat owner pertama. */
export async function simpanOwner(id: number | null, p: { nama: string; username: string }): Promise<number> {
  const nama = p.nama.trim();
  const username = rapikan(p.username);
  if (!nama) throw new Galat("Isi nama kamu.");
  if (nama.length > 40) throw new Galat("Nama maksimal 40 karakter.");
  if (!/^[a-z0-9._-]{3,30}$/.test(username)) throw new Galat("Username 3 sampai 30 karakter: huruf, angka, titik, garis bawah, atau strip, tanpa spasi.");
  return tx(async (q) => {
    await q("lock table owner in share row exclusive mode");
    const semua = await q<{ id: number; username: string }>("select id, username from owner");
    if (semua.some((o) => o.username === username && o.id !== id)) throw new Galat("Username itu sudah dipakai.");
    if (id === null && semua.length) throw new Galat("Keluar dulu, lalu masuk lagi dengan username kamu.");
    const [o] = id === null
      ? await q<{ id: number }>("insert into owner (nama, username) values ($1, $2) returning id", [nama, username])
      : await q<{ id: number }>("update owner set nama = $1, username = $2 where id = $3 returning id", [nama, username, id]);
    if (!o) throw new Galat("Profil tidak ditemukan. Masuk lagi.");
    return o.id;
  });
}
