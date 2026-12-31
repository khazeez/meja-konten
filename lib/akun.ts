import { ambilBrand } from "./brand";
import { q } from "./db";
import { env } from "./env";
import { Galat } from "./galat";
import { meta, MetaGalat } from "./meta/http";
import type { Kredensial } from "./meta/penerbit";
import type { Platform } from "./platform";
import { dekripsi, enkripsi } from "./rahasia";

export type Akun = {
  brand_id: number; platform: Platform; remote_id: string; nama: string; kedaluwarsa: Date | null;
  dicek_pada: Date | null; kesalahan: string | null; inbox_kesalahan: string | null; inbox_dicek_pada: Date | null;
  statistik_kesalahan: string | null;
};
const KOLOM = "brand_id, platform, remote_id, nama, kedaluwarsa, dicek_pada, kesalahan, inbox_kesalahan, inbox_dicek_pada, statistik_kesalahan";

export const semuaAkun = (brandId: number) => q<Akun>(`select ${KOLOM} from akun where brand_id = $1`, [brandId]);

export async function kredensial(brandId: number, platform: Platform): Promise<Kredensial | null> {
  const [a] = await q<{ remote_id: string; token_enc: string }>(
    "select remote_id, token_enc from akun where brand_id = $1 and platform = $2", [brandId, platform]);
  return a ? { id: a.remote_id, token: dekripsi(a.token_enc) } : null;
}

type Token = { access_token: string; expires_in?: number };
const habisPada = (detik?: number) => (detik ? new Date(Date.now() + detik * 1000) : null);

export type AplikasiMeta = { app_id: string; nama: string };
export const aplikasiMeta = async () => (await q<AplikasiMeta>("select app_id, nama from aplikasi_meta"))[0] ?? null;

/** App ID dan App Secret dicocokkan ke Meta dulu, supaya salah tempel langsung ketahuan. */
export async function simpanAplikasi(idMentah: string, secretMentah: string): Promise<AplikasiMeta> {
  const [id, secret] = [idMentah.trim(), secretMentah.trim()];
  if (!/^\d{5,30}$/.test(id)) throw new Galat("App ID hanya berisi angka. Salin dari App settings > Basic di Meta.");
  if (!secret) throw new Galat("App Secret masih kosong.");
  const app = await meta<{ name?: string }>("GET", `${env.fbBase}/${id}`, `${id}|${secret}`, { fields: "name" }).catch((e) => {
    if (e instanceof MetaGalat) throw new Galat(e.sementara ? e.message : "Meta menolak App ID atau App Secret ini. Periksa lagi keduanya.");
    throw e;
  });
  const nama = app.name ?? id;
  await q(
    `insert into aplikasi_meta (app_id, nama, secret_enc) values ($1,$2,$3)
     on conflict (id) do update set app_id = $1, nama = $2, secret_enc = $3, diubah_pada = now()`, [id, nama, enkripsi(secret)]);
  return { app_id: id, nama };
}

export type PilihanHalaman = { id: string; nama: string }[];

/** Memeriksa token ke Meta, lalu menyimpannya terenkripsi. Mengembalikan daftar Halaman jika harus dipilih dulu. */
export async function sambungkan(brandId: number, platform: Platform, tokenMentah: string, halamanId?: string): Promise<PilihanHalaman | null> {
  await ambilBrand(brandId);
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
      const [app] = await q<{ app_id: string; secret_enc: string }>("select app_id, secret_enc from aplikasi_meta");
      if (app) {
        const t = await meta<Token>("GET", `${env.fbBase}/oauth/access_token`, token, {
          grant_type: "fb_exchange_token", client_id: app.app_id, client_secret: dekripsi(app.secret_enc), fb_exchange_token: token,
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
  const [lain] = await q<{ nama: string }>(
    "select b.nama from akun a join brand b on b.id = a.brand_id where a.platform = $1 and a.remote_id = $2 and a.brand_id <> $3", [platform, id, brandId]);
  if (lain) throw new Galat(`Akun ${nama} sudah tersambung ke brand ${lain.nama || "lain"}. Putuskan dulu di sana bila mau dipindah.`);
  // Token yang baru dibuat belum bisa diperpanjang; masa berlakunya diketahui pada pemeriksaan harian pertama.
  if (platform !== "facebook") {
    const baru = await perpanjang(platform, token).catch(() => null);
    if (baru) [token, kedaluwarsa] = [baru.access_token, habisPada(baru.expires_in)];
  }
  await q(
    `insert into akun (platform, remote_id, nama, token_enc, kedaluwarsa, brand_id, dicek_pada) values ($1,$2,$3,$4,$5,$6,now())
     on conflict (brand_id, platform) do update set remote_id = $2, nama = $3, token_enc = $4, kedaluwarsa = $5, dicek_pada = now(),
       kesalahan = null, inbox_kesalahan = null, inbox_dicek_pada = null, statistik_kesalahan = null, statistik_jeda = null, tersambung_pada = now()`,
    [platform, id, nama, enkripsi(token), kedaluwarsa, brandId]);
  // Token baru bisa membawa izin statistik, jadi angkanya langsung dibaca ulang.
  await q("update draf d set statistik_dicek_pada = null from konten k where k.id = d.konten_id and k.brand_id = $1 and d.platform = $2 and d.status = 'terbit'", [brandId, platform]);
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
    const k = await kredensial(a.brand_id, a.platform);
    if (!k) continue;
    try {
      const lama = a.kedaluwarsa && a.kedaluwarsa.getTime() - Date.now() > 45 * 86_400_000;
      if (a.platform === "facebook") {
        await meta("GET", `${env.fbBase}/me`, k.token, { fields: "id" });
      } else if (!lama) {
        const t = await perpanjang(a.platform, k.token);
        await q("update akun set token_enc = $3, kedaluwarsa = $4 where brand_id = $1 and platform = $2",
          [a.brand_id, a.platform, enkripsi(t.access_token), habisPada(t.expires_in)]);
      }
      await q("update akun set dicek_pada = now(), kesalahan = null where brand_id = $1 and platform = $2", [a.brand_id, a.platform]);
    } catch (e) {
      const pesan = e instanceof MetaGalat ? e.message : "Pemeriksaan token gagal.";
      // Gangguan sesaat dicoba lagi sejam kemudian, bukan besok.
      await q("update akun set dicek_pada = now() - interval '23 hours', kesalahan = $3 where brand_id = $1 and platform = $2", [a.brand_id, a.platform, pesan]);
    }
  }
}
