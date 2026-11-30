"use client";
// The book. Uses the WebGL (React Three Fiber) book when the browser can render it, otherwise the
// original CSS 3D book. The mode and the open/closed/wizard state come from BookProvider (root layout).
import dynamic from "next/dynamic";
import { Component, useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import "./Book.css";
import { BookCSS } from "./BookCSS";
import { useBook } from "./BookProvider";
import { useMobile } from "@/components/mobile/useMobile";
import { openingOver } from "@/lib/openingOver";

// three.js touches window/WebGL at import time, so it is never server-rendered.
const Book3D = dynamic(() => import("./three/Book3D"), { ssr: false, loading: () => null });

// Any runtime failure inside the 3D tree (shader compile, context creation...) drops to the CSS book.
class Fallback extends Component<{ onError: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(e: unknown) { console.warn("[Book3D] falling back to CSS book:", e); noteFail(e); this.props.onError(); }
  render() { return this.state.failed ? null : this.props.children; }
}

// Why the 3D book gave up, kept so a phone we cannot debug can show it: open /?book=why on that phone.
const FAIL_KEY = "book.fail";
function noteFail(e: unknown) {
  const m = e instanceof Error ? `${e.name}: ${e.message}\n${(e.stack ?? "").split("\n").slice(0, 4).join("\n")}` : String(e);
  try { localStorage.setItem(FAIL_KEY, `${new Date().toISOString()}\n${m}`); } catch {}
}
function Why() {
  let saved = "(기록 없음)", gl = "?";
  try { saved = localStorage.getItem(FAIL_KEY) ?? saved; } catch {}
  try { const c = document.createElement("canvas"), g2 = c.getContext("webgl2"), g = g2 || c.getContext("webgl"); gl = g2 ? "webgl2" : g ? "webgl1" : "none"; g?.getExtension("WEBGL_lose_context")?.loseContext(); } catch (e) { gl = String(e); }
  return <pre style={{ position: "fixed", inset: "auto 8px 90px", zIndex: 99999, background: "#fff", color: "#6B625B", font: "11px/1.4 monospace", padding: 10, whiteSpace: "pre-wrap", wordBreak: "break-all", border: "1px solid #999", borderRadius: 6 }}>{`${gl}\n${navigator.userAgent}\n\n${saved}`}</pre>;
}

/** Other pages than the home: the book under them is made ready when the hand rests (no pointer, scroll or key for
 *  1.4s, 2s after the page came), or as soon as something that raises it is pointed at - it held the page 0.2-0.5s right
 *  as the page opened (Kim, 11/30: 렉). Called before that, it is made then. */
function useQuiet(on: boolean) {
  const [quiet, setQuiet] = useState(false);
  useEffect(() => {
    if (!on || quiet) return;
    let t = window.setTimeout(() => setQuiet(true), 2000);
    const again = () => { window.clearTimeout(t); t = window.setTimeout(() => setQuiet(true), 1400); };
    const near = (e: Event) => { if ((e.target as Element | null)?.closest?.(".ynav-link, .ynav-plink, .my-newslot, .ab-cta")) setQuiet(true); };
    const evs = ["pointermove", "pointerdown", "wheel", "scroll", "keydown"] as const;
    evs.forEach(k => window.addEventListener(k, again, { passive: true, capture: true })); document.addEventListener("pointerover", near, { passive: true });
    return () => { window.clearTimeout(t); evs.forEach(k => window.removeEventListener(k, again, { capture: true })); document.removeEventListener("pointerover", near); };
  }, [on, quiet]);
  return quiet;
}

export function Book() {
  const b = useBook(), m = useMobile();
  // not while the opening plays (lib/openingOver) - unless the book is called; once there it stays
  const over = useSyncExternalStore(openingOver.subscribe, openingOver.get, () => false);
  const [begun, setBegun] = useState(false), quiet = useQuiet(!begun && b.mode === "3d" && m === false && (b.view === "hidden" || (over && b.view === "closed")));
  // (the CSS book costs nothing: at once)
  if (!begun && b.mode !== "pending" && (quiet || b.view === "home" || b.view === "wizard" || b.mode === "css")) setBegun(true);
  const why = typeof location !== "undefined" && new URLSearchParams(location.search).get("book") === "why";
  // phones have no book (their own screens: components/mobile/MobileHomeScreen.tsx, MobileFlowWizard.tsx):
  // nothing here until the screen is known to be wide, so the three.js chunk is never even requested on a phone
  if (b.mode === "pending" || m !== false || !begun) return null;
  if (b.mode === "css") return <div className="book-css-slot">{why && <Why />}<BookCSS open={b.view === "home"} setOpen={v => (v ? b.open() : b.close())} /></div>;
  return (
    <Fallback onError={() => b.setMode("css")}>
      {why && <Why />}
      <Book3D onFail={why => { noteFail(why ?? "webglcontextlost"); b.setMode("css"); }} />
    </Fallback>
  );
}
