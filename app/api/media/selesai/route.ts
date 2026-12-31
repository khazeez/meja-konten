import { sudahMasuk } from "@/lib/auth";
import { Galat } from "@/lib/galat";
import { idUnggahSah } from "@/lib/gudang";
import { terimaUnggahan } from "@/lib/media";

export const maxDuration = 60;

export async function POST(req: Request) {
  if (!(await sudahMasuk())) return Response.json({ galat: "Sesi habis. Masuk lagi." }, { status: 401 });
  if (req.headers.get("content-type") !== "application/json") return Response.json({ galat: "Permintaan tidak sah." }, { status: 400 });
  const { id, nama } = (await req.json().catch(() => ({}))) as { id?: string; nama?: string };
  if (!idUnggahSah(id)) return Response.json({ galat: "Unggahan tidak ditemukan." }, { status: 400 });
  try {
    return Response.json(await terimaUnggahan(id, String(nama || "media")));
  } catch (e) {
    if (e instanceof Galat) return Response.json({ galat: e.message }, { status: 400 });
    console.error("Unggahan gagal:", e);
    return Response.json({ galat: "Unggahan gagal. Coba lagi." }, { status: 500 });
  }
}
