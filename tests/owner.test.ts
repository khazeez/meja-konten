import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { siapkan } from "./siap";

let s: Awaited<ReturnType<typeof siapkan>>;
let O: typeof import("@/lib/owner");
before(async () => { s = await siapkan("uji_owner"); O = await import("@/lib/owner"); });
after(() => s.tutup());

test("sebelum ada username, login tidak terkunci", async () => {
  assert.equal(await O.cariOwner("apa saja"), null);
});
test("dua orang dikenali masing-masing, yang lain ditolak", async () => {
  const sari = await O.simpanOwner(null, { nama: " Sari ", username: " Sari.K " });
  await s.q("insert into owner (nama, username) values ('Budi', 'budi')");
  assert.deepEqual(await O.cariOwner("SARI.k "), { id: sari, nama: "Sari", username: "sari.k" });
  assert.equal((await O.cariOwner("budi"))?.nama, "Budi");
  for (const salah of ["", "sari", "sari.kk"]) assert.equal(await O.cariOwner(salah), undefined);
});
test("username kembar, tidak sah, atau nama kosong ditolak", async () => {
  const { id } = (await O.cariOwner("sari.k"))!;
  await assert.rejects(O.simpanOwner(id, { nama: "Sari", username: "budi" }), /sudah dipakai/);
  await assert.rejects(O.simpanOwner(null, { nama: "Lain", username: "lain" }), /masuk lagi/);
  for (const username of ["", "ab", "ada spasi", "a".repeat(31), "a@b.co"]) await assert.rejects(O.simpanOwner(id, { nama: "Sari", username }), /Username 3/);
  await assert.rejects(O.simpanOwner(id, { nama: " ", username: "sari" }), /Isi nama/);
  assert.equal((await O.cariOwner("sari.k"))?.id, id);
});
test("riwayat mencatat nama orang yang login", async () => {
  const K = await import("@/lib/konten");
  const buat = () => K.buatKonten({ brand_id: 1, topik: "Uji", tujuan: "", catatan: "", sumber: "manual" }, [{ platform: "threads", teks: "Halo" }]);
  const a = await O.sebagai("Budi", buat); const b = await buat();
  const siapa = async (id: string) => (await s.q<{ pelaku: string }>("select r.pelaku from riwayat r join draf d on d.id = r.draf_id where d.konten_id = $1", [id])).map((r) => r.pelaku);
  assert.deepEqual([await siapa(a), await siapa(b)], [["Budi"], ["Pemilik"]]);
});
