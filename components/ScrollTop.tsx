"use client";
// 위로 가기 (Kim: every place that scrolls, once it is scrolled, a small arrow at its lower right - Kim, 11/30: 모두 우측에). One button for
// the whole site: it follows whatever was scrolled last - the page itself or a scrolling box inside it (the 3D
// screen's right column, a list) - and sits at that box's lower right corner, above the round badges where they are. Back at the top, it goes.
import { useEffect, useRef, useState } from "react";

const MIN = 160; // scrolled this far (px) before the arrow shows
const SIZE = 30; // its own width and height (app/patches.css .scroll-top)

export function ScrollTop() {
  const target = useRef<Element | Window | null>(null);
  const [at, setAt] = useState<{ left: number; top: number } | null>(null);

  useEffect(() => {
    const place = () => {
      const t = target.current; if (!t) { setAt(null); return; }
      // phones: above the tab bar (mobile/PhoneTabBar)
      const foot = document.querySelector<HTMLElement>(".ptab")?.offsetHeight ?? 0, W = document.documentElement.clientWidth, H = window.innerHeight;
      // where a round badge (Yarni, 단 카운터), the counter's window or a screen's own button is fixed: over it, in line with a badge
      const clear = (left: number, top: number) => {
        for (let k = 0; k < 3; k++) for (const b of document.querySelectorAll<HTMLElement>(".ai-badge, .qc-float, .cloth-next")) {
          const r = b.getBoundingClientRect(); const cs = getComputedStyle(b);
          if (!r.width || cs.visibility === "hidden" || cs.position !== "fixed") continue;
          if (left < r.right + 6 && left + SIZE > r.left - 6 && top < r.bottom + 6 && top + SIZE > r.top - 6) { top = r.top - SIZE - 12; if (r.width < 80) left = r.left + r.width / 2 - SIZE / 2; }
        }
        return { left: Math.round(left), top: Math.round(top) };
      };
      if (t === window) { setAt(window.scrollY > MIN ? clear(W - 16 - SIZE, H - 50 - foot) : null); return; }
      const el = t as HTMLElement;
      // the box gone or hidden (Kim: an arrow left over the bag once the 3D screen closed): no arrow
      if (!el.isConnected || !el.getClientRects().length || el.scrollTop <= MIN) { target.current = null; setAt(null); return; }
      const r = el.getBoundingClientRect(), bar = el.offsetWidth - el.clientWidth;
      setAt(r.height > 200 ? clear(Math.min(W - 6 - SIZE, r.right - bar - 10 - SIZE), Math.min(H - 44 - foot, r.bottom - 42)) : null);
    };
    // the box can close or move without a scroll (a screen closing, a page changing): looked at again now and then
    const iv = window.setInterval(() => { if (target.current && target.current !== window) place(); }, 400);
    const onScroll = (e: Event) => {
      const t = e.target === document || e.target === document.documentElement ? window : e.target as Element;
      if (t !== window && !((t as HTMLElement).clientHeight > 200)) return; // small lists, inputs: no arrow
      target.current = t; place();
    };
    document.addEventListener("scroll", onScroll, { capture: true, passive: true });
    window.addEventListener("resize", place);
    return () => { window.clearInterval(iv); document.removeEventListener("scroll", onScroll, { capture: true }); window.removeEventListener("resize", place); };
  }, []);

  if (!at) return null;
  const up = () => { const t = target.current; if (t === window) window.scrollTo({ top: 0, behavior: "smooth" }); else (t as HTMLElement | null)?.scrollTo({ top: 0, behavior: "smooth" }); };
  return (
    <button type="button" className={"scroll-top" + (target.current === window ? " is-page" : "")} style={{ left: at.left, top: at.top }} aria-label="맨 위로" title="맨 위로" onClick={up}>
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6" /></svg>
    </button>
  );
}
