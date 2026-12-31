import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

if (existsSync(".env")) {
  console.log(".env sudah ada, tidak diubah.");
} else {
  const isi = readFileSync(".env.example", "utf8")
    .replace(/^ADMIN_PASSWORD=$/m, `ADMIN_PASSWORD=${randomBytes(12).toString("base64url")}`)
    .replace(/^ENCRYPTION_KEY=$/m, `ENCRYPTION_KEY=${randomBytes(32).toString("base64")}`);
  writeFileSync(".env", isi, { mode: 0o600 });
  console.log(".env dibuat. Password login ada di baris ADMIN_PASSWORD.");
}
