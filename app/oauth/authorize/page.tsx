import { redirect } from "next/navigation";
import { Logo } from "@/components/Ikon";
import { wajibMasuk } from "@/lib/auth";
import { env } from "@/lib/env";
import { buatKode, periksaPermintaan } from "@/lib/oauth";

export const metadata = { title: "Izinkan akses" };
type Cari = Record<string, string | string[] | undefined>;
const satu = (c: Cari) => Object.fromEntries(Object.entries(c).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v]));

export default async function Izin({ searchParams }: { searchParams: Promise<Cari> }) {
  const c = satu(await searchParams);
  const qs = new URLSearchParams(Object.entries(c).filter((e): e is [string, string] => !!e[1]));
  await wajibMasuk(`/oauth/authorize?${qs}`);
  const cek = await periksaPermintaan(c);
  if (typeof cek === "string") {
    return <main className="sempit"><Logo /><h1>Tidak bisa menyambungkan</h1><p className="galat" role="alert">{cek}</p></main>;
  }

  async function putuskan(f: FormData) {
    "use server";
    await wajibMasuk();
    const ulang = await periksaPermintaan(c);
    if (typeof ulang === "string") return;
    const u = new URL(ulang.p.redirect_uri);
    if (f.get("izin") === "ya") u.searchParams.set("code", await buatKode(ulang.p));
    else u.searchParams.set("error", "access_denied");
    u.searchParams.set("iss", env.publicUrl);
    if (ulang.p.state) u.searchParams.set("state", ulang.p.state);
    redirect(u.toString());
  }
  return (
    <main className="sempit">
      <Logo />
      <h1>Izinkan {cek.nama}?</h1>
      <p className="redup">Akses dikirim ke {new URL(cek.p.redirect_uri).host}. Lanjutkan hanya jika kamu baru saja menambahkan konektor ini.</p>
      <ul className="poin">
        <li>Bisa membaca profil, konten, dan DM semua brand</li>
        <li>Bisa membuat draf, mengusulkan jadwal, dan menyiapkan balasan</li>
        <li>Bisa menjadwalkan dan menerbitkan konten yang sudah kamu setujui, hanya setelah kamu nyalakan di Pengaturan</li>
        <li>Tidak bisa menyetujui konten atau mengirim pesan</li>
      </ul>
      <form action={putuskan} className="baris">
        <button className="tombol utama" name="izin" value="ya">Izinkan</button>
        <button className="tombol" name="izin" value="tidak">Tolak</button>
      </form>
    </main>
  );
}
