"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
/** Memuat ulang data selama konten sedang dikirim. */
export function Segarkan({ aktif }: { aktif: boolean }) {
  const r = useRouter();
  useEffect(() => {
    if (!aktif) return;
    const t = setInterval(() => r.refresh(), 5000);
    return () => clearInterval(t);
  }, [aktif, r]);
  return null;
}
