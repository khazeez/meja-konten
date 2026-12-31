import { tukarKode, tukarRefresh } from "@/lib/oauth";

export async function POST(req: Request) {
  const f = new URLSearchParams(await req.text());
  const a = (k: string) => f.get(k) ?? "";
  const jenis = a("grant_type");
  const hasil =
    jenis === "authorization_code"
      ? await tukarKode({ code: a("code"), client_id: a("client_id"), redirect_uri: a("redirect_uri"), code_verifier: a("code_verifier") })
      : jenis === "refresh_token" ? await tukarRefresh(a("refresh_token"), a("client_id")) : undefined;
  const headers = { "Cache-Control": "no-store" };
  if (hasil === undefined) return Response.json({ error: "unsupported_grant_type" }, { status: 400, headers });
  if (!hasil) return Response.json({ error: "invalid_grant" }, { status: 400, headers });
  return Response.json(hasil, { headers });
}
