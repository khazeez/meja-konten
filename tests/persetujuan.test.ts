import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { after, beforeEach, test } from "node:test";
import type { Platform } from "@/lib/platform";
import { siapkan } from "./siap";

const { m, q, tutup } = await siapkan("uji_persetujuan");
const { sambungkan } = await import("@/lib/akun");
const Br = await import("@/lib/brand");
const K = await import("@/lib/konten");
const { prosesTerbit } = await import("@/lib/terbit");
const { buatServerMcp } = await import("@/lib/mcp");
after(tutup);

beforeEach(async () => {
  await q("truncate konten, media, akun, riwayat cascade");
  await q("delete from brand where id <> 1");
  await q("update brand set kata_terlarang = '{termurah}'");
  m.atur((c) => c.jalur === "/me" ? { isi: { id: "9", user_id: "9", username: "toko", name: "Toko" } }
    : c.jalur === "/me/accounts" ? { isi: { data: [{ id: "9", name: "Toko", access_token: "t" }] } }
    : c.jalur === "/refresh_access_token" ? { isi: { access_token: "t", expires_in: 5_184_000 } } : undefined);
  for (const p of ["instagram", "facebook", "threads"] as const) await sambungkan(1, p, "t");
  m.atur(() => undefined);
});

const BESOK = () => new Date(Date.now() + 86_400_000);
type Baris = { id: string; status: string; kesalahan: string | null; versi: number; persetujuan_id: string | null; catatan_revisi: string | null; jadwal: Date | null; usulan_jadwal: Date | null };
const lihat = async (id: string) => (await q<Baris>("select * from draf where id = $1", [id]))[0];
const riwayat = async (id: string) => (await q<{ kejadian: string; pelaku: string }>("select kejadian, pelaku from riwayat where draf_id = $1 order by id", [id])).map((r) => `${r.pelaku}: ${r.kejadian}`);
async function media(brand = 1) {
  const b = Math.random().toString(36).slice(2);
  return (await q<{ id: string }>("insert into media (berkas, nama_asli, jenis, ukuran, brand_id) values ($1,'a','gambar',1,$2) returning id", [`${b}.jpg`, brand]))[0].id;
}
async function draf(teks = "Halo", platform: Platform = "threads", brand_id = 1) {
  return (await K.ambilKonten(await K.buatKonten({ brand_id, topik: "Uji", sumber: "claude" }, [{ platform, teks }])))!.draf[0];
}
async function disetujui(jadwal: Date | null = null, teks = "Halo") {
  const d = await draf(teks);
  await K.setujuiDraf(1, d.id, d.versi, jadwal);
  return { ...d, ...(await lihat(d.id)) };
}
async function putar(kali = 8) {
  for (let i = 0; i < kali; i++) { await q("update draf set coba_lagi_pada = null"); await prosesTerbit(); }
}
const kirim = () => m.panggilan.filter((c) => c.metode === "POST").length;
const alat = async (nama: string, a: object, bolehJadwal = true) => {
  const s = buatServerMcp({ asisten: "claude", bolehJadwal }) as unknown as { _registeredTools: Record<string, { handler: (a: object) => Promise<{ isError?: boolean; content: { text: string }[] }> }> };
  const r = await s._registeredTools[nama].handler(a);
  return { salah: !!r.isError, t: r.content[0].text };
};

test("teks yang diubah setelah disetujui membatalkan persetujuan dan jadwal", async () => {
  for (const jadwal of [null, BESOK()]) {
    const d = await disetujui(jadwal);
    assert.equal(d.status, jadwal ? "terjadwal" : "disetujui");
    assert.equal(await K.simpanDraf(d.id, d.versi, { teks: "Halo", media: [] }, { jenis: "simpan" }), false);
    assert.equal((await lihat(d.id)).status, d.status, "menyimpan tanpa perubahan tidak membatalkan");
    assert.equal(await K.simpanDraf(d.id, d.versi, { teks: "Beda", media: [] }, { jenis: "simpan" }), true);
    const l = await lihat(d.id);
    assert.deepEqual([l.status, l.persetujuan_id, l.jadwal], ["draf", null, null]);
    assert.equal(l.usulan_jadwal?.getTime(), jadwal?.getTime());
  }
});

test("media yang diganti atau diurutkan ulang juga membatalkan", async () => {
  const [a, b] = [await media(), await media()];
  const d = await draf("Halo", "instagram");
  await K.simpanDraf(d.id, d.versi, { teks: "Halo", media: [a, b] }, { jenis: "setujui", jadwal: BESOK() });
  await K.simpanDraf(d.id, (await lihat(d.id)).versi, { teks: "Halo", media: [b, a] }, { jenis: "simpan" });
  assert.equal((await lihat(d.id)).status, "draf");
});

test("mengganti jadwal saja tidak membatalkan persetujuan", async () => {
  const d = await disetujui(BESOK());
  await K.pindahJadwal(d.id, new Date(Date.now() + 2 * 86_400_000));
  assert.equal((await lihat(d.id)).persetujuan_id, d.persetujuan_id);
});

test("konten gagal yang diedit tidak bisa dikirim ulang tanpa disetujui", async () => {
  const d = await disetujui(new Date());
  m.atur((c) => (c.metode === "POST" ? { kode: 400, isi: { error: { code: 100, message: "buruk" } } } : undefined));
  await putar();
  assert.equal((await lihat(d.id)).status, "gagal");
  await K.simpanDraf(d.id, d.versi, { teks: "Diam-diam", media: [] }, { jenis: "simpan" });
  assert.equal((await lihat(d.id)).status, "draf");
  await assert.rejects(K.cobaLagi(d.id, false), /tidak berstatus gagal/);
  await q("update draf set status = 'gagal' where id = $1", [d.id]);
  await assert.rejects(K.cobaLagi(d.id, false), /belum disetujui/);
});

test("penerbit menolak isi yang berbeda dari yang disetujui, walau statusnya terjadwal", async () => {
  const ubah: [string, (id: string) => Promise<unknown>][] = [
    ["teks", (id) => q("update draf set teks = 'Sisipan' where id = $1", [id])],
    ["media", async (id) => q("insert into draf_media values ($1,$2,1)", [id, await media()])],
    ["tanpa persetujuan", (id) => q("update draf set persetujuan_id = null where id = $1", [id])],
    ["persetujuan batal", (id) => q("update persetujuan set batal_pada = now() where draf_id = $1", [id])],
  ];
  for (const [nama, f] of ubah) {
    const d = await disetujui(new Date());
    await f(d.id);
    m.atur(() => undefined);
    await putar();
    const l = await lihat(d.id);
    assert.equal(l.status, "gagal", nama);
    assert.match(l.kesalahan!, /disetujui/, nama);
    assert.equal(kirim(), 0, nama);
  }
});

test("persetujuan diperiksa lagi tepat sebelum perintah terbit", async () => {
  const d = await disetujui(new Date());
  // Isi berubah setelah wadah dibuat, sebelum perintah terbit.
  m.atur((c) => { if (c.p.fields?.includes("status")) return q("update draf set teks = 'Sisipan' where id = $1", [d.id]).then(() => ({ isi: { status: "FINISHED" } })); });
  await putar();
  assert.equal((await lihat(d.id)).status, "gagal");
  assert.equal(m.kirim("/threads_publish").length, 0);
});

test("kata terlarang menahan persetujuan, dan yang ditambahkan belakangan menahan penerbitan", async () => {
  const d = await draf("Kopi termurah");
  await assert.rejects(K.setujuiDraf(1, d.id, d.versi, null), /terlarang/);
  const e = await disetujui(new Date(), "Kopi enak");
  await q("update brand set kata_terlarang = '{enak}'");
  await putar();
  assert.match((await lihat(e.id)).kesalahan!, /terlarang/);
  assert.equal(kirim(), 0);
});

test("batas tiap platform", async () => {
  const tolak = async (p: Platform, teks: string, pola: RegExp, foto = false) => {
    const d = await draf(teks, p);
    if (foto) await K.ubahOlehAi(d.id, { media: [await media()] }, "Claude");
    await assert.rejects(K.setujuiDraf(1, d.id, (await lihat(d.id)).versi, null), pola);
  };
  await tolak("threads", "a".repeat(501), /501 karakter/);
  await tolak("instagram", "halo", /foto atau video/);
  await tolak("instagram", "a".repeat(2201), /2201 karakter/, true);
  await tolak("instagram", Array.from({ length: 31 }, (_, i) => `#t${i}`).join(" "), /30 hashtag/, true);
  const pas = await draf("a".repeat(500));
  await K.setujuiDraf(1, pas.id, pas.versi, null);
});

test("dua tab menyetujui: hanya yang sesuai isi terbaru yang berlaku", async () => {
  const d = await draf();
  await K.ubahOlehAi(d.id, { teks: "Versi baru" }, "Claude");
  await assert.rejects(K.setujuiDraf(1, d.id, d.versi, null), /baru saja berubah/);
  const l = await lihat(d.id);
  const h = await Promise.allSettled([K.setujuiDraf(1, d.id, l.versi, null), K.setujuiDraf(1, d.id, l.versi, null)]);
  assert.deepEqual(h.map((x) => x.status).sort(), ["fulfilled", "rejected"]);
  assert.equal((await q("select 1 from persetujuan where draf_id = $1", [d.id])).length, 1);
});

test("revisi, tolak, dan pulihkan", async () => {
  const d = await draf();
  await assert.rejects(K.mintaRevisi(1, d.id, d.versi, "  "), /diperbaiki/);
  await K.mintaRevisi(1, d.id, d.versi, "Terlalu kaku");
  assert.match((await alat("daftar_konten", { jumlah: 10 })).t, /Terlalu kaku/);
  assert.ok(!(await alat("ubah_draf", { draf_id: d.id, teks: "Lebih santai" })).salah);
  assert.equal((await lihat(d.id)).catatan_revisi, null, "kembali ke antrean setelah diperbaiki");
  const v = (await lihat(d.id)).versi;
  await K.tolakDraf(1, d.id, v);
  assert.ok((await alat("ubah_draf", { draf_id: d.id, teks: "Hidup lagi" })).salah);
  await assert.rejects(K.setujuiDraf(1, d.id, v, null), /sudah berubah/);
  await K.pulihkanDraf(1, d.id, v);
  assert.equal((await lihat(d.id)).status, "draf");
});

test("draf brand lain ditolak di setiap keputusan", async () => {
  const dua = await Br.buatBrand("Toko Dua");
  const d = await draf("Halo", "threads", dua);
  for (const f of [() => K.setujuiDraf(1, d.id, d.versi, null), () => K.mintaRevisi(1, d.id, d.versi, "x"), () => K.tolakDraf(1, d.id, d.versi)]) await assert.rejects(f(), /brand lain/);
  await K.setujuiDraf(dua, d.id, d.versi, null);
  assert.match((await alat("jadwalkan_konten", { brand_id: 1, draf_id: d.id, jadwal: "2099-01-01T09:00" })).t, /brand lain/);
  assert.match((await alat("jadwalkan_konten", { draf_id: d.id, jadwal: "2099-01-01T09:00" })).t, /beberapa brand/);
  assert.equal((await lihat(d.id)).status, "disetujui");
});

test("AI tanpa izin tidak bisa menjadwalkan, membatalkan, atau menerbitkan", async () => {
  const d = await disetujui();
  for (const [n, a] of [["jadwalkan_konten", { jadwal: "2099-01-01T09:00" }], ["batalkan_jadwal", {}], ["terbitkan_sekarang", {}], ["hapus_draf", {}], ["hapus_postingan", { konfirmasi: true }]] as const) {
    const r = await alat(n, { draf_id: d.id, ...a }, false);
    assert.ok(r.salah);
    assert.match(r.t, /belum diizinkan/);
  }
  assert.equal((await lihat(d.id)).status, "disetujui");
});

test("AI berizin mengatur jadwal konten yang disetujui, dan pelakunya tercatat", async () => {
  const d = await disetujui();
  assert.ok(!(await alat("jadwalkan_konten", { draf_id: d.id, jadwal: "2099-01-01T09:00" })).salah);
  assert.equal((await lihat(d.id)).status, "terjadwal");
  assert.ok(!(await alat("batalkan_jadwal", { draf_id: d.id })).salah);
  assert.equal((await lihat(d.id)).status, "disetujui");
  assert.ok(!(await alat("terbitkan_sekarang", { draf_id: d.id })).salah);
  await putar();
  assert.equal((await lihat(d.id)).status, "terbit");
  assert.equal(m.kirim("/threads_publish").length, 1);
  const r = await riwayat(d.id);
  assert.ok(r.includes("Pemilik: Disetujui") && r.includes("Claude: Diminta terbit sekarang") && r.includes("Sistem: Terbit"), r.join("\n"));
});

test("AI berizin tetap tidak bisa menerbitkan yang belum disetujui", async () => {
  const a = await draf();
  const tolak = await draf();
  await K.tolakDraf(1, tolak.id, tolak.versi);
  const ubah = await disetujui();
  await q("update draf set teks = 'Sisipan' where id = $1", [ubah.id]);
  for (const id of [a.id, tolak.id, ubah.id]) for (const n of ["terbitkan_sekarang", "jadwalkan_konten"]) {
    assert.match((await alat(n, { draf_id: id, jadwal: "2099-01-01T09:00" })).t, /belum disetujui/);
  }
  await putar(2);
  assert.equal(kirim(), 0);
});

test("hasil yang belum pasti hanya bisa diputuskan pemilik", async () => {
  const d = await disetujui();
  await q("update draf set status = 'gagal', kirim_mulai = now() where id = $1", [d.id]);
  for (const n of ["terbitkan_sekarang", "jadwalkan_konten"]) assert.match((await alat(n, { draf_id: d.id, jadwal: "2099-01-01T09:00" })).t, /belum pasti/);
});

async function terbit(platform: Platform = "threads") {
  const d = await draf("Halo", platform);
  if (platform === "instagram") await K.ubahOlehAi(d.id, { media: [await media()] }, "Claude");
  await K.setujuiDraf(1, d.id, (await lihat(d.id)).versi, null);
  await q("update draf set status = 'terbit', terbit_pada = now(), remote_id = 'pos1', permalink = 'https://contoh.test/p' where id = $1", [d.id]);
  return d.id;
}
const hapusApi = () => m.panggilan.filter((c) => c.metode === "DELETE");

test("AI menghapus draf: jadwal dan persetujuan batal, dan bisa dipulihkan", async () => {
  for (const d of [await draf(), await disetujui(), await disetujui(BESOK())]) {
    assert.ok(!(await alat("hapus_draf", { draf_id: d.id })).salah);
    const l = await lihat(d.id);
    assert.deepEqual([l.status, l.persetujuan_id, l.jadwal], ["ditolak", null, null]);
    assert.ok((await riwayat(d.id)).includes("Claude: Draf dihapus, bisa dipulihkan"));
    await K.pulihkanDraf(1, d.id, l.versi);
    assert.equal((await lihat(d.id)).status, "draf");
  }
  await putar(2);
  assert.equal(kirim(), 0);
  const dua = await Br.buatBrand("Toko Dua");
  const lain = await draf("Halo", "threads", dua);
  assert.match((await alat("hapus_draf", { brand_id: 1, draf_id: lain.id })).t, /brand lain/);
  assert.match((await alat("hapus_draf", { brand_id: 1, draf_id: await terbit() })).t, /sudah terbit/);
});

test("AI menghapus postingan hanya setelah konfirmasi, lewat API resmi", async () => {
  for (const p of ["threads", "facebook"] as const) {
    const id = await terbit(p);
    await q("insert into statistik (draf_id, hari, dilihat) values ($1, current_date, 5)", [id]);
    m.atur((c) => c.metode === "DELETE" ? { isi: { success: true } } : undefined);
    assert.match((await alat("hapus_postingan", { draf_id: id, konfirmasi: false })).t, /Belum dihapus[^]*contoh\.test/);
    assert.equal(hapusApi().length, 0);
    assert.equal((await lihat(id)).status, "terbit");
    const r = await alat("hapus_postingan", { draf_id: id, konfirmasi: true });
    assert.ok(!r.salah, r.t);
    assert.deepEqual(hapusApi().map((c) => c.jalur), ["/pos1"]);
    const [l] = await q<{ status: string; remote_id: string | null; terbit_pada: Date | null }>("select status, remote_id, terbit_pada from draf where id = $1", [id]);
    assert.deepEqual(l, { status: "ditolak", remote_id: null, terbit_pada: null });
    assert.equal((await q("select 1 from statistik where draf_id = $1", [id])).length, 0);
    assert.ok((await riwayat(id)).some((x) => /^Claude: Postingan di .* dihapus \(https/.test(x)));
    assert.match((await alat("hapus_postingan", { draf_id: id, konfirmasi: true })).t, /belum terbit/);
  }
});

test("postingan yang gagal atau tidak bisa dihapus tidak dicatat terhapus", async () => {
  const id = await terbit();
  const coba = async (b: object) => { m.atur((c) => c.metode === "DELETE" ? b : undefined); const r = await alat("hapus_postingan", { draf_id: id, konfirmasi: true }); assert.ok(r.salah); assert.equal((await lihat(id)).status, "terbit"); return r.t; };
  assert.match(await coba({ kode: 400, isi: { error: { code: 10, message: "izin" } } }), /Tidak terhapus[^]*threads_delete/);
  assert.match(await coba({ putus: true }), /Belum pasti/);
  assert.match(await coba({ isi: { success: false } }), /Belum pasti/);
  m.atur(() => undefined);
  assert.match((await alat("hapus_postingan", { draf_id: await terbit("instagram"), konfirmasi: true })).t, /Instagram tidak menyediakan/);
  await q("update draf set remote_id = null where id = $1", [id]);
  assert.match((await alat("hapus_postingan", { draf_id: id, konfirmasi: true })).t, /tidak diterbitkan lewat aplikasi/);
  assert.equal(hapusApi().length, 0);
});

test("MCP tidak punya jalan untuk menyetujui atau mengirim balasan", async () => {
  const s = buatServerMcp({ asisten: "claude", bolehJadwal: true }) as unknown as { _registeredTools: object };
  assert.deepEqual(Object.keys(s._registeredTools).sort(), ["ambil_konten", "ambil_profil_brand", "baca_percakapan", "batalkan_jadwal", "buat_gambar", "buat_konten",
    "daftar_brand", "daftar_ide", "daftar_konten", "daftar_media", "daftar_pesan", "hapus_draf", "hapus_postingan", "jadwalkan_konten", "lihat_statistik", "selesaikan_unggahan", "siapkan_balasan", "siapkan_unggahan", "simpan_ide", "terbitkan_sekarang", "ubah_draf", "unggah_dari_tautan"]);
  assert.doesNotMatch(await readFile("lib/mcp.ts", "utf8"), /setujuiDraf|simpanDraf|cobaLagi|tandaiTerbit|pindahJadwal|kirimBalasan/);
});

test("riwayat tetap ada setelah konten dan brand dihapus", async () => {
  const d = await disetujui(BESOK());
  await K.hapusKonten(d.konten_id);
  assert.ok((await riwayat(d.id)).includes("Pemilik: Dihapus"));
  const dua = await Br.buatBrand("Toko Dua");
  const e = await draf("Halo", "threads", dua);
  await K.setujuiDraf(dua, e.id, e.versi, null);
  await Br.hapusBrand(dua);
  assert.equal((await riwayat(e.id)).at(-1), "Pemilik: Dihapus bersama brand");
});

test("migrasi 007 mengembalikan yang terjadwal ke draf beserta usulan jadwalnya", async () => {
  await q("create schema uji_007");
  try {
    const { readdir } = await import("node:fs/promises");
    const sql = async (f: string) => `set local search_path to uji_007; ${await readFile(`migrations/${f}`, "utf8")}`;
    const semua = (await readdir("migrations")).filter((f) => f !== "003_bucket_media.sql").sort();
    for (const f of semua.filter((f) => f < "007")) await q(await sql(f));
    await q("insert into uji_007.konten (id, topik, sumber, brand_id) values ('00000000-0000-4000-8000-000000000001','Lama','claude',1)");
    await q("insert into uji_007.draf (konten_id, platform, teks, status, jadwal) values ('00000000-0000-4000-8000-000000000001','threads','a','terjadwal','2099-01-01'), ('00000000-0000-4000-8000-000000000001','facebook','b','terbit',null)");
    await q(await sql("007_persetujuan.sql"));
    const r = await q<Baris>("select status, jadwal, usulan_jadwal from uji_007.draf order by platform desc");
    assert.deepEqual(r.map((x) => x.status), ["draf", "terbit"]);
    assert.equal(r[0].jadwal, null);
    assert.equal(r[0].usulan_jadwal?.getUTCFullYear(), 2098 + (r[0].usulan_jadwal!.getUTCMonth() === 0 ? 1 : 0));
    assert.equal((await q("select 1 from uji_007.riwayat where pelaku = 'Sistem'")).length, 1);
  } finally { await q("drop schema uji_007 cascade"); }
});
