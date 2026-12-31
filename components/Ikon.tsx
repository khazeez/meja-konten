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
export const Logo = () => (
  <span className="logo">
    <svg viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="9" /><path d="M8.5 10.5h15M8.5 16h15M8.5 21.5h8" /></svg>
    Meja Konten
  </span>
);
