// Dipakai di server dan browser: jangan impor modul Node di sini.
export type Asisten = "claude" | "chatgpt" | "gemini" | "ai";
export const NAMA_ASISTEN: Record<Asisten, string> = { claude: "Claude", chatgpt: "ChatGPT", gemini: "Gemini", ai: "AI" };

/** Yang selalu ditampilkan, beserta warnanya. */
export const ASISTEN = [["claude", "jingga"], ["chatgpt", "ungu"], ["gemini", "biru"]] as const;

const CALLBACK: [Asisten, RegExp][] = [
  ["claude", /^https:\/\/claude\.(ai|com)\/api\/mcp\/auth_callback$/],
  ["chatgpt", /^https:\/\/chatgpt\.com\/(connector_platform_oauth_redirect|connector\/oauth\/[\w-]+)$/],
  // Google mendaftarkan alamat utama, sandbox, dan test sekaligus.
  ["gemini", /^https:\/\/oauth-redirect(-sandbox|-test)?\.googleusercontent\.com\/[ra]\/[\w.~-]+$/],
];

/** Asisten dikenali dari alamat kembalinya, karena nama saat mendaftar bisa diisi siapa saja. */
export const asistenDari = (uri: string): Asisten | null => CALLBACK.find(([, pola]) => pola.test(uri))?.[0] ?? null;
