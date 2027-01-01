import { createHmac } from "node:crypto";
import { q } from "./db";
import { env } from "./env";
import { Galat } from "./galat";
import { NAMA, type Platform } from "./platform";
import { dekripsi, enkripsi } from "./rahasia";

class TelegramGalat extends Error {
  constructor(pesan: string, readonly kode: number) { super(pesan); }
}

/** Alamatnya memuat token, jadi kesalahan asli dari fetch tidak pernah diteruskan atau dicatat. */
async function panggil<T>(token: string, metode: string, isi: object = {}): Promise<T> {
  let d: { ok?: boolean; result?: T; error_code?: number; description?: string } | null;
  try {
    const r = await fetch(`${env.telegramBase}/bot${token}/${metode}`, {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(isi), signal: AbortSignal.timeout(10_000), cache: "no-store",
    });
    d = await r.json().catch(() => null) as typeof d;
  } catch {
    throw new TelegramGalat("Telegram tidak menjawab. Coba lagi.", 0);
  }
  if (!d?.ok) throw new TelegramGalat(`Telegram menolak: ${d?.description ?? "tanpa keterangan"}`, d?.error_code ?? 0);
  return d.result as T;
}
const tokenMati = (e: unknown) => e instanceof TelegramGalat && (e.kode === 401 || e.kode === 404);

const ambil = async () => (await q<{ token_enc: string; bot: string; kesalahan: string | null }>("select token_enc, bot, kesalahan from telegram"))[0];
/** Kode khusus tiap orang, supaya chat milik orang lain tidak bisa ikut tersambung. */
const kodeOwner = (id: number) => createHmac("sha256", env.encryptionKey).update(`telegram:${id}`).digest("base64url").slice(0, 32);

export async function statusTelegram(ownerId: number | null) {
  const t = await ambil();
  if (!t) return null;
  const terhubung = ownerId !== null && (await q("select 1 from telegram_chat where owner_id = $1", [ownerId])).length > 0;
  return { bot: t.bot, kesalahan: t.kesalahan, terhubung, tautan: ownerId === null ? null : `https://t.me/${t.bot}?start=${kodeOwner(ownerId)}` };
}

export async function simpanBot(mentah: string) {
  const token = mentah.trim();
  if (!/^\d{5,20}:[\w-]{20,80}$/.test(token)) throw new Galat("Token bot tidak sesuai bentuknya. Salin utuh dari BotFather.");
  const bot = await panggil<{ username: string }>(token, "getMe").catch((e) => {
    throw new Galat(tokenMati(e) ? "Telegram tidak mengenali token ini. Salin ulang dari BotFather." : (e as Error).message);
  });
  const lama = await ambil();
  await q("insert into telegram (token_enc, bot) values ($1, $2) on conflict (id) do update set token_enc = $1, bot = $2, kesalahan = null", [enkripsi(token), bot.username]);
  // Bot lain berarti chat lama belum pernah memulai percakapan dengannya.
  if (lama && lama.bot !== bot.username) await q("delete from telegram_chat");
}

export async function hubungkanChat(ownerId: number) {
  const t = await ambil();
  if (!t) throw new Galat("Simpan token botnya dulu.");
  const token = dekripsi(t.token_enc);
  type Pembaruan = { message?: { text?: string; chat: { id: number; type: string } } };
  const masuk = await panggil<Pembaruan[]>(token, "getUpdates", { offset: -100, allowed_updates: ["message"] }).catch((e) => { throw new Galat((e as Error).message); });
  const m = masuk.findLast((x) => x.message?.chat.type === "private" && x.message.text === `/start ${kodeOwner(ownerId)}`)?.message;
  if (!m) throw new Galat("Belum ada pesan darimu. Buka botnya lewat tombol di atas, tekan Start, lalu coba lagi.");
  await panggil(token, "sendMessage", { chat_id: m.chat.id, text: "Meja Konten tersambung. Pengingatmu akan dikirim ke sini." }).catch((e) => { throw new Galat((e as Error).message); });
  await q("delete from telegram_chat where owner_id = $1 or chat_id = $2", [ownerId, m.chat.id]);
  await q("insert into telegram_chat (chat_id, owner_id) values ($1, $2)", [m.chat.id, ownerId]);
}
export const putuskanChat = (ownerId: number) => q("delete from telegram_chat where owner_id = $1", [ownerId]);
export async function hapusBot() {
  await q("delete from telegram_chat");
  await q("delete from telegram");
}

type Kabar = { draf_id: string; jenis: "tunggu" | "manual" | "gagal"; penanda: string; topik: string; platform: Platform; brand: string; kesalahan: string | null; konten_id: string };
/** Mengambil hal yang belum diberitahukan sekaligus menandainya, jadi dua penjadwal yang berjalan bersamaan tidak mengirim dobel. */
const klaim = () => q<Kabar>(`
  with calon as (
    select d.id draf_id, 'tunggu' jenis, coalesce((select max(r.id) from riwayat r where r.draf_id = d.id and r.kejadian like 'Minta revisi%'), 0) penanda
      from draf d join konten k on k.id = d.konten_id
      where d.status = 'draf' and k.sumber <> 'manual' and d.catatan_revisi is null and d.diubah_pada < now() - interval '2 minutes'
        and (trim(d.teks) <> '' or exists (select 1 from draf_media m where m.draf_id = d.id))
    union all
    select d.id, 'manual', extract(epoch from d.jadwal)::bigint from draf d where d.status = 'disetujui' and d.jadwal <= now()
    union all
    select d.id, 'gagal', coalesce((select max(r.id) from riwayat r where r.draf_id = d.id and r.kejadian like 'Gagal:%'), 0) from draf d where d.status = 'gagal'
  ), baru as (
    insert into pemberitahuan (draf_id, jenis, penanda) select draf_id, jenis, penanda from calon on conflict do nothing returning draf_id, jenis, penanda
  )
  select b.*, k.topik, k.id konten_id, d.platform, d.kesalahan, br.nama brand
  from baru b join draf d on d.id = b.draf_id join konten k on k.id = d.konten_id join brand br on br.id = k.brand_id order by k.dibuat_pada`);

const potong = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
export function susunPesan(jenis: Kabar["jenis"], l: Kabar[]) {
  const judul = { tunggu: `${l.length} draf menunggu persetujuanmu`, manual: `Waktunya posting: ${l.length} konten`, gagal: `${l.length} konten gagal terbit` }[jenis];
  const baris = l.slice(0, 10).map((k) => `• ${potong(k.topik, 80)} (${NAMA[k.platform]}${k.brand ? `, ${potong(k.brand, 40)}` : ""})${jenis === "gagal" && k.kesalahan ? `\n  ${potong(k.kesalahan, 160)}` : ""}`);
  if (l.length > 10) baris.push(`dan ${l.length - 10} lainnya`);
  const tautan = jenis === "tunggu" ? "/persetujuan" : l.length === 1 ? `/konten/${l[0].konten_id}?p=${l[0].platform}` : jenis === "manual" ? "/" : "/konten?status=gagal";
  return `${judul}\n\n${baris.join("\n")}\n\n${env.publicUrl}${tautan}`;
}

/** Dipanggil penjadwal. Yang gagal dikirim dilepas lagi supaya dicoba di putaran berikutnya. */
export async function kirimPengingat() {
  const t = await ambil();
  if (!t || t.kesalahan) return;
  const chat = await q<{ chat_id: string }>("select chat_id from telegram_chat");
  if (!chat.length) return;
  const kabar = await klaim();
  if (!kabar.length) return;
  const token = dekripsi(t.token_enc);
  for (const jenis of ["gagal", "manual", "tunggu"] as const) {
    const l = kabar.filter((k) => k.jenis === jenis);
    if (!l.length) continue;
    const hasil = await Promise.allSettled(chat.map(async ({ chat_id }) => {
      try {
        await panggil(token, "sendMessage", { chat_id: Number(chat_id), text: susunPesan(jenis, l), link_preview_options: { is_disabled: true } });
      } catch (e) {
        // Orangnya memblokir bot atau menghapus chat.
        if (e instanceof TelegramGalat && e.kode === 403) await q("delete from telegram_chat where chat_id = $1", [chat_id]);
        throw e;
      }
    }));
    if (hasil.some((h) => h.status === "fulfilled")) continue;
    await q("delete from pemberitahuan p using unnest($1::uuid[], $2::bigint[]) x(d, n) where p.draf_id = x.d and p.penanda = x.n and p.jenis = $3", [l.map((k) => k.draf_id), l.map((k) => k.penanda), jenis]);
    const mati = hasil.find((h) => h.status === "rejected" && tokenMati(h.reason));
    if (mati) await q("update telegram set kesalahan = 'Token bot tidak berlaku lagi. Masukkan token baru dari BotFather.'");
  }
}
