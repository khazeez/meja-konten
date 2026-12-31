// Dipakai di server dan browser: jangan impor modul Node di sini.
export const PLATFORM = ["instagram", "facebook", "threads"] as const;
export type Platform = (typeof PLATFORM)[number];
export type Status = "draf" | "ditolak" | "disetujui" | "terjadwal" | "memproses" | "terbit" | "gagal";

export const NAMA: Record<Platform, string> = {
  instagram: "Instagram",
  facebook: "Facebook",
  threads: "Threads",
};
export const LABEL_STATUS: Record<Status, string> = {
  draf: "Draf",
  ditolak: "Ditolak",
  disetujui: "Disetujui",
  terjadwal: "Terjadwal",
  memproses: "Sedang dikirim",
  terbit: "Terbit",
  gagal: "Gagal",
};
export const BATAS_TEKS: Record<Platform, number> = { instagram: 2200, facebook: 63206, threads: 500 };

export type MediaRingkas = {
  id: string; berkas: string; berkas_ig: string | null; nama_asli: string; jenis: "gambar" | "video";
};

/** Threads menghitung emoji sebagai jumlah byte UTF-8, bukan satu karakter. */
export function hitungKarakter(platform: Platform, teks: string): number {
  if (platform !== "threads") return [...teks].length;
  let n = 0;
  for (const c of teks) n += /\p{Extended_Pictographic}/u.test(c) ? new TextEncoder().encode(c).length : 1;
  return n;
}

/** Alasan konten belum bisa terbit. Kosong berarti siap. */
export function periksa(platform: Platform, teks: string, media: Pick<MediaRingkas, "jenis">[]): string[] {
  const salah: string[] = [];
  const n = hitungKarakter(platform, teks);
  if (n > BATAS_TEKS[platform]) salah.push(`Teks ${n} karakter, maksimal ${BATAS_TEKS[platform]}.`);
  if (!teks.trim() && media.length === 0) salah.push("Teks masih kosong.");
  if (platform === "instagram") {
    if (media.length === 0) salah.push("Instagram membutuhkan minimal satu foto atau video.");
    if ((teks.match(/#[\p{L}\p{N}_]+/gu) ?? []).length > 30) salah.push("Instagram membatasi 30 hashtag.");
  }
  if (platform === "facebook") {
    const video = media.filter((m) => m.jenis === "video").length;
    if (video > 0 && media.length > 1) salah.push("Facebook hanya menerima satu video tanpa foto tambahan.");
  }
  const maks = platform === "facebook" ? 10 : 20;
  if (media.length > maks) salah.push(`Maksimal ${maks} media dalam satu postingan.`);
  return salah;
}

export function kataTerlarangDalam(teks: string, daftar: string[]): string[] {
  return daftar.filter((k) => {
    const aman = k.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return aman && new RegExp(`(?<![\\p{L}\\p{N}])${aman}(?![\\p{L}\\p{N}])`, "iu").test(teks);
  });
}

/** Semua alasan konten belum boleh disetujui atau terbit, termasuk kata terlarang brand. */
export function alasanDitahan(platform: Platform, teks: string, media: Pick<MediaRingkas, "jenis">[], terlarang: string[]): string[] {
  const kena = kataTerlarangDalam(teks, terlarang);
  return [...periksa(platform, teks, media), ...(kena.length ? [`Ada kata terlarang: ${kena.join(", ")}.`] : [])];
}
