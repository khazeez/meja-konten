// Semua jam di tampilan memakai WIB (UTC+7, tanpa daylight saving).
const TZ = "Asia/Jakarta";
const HARI = 86_400_000;

/** "2026-12-30T09:00" (WIB) menjadi Date. */
export function dariWib(s: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(s)) return null;
  const d = new Date(`${s}:00+07:00`);
  return isNaN(d.getTime()) || keInputWib(d) !== s ? null : d;
}
export const keInputWib = (d: Date) => new Date(d.getTime() + 7 * 3_600_000).toISOString().slice(0, 16);
export const tanggalWib = (d: Date) => keInputWib(d).slice(0, 10);
export const jamWib = (d: Date) => keInputWib(d).slice(11).replace(":", ".");
export const lengkapWib = (d: Date) =>
  `${new Intl.DateTimeFormat("id-ID", { timeZone: TZ, weekday: "short", day: "numeric", month: "short" }).format(d)}, ${jamWib(d)}`;

// Tanggal kalender murni ("YYYY-MM-DD"), dihitung dalam UTC.
const utc = (t: string) => new Date(`${t}T00:00:00Z`);
export const geserHari = (t: string, n: number) => new Date(utc(t).getTime() + n * HARI).toISOString().slice(0, 10);
export const seninDari = (t: string) => geserHari(t, -((utc(t).getUTCDay() + 6) % 7));
export function geserBulan(t: string, n: number) {
  const d = utc(`${t.slice(0, 7)}-01`);
  d.setUTCMonth(d.getUTCMonth() + n);
  return d.toISOString().slice(0, 10);
}
export const formatTanggal = (t: string, o: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("id-ID", { timeZone: "UTC", ...o }).format(utc(t));
export const tanggalSah = (t: unknown): t is string =>
  typeof t === "string" && /^\d{4}-\d{2}-\d{2}$/.test(t) && !isNaN(utc(t).getTime()) && utc(t).toISOString().slice(0, 10) === t;
