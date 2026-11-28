"use client";
// 코스터 모양 (Kim's 시안: the 3D window's "2 모양" panel when the piece is a coaster). Every shape starts from a
// magic ring and is made by technique (lib/coasterShapes): the shape's grid (5 across, each a small outline and
// its name), 만드는 법 (둥글게 돌려뜨기 | 도트로 뜨기), the shape's own sliders, the round that makes the shape as
// bars (the taller the bar, the taller the stitch), and whether it lies flat. 도트로 뜨기: the same outline on the
// gauge's cells, worked in rows - the cells across, the edge, and the cells painted in the board's palette.
// 도안 미리 보기: the pattern's words and its symbol chart a round at a time, beside the 3D - all three from the
// same formulas.
import { useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import { COASTER_KINDS, COASTER_KO, COUNT_RANGE, CT_KO, DOT_RANGE, HEIGHTS, VERDICT_KO, coasterPaint, coasterPlan, countOf, htOf, iconPath, type CoasterKind, type CoasterPlan, type CoasterSpec, type CW } from "@/lib/coasterShapes";
import { drawTrack } from "@/lib/drawMap";
import { shownPlan } from "@/lib/knit";
import { MOTIF_INKS } from "@/lib/motif";
import { gauge, type Plan, type PlanInput } from "@/lib/pattern";
import type { Draft, Project } from "@/lib/types";
import { COLORS } from "./YarnStep";
import { Slide, Tiles } from "./WebPages";
import "./coaster.css";

type Apply = (p: Partial<Draft>) => void;
const LEN_WORD = (k: CoasterKind, v: number) => k === "daisy" ? (v < .6 ? "한길긴뜨기" : "두길긴뜨기") : v < .34 ? "긴뜨기" : v < .67 ? "한길긴뜨기" : "두길긴뜨기";
const SHARP_WORD = (v: number) => { const e = 1 + Math.round(v * 2); return e === 1 ? "줄마다 줄임" : `${e}줄마다 줄임`; };
/** the bars' colour for each stitch (taller, deeper rose) - the board's colours */
const BAR: Record<CW, string> = { sl: "#E7CFCB", sc: "#D9AFAA", hdc: "#C98B8B", dc: "#A9696E", tr: "#8B6064", ch: "#B6944D", pop: "#A9696E" };

export function kindOf(d: Pick<Draft, "coaster" | "shape">): CoasterKind { return d.coaster?.kind ?? (d.shape === "rect" ? "square" : "circle"); }

export function CoasterPanel({ draft, apply, input, pp }: { draft: Draft; apply: Apply; input: PlanInput; pp: Plan }) {
  const s: CoasterSpec | undefined = draft.coaster, kind = kindOf(draft), make = s?.make ?? "round", old = !s && draft.shape === "rect";
  const g = useMemo(() => gauge({ ...input, crochetStitch: null }), [input]);
  const cp = useMemo(() => (make === "round" ? coasterPlan({ a: draft.a, coaster: s ?? { kind: "circle" }, color: draft.color, crochetStitch: draft.crochetStitch }, g) : null), [draft.a, s, draft.color, draft.crochetStitch, g, make]);
  const spec = (k: CoasterKind, m: "round" | "dot" = make): CoasterSpec | undefined =>
    k === "circle" && m === "round" ? undefined : { kind: k, ...(m === "dot" ? { make: "dot" as const, cells: s?.cells, dotEdge: s?.dotEdge } : {}), ...(k === "lemon" && s?.rind ? { rind: s.rind } : {}), ...(s?.corner ? { corner: s.corner } : {}) };
  const pick = (k: CoasterKind) => apply({ shape: "circle", b: draft.a, coaster: spec(k) });
  const set = (p: Partial<CoasterSpec>) => apply({ shape: "circle", coaster: { kind, ...(s ?? {}), ...p } });
  const range = COUNT_RANGE[kind], cnt = s ? countOf(s) : 0, len = s?.len ?? (kind === "daisy" ? .4 : .5);
  return (
    <div className="co">
      <p className="nb-wsubhead">코스터 모양 <small>매직링에서 시작해 기법으로 모양을 만듭니다</small></p>
      <Tiles label="코스터 모양" cols={5} value={kind} onPick={pick} options={COASTER_KINDS.map(([k, ko]): [CoasterKind, React.ReactNode] => [k, <span key={k} className="co-tile"><svg viewBox="0 0 24 24" aria-hidden="true"><path d={iconPath({ kind: k, ...(k === kind ? s : {}) })} /></svg>{ko}</span>])} />
      {old && <p className="nb-help">예전 방식의 사각(사슬에서 시작)입니다. 사각을 다시 누르면 매직링에서 모서리로 늘리는 사각으로 바뀝니다.</p>}
      <p className="nb-wsubhead">만드는 법</p>
      <Tiles label="만드는 법" cols={2} value={make} onPick={m => apply({ shape: "circle", coaster: spec(kind, m) })} options={[["round", "둥글게 돌려뜨기", "코 높이로 모양"], ["dot", "도트로 뜨기", "칸을 왕복뜨기로"]]} />
      <div className="nb-sliders nb-sliders-1">
        <Slide label="크기 (폭)" min={6} max={25} step={.5} value={Math.min(25, Math.max(6, draft.a))} onChange={v => apply({ a: v, b: v })} text={`${draft.a}cm`} />
        {make === "round" && kind === "heart" && <>
          <Slide label="위 오목함" min={0} max={1} step={.05} value={s?.dip ?? .55} onChange={v => set({ dip: Math.round(v * 100) / 100 })} text={`${Math.round((s?.dip ?? .55) * 100)}%`} />
          <Slide label="아래 뾰족함" min={0} max={1} step={.05} value={s?.point ?? .6} onChange={v => set({ point: Math.round(v * 100) / 100 })} text={`${Math.round((s?.point ?? .6) * 100)}%`} />
          <Slide label="테두리 바퀴" min={0} max={3} step={1} value={s?.edge ?? 1} onChange={v => set({ edge: Math.round(v) })} text={`${s?.edge ?? 1}바퀴`} />
        </>}
        {(kind === "heart" && make === "dot") && <Slide label="위 오목함" min={0} max={1} step={.05} value={s?.dip ?? .55} onChange={v => set({ dip: Math.round(v * 100) / 100 })} text={`${Math.round((s?.dip ?? .55) * 100)}%`} />}
        {range && <Slide label={kind === "star" ? "뾰족 수" : kind === "cloud" ? "볼록 수" : kind === "lemon" ? "조각 수" : "꽃잎 수"} min={range[0]} max={range[1]} step={1} value={cnt} onChange={v => set({ count: Math.round(v) })} text={`${cnt}${kind === "lemon" ? "조각" : kind === "star" || kind === "cloud" ? "개" : "장"}`} />}
        {(kind === "flower" || kind === "daisy") && <Slide label="꽃잎 길이" min={0} max={1} step={.05} value={len} onChange={v => set({ len: Math.round(v * 100) / 100 })} text={make === "dot" ? `${Math.round(len * 100)}%` : LEN_WORD(kind, len)} />}
        {kind === "star" && <Slide label="뾰족한 정도" min={0} max={1} step={.05} value={len} onChange={v => set({ len: Math.round(v * 100) / 100 })} text={make === "dot" ? `${Math.round(len * 100)}%` : SHARP_WORD(len)} />}
        {make === "dot" && <Slide label="칸 수 (가로)" min={DOT_RANGE[0]} max={DOT_RANGE[1]} step={1} value={coasterPaint({ a: draft.a, coaster: s, color: draft.color }, g).gw} onChange={v => set({ cells: Math.round(v), dot: null })} text={`${coasterPaint({ a: draft.a, coaster: s, color: draft.color }, g).gw}칸`} />}
      </div>
      {make === "round" && (kind === "square" || kind === "hexagon" || kind === "octagon") && <>
        <p className="nb-wsubhead">모서리</p>
        <Tiles label="모서리" cols={2} value={s?.corner ?? "inc"} onPick={v => set({ corner: v as "inc" | "ch" })} options={[["inc", "넣어뜨기", kind === "square" ? "모서리 코에 3코" : "모서리 코에 2코"], ["ch", "사슬", kind === "square" ? "모서리마다 사슬 2" : "모서리마다 사슬 1"]]} />
      </>}
      {kind === "lemon" && <>
        <p className="nb-wsubhead">껍질 색</p>
        <div className="cs-dots" role="radiogroup" aria-label="껍질 색">
          {[["레몬", "#E8C96A"], ...COLORS.filter(([, h]) => h !== "#FFFFFF"), ...MOTIF_INKS.map(c => [c.name, c.hex] as [string, string])].map(([nm, hex]) => <button key={nm + hex} type="button" role="radio" className="cs-dot" title={nm} aria-label={nm} aria-checked={(s?.rind ?? "#E8C96A").toUpperCase() === hex.toUpperCase()} style={{ background: hex }} onClick={() => set({ rind: hex })} />)}
        </div>
        <p className="nb-help">과육은 실 색, 마지막 두 단은 흰 띠와 껍질입니다. 조각 선은 다 뜬 뒤 흰 실로 겉뜨기를 걸어 나눕니다.</p>
      </>}
      {make === "dot" && <DotBoard draft={draft} g={g} set={set} />}
      {make === "round" && cp && <ShapeRound cp={cp} />}
      <p className={"co-flat is-" + (make === "dot" ? "rows" : cp?.verdict ?? "flat")} role="status">{make === "dot" ? VERDICT_KO.rows : VERDICT_KO[cp?.verdict ?? "flat"]}</p>
      <Preview input={input} pp={pp} cp={cp} />
    </div>
  );
}

/** "○단 · 모양 잡는 단": the round that makes the shape, every stitch a bar as tall as the stitch (a star: its
 *  point's rows; a polygon: its corners; a lemon: its coloured rounds) */
function ShapeRound({ cp }: { cp: CoasterPlan }) {
  const poly = cp.kind === "square" || cp.kind === "hexagon" || cp.kind === "octagon";
  if (cp.kind === "circle") return null;
  if (cp.kind === "lemon") return (
    <div className="co-box"><p className="co-boxh">색 바퀴<small>{cp.rounds.length}단</small></p>
      <div className="co-bands">{cp.rounds.map(r => <i key={r.no} style={{ background: cp.palette[r.color] }} title={`${r.no}단`} />)}</div>
      <p className="co-legend"><span><i style={{ background: cp.palette[0] }} />과육</span><span><i style={{ background: cp.palette[1] }} />흰 띠</span><span><i style={{ background: cp.palette[2] }} />껍질</span></p>
    </div>
  );
  if (cp.kind === "star") {
    const rows = cp.rounds.filter(r => r.rows), mx = Math.max(...rows.map(r => r.n));
    return (
      <div className="co-box"><p className="co-boxh">뾰족 · 되돌아 줄이는 삼각형<small>뾰족마다 {rows.length}줄</small></p>
        <svg className="co-bars" viewBox={`0 0 ${rows.length * 10} 40`} preserveAspectRatio="none" aria-label="뾰족 줄마다 코 수">{rows.map((r, i) => <rect key={i} x={i * 10 + 1} y={40 - r.n / mx * 38} width={8} height={r.n / mx * 38} fill={BAR.sc} />)}</svg>
        <p className="co-note">{rows.map(r => r.n).join(" → ")}코 · 줄마다 기둥사슬 1, 뒤집어서</p>
      </div>
    );
  }
  const r = poly ? cp.rounds[cp.rounds.length - 1] : cp.rounds[cp.shapeAt];
  if (!r) return null;
  const n = r.pts.length, max = htOf("tr") + .4;
  return (
    <div className="co-box"><p className="co-boxh">{r.no}단 · {poly ? "모서리에 늘림" : "모양 잡는 단"}<small>총 {r.n}코</small></p>
      <svg className="co-bars" viewBox={`0 0 ${n * 4} 44`} preserveAspectRatio="none" role="img" aria-label={`${r.no}단 자리마다 코 높이`}>
        {r.pts.map((q, i) => { const h = q.t === "ch" ? .55 : htOf(q.t), y = 44 - h / max * 42; return <rect key={i} x={i * 4 + .4} y={y} width={3.2} height={44 - y} fill={BAR[q.t]} />; })}
      </svg>
      <p className="co-legend">{HEIGHTS.map(t => <span key={t}><i style={{ background: BAR[t], height: 4 + htOf(t) * 3.4 }} />{CT_KO[t]}</span>)}{r.pts.some(q => q.t === "ch") && <span><i style={{ background: BAR.ch, height: 4 }} />사슬</span>}</p>
    </div>
  );
}

/** 도트로 뜨기: the outline's cells, painted in the board's colours (the yarn's own colour and the board's inks) */
function DotBoard({ draft, g, set }: { draft: Draft; g: ReturnType<typeof gauge>; set: (p: Partial<CoasterSpec>) => void }) {
  const s = draft.coaster!, f = coasterPaint({ a: draft.a, coaster: s, color: draft.color }, g), pal = [f.palette[0], ...MOTIF_INKS.map(c => c.hex)];
  const [ink, setInk] = useState(1), cv = useRef<HTMLCanvasElement>(null), down = useRef(false), cells = useRef(f.cells); cells.current = f.cells;
  const C = Math.max(6, Math.min(14, Math.floor(300 / Math.max(f.gw, f.gh))));
  useEffect(() => {
    const c = cv.current; if (!c) return; const dpr = Math.min(2, window.devicePixelRatio || 1); c.width = f.gw * C * dpr; c.height = f.gh * C * dpr;
    const x = c.getContext("2d")!; x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, f.gw * C, f.gh * C);
    for (let r = 0; r < f.gh; r++) for (let k = 0; k < f.gw; k++) { const v = f.cells[r * f.gw + k]; if (v === ".") continue; x.fillStyle = pal[parseInt(v, 36)] ?? pal[0]; x.fillRect(k * C, r * C, C, C); }
    x.strokeStyle = "rgba(89,70,52,.18)"; x.lineWidth = 1; for (let k = 0; k <= f.gw; k++) { x.beginPath(); x.moveTo(k * C + .5, 0); x.lineTo(k * C + .5, f.gh * C); x.stroke(); } for (let r = 0; r <= f.gh; r++) { x.beginPath(); x.moveTo(0, r * C + .5); x.lineTo(f.gw * C, r * C + .5); x.stroke(); }
  });
  const paint = (e: RPointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect(), k = Math.floor((e.clientX - r.left) / r.width * f.gw), j = Math.floor((e.clientY - r.top) / r.height * f.gh), i = j * f.gw + k;
    if (k < 0 || j < 0 || k >= f.gw || j >= f.gh || cells.current[i] === "." || cells.current[i] === ink.toString(36)) return;
    const next = cells.current.slice(0, i) + ink.toString(36) + cells.current.slice(i + 1); cells.current = next;
    set({ dot: { gw: f.gw, gh: f.gh, cells: next, palette: pal } });
  };
  const n = f.cells.replace(/\./g, "").length;
  return (
    <div className="co-box">
      <p className="co-boxh">칸 그림<small>{f.gw} × {f.gh}칸 · 칸 {n}개</small></p>
      <div className="cs-dots co-inks" role="radiogroup" aria-label="칠할 색">
        {pal.map((hex, i) => <button key={i} type="button" role="radio" className="cs-dot" aria-label={i === 0 ? "바탕" : MOTIF_INKS[i - 1].name} title={i === 0 ? "바탕 (실 색)" : MOTIF_INKS[i - 1].name} aria-checked={ink === i} style={{ background: hex }} onClick={() => setInk(i)} />)}
        <button type="button" className="asm-btn co-clear" onClick={() => set({ dot: null })}>초기화</button>
      </div>
      <canvas ref={cv} className="co-board" style={{ width: f.gw * C, height: f.gh * C }} aria-label="칸 그림판"
        onPointerDown={e => { down.current = true; e.currentTarget.setPointerCapture(e.pointerId); paint(e); }} onPointerMove={e => { if (down.current) paint(e); }} onPointerUp={() => { down.current = false; }} />
      <p className="nb-wsubhead">가장자리</p>
      <Tiles label="가장자리" cols={2} value={s.dotEdge ?? "step"} onPick={v => set({ dotEdge: v as "step" | "sc" })} options={[["step", "계단 그대로", "칸 모양대로"], ["sc", "테두리로 정리", "짧은뜨기 1바퀴"]]} />
      <p className="nb-help">칸 하나가 짧은뜨기 몇 코입니다. 아래에서부터 왕복으로 뜨고, 칸 색이 바뀌는 자리에서 실을 바꿉니다.</p>
    </div>
  );
}

/** 도안 미리 보기: the words and the symbol chart of one round, moved round by round - from the same plan */
function Preview({ input, pp, cp }: { input: PlanInput; pp: Plan; cp: CoasterPlan | null }) {
  const [open, setOpen] = useState(false), [style, setStyle] = useState<"korean" | "plain">("korean");
  const shown = useMemo(() => (open ? shownPlan(input, style) : null), [open, input, style]);
  const rows = shown?.rows.filter(r => r.part !== "finish") ?? [];
  const [at, setAt] = useState<number | null>(null), cur = Math.min(rows.length - 1, at ?? Math.max(0, cp && cp.shapeAt >= 0 ? cp.shapeAt : rows.length - 1));
  const cv = useRef<HTMLCanvasElement>(null);
  useEffect(() => { if (open && cv.current && rows.length) drawTrack(cv.current, { ...(input as unknown as Project), id: "", created: 0, measuredH: null, current: cur }, pp); });
  return (
    <div className="co-pre">
      <button type="button" className="asm-btn" aria-expanded={open} onClick={() => setOpen(v => !v)}>{open ? "도안 미리 보기 닫기" : "도안 미리 보기"}</button>
      {open && rows.length > 0 && <div className="co-pre-body">
        <div className="co-pre-bar">
          <span className="nb-seg" role="radiogroup" aria-label="표기">{([["korean", "한국식 표기"], ["plain", "풀어 쓰기"]] as const).map(([k, t]) => <button key={k} type="button" role="radio" aria-checked={style === k} onClick={() => setStyle(k)}>{t}</button>)}</span>
          <span className="co-step"><button type="button" className="asm-btn" aria-label="이전 단" disabled={cur <= 0} onClick={() => setAt(cur - 1)}>‹</button><b>{rows[cur].label}</b><button type="button" className="asm-btn" aria-label="다음 단" disabled={cur >= rows.length - 1} onClick={() => setAt(cur + 1)}>›</button></span>
        </div>
        <canvas ref={cv} className="co-chart" aria-label="기호도안" />
        <p className="co-row"><b>{rows[cur].label}</b> {rows[cur].how}</p>
        <p className="co-why">{rows[cur].why}</p>
        {shown!.rows.filter(r => r.part === "finish").map(r => <p key={r.label} className="co-why"><b>{r.label}</b> {r.how}</p>)}
      </div>}
    </div>
  );
}
