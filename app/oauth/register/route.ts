import { z } from "zod";
import { daftarKlien, redirectDiizinkan } from "@/lib/oauth";

const Isi = z.object({ client_name: z.string().default("Aplikasi AI"), redirect_uris: z.array(z.string().max(500)).min(1).max(12) });

export async function POST(req: Request) {
  const isi = Isi.safeParse(await req.json().catch(() => null));
  if (!isi.success) return Response.json({ error: "invalid_client_metadata" }, { status: 400 });
  const { client_name, redirect_uris } = isi.data;
  if (!redirect_uris.every(redirectDiizinkan)) return Response.json({ error: "invalid_redirect_uri" }, { status: 400 });
  const id = await daftarKlien(client_name, redirect_uris);
  if (!id) return Response.json({ error: "temporarily_unavailable" }, { status: 503 });
  return Response.json({
    client_id: id, client_name, redirect_uris, token_endpoint_auth_method: "none",
    grant_types: ["authorization_code", "refresh_token"], response_types: ["code"],
  }, { status: 201 });
}
