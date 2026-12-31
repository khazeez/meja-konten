import { createReadStream } from "node:fs";
import { Readable } from "node:stream";
import { diSupabase, urlPublik } from "@/lib/gudang";
import { infoBerkas, namaBerkasSah } from "@/lib/media";

/** Sengaja publik: Meta mengambil media dari sini. Nama berkas acak sehingga tidak bisa ditebak. */
export async function GET(req: Request, { params }: { params: Promise<{ berkas: string }> }) {
  const { berkas } = await params;
  if (diSupabase() && namaBerkasSah(berkas)) {
    return new Response(null, { status: 307, headers: { Location: urlPublik(berkas), "Cache-Control": "private, max-age=86400" } });
  }
  const f = await infoBerkas(berkas);
  if (!f) return new Response("Tidak ditemukan", { status: 404 });
  const headers: Record<string, string> = {
    "Content-Type": f.tipe, "Accept-Ranges": "bytes", "Cache-Control": "public, max-age=31536000, immutable", "X-Robots-Tag": "noindex",
  };
  let awal = 0, akhir = f.ukuran - 1, status = 200;
  const r = req.headers.get("range")?.match(/^bytes=(\d*)-(\d*)$/);
  if (r && (r[1] || r[2])) {
    if (r[1]) {
      awal = Number(r[1]);
      if (r[2]) akhir = Math.min(Number(r[2]), akhir);
    } else awal = Math.max(0, f.ukuran - Number(r[2]));
    if (awal > akhir) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${f.ukuran}` } });
    status = 206;
    headers["Content-Range"] = `bytes ${awal}-${akhir}/${f.ukuran}`;
  }
  headers["Content-Length"] = String(akhir - awal + 1);
  return new Response(Readable.toWeb(createReadStream(f.path, { start: awal, end: akhir })) as ReadableStream, { status, headers });
}
