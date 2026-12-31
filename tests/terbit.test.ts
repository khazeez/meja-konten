import assert from "node:assert/strict";
import { after, beforeEach, test } from "node:test";
import type { Platform } from "@/lib/platform";
import { siapkan } from "./siap";

const { m, q, tutup } = await siapkan("uji_terbit");
const { sambungkan, semuaAkun, kredensial, rawatToken, simpanAplikasi, aplikasiMeta } = await import("@/lib/akun");
const K = await import("@/lib/konten");
const Br = await import("@/lib/brand");
const { buatServerMcp } = await import("@/lib/mcp");
const { prosesTerbit } = await import("@/lib/terbit");
const inbox = await import("@/lib/inbox");
after(tutup);

const akunBiasa = (c: { jalur: string }) =>
  c.jalur === "/me" ? { isi: { id: "9", user_id: "9", username: "toko", name: "Toko" } }
  : c.jalur === "/me/accounts" ? { isi: { data: [{ id: "9", name: "Toko", access_token: "token-halaman" }] } }
  : c.jalur === "/refresh_access_token" ? { isi: { access_token: "token-baru", expires_in: 5_184_000 } } : undefined;

beforeEach(async () => {
  await q("truncate konten, media, akun, percakapan cascade"); await q("delete from brand where id <> 1");
  m.atur(akunBiasa);
  for (const p of ["instagram", "facebook", "threads"] as const) await sambungkan(1, p, "token-awal");
  m.atur(() => undefined);
});

async function media(jenis = "gambar", brand = 1) {
  const b = Math.random().toString(36).slice(2);
  const [r] = await q<{ id: string }>("insert into media (berkas, nama_asli, jenis, ukuran, brand_id) values ($1,'a',$2,1,$3) returning id", [`${b}.jpg`, jenis, brand]);
  return r.id;
}
async function buat(platform: Platform, jumlahMedia = 0, teks = "Halo dunia") {
  const id = await K.buatKonten({ brand_id: 1, topik: "Uji", sumber: "manual" }, [{ platform, teks }]);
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
  assert.equal((await kredensial(1, "threads"))!.token, "token-baru");
  assert.equal((await kredensial(1, "facebook"))!.token, "token-halaman");
  await q("update akun set dicek_pada = now() - interval '2 days', kedaluwarsa = now() + interval '10 days'");
  m.atur((c) => c.jalur === "/refresh_access_token" ? { isi: { access_token: "token-ketiga", expires_in: 5_184_000 } } : undefined);
  await rawatToken();
  assert.equal((await kredensial(1, "instagram"))!.token, "token-ketiga");
  assert.ok((await semuaAkun(1)).every((x) => !x.kesalahan));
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
  await sambungkan(1, "facebook", "pendek");
  assert.equal(m.panggilan.find((c) => c.jalur === "/oauth/access_token")?.p.client_secret, "rahasia");
  assert.equal((await kredensial(1, "facebook"))?.token, "token-panjang");
  await q("delete from aplikasi_meta");
});

test("hapus konten menghapus semua versi, kecuali saat sedang dikirim", async () => {
  const id = await K.buatKonten({ brand_id: 1, topik: "Hapus aku", sumber: "manual" }, [{ platform: "threads", teks: "a" }, { platform: "facebook", teks: "b" }]);
  await q("update draf set status = 'memproses' where konten_id = $1 and platform = 'threads'", [id]);
  await assert.rejects(K.hapusKonten(id), /sedang dikirim/);
  assert.equal((await K.ambilKonten(id))?.draf.length, 2);
  await q("update draf set status = 'terjadwal', jadwal = now() + interval '1 day' where konten_id = $1", [id]);
  await K.hapusKonten(id);
  assert.equal(await K.ambilKonten(id), null);
});

test("draf yang belum disetujui tidak pernah terbit", async () => {
  await K.buatKonten({ brand_id: 1, topik: "x", sumber: "claude" }, [{ platform: "threads", teks: "x", usulan_jadwal: new Date(0) }]);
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
  assert.ok((await semuaAkun(1)).find((a) => a.platform === "threads")!.kesalahan);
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
  const id = await K.buatKonten({ brand_id: 1, topik: "x", sumber: "claude" }, [{ platform: "instagram", teks: "lama" }]);
  const d = (await K.ambilKonten(id))!.draf[0];
  await assert.rejects(K.simpanDraf(d.id, d.versi, { teks: "a", media: [] }, { jenis: "setujui", jadwal: null }), /foto atau video/);
  await K.ubahOlehAi(d.id, { teks: "baru" }, "Claude");
  await assert.rejects(K.simpanDraf(d.id, d.versi, { teks: "lama", media: [await media()] }, { jenis: "setujui", jadwal: null }), /berubah/);
  await K.simpanDraf(d.id, d.versi + 1, { teks: "ok", media: [await media()] }, { jenis: "setujui", jadwal: null });
  await assert.rejects(K.ubahOlehAi(d.id, { teks: "diam-diam" }, "Claude"), /berstatus draf/);
});

test("inbox: sinkron, rancangan, kirim, dan batas 24 jam", async () => {
  const waktu = new Date(Date.now() - 3_600_000).toISOString();
  m.atur((c) => {
    if (c.jalur === "/me/conversations") return { isi: { data: [{ id: "c1", updated_time: waktu, participants: { data: [{ id: "9", username: "toko" }, { id: "5", username: "budi" }] }, messages: { data: [{ id: "m1", created_time: waktu, from: { id: "5", username: "budi" }, message: "Buka jam berapa?" }] } }] } };
    if (c.jalur === "/me/messages") return { isi: { message_id: "m2", recipient_id: "5" } };
  });
  await inbox.sinkronInbox();
  const [p] = await inbox.daftarPercakapan(1);
  assert.deepEqual([p.peserta_nama, p.belum_dibaca], ["@budi", true]);
  await inbox.siapkanBalasan(p.id, "Jam 8");
  assert.equal(m.kirim("/messages").length, 0);
  await inbox.kirimBalasan(p.id, "Jam 8 pagi");
  assert.deepEqual(JSON.parse(m.kirim("/messages")[0].p.json), { recipient: { id: "5" }, message: { text: "Jam 8 pagi" } });
  await q("update pesan set waktu = now() - interval '25 hours'");
  await assert.rejects(inbox.kirimBalasan(p.id, "telat"), /24 jam/);
});

/** Menyambungkan akun lain yang berbeda dari milik brand pertama. */
async function brandKedua() {
  const id = await Br.buatBrand("Toko Dua");
  m.atur((c) => c.jalur === "/me" ? { isi: { id: "22", user_id: "22", username: "tokodua", name: "Toko Dua" } } : c.jalur === "/refresh_access_token" ? { isi: { access_token: "token-dua" } } : undefined);
  await sambungkan(id, "threads", "x");
  m.atur(() => undefined);
  return id;
}

test("tiap brand terbit dengan akunnya sendiri dan tidak melihat isi brand lain", async () => {
  const dua = await brandKedua();
  const a = await K.buatKonten({ brand_id: 1, topik: "Satu", sumber: "manual" }, [{ platform: "threads", teks: "a" }]);
  const b = await K.buatKonten({ brand_id: dua, topik: "Dua", sumber: "manual" }, [{ platform: "threads", teks: "b" }]);
  assert.deepEqual((await K.daftarDraf(1, null)).map((d) => d.topik), ["Satu"]);
  assert.deepEqual((await K.daftarDraf(dua, null)).map((d) => d.topik), ["Dua"]);
  for (const id of [a, b]) { const d = (await K.ambilKonten(id))!.draf[0]; await K.simpanDraf(d.id, d.versi, { teks: d.teks, media: [] }, { jenis: "setujui", jadwal: new Date() }); }
  await putar();
  const token = Object.fromEntries(m.kirim("/threads").map((c) => [c.p.text, c.p.access_token]));
  assert.deepEqual(token, { a: "token-baru", b: "token-dua" });
});

test("token mati di satu brand tidak menandai brand lain", async () => {
  const dua = await brandKedua();
  m.atur((c) => (c.metode === "POST" ? { kode: 401, isi: { error: { code: 190, message: "habis" } } } : undefined));
  await buat("threads");
  await putar(2);
  assert.ok((await semuaAkun(1)).find((a) => a.platform === "threads")!.kesalahan);
  assert.equal((await semuaAkun(dua))[0].kesalahan, null);
  assert.deepEqual((await Br.daftarBrand()).map((b) => b.perlu), [2, 0]);
});

test("satu akun hanya untuk satu brand, dan media tidak bisa dipakai lintas brand", async () => {
  const dua = await Br.buatBrand("Toko Dua");
  await assert.rejects(Br.buatBrand(" toko dua "), /Sudah ada/);
  await assert.rejects(Br.buatBrand(" "), /kosong/);
  m.atur(akunBiasa);
  await assert.rejects(sambungkan(dua, "threads", "x"), /sudah tersambung ke brand/);
  const d = (await K.ambilKonten(await K.buatKonten({ brand_id: dua, topik: "x", sumber: "manual" }, [{ platform: "threads", teks: "x" }])))!.draf[0];
  await assert.rejects(K.ubahOlehAi(d.id, { media: [await media("gambar", 1)] }, "Claude"), /brand lain/);
  await K.ubahOlehAi(d.id, { media: [await media("gambar", dua)] }, "Claude");
  await assert.rejects(K.buatKonten({ brand_id: 999999, topik: "x", sumber: "manual" }, [{ platform: "threads", teks: "x" }]), /tidak ditemukan/);
});

test("hapus brand hanya menghapus isinya sendiri", async () => {
  const dua = await brandKedua();
  const tetap = await K.buatKonten({ brand_id: 1, topik: "Tetap", sumber: "manual" }, [{ platform: "threads", teks: "a" }]);
  const k = await K.buatKonten({ brand_id: dua, topik: "Hilang", sumber: "manual" }, [{ platform: "threads", teks: "b" }]);
  const d = (await K.ambilKonten(k))!.draf[0];
  await K.ubahOlehAi(d.id, { media: [await media("gambar", dua)] }, "Claude");
  await q("update draf set status = 'memproses' where id = $1", [d.id]);
  await assert.rejects(Br.hapusBrand(dua), /sedang dikirim/);
  await q("update draf set status = 'draf' where id = $1", [d.id]);
  await Br.hapusBrand(dua);
  assert.ok(await K.ambilKonten(tetap));
  assert.equal(await K.ambilKonten(k), null);
  assert.equal((await semuaAkun(1)).length, 3);
  await assert.rejects(Br.hapusBrand(1), /satu-satunya/);
});

test("AI harus menyebut brand bila ada beberapa", async () => {
  const alat = (nama: string, a: object) => {
    const s = buatServerMcp({ asisten: "claude", bolehJadwal: false }) as unknown as { _registeredTools: Record<string, { handler: (a: object) => Promise<{ isError?: boolean; content: { text: string }[] }> }> };
    return s._registeredTools[nama].handler(a);
  };
  const isi = { topik: "x", draf: [{ platform: "threads", teks: "murah" }] };
  assert.ok(!(await alat("buat_konten", isi)).isError);
  const dua = await Br.buatBrand("Toko Dua");
  await Br.simpanBrand(dua, { nama: "Toko Dua", gaya_bahasa: "", audiens: "", catatan: "", kata_terlarang: ["murah"], contoh_caption: [] });
  const tanya = await alat("buat_konten", isi);
  assert.ok(tanya.isError);
  assert.match(tanya.content[0].text, /Toko Dua/);
  assert.match((await alat("buat_konten", { ...isi, brand_id: dua })).content[0].text, /terlarang/);
  assert.equal((await K.daftarDraf(dua, null)).length, 0);
  const d = (await K.ambilKonten(await K.buatKonten({ brand_id: dua, topik: "x", sumber: "claude" }, [{ platform: "threads", teks: "x" }])))!.draf[0];
  assert.match((await alat("ubah_draf", { draf_id: d.id, teks: "murah" })).content[0].text, /terlarang/);
});
