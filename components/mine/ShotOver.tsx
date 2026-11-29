"use client";
// 나의 도안집 (Kim: 마우스 올리면 3D 캡처본이 나오게): the 3D's front view laid on a shelf book, in the cover's own
// shape, while the mouse is on it (or the keyboard's focus). Kim: 가장 렉이 안 걸리는 방법 - so the shelf never builds
// a 3D: only a picture already kept (lib/shots: taken when the 3D was closed, or in the book's popup) is shown; it is
// read the first time the book is pointed at, never on page open, and from then on the change is the cover's opacity
// alone (mine.css .bk-shot), which the browser does without the page's own work. A book with no picture keeps its
// cover. Phones have no pointing: their picture is in the popup (MineList Detail).
import { useEffect, useRef, useState } from "react";
import { shots } from "@/lib/shots";

export function ShotOver({ id, after }: { id: string; after: number }) {
  const box = useRef<HTMLSpanElement>(null);
  const [src, setSrc] = useState<string | null>(null), [ready, setReady] = useState(false);
  useEffect(() => {
    setSrc(null); setReady(false);
    const book = box.current?.closest<HTMLElement>(".bk-book"); if (!book) return;
    // asked again on each visit while there is none: the popup may have taken one since
    let have = false;
    const look = () => { if (have) return; const u = shots.get(id, after); if (u) { have = true; setSrc(u); } };
    const enter = (e: PointerEvent) => { if (e.pointerType !== "touch") look(); };
    book.addEventListener("pointerenter", enter); book.addEventListener("focus", look);
    return () => { book.removeEventListener("pointerenter", enter); book.removeEventListener("focus", look); };
  }, [id, after]);
  return (
    <span ref={box} className={"bk-shot" + (ready ? " is-ready" : "")} aria-hidden="true">
      {/* decoded off the main thread; shown only once it is (is-ready), so the fade never waits on it */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {src && <img src={src} alt="" decoding="async" onLoad={() => setReady(true)} />}
    </span>
  );
}
