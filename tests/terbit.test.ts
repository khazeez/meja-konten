import assert from "node:assert/strict";
import { after, beforeEach, test } from "node:test";
import type { Platform } from "@/lib/platform";
import { siapkan } from "./siap";

const { m, q, tutup } = await siapkan("uji_terbit");
const { sambungkan, semuaAkun, kredensial, rawatToken, simpanAplikasi, aplikasiMeta } = await import("@/lib/akun");
const K = await import("@/lib/konten");
const { prosesTerbit } = await import("@/lib/terbit");
const inbox = await import("@/lib/inbox");
after(tutup);

const akunBiasa = (c: { jalur: string }) =>
  c.jalur === "/me" ? { isi: { id: "9", user_id: "9", username: "toko", name: "Toko" } }
  : c.jalur === "/me/accounts" ? { isi: { data: [{ id: "9", name: "Toko", access_token: "token-halaman" }] } }
  : c.jalur === "/refresh_access_token" ? { isi: { access_token: "token-baru", expires_in: 5_184_000 } } : undefined;

beforeEach(async () => {
  await q("truncate konten, media, akun, percakapan cascade");
  m.atur(akunBiasa);
  for (const p of ["instagram", "facebook", "threads"] as const) await sambungkan(p, "token-awal");
  m.atur(() => undefined);
});

async function media(jenis = "gambar") {
  const b = Math.random().toString(36).slice(2);
  const [r] = await q<{ id: string }>("insert into media (berkas, nama_asli, jenis, ukuran) values ($1,'a',$2,1) returning id", [`${b}.jpg`, jenis]);
  return r.id;
}
async function buat(platform: Platform, jumlahMedia = 0, teks = "Halo dunia") {
  const id = await K.buatKonten({ topik: "Uji", sumber: "manual" }, [{ platform, teks }]);
  const d = (await K.ambilKonten(id))!.draf[0];
  await K.simpanDraf(d.id, d.versi, { teks, media: await Promise.all(Array.from({ length: jumlahMedia }, () => media())) }, { jenis: "setujui", jadwal: new Date() });
  return d.id;
}
const lihat = async (id: string) => (await q<{ status: string; kesalahan: string; kirim_mulai: Date; remote_id: string; jadwal: Date }>("select * from draf where id = $1", [id]))[0];
/** Menjalankan penjadwal sampai tuntas, seolah waktu tunggu sudah lewat. */
async function putar(kali = 12) {
  for (let i = 0; i < kali; i++) { await q("update draf set coba_lagi_pada = null"); await prosesTerbit(); }
}

test("token tersimpan terenkripsi dan diperpanjang", async () => {
  const [a] = await q<{ token_enc: string }>("select token_enc from akun where platform = 'threads'");
  assert.ok(!a.token_enc.includes("token"));
  assert.equal((await kredensial("threads"))!.token, "token-baru");
  assert.equal((await kredensial("facebook"))!.token, "token-halaman");
  await q("update akun set dicek_pada = now() - interval '2 days', kedaluwarsa = now() + interval '10 days'");
  m.atur((c) => c.jalur === "/refresh_access_token" ? { isi: { access_token: "token-ketiga", expires_in: 5_184_000 } } : undefined);
  await rawatToken();
  assert.equal((await kredensial("instagram"))!.token, "token-ketiga");
  assert.ok((await semuaAkun()).every((x) => !x.kesalahan));
});

test("App ID dan Secret disimpan dari Pengaturan, lalu dipakai menukar token Facebook", async () => {
  await assert.rejects(simpanAplikasi("abc", "rahasia"), /angka/);
  m.atur(() => ({ kode: 400, isi: { error: { code: 190, message: "Invalid" } } }));
  await assert.rejects(simpanAplikasi("123456", "salah"), /menolak App ID/);
  assert.equal(await aplikasiMeta(), null);
  m.atur((c) => c.jalur === "/123456" ? { isi: { name: "Kopi App" } }
    : c.jalur === "/oauth/access_token" ? { isi: { access_token: "panjang" } }
    : c.jalur === "/me/accounts" ? { isi: { data: [{ id: "9", name: "Kopi", access_token: "token-" + c.p.access_token }] } } : undefined);
  assert.deepEqual(await simpanAplikasi(" 123456 ", "rahasia"), { app_id: "123456", nama: "Kopi App" });
  const [r] = await q<{ secret_enc: string }>("select secret_enc from aplikasi_meta");
  assert.ok(!r.secret_enc.includes("rahasia"));
  await sambungkan("facebook", "pendek");
  assert.equal(m.panggilan.find((c) => c.jalur === "/oauth/access_token")?.p.client_secret, "rahasia");
  assert.equal((await kredensial("facebook"))?.token, "token-panjang");
  await q("delete from aplikasi_meta");
});

test("hapus konten menghapus semua versi, kecuali saat sedang dikirim", async () => {
  const id = await K.buatKonten({ topik: "Hapus aku", sumber: "manual" }, [{ platform: "threads", teks: "a" }, { platform: "facebook", teks: "b" }]);
  await q("update draf set status = 'memproses' where konten_id = $1 and platform = 'threads'", [id]);
  await assert.rejects(K.hapusKonten(id), /sedang dikirim/);
  assert.equal((await K.ambilKonten(id))?.draf.length, 2);
  await q("update draf set status = 'terjadwal', jadwal = now() + interval '1 day' where konten_id = $1", [id]);
  await K.hapusKonten(id);
  assert.equal(await K.ambilKonten(id), null);
});

test("draf yang belum disetujui tidak pernah terbit", async () => {
  await K.buatKonten({ topik: "x", sumber: "claude" }, [{ platform: "threads", teks: "x", usulan_jadwal: new Date(0) }]);
  await putar(3);
  assert.equal(m.panggilan.length, 0);
});

test("setiap platform terbit tepat sekali", async () => {
  for (const [p, n, akhir] of [["instagram", 1, "/media_publish"], ["instagram", 3, "/media_publish"], ["threads", 0, "/threads_publish"], ["threads", 2, "/threads_publish"], ["facebook", 0, "/feed"], ["facebook", 1, "/photos"], ["facebook", 3, "/feed"]] as const) {
    m.atur(() => undefined);
    const id = await buat(p, n);
    await putar();
    assert.equal((await lihat(id)).status, "terbit", `${p} ${n}`);
    assert.equal(m.kirim(akhir).length, 1, `${p} ${n}`);
  }
});

test("carousel Instagram: anak dulu, lalu induk dengan caption", async () => {
  await buat("instagram", 2);
  await putar();
  const c = m.kirim("/media");
  assert.equal(c.length, 3);
  assert.equal(c[0].p.is_carousel_item, "true");
  assert.equal(c[2].p.media_type, "CAROUSEL");
  assert.equal(c[2].p.children.split(",").length, 2);
  assert.equal(c[2].p.caption, "Halo dunia");
});

test("jawaban terputus tetapi sudah terbit: tidak dikirim ulang", async () => {
  let sudah = false;
  m.atur((c) => {
    if (c.jalur.endsWith("_publish")) { sudah = true; return { putus: true }; }
    if (c.p.fields?.includes("status")) return { isi: { status: sudah ? "PUBLISHED" : "FINISHED" } };
  });
  const id = await buat("threads");
  await putar();
  assert.equal((await lihat(id)).status, "terbit");
  assert.equal(m.kirim("/threads_publish").length, 1);
});

test("jawaban terputus dan belum terbit: dikirim ulang", async () => {
  let n = 0;
  m.atur((c) => (c.jalur.endsWith("_publish") && n++ === 0 ? { putus: true } : undefined));
  const id = await buat("threads");
  await putar();
  assert.equal((await lihat(id)).status, "terbit");
  assert.equal(m.kirim("/threads_publish").length, 2);
});

test("Facebook terputus: postingan ditemukan di feed, tidak ganda", async () => {
  m.atur((c) => {
    if (c.jalur !== "/9/feed") return;
    return c.metode === "POST" ? { putus: true } : { isi: { data: [{ id: "9_1", message: "Halo  dunia", created_time: "" }] } };
  });
  const id = await buat("facebook");
  await putar();
  const d = await lihat(id);
  assert.deepEqual([d.status, d.remote_id], ["terbit", "9_1"]);
  assert.equal(m.kirim("/feed").length, 1);
});

test("Facebook tanpa teks terputus: berhenti dan minta dicek, lalu bisa dipulihkan", async () => {
  m.atur((c) => (c.metode === "POST" && c.jalur === "/9/photos" ? { putus: true } : undefined));
  const id = await buat("facebook", 1, "");
  await putar();
  const d = await lihat(id);
  assert.equal(d.status, "gagal");
  assert.ok(d.kirim_mulai);
  assert.equal(m.kirim("/photos").length, 1);
  await assert.rejects(K.kembalikanKeDraf(id, false), /sudah terbit/);
  m.atur(() => undefined);
  await K.cobaLagi(id, true);
  await putar(3);
  assert.equal((await lihat(id)).status, "terbit");
});

test("penolakan tetap langsung gagal, gangguan sementara dibatasi", async () => {
  m.atur((c) => (c.metode === "POST" ? { kode: 400, isi: { error: { code: 100, message: "buruk" } } } : undefined));
  let id = await buat("threads");
  await putar();
  assert.equal((await lihat(id)).status, "gagal");
  assert.equal(m.kirim("/threads").length, 1);
  m.atur((c) => (c.metode === "POST" ? { kode: 400, isi: { error: { code: 4, message: "batas" } } } : undefined));
  id = await buat("threads");
  await putar();
  assert.match((await lihat(id)).kesalahan, /Batas pemakaian/);
  assert.equal(m.kirim("/threads").length, 4);
});

test("token mati menandai akun", async () => {
  m.atur((c) => (c.metode === "POST" ? { kode: 401, isi: { error: { code: 190, message: "habis" } } } : undefined));
  await buat("threads");
  await putar(2);
  assert.ok((await semuaAkun()).find((a) => a.platform === "threads")!.kesalahan);
});

test("tanpa akun menjadi pengingat manual; jadwal lama tidak diterbitkan mendadak", async () => {
  await q("delete from akun where platform = 'threads'");
  const a = await buat("threads");
  await putar(2);
  assert.equal((await lihat(a)).status, "disetujui");
  const b = await buat("facebook");
  await q("update draf set jadwal = now() - interval '7 hours' where id = $1", [b]);
  await putar(2);
  assert.match((await lihat(b)).kesalahan, /terlewat/);
  assert.equal(m.kirim("/feed").length, 0);
});

test("dua penjadwal bersamaan tidak mengirim ganda", async () => {
  await buat("facebook");
  await Promise.all([prosesTerbit(), prosesTerbit(), prosesTerbit()]);
  assert.equal(m.kirim("/feed").length, 1);
});

test("persetujuan ditolak bila draf berubah atau tidak layak", async () => {
  const id = await K.buatKonten({ topik: "x", sumber: "claude" }, [{ platform: "instagram", teks: "lama" }]);
  const d = (await K.ambilKonten(id))!.draf[0];
  await assert.rejects(K.simpanDraf(d.id, d.versi, { teks: "a", media: [] }, { jenis: "setujui", jadwal: null }), /foto atau video/);
  await K.ubahOlehClaude(d.id, { teks: "baru" });
  await assert.rejects(K.simpanDraf(d.id, d.versi, { teks: "lama", media: [await media()] }, { jenis: "setujui", jadwal: null }), /berubah/);
  await K.simpanDraf(d.id, d.versi + 1, { teks: "ok", media: [await media()] }, { jenis: "setujui", jadwal: null });
  await assert.rejects(K.ubahOlehClaude(d.id, { teks: "diam-diam" }), /berstatus draf/);
});

test("inbox: sinkron, rancangan, kirim, dan batas 24 jam", async () => {
  const waktu = new Date(Date.now() - 3_600_000).toISOString();
  m.atur((c) => {
    if (c.jalur === "/me/conversations") return { isi: { data: [{ id: "c1", updated_time: waktu, participants: { data: [{ id: "9", username: "toko" }, { id: "5", username: "budi" }] }, messages: { data: [{ id: "m1", created_time: waktu, from: { id: "5", username: "budi" }, message: "Buka jam berapa?" }] } }] } };
    if (c.jalur === "/me/messages") return { isi: { message_id: "m2", recipient_id: "5" } };
  });
  await inbox.sinkronInbox();
  const [p] = await inbox.daftarPercakapan();
  assert.deepEqual([p.peserta_nama, p.belum_dibaca], ["@budi", true]);
  await inbox.siapkanBalasan(p.id, "Jam 8");
  assert.equal(m.kirim("/messages").length, 0);
  await inbox.kirimBalasan(p.id, "Jam 8 pagi");
  assert.deepEqual(JSON.parse(m.kirim("/messages")[0].p.json), { recipient: { id: "5" }, message: { text: "Jam 8 pagi" } });
  await q("update pesan set waktu = now() - interval '25 hours'");
  await assert.rejects(inbox.kirimBalasan(p.id, "telat"), /24 jam/);
});
