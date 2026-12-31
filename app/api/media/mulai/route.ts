import { sudahMasuk } from "@/lib/auth";
import { Galat } from "@/lib/galat";
import { diSupabase, mulaiUnggah, penyimpananSiap } from "@/lib/gudang";
import { maksBerkas, terlaluBesar } from "@/lib/media";

/** Menentukan jalur unggah: langsung ke Supabase, atau lewat server ini. */
export async function POST(req: Request) {
  if (!(await sudahMasuk())) return Response.json({ galat: "Sesi habis. Masuk lagi." }, { status: 401 });
  if (req.headers.get("content-type") !== "application/json") return Response.json({ galat: "Permintaan tidak sah." }, { status: 400 });
  try {
    if (!penyimpananSiap()) throw new Galat("Penyimpanan foto dan video belum diaktifkan. Isi SUPABASE_SECRET_KEY di Vercel, lalu deploy ulang.");
    const { ukuran } = (await req.json()) as { ukuran?: number };
    if (Number(ukuran) > maksBerkas()) throw terlaluBesar();
    return Response.json(diSupabase() ? await mulaiUnggah() : {});
  } catch (e) {
    if (e instanceof Galat) return Response.json({ galat: e.message }, { status: 400 });
    throw e;
  }
}
