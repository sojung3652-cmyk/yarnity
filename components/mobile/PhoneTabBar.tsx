"use client";
// The phone's tab bar: fixed at the bottom of every phone screen (767px and narrower; the web is untouched). It follows
// the web's NavBar (Kim, 11/29: 웹의 형식을 따라가도록) - Home · My Page · Handbook · New Pattern, in its words and
// letters - and Yarni at the end (the web's round Yarni badge). 단 세기 is inside My Page's 나의 도안집 (lib/counter).
// Its look is the web NavBar's own (Kim, 11/29: 색이랑 레이아웃만 따와), at the bottom: ivory with a light blur, a warm
// grey line and a soft shadow on its top edge, the items in one centred row in the NavBar's ink, the tab you are on
// in its softer ink with its underline. Icons only (Kim: 차라리 글자를 없애봐 - the words are still read out);
// Yarni's icon the gold star (the web's Yarni badge).
// Screens that take the whole screen (the 3D work screen, the glossary over a page, the opening) cover it - they sit
// above it (z-index) and phone-tabbar.css hides it under them.
import Link from "next/link";
import { usePathname } from "next/navigation";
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
  // the gold star (always gold)
  star: <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.2 13.9 10.1 20.8 12 13.9 13.9 12 20.8 10.1 13.9 3.2 12 10.1 10.1Z" {...I} /></svg>,
};

export function PhoneTabBar() {
  const phone = usePhone(), path = usePathname(), { chat, setChat } = useApp(), book = useBook();
  // Yarni's own page (/ai) is a screen of its own
  if (!phone || path === "/ai" || path.startsWith("/ai/")) return null;
  const yarni = !!chat.open;
  const at = (on: boolean) => (on && !yarni ? "page" : undefined);
  // My Page: its pages, 단 세기 and a work's own pages (도안 보기, 따라 뜨기) opened from it
  const mine = path === "/my" || path.startsWith("/my/") || path === "/mine" || path === "/library" || path === "/count" || path === "/pattern" || path === "/track";
  const mark = <i className="ptab-mark" aria-hidden="true" />;
  return (
    <nav className="ptab" aria-label="주 메뉴" lang="en">
      <Link className="ptab-t" href="/" aria-current={at(path === "/")}>{mark}{ICONS.home}<span className="sr">Home</span></Link>
      <Link className="ptab-t" href="/my" aria-current={at(mine)}>{mark}{ICONS.book}<span className="sr">My Page</span></Link>
      <Link className="ptab-t" href="/glossary" aria-current={at(path === "/glossary" || path.startsWith("/glossary/"))}>{mark}{ICONS.handbook}<span className="sr">Handbook</span></Link>
      <button type="button" className="ptab-t" aria-current={at(path === "/new")} onClick={book.newPattern}>{mark}{ICONS.pen}<span className="sr">New Pattern</span></button>
      <button type="button" className="ptab-t ptab-yarni" aria-current={yarni ? "page" : undefined} aria-label="Yarni에게 물어보기"
        onClick={() => setChat(c => ({ ...c, open: true }))}>{mark}{ICONS.star}<span className="sr">Yarni</span></button>
    </nav>
  );
}
