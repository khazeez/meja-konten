import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline";
import pg from "pg";
import { jelaskanGalatDb, setelanKoneksi } from "@/lib/db";

/** Mengisi DATABASE_URL di .env. Password diketik di terminal ini saja dan tidak ditampilkan. */
const rl = createInterface({ input: process.stdin, output: process.stdout }) as ReturnType<typeof createInterface> & {
  _writeToOutput: (s: string) => void;
};
const tulis = rl._writeToOutput.bind(rl);
const tanya = (teks: string, rahasia = false) => new Promise<string>((ok) => {
  rl.question(teks, (j) => {
    rl._writeToOutput = tulis;
    if (rahasia) process.stdout.write("\n");
    ok(j.trim());
  });
  if (rahasia) rl._writeToOutput = () => {};
});
const berhenti = (pesan: string): never => {
  console.error(`\n${pesan}\n.env tidak diubah.`);
  process.exit(1);
};

if (!existsSync(".env")) berhenti("Jalankan npm run setup dulu.");
// Alamat yang sudah tertulis di .env dan tinggal menunggu password tidak perlu ditempel lagi.
const tersimpan = readFileSync(".env", "utf8").match(/^DATABASE_URL=(.*:\[[^\]]*\]@.*)$/m)?.[1].trim();
if (tersimpan) console.log(`Menyambung ke ${tersimpan.replace(/^.*@/, "")}\n`);
else console.log("Di dashboard Supabase, klik Connect, pilih Session pooler, lalu salin connection string-nya.\n");
const mentah = tersimpan ?? (await tanya("Connection string: ")).replace(/^["']|["']$/g, "");
// Dipisah manual karena password bersimbol membuat URL tidak terbaca.
const m = mentah.match(/^postgres(?:ql)?:\/\/([^:@/]+)(?::(.*))?@([^@/:]+)(?::(\d+))?\/([^?]+)/) ?? berhenti("Itu bukan connection string PostgreSQL.");
const [, pengguna, isiSandi, host, port = "5432", db] = m;

const ref = existsSync(".mcp.json") ? readFileSync(".mcp.json", "utf8").match(/project_ref=([a-z0-9]+)/)?.[1] : undefined;
if (/^db\..+\.supabase\.co$/.test(host)) berhenti("Itu alamat koneksi langsung yang hanya mendukung IPv6. Pilih Session pooler.");
const milik = pengguna.split(".")[1];
if (ref && milik && milik !== ref) berhenti(`Itu milik proyek ${milik}, sedangkan aplikasi ini memakai ${ref}.`);

const pooler = host.endsWith(".pooler.supabase.com");
const susun = (sandi: string) => `postgresql://${pengguna}:${encodeURIComponent(sandi)}@${host}:${pooler ? 5432 : port}/${db}`;

/** Mengembalikan alamat yang terbukti tersambung, atau null bila password ditolak. */
async function coba(sandi: string): Promise<string | null> {
  const alamat = susun(sandi);
  console.log("Mencoba menyambung...");
  try {
    const c = new pg.Client({ ...setelanKoneksi(alamat, process.env.DATABASE_CA_FILE ?? ""), connectionTimeoutMillis: 15_000 });
    await c.connect();
    await c.query("select 1");
    await c.end();
    return alamat;
  } catch (e) {
    if ((e as { code?: string }).code === "28P01") return null;
    return berhenti(jelaskanGalatDb(e) ?? `Gagal menyambung: ${(e as Error).message}`);
  }
}

console.log("Yang diminta adalah password DATABASE, bukan password akun Supabase atau password login aplikasi.");
let alamat = isiSandi && !/^\[.*\]$/.test(isiSandi) ? await coba(isiSandi) : null;
for (let i = 0; !alamat && i < 3; i++) {
  // Karakter kendali muncul bila terminal tidak mendukung Ctrl+V.
  const ketik = await tanya("Password database (tidak akan terlihat): ", true);
  const sandi = ketik.replace(/[\x00-\x1f\x7f]/g, "");
  if (!sandi) {
    console.log("Tidak ada yang terbaca. Untuk menempel, coba klik kanan di terminal.");
    continue;
  }
  console.log(`Terbaca ${[...sandi].length} karakter.`);
  alamat = await coba(sandi);
  if (!alamat) console.log("Supabase menolak password ini.\n");
}
rl.close();
if (!alamat) {
  berhenti(`Jika jumlah karakternya sudah sesuai, berarti password-nya memang berbeda. Buat yang baru di dashboard: Database Settings > Reset database password${ref ? `\nhttps://supabase.com/dashboard/project/${ref}/database/settings` : ""}`);
}
const lama = readFileSync(".env", "utf8");
const baris = `DATABASE_URL=${alamat}`;
writeFileSync(".env", /^DATABASE_URL=.*$/m.test(lama) ? lama.replace(/^DATABASE_URL=.*$/m, () => baris) : `${lama.trimEnd()}\n${baris}\n`);
console.log("Tersambung, dan .env sudah diisi. Lanjutkan dengan: npm run migrate (aman diulang), lalu npm run dev");
