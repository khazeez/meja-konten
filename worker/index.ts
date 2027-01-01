import { rawatToken } from "@/lib/akun";
import { jelaskanGalatDb, pool } from "@/lib/db";
import { sinkronInbox } from "@/lib/inbox";
import { catatDetak } from "@/lib/putaran";
import { sinkronStatistik } from "@/lib/statistik";
import { kirimPengingat } from "@/lib/telegram";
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
    await catatDetak();
    await prosesTerbit();
  }),
  putar("token", rawatToken),
  putar("inbox", sinkronInbox),
  putar("pengingat", kirimPengingat),
  putar("statistik", () => sinkronStatistik()),
]);
await pool.end();
