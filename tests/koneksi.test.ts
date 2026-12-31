import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { jelaskanGalatDb, setelanKoneksi } from "@/lib/db";

const JAUH = "postgres://postgres.abc:rahasia@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres";
const ca = path.join(mkdtempSync(path.join(tmpdir(), "ca-")), "ca.crt");
writeFileSync(ca, "SERTIFIKAT");

test("database jauh wajib TLS terverifikasi", () => {
  assert.throws(() => setelanKoneksi(JAUH, "tidak-ada.crt"), /Sertifikat/);
  for (const akhir of ["", "?sslmode=disable", "?sslmode=no-verify&x=1"]) {
    const s = setelanKoneksi(JAUH + akhir, ca);
    assert.deepEqual(s.ssl, { ca: "SERTIFIKAT", rejectUnauthorized: true });
    assert.ok(!s.connectionString!.includes("sslmode"));
  }
});
test("password contoh dikenali sebelum menghubungi server", () => {
  assert.throws(() => setelanKoneksi(JAUH.replace("rahasia", "[YOUR-PASSWORD]"), ca), /belum diisi/);
});
test("database lokal tanpa sertifikat", () => {
  for (const h of ["127.0.0.1", "localhost", "db"]) assert.equal(setelanKoneksi(`postgres://a@${h}:5432/b`, "").ssl, undefined);
});
test("penjelasan tidak membocorkan password", () => {
  const e = (() => { try { setelanKoneksi("postgres://a:rahasia#1@x.y:5432:z/", ca); } catch (x) { return x; } })();
  assert.ok(jelaskanGalatDb(e));
  assert.ok(!jelaskanGalatDb(e)!.includes("rahasia"));
  assert.equal(jelaskanGalatDb(new Error("lain")), null);
});
