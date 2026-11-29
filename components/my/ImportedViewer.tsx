"use client";
// 가져온 도안 · 보면서 따라 뜨기 (/my/imported/[id], web, Kim: mockup S_D, then PDF 따라가기 시안 A). Left: the pages
// as small thumbnails (the one shown gold-edged) and "2 / 6쪽"; middle: the tool row on top of the paper (줄 표시 ·
// 형광펜 with its four colours · 메모 | ‹ 쪽 › | − 확대 +), then the page on white paper - a PDF drawn by pdf.js onto a
// canvas at the screen's pixel density, a photo as it is. Over it the row band (see-through dusty rose with thin
// lines above and below, "지금" at its left, ↑ ↓ at its right: dragged to move, its upper and lower edges dragged
// to resize; a tap on the page puts it there), the part above it (already knitted) faded with ivory, and the
// highlighter's strokes (dragged to paint, a tap on one takes it away). Right: the title on the plain label, where
// the knitting stopped ("3쪽 · 7단에서 멈췄습니다 · 날짜 시간"), the row counter (as 바로 세기: the rows finished,
// + 한 단 끝 / −, 48px, a short buzz; 초기화 asked in a sheet and undone for 10 seconds; + moves the band down by its
// own height, to the next page's top at a page's end), this row's memo (one per row), then 완성으로 표시 · Yarnity
// 방식으로 보기 · 쪽 돌리기 · 정보 고치기 · 지우기. Phones: the page fills the width, the counter is a bar fixed at the
// bottom and the memo comes up over it. Everything is kept in this browser (lib/imported): it opens where it was
// left. The PDF never leaves the device.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { memo as reactMemo, useCallback, useEffect, useRef, useState, type MouseEvent as RME, type PointerEvent as RPE } from "react";
import { finishImported, HL_COLORS, HL_NAMES, pdfjs, removeImported, stepRow, updateImported, useImported, type Imported, type Mark } from "@/lib/imported";
import { usePhone } from "@/components/mobile/useMobile";
import { MyImport } from "./MyImport";
import "./imported.css";

export type PdfDoc = Awaited<ReturnType<Awaited<ReturnType<typeof pdfjs>>["getDocument"]>["promise"]>;
const ZOOMS = [.6, .8, 1, 1.25, 1.5, 2, 2.5];
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const buzz = () => { try { navigator.vibrate?.(12); } catch { /* not on this device */ } };
/** the largest canvas side drawn: bigger pages are drawn at a lower density (a 2.5× page on a 3× screen would be
 *  over 10,000px wide - slow to draw and too much memory on a phone) */
const MAX_SIDE = 4096;

/** one page drawn onto a canvas: the PDF's page at the width asked (× the pixel density), or the photo */
export async function drawPage(c: HTMLCanvasElement, p: Imported, doc: PdfDoc | null, idx: number, cssW: number, turns: number) {
  const dpr = Math.min(3, window.devicePixelRatio || 1, MAX_SIDE / cssW), quarter = ((turns % 4) + 4) % 4, side = quarter % 2 === 1;
  let src: CanvasImageSource, sw: number, sh: number, cleanup = () => {};
  if (p.kind === "pdf" && doc) {
    const page = await doc.getPage(idx + 1), v0 = page.getViewport({ scale: 1 });
    // the page drawn at the size it will show (sideways: its height becomes the width)
    const scale = (cssW * dpr) / (side ? v0.height : v0.width), vp = page.getViewport({ scale });
    const off = document.createElement("canvas"); off.width = Math.round(vp.width); off.height = Math.round(vp.height);
    // a CPU canvas (willReadFrequently, as pdf.js's own default without enableHWA): pdf.js then draws the page in
    // small slices across frames; on a GPU canvas the whole page's text was rasterised at once on the GPU thread
    // and froze the screen for 60-120ms on every zoom (Playwright trace, 11/29)
    const g = off.getContext("2d", { willReadFrequently: true })!; g.fillStyle = "#fff"; g.fillRect(0, 0, off.width, off.height);
    await page.render({ canvas: off, canvasContext: g, viewport: vp }).promise;
    src = off; sw = off.width; sh = off.height; cleanup = () => { off.width = off.height = 0; };
  } else {
    const blob = p.pages?.[idx]; if (!blob) return;
    const bmp = await createImageBitmap(blob); src = bmp; sw = bmp.width; sh = bmp.height; cleanup = () => bmp.close();
  }
  const outW = Math.round(cssW * dpr), k = outW / (side ? sh : sw), outH = Math.round((side ? sw : sh) * k);
  // the canvas reallocated only when its size changes (a new page of the same size reuses it)
  if (c.width !== outW) c.width = outW;
  if (c.height !== outH) c.height = outH;
  c.style.width = cssW + "px"; c.style.height = outH / dpr + "px";
  const g = c.getContext("2d")!; g.save(); g.fillStyle = "#fff"; g.fillRect(0, 0, outW, outH);
  g.translate(outW / 2, outH / 2); g.rotate(quarter * Math.PI / 2); g.drawImage(src, -sw * k / 2, -sh * k / 2, sw * k, sh * k); g.restore();
  cleanup();
}

// the thumbnails are drawn one after another, after the page itself, so opening a long PDF does not freeze the screen
let thumbQ: Promise<unknown> = Promise.resolve();
const Thumb = reactMemo(function Thumb({ p, doc, idx, on, turns, onPick }: { p: Imported; doc: PdfDoc | null; idx: number; on: boolean; turns: number; onPick: (i: number) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!(p.kind === "photo" || doc)) return;
    let alive = true;
    thumbQ = thumbQ.then(() => (alive && ref.current ? drawPage(ref.current, p, doc, idx, 76, turns) : null)).catch(() => {});
    return () => { alive = false; };
  }, [p.kind, p.pages, turns, doc, idx]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <li><button type="button" className={"iv-thumb" + (on ? " is-on" : "")} aria-current={on ? "page" : undefined} aria-label={`${idx + 1}쪽`} onClick={() => onPick(idx)}><canvas ref={ref} /></button></li>
  );
});

type View = { page: number; zoom: number; markerY: number; markerH: number; turns: Record<number, number> };
type Tool = "line" | "pen";

/** "11월 29일 오후 9:12" */
const when = (t: number) => {
  const d = new Date(t), h = d.getHours();
  return `${d.getMonth() + 1}월 ${d.getDate()}일 ${h < 12 ? "오전" : "오후"} ${h % 12 || 12}:${String(d.getMinutes()).padStart(2, "0")}`;
};

/** the band moved by its own height; past a page's end it goes to the next page's top (and back up to the end of the
 *  page before) */
function shifted(v: View, d: 1 | -1, pages: number): Pick<View, "page" | "markerY"> {
  const y = v.markerY + d * v.markerH;
  if (d > 0 && y + v.markerH > 1.001) return v.page < pages - 1 ? { page: v.page + 1, markerY: 0 } : { page: v.page, markerY: 1 - v.markerH };
  if (d < 0 && y < -.001) return v.page > 0 ? { page: v.page - 1, markerY: 1 - v.markerH } : { page: v.page, markerY: 0 };
  return { page: v.page, markerY: clamp(y, 0, 1 - v.markerH) };
}

export function ImportedViewer({ id }: { id: string }) {
  const { ready, list } = useImported(), router = useRouter(), phone = usePhone();
  const p = list.find(x => x.id === id) ?? null;
  const [doc, setDoc] = useState<PdfDoc | null>(null), [bad, setBad] = useState(false);
  const [view, setView] = useState<View | null>(null);
  const [tool, setTool] = useState<Tool>("line"), [color, setColor] = useState(0);
  const [marks, setMarks] = useState<Record<number, Mark[]>>({});
  const [memos, setMemos] = useState<Record<number, string>>({});
  const [memoOpen, setMemoOpen] = useState(false);
  const [editing, setEditing] = useState(false), [asking, setAsking] = useState(false), [resetting, setResetting] = useState(false);
  const [undo, setUndo] = useState<number | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null), stageRef = useRef<HTMLDivElement>(null), memoRef = useRef<HTMLTextAreaElement>(null);
  const paperEl = useRef<HTMLDivElement>(null);
  const [paper, setPaper] = useState({ w: 0, h: 0 }), [stageW, setStageW] = useState(0);
  const cur = useRef<Imported | null>(null); cur.current = p;
  const viewRef = useRef(view); viewRef.current = view;

  // the saved state, once
  useEffect(() => {
    if (p && !view) {
      setView({ page: clamp(p.page, 0, p.pageCount - 1), zoom: p.zoom || 1, markerY: p.markerY, markerH: p.markerH, turns: p.turns ?? {} });
      setMarks(p.marks ?? {}); setMemos(p.rowMemos ?? {});
    }
  }, [p, view]);
  // the PDF, read once
  const taskRef = useRef<{ destroy: () => unknown } | null>(null);
  useEffect(() => {
    if (!p || p.kind !== "pdf" || !p.pdf || doc) return;
    let alive = true;
    (async () => {
      try { const lib = await pdfjs(); const t = lib.getDocument({ data: new Uint8Array(await p.pdf!.arrayBuffer()) }); taskRef.current = t; const d = await t.promise; if (alive) setDoc(d); }
      catch { if (alive) setBad(true); }
    })();
    return () => { alive = false; };
  }, [p?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  // the PDF let go when the page is left
  useEffect(() => () => { taskRef.current?.destroy(); }, []);
  // the middle column's width (the page fits it at 100%)
  useEffect(() => {
    const el = stageRef.current; if (!el) return;
    const ro = new ResizeObserver(() => setStageW(el.clientWidth)); ro.observe(el); setStageW(el.clientWidth);
    return () => ro.disconnect();
  }, [p?.id, !!view]); // eslint-disable-line react-hooks/exhaustive-deps -- the column exists once the state is in
  // the page drawn (the thumbnails wait for it)
  useEffect(() => {
    if (!p || !view || !canvasRef.current || !stageW || (p.kind === "pdf" && !doc)) return;
    let alive = true;
    // at 100% the page fills the middle column (S_D); − / + scale it from there
    const w = Math.max(240, Math.round(stageW * view.zoom));
    const draw = drawPage(canvasRef.current, p, doc, view.page, w, view.turns[view.page] ?? 0)
      .then(() => { if (alive && canvasRef.current) { const r = canvasRef.current.getBoundingClientRect(); setPaper({ w: r.width, h: r.height }); } })
      .catch(() => setBad(true));
    thumbQ = thumbQ.then(() => draw);
    return () => { alive = false; };
  }, [p?.id, p?.pages, doc, view?.page, view?.zoom, view?.turns, stageW]); // eslint-disable-line react-hooks/exhaustive-deps

  // keep the view (the 단 is saved by its own step); `moved`: the band or the page moved - the stop time with it
  const saveT = useRef<ReturnType<typeof setTimeout> | null>(null);
  const keep = useCallback((v: View, moved: boolean) => {
    if (saveT.current) clearTimeout(saveT.current);
    saveT.current = setTimeout(() => {
      updateImported(id, { page: v.page, zoom: v.zoom, markerY: v.markerY, markerH: v.markerH, turns: v.turns, ...(moved ? { leftAt: Date.now() } : {}) }).catch(() => {});
    }, 400);
  }, [id]);
  const set = useCallback((patch: Partial<View>, moved = true) => setView(v => { if (!v) return v; const n = { ...v, ...patch }; keep(n, moved); return n; }), [keep]);
  const nudge = (d: 1 | -1) => { const v = viewRef.current, q = cur.current; if (v && q) set(shifted(v, d, q.pageCount)); };

  // 한 단 끝 / 하나 빼기: the 단 and the band move together
  const step = useCallback((d: 1 | -1) => {
    const q = cur.current, v = viewRef.current; if (!q || !v || q.row + d < 0) return;
    const n = { ...v, ...shifted(v, d, q.pageCount) };
    buzz(); setUndo(null);
    setView(n); keep(n, true);
    stepRow(q, d, { markerY: n.markerY, page: n.page }).catch(() => {});
  }, [keep]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
      if (editing || asking || resetting) return;
      if (e.key === " " || e.code === "Space") { e.preventDefault(); step(1); }
      else if (e.key === "Backspace") { e.preventDefault(); step(-1); }
    };
    document.addEventListener("keydown", key); return () => document.removeEventListener("keydown", key);
  }, [step, editing, asking, resetting]);

  // 초기화: asked in a sheet, then undone for 10 seconds (as 바로 세기)
  const undoT = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reset = () => {
    const q = cur.current; if (!q) return;
    setResetting(false); setUndo(q.row);
    updateImported(id, { row: 0, leftAt: Date.now() }).catch(() => {});
    if (undoT.current) clearTimeout(undoT.current);
    undoT.current = setTimeout(() => setUndo(null), 10_000);
  };
  const restore = () => {
    if (undo === null) return;
    updateImported(id, { row: undo, leftAt: Date.now() }).catch(() => {});
    setUndo(null); if (undoT.current) clearTimeout(undoT.current);
  };
  useEffect(() => () => { if (undoT.current) clearTimeout(undoT.current); }, []);

  // this row's memo, saved as it is typed
  const memoT = useRef<ReturnType<typeof setTimeout> | null>(null);
  const typeMemo = (row: number, t: string) => {
    setMemos(m => {
      const n = { ...m, [row]: t }; if (!t) delete n[row];
      if (memoT.current) clearTimeout(memoT.current);
      memoT.current = setTimeout(() => updateImported(id, { rowMemos: n }).catch(() => {}), 500);
      return n;
    });
  };
  const openMemo = () => { if (phone) setMemoOpen(o => !o); else memoRef.current?.focus(); };
  useEffect(() => { if (memoOpen) memoRef.current?.focus({ preventScroll: true }); }, [memoOpen]);

  // pointers on the paper: the band (moved, or its upper / lower edge pulled) or the highlighter
  const drag = useRef<{ mode: "move" | "top" | "bottom"; y0: number; top0: number; h0: number } | null>(null);
  const pen = useRef<{ x0: number; y0: number; moved: boolean } | null>(null);
  const [draft, setDraft] = useState<Mark | null>(null);
  const at = (e: { clientX: number; clientY: number }) => {
    const r = paperEl.current!.getBoundingClientRect();
    return { x: clamp((e.clientX - r.left) / r.width, 0, 1), y: clamp((e.clientY - r.top) / r.height, 0, 1) };
  };
  const down = (mode: "move" | "top" | "bottom") => (e: RPE<HTMLElement>) => {
    if (!view || !paper.h || tool !== "line") return; e.preventDefault(); e.stopPropagation();
    paperEl.current?.setPointerCapture(e.pointerId);
    drag.current = { mode, y0: e.clientY, top0: view.markerY, h0: view.markerH };
  };
  const penDown = (e: RPE<HTMLDivElement>) => {
    if (tool !== "pen" || !paper.h) return; e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const { x, y } = at(e); pen.current = { x0: x, y0: y, moved: false };
  };
  const penRect = (a: { x0: number; y0: number }, b: { x: number; y: number }): Mark => {
    // a stroke at least as tall as a line of text (a little less than the band)
    const minH = Math.min(.03, Math.max(.012, (view?.markerH ?? .03) * .8));
    const top = Math.min(a.y0, b.y), h = Math.abs(b.y - a.y0);
    const hh = Math.max(h, minH), y = clamp(h >= minH ? top : (a.y0 + b.y) / 2 - minH / 2, 0, 1 - hh);
    return { x: Math.min(a.x0, b.x), y, w: Math.abs(b.x - a.x0), h: hh, c: color };
  };
  const move = (e: RPE<HTMLDivElement>) => {
    const d = drag.current;
    if (d && paper.h) {
      const dy = (e.clientY - d.y0) / paper.h, bottom = d.top0 + d.h0;
      if (d.mode === "move") setView(v => (v ? { ...v, markerY: clamp(d.top0 + dy, 0, 1 - v.markerH) } : v));
      else if (d.mode === "bottom") { const h = clamp(d.h0 + dy, .012, Math.min(.4, 1 - d.top0)); setView(v => (v ? { ...v, markerH: h } : v)); }
      else { const t = clamp(d.top0 + dy, Math.max(0, bottom - .4), bottom - .012); setView(v => (v ? { ...v, markerY: t, markerH: bottom - t } : v)); }
      return;
    }
    const pn = pen.current;
    if (pn) {
      const b = at(e);
      if (!pn.moved && Math.hypot((b.x - pn.x0) * paper.w, (b.y - pn.y0) * paper.h) < 6) return;
      pn.moved = true; setDraft(penRect(pn, b));
    }
  };
  const up = (e: RPE<HTMLDivElement>) => {
    if (drag.current) { drag.current = null; const v = viewRef.current; if (v) keep(v, true); return; }
    const pn = pen.current; if (!pn || !view) return;
    pen.current = null; setDraft(null);
    const pg = view.page, had = marks[pg] ?? [];
    let next: Mark[];
    if (!pn.moved) {
      // a tap on a stroke takes it away (the newest one under the finger)
      const { x, y } = at(e);
      const hit = [...had].reverse().find(m => x >= m.x && x <= m.x + m.w && y >= m.y && y <= m.y + m.h);
      if (!hit) return;
      next = had.filter(m => m !== hit);
    } else {
      const r = penRect(pn, at(e)); if (r.w * paper.w < 4) return;
      next = [...had, r];
    }
    const all = { ...marks, [pg]: next }; if (!next.length) delete all[pg];
    setMarks(all); updateImported(id, { marks: all }).catch(() => {});
  };
  // with 줄 표시, a tap on the page puts the band's middle there
  const tapPaper = (e: RME<HTMLDivElement>) => {
    if (tool !== "line" || !view || !paper.h || (e.target as HTMLElement).closest(".iv-band")) return;
    const { y } = at(e); set({ markerY: clamp(y - view.markerH / 2, 0, 1 - view.markerH) });
  };
  const pick = useCallback((i: number) => set({ page: i }), [set]);

  if (!ready) return null;
  if (!p) return (
    <div className="iv-missing"><p>이 도안을 찾지 못했습니다.</p><Link href="/my" className="my-btn is-sub">나의 도안집으로</Link></div>
  );
  if (!view) return null;
  const pageN = p.pageCount, top = view.markerY * paper.h, bh = view.markerH * paper.h;
  const zi = ZOOMS.indexOf(view.zoom) >= 0 ? ZOOMS.indexOf(view.zoom) : 2;
  const rowNow = p.row + 1, memo = memos[rowNow] ?? "";
  const stop = p.leftAt ? <><b>{p.page + 1}쪽 · {rowNow}단</b>에서 멈췄습니다 · {when(p.leftAt)}</> : null;
  const pageMarks = marks[view.page] ?? [];
  const undoNote = undo !== null && (
    <p className="iv-undo" role="status"><span>{undo}단을 0단으로 되돌렸습니다</span><button type="button" onClick={restore}>되살리기</button></p>
  );
  const box = (m: Mark) => ({ left: m.x * 100 + "%", top: m.y * 100 + "%", width: m.w * 100 + "%", height: m.h * 100 + "%", background: HL_COLORS[m.c] ?? HL_COLORS[0] });

  return (
    <div className={"iv" + (memoOpen ? " is-memo" : "")}>
      <aside className="iv-pages">
        <Link href="/my" className="iv-back">← 가져온 도안</Link>
        {phone === false && (
          <ol className="iv-thumbs" aria-label="쪽">
            {Array.from({ length: pageN }, (_, i) => <Thumb key={i} p={p} doc={doc} idx={i} on={i === view.page} turns={view.turns[i] ?? 0} onPick={pick} />)}
          </ol>
        )}
        <p className="iv-count">{view.page + 1} / {pageN}쪽</p>
      </aside>

      <div className="iv-mid">
        <div className="iv-mhead">
          <Link href="/my" className="iv-back">← 가져온 도안</Link>
          <p className="iv-title is-m"><span>{p.title}</span></p>
        </div>
        <div className="iv-tools" role="toolbar" aria-label="도구">
          <span className="iv-tgroup">
            <button type="button" className={"iv-tool" + (tool === "line" ? " is-on" : "")} aria-pressed={tool === "line"} onClick={() => setTool("line")}>줄 표시</button>
            <button type="button" className={"iv-tool" + (tool === "pen" ? " is-on" : "")} aria-pressed={tool === "pen"} onClick={() => setTool("pen")}>형광펜</button>
            {tool === "pen" && (
              <span className="iv-swatches" role="radiogroup" aria-label="형광펜 색">
                {HL_COLORS.map((c, i) => (
                  <button key={c} type="button" role="radio" aria-checked={color === i} aria-label={HL_NAMES[i]} className={"iv-sw" + (color === i ? " is-on" : "")} style={{ background: c }} onClick={() => setColor(i)} />
                ))}
              </span>
            )}
            <button type="button" className={"iv-tool" + (memoOpen ? " is-on" : "")} onClick={openMemo}>메모</button>
          </span>
          <span className="iv-tgroup">
            <button type="button" className="iv-mini" aria-label="앞쪽" disabled={view.page <= 0} onClick={() => set({ page: view.page - 1 })}>‹</button>
            <span className="iv-tnum">{view.page + 1} / {pageN}쪽</span>
            <button type="button" className="iv-mini" aria-label="뒤쪽" disabled={view.page >= pageN - 1} onClick={() => set({ page: view.page + 1 })}>›</button>
          </span>
          <span className="iv-tgroup">
            <button type="button" className="iv-mini" aria-label="작게 보기" disabled={zi <= 0} onClick={() => set({ zoom: ZOOMS[zi - 1] }, false)}>−</button>
            <span className="iv-tnum">{Math.round(view.zoom * 100)}%</span>
            <button type="button" className="iv-mini" aria-label="크게 보기" disabled={zi >= ZOOMS.length - 1} onClick={() => set({ zoom: ZOOMS[zi + 1] }, false)}>+</button>
          </span>
        </div>
        {tool === "pen" && <p className="iv-penhint">끌어서 칠합니다. 칠한 곳을 다시 누르면 지워집니다.</p>}

        <div className="iv-stage" ref={stageRef}>
          {bad ? <p className="iv-bad">이 쪽을 그리지 못했습니다.</p> : (
            <div className={"iv-paper is-" + tool} ref={paperEl} onPointerDown={penDown} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onClick={tapPaper}>
              <canvas ref={canvasRef} className="iv-canvas" role="img" aria-label={`${p.title} ${view.page + 1}쪽`} />
              {paper.h > 0 && <>
                {pageMarks.map((m, i) => <i key={i} className="iv-mark" style={box(m)} />)}
                {draft && <i className="iv-mark" style={box(draft)} />}
                <div className="iv-done" style={{ height: top }} aria-hidden="true" />
                <div className="iv-band" style={{ top, height: bh }} onPointerDown={down("move")} role="slider" aria-label="줄 표시" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(view.markerY * 100)} tabIndex={0}
                  onKeyDown={e => { if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); e.stopPropagation(); set({ markerY: clamp(view.markerY + (e.key === "ArrowDown" ? .005 : -.005), 0, 1 - view.markerH) }); } }}>
                  <span className="iv-now" aria-hidden="true">지금</span>
                  <span className="iv-grip is-top" onPointerDown={down("top")} aria-hidden="true" />
                  <span className="iv-grip" onPointerDown={down("bottom")} aria-hidden="true" />
                  <span className="iv-arrows">
                    <button type="button" aria-label="줄 표시 한 줄 위로" onPointerDown={e => e.stopPropagation()} onClick={() => nudge(-1)}>↑</button>
                    <button type="button" aria-label="줄 표시 한 줄 아래로" onPointerDown={e => e.stopPropagation()} onClick={() => nudge(1)}>↓</button>
                  </span>
                </div>
              </>}
            </div>
          )}
        </div>
      </div>

      <aside className="iv-side">
        <h1 className="iv-title"><span>{p.title}</span></h1>
        {stop && <p className="iv-stop">{stop}</p>}
        <section className="iv-card iv-counter" aria-labelledby="ivRow">
          {undoNote}
          <div className="iv-num" aria-live="polite"><b>{p.row}</b><span id="ivRow">지금 뜨는 단 · {rowNow}단</span></div>
          <div className="iv-count-row">
            <button type="button" className="iv-step" aria-label="하나 빼기" disabled={p.row <= 0} onClick={() => step(-1)}>−</button>
            <button type="button" className="iv-step is-plus" onClick={() => step(1)}>+ 한 단 끝</button>
          </div>
          <p className="iv-help"><span>띠가 한 칸 내려갑니다 · Space</span><button type="button" disabled={p.row <= 0} onClick={() => setResetting(true)}>초기화</button></p>
        </section>
        <section className="iv-card iv-memo">
          <div className="iv-memo-head">
            <label htmlFor="ivMemo" className="iv-label">{rowNow}단 메모</label>
            <button type="button" className="iv-memo-close" onClick={() => setMemoOpen(false)}>닫기</button>
          </div>
          <textarea id="ivMemo" ref={memoRef} value={memo} maxLength={1000} placeholder="이 단에서 기억할 것을 적습니다" onChange={e => typeMemo(rowNow, e.target.value)} />
        </section>
        <p className="iv-links is-sub">
          {p.status === "done"
            ? <button type="button" onClick={() => finishImported(p, false)}>다시 뜨는 중으로</button>
            : <button type="button" onClick={() => finishImported(p, true)}>완성으로 표시</button>}
          <span aria-hidden="true">·</span>
          <Link href={`/my/imported/${p.id}/yarnity`}>Yarnity 방식으로 보기</Link>
          <span aria-hidden="true">·</span>
          <button type="button" onClick={() => set({ turns: { ...view.turns, [view.page]: ((view.turns[view.page] ?? 0) + 1) % 4 } }, false)}>쪽 돌리기</button>
          <span aria-hidden="true">·</span>
          <button type="button" onClick={() => setEditing(true)}>정보 고치기</button>
          <span aria-hidden="true">·</span>
          <button type="button" onClick={() => setAsking(true)}>지우기</button>
        </p>
        {p.status === "done" && <p className="iv-done-note">완성했습니다{p.finishedAt ? ` · ${new Date(p.finishedAt).toLocaleDateString("ko-KR")}` : ""}</p>}
      </aside>

      {/* phones: the counter as a bar fixed at the bottom */}
      <div className="iv-bar" role="group" aria-label="단 세기">
        {undoNote || <p className="iv-bar-stop"><span>{stop ?? <>{view.page + 1}쪽 · {rowNow}단</>}</span>{p.row > 0 && <button type="button" onClick={() => setResetting(true)}>초기화</button>}</p>}
        <div className="iv-bar-row">
          <button type="button" className="iv-step" aria-label="하나 빼기" disabled={p.row <= 0} onClick={() => step(-1)}>−</button>
          <p className="iv-bar-num" aria-live="polite"><b>{p.row}</b><span>단</span></p>
          <button type="button" className="iv-step is-plus" onClick={() => step(1)}>+ 한 단 끝</button>
          <button type="button" className={"iv-step is-memo" + (memoOpen ? " is-on" : "")} aria-pressed={memoOpen} onClick={() => setMemoOpen(o => !o)}>메모</button>
        </div>
      </div>

      {editing && <MyImport edit={p} onClose={() => setEditing(false)} />}
      {resetting && (
        <div className="my-dim" onMouseDown={e => { if (e.target === e.currentTarget) setResetting(false); }}>
          <div className="my-sheet im-ask" role="alertdialog" aria-modal="true" aria-label="단 초기화">
            <h2>0단으로 되돌리시겠습니까?</h2>
            <p className="my-sheet-text">지금 {p.row}단입니다. 10초 동안은 되살릴 수 있습니다.</p>
            <div className="my-sheet-foot">
              <button type="button" className="my-btn is-sub" autoFocus onClick={() => setResetting(false)}>취소</button>
              <button type="button" className="my-btn" onClick={reset}>초기화</button>
            </div>
          </div>
        </div>
      )}
      {asking && (
        <div className="my-dim" onMouseDown={e => { if (e.target === e.currentTarget) setAsking(false); }}>
          <div className="my-sheet im-ask" role="alertdialog" aria-modal="true" aria-label="도안 지우기">
            <h2>이 도안을 지우시겠습니까?</h2>
            <p className="my-sheet-text">{p.title} · 되돌릴 수 없습니다.</p>
            <div className="my-sheet-foot">
              <button type="button" className="my-btn is-sub" autoFocus onClick={() => setAsking(false)}>취소</button>
              <button type="button" className="my-btn" onClick={async () => { await removeImported(p.id).catch(() => {}); router.push("/my"); }}>지우기</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
