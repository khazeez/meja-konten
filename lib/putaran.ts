import { createHmac } from "node:crypto";
import { rawatToken } from "./akun";
import { q } from "./db";
import { env } from "./env";
import { sinkronInbox } from "./inbox";
import { sinkronStatistik } from "./statistik";
import { kirimPengingat } from "./telegram";
import { prosesTerbit } from "./terbit";

/** Kunci untuk pemanggil jadwal. Diturunkan dari ENCRYPTION_KEY supaya tidak ada rahasia tambahan yang harus disetel. */
export const kunciJadwal = () => createHmac("sha256", env.encryptionKey).update("jadwal").digest("hex");

export const catatDetak = () => q("insert into detak values (1, now()) on conflict (id) do update set waktu = now()");

/** Satu putaran penjadwal untuk hosting tanpa proses tetap, dipanggil tiap menit. */
export async function satuPutaran(batasMs = 50_000) {
  const akhir = Date.now() + batasMs;
  await catatDetak();
  const aman = (nama: string, p: Promise<unknown>) => p.catch((e) => console.error(`Tugas ${nama} gagal:`, e instanceof Error ? e.message : e));
  let dikerjakan = 0;
  await Promise.all([
    aman("token", rawatToken()),
    aman("inbox", sinkronInbox()),
    aman("statistik", sinkronStatistik()),
    aman("pengingat", kirimPengingat()),
    aman("terbit", (async () => {
      for (;;) {
        dikerjakan += await prosesTerbit();
        // Tunggu langkah berikutnya bila masih muat di putaran ini, misalnya Meta sedang memproses media.
        const [{ berikut }] = await q<{ berikut: Date | null }>(
          `select min(greatest(case when status = 'terjadwal' then jadwal else now() end, coalesce(coba_lagi_pada, '-infinity'),
             coalesce(dikunci_sampai, '-infinity'))) berikut from draf where status in ('terjadwal', 'memproses')`);
        if (!berikut || berikut.getTime() > akhir) return;
        await new Promise((r) => setTimeout(r, Math.max(1000, berikut.getTime() - Date.now())));
        if (Date.now() > akhir) return;
      }
    })()),
  ]);
  return dikerjakan;
}
