import { crc32 } from "node:zlib";
import { q } from "./db";
import { baca } from "./gudang";
import { keInputWib } from "./waktu";

/** Tidak memuat token, password, sesi, sambungan AI, maupun isi DM. */
const TABEL = {
  brand: "select * from brand order by id",
  konten: "select * from konten order by dibuat_pada",
  draf: `select id, konten_id, platform, teks, pembuka_lain, status, versi, usulan_jadwal, jadwal, catatan_revisi, kesalahan, terbit_pada, permalink,
    coalesce((select json_agg(media_id order by urutan) from draf_media where draf_id = d.id), '[]') media_id from draf d order by konten_id, platform`,
  media: "select id, brand_id, berkas, berkas_ig, nama_asli, jenis, ukuran, lebar, tinggi, dibuat_pada from media order by dibuat_pada",
  persetujuan: "select * from persetujuan order by draf_id",
  riwayat: "select * from riwayat order by id",
  statistik: "select * from statistik order by draf_id, hari",
  ide: "select * from ide order by dibuat_pada",
};

/** Sel yang diawali tanda rumus diberi petik, supaya Excel tidak menjalankannya. */
const sel = (v: unknown) => {
  const s = v instanceof Date ? keInputWib(v).replace("T", " ") : String(v ?? "");
  return `"${(/^[=+\-@\t\r]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
};

const waktuDos = (d: Date) => [(d.getUTCHours() << 11) | (d.getUTCMinutes() << 5) | (d.getUTCSeconds() >> 1), ((d.getUTCFullYear() - 1980) << 9) | ((d.getUTCMonth() + 1) << 5) | d.getUTCDate()];

/** ZIP tanpa kompresi, ditulis berkas demi berkas supaya foto dan video tidak menumpuk di memori. */
export async function* zip(berkas: AsyncIterable<{ nama: string; isi: Buffer }>): AsyncGenerator<Buffer> {
  const pusat: Buffer[] = [];
  const [jam, tgl] = waktuDos(new Date());
  let posisi = 0;
  for await (const { nama, isi } of berkas) {
    const n = Buffer.from(nama);
    const inti = Buffer.alloc(26);
    inti.writeUInt16LE(20, 0); inti.writeUInt16LE(0x800, 2); inti.writeUInt16LE(jam, 6); inti.writeUInt16LE(tgl, 8);
    inti.writeUInt32LE(crc32(isi), 10); inti.writeUInt32LE(isi.length, 14); inti.writeUInt32LE(isi.length, 18); inti.writeUInt16LE(n.length, 22);
    const kepala = Buffer.concat([Buffer.from("504b0304", "hex"), inti, n]);
    const c = Buffer.alloc(14);
    c.writeUInt32LE(posisi, 10);
    pusat.push(Buffer.concat([Buffer.from("504b01021400", "hex"), inti, c, n]));
    posisi += kepala.length + isi.length;
    if (posisi > 0xffff_0000) throw new Error("Cadangan melebihi 4 GB.");
    yield kepala;
    yield isi;
  }
  const daftar = Buffer.concat(pusat);
  const akhir = Buffer.alloc(22);
  akhir.write("504b0506", 0, "hex");
  akhir.writeUInt16LE(pusat.length, 8); akhir.writeUInt16LE(pusat.length, 10); akhir.writeUInt32LE(daftar.length, 12); akhir.writeUInt32LE(posisi, 16);
  yield daftar;
  yield akhir;
}

export async function* isiCadangan(denganMedia: boolean): AsyncGenerator<{ nama: string; isi: Buffer }> {
  const data = Object.fromEntries(await Promise.all(Object.entries(TABEL).map(async ([k, s]) => [k, await q(s)] as const)));
  yield { nama: "data.json", isi: Buffer.from(JSON.stringify({ dibuat: new Date(), ...data }, null, 2)) };
  const baris = await q<Record<string, unknown>>(
    `select b.nama brand, k.topik, d.platform, d.status, d.teks, d.jadwal, d.terbit_pada, d.permalink from draf d join konten k on k.id = d.konten_id join brand b on b.id = k.brand_id order by k.dibuat_pada desc, d.platform`);
  const kolom = ["brand", "topik", "platform", "status", "teks", "jadwal", "terbit_pada", "permalink"];
  yield { nama: "konten.csv", isi: Buffer.from(`\ufeff${[kolom, ...baris.map((b) => kolom.map((k) => b[k]))].map((r) => r.map(sel).join(",")).join("\r\n")}`) };
  if (!denganMedia) return;
  const hilang: string[] = [];
  for (const m of data.media as { berkas: string; nama_asli: string }[]) {
    const isi = await baca(m.berkas).catch(() => null);
    if (isi) yield { nama: `media/${m.berkas}`, isi };
    else hilang.push(`${m.berkas} (${m.nama_asli})`);
  }
  if (hilang.length) yield { nama: "TIDAK-TERBACA.txt", isi: Buffer.from(`Berkas ini tidak bisa diambil dari penyimpanan, jadi tidak ada di cadangan:\n${hilang.join("\n")}\n`) };
}
