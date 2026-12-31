import { rawatToken } from "@/lib/akun";
import { jelaskanGalatDb, pool, q } from "@/lib/db";
import { sinkronInbox } from "@/lib/inbox";
import { prosesTerbit } from "@/lib/terbit";

process.env.DB_POOL_MAX ??= "4";
const JEDA = 5_000;
let berhenti = false;
for (const s of ["SIGINT", "SIGTERM"] as const) process.on(s, () => { berhenti = true; });

/** Tiap tugas berjalan di putarannya sendiri, supaya inbox yang lambat tidak menahan penerbitan. */
async function putar(nama: string, tugas: () => Promise<unknown>) {
  while (!berhenti) {
    try {
      await tugas();
    } catch (e) {
      console.error(`Tugas ${nama} gagal:`, jelaskanGalatDb(e) ?? (e instanceof Error ? e.message : e));
    }
    await new Promise((r) => setTimeout(r, JEDA));
  }
}

console.log("Penjadwal berjalan.");
await Promise.all([
  putar("terbit", async () => {
    await q("insert into detak values (1, now()) on conflict (id) do update set waktu = now()");
    await prosesTerbit();
  }),
  putar("token", rawatToken),
  putar("inbox", sinkronInbox),
]);
await pool.end();
