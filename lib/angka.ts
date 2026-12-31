const penuh = new Intl.NumberFormat("id-ID");
const singkat = new Intl.NumberFormat("id-ID", { notation: "compact", maximumFractionDigits: 1 });
export const angkaPenuh = (n: number | null) => (n === null ? "–" : penuh.format(n));
/** 1.284 ditulis lengkap, 12.900 menjadi 12,9 rb. */
export const angkaRingkas = (n: number | null) => (n === null ? "–" : n < 10_000 ? penuh.format(n) : singkat.format(n));

/** Garis bantu dengan angka bulat, paling banyak empat selang. */
export function skala(maks: number): number[] {
  let langkah = 1;
  for (let i = 0; maks / langkah > 4; i++) langkah = [1, 2, 5][i % 3] * 10 ** Math.floor(i / 3);
  return Array.from({ length: Math.max(1, Math.ceil(maks / langkah)) + 1 }, (_, i) => i * langkah);
}
