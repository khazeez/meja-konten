export class MetaGalat extends Error {
  constructor(
    pesan: string,
    /** true = Meta menjawab dan menolak, jadi pasti tidak ada yang terbit. */
    readonly pasti: boolean,
    /** true = layak dicoba lagi. */
    readonly sementara: boolean,
    readonly kode?: number,
  ) {
    super(pesan);
  }
  get tokenMati() { return this.kode === 190; }
}

const PENJELASAN: Record<number, string> = {
  4: "Batas pemakaian API Meta tercapai.",
  10: "Izin aplikasi Meta belum cukup untuk tindakan ini.",
  17: "Batas pemakaian API Meta tercapai.",
  32: "Batas pemakaian API Halaman tercapai.",
  190: "Token tidak berlaku lagi. Sambungkan ulang akun di Pengaturan.",
  200: "Izin aplikasi Meta belum cukup untuk tindakan ini.",
  613: "Batas pemakaian API Meta tercapai.",
};
const SEMENTARA = new Set([1, 2, 4, 17, 32, 341, 613]);

type Isi = Record<string, string | number | boolean | undefined>;

export async function meta<T = { id: string }>(
  metode: "GET" | "POST" | "DELETE", url: string, token: string, isi: Isi | { json: unknown } = {},
): Promise<T> {
  const u = new URL(url);
  const init: RequestInit = { method: metode, signal: AbortSignal.timeout(60_000), cache: "no-store" };
  if ("json" in isi && typeof isi.json === "object") {
    u.searchParams.set("access_token", token);
    init.headers = { "content-type": "application/json" };
    init.body = JSON.stringify(isi.json);
  } else {
    const p = metode === "POST" ? new URLSearchParams() : u.searchParams;
    for (const [k, v] of Object.entries(isi as Isi)) if (v !== undefined) p.set(k, String(v));
    p.set("access_token", token);
    if (metode === "POST") init.body = p;
  }

  let res: Response;
  let data: { error?: { message?: string; code?: number; is_transient?: boolean; error_user_msg?: string } } | null;
  try {
    res = await fetch(u, init);
    data = await res.json().catch(() => null);
  } catch {
    // Pesan asli sengaja dibuang: bisa memuat URL beserta token.
    throw new MetaGalat("Tidak ada jawaban dari Meta.", false, true);
  }
  if (res.ok && data && !data.error) return data as T;

  const e = data?.error;
  if (!e) throw new MetaGalat(`Jawaban Meta tidak dikenali (HTTP ${res.status}).`, false, true);
  const rinci = e.error_user_msg || e.message || "Tanpa keterangan";
  const jelas = e.code !== undefined ? PENJELASAN[e.code] : undefined;
  throw new MetaGalat(
    jelas ? `${jelas} (Meta: ${rinci})` : `Meta menolak: ${rinci}`,
    res.status < 500,
    res.status >= 500 || !!e.is_transient || SEMENTARA.has(e.code ?? -1),
    e.code,
  );
}
