function wajib(nama: string): string {
  const v = process.env[nama];
  if (!v) throw new Error(`Variabel ${nama} belum diisi. Jalankan "npm run setup" lalu periksa .env.`);
  return v;
}

// Getter, supaya build tidak membutuhkan rahasia.
export const env = {
  get databaseUrl() {
    const u = wajib("DATABASE_URL").trim();
    // Server Vercel datang dan pergi, jadi memakai transaction pooler (6543) yang menampung lebih banyak koneksi.
    return process.env.VERCEL ? u.replace(/(\.pooler\.supabase\.com):5432\//, "$1:6543/") : u;
  },
  get databaseCaFile() { return process.env.DATABASE_CA_FILE || ""; },
  get publicUrl() {
    const u = process.env.PUBLIC_URL?.trim() ?? "";
    // Supaya .env dari laptop bisa ditempel ke Vercel tanpa diubah.
    const domain = process.env.VERCEL_PROJECT_PRODUCTION_URL;
    if (domain && (!u || u.startsWith("http://localhost"))) return `https://${domain}`;
    return (u || wajib("PUBLIC_URL")).replace(/\/+$/, "");
  },
  get supabaseUrl() {
    const ref = process.env.DATABASE_URL?.match(/\/\/postgres\.([a-z0-9]+):/)?.[1];
    return (process.env.SUPABASE_URL?.trim() || (ref ? `https://${ref}.supabase.co` : wajib("SUPABASE_URL"))).replace(/\/+$/, "");
  },
  get supabaseSecret() { return process.env.SUPABASE_SECRET_KEY?.trim() ?? ""; },
  get adminPassword() { return wajib("ADMIN_PASSWORD"); },
  get encryptionKey() {
    const k = Buffer.from(wajib("ENCRYPTION_KEY"), "base64");
    if (k.length !== 32) throw new Error("ENCRYPTION_KEY harus 32 byte dalam base64.");
    return k;
  },
  get mediaDir() { return process.env.MEDIA_DIR || "./data/media"; },
  get appId() { return process.env.META_APP_ID || ""; },
  get appSecret() { return process.env.META_APP_SECRET || ""; },
  get igBase() { return process.env.META_IG_BASE || `https://graph.instagram.com/${versi()}`; },
  get igRefreshBase() { return process.env.META_IG_BASE || "https://graph.instagram.com"; },
  get fbBase() { return process.env.META_FB_BASE || `https://graph.facebook.com/${versi()}`; },
  get threadsBase() { return process.env.META_THREADS_BASE || "https://graph.threads.com/v1.0"; },
  get threadsRefreshBase() { return process.env.META_THREADS_BASE || "https://graph.threads.com"; },
};
const versi = () => process.env.META_GRAPH_VERSION || "v27.0";

export const publikHttps = () => env.publicUrl.startsWith("https://");
