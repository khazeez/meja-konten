import { jelaskanGalatDb, pool, q, tx } from "@/lib/db";
import { kunciJadwal } from "@/lib/putaran";

/** Memasang cron Supabase yang memanggil aplikasi tiap menit: npm run jadwal -- https://alamat-aplikasi */
const alamat = process.argv[2]?.replace(/\/+$/, "") ?? "";
try {
  if (!/^https:\/\/[^/]+$/.test(alamat)) throw new Error("Tulis alamat aplikasinya, misalnya: npm run jadwal -- https://nama.vercel.app");
  const r = await fetch(`${alamat}/api/jadwal?periksa`, { method: "POST", headers: { authorization: `Bearer ${kunciJadwal()}` }, redirect: "manual" });
  if (r.status === 401) throw new Error("Ditolak. ENCRYPTION_KEY di Vercel harus sama dengan di .env, dan Deployment Protection harus mati untuk alamat ini.");
  if (!r.ok) throw new Error(`Aplikasi menjawab HTTP ${r.status}. Pastikan deploy-nya berhasil.`);

  await q("create extension if not exists pg_cron");
  await q("create extension if not exists pg_net with schema extensions");
  await tx(async (q) => {
    for (const [nama, isi] of [["meja_konten_url", `${alamat}/api/jadwal`], ["meja_konten_kunci", kunciJadwal()]]) {
      const [ada] = await q<{ id: string }>("select id from vault.secrets where name = $1", [nama]);
      if (ada) await q("select vault.update_secret($1, $2)", [ada.id, isi]);
      else await q("select vault.create_secret($1, $2)", [isi, nama]);
    }
    await q("select cron.schedule($1, '* * * * *', $2)", ["meja-konten", `
      select net.http_post(
        url := (select decrypted_secret from vault.decrypted_secrets where name = 'meja_konten_url'),
        headers := jsonb_build_object('Content-Type', 'application/json',
          'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'meja_konten_kunci')),
        timeout_milliseconds := 58000)`]);
  });
  console.log(`Cron terpasang. ${alamat} dipanggil setiap menit.`);
} catch (e) {
  console.error(jelaskanGalatDb(e) ?? (e as Error).message);
  process.exitCode = 1;
}
await pool.end().catch(() => {});
