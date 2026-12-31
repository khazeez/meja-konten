import { satuPutaran, kunciJadwal } from "@/lib/putaran";
import { samaAman } from "@/lib/rahasia";

export const maxDuration = 180;

/** Dipanggil cron Supabase tiap menit. */
export async function POST(req: Request) {
  if (!samaAman(req.headers.get("authorization") ?? "", `Bearer ${kunciJadwal()}`)) return new Response(null, { status: 401 });
  // Mode periksa hanya memastikan alamat dan kuncinya benar.
  if (new URL(req.url).searchParams.has("periksa")) return Response.json({ siap: true });
  return Response.json({ dikerjakan: await satuPutaran() });
}
