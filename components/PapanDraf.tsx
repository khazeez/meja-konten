"use client";
import { createContext, useCallback, useContext, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { LABEL_STATUS, NAMA, type Platform, type Status } from "@/lib/platform";
import { IkonPlatform } from "./Ikon";

const Kotor = createContext<{ kotor: string[]; tandai: (id: string, ya: boolean) => void }>({ kotor: [], tandai: () => {} });
/** Draf mana saja yang punya perubahan belum disimpan, supaya aksi bersama tidak menimpanya. */
export const useKotor = () => useContext(Kotor);

type Tab = { id: string; p: Platform; status: Status; isi: ReactNode };

/** Satu platform tampil bergantian. Semua editor tetap terpasang supaya tulisan tidak hilang saat pindah tab. */
export function PapanDraf({ tab, awal }: { tab: Tab[]; awal?: string }) {
  const [pilih, setPilih] = useState<string>(awal ?? "");
  const [kotor, setKotor] = useState<string[]>([]);
  const tombol = useRef<(HTMLButtonElement | null)[]>([]);
  const aktif = tab.find((t) => t.p === pilih) ?? tab[0];
  const tandai = useCallback((id: string, ya: boolean) =>
    setKotor((l) => (l.includes(id) === ya ? l : ya ? [...l, id] : l.filter((x) => x !== id))), []);
  const nilai = useMemo(() => ({ kotor, tandai }), [kotor, tandai]);
  const buka = (p: Platform) => { setPilih(p); history.replaceState(null, "", `?p=${p}`); };
  const papanTik = (e: KeyboardEvent, i: number) => {
    const n = e.key === "ArrowRight" ? i + 1 : e.key === "ArrowLeft" ? i - 1 : -1;
    if (!tab[n]) return;
    buka(tab[n].p);
    tombol.current[n]?.focus();
  };
  return (
    <Kotor value={nilai}>
      {tab.length > 1 && (
        <div className="tab-platform" role="tablist" aria-label="Platform">
          {tab.map((t, i) => (
            <button key={t.id} type="button" role="tab" id={`tab-${t.p}`} aria-controls={t.p} aria-selected={t === aktif} tabIndex={t === aktif ? 0 : -1}
              ref={(el) => { tombol.current[i] = el; }} onClick={() => buka(t.p)} onKeyDown={(e) => papanTik(e, i)}>
              <IkonPlatform p={t.p} />
              <span><strong>{NAMA[t.p]}</strong><small className={t.status}>{kotor.includes(t.id) ? "Belum disimpan" : LABEL_STATUS[t.status]}</small></span>
            </button>
          ))}
        </div>
      )}
      {tab.map((t) => <div key={t.id} id={t.p} role={tab.length > 1 ? "tabpanel" : undefined} aria-label={NAMA[t.p]} hidden={t !== aktif}>{t.isi}</div>)}
    </Kotor>
  );
}
