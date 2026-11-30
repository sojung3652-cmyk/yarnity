"use client";
// About (Kim): the film, what Yarnity does told in plain sentences, 주요 기능 under them in one line of plain words - no
// slogans, no buttons on it (Kim, 11/30) - and the way in.
// /new is opened as the NavBar's New Pattern opens it (the book rises over this page and sinks back to it).
import Link from "next/link";
import { useEffect, useRef, useState, type MouseEvent } from "react";
import { useBook } from "@/components/Book/BookProvider";
import { TERMS } from "@/lib/glossary";
import { KNOWHOW } from "@/src/data/dictionary/knowhow";
import { TROUBLES } from "@/src/data/dictionary/trouble";
import { YARNS } from "@/src/data/dictionary/yarns";
import { AboutFilm } from "./AboutFilm";
import "./about.css";

const FEATURES = ["도안 만들기", "도안 올리기", "나의 도안집", "뜨개 사전", "Yarni와 상의", "단 카운터"];

export function About() {
  const book = useBook();
  return (
    <main className="ab" id="view-about">
      <h1 className="ab-eye" lang="en">About Yarnity</h1>
      <AboutBody film={<AboutFilm paused={book.floating} />} />
    </main>
  );
}

/** the film under the phone home (Kim, 11/30): loaded only once it is scrolled to, still while it is out of sight */
function FilmInSight() {
  const book = useBook(), box = useRef<HTMLDivElement>(null), [seen, setSeen] = useState(false), [inView, setIn] = useState(false);
  useEffect(() => {
    // (loading it makes the browser skip frames: once the scrolling has come to rest)
    let t = 0; const rest = () => { window.clearTimeout(t); t = window.setTimeout(() => setSeen(true), 260); };
    const on = () => { if (t) rest(); };
    document.addEventListener("scroll", on, { capture: true, passive: true });
    const io = new IntersectionObserver(([e]) => { setIn(e.isIntersecting); if (e.isIntersecting) rest(); else { window.clearTimeout(t); t = 0; } }, { threshold: .3, rootMargin: "0px 0px -100px 0px" }); // (the tab bar covers the last of the screen)
    io.observe(box.current!);
    return () => { io.disconnect(); window.clearTimeout(t); document.removeEventListener("scroll", on, { capture: true }); };
  }, []);
  return <div ref={box}>{seen ? <AboutFilm paused={book.floating || !inView} /> : <div className="ab-film"><div className="ab-poster" aria-hidden="true" /></div>}</div>;
}

/** the same under the phone's home (components/mobile/MobileHomeScreen) */
export function AboutHome() { return <AboutBody film={<FilmInSight />} />; }

function AboutBody({ film }: { film: React.ReactNode }) {
  const book = useBook();
  // a plain press raises the book here; a new tab or window (ctrl, middle button) is the link's own
  const toNew = (e: MouseEvent) => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; e.preventDefault(); book.newPattern(); };
  return (
    <>
      {film}
      <div className="ab-text">
        <p>Yarnity는 뜨개 도안을 만들고 관리하는 도안 스튜디오입니다. 실과 바늘, 완성 크기를 정하면 게이지를 바탕으로 코 수와 단 수를 계산하여 단별 설명과 기호 도안을 작성하고, 완성될 모습을 3D로 보여 줍니다.</p>
        <p>이미 가지고 있는 도안은 PDF나 사진으로 올려 나의 도안집에 보관합니다. 직접 만든 도안과 가져온 도안을 한곳에서 관리하며, 뜨는 중인 작품과 완성한 작품을 구분합니다. 뜨는 동안에는 단 카운터가 지금 뜨는 단을 기록합니다.</p>
        <p>뜨개 사전에는 용어 {TERMS.length}개와 뜨개 상식 {KNOWHOW.length}편, 실 {YARNS.length}종, 자주 묻는 질문 {TROUBLES.length}개가 정리되어 있습니다. 작업 중에 막히는 단계는 AI 뜨개친구 Yarni에게 질문할 수 있습니다.</p>
      </div>
      <section className="ab-feat" aria-labelledby="abFeat">
        <h2 className="ab-h2" id="abFeat">주요 기능</h2>
        <ul className="ab-list">{FEATURES.map(f => <li key={f}>{f}</li>)}</ul>
      </section>
      <p className="ab-cta">
        {/* the desk's own start button (globals.css .hero-start), set in the page instead of on the desk */}
        <Link className="hero-start" href="/new" lang="en" onClick={toNew}>
          <span>Start making my own pattern book</span>
          <svg className="arrow" viewBox="0 0 24 12" aria-hidden="true"><path d="M1 6h21M17 1.5 22 6l-5 4.5" fill="none" stroke="currentColor" strokeWidth="1" vectorEffect="non-scaling-stroke" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </Link>
      </p>
    </>
  );
}
