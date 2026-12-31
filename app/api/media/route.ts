import { sudahMasuk } from "@/lib/auth";
import { Galat } from "@/lib/galat";
import { simpanMedia } from "@/lib/media";

/** Isi berkas dikirim mentah supaya video besar mengalir ke disk tanpa memenuhi memori. */
export async function POST(req: Request) {
  if (!(await sudahMasuk())) return Response.json({ galat: "Sesi habis. Masuk lagi." }, { status: 401 });
  // Header khusus memaksa preflight CORS, sehingga situs lain tidak bisa mengunggah lewat sesi pengguna.
  const nama = req.headers.get("x-nama-berkas");
  if (!nama || !req.body) return Response.json({ galat: "Berkas tidak ditemukan." }, { status: 400 });
  try {
    return Response.json(await simpanMedia(Number(req.headers.get("x-brand")), req.body, decodeURIComponent(nama)));
  } catch (e) {
    if (e instanceof Galat) return Response.json({ galat: e.message }, { status: 400 });
    console.error("Unggahan gagal:", e);
    return Response.json({ galat: "Unggahan gagal. Coba lagi." }, { status: 500 });
  }
}
