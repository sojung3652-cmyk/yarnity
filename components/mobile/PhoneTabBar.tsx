"use client";
// The phone's tab bar: fixed at the bottom of every phone screen (767px and narrower; the web is untouched), drawn
// as Kim's picture (11/29): 홈 · Handbook · 도안집 (My Page's 나의 도안집) · 새 도안 · Yarni (opens Yarni, as the web's
// round badge does) - thin line icons only (the words are read out), spread across the width, on the screen's
// own plain ivory with no line or shadow; warm grey, not gold (Kim, 11/29), the tab you are on a deeper grey; the icons
// float up one after another when the bar first appears. 단 세기 is inside 나의 도안집 (lib/counter).
// Screens that take the whole screen (the 3D work screen, the glossary over a page, the opening) cover it - they sit
// above it (z-index) and phone-tabbar.css hides it under them.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useApp } from "@/components/AppProvider";
import { useBook } from "@/components/Book/BookProvider";
import { usePhone } from "./useMobile";
import "./phone-tabbar.css";

const I = { fill: "none", stroke: "currentColor", strokeWidth: 1.5, strokeLinecap: "round", strokeLinejoin: "round" } as const;
const ICONS = {
  home: <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10.8 12 4l8 6.8" {...I} /><path d="M6 9.4V20h12V9.4" {...I} /><path d="M10 20v-5.5h4V20" {...I} /></svg>,
  // an open book
  book: <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6.5c-2-1.6-4.8-2-8-1.6v13.4c3.2-.4 6 0 8 1.6 2-1.6 4.8-2 8-1.6V4.9c-3.2-.4-6 0-8 1.6Z" {...I} /><path d="M12 6.5v13.4" {...I} /></svg>,
  // a pencil drawing a line (a new pattern)
  pen: <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15.5 4.5 19.5 8.5 9 19H5v-4Z" {...I} /><path d="M13.5 6.5 17.5 10.5" {...I} /></svg>,
  // a closed book with a ribbon
  handbook: <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4.5h11.5a.5.5 0 0 1 .5.5v14.5H7.5A1.5 1.5 0 0 1 6 18V4.5Z" {...I} /><path d="M6 18a1.5 1.5 0 0 1 1.5-1.5H18" {...I} /><path d="M14 4.5v5l-1.5-1-1.5 1v-5" {...I} /></svg>,
  // About: an i in a ring
  about: <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.2" {...I} /><path d="M12 11v5" {...I} /><path d="M12 8h.01" {...I} strokeWidth={2} /></svg>,
  // the gold star (always gold)
  star: <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.2 13.9 10.1 20.8 12 13.9 13.9 12 20.8 10.1 13.9 3.2 12 10.1 10.1Z" {...I} /></svg>,
};

export function PhoneTabBar() {
  const phone = usePhone(), path = usePathname(), { chat, setChat } = useApp(), book = useBook();
  // 플로팅 (Kim, 11/29: 처음 등장할 때): the icons float up one after another the first time the bar is shown, then
  // stay still - also when it comes back from under a full screen (the 3D work screen)
  const [shown, setShown] = useState(false);
  // Yarni's own page (/ai) is a screen of its own
  if (!phone || path === "/ai" || path.startsWith("/ai/")) return null;
  const yarni = !!chat.open;
  const at = (on: boolean) => (on && !yarni ? "page" : undefined);
  // My Page: its pages, 단 세기 and a work's own pages (도안 보기, 따라 뜨기) opened from it
  const mine = path === "/my" || path.startsWith("/my/") || path === "/mine" || path === "/library" || path === "/count" || path === "/pattern" || path === "/track";
  return (
    <nav className={"ptab" + (shown ? " is-shown" : "")} aria-label="주 메뉴" onAnimationEnd={e => { if (e.animationName === "ptab-rise" && (e.target as HTMLElement).parentElement?.lastElementChild === e.target) setShown(true); }}>
      {/* Kim's picture (11/29): 홈 · Handbook · 도안집 · 새 도안 · Yarni, gold line icons - the words only read out (Kim: 문구는
          삭제하고 아이콘만), the icons floating up when the bar first appears (Kim) */}
      <Link className="ptab-t" href="/" aria-current={at(path === "/")}>{ICONS.home}<span className="sr">홈</span></Link>
      <Link className="ptab-t" href="/glossary" aria-current={at(path === "/glossary" || path.startsWith("/glossary/"))}>{ICONS.book}<span className="sr" lang="en">Handbook</span></Link>
      <Link className="ptab-t" href="/my" aria-current={at(mine)}>{ICONS.handbook}<span className="sr">도안집</span></Link>
      <button type="button" className="ptab-t" aria-current={at(path === "/new")} onClick={book.newPattern}>{ICONS.pen}<span className="sr">새 도안</span></button>
      {/* About, after 새 도안 as on the web's NavBar (Kim, 11/30); Yarni keeps the corner */}
      <Link className="ptab-t" href="/about" aria-current={at(path === "/about")}>{ICONS.about}<span className="sr" lang="en">About</span></Link>
      <button type="button" className="ptab-t ptab-yarni" aria-current={yarni ? "page" : undefined} aria-label="Yarni에게 물어보기"
        onClick={() => setChat(c => ({ ...c, open: true }))}>
        {/* Yarni: Kim's embroidered gold star (public/mobile/star_square.webp - diary/star.webp set on a square, not stretched) */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="ptab-star" src="/mobile/star_square.webp" alt="" width={26} height={26} /><span className="sr" lang="en">Yarni</span></button>
    </nav>
  );
}
