function wajib(nama: string): string {
  const v = process.env[nama];
  if (!v) throw new Error(`Variabel ${nama} belum diisi. Jalankan "npm run setup" lalu periksa .env.`);
  return v;
}

// Getter, supaya build tidak membutuhkan rahasia.
export const env = {
  get databaseUrl() { return wajib("DATABASE_URL"); },
  get databaseCaFile() { return process.env.DATABASE_CA_FILE || ""; },
  get publicUrl() { return wajib("PUBLIC_URL").replace(/\/+$/, ""); },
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
