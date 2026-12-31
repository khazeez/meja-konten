import { Toast } from "@/components/Toast";
import { Nav } from "@/components/Nav";
import { brandAktif } from "@/lib/aktif";
import { wajibMasuk } from "@/lib/auth";
import { daftarPercakapan } from "@/lib/inbox";

export default async function Kerangka({ children }: { children: React.ReactNode }) {
  await wajibMasuk();
  const brand = await brandAktif();
  const pesan = (await daftarPercakapan(brand.aktif.id)).filter((p) => p.belum_dibaca).length;
  return <div className="kerangka"><Nav pesan={pesan} brand={brand} /><main className="isi">{children}</main><Toast /></div>;
}
