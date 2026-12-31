import assert from "node:assert/strict";
import { test } from "node:test";
import { alamatUmum, ambilBerkas } from "@/lib/ambil";

test("alamat jaringan dalam ditolak, alamat umum diterima", () => {
  for (const ip of ["127.0.0.1", "10.1.2.3", "172.31.0.1", "192.168.1.1", "169.254.169.254", "100.100.0.1", "0.0.0.0", "224.0.0.1", "255.255.255.255",
    "::1", "::", "::ffff:127.0.0.1", "::ffff:7f00:1", "fc00::1", "fe80::1", "64:ff9b::7f00:1", "2002:7f00:1::", "2001:db8::1", "2001::1", "2001:0:1::", "bukan-ip"]) assert.equal(alamatUmum(ip), false, ip);
  for (const ip of ["8.8.8.8", "172.32.0.1", "2606:4700::1111", "2a00:1450:4001::1", "2001:4860:4860::8888"]) assert.equal(alamatUmum(ip), true, ip);
});
test("tautan yang tidak aman ditolak sebelum tersambung", async () => {
  for (const u of ["", "bukan tautan", "http://example.com/a.jpg", "file:///etc/passwd", "https://127.0.0.1/a.jpg", "https://2130706433/", "https://0x7f.1/", "https://[::1]/", "https://[::ffff:127.0.0.1]/",
    "https://169.254.169.254/latest", "https://a:b@example.com/", "https://example.com:8443/", "https://localhost/a.jpg"]) await assert.rejects(ambilBerkas(u, 1000), /tidak bisa dipakai/, u);
});
