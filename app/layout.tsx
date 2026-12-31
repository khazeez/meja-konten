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
  themeColor: [{ media: "(prefers-color-scheme: light)", color: "#fafcfd" }, { media: "(prefers-color-scheme: dark)", color: "#0a1424" }],
};
export default function Akar({ children }: { children: React.ReactNode }) {
  return <html lang="id"><body>{children}</body></html>;
}
