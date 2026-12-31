import { pelakuKini } from "./owner";
import { NAMA_ASISTEN, type Asisten } from "./asisten";
import { ambilBrand } from "./brand";
import { q, tx, type Q } from "./db";
import { Galat } from "./galat";
import { alasanDitahan, kataTerlarangDalam, NAMA, type MediaRingkas, type Platform, type Status } from "./platform";
import { hash } from "./rahasia";
import { lengkapWib } from "./waktu";

/** Satu-satunya yang bisa menyetujui. Fungsi yang memakainya langsung tidak boleh dipanggil dari MCP. */
export const SISTEM = "Sistem";

export type Draf = {
  id: string; konten_id: string; brand_id: number; platform: Platform; teks: string; pembuka_lain: string[]; status: Status; versi: number;
  persetujuan_id: string | null; catatan_revisi: string | null;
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
      const [baru] = await q<{ id: string }>("insert into draf (konten_id, platform, teks, pembuka_lain, usulan_jadwal) values ($1,$2,$3,$4,$5) returning id",
        [id, d.platform, d.teks, d.pembuka_lain ?? [], d.usulan_jadwal ?? null]);
      await catatRiwayat(q, baru.id, "Draf dibuat", k.sumber === "manual" ? pelakuKini() : NAMA_ASISTEN[k.sumber]);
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

export const riwayatDraf = (kontenId: string) => q<{ draf_id: string; kejadian: string; pelaku: string | null; waktu: Date }>(
  "select r.* from riwayat r join draf d on d.id = r.draf_id where d.konten_id = $1 order by r.waktu desc, r.id desc", [kontenId]);

/** Keterangan draf ikut disalin, supaya catatannya tetap terbaca setelah draf dihapus. */
export const catatRiwayat = (q: Q, drafId: string, kejadian: string, pelaku: string) => q(
  `insert into riwayat (draf_id, kejadian, pelaku, brand_id, topik, platform, sidik)
   select d.id, $2, $3, k.brand_id, k.topik, d.platform, p.sidik
   from draf d join konten k on k.id = d.konten_id left join persetujuan p on p.id = d.persetujuan_id where d.id = $1`, [drafId, kejadian, pelaku]);

/** Sidik isi yang terbit: platform, teks, dan media beserta urutannya. */
const sidikIsi = (d: Pick<Draf, "platform" | "teks" | "media">) =>
  hash(JSON.stringify([d.platform, d.teks, d.media.map((m) => [m.id, m.berkas, m.berkas_ig])]));

async function masihDisetujui(q: Q, d: Draf) {
  const [p] = d.persetujuan_id ? await q<{ sidik: string }>("select sidik from persetujuan where id = $1 and draf_id = $2 and batal_pada is null", [d.persetujuan_id, d.id]) : [];
  return !!p && p.sidik === sidikIsi(d);
}
async function ditahan(q: Q, d: Draf) {
  const [b] = await q<{ kata_terlarang: string[] }>("select kata_terlarang from brand where id = $1", [d.brand_id]);
  return alasanDitahan(d.platform, d.teks, d.media, b.kata_terlarang);
}

/** Dipanggil penerbit tepat sebelum mengirim. Membaca ulang database, jadi tidak bergantung pada data yang dibaca sebelumnya. */
export async function alasanTidakBolehTerbit(id: string): Promise<string | null> {
  const [d] = await q<Draf>(`${PILIH_DRAF} where d.id = $1`, [id]);
  if (!d || d.status !== "memproses") return "Konten ini tidak sedang dalam antrean terbit.";
  if (!(await masihDisetujui(q, d))) return "Tidak dikirim, karena isinya berbeda dari yang disetujui. Setujui ulang dulu.";
  const salah = await ditahan(q, d);
  return salah.length ? `Tidak dikirim. ${salah.join(" ")}` : null;
}

async function batalkanPersetujuan(q: Q, d: Draf, sebab: string) {
  if (!d.persetujuan_id) return;
  await q("update persetujuan set batal_pada = now(), batal_sebab = $2 where id = $1", [d.persetujuan_id, sebab]);
  await q("update draf set persetujuan_id = null where id = $1", [d.id]);
}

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

/** Mengembalikan true bila perubahan ini membatalkan persetujuan. */
async function terapkan(q: Q, d: Draf, u: Ubahan, pelaku: string): Promise<boolean> {
  const teksBaru = u.teks !== undefined && u.teks !== d.teks;
  const mediaBaru = !!u.media && u.media.join() !== d.media.map((m) => m.id).join();
  const isiBaru = teksBaru || mediaBaru;
  if (!isiBaru && u.pembuka_lain === undefined && u.usulan_jadwal === undefined) return false;
  if (mediaBaru && u.media) {
    if (!u.media.every(uuidSah) || new Set(u.media).size !== u.media.length) throw new Galat("Daftar media tidak valid.");
    const ada = await q("select id from media where id = any($1::uuid[]) and brand_id = $2", [u.media, d.brand_id]);
    if (ada.length !== u.media.length) throw new Galat("Ada media yang sudah dihapus atau milik brand lain.");
    await q("delete from draf_media where draf_id = $1", [d.id]);
    await q("insert into draf_media select $1, x.id, x.n from unnest($2::uuid[]) with ordinality x(id, n)", [d.id, u.media]);
  }
  await q(
    `update draf set teks = coalesce($2, teks), pembuka_lain = coalesce($3, pembuka_lain),
       usulan_jadwal = case when $4 then $5 else usulan_jadwal end,
       catatan_revisi = case when $6 then null else catatan_revisi end,
       versi = versi + 1, container_id = null, container_pada = null, diubah_pada = now() where id = $1`,
    [d.id, u.teks ?? null, u.pembuka_lain ?? null, u.usulan_jadwal !== undefined, u.usulan_jadwal ?? null, isiBaru]);
  if (!isiBaru) return false;
  const apa = teksBaru && mediaBaru ? "Teks dan media" : teksBaru ? "Teks" : "Media";
  if (d.status === "draf") {
    await catatRiwayat(q, d.id, `${apa} diubah`, pelaku);
    return false;
  }
  // Isinya bukan lagi yang disetujui. Jadwal lama disimpan sebagai usulan supaya tidak perlu diisi ulang.
  await batalkanPersetujuan(q, d, `${apa} diubah`);
  await q(
    `update draf set status = 'draf', usulan_jadwal = coalesce(jadwal, usulan_jadwal), jadwal = null, kesalahan = null,
       percobaan = 0, coba_lagi_pada = null where id = $1`, [d.id]);
  await catatRiwayat(q, d.id, `${apa} diubah, persetujuan batal`, pelaku);
  return true;
}

export async function sebutanDraf(id: string): Promise<string | null> {
  const [d] = uuidSah(id) ? await q<{ topik: string; platform: Platform }>("select k.topik, d.platform from draf d join konten k on k.id = d.konten_id where d.id = $1", [id]) : [];
  return d ? `${d.topik} (${NAMA[d.platform]})` : null;
}

export async function brandDraf(id: string): Promise<number> {
  const [d] = uuidSah(id) ? await q<{ brand_id: number }>("select k.brand_id from draf d join konten k on k.id = d.konten_id where d.id = $1", [id]) : [];
  if (!d) throw new Galat("Draf tidak ditemukan.");
  return d.brand_id;
}

/** Perubahan dari asisten AI: hanya untuk yang belum disetujui. */
export const ubahOlehAi = (id: string, u: Ubahan, pelaku: string) => tx(async (q) => {
  const d = await kunci(q, id, null);
  if (d.status !== "draf") throw new Galat("Hanya konten berstatus draf yang bisa diubah oleh AI. Minta pengguna mengembalikannya ke draf dulu.");
  await terapkan(q, d, u, pelaku);
});

export type Aksi = { jenis: "simpan" | "bagikan-media" } | { jenis: "setujui"; jadwal: Date | null; ikut?: { id: string; versi: number }[] };

/** Menyimpan isi editor dan, bila diminta, menyetujui persis isi tersebut. Mengembalikan true bila persetujuan lama batal. */
export const simpanDraf = (id: string, versi: number, u: { teks: string; media: string[] }, aksi: Aksi) => tx(async (q): Promise<boolean> => {
  const d = await kunci(q, id, versi);
  pastikanBisaDiubah(d);
  const batal = await terapkan(q, d, u, pelakuKini());
  if (aksi.jenis !== "setujui") {
    if (aksi.jenis === "bagikan-media") {
      // Hanya mengisi yang masih kosong, jadi pilihan foto di versi lain tidak tertimpa.
      const lain = await q<{ id: string }>(
        "select id from draf d where konten_id = $1 and id <> $2 and status = 'draf' and not exists (select 1 from draf_media where draf_id = d.id)", [d.konten_id, id]);
      for (const l of lain) await terapkan(q, await kunci(q, l.id, null), { media: u.media }, pelakuKini());
    }
    return batal;
  }
  await setujui(q, await kunci(q, id, null), aksi.jadwal);
  for (const s of aksi.ikut ?? []) {
    const l = await kunci(q, s.id, s.versi);
    if (l.konten_id !== d.konten_id || l.status !== "draf") throw new Galat("Versi lain sudah berubah. Muat ulang halaman.");
    await setujui(q, l, aksi.jadwal).catch((e) => { throw e instanceof Galat ? new Galat(`${NAMA[l.platform]}: ${e.message}`) : e; });
  }
  return false;
});

/** Menyetujui persis isi draf saat ini. Hanya untuk pemilik yang sedang login. */
async function setujui(q: Q, d: Draf, jadwal: Date | null) {
  const salah = await ditahan(q, d);
  if (salah.length) throw new Galat(salah.join(" "));
  if (!(await masihDisetujui(q, d))) {
    await batalkanPersetujuan(q, d, "Diganti persetujuan baru");
    const [p] = await q<{ id: string }>(
      "insert into persetujuan (draf_id, teks, media, sidik, pelaku) values ($1,$2,$3,$4,$5) returning id",
      [d.id, d.teks, JSON.stringify(d.media), sidikIsi(d), pelakuKini()]);
    await q("update draf set persetujuan_id = $2, catatan_revisi = null where id = $1", [d.id, p.id]);
    await catatRiwayat(q, d.id, "Disetujui", pelakuKini());
  }
  await jadwalkan(q, d.id, jadwal, pelakuKini());
}

async function jadwalkan(q: Q, id: string, jadwal: Date | null, pelaku: string) {
  if (jadwal && jadwal.getTime() < Date.now() - 60_000) throw new Galat("Jadwal sudah lewat. Pilih waktu yang akan datang.");
  await q(
    `update draf set status = $2, jadwal = $3, usulan_jadwal = null, kesalahan = null, percobaan = 0, coba_lagi_pada = null,
       diubah_pada = now() where id = $1`, [id, jadwal ? "terjadwal" : "disetujui", jadwal]);
  if (jadwal) await catatRiwayat(q, id, jadwal.getTime() <= Date.now() + 5_000 ? "Diminta terbit sekarang" : `Dijadwalkan ${lengkapWib(jadwal)} WIB`, pelaku);
}

/** Draf yang diputuskan harus milik brand ini, berstatus benar, dan belum berubah sejak dilihat. */
async function untukDiputuskan(q: Q, brandId: number, id: string, versi: number, status: Status) {
  const d = await kunci(q, id, versi);
  if (d.brand_id !== brandId) throw new Galat("Draf ini milik brand lain.");
  if (d.status !== status) throw new Galat("Status draf ini sudah berubah. Muat ulang halaman.");
  return d;
}
export const setujuiDraf = (brandId: number, id: string, versi: number, jadwal: Date | null) => tx(async (q) =>
  setujui(q, await untukDiputuskan(q, brandId, id, versi, "draf"), jadwal));

export const mintaRevisi = (brandId: number, id: string, versi: number, mentah: string) => tx(async (q) => {
  const catatan = mentah.trim();
  if (!catatan) throw new Galat("Tulis dulu apa yang perlu diperbaiki.");
  if (catatan.length > 1000) throw new Galat("Catatan revisi maksimal 1000 karakter.");
  await untukDiputuskan(q, brandId, id, versi, "draf");
  await q("update draf set catatan_revisi = $2 where id = $1", [id, catatan]);
  await catatRiwayat(q, id, `Minta revisi: ${catatan}`, pelakuKini());
});
export const tolakDraf = (brandId: number, id: string, versi: number) => tx(async (q) => {
  await untukDiputuskan(q, brandId, id, versi, "draf");
  await q("update draf set status = 'ditolak' where id = $1", [id]);
  await catatRiwayat(q, id, "Ditolak", pelakuKini());
});
export const pulihkanDraf = (brandId: number, id: string, versi: number) => tx(async (q) => {
  await untukDiputuskan(q, brandId, id, versi, "ditolak");
  await q("update draf set status = 'draf' where id = $1", [id]);
  await catatRiwayat(q, id, "Dipulihkan ke draf", pelakuKini());
});

/** Penjadwalan oleh asisten AI. Hanya mengatur waktu dari isi yang sudah disetujui pemilik, tidak pernah menyetujui. */
async function siapOlehAi(q: Q, brandId: number, id: string) {
  const d = await kunci(q, id, null);
  if (d.brand_id !== brandId) throw new Galat("Draf ini milik brand lain.");
  if (d.kirim_mulai && d.status === "gagal") throw new Galat("Hasil pengiriman terakhir belum pasti. Pengguna harus mengeceknya di platform dan memutuskan sendiri di aplikasi.");
  pastikanBisaDiubah(d);
  if (d.status === "draf" || d.status === "ditolak" || !(await masihDisetujui(q, d))) {
    throw new Galat("Konten ini belum disetujui. Minta pengguna menyetujuinya di halaman Persetujuan.");
  }
  return d;
}
/** Jadwal null berarti terbit sekarang. */
export const jadwalkanOlehAi = (brandId: number, id: string, jadwal: Date | null, pelaku: string) => tx(async (q) => {
  const d = await siapOlehAi(q, brandId, id);
  const salah = await ditahan(q, d);
  if (salah.length) throw new Galat(salah.join(" "));
  if (!jadwal && !(await q("select 1 from akun where brand_id = $1 and platform = $2", [brandId, d.platform])).length) {
    throw new Galat(`Akun ${NAMA[d.platform]} brand ini belum tersambung, jadi tidak bisa diterbitkan otomatis.`);
  }
  await jadwalkan(q, id, jadwal ?? new Date(), pelaku);
  return d.platform;
});
export const batalkanJadwalOlehAi = (brandId: number, id: string, pelaku: string) => tx(async (q) => {
  const d = await siapOlehAi(q, brandId, id);
  if (d.status !== "terjadwal") throw new Galat("Konten ini tidak sedang terjadwal.");
  await jadwalkan(q, id, null, pelaku);
  await catatRiwayat(q, id, "Jadwal dibatalkan, persetujuan tetap berlaku", pelaku);
});

const KOSONGKAN = `jadwal = null, kesalahan = null, percobaan = 0, coba_lagi_pada = null, container_id = null, container_pada = null, kirim_mulai = null, diubah_pada = now()`;

/** Menyingkirkan yang belum terbit. Tidak dihapus permanen: pemilik bisa memulihkannya di halaman Persetujuan. */
export const singkirkanOlehAi = (brandId: number, id: string, pelaku: string) => tx(async (q) => {
  const d = await kunci(q, id, null);
  if (d.brand_id !== brandId) throw new Galat("Draf ini milik brand lain.");
  if (d.status === "terbit") throw new Galat("Konten ini sudah terbit. Pakai hapus_postingan.");
  if (d.status === "ditolak") throw new Galat("Draf ini sudah disingkirkan.");
  pastikanBisaDiubah(d);
  await batalkanPersetujuan(q, d, "Dihapus asisten AI");
  await q(`update draf set status = 'ditolak', catatan_revisi = null, ${KOSONGKAN} where id = $1`, [id]);
  await catatRiwayat(q, id, "Draf dihapus, bisa dipulihkan", pelaku);
});

/** Dipanggil setelah postingannya benar-benar terhapus di platform. Isinya tetap disimpan dan bisa dipulihkan sebagai draf. */
export const catatPostinganTerhapus = (id: string, remoteId: string, pelaku: string) => tx(async (q) => {
  const d = await kunci(q, id, null);
  if (d.status !== "terbit" || d.remote_id !== remoteId) return;
  await catatRiwayat(q, id, `Postingan di ${NAMA[d.platform]} dihapus${d.permalink ? ` (${d.permalink})` : ""}`, pelaku);
  await batalkanPersetujuan(q, d, "Postingan dihapus");
  await q("delete from statistik where draf_id = $1", [id]);
  await q(`update draf set status = 'ditolak', remote_id = null, permalink = null, terbit_pada = null, statistik_dicek_pada = null, ${KOSONGKAN} where id = $1`, [id]);
});

export const pindahJadwal = (id: string, jadwal: Date) => tx(async (q) => {
  const d = await kunci(q, id, null);
  pastikanBisaDiubah(d);
  if (!(await masihDisetujui(q, d))) throw new Galat("Setujui konten ini dulu sebelum menjadwalkannya.");
  const salah = await ditahan(q, d);
  if (salah.length) throw new Galat(salah.join(" "));
  await jadwalkan(q, id, jadwal, pelakuKini());
});

export const kembalikanKeDraf = (id: string, sudahDicekBelumTerbit: boolean) => tx(async (q) => {
  const d = await kunci(q, id, null);
  pastikanBisaDiubah(sudahDicekBelumTerbit ? { ...d, kirim_mulai: null } : d);
  await batalkanPersetujuan(q, d, "Dikembalikan ke draf");
  await q("update draf set status = 'draf', usulan_jadwal = coalesce(jadwal, usulan_jadwal), jadwal = null, kesalahan = null, container_id = null, container_pada = null, kirim_mulai = null, diubah_pada = now() where id = $1", [id]);
  await catatRiwayat(q, id, "Dikembalikan ke draf", pelakuKini());
});

/** Mengulang konten gagal. Jika hasil kirim terakhir belum pasti, penjadwal memeriksanya dulu. */
export const cobaLagi = (id: string, sudahDicekBelumTerbit: boolean) => tx(async (q) => {
  const d = await kunci(q, id, null);
  if (d.status !== "gagal") throw new Galat("Konten ini tidak berstatus gagal.");
  if (!(await masihDisetujui(q, d))) throw new Galat("Isinya belum disetujui. Kembalikan ke draf, lalu setujui ulang.");
  const salah = await ditahan(q, d);
  if (salah.length) throw new Galat(salah.join(" "));
  await q(
    `update draf set status = 'terjadwal', jadwal = now(), kesalahan = null, percobaan = 0, coba_lagi_pada = null,
       kirim_mulai = case when $2 then null else kirim_mulai end,
       container_id = case when $2 then null else container_id end where id = $1`, [id, sudahDicekBelumTerbit]);
  await catatRiwayat(q, id, sudahDicekBelumTerbit ? "Dikirim ulang setelah dicek manual" : "Dicoba lagi", pelakuKini());
});

export const tandaiTerbit = (id: string) => tx(async (q) => {
  const d = await kunci(q, id, null);
  if (!["disetujui", "gagal", "terjadwal"].includes(d.status)) throw new Galat("Konten ini belum disetujui atau sedang dikirim.");
  await q("update draf set status = 'terbit', terbit_pada = now(), kesalahan = null where id = $1", [id]);
  await catatRiwayat(q, id, "Ditandai sudah terbit secara manual", pelakuKini());
});

export const hapusDraf = (id: string) => tx(async (q) => {
  const d = await kunci(q, id, null);
  if (d.status === "memproses") throw new Galat("Konten sedang dikirim, jadi belum bisa dihapus.");
  await catatRiwayat(q, id, "Dihapus", pelakuKini());
  await q("delete from draf where id = $1", [id]);
  await q("delete from konten k where id = $1 and not exists (select 1 from draf where konten_id = k.id)", [d.konten_id]);
});

/** Menghapus satu topik beserta semua versinya. Postingan yang sudah terbit di media sosial tidak ikut terhapus. */
export const hapusKonten = (id: string) => tx(async (q) => {
  if (!uuidSah(id)) throw new Galat("Konten tidak ditemukan.");
  const draf = await q<{ id: string; status: Status }>("select id, status from draf where konten_id = $1 for update", [id]);
  if (draf.some((d) => d.status === "memproses")) throw new Galat("Konten sedang dikirim, jadi belum bisa dihapus. Coba lagi sebentar.");
  for (const d of draf) await catatRiwayat(q, d.id, "Dihapus", pelakuKini());
  await q("delete from draf where konten_id = $1", [id]);
  await q("delete from konten where id = $1", [id]);
});

export async function cekKataTerlarang(brandId: number, teks: string[]) {
  const { kata_terlarang } = await ambilBrand(brandId);
  const kena = [...new Set(teks.flatMap((t) => kataTerlarangDalam(t, kata_terlarang)))];
  if (kena.length) throw new Galat(`Teks memuat kata terlarang: ${kena.join(", ")}. Tulis ulang tanpa kata itu.`);
}
