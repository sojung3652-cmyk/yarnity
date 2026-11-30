"use client";
// 예시 도안 on 나의 도안집 (Kim; web and phones): a shelf of its own under the reader's books - not in the tabs'
// counts, not picked by 선택 - with a small ivory cloth label on each cover (lower left: at the top it lay over the
// name plate). A book opens a popup like a work's, read-only: 도안 보기 (/example/<id>), 3D로 보기, 내 도안으로 복사, 뜨기 시작 (a copy is knitted: useExample).
import { useEffect, useMemo, useRef, useState } from "react";
import { BookCover } from "@/components/BookCover";
import { ClothPatch } from "@/components/diary/Diary";
import { GoldX } from "@/components/GoldX";
import { ClothLabel } from "@/components/newbook/ClothLabel";
import { ITEM, itemIdOf } from "@/lib/items";
import { shownPlan } from "@/lib/knit";
import { pictureOf, type Example } from "@/lib/examples";
import { useExample } from "@/components/mine/useExample";
import { useShot } from "@/lib/useShot";
import { hookLabel, hookMmOf, yarnWeightText } from "@/lib/yarn";
import { YarnPreviewButton } from "@/src/features/yarn3d/YarnPreviewButton";
import "./examples.css";

/** on the shelf the picture is there under the pointer (mine.css .bk-shot), as a work's own 3D picture is */
const Cover = ({ e, w, photo }: { e: Example; w?: number; photo?: boolean }) => (
  <span className="ex-cover">
    <BookCover p={e.work} w={w} over={pictureOf(e) && photo !== false ? <span className={"bk-shot" + (photo ? " is-shown" : " is-ready")} aria-hidden="true">{/* eslint-disable-next-line @next/next/no-img-element */}<img src={pictureOf(e)} alt="" loading={photo ? "eager" : "lazy"} decoding="async" /></span> : undefined} />
    <span className="ex-tag" aria-hidden="true">예시</span>
  </span>
);

export function ExampleShelf({ list, cols, onCopy }: { list: Example[]; cols: number; onCopy: (e: Example) => void }) {
  const [open, setOpen] = useState<string | null>(null);
  const rows = useMemo(() => new Map(list.map(e => [e.id, shownPlan(e.work).rows.length])), [list]);
  const shelves = useMemo(() => { const out: Example[][] = []; for (let i = 0; i < list.length; i += cols) out.push(list.slice(i, i + cols)); return out; }, [list, cols]);
  const e = open ? list.find(x => x.id === open) : null;
  if (!list.length) return null;
  return (
    <section className="ex-shelf" aria-labelledby="exTitle">
      <h2 id="exTitle">예시 도안</h2>
      <div className="bk-shelves" style={{ "--cols": cols } as React.CSSProperties}>
        {shelves.map((row, i) => (
          <div key={i} className="bk-row">
            <ul className="bk-books">
              {row.map(x => (
                <li key={x.id}>
                  <button type="button" className={"bk-book" + (open === x.id ? " is-open" : "")} aria-haspopup="dialog" onClick={() => setOpen(x.id)}>
                    <span className="bk-cover-wrap"><Cover e={x} /></span>
                    <span className="bk-name">{x.work.name}<span className="sr">, 예시 도안</span></span>
                    <span className="bk-where">{`${ITEM[itemIdOf(x.work)].name} · ${rows.get(x.id)}단`}</span>
                  </button>
                </li>
              ))}
            </ul>
            <div className="bk-shelf" aria-hidden="true" />
          </div>
        ))}
      </div>
      {e && <ExampleDetail e={e} rows={rows.get(e.id) ?? 0} onClose={() => setOpen(null)} onCopy={() => { setOpen(null); onCopy(e); }} />}
    </section>
  );
}

function ExampleDetail({ e, rows, onClose, onCopy }: { e: Example; rows: number; onClose: () => void; onCopy: () => void }) {
  const ex = useExample(e), p = e.work, box = useRef<HTMLDivElement>(null), close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null, body = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    box.current?.querySelector<HTMLElement>(".bk-x")?.focus();
    const key = (k: KeyboardEvent) => {
      if (k.key === "Escape") { k.preventDefault(); close.current(); return; }
      if (k.key !== "Tab" || !box.current) return;
      const f = [...box.current.querySelectorAll<HTMLElement>("button, a[href]")].filter(x => !x.hasAttribute("disabled"));
      if (!f.length) return;
      if (k.shiftKey && document.activeElement === f[0]) { k.preventDefault(); f[f.length - 1].focus(); }
      else if (!k.shiftKey && document.activeElement === f[f.length - 1]) { k.preventDefault(); f[0].focus(); }
    };
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("keydown", key); document.body.style.overflow = body; back?.focus?.({ preventScroll: true }); };
  }, []);
  // no picture of it: the 3D's view, made once after the popup has opened and not kept (lib/useShot)
  const [go, setGo] = useState(false);
  useEffect(() => { const t = setTimeout(() => setGo(true), 400); return () => clearTimeout(t); }, []);
  const make = go && !pictureOf(e), pp = useMemo(() => (make ? shownPlan(p) : null), [make, p]);
  const shot = useShot(make ? p.id : undefined, p, pp, 0, false), pic = pictureOf(e) ?? shot;
  const [face, setFace] = useState<"cover" | "pic">("pic");
  const it = ITEM[itemIdOf(p)], hook = hookLabel(hookMmOf(p));
  const yarn = [p.yarn, p.colorName ? p.colorName + (p.colorNo ? ` ${p.colorNo}` : "") : "", yarnWeightText(p) !== "—" ? yarnWeightText(p) : ""].filter(Boolean).join(" · ");
  return (
    <div className="bk-dim" onClick={onClose}>
      <div ref={box} className="bk-pop" role="dialog" aria-modal="true" aria-labelledby="exName" onClick={x => x.stopPropagation()}>
        <button type="button" className="bk-x" aria-label="닫기" onClick={onClose}><GoldX /></button>
        <div className="bk-pop-top">
          <div className="bk-pop-cover">
            <Cover e={pic && !pictureOf(e) ? { ...e, shot: pic } : e} w={170} photo={face === "pic" && !!pic} />
            <div className="bk-face" role="group" aria-label="표지와 완성 모양">
              {pic && <>
                <button type="button" aria-pressed={face === "cover"} onClick={() => setFace("cover")}>표지</button>
                <button type="button" aria-pressed={face === "pic"} onClick={() => setFace("pic")}>{e.photo ? "사진" : "완성 모양"}</button>
              </>}
            </div>
          </div>
          <div className="bk-pop-text">
            <p className="bk-pop-kind">{it.name} · 예시 도안</p>
            <h2 id="exName">{p.name}</h2>
            <p className="bk-pop-where">{rows}단</p>
            <dl className="bk-info">
              {yarn && <div><dt>실</dt><dd>{yarn}</dd></div>}
              {hook && hook !== "—" && <div><dt>바늘</dt><dd>{hook}</dd></div>}
            </dl>
          </div>
        </div>
        <div className="bk-pop-btns">
          <ClothPatch color="cream" href={`/example/${e.id}`}>도안 보기</ClothPatch>
          <YarnPreviewButton source={p} look="patch" />
          <ClothPatch color="cream" onClick={onCopy}>내 도안으로 복사</ClothPatch>
          <ClothLabel side="next" type="button" onClick={ex.start}>{ex.startText}</ClothLabel>
        </div>
      </div>
    </div>
  );
}
