import { kredensial } from "./akun";
import { q } from "./db";
import { MetaGalat } from "./meta/http";
import { ambilAngka, type Angka } from "./meta/statistik";
import type { Platform } from "./platform";
import { formatTanggal, geserHari, tanggalWib } from "./waktu";

export type { Angka };
export const RENTANG = [7, 30, 90] as const;
export type Rentang = (typeof RENTANG)[number];
const METRIK = ["dilihat", "jangkauan", "suka", "komentar", "dibagikan", "disimpan"] as const;
/** Nilai terakhir yang diketahui per angka. float8 supaya pg tidak mengembalikannya sebagai teks. */
const TERAKHIR = METRIK.map((m) => `(array_agg(s.${m} order by s.hari desc) filter (where s.${m} is not null))[1]::float8 ${m}`).join(", ");

type Antre = { id: string; remote_id: string; brand_id: number; platform: Platform };

/** Membaca angka postingan yang terbit dalam 90 hari: tiap 6 jam selama dua hari pertama, lalu sekali sehari. */
export async function sinkronStatistik(batasMs = 40_000) {
  const akhir = Date.now() + batasMs;
  const antre = await q<Antre>(
    `update draf d set statistik_dicek_pada = now() from konten k where k.id = d.konten_id and d.id in (
       select d.id from draf d join konten k on k.id = d.konten_id
         join akun a on a.brand_id = k.brand_id and a.platform = d.platform
       where d.status = 'terbit' and d.remote_id is not null and a.kesalahan is null
         and (a.statistik_jeda is null or a.statistik_jeda < now()) and d.terbit_pada > now() - interval '90 days'
         and (d.statistik_dicek_pada is null or d.statistik_dicek_pada <
           now() - case when d.terbit_pada > now() - interval '48 hours' then interval '6 hours' else interval '24 hours' end)
       order by d.statistik_dicek_pada nulls first, d.terbit_pada desc limit 10 for update of d skip locked)
     returning d.id, d.remote_id, k.brand_id, d.platform`);
  const lepas = (id: string) => q("update draf set statistik_dicek_pada = null where id = $1", [id]);
  const berhenti = new Set<string>();
  for (const d of antre) {
    const kunci = `${d.brand_id}:${d.platform}`;
    const k = berhenti.has(kunci) || Date.now() > akhir ? null : await kredensial(d.brand_id, d.platform);
    if (!k) { await lepas(d.id); continue; }
    try {
      const { angka, kurang } = await ambilAngka(d.platform, k, d.remote_id);
      if (METRIK.some((m) => angka[m] !== null)) await simpan(d.id, angka);
      await q("update akun set statistik_kesalahan = $3, statistik_jeda = null where brand_id = $1 and platform = $2", [d.brand_id, d.platform, kurang]);
    } catch (e) {
      if (!(e instanceof MetaGalat)) throw e;
      // Penolakan untuk satu postingan saja, misalnya sudah dihapus di platformnya, tidak menahan yang lain.
      const seakun = e.sementara || e.tokenMati || e.kode === 10 || e.kode === 200;
      if (!seakun) continue;
      berhenti.add(kunci);
      await lepas(d.id);
      await q(`update akun set statistik_jeda = now() + $3::interval, statistik_kesalahan = coalesce($4, statistik_kesalahan)
        where brand_id = $1 and platform = $2`, [d.brand_id, d.platform, e.sementara ? "1 hour" : "6 hours", e.sementara ? null : e.message]);
    }
  }
}

const simpan = (id: string, a: Angka) => q(
  `insert into statistik (draf_id, hari, ${METRIK.join(", ")}) values ($1, $2, $3, $4, $5, $6, $7, $8)
   on conflict (draf_id, hari) do update set diambil_pada = now(), ${METRIK.map((m) => `${m} = coalesce(excluded.${m}, statistik.${m})`).join(", ")}`,
  [id, tanggalWib(new Date()), ...METRIK.map((m) => a[m])]);

export type AngkaPos = Angka & { draf_id: string; konten_id: string; topik: string; platform: Platform; terbit_pada: Date; otomatis: boolean; diambil_pada: Date | null };
export type Batang = { mulai: string; label: string; nilai: number };

/** Angka terakhir semua konten yang terbit dalam rentang ini, beserta tambahan dilihat dari waktu ke waktu. */
export async function ringkasStatistik(brandId: number, rentang: Rentang) {
  const hariIni = tanggalWib(new Date());
  const awal = geserHari(hariIni, 1 - rentang);
  const SARING = "k.brand_id = $1 and d.status = 'terbit' and d.terbit_pada >= ($2::date::timestamp at time zone 'Asia/Jakarta')";
  const [pos, harian] = await Promise.all([
    q<AngkaPos>(
      `select d.id draf_id, d.konten_id, k.topik, d.platform, d.terbit_pada, d.remote_id is not null otomatis, max(s.diambil_pada) diambil_pada, ${TERAKHIR}
       from draf d join konten k on k.id = d.konten_id left join statistik s on s.draf_id = d.id
       where ${SARING} group by d.id, k.topik
       order by dilihat desc nulls last, suka desc nulls last, d.terbit_pada desc`, [brandId, awal]),
    q<{ hari: string; tambah: number }>(
      `select hari::text, sum(greatest(dilihat - sebelum, 0))::float8 tambah from (
         select s.hari, s.dilihat, coalesce(max(s.dilihat) over (partition by s.draf_id order by s.hari rows between unbounded preceding and 1 preceding), 0) sebelum
         from statistik s join draf d on d.id = s.draf_id join konten k on k.id = d.konten_id where ${SARING} and s.dilihat is not null) x
       group by hari`, [brandId, awal]),
  ]);
  const jumlah = (m: (typeof METRIK)[number]) => {
    const ada = pos.map((p) => p[m]).filter((v) => v !== null);
    return ada.length ? ada.reduce((a, b) => a + b, 0) : null;
  };
  // 90 batang harian terlalu rapat di HP, jadi digabung per minggu.
  const lebar = rentang === 90 ? 7 : 1;
  const tgl = (t: string) => formatTanggal(t, { day: "numeric", month: "short" });
  const grafik: Batang[] = Array.from({ length: Math.ceil(rentang / lebar) }, (_, i) => i).reverse().map((i) => {
    const sampai = geserHari(hariIni, -i * lebar);
    const mulai = [geserHari(sampai, 1 - lebar), awal].sort()[1];
    return { mulai, label: mulai === sampai ? tgl(mulai) : `${tgl(mulai)} – ${tgl(sampai)}`,
      nilai: harian.filter((h) => h.hari >= mulai && h.hari <= sampai).reduce((a, h) => a + h.tambah, 0) };
  });
  return {
    pos, grafik, total: { dilihat: jumlah("dilihat"), suka: jumlah("suka"), komentar: jumlah("komentar"), dibagikan: jumlah("dibagikan") },
    terukur: pos.filter((p) => p.diambil_pada).length, manual: pos.filter((p) => !p.otomatis).length,
  };
}

export const angkaKonten = (kontenId: string) => q<Angka & { draf_id: string; diambil_pada: Date }>(
  `select s.draf_id, max(s.diambil_pada) diambil_pada, ${TERAKHIR} from statistik s join draf d on d.id = s.draf_id where d.konten_id = $1 group by s.draf_id`, [kontenId]);
