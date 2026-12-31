import "@fontsource-variable/plus-jakarta-sans/wght.css";
import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Meja Konten", template: "%s | Meja Konten" },
  robots: { index: false, follow: false },
  icons: "/ikon.svg",
};
export const viewport: Viewport = {
  width: "device-width", initialScale: 1, viewportFit: "cover",
  themeColor: [{ media: "(prefers-color-scheme: light)", color: "#f5f9fc" }, { media: "(prefers-color-scheme: dark)", color: "#0c151c" }],
};
export default function Akar({ children }: { children: React.ReactNode }) {
  return <html lang="id"><body>{children}</body></html>;
}
