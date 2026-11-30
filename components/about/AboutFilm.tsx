"use client";
// The About page's film (Kim): the 25s film plays once, muted and in place, then a 3.5s loop goes on for good, and neither
// the start nor the change is to be seen.
//  - the start: the film comes up out of black, and the poster is its picture at 1.0s - the poster stays on top until the
//    film is there (poster, black, film would blink).
//  - the change: the loop lies loaded under the film, at its first frame (the film's last). When the film ends the loop is
//    started; once its first frame is really on the screen the film on top fades away (the two files' colours are a hair
//    apart: in one step that shows, over 0.6s it does not).
// The page opened again (or brought back by the browser's Back) starts from the film; so does 다시보기, the small words on
// the picture once the film is over.
import { useEffect, useRef, useState } from "react";

const POSTER_AT = 1; // s: the moment of the film the poster was taken from

export function AboutFilm({ paused }: { /** something covers the page (the book raised over it): nothing plays unseen */ paused: boolean }) {
  const film = useRef<HTMLVideoElement>(null), loop = useRef<HTMLVideoElement>(null), poster = useRef<HTMLDivElement>(null);
  const onLoop = useRef(false), again = useRef(() => {}), [over, setOver] = useState(false);

  useEffect(() => {
    const f = film.current!, l = loop.current!, p = poster.current!, hasFrames = "requestVideoFrameCallback" in f;
    f.muted = l.muted = true; // React sets it late on some browsers, which then refuse to start the film by itself
    let alive = true, changing = false;
    // the classes are set here, not by a state: a React render first would hold the change back a frame or two
    const reset = () => { setOver(false); onLoop.current = false; changing = false; f.classList.remove("is-gone"); p.classList.remove("is-gone"); l.pause(); if (l.currentTime) l.currentTime = 0; f.currentTime = 0; };
    const uncover = () => { if (f.currentTime >= POSTER_AT) p.classList.add("is-gone"); };
    const perFrame = (_: number, m: { mediaTime: number }) => { if (!alive) return; if (m.mediaTime >= POSTER_AT - .02) p.classList.add("is-gone"); else f.requestVideoFrameCallback(perFrame); };
    const end = async () => {
      if (onLoop.current || changing) return;
      changing = true;
      if (l.currentTime) l.currentTime = 0; // (it waits at 0 already: winding it again would hold the last frame longer)
      try { await l.play(); } catch { changing = false; return; } // refused: the film's last frame stays, which is the same picture
      if (!alive) return;
      const show = () => { if (alive && changing) { changing = false; onLoop.current = true; f.classList.add("is-gone"); setOver(true); } };
      if (hasFrames) l.requestVideoFrameCallback(show); else show();
    };
    // the browser may keep videos still (power saving): the poster stays, and the first press anywhere starts it
    const start = () => { if (hasFrames) f.requestVideoFrameCallback(perFrame); f.play().catch(() => {}); };
    const press = () => { if (!onLoop.current && f.paused && !f.ended) f.play().catch(() => {}); };
    // it ended while the tab was away (the loop was not let start): when the reader is back
    const seen = () => { if (document.visibilityState === "visible" && f.ended) end(); };
    // Back from another site: the browser may show the page as it was left - from the film again
    const back = (e: PageTransitionEvent) => { if (e.persisted) { reset(); start(); } };
    f.addEventListener("ended", end); f.addEventListener("timeupdate", uncover); window.addEventListener("pageshow", back);
    document.addEventListener("visibilitychange", seen); document.addEventListener("pointerdown", press, { once: true });
    again.current = () => { reset(); start(); };
    reset(); start();
    return () => {
      alive = false; f.removeEventListener("ended", end); f.removeEventListener("timeupdate", uncover); window.removeEventListener("pageshow", back);
      document.removeEventListener("visibilitychange", seen); document.removeEventListener("pointerdown", press); f.pause(); l.pause();
    };
  }, []);

  const was = useRef(false);
  useEffect(() => {
    if (paused === was.current) return;
    was.current = paused;
    const v = onLoop.current ? loop.current! : film.current!;
    if (paused) v.pause(); else if (!v.ended) v.play().catch(() => {});
  }, [paused]);

  return (
    <div className="ab-film">
      <video ref={loop} className="ab-video" src="/video/yarnity_loop.mp4" muted loop playsInline preload="auto" disablePictureInPicture tabIndex={-1} aria-hidden="true" />
      <video ref={film} className="ab-video ab-film-top" src="/video/yarnity_film.mp4" poster="/video/yarnity_film_poster.jpg" muted autoPlay playsInline preload="auto"
        disablePictureInPicture tabIndex={-1} aria-label="Yarnity 소개 영상" />
      <div ref={poster} className="ab-poster" aria-hidden="true" />
      {over && <button type="button" className="ab-again" onClick={() => again.current()}>다시보기</button>}
    </div>
  );
}
