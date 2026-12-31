import { cookies } from "next/headers";
import { cache } from "react";
import { daftarBrand, type BrandRingkas } from "./brand";
import { publikHttps } from "./env";

const COOKIE = "brand";

/** Brand yang sedang dibuka di browser ini. Pilihan yang sudah tidak ada kembali ke brand pertama. */
export const brandAktif = cache(async (): Promise<{ aktif: BrandRingkas; semua: BrandRingkas[] }> => {
  const [semua, jar] = await Promise.all([daftarBrand(), cookies()]);
  const id = Number(jar.get(COOKIE)?.value);
  return { semua, aktif: semua.find((b) => b.id === id) ?? semua[0] };
});

export const pilihBrand = async (id: number) => (await cookies()).set(COOKIE, String(id), {
  httpOnly: true, sameSite: "lax", secure: publikHttps(), path: "/", maxAge: 400 * 86_400,
});
