"use client";
// The home goes on to About under it (Kim, 11/30): a small arrow at the foot of the first screen that says so - pressed,
// it goes down there; gone as soon as the page has moved. Phones: the page scrolls; the web: the home's own box (.oh).
import { useEffect, useState } from "react";
import "./scrollHint.css";

export function ScrollHint({ box, to }: { /** the box that scrolls; none: the page */ box?: () => HTMLElement | null; to: string }) {
  const [gone, setGone] = useState(false);
  useEffect(() => {
    const el = box?.() ?? null, at = () => setGone((el ? el.scrollTop : window.scrollY) > 24), on: HTMLElement | Window = el ?? window;
    at(); on.addEventListener("scroll", at, { passive: true });
    return () => on.removeEventListener("scroll", at);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <button type="button" className={"sc-hint" + (gone ? " is-gone" : "")} aria-label="About Yarnity로 내려가기" tabIndex={gone ? -1 : undefined}
      onClick={e => {
        e.stopPropagation(); e.currentTarget.blur();
        // the box itself is moved, not the section asked into view: that stopped a few px down as the arrow went away
        const el = box?.() ?? null, at = document.getElementById(to); if (!at) return;
        const top = at.getBoundingClientRect().top - (el ? el.getBoundingClientRect().top - el.scrollTop : -window.scrollY);
        (el ?? window).scrollTo({ top, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
      }}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6.5 9.5 5.5 5.5 5.5-5.5" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
    </button>
  );
}
