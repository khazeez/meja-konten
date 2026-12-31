import type { Asisten } from "./asisten";
import { ambilBrand } from "./brand";
import { q, tx, type Q } from "./db";
import { Galat } from "./galat";
import { kataTerlarangDalam, NAMA, periksa, type MediaRingkas, type Platform, type Status } from "./platform";

export type Draf = {
  id: string; konten_id: string; brand_id: number; platform: Platform; teks: string; pembuka_lain: string[]; status: Status; versi: number;
  usulan_jadwal: Date | null; jadwal: Date | null; kesalahan: string | null; percobaan: number; container_id: string | null;
  container_pada: Date | null; kirim_mulai: Date | null; remote_id: string | null; permalink: string | null;
  terbit_pada: Date | null; diubah_pada: Date; topik: string; media: MediaRingkas[];
};
export type Konten = { id: string; brand_id: number; topik: string; tujuan: string; catatan: string; sumber: Asisten | "manual"; dibuat_pada: Date };

export const PILIH_DRAF = `select d.*, k.topik, k.brand_id,
  coalesce((select json_agg(json_build_object('id', m.id, 'berkas', m.berkas, 'berkas_ig', m.berkas_ig,
    'nama_asli', m.nama_asli, 'jenis', m.jenis) order by dm.urutan)
    from draf_media dm join media m on m.id = dm.media_id where dm.draf_id = d.id), '[]') media
  from draf d join konten k on k.id = d.konten_id`;
const URUT = "array_position(array['instagram','facebook','threads'], d.platform)";

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export const uuidSah = (s: unknown): s is string => typeof s === "string" && UUID.test(s);

export async function buatKonten(
  k: { brand_id: number; topik: string; tujuan?: string; catatan?: string; sumber: Asisten | "manual" },
  draf: { platform: Platform; teks: string; pembuka_lain?: string[]; usulan_jadwal?: Date | null }[],
): Promise<string> {
  if (!k.topik.trim()) throw new Galat("Topik masih kosong.");
  if (draf.length === 0) throw new Galat("Pilih minimal satu platform.");
  if (new Set(draf.map((d) => d.platform)).size !== draf.length) throw new Galat("Satu platform hanya boleh punya satu draf per konten.");
  await ambilBrand(k.brand_id);
  return tx(async (q) => {
    const [{ id }] = await q<{ id: string }>(
      "insert into konten (brand_id, topik, tujuan, catatan, sumber) values ($1,$2,$3,$4,$5) returning id",
      [k.brand_id, k.topik.trim(), k.tujuan ?? "", k.catatan ?? "", k.sumber]);
    for (const d of draf) {
      await q("insert into draf (konten_id, platform, teks, pembuka_lain, usulan_jadwal) values ($1,$2,$3,$4,$5)",
        [id, d.platform, d.teks, d.pembuka_lain ?? [], d.usulan_jadwal ?? null]);
    }
    return id;
  });
}

export async function ambilKonten(id: string): Promise<{ konten: Konten; draf: Draf[] } | null> {
  if (!uuidSah(id)) return null;
  const [[konten], draf] = await Promise.all([
    q<Konten>("select * from konten where id = $1", [id]),
    q<Draf>(`${PILIH_DRAF} where d.konten_id = $1 order by ${URUT}`, [id]),
  ]);
  return konten ? { konten, draf } : null;
}

export const daftarDraf = (brandId: number, status: Status[] | null, limit = 150) => q<Draf>(
  `${PILIH_DRAF} where k.brand_id = $1 and ($2::text[] is null or d.status = any($2)) order by k.dibuat_pada desc, k.id, ${URUT} limit $3`, [brandId, status, limit]);

/** Draf pada kalender: yang sudah terbit memakai waktu terbit, sisanya memakai jadwal. */
export const drafAntara = (brandId: number, dari: Date, sampai: Date) => q<Draf>(
  `${PILIH_DRAF} where k.brand_id = $1 and coalesce(d.terbit_pada, d.jadwal) >= $2 and coalesce(d.terbit_pada, d.jadwal) < $3
   order by coalesce(d.terbit_pada, d.jadwal)`, [brandId, dari, sampai]);

export const riwayatDraf = (kontenId: string) => q<{ draf_id: string; kejadian: string; waktu: Date }>(
  "select r.* from riwayat r join draf d on d.id = r.draf_id where d.konten_id = $1 order by r.waktu desc, r.id desc", [kontenId]);

export const catatRiwayat = (q: Q, drafId: string, kejadian: string) =>
  q("insert into riwayat (draf_id, kejadian) values ($1, $2)", [drafId, kejadian]);

async function kunci(q: Q, id: string, versi: number | null): Promise<Draf> {
  if (!uuidSah(id)) throw new Galat("Draf tidak ditemukan.");
  const [ada] = await q("select 1 from draf where id = $1 for update", [id]);
  if (!ada) throw new Galat("Draf tidak ditemukan.");
  const [d] = await q<Draf>(`${PILIH_DRAF} where d.id = $1`, [id]);
  if (versi !== null && d.versi !== versi) throw new Galat("Draf ini baru saja berubah. Muat ulang halaman untuk melihat versi terbaru.");
  return d;
}

function pastikanBisaDiubah(d: Draf) {
  if (d.status === "memproses") throw new Galat("Konten sedang dikirim, jadi belum bisa diubah.");
  if (d.status === "terbit") throw new Galat("Konten sudah terbit.");
  if (d.kirim_mulai) throw new Galat("Pastikan dulu apakah konten ini sudah terbit, lalu pilih tindakannya.");
}

type Ubahan = { teks?: string; media?: string[]; pembuka_lain?: string[]; usulan_jadwal?: Date | null };

async function terapkan(q: Q, d: Draf, u: Ubahan) {
  if (u.media) {
    if (!u.media.every(uuidSah) || new Set(u.media).size !== u.media.length) throw new Galat("Daftar media tidak valid.");
    const ada = await q("select id from media where id = any($1::uuid[]) and brand_id = $2", [u.media, d.brand_id]);
    if (ada.length !== u.media.length) throw new Galat("Ada media yang sudah dihapus atau milik brand lain.");
    await q("delete from draf_media where draf_id = $1", [d.id]);
    await q("insert into draf_media select $1, x.id, x.n from unnest($2::uuid[]) with ordinality x(id, n)", [d.id, u.media]);
  }
  await q(
    `update draf set teks = coalesce($2, teks), pembuka_lain = coalesce($3, pembuka_lain),
       usulan_jadwal = case when $4 then $5 else usulan_jadwal end,
       versi = versi + 1, container_id = null, container_pada = null, diubah_pada = now() where id = $1`,
    [d.id, u.teks ?? null, u.pembuka_lain ?? null, u.usulan_jadwal !== undefined, u.usulan_jadwal ?? null]);
}

export async function brandDraf(id: string): Promise<number> {
  const [d] = uuidSah(id) ? await q<{ brand_id: number }>("select k.brand_id from draf d join konten k on k.id = d.konten_id where d.id = $1", [id]) : [];
  if (!d) throw new Galat("Draf tidak ditemukan.");
  return d.brand_id;
}

/** Perubahan dari asisten AI: hanya untuk yang belum disetujui. */
export const ubahOlehAi = (id: string, u: Ubahan) => tx(async (q) => {
  const d = await kunci(q, id, null);
  if (d.status !== "draf") throw new Galat("Hanya konten berstatus draf yang bisa diubah oleh AI. Minta pengguna mengembalikannya ke draf dulu.");
  await terapkan(q, d, u);
});

export type Aksi = { jenis: "simpan" | "bagikan-media" } | { jenis: "setujui"; jadwal: Date | null; ikut?: { id: string; versi: number }[] };

/** Menyimpan isi editor dan, bila diminta, menyetujui persis isi tersebut. */
export const simpanDraf = (id: string, versi: number, u: { teks: string; media: string[] }, aksi: Aksi) => tx(async (q) => {
  const d = await kunci(q, id, versi);
  pastikanBisaDiubah(d);
  await terapkan(q, d, u);
  const baru = await kunci(q, id, null);
  const salah = periksa(baru.platform, baru.teks, baru.media);
  if (aksi.jenis !== "setujui") {
    // Yang sudah disetujui tetap disetujui, kecuali isinya menjadi tidak layak terbit.
    if (salah.length && d.status !== "draf") throw new Galat(salah.join(" "));
    if (aksi.jenis === "bagikan-media") {
      // Hanya mengisi yang masih kosong, jadi pilihan foto di versi lain tidak tertimpa.
      const lain = await q<{ id: string }>(
        "select id from draf d where konten_id = $1 and id <> $2 and status = 'draf' and not exists (select 1 from draf_media where draf_id = d.id)", [d.konten_id, id]);
      for (const l of lain) await terapkan(q, await kunci(q, l.id, null), { media: u.media });
    }
    return;
  }
  if (salah.length) throw new Galat(salah.join(" "));
  await jadwalkan(q, id, aksi.jadwal);
  for (const s of aksi.ikut ?? []) {
    const l = await kunci(q, s.id, s.versi);
    if (l.konten_id !== d.konten_id || l.status !== "draf") throw new Galat("Versi lain sudah berubah. Muat ulang halaman.");
    const kurang = periksa(l.platform, l.teks, l.media);
    if (kurang.length) throw new Galat(`${NAMA[l.platform]}: ${kurang.join(" ")}`);
    await jadwalkan(q, l.id, aksi.jadwal);
  }
});

async function jadwalkan(q: Q, id: string, jadwal: Date | null) {
  if (jadwal && jadwal.getTime() < Date.now() - 60_000) throw new Galat("Jadwal sudah lewat. Pilih waktu yang akan datang.");
  await q(
    `update draf set status = $2, jadwal = $3, usulan_jadwal = null, kesalahan = null, percobaan = 0, coba_lagi_pada = null,
       diubah_pada = now() where id = $1`, [id, jadwal ? "terjadwal" : "disetujui", jadwal]);
  await catatRiwayat(q, id, jadwal ? "Disetujui dan dijadwalkan" : "Disetujui");
}

export const pindahJadwal = (id: string, jadwal: Date) => tx(async (q) => {
  const d = await kunci(q, id, null);
  pastikanBisaDiubah(d);
  if (d.status === "draf") throw new Galat("Setujui konten ini dulu sebelum menjadwalkannya.");
  const salah = periksa(d.platform, d.teks, d.media);
  if (salah.length) throw new Galat(salah.join(" "));
  await jadwalkan(q, id, jadwal);
});

export const kembalikanKeDraf = (id: string, sudahDicekBelumTerbit: boolean) => tx(async (q) => {
  const d = await kunci(q, id, null);
  pastikanBisaDiubah(sudahDicekBelumTerbit ? { ...d, kirim_mulai: null } : d);
  await q("update draf set status = 'draf', jadwal = null, kesalahan = null, container_id = null, container_pada = null, kirim_mulai = null, diubah_pada = now() where id = $1", [id]);
  await catatRiwayat(q, id, "Dikembalikan ke draf");
});

/** Mengulang konten gagal. Jika hasil kirim terakhir belum pasti, penjadwal memeriksanya dulu. */
export const cobaLagi = (id: string, sudahDicekBelumTerbit: boolean) => tx(async (q) => {
  const d = await kunci(q, id, null);
  if (d.status !== "gagal") throw new Galat("Konten ini tidak berstatus gagal.");
  const salah = periksa(d.platform, d.teks, d.media);
  if (salah.length) throw new Galat(salah.join(" "));
  await q(
    `update draf set status = 'terjadwal', jadwal = now(), kesalahan = null, percobaan = 0, coba_lagi_pada = null,
       kirim_mulai = case when $2 then null else kirim_mulai end,
       container_id = case when $2 then null else container_id end where id = $1`, [id, sudahDicekBelumTerbit]);
  await catatRiwayat(q, id, sudahDicekBelumTerbit ? "Dikirim ulang setelah dicek manual" : "Dicoba lagi");
});

export const tandaiTerbit = (id: string) => tx(async (q) => {
  const d = await kunci(q, id, null);
  if (!["disetujui", "gagal", "terjadwal"].includes(d.status)) throw new Galat("Konten ini belum disetujui atau sedang dikirim.");
  await q("update draf set status = 'terbit', terbit_pada = now(), kesalahan = null where id = $1", [id]);
  await catatRiwayat(q, id, "Ditandai sudah terbit secara manual");
});

export const hapusDraf = (id: string) => tx(async (q) => {
  const d = await kunci(q, id, null);
  if (d.status === "memproses") throw new Galat("Konten sedang dikirim, jadi belum bisa dihapus.");
  await q("delete from draf where id = $1", [id]);
  await q("delete from konten k where id = $1 and not exists (select 1 from draf where konten_id = k.id)", [d.konten_id]);
});

/** Menghapus satu topik beserta semua versinya. Postingan yang sudah terbit di media sosial tidak ikut terhapus. */
export const hapusKonten = (id: string) => tx(async (q) => {
  if (!uuidSah(id)) throw new Galat("Konten tidak ditemukan.");
  const draf = await q<{ status: Status }>("select status from draf where konten_id = $1 for update", [id]);
  if (draf.some((d) => d.status === "memproses")) throw new Galat("Konten sedang dikirim, jadi belum bisa dihapus. Coba lagi sebentar.");
  await q("delete from draf where konten_id = $1", [id]);
  await q("delete from konten where id = $1", [id]);
});

export async function cekKataTerlarang(brandId: number, teks: string[]) {
  const { kata_terlarang } = await ambilBrand(brandId);
  const kena = [...new Set(teks.flatMap((t) => kataTerlarangDalam(t, kata_terlarang)))];
  if (kena.length) throw new Galat(`Teks memuat kata terlarang: ${kena.join(", ")}. Tulis ulang tanpa kata itu.`);
}
