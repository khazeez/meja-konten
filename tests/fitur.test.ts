import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { after, beforeEach, test } from "node:test";
import { crc32 } from "node:zlib";
import sharp from "sharp";
import { siapkan } from "./siap";

type Panggilan = { metode: string; isi: { text?: string; chat_id?: number } };
const tg = { panggilan: [] as Panggilan[], jawab: (_: Panggilan): unknown => undefined };
const server = createServer(async (req, res) => {
  let s = ""; for await (const b of req) s += b;
  const c = { metode: req.url!.split("/").at(-1)!, isi: JSON.parse(s || "{}") };
  tg.panggilan.push(c);
  const r = (tg.jawab(c) ?? { ok: true, result: c.metode === "getMe" ? { username: "meja_bot" } : {} }) as { error_code?: number };
  res.writeHead(r.error_code ?? 200, { "content-type": "application/json" }).end(JSON.stringify(r));
});
await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
process.env.TELEGRAM_BASE = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

const { q, tutup } = await siapkan("uji_fitur");
const T = await import("@/lib/telegram");
const K = await import("@/lib/konten");
const I = await import("@/lib/ide");
const G = await import("@/lib/gambar");
const M = await import("@/lib/media");
const C = await import("@/lib/cadangan");
const Br = await import("@/lib/brand");
const { buatServerMcp } = await import("@/lib/mcp");
after(async () => { server.closeAllConnections(); server.close(); await tutup(); });

const TOKEN = `12345678:${"a".repeat(35)}`;
let sari = 0;
beforeEach(async () => {
  await q("truncate konten, media, riwayat, ide, telegram, telegram_chat, pemberitahuan, owner cascade");
  sari = (await q<{ id: number }>("insert into owner (nama, username) values ('Sari', 'sari') returning id"))[0].id;
  tg.panggilan = []; tg.jawab = () => undefined;
});
const alat = async (nama: string, a: object) => {
  const s = buatServerMcp({ asisten: "claude", bolehJadwal: false }) as unknown as { _registeredTools: Record<string, { handler: (a: object) => Promise<{ isError?: boolean; content: { type: string; text: string; data?: string }[] }> }> };
  return s._registeredTools[nama].handler(a);
};
const buat = async (sumber: "claude" | "manual" = "claude", topik = "Es kopi", teks = "Halo") => (await K.ambilKonten(await K.buatKonten({ brand_id: 1, topik, sumber }, [{ platform: "threads", teks }])))!.draf[0];
const sambung = async () => {
  await T.simpanBot(TOKEN);
  const kode = new URL((await T.statusTelegram(sari))!.tautan!).searchParams.get("start");
  tg.jawab = (c) => c.metode === "getUpdates" ? { ok: true, result: [{ message: { text: `/start ${kode}`, chat: { id: 77, type: "private" } } }] } : undefined;
  await T.hubungkanChat(sari);
  tg.jawab = () => undefined; tg.panggilan = [];
};
const pesan = () => tg.panggilan.filter((c) => c.metode === "sendMessage").map((c) => c.isi.text!);
const lama = () => q("update draf set diubah_pada = now() - interval '5 minutes'");

test("bot disimpan terenkripsi, dan chat orang lain tidak bisa ikut tersambung", async () => {
  await assert.rejects(T.simpanBot("ngawur"), /bentuknya/);
  await T.simpanBot(TOKEN);
  const [{ token_enc }] = await q<{ token_enc: string }>("select token_enc from telegram");
  assert.ok(!token_enc.includes("aaaa"));
  tg.jawab = (c) => c.metode === "getUpdates" ? { ok: true, result: [{ message: { text: "/start tebakan", chat: { id: 5, type: "private" } } }, { message: { text: "/start", chat: { id: 6, type: "private" } } }] } : undefined;
  await assert.rejects(T.hubungkanChat(sari), /Belum ada pesan/);
  assert.equal((await q("select 1 from telegram_chat")).length, 0);
  tg.jawab = () => ({ ok: false, error_code: 401, description: "Unauthorized" });
  await assert.rejects(T.simpanBot(TOKEN), /tidak mengenali/);
});

test("pengingat dikirim sekali untuk draf AI, waktunya posting, dan gagal", async () => {
  await sambung();
  const a = await buat(); await buat("manual", "Tulisan sendiri"); await buat("claude", "Kosong", "");
  await T.kirimPengingat();
  assert.equal(pesan().length, 0, "draf yang baru saja diubah ditunggu dulu");
  await lama();
  await Promise.all([T.kirimPengingat(), T.kirimPengingat()]);
  assert.equal(pesan().length, 1);
  assert.match(pesan()[0], /^1 draf menunggu[^]*Es kopi \(Threads[^]*\/persetujuan$/);
  await K.mintaRevisi(1, a.id, a.versi, "Lebih pendek"); await lama(); await T.kirimPengingat();
  assert.equal(pesan().length, 1);
  await K.ubahOlehAi(a.id, { teks: "Pendek" }, "Claude"); await lama(); await T.kirimPengingat();
  assert.equal(pesan().length, 2, "setelah direvisi, diingatkan lagi");
  await q("update draf set status = 'disetujui', jadwal = now() - interval '1 minute' where id = $1", [a.id]); await T.kirimPengingat(); await T.kirimPengingat();
  assert.match(pesan()[2], /Waktunya posting/);
  await q("update draf set status = 'gagal', kesalahan = 'Token habis' where id = $1", [a.id]); await T.kirimPengingat();
  assert.match(pesan()[3], /gagal terbit[^]*Token habis/);
  assert.equal(pesan().length, 4);
});

test("kiriman gagal dicoba lagi, token mati berhenti, chat yang memblokir dilepas", async () => {
  await sambung(); await buat(); await lama();
  tg.jawab = () => ({ ok: false, error_code: 500, description: "x" }); await T.kirimPengingat();
  tg.jawab = () => undefined; tg.panggilan = []; await T.kirimPengingat();
  assert.equal(pesan().length, 1);
  await buat("claude", "Dua"); await lama();
  tg.jawab = () => ({ ok: false, error_code: 401, description: "x" }); await T.kirimPengingat(); tg.panggilan = []; await T.kirimPengingat();
  assert.equal(tg.panggilan.length, 0); assert.match((await T.statusTelegram(sari))!.kesalahan!, /tidak berlaku/);
  tg.jawab = () => undefined; await T.simpanBot(TOKEN);
  tg.jawab = () => ({ ok: false, error_code: 403, description: "blocked" }); await T.kirimPengingat();
  assert.equal((await T.statusTelegram(sari))!.terhubung, false);
});

const svg = (isi: string, atribut = 'viewBox="0 0 1080 1350"') => `<svg xmlns="http://www.w3.org/2000/svg" ${atribut}>${isi}</svg>`;
test("SVG berbahaya ditolak", () => {
  for (const x of ["<script>1</script>", "<foreignObject/>", '<a href="#x"/>', '<use href="#x"/>', '<rect onload="x"/>', '<image href="https://x.test/a.png"/>', '<image href="/etc/passwd"/>', '<image href="C:/a.png"/>',
    '<image xlink:href="file:///etc/passwd"/>', '<image href="data:image/png;base64,AA"/>', '<image href="&#47;etc/passwd"/>', '<image href=&quot;x&quot;/>', '<rect fill="url(https://x.test)"/>', "<style>@import 'x'</style>", '<rect style="fill:\\75rl(x)"/>', "<!-- x -->"]) {
    assert.throws(() => G.periksaSvg(svg(x)), /ditolak/, x);
  }
  assert.throws(() => G.periksaSvg(`<!DOCTYPE svg [<!ENTITY a "b">]>${svg("")}`), /diawali/);
  assert.throws(() => G.periksaSvg(svg("x".repeat(200_001))), /terlalu besar/);
  assert.deepEqual(G.periksaSvg(svg('<defs><linearGradient id="g"/></defs><rect fill="url(#g)"/>')), []);
});

test("SVG menjadi gambar: ukuran ditentukan aplikasi, huruf tergambar, foto brand bisa dipakai", async () => {
  const polos = await alat("buat_gambar", { nama: "a", ukuran: "potret", svg: svg('<rect width="1080" height="1350" fill="#fff"/>', 'width="90000" height="90000" viewBox="0 0 1080 1350"') });
  assert.ok(!polos.isError, polos.content[0].text);
  assert.equal(polos.content[1].type, "image");
  const [m] = await q<{ id: string; lebar: number; tinggi: number }>("select id, lebar, tinggi from media");
  assert.deepEqual([m.lebar, m.tinggi], [1080, 1350]);
  const gelap = async (isi: string) => {
    const r = await alat("buat_gambar", { nama: "b", ukuran: "potret", svg: svg(`<rect width="1080" height="1350" fill="#fff"/>${isi}`) });
    assert.ok(!r.isError, r.content[0].text);
    return 255 - (await sharp(Buffer.from(r.content[1].data!, "base64")).greyscale().stats()).channels[0].mean;
  };
  for (const f of ["Plus Jakarta Sans", "Playfair Display", "Caveat", "Arial"]) assert.ok((await gelap(`<text x="80" y="600" font-size="200" font-family="${f}">Kopi</text>`)) > 1, f);
  const foto = await M.simpanGambar(1, await sharp({ create: { width: 50, height: 50, channels: 3, background: "#000" } }).png().toBuffer(), "hitam");
  assert.ok((await gelap(`<image href="media:${foto.id}" width="1080" height="1350" preserveAspectRatio="none"/>`)) > 240);
  const dua = await Br.buatBrand("Toko Dua");
  const r = await alat("buat_gambar", { brand_id: dua, nama: "c", ukuran: "potret", svg: svg(`<image href="media:${foto.id}" width="9" height="9"/>`) });
  assert.match(r.content[0].text, /tidak ditemukan di brand ini/);
  await q("delete from media"); await Br.hapusBrand(dua);
});

test("ide disimpan AI, dipakai jadi konten, dan tersedia lagi bila kontennya dihapus", async () => {
  await alat("simpan_ide", { brand_id: 1, ide: [{ judul: "Resep gagal", sudut: "Sisi barista", kecocokan: "tinggi", sumber: "https://x.test/a" }, { judul: "Dua" }] });
  const daftar = async () => JSON.parse((await alat("daftar_ide", { brand_id: 1 })).content[0].text) as { ide_id: string; judul: string; status: string }[];
  const i = (await daftar()).find((x) => x.judul === "Resep gagal")!;
  assert.ok((await alat("simpan_ide", { ide: [{ judul: "x", sumber: "javascript:alert(1)" }] })).isError);
  const r = JSON.parse((await alat("buat_konten", { topik: "Resep", ide_id: i.ide_id, draf: [{ platform: "threads", teks: "Halo" }] })).content[0].text);
  assert.equal((await daftar()).find((x) => x.ide_id === i.ide_id)!.status, "sudah jadi konten");
  await K.hapusKonten(r.draf[0].konten_id);
  assert.equal((await daftar()).find((x) => x.ide_id === i.ide_id)!.status, "belum dipakai");
  await assert.rejects(I.ambilIde(2, i.ide_id), /tidak ditemukan/);
});

test("cadangan berisi konten dan foto, tanpa rahasia", async () => {
  await sambung(); await buat("claude", "=HYPERLINK(1)");
  const f = await M.simpanGambar(1, await sharp({ create: { width: 20, height: 20, channels: 3, background: "#123" } }).png().toBuffer(), "foto");
  await q("insert into media (berkas, nama_asli, jenis, ukuran, brand_id) values ('hilang.jpg', 'x', 'gambar', 1, 1)");
  const isi = new Map<string, Buffer>();
  for await (const b of C.isiCadangan(true)) isi.set(b.nama, b.isi);
  assert.deepEqual([...isi.keys()], ["data.json", "konten.csv", `media/${f.berkas}`, "TIDAK-TERBACA.txt"]);
  const data = isi.get("data.json")!.toString();
  assert.ok(data.includes("HYPERLINK")); assert.match(isi.get("konten.csv")!.toString(), /"'=HYPERLINK/);
  for (const x of ["token", "password", "secret", "_enc", "sesi", "oauth"]) assert.ok(!new RegExp(`"[^"]*${x}[^"]*":`, "i").test(data), x);
  const bagian: Buffer[] = []; for await (const b of C.zip(C.isiCadangan(true))) bagian.push(b);
  const z = Buffer.concat(bagian);
  assert.equal(z.readUInt32LE(0), 0x04034b50); assert.equal(z.readUInt16LE(z.length - 12), 4); assert.equal(z.readUInt32LE(14), crc32(bagian[1]));
});
