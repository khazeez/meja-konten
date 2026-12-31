import { readdir, readFile } from "node:fs/promises";
import { jelaskanGalatDb, pool, tx } from "@/lib/db";

try {
  await tx(async (q) => {
    await q("select pg_advisory_xact_lock(7261)");
    await q("create table if not exists migrasi (nama text primary key, waktu timestamptz default now())");
    const sudah = new Set((await q<{ nama: string }>("select nama from migrasi")).map((r) => r.nama));
    for (const nama of (await readdir("migrations")).filter((f) => f.endsWith(".sql")).sort()) {
      if (sudah.has(nama)) continue;
      await q(await readFile(`migrations/${nama}`, "utf8"));
      await q("insert into migrasi (nama) values ($1)", [nama]);
      console.log("Migrasi diterapkan:", nama);
    }
  });
  console.log("Database siap.");
  await pool.end();
} catch (e) {
  const sebab = jelaskanGalatDb(e);
  if (!sebab) throw e;
  console.error(sebab);
  process.exitCode = 1;
}
