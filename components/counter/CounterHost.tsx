"use client";
// 단 세기's window (Kim, 11/29), opened from the 단 카운터 badge or a work's popup (lib/counter openCounter), half the
// size it was (Kim: 반 사이즈로, 너무 쓸데없이 커).
//  - the web: a small window at the lower right, above the badges, with no dimming; it stays up across pages and a
//    reload (Kim: 항상 팝업으로 띄워 놓을 수 있게) until its 닫기 X or a press outside it (Kim: 팝업 외부를 누르면 꺼지게).
//  - phones: over the screen on a dimmed page (a press outside or Escape closes it); the screen under it stays as it is.
// /count is still its own screen when opened by its address.
import { useEffect, useState } from "react";
import { MOBILE_QUERY } from "@/components/mobile/useMobile";
import { QuickCounter } from "./QuickCounter";

const KEEP = "iyarn.counter.open"; // the web: left open last time -> open again
const keep = (on: boolean) => { try { localStorage.setItem(KEEP, on ? "1" : "0"); } catch { /* storage off */ } };

export function CounterHost() {
  const [open, setOpen] = useState<{ work: string | null } | null>(null), [phone, setPhone] = useState(false);
  useEffect(() => {
    const ph = matchMedia(MOBILE_QUERY).matches; setPhone(ph);
    if (!ph && localStorage.getItem(KEEP) === "1") setOpen({ work: null });
    const on = (e: Event) => {
      const work = (e as CustomEvent<{ work: string | null }>).detail?.work ?? null;
      const ph2 = matchMedia(MOBILE_QUERY).matches; setPhone(ph2);
      if (!ph2) keep(true);
      setOpen({ work });
    };
    window.addEventListener("yarnity:counter", on);
    return () => window.removeEventListener("yarnity:counter", on);
  }, []);
  // the web: a press outside the window closes it too (Kim, 11/29: 팝업 외부를 누르면 꺼지게) - not a press on the 단 카운터
  // badge (it opens it) or on the window's own sheets
  useEffect(() => {
    if (!open || phone) return;
    const down = (e: PointerEvent) => {
      const t = e.target as Element | null;
      if (!t || t.closest(".qc-float, .ct-badge, .qc-dim")) return;
      keep(false); setOpen(null);
    };
    document.addEventListener("pointerdown", down);
    return () => document.removeEventListener("pointerdown", down);
  }, [open, phone]);
  // Escape closes the phone's window - unless one of its own sheets is up: that one first
  useEffect(() => {
    if (!open || !phone) return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape" && !document.querySelector(".qc-dim")) setOpen(null); };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, [open, phone]);
  if (!open) return null;
  // closing forgets it (the web opens it again on the next page or reload only while it was left up)
  const close = () => { keep(false); setOpen(null); };
  const counter = <QuickCounter key={open.work ?? "-"} work={open.work} onClose={close} />;
  if (!phone) return <div className="qc-pop qc-float" role="dialog" aria-label="단 카운터">{counter}</div>;
  return (
    <div className="qc-pop-dim" onClick={e => { if (e.target === e.currentTarget) close(); }}>
      <div className="qc-pop" role="dialog" aria-modal="true" aria-label="단 카운터">{counter}</div>
    </div>
  );
}
