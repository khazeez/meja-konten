import { redirect } from "next/navigation";
import { aksiMasuk } from "@/app/aksi";
import { Form } from "@/components/Form";
import { IkonPlatform, Logo } from "@/components/Ikon";
import { Password } from "@/components/Password";
import { sudahMasuk } from "@/lib/auth";
import { NAMA, type Platform } from "@/lib/platform";

export const metadata = { title: "Masuk" };
const CONTOH: [Platform, string][] = [
  ["instagram", "Sore panas butuh ini. Es kopi pandan, wangi dan dingin."],
  ["facebook", "Menu baru sudah ada: es kopi pandan, 22 ribu. Mampir, ya."],
  ["threads", "Es kopi pandan: ide aneh atau ide jenius?"],
];

export default async function Masuk({ searchParams }: { searchParams: Promise<{ lanjut?: string }> }) {
  if (await sudahMasuk()) redirect("/");
  const { lanjut } = await searchParams;
  return (
    <main className="masuk">
      <section className="masuk-sisi">
        <Logo />
        <p className="masuk-judul">Satu topik,<br />tiga postingan.</p>
        <div className="alur" aria-hidden="true">
          <p className="alur-topik">Es kopi pandan, 22 ribu</p>
          <ul>{CONTOH.map(([p, t]) => (
            <li key={p}><IkonPlatform p={p} /><div><strong>{NAMA[p]}</strong><p>{t}</p></div></li>
          ))}</ul>
        </div>
      </section>
      <section className="masuk-form">
        <div>
          <div><h1>Selamat datang</h1><p className="redup">Masuk untuk membuka mejamu.</p></div>
          <Form aksi={aksiMasuk}>
            <div className="tumpuk">
              <input type="hidden" name="lanjut" value={typeof lanjut === "string" ? lanjut : ""} />
              <div><label htmlFor="username">Username</label><input id="username" name="username" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} required autoFocus /></div>
              <div><label htmlFor="password">Password</label><Password /></div>
              <button className="tombol utama">Masuk</button>
            </div>
          </Form>
          <p className="redup kecil">Lupa password? Lihat ADMIN_PASSWORD di pengaturan server.</p>
        </div>
      </section>
    </main>
  );
}
