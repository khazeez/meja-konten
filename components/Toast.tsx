"use client";
import { useEffect, useState } from "react";

const NAMA = "kabar";
/** Kabar singkat yang tetap tampil walau bagian halamannya dimuat ulang. */
export const kabari = (teks: string) => window.dispatchEvent(new CustomEvent(NAMA, { detail: teks }));

export function Toast() {
  const [t, setT] = useState("");
  useEffect(() => {
    let jeda: ReturnType<typeof setTimeout>;
    const dengar = (e: Event) => {
      setT((e as CustomEvent<string>).detail);
      clearTimeout(jeda);
      jeda = setTimeout(() => setT(""), 4000);
    };
    addEventListener(NAMA, dengar);
    return () => { removeEventListener(NAMA, dengar); clearTimeout(jeda); };
  }, []);
  return <div className="toast" role="status">{t && <p>{t}</p>}</div>;
}
