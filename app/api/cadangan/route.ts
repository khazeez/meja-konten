import { Readable } from "node:stream";
import { sudahMasuk } from "@/lib/auth";
import { isiCadangan, zip } from "@/lib/cadangan";
import { tanggalWib } from "@/lib/waktu";

export const maxDuration = 300;

export async function GET(req: Request) {
  if (!(await sudahMasuk())) return new Response("Masuk dulu untuk mengunduh cadangan.", { status: 401 });
  const media = new URL(req.url).searchParams.has("media");
  return new Response(Readable.toWeb(Readable.from(zip(isiCadangan(media)))) as unknown as ReadableStream, {
    headers: { "content-type": "application/zip", "content-disposition": `attachment; filename="meja-konten-${tanggalWib(new Date())}.zip"`, "cache-control": "no-store" },
  });
}
