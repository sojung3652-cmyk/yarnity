"use client";
// The phone's opening, made the web's way (Kim): the same layered scene as the web's first screen
// (openingHomeScene.ts, its portrait layout) - the medallion, the gold logo stitched in writing order, the sentence
// and the flower rule, the starry linen with its twinkles. Once done, the sentence is the Start button. Start: the
// sentence stays (Kim, 11/29), the medallion, the logo and the sentence shrink a little and rise onto the home's own (0.75s, easing to rest)
// while the linen gives way to the home and its menu cards come up from below - as the web's NavBar comes down;
// then the home's medallion and logo take over. No home under it (the 도안 만들기 address) or reduced motion: a fade.
import { useEffect, useRef, useState } from "react";
import { openingOver } from "@/lib/openingOver";
import { makeOpeningHomeScene, OH_END, OH_SRC, type OHImages } from "./openingHomeScene";
import PHONE_STARS from "@/lib/data/opening-web/phone-stars.json";
const PLAIN_BG = true; // Kim, 11/29: 배경화면 민자로 테스트

// the background is the app home's own starry linen, not the web's wide one cropped (Kim): the opening sits on the
// very picture the home has, and its twinkles are on that picture's embroidered stars
const PHONE_BG = "/mobile/bg_stars.webp";
import "./phoneOpening.css";


// mode "home" (Kim: the opening's medallion and logo ARE the home's - no second home logo): the scene at its end,
// still glinting, sat on the home's lace slot without the opening (no linen, no Start; the sentence stays, a picture)
export function PhoneOpening({ onDone, onKept, mode = "intro" }: { onDone?: () => void; onKept?: () => void; mode?: "intro" | "home" }) {
  const home = mode === "home";
  const root = useRef<HTMLDivElement>(null), stage = useRef<HTMLDivElement>(null), cv = useRef<HTMLCanvasElement>(null), sv = useRef<HTMLCanvasElement>(null), btn = useRef<HTMLButtonElement>(null);
  const sceneRef = useRef<ReturnType<typeof makeOpeningHomeScene> | null>(null), placed = useRef(false);
  const t0Ref = useRef(0), held = useRef(0);
  const [loaded, setLoaded] = useState(false), [shown, setShown] = useState(false), [phase, setPhase] = useState<"" | "rise" | "kept" | "out">(home ? "kept" : "");

  useEffect(() => {
    const rm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const r = root.current!, b = btn.current!;
    if (home) { held.current = window.innerHeight; r.style.height = held.current + "px"; } else window.scrollTo(0, 0);
    let alive = true, raf = 0, t0 = 0, done = false;
    const img = {} as OHImages;
    const load = (k: keyof typeof OH_SRC) => new Promise<void>(res => { const i = new Image(); i.onload = i.onerror = () => res(); i.src = k === "bg" ? PHONE_BG : OH_SRC[k]; img[k] = i; });
    const size = () => {
      const sc = sceneRef.current; if (!sc) return;
      const rc = r.getBoundingClientRect(), z = sc.size(rc.width, rc.height, window.devicePixelRatio || 1);
      b.style.left = z.start.left + "px"; b.style.top = z.start.top + "px"; b.style.width = z.start.width + "px"; b.style.height = z.start.height + "px";
      if (placed.current) place();
    };
    const tick = (now: number) => {
      const sc = sceneRef.current; if (!alive || !sc) return;
      t0 = t0Ref.current; const t = (now - t0) / 1000;
      // Start no longer fades the sentence (Kim, 11/29: 없애지 말고 두라고): it rises with the medallion and the logo
      // onto the home and stays there
      // scrolled past (About under the home): nothing is drawn until it is back
      if (!held.current || window.scrollY < held.current) sc.frame(t);
      if (t >= OH_END && !done && !home) { done = true; setShown(true); }
      if (document.visibilityState === "visible") raf = requestAnimationFrame(tick);
    };
    const vis = () => { if (document.visibilityState === "visible" && sceneRef.current) { cancelAnimationFrame(raf); raf = requestAnimationFrame(tick); } };
    document.addEventListener("visibilitychange", vis);
    const ro = new ResizeObserver(size); ro.observe(r);
    // risen: the home's lace slot may still change (the resume card appears, the page scrolls) - follow it; the home
    // page may mount a moment after this, so look for it until it is there
    let tries = 0;
    const attach = () => {
      if (!alive) return;
      const lace = document.querySelector<HTMLElement>(".mfh-lace");
      if (!lace) { if (tries++ < 120) requestAnimationFrame(attach); return; }
      ro.observe(lace);
      if (home && sceneRef.current) { place(); placed.current = true; setLoaded(true); }
    };
    Promise.all((Object.keys(OH_SRC) as (keyof typeof OH_SRC)[]).map(load)).then(() => {
      if (!alive || !cv.current || !sv.current) return;
      // no twinkles while the background is plain (Kim, 11/29: 민자 테스트) - they sat on the linen's embroidered stars
      // (PHONE_STARS); put PHONE_STARS back with the starry linen
      sceneRef.current = makeOpeningHomeScene(cv.current, sv.current, img, PLAIN_BG ? [] : PHONE_STARS, true); size();
      // the home shows the sentence too (Kim, 11/29: start 문구도 홈에 - 버튼이 아니라 화면의 요소로): drawn under the logo,
      // not pressable (the layer takes no presses on the home)
      if (home) { sceneRef.current.setText(1); openingOver.set(); } else setLoaded(true);
      t0 = performance.now() - (rm || home ? OH_END * 1000 : 0); t0Ref.current = t0;
      attach();
      raf = requestAnimationFrame(tick);
    });
    return () => { alive = false; cancelAnimationFrame(raf); ro.disconnect(); document.removeEventListener("visibilitychange", vis); };
  }, []);

  useEffect(() => {
    if (home) return;
    const key = (e: KeyboardEvent) => { if (e.key === "Enter" || e.key === " " || e.key === "Escape") { e.preventDefault(); goRef.current(); } };
    window.addEventListener("keydown", key); return () => window.removeEventListener("keydown", key);
  }, [home]);
  const goRef = useRef<() => void>(() => {});

  // the medallion lands on the home's: same centre, same height (the logo comes along at the same scale)
  const place = () => {
    const sc = sceneRef.current, st = stage.current, lace = document.querySelector<HTMLElement>(".mfh-lace");
    if (!sc || !st || !lace) return false;
    // (from its own corner: it is on the page, or held to the screen while it opens)
    const m = sc.geom().med, lr = lace.getBoundingClientRect(), o = root.current!.getBoundingClientRect(), k = lr.height / m.h;
    const dx = lr.left - o.left + lr.width / 2 - m.cx * k, dy = lr.top - o.top + lr.height / 2 - m.cy * k;
    st.style.transformOrigin = "0 0"; st.style.transform = `translate(${dx}px, ${dy}px) scale(${k})`;
    return true;
  };

  // 바로 넘기기 (Kim): a press anywhere, or Enter / Space / Esc, while the opening plays - the scene to its end, then
  // Start's own change; only once (phase is set at once, and a ref guards a second press before React re-renders)
  const going = useRef(false);
  const go = () => {
    if (phase || going.current || home) return; going.current = true; window.scrollTo(0, 0);
    if (sceneRef.current) { t0Ref.current = performance.now() - OH_END * 1000; sceneRef.current.frame(OH_END); }
    const sc = sceneRef.current, st = stage.current, lace = document.querySelector<HTMLElement>(".mfh-lace");
    const rm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (rm || !sc || !st || !lace) { openingOver.set(); setPhase("out"); setTimeout(() => onDone?.(), rm ? 0 : 700); return; }
    document.body.classList.add("m-intro-cards");
    setPhase("rise");
    requestAnimationFrame(() => requestAnimationFrame(() => { place(); placed.current = true; }));
    // no handover (Kim): the risen medallion and logo stay as the home's - still glinting; the overlay lets taps
    // through. Leaving the home takes it away (MobileSplash), and the home shows it again in its "home" mode.
    setTimeout(() => { held.current = root.current?.offsetHeight ?? window.innerHeight; if (root.current) root.current.style.height = held.current + "px"; setPhase("kept"); openingOver.set(); onKept?.(); }, 800);
  };

  goRef.current = go;
  return (
    <div ref={root} onClick={() => { if (!home) go(); }} className={"pho" + (home ? " is-home" : "") + (loaded ? " is-on" : "") + (phase === "rise" || phase === "kept" ? " is-rising" : "") + (phase === "kept" ? " is-kept" : "") + (phase === "out" ? " is-out" : "")}>
      <div className="pho-bg" aria-hidden="true" />
      <canvas ref={sv} className="pho-sv" aria-hidden="true" />
      <div ref={stage} className="pho-stage">
        <canvas ref={cv} className="pho-cv" role="img" aria-label="Yarnity 오프닝: 파랑새 메달리온 아래로 금실 로고와 문구가 수놓아집니다." />
        <button ref={btn} type="button" className="pho-start" hidden={!shown} onClick={e => { e.stopPropagation(); go(); }}>Start making my own pattern book</button>
      </div>
    </div>
  );
}
