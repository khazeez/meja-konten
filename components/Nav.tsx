"use client";
import { Logo } from "./Ikon";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { BrandRingkas } from "@/lib/brand";
import { PilihBrand } from "./PilihBrand";

const MENU = [
  ["/", "Beranda", "M4 11.5 12 5l8 6.5V20h-5.5v-5h-5v5H4z"],
  ["/konten", "Konten", "M5 4h14v16H5zM8.5 8.5h7M8.5 12h7M8.5 15.5h4"],
  ["/kalender", "Kalender", "M4 6h16v14H4zM4 10.5h16M8.5 3.5V8M15.5 3.5V8"],
  ["/statistik", "Statistik", "M5 20v-7M12 20V4M19 20v-11"],
  ["/inbox", "Pesan", "M4 5h16v14H4zM4 13.5h4.5l1.5 2.5h4l1.5-2.5H20"],
  ["/pengaturan", "Pengaturan", "M4 7.5h9M17 7.5h3M4 16.5h3M11 16.5h9M15 5v5M9 14v5"],
] as const;

export function Nav({ pesan, brand }: { pesan: number; brand: { aktif: BrandRingkas; semua: BrandRingkas[] } }) {
  const jalur = usePathname();
  return (
    <div className="bilah">
      <header className="atas"><Logo /><PilihBrand {...brand} /></header>
      <nav className="nav" aria-label="Menu utama">
      {MENU.map(([href, nama, d]) => {
        const aktif = href === "/" ? jalur === "/" : jalur.startsWith(href) || (href === "/konten" && ["/pustaka", "/persetujuan", "/ide"].includes(jalur));
        return (
          <Link key={href} href={href} className={href === "/statistik" ? "lebar" : undefined} aria-current={aktif ? "page" : undefined}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>
            <span>{nama}</span>
            {href === "/inbox" && pesan > 0 && <b className="lencana" aria-label={`${pesan} belum dibaca`}>{pesan}</b>}
          </Link>
        );
      })}
      </nav>
    </div>
  );
}
