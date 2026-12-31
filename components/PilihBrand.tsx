"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { aksiPilihBrand } from "@/app/aksi";
import type { BrandRingkas } from "@/lib/brand";

const WARNA = ["biru", "ungu", "jingga", "merah-muda"];
/** Warna tetap per brand, supaya langsung kelihatan sedang membuka yang mana. */
export const TandaBrand = ({ b }: { b: BrandRingkas }) => (
  <span className={`tanda-brand ${WARNA[(b.id - 1) % WARNA.length]}`} aria-hidden="true">{[...b.nama][0].toUpperCase()}</span>
);

export function PilihBrand({ aktif, semua }: { aktif: BrandRingkas; semua: BrandRingkas[] }) {
  const menu = useRef<HTMLDivElement>(null);
  const jalur = usePathname();
  const router = useRouter();
  const [buka, setBuka] = useState(false);
  const [jalan, mulai] = useTransition();
  const lain = semua.reduce((n, b) => n + (b.id === aktif.id ? 0 : b.perlu), 0);
  const tutup = () => menu.current?.hidePopover();
  return (
    <div className="pilih-brand">
      <button type="button" className="brand-tombol" popoverTarget="menu-brand" aria-expanded={buka} disabled={jalan}
        aria-label={`Brand ${aktif.nama}. Ganti brand${lain ? `, ${lain} perlu dicek di brand lain` : ""}`}>
        <TandaBrand b={aktif} /><span className="satu-baris">{aktif.nama}</span>
        {lain > 0 && <i className="titik" />}
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m8 9.5 4-4 4 4M8 14.5l4 4 4-4" /></svg>
      </button>
      <div id="menu-brand" ref={menu} popover="auto" className="menu-brand" onToggle={(e) => setBuka(e.newState === "open")}>
        <p className="redup kecil">Brand</p>
        <ul>{semua.map((b) => (
          <li key={b.id}>
            <button type="button" aria-current={b.id === aktif.id ? "true" : undefined} onClick={() => {
              tutup();
              if (b.id === aktif.id) return;
              mulai(async () => {
                await aksiPilihBrand(b.id);
                // Halaman detail milik brand sebelumnya, jadi kembali ke daftarnya.
                const induk = jalur.match(/^\/(konten|inbox)\/./)?.[1];
                if (induk && jalur !== "/konten/baru") router.push(`/${induk}`);
              });
            }}>
              <TandaBrand b={b} /><span className="satu-baris">{b.nama}</span>
              {b.id === aktif.id ? <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 12.5 4 4 8-9" /></svg> : b.perlu > 0 && <small>{b.perlu} perlu dicek</small>}
            </button>
          </li>
        ))}</ul>
        <Link href="/brand/baru" onClick={tutup}><span aria-hidden="true">+</span>Tambah brand</Link>
      </div>
    </div>
  );
}

/** Membuka konten brand lain, misalnya dari tautan AI, ikut memindahkan brand yang aktif. Cukup sekali saat halaman dibuka. */
export function IkutBrand({ id, perlu }: { id: number; perlu: boolean }) {
  const awal = useRef(perlu);
  useEffect(() => {
    if (!awal.current) return;
    awal.current = false;
    aksiPilihBrand(id);
  }, [id]);
  return null;
}
