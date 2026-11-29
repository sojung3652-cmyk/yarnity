"use client";
// The phone's tab bar (Kim, 11/29: 폰 화면 아래 탭, 시안 C): fixed at the bottom of every phone screen (767px and
// narrower; the web is untouched) - 홈 · 도안집 (My Page's 나의 도안집) · 단 세기 · Handbook · Yarni (opens Yarni,
// as the round badge did). It takes the place of the top bar's ··· menu and of the home's four menu buttons.
// No band and no line (Kim, 11/29: 언더바 디자인 너무 구려): the screen's own paper fading in, thin line icons and
// small words in one letter; the tab you are on dark with one small gold dot under its word, the rest soft grey;
// Yarni's icon the gold star.
// Screens that take the whole screen (the 3D work screen, the glossary over a page, the opening) cover it - they sit
// above it (z-index) and phone-tabbar.css hides it under them.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useApp } from "@/components/AppProvider";
import { usePhone } from "./useMobile";
import "./phone-tabbar.css";

const I = { fill: "none", stroke: "currentColor", strokeWidth: 1.5, strokeLinecap: "round", strokeLinejoin: "round" } as const;
const ICONS = {
  home: <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10.8 12 4l8 6.8" {...I} /><path d="M6 9.4V20h12V9.4" {...I} /><path d="M10 20v-5.5h4V20" {...I} /></svg>,
  // an open book
  book: <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6.5c-2-1.6-4.8-2-8-1.6v13.4c3.2-.4 6 0 8 1.6 2-1.6 4.8-2 8-1.6V4.9c-3.2-.4-6 0-8 1.6Z" {...I} /><path d="M12 6.5v13.4" {...I} /></svg>,
  // tally marks: four strokes and one across (counting rows)
  count: <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 6v12M10.2 6v12M13.8 6v12M17.5 6v12" {...I} /><path d="M4 15.2 20 8.8" {...I} /></svg>,
  // a closed book with a ribbon
  handbook: <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4.5h11.5a.5.5 0 0 1 .5.5v14.5H7.5A1.5 1.5 0 0 1 6 18V4.5Z" {...I} /><path d="M6 18a1.5 1.5 0 0 1 1.5-1.5H18" {...I} /><path d="M14 4.5v5l-1.5-1-1.5 1v-5" {...I} /></svg>,
  // the gold star (always gold)
  star: <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.2 13.9 10.1 20.8 12 13.9 13.9 12 20.8 10.1 13.9 3.2 12 10.1 10.1Z" {...I} /></svg>,
};

export function PhoneTabBar() {
  const phone = usePhone(), path = usePathname(), { chat, setChat } = useApp();
  // Yarni's own page (/ai) is a screen of its own
  if (!phone || path === "/ai" || path.startsWith("/ai/")) return null;
  const yarni = !!chat.open;
  const at = (on: boolean) => (on && !yarni ? "page" : undefined);
  const mine = path === "/my" || (path.startsWith("/my/")) || path === "/mine" || path === "/library" || path === "/pattern" || path === "/track";
  return (
    <nav className="ptab" aria-label="주 메뉴">
      <Link className="ptab-t" href="/" aria-current={at(path === "/")}><i className="ptab-mark" aria-hidden="true" />{ICONS.home}<span>홈</span></Link>
      <Link className="ptab-t" href="/my" aria-current={at(mine)}><i className="ptab-mark" aria-hidden="true" />{ICONS.book}<span>도안집</span></Link>
      <Link className="ptab-t" href="/count" aria-current={at(path === "/count")}><i className="ptab-mark" aria-hidden="true" />{ICONS.count}<span>단 세기</span></Link>
      <Link className="ptab-t" href="/glossary" aria-current={at(path === "/glossary" || path.startsWith("/glossary/"))} lang="en"><i className="ptab-mark" aria-hidden="true" />{ICONS.handbook}<span>Handbook</span></Link>
      <button type="button" className="ptab-t ptab-yarni" aria-current={yarni ? "page" : undefined} aria-label="Yarni에게 물어보기"
        onClick={() => setChat(c => ({ ...c, open: true }))}><i className="ptab-mark" aria-hidden="true" />{ICONS.star}<span lang="en">Yarni</span></button>
    </nav>
  );
}
