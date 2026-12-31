import { lookup as cariAlamat } from "node:dns";
import { get } from "node:https";
import type { IncomingMessage } from "node:http";
import { BlockList, isIP, type LookupFunction } from "node:net";
import { Galat } from "./galat";

const TERTUTUP = new BlockList();
for (const [a, n] of [["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24],
  ["192.0.2.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 3]] as const) TERTUTUP.addSubnet(a, n, "ipv4");

/** Hanya alamat internet umum. Jaringan dalam server tidak boleh dijangkau lewat tautan kiriman. */
export function alamatUmum(ip: string) {
  const v = isIP(ip);
  if (v === 4) return !TERTUTUP.check(ip, "ipv4");
  // IPv6 umum selalu 2000::/3. 2001:0-1ff, 2001:db8, dan 2002 membungkus IPv4 atau dicadangkan.
  return v === 6 && /^[23][0-9a-f]{3}:/i.test(ip) && !/^(2002:|2001:(0{0,2}[01]?[0-9a-f]{0,2}:|:|0?db8:))/i.test(ip);
}

const TOLAK = "Tautan itu tidak bisa dipakai. Gunakan tautan https yang terbuka untuk umum.";
/** Diperiksa saat tersambung, bukan sebelumnya, supaya nama domain tidak bisa berganti alamat di antaranya. */
const cari: LookupFunction = (host, opsi, balas) => cariAlamat(host, { ...opsi, all: true }, (e, l) => {
  if (e) return balas(e, "", 0);
  if (!l.length || l.some((x) => !alamatUmum(x.address))) return balas(new Galat(TOLAK), "", 0);
  if (opsi.all) balas(null, l);
  else balas(null, l[0].address, l[0].family);
});

function buka(alamat: string, sinyal: AbortSignal) {
  const u = URL.canParse(alamat) ? new URL(alamat) : null;
  const host = u?.hostname.replace(/^\[|\]$/g, "") ?? "";
  if (!u || u.protocol !== "https:" || u.port || u.username || u.password || (isIP(host) && !alamatUmum(host))) throw new Galat(TOLAK);
  return new Promise<{ r: IncomingMessage; u: URL }>((ok, gagal) => {
    get(u, { lookup: cari, signal: sinyal, headers: { "user-agent": "MejaKonten", accept: "image/jpeg,image/png,image/webp,video/mp4,video/quicktime" } }, (r) => ok({ r, u })).on("error", gagal);
  });
}

/** Mengunduh berkas dari tautan publik, dengan batas ukuran dan waktu. */
export async function ambilBerkas(alamat: string, maks: number): Promise<Buffer> {
  const sinyal = AbortSignal.timeout(40_000);
  try {
    for (let lompat = 0; lompat <= 4; lompat++) {
      const { r, u } = await buka(alamat, sinyal);
      const status = r.statusCode ?? 0;
      if (status >= 300 && status < 400 && r.headers.location) {
        r.destroy();
        alamat = new URL(r.headers.location, u).href;
        continue;
      }
      if (status !== 200) { r.destroy(); throw new Galat(`Berkas tidak bisa diambil dari tautan itu (kode ${status}). Pastikan bisa dibuka tanpa login.`); }
      if (/^text\/html/i.test(r.headers["content-type"] ?? "")) { r.destroy(); throw new Galat("Tautan itu membuka halaman web, bukan berkasnya. Pakai tautan langsung ke foto atau videonya."); }
      const bagian: Buffer[] = [];
      let total = 0;
      for await (const b of r) {
        total += b.length;
        if (total > maks) { r.destroy(); throw new Galat(`Ukuran berkas melebihi ${maks / 1_048_576} MB.`); }
        bagian.push(b);
      }
      if (!total) throw new Galat("Berkas kosong.");
      return Buffer.concat(bagian);
    }
    throw new Galat("Tautan itu terlalu banyak dialihkan.");
  } catch (e) {
    if (e instanceof Galat) throw e;
    throw new Galat(sinyal.aborted ? "Berkas terlalu lama diunduh. Coba berkas yang lebih kecil." : "Tautan itu tidak bisa dibuka.");
  }
}
