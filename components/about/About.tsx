"use client";
// About (Kim): the film, the six ways in as small stitched cards (도안 만들기's first page's cloth patch, the name only), and
// what Yarnity does told in plain sentences - no slogans (Kim, 11/30: 쓸데없는 문구 줄이고, 아래에 말로 풀어서, 프로페셔널하게).
// /new is opened as the NavBar's New Pattern opens it (the book rises over this page and sinks back to it); Yarni and
// the counter as their own round badges open them.
import Link from "next/link";
import type { MouseEvent } from "react";
import { useApp } from "@/components/AppProvider";
import { useBook } from "@/components/Book/BookProvider";
import { openCounter } from "@/lib/counter";
import { TERMS } from "@/lib/glossary";
import { KNOWHOW } from "@/src/data/dictionary/knowhow";
import { TROUBLES } from "@/src/data/dictionary/trouble";
import { YARNS } from "@/src/data/dictionary/yarns";
import { AboutFilm } from "./AboutFilm";
import "./about.css";

type Card = { title: string; href?: string; open?: () => void };

export function About() {
  const book = useBook(), { setChat } = useApp();
  // a plain press raises the book here; a new tab or window (ctrl, middle button) is the link's own
  const toNew = (e: MouseEvent) => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; e.preventDefault(); book.newPattern(); };
  const cards: Card[] = [
    { title: "도안 만들기", href: "/new" },
    { title: "도안 올리기", href: "/new" },
    { title: "나의 도안집", href: "/my" },
    { title: "뜨개 사전", href: "/glossary" },
    { title: "Yarni와 상의", open: () => setChat(c => ({ ...c, open: true })) },
    { title: "단 카운터", open: () => openCounter() },
  ];
  return (
    <main className="ab" id="view-about">
      <header className="ab-head">
        <p className="ab-eye" lang="en">About Yarnity</p>
        <h1 className="ab-title">나만의 코바늘 도안 스튜디오</h1>
      </header>
      <AboutFilm paused={book.floating} />
      <ul className="ab-grid" aria-label="Yarnity의 기능">
        {cards.map(c => (
          <li key={c.title}>
            {c.href
              ? <Link className="ab-card" href={c.href} onClick={c.href === "/new" ? toNew : undefined}>{c.title}</Link>
              : <button type="button" className="ab-card" aria-haspopup="dialog" onClick={c.open}>{c.title}</button>}
          </li>
        ))}
      </ul>
      <div className="ab-text">
        <p>Yarnity는 뜨개 도안을 만들고 관리하는 도안 스튜디오입니다. 실과 바늘, 완성 크기를 정하면 게이지를 바탕으로 코 수와 단 수를 계산하여 단별 설명과 기호 도안을 작성하고, 완성될 모습을 3D로 보여 줍니다.</p>
        <p>이미 가지고 있는 도안은 PDF나 사진으로 올려 나의 도안집에 보관합니다. 직접 만든 도안과 가져온 도안을 한곳에서 관리하며, 뜨는 중인 작품과 완성한 작품을 구분합니다. 뜨는 동안에는 단 카운터가 지금 뜨는 단을 기록합니다.</p>
        <p>뜨개 사전에는 용어 {TERMS.length}개와 뜨개 상식 {KNOWHOW.length}편, 실 {YARNS.length}종, 자주 묻는 질문 {TROUBLES.length}개가 정리되어 있습니다. 작업 중에 막히는 단계는 AI 뜨개친구 Yarni에게 질문할 수 있습니다.</p>
      </div>
      <p className="ab-cta">
        {/* the desk's own start button (globals.css .hero-start), set in the page instead of on the desk */}
        <Link className="hero-start" href="/new" lang="en" onClick={toNew}>
          <span>Start making my own pattern book</span>
          <svg className="arrow" viewBox="0 0 24 12" aria-hidden="true"><path d="M1 6h21M17 1.5 22 6l-5 4.5" fill="none" stroke="currentColor" strokeWidth="1" vectorEffect="non-scaling-stroke" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </Link>
      </p>
    </main>
  );
}
