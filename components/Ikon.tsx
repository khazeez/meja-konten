import type { Platform } from "@/lib/platform";

const GLIF: Record<Platform, React.ReactNode> = {
  instagram: <><rect x="6" y="6" width="12" height="12" rx="3.6" /><circle cx="12" cy="12" r="2.8" /><path d="M15.4 8.6h.01" /></>,
  facebook: <path d="M14.8 6.6h-1.2c-1.2 0-1.9.8-1.9 2v9.6M9.2 11.8h4.8" />,
  threads: <path d="M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm0-3v4c0 2.6 3.4 2.2 3.4-1A6.4 6.4 0 1 0 15.6 17.2" />,
};
/** Penanda platform. Selalu didampingi nama atau label, jadi disembunyikan dari pembaca layar. */
export const IkonPlatform = ({ p }: { p: Platform }) => (
  <svg className={`ikon ${p}`} viewBox="0 0 24 24" aria-hidden="true"><rect className="alas" width="24" height="24" rx="7" />{GLIF[p]}</svg>
);
const GAMBAR = {
  pena: "M5 19l1-4L15.5 5.5a2 2 0 0 1 3 3L9 18zM13.5 7.5l3 3",
  jam: "M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16ZM12 8v4.5l3 1.8",
  kirim: "M20 4 4 10.5l6.5 3L13.5 20zM10.5 13.5 20 4",
  pesan: "M4 5.5h16v11H11l-4 3.5v-3.5H4z",
  tautan: "M10 14a4 4 0 0 0 5.7 0l2.8-2.8a4 4 0 0 0-5.7-5.7L11.5 6.8M14 10a4 4 0 0 0-5.7 0l-2.8 2.8a4 4 0 0 0 5.7 5.7l1.3-1.3",
  mata: "M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6ZM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5Z",
  suka: "M12 19.5S4.5 15 4.5 9.5A3.9 3.9 0 0 1 12 8a3.9 3.9 0 0 1 7.5 1.5c0 5.5-7.5 10-7.5 10Z",
  peringatan: "M12 4.5 3.5 19h17zM12 10v4M12 16.6v.01",
  kunci: "M6 11h12v8.5H6zM8.5 11V8.5a3.5 3.5 0 0 1 7 0V11",
  lonceng: "M6 17h12l-1.5-2.5V11a4.5 4.5 0 0 0-9 0v3.5zM10.5 19.5h3",
  unduh: "M12 4.5v10M8 11l4 4 4-4M5 19.5h14",
  cek: "m6 12.5 4 4 8-9",
};
/** Ikon kecil, selalu didampingi teks. Warnanya seragam; `w` hanya untuk yang perlu diperhatikan (jingga) atau sudah beres (hijau). */
export const Lambang = ({ g, w }: { g: keyof typeof GAMBAR; w?: "jingga" | "hijau" }) => (
  <span className={`lambang ${w ?? ""}`} aria-hidden="true"><svg viewBox="0 0 24 24"><path d={GAMBAR[g]} /></svg></span>
);
export const Logo = () => (
  <span className="logo">
    <svg viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="8.5" /><path d="M7 24V12.2a4.5 4.5 0 0 1 9 0V24" /><path className="muda" d="M16 24V12.2a4.5 4.5 0 0 1 9 0V24" /></svg>
    Meja Konten
  </span>
);
