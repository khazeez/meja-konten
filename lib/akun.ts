import { q } from "./db";
import { env } from "./env";
import { Galat } from "./galat";
import { meta, MetaGalat } from "./meta/http";
import type { Kredensial } from "./meta/penerbit";
import type { Platform } from "./platform";
import { dekripsi, enkripsi } from "./rahasia";

export type Akun = {
  platform: Platform; remote_id: string; nama: string; kedaluwarsa: Date | null;
  dicek_pada: Date | null; kesalahan: string | null; inbox_kesalahan: string | null; inbox_dicek_pada: Date | null;
};
const KOLOM = "platform, remote_id, nama, kedaluwarsa, dicek_pada, kesalahan, inbox_kesalahan, inbox_dicek_pada";

export const semuaAkun = () => q<Akun>(`select ${KOLOM} from akun`);

export async function kredensial(platform: Platform): Promise<Kredensial | null> {
  const [a] = await q<{ remote_id: string; token_enc: string }>(
    "select remote_id, token_enc from akun where platform = $1", [platform]);
  return a ? { id: a.remote_id, token: dekripsi(a.token_enc) } : null;
}

type Token = { access_token: string; expires_in?: number };
const habisPada = (detik?: number) => (detik ? new Date(Date.now() + detik * 1000) : null);

export type PilihanHalaman = { id: string; nama: string }[];

/** Memeriksa token ke Meta, lalu menyimpannya terenkripsi. Mengembalikan daftar Halaman jika harus dipilih dulu. */
export async function sambungkan(platform: Platform, tokenMentah: string, halamanId?: string): Promise<PilihanHalaman | null> {
  let token = tokenMentah.trim();
  if (!token) throw new Galat("Token masih kosong.");
  let id: string, nama: string;
  let kedaluwarsa: Date | null = null;
  try {
    if (platform === "instagram") {
      const r = await meta<{ user_id?: string; id: string; username: string }>(
        "GET", `${env.igBase}/me`, token, { fields: "user_id,username" });
      [id, nama] = [r.user_id ?? r.id, `@${r.username}`];
    } else if (platform === "threads") {
      const r = await meta<{ id: string; username: string }>("GET", `${env.threadsBase}/me`, token, { fields: "id,username" });
      [id, nama] = [r.id, `@${r.username}`];
    } else {
      if (env.appId && env.appSecret) {
        const t = await meta<Token>("GET", `${env.fbBase}/oauth/access_token`, token, {
          grant_type: "fb_exchange_token", client_id: env.appId, client_secret: env.appSecret, fb_exchange_token: token,
        }).catch(() => null); // Token Halaman tidak bisa ditukar; pakai apa adanya.
        if (t) token = t.access_token;
      }
      type Hal = { id: string; name: string; access_token: string };
      const daftar = await meta<{ data: Hal[] }>("GET", `${env.fbBase}/me/accounts`, token, {
        fields: "id,name,access_token", limit: 100,
      }).catch((e) => {
        if (e instanceof MetaGalat && e.pasti && !e.tokenMati) return null; // Ini token Halaman, bukan token pengguna.
        throw e;
      });
      if (daftar) {
        if (daftar.data.length === 0) throw new Galat("Token ini tidak punya akses ke Halaman Facebook mana pun.");
        const h = halamanId ? daftar.data.find((x) => x.id === halamanId) : daftar.data.length === 1 ? daftar.data[0] : null;
        if (!h) return daftar.data.map((x) => ({ id: x.id, nama: x.name }));
        [id, nama, token] = [h.id, h.name, h.access_token];
      } else {
        const r = await meta<{ id: string; name: string }>("GET", `${env.fbBase}/me`, token, { fields: "id,name" });
        [id, nama] = [r.id, r.name];
      }
    }
  } catch (e) {
    if (e instanceof MetaGalat) throw new Galat(e.message);
    throw e;
  }
  // Token yang baru dibuat belum bisa diperpanjang; masa berlakunya diketahui pada pemeriksaan harian pertama.
  if (platform !== "facebook") {
    const baru = await perpanjang(platform, token).catch(() => null);
    if (baru) [token, kedaluwarsa] = [baru.access_token, habisPada(baru.expires_in)];
  }
  await q(
    `insert into akun (platform, remote_id, nama, token_enc, kedaluwarsa, dicek_pada) values ($1,$2,$3,$4,$5,now())
     on conflict (platform) do update set remote_id = $2, nama = $3, token_enc = $4, kedaluwarsa = $5, dicek_pada = now(),
       kesalahan = null, inbox_kesalahan = null, inbox_dicek_pada = null, tersambung_pada = now()`,
    [platform, id, nama, enkripsi(token), kedaluwarsa]);
  return null;
}

function perpanjang(platform: "instagram" | "threads", token: string) {
  return platform === "instagram"
    ? meta<Token>("GET", `${env.igRefreshBase}/refresh_access_token`, token, { grant_type: "ig_refresh_token" })
    : meta<Token>("GET", `${env.threadsRefreshBase}/refresh_access_token`, token, { grant_type: "th_refresh_token" });
}

/** Dijalankan penjadwal: tiap akun diperiksa sekali sehari dan diperpanjang jauh sebelum habis. */
export async function rawatToken() {
  const perlu = await q<Akun>(`select ${KOLOM} from akun where dicek_pada is null or dicek_pada < now() - interval '24 hours'`);
  for (const a of perlu) {
    const k = await kredensial(a.platform);
    if (!k) continue;
    try {
      const lama = a.kedaluwarsa && a.kedaluwarsa.getTime() - Date.now() > 45 * 86_400_000;
      if (a.platform === "facebook") {
        await meta("GET", `${env.fbBase}/me`, k.token, { fields: "id" });
      } else if (!lama) {
        const t = await perpanjang(a.platform, k.token);
        await q("update akun set token_enc = $2, kedaluwarsa = $3 where platform = $1",
          [a.platform, enkripsi(t.access_token), habisPada(t.expires_in)]);
      }
      await q("update akun set dicek_pada = now(), kesalahan = null where platform = $1", [a.platform]);
    } catch (e) {
      const pesan = e instanceof MetaGalat ? e.message : "Pemeriksaan token gagal.";
      // Gangguan sesaat dicoba lagi sejam kemudian, bukan besok.
      await q("update akun set dicek_pada = now() - interval '23 hours', kesalahan = $2 where platform = $1", [a.platform, pesan]);
    }
  }
}
