import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { env } from "@/lib/env";
import { buatServerMcp } from "@/lib/mcp";
import { aksesDari } from "@/lib/oauth";

export async function POST(req: Request) {
  const asisten = await aksesDari(req.headers.get("authorization"));
  if (!asisten) {
    return Response.json({ error: "invalid_token" }, {
      status: 401,
      headers: { "WWW-Authenticate": `Bearer resource_metadata="${env.publicUrl}/.well-known/oauth-protected-resource/mcp", scope="konten"` },
    });
  }
  // Tanpa sesi: setiap permintaan berdiri sendiri, sehingga aman saat server dimulai ulang.
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await buatServerMcp(asisten).connect(transport);
  return transport.handleRequest(req);
}
const tidakAda = () => new Response(null, { status: 405, headers: { Allow: "POST" } });
export { tidakAda as GET, tidakAda as DELETE };
