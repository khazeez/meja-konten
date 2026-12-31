import { Toast } from "@/components/Toast";
import { Nav } from "@/components/Nav";
import { wajibMasuk } from "@/lib/auth";
import { daftarPercakapan } from "@/lib/inbox";

export default async function Kerangka({ children }: { children: React.ReactNode }) {
  await wajibMasuk();
  const pesan = (await daftarPercakapan()).filter((p) => p.belum_dibaca).length;
  return <div className="kerangka"><Nav pesan={pesan} /><main className="isi">{children}</main><Toast /></div>;
}
