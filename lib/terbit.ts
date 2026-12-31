import { kredensial } from "./akun";
import { q } from "./db";
import { Galat } from "./galat";
import { alasanTidakBolehTerbit, catatPostinganTerhapus, catatRiwayat as catat, PILIH_DRAF, SISTEM, uuidSah, type Draf } from "./konten";
import { MetaGalat } from "./meta/http";
import { ambilPermalink, AWALAN_ANAK, BISA_HAPUS, facebook, hapusDiPlatform, penerbitContainer, type Kiriman, type Kredensial } from "./meta/penerbit";
import { urlPublik } from "./gudang";
import { NAMA } from "./platform";

const catatRiwayat = (sumber: typeof q, id: string, kejadian: string) => catat(sumber, id, kejadian, SISTEM);
const JEDA_ULANG = [60, 300, 900]; // detik
const MAKS_TUNGGU_MEDIA = 20 * 60_000;
const TERLEWAT = 6 * 3_600_000;

/** Kesalahan yang tidak akan membaik dengan mencoba lagi. */
class Berhenti extends Error {}

/** Mengambil konten yang waktunya tiba dan memajukannya satu langkah. */
export async function prosesTerbit() {
  const siap = await q<{ id: string }>(
    `update draf set status = 'memproses', dikunci_sampai = now() + interval '10 minutes'
     where id in (
       select id from draf
       where ((status = 'terjadwal' and jadwal <= now()) or status = 'memproses')
         and (coba_lagi_pada is null or coba_lagi_pada <= now())
         and (dikunci_sampai is null or dikunci_sampai < now())
       order by jadwal limit 5 for update skip locked)
     returning id`);
  // Beda konten tidak saling menunggu.
  await Promise.all(siap.map(async ({ id }) => {
    const [d] = await q<Draf>(`${PILIH_DRAF} where d.id = $1`, [id]);
    try {
      await majukan(d);
    } catch (e) {
      await tangani(d, e);
    } finally {
      await q("update draf set dikunci_sampai = null where id = $1", [id]);
    }
  }));
  return siap.length;
}

/** Menghapus postingan yang sudah tayang. Tanpa `yakin`, hanya memeriksa dan mengembalikan yang akan dihapus. */
export async function hapusPostinganOlehAi(brandId: number, id: string, yakin: boolean, pelaku: string) {
  const [d] = uuidSah(id) ? await q<Draf>(`${PILIH_DRAF} where d.id = $1`, [id]) : [];
  if (!d) throw new Galat("Draf tidak ditemukan.");
  if (d.brand_id !== brandId) throw new Galat("Draf ini milik brand lain.");
  if (d.status !== "terbit") throw new Galat("Konten ini belum terbit. Untuk yang belum terbit, pakai hapus_draf.");
  const nama = NAMA[d.platform];
  const sendiri = `Minta pengguna menghapusnya sendiri di ${nama}${d.permalink ? `: ${d.permalink}` : ""}.`;
  if (!BISA_HAPUS[d.platform]) throw new Galat(`${nama} tidak menyediakan hapus postingan untuk jenis sambungan ini. ${sendiri}`);
  if (!d.remote_id) throw new Galat(`Postingan ini tidak diterbitkan lewat aplikasi, jadi tidak bisa dihapus dari sini. ${sendiri}`);
  const k = await kredensial(d.brand_id, d.platform);
  if (!k) throw new Galat(`Akun ${nama} brand ini tidak tersambung. ${sendiri}`);
  if (yakin) {
    try {
      await hapusDiPlatform(d.platform, k, d.remote_id);
    } catch (e) {
      if (!(e instanceof MetaGalat)) throw e;
      const izin = e.kode === 10 || e.kode === 200;
      throw new Galat(`${e.pasti ? "Tidak terhapus." : "Belum pasti terhapus."} ${e.message}${izin && d.platform === "threads" ? " Token Threads perlu izin threads_delete." : ""} ${e.pasti ? "" : "Cek dulu di platformnya. "}${sendiri}`);
    }
    await catatPostinganTerhapus(d.id, d.remote_id, pelaku);
  }
  return { topik: d.topik, platform: nama, teks: d.teks.slice(0, 300), tautan: d.permalink };
}

const tunda = (id: string, detik: number) =>
  q("update draf set coba_lagi_pada = now() + $2 * interval '1 second' where id = $1", [id, detik]);

/** Persetujuan diperiksa ulang ke database, bukan dari status yang tadi dibaca. */
async function pastikanDisetujui(id: string) {
  const sebab = await alasanTidakBolehTerbit(id);
  if (sebab) throw new Berhenti(sebab);
}

async function majukan(d: Draf) {
  // Yang sudah telanjur dikirim tetap harus dipastikan hasilnya, jadi tidak dihentikan di sini.
  if (!d.kirim_mulai) await pastikanDisetujui(d.id);
  const k = await kredensial(d.brand_id, d.platform);
  if (!k) {
    if (d.kirim_mulai) throw new Berhenti(`Akun ${NAMA[d.platform]} terputus sebelum hasil pengiriman dipastikan.`);
    // Tanpa koneksi, jadwal berfungsi sebagai pengingat untuk posting manual.
    await q("update draf set status = 'disetujui', kesalahan = $2 where id = $1",
      [d.id, `Akun ${NAMA[d.platform]} belum tersambung. Salin dan terbitkan sendiri.`]);
    await catatRiwayat(q, d.id, "Waktunya terbit, menunggu posting manual");
    return;
  }
  const belumMulai = !d.kirim_mulai && !d.container_id && d.percobaan === 0;
  if (belumMulai && d.jadwal && Date.now() - d.jadwal.getTime() > TERLEWAT) {
    throw new Berhenti("Jadwal terlewat lebih dari 6 jam karena penjadwal sempat berhenti. Tentukan jadwal baru.");
  }
  const isi: Kiriman = {
    teks: d.teks,
    media: d.media.map((m) => ({
      jenis: m.jenis, url: urlPublik(d.platform === "instagram" && m.berkas_ig ? m.berkas_ig : m.berkas),
    })),
  };
  if (isi.media.some((m) => !m.url.startsWith("https://"))) {
    throw new Berhenti("Media hanya bisa diambil Meta dari alamat HTTPS publik.");
  }
  if (d.platform === "facebook") await lewatFacebook(d, k, isi);
  else await lewatContainer(d, k, isi, penerbitContainer[d.platform]);
}

async function lewatFacebook(d: Draf, k: Kredensial, isi: Kiriman) {
  if (d.kirim_mulai) {
    const id = d.teks.trim() ? await facebook.cari(k, d.teks, d.kirim_mulai) : null;
    if (id) return selesai(d, k, id);
    // Video bisa muncul terlambat dan postingan tanpa teks tidak bisa dicocokkan, jadi jangan menebak.
    if (!d.teks.trim() || d.media.some((m) => m.jenis === "video")) {
      throw new Berhenti("Jawaban Facebook terputus dan hasilnya tidak bisa dipastikan. Cek Halaman sebelum mengirim ulang.");
    }
    await batalKirim(d.id);
    d.kirim_mulai = null;
  }
  const foto = await facebook.siapkan(k, isi);
  await mulaiKirim(d.id);
  await selesai(d, k, await facebook.terbitkan(k, isi, foto));
}

async function lewatContainer(d: Draf, k: Kredensial, isi: Kiriman, p: (typeof penerbitContainer)["instagram"]) {
  const simpan = (id: string) =>
    q("update draf set container_id = $2, container_pada = coalesce(container_pada, now()) where id = $1", [d.id, id]);

  if (!d.container_id) {
    await simpan(await p.buat(k, isi));
    return tunda(d.id, isi.media.length ? 15 : 5);
  }
  const anak = d.container_id.startsWith(AWALAN_ANAK) ? d.container_id.slice(AWALAN_ANAK.length).split(",") : null;
  const status = await Promise.all((anak ?? [d.container_id]).map((c) => p.status(k, c)));

  if (!anak && status[0].status === "terbit") return selesai(d, k, null);
  const rusak = status.find((s) => s.status === "galat" || s.status === "kedaluwarsa");
  if (rusak) {
    await q("update draf set container_id = null, container_pada = null, kirim_mulai = null where id = $1", [d.id]);
    throw new MetaGalat(
      rusak.status === "galat" ? `Meta gagal memproses media${rusak.sebab ? `: ${rusak.sebab}` : "."}` : "Media kedaluwarsa di Meta.", true, true);
  }
  if (status.some((s) => s.status === "proses")) {
    if (d.container_pada && Date.now() - d.container_pada.getTime() > MAKS_TUNGGU_MEDIA) {
      if (d.kirim_mulai) throw new Berhenti("Hasil pengiriman tidak bisa dipastikan. Cek akun sebelum mengirim ulang.");
      await q("update draf set container_id = null, container_pada = null where id = $1", [d.id]);
      throw new Berhenti("Meta belum selesai memproses media setelah 20 menit.");
    }
    return tunda(d.id, 30);
  }
  if (anak) {
    await simpan(await p.gabung(k, anak, d.teks));
    return tunda(d.id, 5);
  }
  // Container berstatus siap berarti belum terbit, jadi aman dikirim walau percobaan sebelumnya terputus.
  d.kirim_mulai = null;
  await mulaiKirim(d.id);
  await selesai(d, k, await p.terbitkan(k, d.container_id));
}

/** Selalu dipanggil tepat sebelum perintah terbit. */
const mulaiKirim = async (id: string) => {
  await pastikanDisetujui(id);
  await q("update draf set kirim_mulai = now() where id = $1", [id]);
};
const batalKirim = (id: string) => q("update draf set kirim_mulai = null where id = $1", [id]);

async function selesai(d: Draf, k: Kredensial, remoteId: string | null) {
  await q(
    `update draf set status = 'terbit', terbit_pada = now(), remote_id = $2, kesalahan = null, coba_lagi_pada = null where id = $1`,
    [d.id, remoteId]);
  await catatRiwayat(q, d.id, "Terbit");
  const url = remoteId && (await ambilPermalink(d.platform, k, remoteId));
  if (url) await q("update draf set permalink = $2 where id = $1", [d.id, url]);
}

async function tangani(d: Draf, e: unknown) {
  const m = e instanceof MetaGalat ? e : null;
  if (!m && !(e instanceof Berhenti)) console.error("Kesalahan saat menerbitkan", d.id, e);
  const pesan = m || e instanceof Berhenti ? (e as Error).message : "Terjadi kesalahan di server.";
  // Penolakan yang jelas dari Meta berarti tidak ada yang terbit. Selain itu, tanda kirim dibiarkan supaya diperiksa dulu.
  if (m?.pasti) {
    // Penolakan pemeriksaan status tidak membuktikan apa pun tentang pengiriman sebelumnya.
    if (!d.kirim_mulai) await batalKirim(d.id);
    if (m.tokenMati) await q("update akun set kesalahan = $3 where brand_id = $1 and platform = $2", [d.brand_id, d.platform, m.message]);
  }
  const ulang = !(e instanceof Berhenti) && (!m || m.sementara) && d.percobaan < JEDA_ULANG.length;
  if (ulang) {
    // Beri waktu dua menit bila hasilnya belum pasti, supaya postingan sempat muncul di Meta.
    const jeda = Math.max(JEDA_ULANG[d.percobaan], m?.pasti ? 0 : 120);
    await q("update draf set percobaan = percobaan + 1, kesalahan = $2 where id = $1", [d.id, pesan]);
    await tunda(d.id, jeda);
    await catatRiwayat(q, d.id, `Akan dicoba lagi: ${pesan}`);
  } else {
    await q("update draf set status = 'gagal', kesalahan = $2, coba_lagi_pada = null where id = $1", [d.id, pesan]);
    await catatRiwayat(q, d.id, `Gagal: ${pesan}`);
  }
}
