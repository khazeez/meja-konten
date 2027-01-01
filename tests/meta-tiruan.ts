import { createServer, type IncomingMessage } from "node:http";
import type { AddressInfo } from "node:net";

export type Panggilan = { metode: string; jalur: string; p: Record<string, string> };
type Balas = { kode?: number; isi?: unknown; putus?: boolean };
type Jawaban = Balas | undefined | Promise<Balas | undefined>;

/** Server Meta tiruan. `atur` menentukan jawaban; undefined berarti memakai jawaban bawaan. */
export async function metaTiruan() {
  const panggilan: Panggilan[] = [];
  let atur: (c: Panggilan) => Jawaban = () => undefined;
  let n = 0;
  const baca = async (r: IncomingMessage) => { let s = ""; for await (const b of r) s += b; return s; };
  const server = createServer(async (req, res) => {
    const u = new URL(req.url!, "http://x");
    const badan = await baca(req);
    const json = req.headers["content-type"]?.includes("json");
    const c: Panggilan = {
      metode: req.method!, jalur: u.pathname,
      p: { ...Object.fromEntries(u.searchParams), ...(json ? { json: badan } : Object.fromEntries(new URLSearchParams(badan))) },
    };
    panggilan.push(c);
    const b = (await atur(c)) ?? { isi: c.metode === "POST" ? { id: `id${++n}` } : c.metode === "DELETE" ? { success: true } : c.p.fields?.includes("status") ? { status: "FINISHED", status_code: "FINISHED" } : { id: "x", permalink: "https://contoh.test/p", data: [] } };
    if (b.putus) return void req.socket.destroy();
    res.writeHead(b.kode ?? 200, { "content-type": "application/json" }).end(JSON.stringify(b.isi ?? {}));
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    panggilan,
    atur(f: typeof atur) { atur = f; panggilan.length = 0; },
    kirim: (akhiran: string) => panggilan.filter((c) => c.metode === "POST" && c.jalur.endsWith(akhiran)),
    tutup: () => { server.closeAllConnections(); server.close(); },
  };
}
