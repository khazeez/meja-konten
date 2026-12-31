import assert from "node:assert/strict";
import { after, beforeEach, test } from "node:test";
import type { Platform } from "@/lib/platform";
import { siapkan } from "./siap";

const { m, q, tutup } = await siapkan("uji_statistik");
const { sambungkan } = await import("@/lib/akun");
const { skala } = await import("@/lib/angka");
const S = await import("@/lib/statistik");
const { buatServerMcp } = await import("@/lib/mcp");
const { geserHari, tanggalWib } = await import("@/lib/waktu");
after(tutup);

const sambung = async (p: Platform) => {
  m.atur((c) => c.jalur === "/me" ? { isi: { id: "9", user_id: "9", username: "toko" } }
    : c.jalur === "/me/accounts" ? { isi: { data: [{ id: "9", name: "Toko", access_token: "t" }] } } : c.jalur === "/refresh_access_token" ? { isi: { access_token: "t", expires_in: 5_184_000 } } : undefined);
  await sambungkan(1, p, "t");
  m.atur(() => undefined);
};
beforeEach(async () => {
  await q("truncate konten, media, akun, riwayat cascade");
  for (const p of ["instagram", "facebook", "threads"] as const) await sambung(p);
});
async function terbit(platform: Platform, remote: string | null, jamLalu = 1) {
  const [k] = await q<{ id: string }>("insert into konten (topik, sumber, brand_id) values ($1, 'claude', 1) returning id", [remote ?? "manual"]);
  return (await q<{ id: string }>(`insert into draf (konten_id, platform, teks, status, remote_id, terbit_pada)
    values ($1,$2,'a','terbit',$3, now() - $4 * interval '1 hour') returning id`, [k.id, platform, remote, jamLalu]))[0].id;
}
const isi = (o: Record<string, number>) => ({ isi: { data: Object.entries(o).map(([name, value]) => ({ name, period: "lifetime", values: [{ value }] })) } });
const tolak = (code: number) => ({ kode: 400, isi: { error: { code, message: "ditolak" } } });
const baris = (id: string) => q<Record<string, string | null>>("select dilihat, jangkauan, suka, komentar, dibagikan, disimpan from statistik where draf_id = $1", [id]);
const akun = async (p: Platform) => (await q<{ kesalahan: string | null; statistik_kesalahan: string | null; jeda: boolean }>("select kesalahan, statistik_kesalahan, statistik_jeda > now() jeda from akun where platform = $1", [p]))[0];

test("angka tiap platform dipetakan, dan yang tidak ada tetap kosong", async () => {
  const [i, t, f] = [await terbit("instagram", "ig1"), await terbit("threads", "th1"), await terbit("facebook", "9_1")];
  m.atur((c) => c.jalur === "/ig1/insights" ? isi({ views: 100, reach: 80, likes: 7, comments: 2, shares: 1, saved: 3 })
    : c.jalur === "/th1/insights" ? isi({ views: 50, likes: 4, replies: 1, reposts: 2, quotes: 1, shares: 3 })
    : c.jalur === "/9_1/insights" ? isi({ post_media_view: 30 })
    : c.jalur === "/9_1" ? { isi: { id: "9_1", reactions: { data: [], summary: { total_count: 5 } }, comments: { data: [], summary: { total_count: 0 } } } } : undefined);
  await S.sinkronStatistik();
  assert.deepEqual(await baris(i), [{ dilihat: "100", jangkauan: "80", suka: "7", komentar: "2", dibagikan: "1", disimpan: "3" }]);
  assert.deepEqual(await baris(t), [{ dilihat: "50", jangkauan: null, suka: "4", komentar: "1", dibagikan: "6", disimpan: null }]);
  assert.deepEqual(await baris(f), [{ dilihat: "30", jangkauan: null, suka: "5", komentar: "0", dibagikan: "0", disimpan: null }]);
  const n = m.panggilan.length;
  await S.sinkronStatistik();
  assert.equal(m.panggilan.length, n, "belum waktunya dibaca lagi");
});

test("metrik yang tidak berlaku dilewati tanpa membuang yang lain", async () => {
  const id = await terbit("instagram", "ig1");
  m.atur((c) => c.p.metric?.includes("reach") ? tolak(100) : c.p.metric === "views" ? isi({ views: 9 }) : c.p.metric ? isi({}) : undefined);
  await S.sinkronStatistik();
  assert.deepEqual((await baris(id))[0], { dilihat: "9", jangkauan: null, suka: null, komentar: null, dibagikan: null, disimpan: null });
  assert.equal((await akun("instagram")).statistik_kesalahan, null);
});

test("izin kurang menunda akun itu saja, tidak menghentikan penerbitan, dan pulih setelah disambungkan ulang", async () => {
  await terbit("instagram", "ig1"); await terbit("instagram", "ig2");
  const t = await terbit("threads", "th1");
  m.atur((c) => c.jalur.startsWith("/ig") ? tolak(10) : isi({ views: 1 }));
  await S.sinkronStatistik();
  assert.equal(m.panggilan.filter((c) => c.jalur.startsWith("/ig")).length, 1);
  assert.equal((await baris(t)).length, 1);
  const a = await akun("instagram");
  assert.equal(a.kesalahan, null); assert.match(a.statistik_kesalahan!, /Izin/); assert.equal(a.jeda, true);
  await sambung("instagram");
  m.atur(() => isi({ views: 5 }));
  await S.sinkronStatistik();
  assert.equal(m.panggilan.length, 2);
  assert.equal((await akun("instagram")).statistik_kesalahan, null);
});

test("Facebook tanpa read_insights tetap menampilkan suka", async () => {
  const id = await terbit("facebook", "9_1");
  m.atur((c) => c.jalur.endsWith("/insights") ? tolak(200) : { isi: { reactions: { summary: { total_count: 4 } } } });
  await S.sinkronStatistik();
  const [b] = await baris(id);
  assert.equal(b.suka, "4"); assert.equal(b.dilihat, null);
  assert.match((await akun("facebook")).statistik_kesalahan!, /Izin/);
});

test("gangguan sementara dicoba lagi tanpa peringatan, postingan terhapus tidak menahan yang lain", async () => {
  await terbit("threads", "th1");
  m.atur(() => ({ kode: 500, isi: { error: { code: 2, message: "x" } } }));
  await S.sinkronStatistik();
  assert.deepEqual(await akun("threads"), { kesalahan: null, statistik_kesalahan: null, jeda: true });
  const [hapus, ada] = [await terbit("instagram", "igx"), await terbit("instagram", "ig2", 3)];
  m.atur((c) => c.jalur.startsWith("/igx") ? tolak(100) : isi({ views: 3 }));
  await S.sinkronStatistik();
  assert.equal((await baris(hapus)).length, 0); assert.equal((await baris(ada)).length, 1);
});

test("yang manual dan lebih dari 90 hari tidak diminta ke Meta", async () => {
  await terbit("threads", null); await terbit("threads", "lama", 91 * 24);
  await S.sinkronStatistik();
  assert.equal(m.panggilan.length, 0);
});

test("ringkasan menjumlahkan angka terakhir, dan grafik berjumlah sama", async () => {
  const [a, b] = [await terbit("threads", "a", 50), await terbit("instagram", "b", 50)];
  await terbit("threads", null); await terbit("threads", "lama", 24 * 20);
  const h = tanggalWib(new Date());
  for (const [id, hari, v, suka] of [[a, -2, 10, 1], [a, 0, 25, null], [b, -1, 100, 4]] as const)
    await q("insert into statistik (draf_id, hari, dilihat, suka) values ($1,$2,$3,$4)", [id, geserHari(h, hari), v, suka]);
  for (const r of S.RENTANG) {
    const s = await S.ringkasStatistik(1, r);
    assert.deepEqual(s.total, { dilihat: 125, suka: 5, komentar: null, dibagikan: null });
    assert.equal(s.grafik.reduce((x, g) => x + g.nilai, 0), 125);
    assert.equal(s.grafik.length, { 7: 7, 30: 30, 90: 13 }[r]);
    assert.equal(s.pos[0].draf_id, b); assert.equal(s.manual, 1); assert.equal(s.terukur, 2);
    assert.equal(s.pos.length, r === 7 ? 3 : 4);
  }
  assert.deepEqual((await S.ringkasStatistik(1, 7)).grafik.slice(-3).map((g) => g.nilai), [10, 100, 15]);
  const srv = buatServerMcp({ asisten: "claude", bolehJadwal: false }) as unknown as { _registeredTools: Record<string, { handler: (a: object) => Promise<{ content: { text: string }[] }> }> };
  const j = JSON.parse((await srv._registeredTools.lihat_statistik.handler({ hari: 7 })).content[0].text);
  assert.equal(j.total.dilihat, 125); assert.equal(j.konten.length, 2); assert.equal(j.posting_manual_tidak_terukur, 1);
});

test("skala grafik memakai angka bulat", () => {
  assert.deepEqual(skala(0), [0, 1]); assert.deepEqual(skala(3), [0, 1, 2, 3]); assert.deepEqual(skala(125), [0, 50, 100, 150]);
});
