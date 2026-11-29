"use client";
// 단 세기's window (Kim, 11/29: 웹 단 세기에 창닫기가 없어 - 팝업으로): opened from 나의 도안집 (lib/counter openCounter) -
// on the web a window over the page with a 닫기 X (Escape and a press outside close it too); on phones its own screen
// (/count), as the tab bar's pages are.
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { MOBILE_QUERY } from "@/components/mobile/useMobile";
import { QuickCounter } from "./QuickCounter";

export function CounterHost() {
  const router = useRouter(), [open, setOpen] = useState<{ work: string | null } | null>(null);
  useEffect(() => {
    const on = (e: Event) => {
      const work = (e as CustomEvent<{ work: string | null }>).detail?.work ?? null;
      if (matchMedia(MOBILE_QUERY).matches) router.push(work ? `/count?work=${encodeURIComponent(work)}` : "/count");
      else setOpen({ work });
    };
    window.addEventListener("yarnity:counter", on);
    return () => window.removeEventListener("yarnity:counter", on);
  }, [router]);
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
