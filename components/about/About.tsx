"use client";
// About (Kim): the film, then 주요 기능 as a short plain list - no slogans, no buttons on it (Kim, 11/30) - and the way in.
// /new is opened as the NavBar's New Pattern opens it (the book rises over this page and sinks back to it).
import Link from "next/link";
import type { MouseEvent } from "react";
import { useBook } from "@/components/Book/BookProvider";
import { TERMS } from "@/lib/glossary";
import { KNOWHOW } from "@/src/data/dictionary/knowhow";
import { TROUBLES } from "@/src/data/dictionary/trouble";
import { YARNS } from "@/src/data/dictionary/yarns";
import { AboutFilm } from "./AboutFilm";
import "./about.css";

const FEATURES: [string, string][] = [
  ["도안 만들기", "코 수 자동 계산 · 기호 도안 · 3D"],
  ["도안 올리기", "가지고 있는 PDF · 사진 도안 가져오기"],
  ["나의 도안집", "도안 보관 · 뜨는 중 / 완성 관리"],
  ["뜨개 사전", `용어 ${TERMS.length} · 상식 ${KNOWHOW.length} · 실 ${YARNS.length} · FAQ ${TROUBLES.length}`],
  ["Yarni와 상의", "막히는 단계를 AI 뜨개친구에게 질문"],
  ["단 카운터", "지금 뜨는 단 기록"],
];

export function About() {
  const book = useBook();
  // a plain press raises the book here; a new tab or window (ctrl, middle button) is the link's own
  const toNew = (e: MouseEvent) => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; e.preventDefault(); book.newPattern(); };
  return (
    <main className="ab" id="view-about">
      <h1 className="ab-eye" lang="en">About Yarnity</h1>
      <AboutFilm paused={book.floating} />
      <section className="ab-feat" aria-labelledby="abFeat">
        <h2 className="ab-h2" id="abFeat">주요 기능</h2>
        <dl className="ab-list">
          {FEATURES.map(([name, what]) => <div key={name}><dt>{name}</dt><dd>{what}</dd></div>)}
        </dl>
      </section>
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
