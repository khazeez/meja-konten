import { cache } from "react";
import { kredensial } from "./akun";
import { q, tx } from "./db";
import { env } from "./env";
import { Galat } from "./galat";
import { uuidSah } from "./konten";
import { meta, MetaGalat } from "./meta/http";

export type PlatformInbox = "instagram" | "facebook";
export type Percakapan = {
  id: string; brand_id: number; platform: PlatformInbox; peserta_id: string; peserta_nama: string; terakhir_pada: Date; dibaca_pada: Date | null;
  masuk_terakhir: Date | null; cuplikan: string | null; belum_dibaca: boolean; balasan_siap: boolean;
};
export type Pesan = { id: string; dari_kita: boolean; teks: string; waktu: Date };
export type Balasan = { id: string; teks: string; status: string; kesalahan: string | null };

const PILIH = `select * from (select p.*,
  (select max(waktu) from pesan where percakapan_id = p.id and not dari_kita) masuk_terakhir,
  (select teks from pesan where percakapan_id = p.id order by waktu desc limit 1) cuplikan,
  exists (select 1 from pesan where percakapan_id = p.id and not dari_kita and waktu > coalesce(p.dibaca_pada, '-infinity')) belum_dibaca,
  exists (select 1 from balasan where percakapan_id = p.id and status = 'draf') balasan_siap
  from percakapan p) x`;

export const daftarPercakapan = cache((brandId: number, limit: number = 100) => q<Percakapan>(
  `${PILIH} where brand_id = $1 order by terakhir_pada desc limit $2`, [brandId, limit]));

export async function ambilPercakapan(id: string) {
  if (!uuidSah(id)) return null;
  const [p] = await q<Percakapan>(`${PILIH} where id = $1`, [id]);
  if (!p) return null;
  const pesan = await q<Pesan>("select * from (select * from pesan where percakapan_id = $1 order by waktu desc limit 60) x order by waktu", [id]);
  const balasan = await q<Balasan>("select * from balasan where percakapan_id = $1 and status <> 'terkirim' order by dibuat_pada desc", [id]);
  return { percakapan: p, pesan, balasan };
}
export const tandaiDibaca = (id: string) => q("update percakapan set dibaca_pada = now() where id = $1", [id]);

export const bisaDibalas = (masukTerakhir: Date | null) =>
  !!masukTerakhir && Date.now() - masukTerakhir.getTime() < 24 * 3_600_000;

type Orang = { id: string; name?: string; username?: string };
type RemotePercakapan = {
  id: string; updated_time: string; participants?: { data: Orang[] };
  messages?: { data: { id: string; created_time: string; from?: Orang; to?: { data: Orang[] }; message?: string }[] };
};

export async function sinkronInbox() {
  const akun = await q<{ brand_id: number; platform: PlatformInbox; nama: string }>(
    `select brand_id, platform, nama from akun where platform in ('instagram', 'facebook') and kesalahan is null
       and (inbox_dicek_pada is null or inbox_dicek_pada < now() - interval '5 minutes')`);
  for (const a of akun) {
    const k = await kredensial(a.brand_id, a.platform);
    if (!k) continue;
    try {
      const ig = a.platform === "instagram";
      const r = await meta<{ data: RemotePercakapan[] }>(
        "GET", ig ? `${env.igBase}/me/conversations` : `${env.fbBase}/${k.id}/conversations`, k.token, {
          platform: ig ? "instagram" : "messenger", limit: 25,
          fields: "id,updated_time,participants,messages.limit(20){id,created_time,from,to,message}",
        });
      const kita = (o?: Orang) => !!o && (o.id === k.id || (ig && `@${o.username}` === a.nama));
      for (const c of r.data) await simpan(a.brand_id, a.platform, c, kita);
      await q("update akun set inbox_dicek_pada = now(), inbox_kesalahan = null where brand_id = $1 and platform = $2", [a.brand_id, a.platform]);
    } catch (e) {
      if (!(e instanceof MetaGalat)) throw e;
      await q("update akun set inbox_dicek_pada = now(), inbox_kesalahan = $3 where brand_id = $1 and platform = $2", [a.brand_id, a.platform, e.message]);
    }
  }
}

async function simpan(brandId: number, platform: PlatformInbox, c: RemotePercakapan, kita: (o?: Orang) => boolean) {
  const semua = [...(c.participants?.data ?? []), ...(c.messages?.data ?? []).flatMap((m) => [m.from, ...(m.to?.data ?? [])])];
  const lawan = semua.find((o): o is Orang => !!o && !kita(o));
  if (!lawan) return;
  await tx(async (q) => {
    const [{ id }] = await q<{ id: string }>(
      `insert into percakapan (platform, remote_id, peserta_id, peserta_nama, terakhir_pada, brand_id) values ($1,$2,$3,$4,$5,$6)
       on conflict (brand_id, platform, remote_id) do update set peserta_nama = $4, terakhir_pada = $5 returning id`,
      [platform, c.id, lawan.id, lawan.username ? `@${lawan.username}` : lawan.name ?? "Tanpa nama", c.updated_time, brandId]);
    for (const m of c.messages?.data ?? []) {
      await q("insert into pesan (percakapan_id, remote_id, dari_kita, teks, waktu) values ($1,$2,$3,$4,$5) on conflict do nothing",
        [id, m.id, kita(m.from), m.message || "[Lampiran, buka di aplikasi aslinya]", m.created_time]);
    }
  });
}

export async function siapkanBalasan(percakapanId: string, teks: string) {
  const isi = teks.trim();
  if (!isi) throw new Galat("Balasan masih kosong.");
  if (!(await ambilPercakapan(percakapanId))) throw new Galat("Percakapan tidak ditemukan.");
  await tx(async (q) => {
    await q("delete from balasan where percakapan_id = $1 and status = 'draf'", [percakapanId]);
    await q("insert into balasan (percakapan_id, teks) values ($1, $2)", [percakapanId, isi]);
  });
}

/** Mengirim teks yang baru saja disetujui pengguna di layar. Tidak pernah diulang otomatis. */
export async function kirimBalasan(percakapanId: string, teks: string) {
  const isi = teks.trim();
  const data = await ambilPercakapan(percakapanId);
  if (!data) throw new Galat("Percakapan tidak ditemukan.");
  const { brand_id, platform, peserta_id, masuk_terakhir } = data.percakapan;
  if (!isi) throw new Galat("Balasan masih kosong.");
  if (platform === "instagram" ? Buffer.byteLength(isi) > 1000 : isi.length > 2000) throw new Galat("Balasan terlalu panjang.");
  if (!bisaDibalas(masuk_terakhir)) throw new Galat("Sudah lewat 24 jam sejak pesan terakhir. Balas lewat aplikasi aslinya.");
  const k = await kredensial(brand_id, platform);
  if (!k) throw new Galat("Akun belum tersambung.");

  const id = await tx(async (q) => {
    await q("select 1 from percakapan where id = $1 for update", [percakapanId]);
    const [jalan] = await q("select 1 from balasan where percakapan_id = $1 and status = 'mengirim' and dibuat_pada > now() - interval '2 minutes'", [percakapanId]);
    if (jalan) throw new Galat("Balasan sebelumnya masih dikirim.");
    await q("delete from balasan where percakapan_id = $1 and status <> 'terkirim'", [percakapanId]);
    return (await q<{ id: string }>("insert into balasan (percakapan_id, teks, status) values ($1,$2,'mengirim') returning id", [percakapanId, isi]))[0].id;
  });
  try {
    const url = platform === "instagram" ? `${env.igBase}/me/messages` : `${env.fbBase}/${k.id}/messages`;
    const r = await meta<{ message_id: string }>("POST", url, k.token, {
      json: { recipient: { id: peserta_id }, message: { text: isi }, ...(platform === "facebook" && { messaging_type: "RESPONSE" }) },
    });
    await tx(async (q) => {
      await q("update balasan set status = 'terkirim' where id = $1", [id]);
      await q("insert into pesan (percakapan_id, remote_id, dari_kita, teks, waktu) values ($1,$2,true,$3,now()) on conflict do nothing",
        [percakapanId, r.message_id, isi]);
      await q("update percakapan set terakhir_pada = now() where id = $1", [percakapanId]);
    });
  } catch (e) {
    if (!(e instanceof MetaGalat)) throw e;
    const pesan = e.pasti ? e.message : "Jawaban Meta terputus. Cek percakapan di aplikasi aslinya sebelum mengirim ulang.";
    await q("update balasan set status = $2, kesalahan = $3 where id = $1", [id, e.pasti ? "gagal" : "tidak_pasti", pesan]);
    throw new Galat(pesan);
  }
}
