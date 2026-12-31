import { createHash } from "node:crypto";
import { asistenDari, NAMA_ASISTEN, type Asisten } from "./asisten";
import { q, tx, type Q } from "./db";
import { env } from "./env";
import { acak, hash } from "./rahasia";

/** Yang boleh mendaftar: Claude, ChatGPT, Gemini, dan aplikasi di komputer pengguna seperti Claude Code atau Gemini CLI. */
export function redirectDiizinkan(uri: string): boolean {
  if (asistenDari(uri)) return true;
  try {
    const u = new URL(uri);
    return u.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(u.hostname) && !u.username && !u.hash;
  } catch {
    return false;
  }
}

export const sumberMcp = () => `${env.publicUrl}/mcp`;
export const metadataSumber = () => ({
  resource: sumberMcp(), authorization_servers: [env.publicUrl], scopes_supported: ["konten"], bearer_methods_supported: ["header"],
});
export const metadataServer = () => ({
  issuer: env.publicUrl,
  authorization_endpoint: `${env.publicUrl}/oauth/authorize`,
  token_endpoint: `${env.publicUrl}/oauth/token`,
  registration_endpoint: `${env.publicUrl}/oauth/register`,
  response_types_supported: ["code"],
  grant_types_supported: ["authorization_code", "refresh_token"],
  code_challenge_methods_supported: ["S256"],
  token_endpoint_auth_methods_supported: ["none"],
  // ChatGPT memakai izin offline_access untuk memperpanjang akses, dan iss untuk memastikan asal jawaban.
  scopes_supported: ["konten", "offline_access"],
  authorization_response_iss_parameter_supported: true,
});

export async function daftarKlien(nama: string, uris: string[]) {
  // Pendaftaran terbuka untuk umum, jadi sisa pendaftaran yang tidak pernah dipakai dibersihkan.
  await q("delete from oauth_klien k where dibuat_pada < now() - interval '1 day' and not exists (select 1 from oauth_token where klien_id = k.id)");
  const [{ n }] = await q<{ n: number }>("select count(*)::int n from oauth_klien");
  if (n >= 200) return null;
  const id = acak(16);
  await q("insert into oauth_klien (id, nama, redirect_uris) values ($1,$2,$3)", [id, nama.slice(0, 80), uris]);
  return id;
}

export type Permintaan = { client_id: string; redirect_uri: string; code_challenge: string; state: string };

/** Mengembalikan pesan kesalahan bila permintaan tidak sah. */
export async function periksaPermintaan(p: Record<string, string | undefined>): Promise<{ nama: string; p: Permintaan } | string> {
  const [k] = await q<{ nama: string; redirect_uris: string[] }>("select nama, redirect_uris from oauth_klien where id = $1", [p.client_id ?? ""]);
  if (!k) return "Aplikasi tidak dikenal. Hapus konektornya di aplikasi AI, lalu tambahkan lagi.";
  if (!p.redirect_uri || !k.redirect_uris.includes(p.redirect_uri)) return "Alamat kembali tidak cocok.";
  if (p.response_type !== "code" || p.code_challenge_method !== "S256" || !/^[\w-]{43}$/.test(p.code_challenge ?? "")) return "Permintaan tidak lengkap.";
  if (p.resource && p.resource.replace(/\/$/, "") !== sumberMcp() && p.resource.replace(/\/$/, "") !== env.publicUrl) return "Tujuan akses tidak cocok.";
  const a = asistenDari(p.redirect_uri);
  return { nama: a ? NAMA_ASISTEN[a] : `${k.nama} di komputer ini`, p: { client_id: p.client_id!, redirect_uri: p.redirect_uri, code_challenge: p.code_challenge!, state: p.state ?? "" } };
}

export async function buatKode(p: Permintaan) {
  const kode = acak();
  await q("insert into oauth_kode values ($1,$2,$3,$4, now() + interval '5 minutes')", [hash(kode), p.client_id, p.redirect_uri, p.code_challenge]);
  return kode;
}

async function terbitkanToken(q: Q, klien: string, refreshLama?: string) {
  const akses = acak(), refresh = refreshLama ?? acak();
  await q("delete from oauth_token where kedaluwarsa < now()");
  await q(`insert into oauth_token values ($1,'akses',$3, now() + interval '1 hour'), ($2,'refresh',$3, now() + interval '60 days')
     on conflict (hash) do update set kedaluwarsa = excluded.kedaluwarsa`,
    [hash(akses), hash(refresh), klien]);
  return { access_token: akses, token_type: "Bearer", expires_in: 3600, refresh_token: refresh, scope: "konten offline_access" };
}

export const tukarKode = (f: { code: string; client_id: string; redirect_uri: string; code_verifier: string }) => tx(async (q) => {
  // Sekali pakai: kode langsung dihapus walau pemeriksaan berikutnya gagal.
  const [k] = await q<{ klien_id: string; redirect_uri: string; challenge: string; sah: boolean }>(
    "delete from oauth_kode where hash = $1 returning *, kedaluwarsa > now() sah", [hash(f.code)]);
  const challenge = createHash("sha256").update(f.code_verifier).digest("base64url");
  if (!k?.sah || k.klien_id !== f.client_id || k.redirect_uri !== f.redirect_uri || k.challenge !== challenge) return null;
  return terbitkanToken(q, k.klien_id);
});

export const tukarRefresh = (token: string, klien: string) => tx(async (q) => {
  const [k] = await q<{ redirect_uris: string[] }>("select redirect_uris from oauth_klien where id = $1", [klien]);
  if (k?.redirect_uris.some((u) => asistenDari(u) === "gemini")) {
    // Google mensyaratkan token perpanjangan yang sama terus dipakai, dengan masa berlaku yang diperpanjang.
    const [sah] = await q("select 1 from oauth_token where hash = $1 and jenis = 'refresh' and klien_id = $2 and kedaluwarsa > now() for update", [hash(token), klien]);
    return sah ? terbitkanToken(q, klien, token) : null;
  }
  // Token lama tetap berlaku dua menit, untuk jawaban yang hilang di jalan.
  const [r] = await q(
    `update oauth_token set kedaluwarsa = least(kedaluwarsa, now() + interval '2 minutes')
     where hash = $1 and jenis = 'refresh' and klien_id = $2 and kedaluwarsa > now() returning 1`, [hash(token), klien]);
  return r ? terbitkanToken(q, klien) : null;
});

export type Akses = { asisten: Asisten; bolehJadwal: boolean };
/** Asisten pemilik token beserta izinnya, atau null bila aksesnya tidak sah. */
export async function aksesDari(header: string | null): Promise<Akses | null> {
  const t = header?.match(/^Bearer (.+)$/i)?.[1];
  if (!t) return null;
  const [k] = await q<{ nama: string; redirect_uris: string[]; boleh_jadwal: boolean }>(
    `select k.nama, k.redirect_uris, k.boleh_jadwal from oauth_token t join oauth_klien k on k.id = t.klien_id
     where t.hash = $1 and t.jenis = 'akses' and t.kedaluwarsa > now()`, [hash(t)]);
  return k ? { asisten: asistenKlien(k), bolehJadwal: k.boleh_jadwal } : null;
}
/** Aplikasi di komputer sendiri tidak punya alamat khas, jadi dikenali dari namanya. Hanya untuk label. */
const asistenKlien = (k: { nama: string; redirect_uris: string[] }): Asisten =>
  k.redirect_uris.map(asistenDari).find((a) => !!a) ?? (/claude/i.test(k.nama) ? "claude" : /gemini/i.test(k.nama) ? "gemini" : /chatgpt|codex/i.test(k.nama) ? "chatgpt" : "ai");

export const klienAktif = async () => (await q<{ id: string; nama: string; redirect_uris: string[]; dibuat_pada: Date; boleh_jadwal: boolean }>(
  "select * from oauth_klien k where exists (select 1 from oauth_token where klien_id = k.id and kedaluwarsa > now()) order by dibuat_pada desc",
)).map((k) => ({ id: k.id, asisten: asistenKlien(k), nama: k.redirect_uris.some(asistenDari) ? NAMA_ASISTEN[asistenKlien(k)] : k.nama, dibuat_pada: k.dibuat_pada, bolehJadwal: k.boleh_jadwal }));
export const aturIzinKlien = (id: string, boleh: boolean) => q("update oauth_klien set boleh_jadwal = $2 where id = $1", [id, boleh]);
export const cabutKlien = (id: string) => q("delete from oauth_klien where id = $1", [id]);
