import assert from "node:assert/strict";
import { test } from "node:test";
import { hitungKarakter, kataTerlarangDalam, periksa } from "@/lib/platform";
import { redirectDiizinkan } from "@/lib/oauth";
import { dariWib, geserBulan, keInputWib, seninDari, tanggalSah, tanggalWib } from "@/lib/waktu";

test("waktu WIB", () => {
  assert.equal(dariWib("2026-12-30T06:30")!.toISOString(), "2026-12-29T23:30:00.000Z");
  assert.equal(keInputWib(new Date("2026-12-31T18:00:00Z")), "2027-01-01T01:00");
  assert.equal(tanggalWib(new Date("2026-12-31T18:00:00Z")), "2027-01-01");
  assert.equal(dariWib("2026-02-30T10:00"), null);
  assert.equal(dariWib("besok"), null);
});
test("kalender", () => {
  assert.equal(seninDari("2026-12-27"), "2026-12-21");
  assert.equal(seninDari("2026-12-28"), "2026-12-28");
  assert.equal(geserBulan("2026-01-31", 1), "2026-02-01");
  assert.equal(geserBulan("2026-12-31", 1), "2027-01-01");
  assert.equal(tanggalSah("2026-13-01"), false);
});
test("aturan platform", () => {
  const foto = { jenis: "gambar" as const }, video = { jenis: "video" as const };
  assert.equal(hitungKarakter("threads", "a😀"), 5);
  assert.equal(hitungKarakter("instagram", "a😀"), 2);
  assert.equal(periksa("threads", "a".repeat(500), []).length, 0);
  assert.equal(periksa("threads", "a".repeat(501), []).length, 1);
  assert.equal(periksa("instagram", "halo", []).length, 1);
  assert.equal(periksa("instagram", "halo", [foto, video]).length, 0);
  assert.equal(periksa("instagram", "#a ".repeat(31), [foto]).length, 1);
  assert.equal(periksa("facebook", "halo", [foto, video]).length, 1);
});
test("kata terlarang dicocokkan utuh", () => {
  assert.deepEqual(kataTerlarangDalam("Paling MURAH!", ["murah"]), ["murah"]);
  assert.deepEqual(kataTerlarangDalam("pemurah hati", ["murah"]), []);
  assert.deepEqual(kataTerlarangDalam("100% asli", ["100%"]), ["100%"]);
});
test("redirect OAuth hanya untuk asisten yang dikenal", () => {
  for (const u of ["https://chatgpt.com/connector_platform_oauth_redirect", "https://chatgpt.com/connector/oauth/abc_12-X", "https://oauth-redirect.googleusercontent.com/r/user_bound_custom-mcp-1-contoh_io", "https://oauth-redirect-sandbox.googleusercontent.com/a/x", "https://claude.ai/api/mcp/auth_callback", "http://localhost:3118/callback", "http://127.0.0.1:9/cb"]) assert.ok(redirectDiizinkan(u), u);
  for (const u of ["https://chatgpt.com/connector/oauth/../../x", "https://chatgpt.com/share/x", "https://chatgpt.com/connector/oauth/a?b=c", "https://x.googleusercontent.com/r/a", "https://oauth-redirect.googleusercontent.com.jahat.test/r/a", "https://oauth-redirect.googleusercontent.com/r/a/b", "https://jahat.test/cb", "https://claude.ai.jahat.test/api/mcp/auth_callback", "http://localhost@jahat.test/", "javascript:1"]) assert.ok(!redirectDiizinkan(u), u);
});
