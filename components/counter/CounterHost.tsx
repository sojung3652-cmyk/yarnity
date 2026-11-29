"use client";
// 단 세기's window (Kim, 11/29: 웹 단 세기에 창닫기가 없어 - 팝업으로): opened from 나의 도안집 (lib/counter openCounter) -
// a window over the screen with a 닫기 X (Escape and a press outside close it too) - phones too (Kim, 11/29: 다른 창
// 전환되기 전에): the screen under it stays as it is. /count is still its own screen when opened by its address.
import { useEffect, useState } from "react";
import { QuickCounter } from "./QuickCounter";

export function CounterHost() {
  const [open, setOpen] = useState<{ work: string | null } | null>(null);
  useEffect(() => {
    const on = (e: Event) => {
      const work = (e as CustomEvent<{ work: string | null }>).detail?.work ?? null;
      setOpen({ work });
    };
    window.addEventListener("yarnity:counter", on);
    return () => window.removeEventListener("yarnity:counter", on);
  }, []);
  // Escape closes the window - unless one of its own sheets (초기화, 도안 연결) is up: that one closes first
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape" && !document.querySelector(".qc-dim")) setOpen(null); };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, [open]);
  if (!open) return null;
  return (
    <div className="qc-pop-dim" onClick={e => { if (e.target === e.currentTarget) setOpen(null); }}>
      <div className="qc-pop" role="dialog" aria-modal="true" aria-label="단 세기">
        <QuickCounter key={open.work ?? "-"} work={open.work} onClose={() => setOpen(null)} />
      </div>
    </div>
  );
}
