// 코스터 모양 (Kim: 3D 창의 코스터에 모양을 늘려 줘). Every round coaster starts from a magic ring and is worked
// round and round; its shape comes from technique alone - where the increases go, how tall each stitch is
// (빼뜨기 · 짧은뜨기 · 긴뜨기 · 한길긴뜨기 · 두길긴뜨기, their heights the symbol chart's own CHART_HT), and chains
// for a point. Every number is a formula of the gauge (g.h a 짧은뜨기 round's height, g.w a stitch's width):
//   circle      6 a round more (the plan's own circle, lib/pattern planBottom)
//   polygon     the increases a flat n-gon needs a round - its perimeter grows 2·n·tan(π/n) × 코 높이 (2π for a
//               circle) - gathered at its n corners: a corner stitch worked 2 or 3 times, or a chain at the corner
//   outline     (하트, 구름) the shape as the distance from the middle in each direction, r(θ): a few rounds of
//               circle first, then the shaping rounds - in each place the distance still to go (target − now)
//               picks the nearest stitch height; the round's increases are the flat rule's (2π × the round's
//               mean stitch height ÷ a stitch's width), shared out where the round grows most; a point is a
//               두길긴뜨기, chains, a 두길긴뜨기 in one stitch. Edging rounds of 짧은뜨기 after, the same rule.
//   petals      (꽃, 데이지) [짧은뜨기 – a fan of tall stitches – 짧은뜨기] n times over a circle; the petal's height
//               is its stitch, the fan's size the flat rule's
//   star        n points over a circle, each a triangle worked back and forth (사슬 1, 뒤집어서), narrowing to a
//               stitch - how often it narrows is how sharp it is
//   lemon       a circle in coloured rounds (과육, 흰 띠, 껍질) and its segments as lines worked on it after
// 평평함 (flat / wavy / cupped): each round's real growth (its new stitches × a stitch's width) against what a flat
// round of its height needs (2π × its mean stitch height; an n-gon's 2·n·tan(π/n)).
// Dots (도트로 뜨기): the same outline on a grid of the gauge's cells, worked flat in rows (lib/pattern planPaint).
// Only the general way such shapes are made is used - no other pattern's counts, charts or words.
import { CHART_HT } from "./crochetChart";
import type { Gauge, PaintShape, PlanInput, Row } from "./pattern";

export type CoasterKind = "circle" | "square" | "hexagon" | "octagon" | "heart" | "cloud" | "flower" | "daisy" | "star" | "lemon";
export const COASTER_KINDS: [CoasterKind, string][] = [["circle", "원형"], ["square", "사각"], ["hexagon", "육각"], ["octagon", "팔각"], ["heart", "하트"],
  ["cloud", "구름"], ["flower", "꽃"], ["daisy", "데이지"], ["star", "별"], ["lemon", "레몬"]];
export const COASTER_KO = Object.fromEntries(COASTER_KINDS) as Record<CoasterKind, string>;

/** what the reader picked (Draft.coaster). Unset (or 원형 worked round): the coaster as it always was. */
export interface CoasterSpec {
  kind: CoasterKind;
  /** 둥글게 돌려뜨기 (round, the default) or 도트로 뜨기 (rows over the gauge's cells) */
  make?: "round" | "dot";
  /** a polygon's corner: the corner stitch worked more than once (넣어뜨기), or a chain */
  corner?: "inc" | "ch";
  /** 하트: how deep the top dips, how pointed the bottom is (0..1), the edging rounds (0..3) */
  dip?: number; point?: number; edge?: number;
  /** petals (꽃, 데이지), points (별), bumps (구름), segments (레몬) */
  count?: number;
  /** a petal's length / a star's sharpness (0..1) */
  len?: number;
  /** 레몬: the peel's colour */
  rind?: string;
  /** 도트: cells across, the edge (계단 그대로 | 짧은뜨기 한 바퀴), and the cells as painted (PaintShape's cells,
   *  `gw` across - painted again when the cells across change) */
  cells?: number;
  dotEdge?: "step" | "sc";
  dot?: { gw: number; gh: number; cells: string; palette: string[] } | null;
}

export const COUNT_RANGE: Partial<Record<CoasterKind, [number, number, number]>> = { flower: [5, 8, 6], daisy: [8, 14, 10], star: [5, 8, 5], cloud: [5, 9, 6], lemon: [6, 12, 8] };
export const countOf = (s: CoasterSpec) => { const r = COUNT_RANGE[s.kind]; return r ? Math.max(r[0], Math.min(r[1], Math.round(s.count ?? r[2]))) : 0; };
const num = (v: number | undefined, d: number) => (v == null || !Number.isFinite(v) ? d : Math.max(0, Math.min(1, v)));

/** the coaster's own stitch, from the 기법 picked (이랑뜨기 is 짧은뜨기 in the back loop) */
export const baseOf = (p: { crochetStitch?: string | null }): CT => (p.crochetStitch === "hdc" ? "hdc" : p.crochetStitch === "dc" ? "dc" : "sc");
/** a round's 기둥사슬 in the base stitch (짧은뜨기 1, 긴뜨기 2, 한길긴뜨기 3) */
export const turnOf = (t: CT) => (t === "dc" ? 3 : t === "hdc" ? 2 : 1);
/** made from these formulas (not the plain circle / the old square from a chain) */
export const isShapedCoaster = (p: { object?: string; coaster?: CoasterSpec | null; free?: unknown; paint?: unknown }) =>
  p.object === "coaster" && !!p.coaster && !p.free && !p.paint && (p.coaster.kind !== "circle" || p.coaster.make === "dot");
export const isDotCoaster = (p: { object?: string; coaster?: CoasterSpec | null; free?: unknown; paint?: unknown }) => isShapedCoaster(p) && p.coaster!.make === "dot";
export const isRoundCoaster = (p: { object?: string; coaster?: CoasterSpec | null; free?: unknown; paint?: unknown }) => isShapedCoaster(p) && p.coaster!.make !== "dot";

// ---------------------------------------------------------------- stitches and their heights
export type CT = "sl" | "sc" | "hdc" | "dc" | "tr";
export type CW = CT | "ch" | "pop";
export const HEIGHTS: CT[] = ["sl", "sc", "hdc", "dc", "tr"];
export const CT_KO: Record<CW, string> = { sl: "빼뜨기", sc: "짧은뜨기", hdc: "긴뜨기", dc: "한길긴뜨기", tr: "두길긴뜨기", ch: "사슬", pop: "구슬뜨기" };
/** a stitch's height against a 짧은뜨기's (the chart's CHART_HT: 빼뜨기 .45 · 짧은 .95 · 긴 1.45 · 한길 2.05 · 두길 2.7) */
export const htOf = (t: CW) => (t === "ch" ? 0 : CHART_HT[t] / CHART_HT.sc);
const nearest = (d: number, allowed: CT[] = HEIGHTS): CT => { let b = allowed[0]; for (const t of allowed) if (Math.abs(htOf(t) - d) < Math.abs(htOf(b) - d)) b = t; return b; };
const lower = (t: CT): CT => HEIGHTS[Math.max(1, HEIGHTS.indexOf(t) - 1)];

/** what is worked into one stitch of the round (or row) before: `into` 1 (2: two stitches worked together as one;
 *  0: nothing - a chain on its own), the stitches made there in order ([] with into 1: that stitch is skipped) */
export interface CG { into: number; w: [CW, number][]; /** a chain over the stitch below, that stitch skipped (a hole) */ over?: boolean }
/** a stitch's head in the plane (cm, the middle of the ring at 0, y up the page) and what it is */
export interface CPt { x: number; y: number; t: CW; col?: number }
export interface CRound {
  /** 1-based; `label` when it is not "n단" (a star's point rows) */
  no: number; label?: string;
  /** which of the four steps (매직링 · 늘리기 · 모양 잡기 · 테두리) */
  step: 0 | 1 | 2 | 3;
  n: number; prev: number;
  /** null: a round of the plain circle, written by its own formula (짧은뜨기 (r−2), 늘림 1 ...) */
  groups: CG[] | null;
  /** the first round: into the magic ring */
  ring?: boolean;
  /** worked back and forth, once on each point (a star's): `pieces` the points' stitches apart */
  rows?: { pieces: CPt[][]; turn: boolean };
  pts: CPt[];
  /** the colour (palette index) */
  color: number;
  /** flatness: the real growth and the flat round's (cm), their ratio (null: not judged - the ring, a point's rows) */
  got: number; ref: number; q: number | null;
  why: string;
  /** what a round says before its stitches (네 모서리에 마커 ...) */
  lead?: string;
}
export type Verdict = "flat" | "wave" | "cup" | "rows";
export const VERDICT_KO: Record<Verdict, string> = { flat: "다 뜨면 평평합니다", wave: "가장자리가 물결칩니다", cup: "가운데가 오목해집니다", rows: "왕복뜨기라 평평합니다" };
export const VERDICT_SHORT: Record<Verdict, string> = { flat: "평평합니다", wave: "물결칩니다", cup: "오목해집니다", rows: "왕복뜨기라 평평합니다" };
export interface CoasterPlan {
  kind: CoasterKind; rounds: CRound[];
  /** the round whose stitches make the shape (its heights are drawn in the panel) - -1 when none does */
  shapeAt: number;
  verdict: Verdict; widthCm: number; heightCm: number;
  /** the colours by index: 0 the yarn's own, then the lemon's */
  palette: string[];
  /** where the stitch height changes (cm in the plane), for the 3D's 구조 view */
  marks: [number, number][];
  /** the four steps' names for this shape */
  steps: [string, string, string, string];
  /** a last step with no stitches of its own (레몬의 조각 선) */
  finish?: string;
}
/** flat within these: the growth a little short (6 a round on a circle is 0.91 of 2π) or a little over */
export const FLAT_LO = .8, FLAT_HI = 1.18;
export const verdictOf = (q: number): Verdict => (q > FLAT_HI ? "wave" : q < FLAT_LO ? "cup" : "flat");
/** the whole piece's verdict: the rounds that are judged, after the second (the ring and its first round are
 *  always odd) - their mean, and any one far out of line */
export function overall(rounds: { q: number | null; step?: number }[]): Verdict {
  // a round that makes the shape (its petals, its heights) is judged on its own; the rest by their mean
  for (const r of rounds) if (r.step === 2 && r.q != null && verdictOf(r.q) !== "flat") return verdictOf(r.q);
  const qs = rounds.slice(2).map(r => r.q).filter((q): q is number => q != null);
  if (!qs.length) return "flat";
  const mean = qs.reduce((a, b) => a + b, 0) / qs.length, hi = Math.max(...qs), lo = Math.min(...qs);
  if (hi > 1.45) return "wave"; if (lo < .6) return "cup";
  return verdictOf(mean);
}
const TAU = Math.PI * 2;
const wrap = (a: number) => ((a % TAU) + TAU) % TAU;
const sumW = (g: CG) => g.w.reduce((k, [, n]) => k + n, 0);
export const countGroups = (gs: CG[]) => gs.reduce((k, g) => k + sumW(g), 0);
const used = (gs: CG[]) => gs.reduce((k, g) => k + g.into, 0);
const meanHt = (pts: CPt[]) => { const s = pts.filter(p => p.t !== "ch"); return s.length ? s.reduce((k, p) => k + htOf(p.t), 0) / s.length : 1; };
/** growth against a flat round's: `K` 2π (a circle) or the polygon's */
export const flatQ = (n: number, prev: number, pts: CPt[], g: Gauge, K = TAU) => { const got = (n - prev) * g.w, ref = K * meanHt(pts) * g.h; return { got, ref, q: ref > 0 ? got / ref : null }; };

// ---------------------------------------------------------------- outlines: each shape as r(θ), its width 1
/** a closed outline (its width 1, centred on the ring) sampled as points; also the panel's small pictures */
export function outlinePts(s: CoasterSpec, M = 240): [number, number][] {
  const k = s.kind, out: [number, number][] = [];
  if (k === "square" || k === "hexagon" || k === "octagon") {
    const n = k === "square" ? 4 : k === "hexagon" ? 6 : 8, a0 = n === 4 ? Math.PI / 4 : n === 6 ? Math.PI / 2 : Math.PI / 8, R = .5 / Math.cos(Math.PI / n);
    for (let i = 0; i < n; i++) { const a = a0 + i * TAU / n; out.push([R * Math.cos(a), R * Math.sin(a)]); }
    return out;
  }
  if (k === "heart") {
    // (Kim: 더 뾰족) the heart drawn as a heart is drawn - the classic curve, its two lobes, the notch between them and
    // the point at its foot a true corner: 아래 뾰족함 sharpens the point (the sides' power), 위 오목함 deepens the notch
    const pt = num(s.point, 1), dip = num(s.dip, .55), e = 1 + 2 * pt;
    for (let i = 0; i < M; i++) { const t = i / M * TAU, sn = Math.sin(t); out.push([16 * Math.sign(sn) * Math.abs(sn) ** e, 13 * Math.cos(t) - (2 + 6 * dip) * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)]); }
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const [x, y] of out) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    // (the ring a little above the middle, where the heart is widest - every direction from it meets the outline once)
    const w = x1 - x0 || 1, cx = (x0 + x1) / 2, cy = y0 + (y1 - y0) * .58;
    return out.map(([x, y]) => [(x - cx) / w, (y - cy) / w]);
  }
  for (let i = 0; i < M; i++) { const t = i / M * TAU; const r = rawR(s, t); out.push([r * Math.cos(t), r * Math.sin(t)]); }
  // width 1, centred across
  let x0 = 1e9, x1 = -1e9; for (const [x] of out) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); }
  const w = x1 - x0 || 1, cx = (x0 + x1) / 2;
  return out.map(([x, y]) => [(x - cx) / w, y / w]);
}
/** the shape's distance from the middle in the direction t (unscaled) */
function rawR(s: CoasterSpec, t: number): number {
  switch (s.kind) {
    case "heart": {
      // u: the angle from the top. Two lobes either side of the top, the top dipping in, the bottom coming to a
      // point (|u| makes it a V there); a little wider than tall
      const u = Math.abs(((wrap(t - Math.PI / 2) + Math.PI) % TAU) - Math.PI), dip = num(s.dip, .55), pt = num(s.point, 1);
      const r = .8 + .24 * Math.exp(-(((u - .95) / .72) ** 2)) - dip * .34 * Math.exp(-((u / .34) ** 2)) + pt * .46 * Math.max(0, (u - 1.45) / (Math.PI - 1.45)) ** 1.05;
      return r * (1 + .12 * Math.cos(t) ** 2);
    }
    case "cloud": {
      const n = countOf(s), e = 1 / Math.sqrt(Math.cos(t) ** 2 + (Math.sin(t) / .8) ** 2);
      return e * (.84 + .16 * Math.abs(Math.cos(n * t / 2)) ** .6);
    }
    case "flower": { const n = countOf(s), L = .2 + .3 * num(s.len, .5); return .55 + L * Math.abs(Math.cos(n * (t - Math.PI / 2) / 2)) ** .9; }
    case "daisy": { const n = countOf(s), L = .3 + .35 * num(s.len, .5); return .45 + L * Math.abs(Math.cos(n * (t - Math.PI / 2) / 2)) ** 3; }
    case "star": { const n = countOf(s), f = ((t - Math.PI / 2) / TAU * n % 1 + 1) % 1, tri = 1 - Math.abs(f - .5) * 2; return .42 + (.35 + .3 * num(s.len, .5)) * Math.max(0, 2 * tri - 1) ** 1; }
    default: return 1;
  }
}
/** an outline's distance from the middle in the direction t, by casting a ray to it */
export function rayR(pts: [number, number][], t: number): number {
  const dx = Math.cos(t), dy = Math.sin(t); let best = 0;
  for (let i = 0; i < pts.length; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length], ex = bx - ax, ey = by - ay, den = dx * ey - dy * ex;
    if (Math.abs(den) < 1e-12) continue;
    const s = (ax * ey - ay * ex) / den, u = (ax * dy - ay * dx) / den;
    if (s > 0 && u >= -1e-9 && u <= 1 + 1e-9) best = Math.max(best, s);
  }
  return best;
}
/** a path for the panel's tile (an SVG path in a 0..`box` square) */
export function iconPath(s: CoasterSpec, box = 24): string {
  const p = outlinePts(s, 120); let y0 = 1e9, y1 = -1e9; for (const [, y] of p) { y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const k = box * .86 / Math.max(1, y1 - y0), cy = (y0 + y1) / 2;
  return p.map(([x, y], i) => `${i ? "L" : "M"}${(box / 2 + x * k).toFixed(2)} ${(box / 2 - (y - cy) * k).toFixed(2)}`).join("") + "Z";
}

// ---------------------------------------------------------------- the rounds
// 기법 (Kim: 3D에서 기법 적용): the stitch picked in 기법과 무늬 is the coaster's own stitch - its rounds are worked in
// it (as tall as it is: CHART_HT), a flat circle of it gains 2π × its height ÷ a stitch's width a round (짧은뜨기 6,
// 긴뜨기 10, 한길긴뜨기 14), polygons and edgings are worked in it; the shaping rounds' heights stay their own.
// Set for one coasterPlan at a time.
let BS: CT = "sc", HB = 1, K6 = 6;
/** a flat circle's increases a round in the base stitch (짧은뜨기 keeps its 6) */
export const circleInc = (t: CT, g: Gauge) => (t === "sc" ? 6 : Math.max(6, 2 * Math.round(Math.PI * htOf(t) * g.h / g.w)));
/** the plain circle's round r: its heads evenly round (odd rounds half a stitch on, as the increases move); in 짧은뜨기
 *  written by the circle's own formula (groups null), in a taller stitch by its groups */
function circleRound(r: number, g: Gauge, color = 0): CRound {
  const n = K6 * r, rad = r * HB, off = r % 2 ? .5 : 0, pts: CPt[] = [];
  for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + (i + .5 + off) / n * TAU; pts.push({ x: rad * Math.cos(a), y: rad * Math.sin(a), t: BS }); }
  const f = r === 1 ? { got: 0, ref: 0, q: null } : flatQ(n, K6 * (r - 1), pts, g);
  let groups: CG[] | null = null;
  if (BS !== "sc") {
    groups = r === 1 ? [{ into: 0, w: [[BS, K6]] }] : [];
    if (r > 1) for (let k = 0; k < K6; k++) { for (let j = 0; j < r - 2; j++) groups.push({ into: 1, w: [[BS, 1]] }); groups.push({ into: 1, w: [[BS, 2]] }); }
  }
  return { no: r, step: r === 1 ? 0 : 1, n, prev: r === 1 ? 0 : K6 * (r - 1), groups, ring: r === 1, pts, color, ...f,
    why: r === 1 ? "매직링에서 시작합니다" : `${K6 * (r - 1)} + 늘림 ${K6} = ${n} · 평평한 원은 한 단에 2π × 코 높이만큼 둘레가 늘어 ${CT_KO[BS]}는 ${K6}코씩 늘립니다` };
}

/** a radius at every direction, read off a round's heads (between two heads: in a straight line) */
function radiusOf(pts: CPt[]): (t: number) => number {
  // (a point's chains count: the round after goes round them)
  const a = pts.map(p => [wrap(Math.atan2(p.y, p.x)), Math.hypot(p.x, p.y)] as [number, number]).sort((x, y) => x[0] - y[0]);
  if (!a.length) return () => 0;
  return (t: number) => {
    const u = wrap(t); let i = a.findIndex(q => q[0] > u); if (i < 0) i = a.length;
    const A = a[(i - 1 + a.length) % a.length], B = a[i % a.length], span = wrap(B[0] - A[0]) || TAU, f = wrap(u - A[0]) / span;
    return A[1] + (B[1] - A[1]) * f;
  };
}
const angles = (pts: CPt[]) => pts.map(p => Math.atan2(p.y, p.x));
/** each head's cell: from halfway to the one before to halfway to the one after (in the order worked) */
function cells(pts: CPt[]): [number, number][] {
  const a = angles(pts), n = a.length;
  return a.map((x, i) => { const p = a[(i - 1 + n) % n], q = a[(i + 1) % n], dp = wrap(x - p), dq = wrap(q - x); return [x - (n === 1 ? Math.PI : dp / 2), x + (n === 1 ? Math.PI : dq / 2)]; });
}
/** shares an integer total out by weight, spread evenly along the round (each share the running total rounded,
 *  so equal weights give the increases at even steps), each share kept to [lo, hi] - what one cannot hold goes
 *  on to the next */
function share(total: number, w: number[], lo: number, hi: number): number[] {
  const n = w.length, out = new Array(n).fill(lo), left = total - lo * n;
  if (left <= 0 || !n) return out;
  const pos = w.map(x => Math.max(0, x)), W = pos.reduce((a, b) => a + b, 0), ws = W > 0 ? pos : w.map(() => 1), WW = W > 0 ? W : n;
  let acc = 0, given = 0;
  for (let i = 0; i < n; i++) { acc += ws[i] / WW * left; const put = Math.max(0, Math.min(hi - lo, Math.round(acc) - given)); out[i] += put; given += put; }
  let rest = total - out.reduce((a, b) => a + b, 0);
  for (let pass = 0; rest > 0 && pass < 4; pass++) for (let i = 0; i < n && rest > 0; i++) if (out[i] < hi) { out[i]++; rest--; }
  return out;
}

/** One round worked on the heads `prev` (in the order worked): in each place the stitch nearest to `want(t)` (in
 *  짧은뜨기 heights; `only` for an edging round), as many stitches more as a flat round of those heights needs
 *  (2π × their mean height ÷ a stitch's width), shared out where the round grows most - never more than three in
 *  one stitch. `tip`: a direction where the round ends in a point - a 두길긴뜨기, `tip.ch` chains, a 두길긴뜨기, all
 *  in one stitch. */
function workedRound(prev: CPt[], g: Gauge, want: (t: number) => number, opts: { only?: CT[]; tip?: { t: number; ch: number } | null; step: 0 | 1 | 2 | 3; no: number; color?: number; why: (dN: number, hm: number) => string;
  /** (Kim: 코의 길이를 임의로 조작해서 하트 모양으로) where each head is drawn: on the outline itself, its stitch a little
   *  longer or shorter than its own height - the words still name the nearest stitch */
  at?: (t: number) => number }): CRound {
  const P = prev.length, cur = radiusOf(prev), cs = cells(prev), mid = cs.map(([a, b]) => (a + b) / 2);
  const ty = mid.map(t => nearest(want(t), opts.only));
  // the tip's stitch: the head nearest its direction
  let tipI = -1; if (opts.tip) { let bd = 9; mid.forEach((t, i) => { const d = Math.abs(((wrap(t - opts.tip!.t) + Math.PI) % TAU) - Math.PI); if (d < bd) { bd = d; tipI = i; } }); }
  const hm = (ty.reduce((k, t, i) => k + htOf(t) * (cs[i][1] - cs[i][0]), 0)) / TAU;
  const tipMore = tipI >= 0 ? 1 + opts.tip!.ch : 0;
  const dN = Math.max(0, Math.round(TAU * hm * g.h / g.w) - tipMore);
  // where the round grows most (a taller stitch over a wider cell) takes more of the increases
  const grow = ty.map((t, i) => (i === tipI ? 0 : htOf(t) * (cs[i][1] - cs[i][0])));
  // (the tip's own stitch takes its group; the rest share the round's stitches)
  const rest = mid.map((_, i) => i).filter(i => i !== tipI), part = share(rest.length + dN, rest.map(i => grow[i]), 1, 3), per = new Array(P).fill(0);
  rest.forEach((i, k) => { per[i] = part[k]; });
  const groups: CG[] = [], pts: CPt[] = [];
  for (let i = 0; i < P; i++) {
    const [a, b] = cs[i];
    if (i === tipI) {
      const c = opts.tip!.ch, t = mid[i], r0 = cur(t);
      groups.push({ into: 1, w: [["tr", 1], ["ch", c], ["tr", 1]] });
      const th = opts.at ? opts.at(t) : r0 + htOf("tr") * g.h, dA = g.w * .6 / Math.max(r0, g.h);
      // (drawn on the outline: the point's two 두길긴뜨기 on its two sides, not bulging past them)
      const on = (u: number) => (opts.at ? opts.at(u) : th);
      pts.push({ x: on(t - dA) * Math.cos(t - dA), y: on(t - dA) * Math.sin(t - dA), t: "tr" });
      // (the point's chains on the point itself, not past it)
      for (let k = 0; k < c; k++) { const rr = th - (c - k - .5) * g.w * .18; pts.push({ x: rr * Math.cos(t), y: rr * Math.sin(t), t: "ch" }); }
      pts.push({ x: on(t + dA) * Math.cos(t + dA), y: on(t + dA) * Math.sin(t + dA), t: "tr" });
      continue;
    }
    const k = per[i], t = ty[i];
    groups.push({ into: 1, w: [[t, k]] });
    for (let j = 0; j < k; j++) { const u = a + (j + .5) / k * (b - a), rr = opts.at ? opts.at(u) : cur(u) + htOf(t) * g.h; pts.push({ x: rr * Math.cos(u), y: rr * Math.sin(u), t }); }
  }
  const n = countGroups(groups), f = flatQ(n, P, pts, g);
  return { no: opts.no, step: opts.step, n, prev: P, groups, pts, color: opts.color ?? 0, ...f, why: opts.why(n - P, hm) };
}

const mm = (cm: number) => `${Math.round(cm * 100) / 10}mm`;

/** a regular n-gon from a ring: the corners' increases (2·n·tan(π/n) × 코 높이 ÷ 코 너비, shared by the corners),
 *  as many rounds as half its width over a round's height */
function polygon(s: CoasterSpec, a: number, g: Gauge): CRound[] {
  const n = s.kind === "square" ? 4 : s.kind === "hexagon" ? 6 : 8, K = 2 * n * Math.tan(Math.PI / n), ch = s.corner === "ch";
  const k = Math.max(1, Math.round(K * HB / g.w / n)), u = n === 4 ? 2 : 1, R = Math.max(3, Math.round(a / 2 / HB));
  const a0 = n === 4 ? Math.PI / 4 : n === 6 ? Math.PI / 2 : Math.PI / 8, rounds: CRound[] = [];
  // the heads of a round on the polygon whose flat sides are `ap` from the middle, each corner group's middle on a corner
  const lay = (types: CW[], ap: number, cornerAt: number[], ): CPt[] => {
    const Rv = ap / Math.cos(Math.PI / n), N = types.length, side = 2 * Rv * Math.sin(Math.PI / n), per = side * n;
    const at = (s0: number): [number, number] => { const s1 = ((s0 % per) + per) % per, i = Math.floor(s1 / side), f = s1 / side - i, A = a0 + i * TAU / n, B = A + TAU / n; return [Rv * Math.cos(A) + (Rv * Math.cos(B) - Rv * Math.cos(A)) * f, Rv * Math.sin(A) + (Rv * Math.sin(B) - Rv * Math.sin(A)) * f]; };
    const off = cornerAt.length ? cornerAt[0] : 0;
    return types.map((t, j) => { const [x, y] = at((j + .5 - off) / N * per); return { x, y, t }; });
  };
  let T = ch ? n * (u + k) : n * u;
  {
    const types: CW[] = []; for (let c = 0; c < n; c++) { for (let j = 0; j < u; j++) types.push(BS); if (ch) for (let j = 0; j < k; j++) types.push("ch"); }
    const groups: CG[] = ch ? Array.from({ length: n }, () => [{ into: 0, w: [[BS, u]] }, { into: 0, w: [["ch", k]] }] as CG[]).flat() : [{ into: 0, w: [[BS, T]] }];
    rounds.push({ no: 1, step: 0, n: T, prev: 0, groups, ring: true, pts: lay(types, HB, ch ? [u + k / 2] : [u / 2]), color: 0, got: 0, ref: 0, q: null,
      lead: ch ? undefined : u === 2 ? "1, 3, 5, 7번째 코에 마커" : `${T}코 모두 모서리입니다`, why: `${n}각형 · 모서리 ${n}곳에서 늘립니다` + (ch ? ` · 모서리마다 사슬 ${k}코` : "") });
  }
  for (let r = 2; r <= R; r++) {
    const prev = T, side = prev / n, groups: CG[] = [], types: CW[] = [];
    if (ch) {
      // the sides' stitches and the corner's chains before each worked into once, then the corner's chains again
      for (let c = 0; c < n; c++) { groups.push({ into: 1, w: [[BS, 1]] }); for (let j = 1; j < side; j++) groups.push({ into: 1, w: [[BS, 1]] }); groups.push({ into: 0, w: [["ch", k]] }); for (let j = 0; j < side; j++) types.push(BS); for (let j = 0; j < k; j++) types.push("ch"); }
    } else {
      // the corner stitch (the middle of the corner below) worked k + 1 times, the side's stitches once
      for (let c = 0; c < n; c++) { groups.push({ into: 1, w: [[BS, k + 1]] }); for (let j = 1; j < side; j++) groups.push({ into: 1, w: [[BS, 1]] }); for (let j = 0; j <= k; j++) types.push(BS); for (let j = 1; j < side; j++) types.push(BS); }
    }
    T = countGroups(groups);
    const pts = lay(types, r * HB, ch ? [side + k / 2] : [(k + 1) / 2]);
    const f = flatQ(T, prev, pts, g, K);
    rounds.push({ no: r, step: r === R ? 3 : 1, n: T, prev, groups, pts, color: 0, ...f,
      why: `${prev} + 모서리 ${n}곳 × ${k} = ${T} · ${n}각형은 한 단에 2·${n}·tan(180°/${n}) × 코 높이 = ${mm(K * HB)}만큼 둘레가 늘어 ${mm(K * HB)} ÷ 코 너비 ${mm(g.w)} ≈ ${n * k}코 늘립니다` });
  }
  return rounds;
}

/** 하트 · 구름: circle rounds, then the shaping rounds - each place's distance still to go picks its stitch - then
 *  edging rounds of 짧은뜨기 */
function outlined(s: CoasterSpec, a: number, g: Gauge): CRound[] {
  const pts0 = outlinePts(s), E = s.kind === "heart" ? Math.round(Math.max(0, Math.min(3, s.edge ?? 1))) : 1;
  // the shape before its edging: each edging round adds a 짧은뜨기's height all round
  const S = (t: number) => Math.max(HB * 1.5, rayR(pts0, t) * a - E * HB);
  let lo = 1e9, hi = 0; for (let i = 0; i < 180; i++) { const r = S(i / 180 * TAU); lo = Math.min(lo, r); hi = Math.max(hi, r); }
  const sl = htOf("sl") * g.h, tr = htOf("tr") * g.h;
  // as many circle rounds as leave room for the shape's nearest part (each shaping round at least a 빼뜨기 there),
  // then as few shaping rounds as reach its farthest (each at most a 두길긴뜨기) - in the base stitch's rounds
  let B = 1, J = Math.max(1, Math.ceil((hi - HB) / (tr * .95)));
  for (let b = Math.floor(lo / HB); b >= 1; b--) { const j = Math.max(1, Math.ceil((hi - b * HB) / (tr * .95))); if (lo - b * HB >= j * sl * .9) { B = b; J = j; break; } }
  const rounds: CRound[] = []; for (let r = 1; r <= B; r++) rounds.push(circleRound(r, g));
  // the heart's point (its bottom) when it is pointed enough: 두길긴뜨기 – 사슬 – 두길긴뜨기 in one stitch
  const pointy = s.kind === "heart" && num(s.point, 1) >= .45;
  for (let j = 1; j <= J; j++) {
    const prev = rounds[rounds.length - 1], cur = radiusOf(prev.pts), left = J - j + 1;
    const want = (t: number) => (S(t) - cur(t)) / left / g.h;
    const tip = pointy && j === J ? { t: -Math.PI / 2, ch: num(s.point, 1) >= .85 ? 2 : 1 } : null;
    rounds.push(workedRound(prev.pts, g, want, { step: 2, no: B + j, tip, at: t => cur(t) + (S(t) - cur(t)) / left, why: (dN, hm) => `모양 잡는 단 · 자리마다 (목표 거리 − 지금 반지름)${left > 1 ? ` ÷ 남은 ${left}단` : ""}에 가장 가까운 코 높이 · 늘림 ${dN}코 = 2π × 평균 코 높이 ${mm(hm * g.h)} ÷ 코 너비 ${mm(g.w)}${tip ? ` · 아래 끝은 두길긴뜨기 – 사슬 ${tip.ch} – 두길긴뜨기` : ""}` }));
  }
  for (let e = 1; e <= E; e++) {
    const prev = rounds[rounds.length - 1];
    rounds.push(workedRound(prev.pts, g, () => htOf(BS), { only: [BS], step: 3, no: B + J + e, at: t => rayR(pts0, t) * a - (E - e) * HB, why: dN => `테두리 · ${CT_KO[BS]}로 한 바퀴 · 늘림 ${dN}코 = 2π × 코 높이 ${mm(HB)} ÷ 코 너비 ${mm(g.w)} · 윤곽을 매끈하게 정리합니다` }));
  }
  return rounds;
}

/** 꽃 · 데이지: a circle whose last round holds n petals' worth, then [짧은뜨기 – a fan – 짧은뜨기] n times */
function petals(s: CoasterSpec, a: number, g: Gauge): CRound[] {
  const n = countOf(s), daisy = s.kind === "daisy", L = num(s.len, .5);
  const T: CT = daisy ? (L < .6 ? "dc" : "tr") : L < .34 ? "hdc" : L < .67 ? "dc" : "tr";
  const reach = (htOf(T) + .3) * g.h, umin = daisy ? 2 : 3;
  // the middle's rounds and its last round's n petals of u stitches (never fewer than the round before, never more
  // than twice it): the pair whose petals end nearest the width asked - a daisy's petals as narrow as they can be
  const fits = (B: number, u: number) => n * u > K6 * (B - 1) && n * u <= 2 * K6 * (B - 1);
  let B = 2, u = umin, cost = 1e9;
  for (let b = 2; b <= 60; b++) for (let uu = umin; uu <= umin + 40; uu++) {
    if (!fits(b, uu)) continue;
    // (the last round's increases near a flat round's - 2π × 코 높이 ÷ 코 너비 - or it ruffles before the petals)
    const c = Math.abs(b * HB + reach - a / 2) + (daisy ? (uu - 2) * .25 * g.h : Math.abs(uu - K6 * b / n) * .15 * g.h) + Math.abs(n * uu - K6 * (b - 1) - TAU * HB / g.w) * .25 * g.h;
    if (c < cost) { cost = c; B = b; u = uu; }
  }
  const rounds: CRound[] = []; for (let r = 1; r < B; r++) rounds.push(circleRound(r, g));
  // the last round of the middle: n × u stitches (6 B as the circle has it, or the increases spread to that)
  const last = n * u, prevN = K6 * (B - 1);
  if (last === K6 * B) rounds.push(circleRound(B, g));
  else {
    const prev = rounds[rounds.length - 1], rad = B * HB, groups: CG[] = share(last, new Array(prevN).fill(1), 1, 2).map(k => ({ into: 1, w: [[BS, k]] }) as CG), pts: CPt[] = [];
    for (let i = 0; i < last; i++) { const t = -Math.PI / 2 + (i + .5) / last * TAU; pts.push({ x: rad * Math.cos(t), y: rad * Math.sin(t), t: BS }); }
    void prev;
    rounds.push({ no: B, step: 1, n: last, prev: prevN, groups, pts, color: 0, ...flatQ(last, prevN, pts, g), why: `${prevN} + 늘림 ${last - prevN} = ${last} · 꽃잎 ${n}장이 ${u}코씩 차지하도록 맞춥니다` });
  }
  // the fan: sv 짧은뜨기 in the valley, m stitches in the middle holding f tall stitches - f as the flat rule asks
  const sv = daisy ? 1 : 2, m = u - sv, rad = B * HB, flatOf = (f: number) => { const types = fanTypes(f, T); const h = (sv + types.reduce((k, t) => k + htOf(t), 0)) / (sv + f); return n * (sv + f - u) * g.w / (TAU * h * g.h); };
  let f = m, best = 9; for (let x = m; x <= m * (m === 1 ? 6 : 3); x++) { const q = flatOf(x); if (Math.abs(q - 1) < best - 1e-9) { best = Math.abs(q - 1); f = x; } }
  const fan = share(f, Array.from({ length: m }, (_, i) => 1 + .5 * Math.sin((i + .5) / m * Math.PI)), 1, m === 1 ? 6 : 3), types = fanTypes(f, T);
  const groups: CG[] = [], pts: CPt[] = [];
  for (let q = 0; q < n; q++) {
    const c0 = -Math.PI / 2 + q * TAU / n, span = TAU / n, at = (j: number) => c0 + (j + .5) / u * span;
    // a valley stitch, the fan, (a flower's) valley stitch
    groups.push({ into: 1, w: [["sc", 1]] }); pts.push(pt(rad + g.h, at(0), "sc"));
    let ti = 0;
    fan.forEach((k, j) => {
      const tys = types.slice(ti, ti + k); ti += k;
      // (a group of one kind is written "다음 코에 한길긴뜨기 3코"; the fan's softer edges keep their own stitch)
      const ws: [CW, number][] = []; for (const t of tys) { const l = ws[ws.length - 1]; if (l && l[0] === t) l[1]++; else ws.push([t, 1]); }
      groups.push({ into: 1, w: ws });
      const foot = at(1 + j), fx = rad * Math.cos(foot), fy = rad * Math.sin(foot);
      tys.forEach((t, z) => { const spread = f === 1 ? 0 : ((ti - k + z) / (f - 1) - .5) * 2.1, d = foot + spread * .62, H = htOf(t) * g.h; pts.push({ x: fx + H * Math.cos(d), y: fy + H * Math.sin(d), t }); });
    });
    if (!daisy) { groups.push({ into: 1, w: [["sc", 1]] }); pts.push(pt(rad + g.h, at(u - 1), "sc")); }
  }
  const N = countGroups(groups), fq = flatQ(N, last, pts, g);
  rounds.push({ no: B + 1, step: 2, n: N, prev: last, groups, pts, color: 0, ...fq,
    why: `꽃잎 ${n}장 · [짧은뜨기 – ${CT_KO[T]} ${f}코 부채 – 짧은뜨기] · 부채의 코 수 ${f}는 2π × 평균 코 높이 ${mm(meanHt(pts) * g.h)} ÷ 코 너비 ${mm(g.w)}에 가장 가깝게 고른 것입니다` });
  return rounds;
}
const pt = (r: number, t: number, ty: CW): CPt => ({ x: r * Math.cos(t), y: r * Math.sin(t), t: ty });
/** a fan of f tall stitches: its two edges a stitch lower when it is wide (a rounder petal) */
function fanTypes(f: number, T: CT): CT[] { const out: CT[] = Array(f).fill(T); if (f >= 4) { out[0] = lower(T); out[f - 1] = lower(T); } return out; }

/** 별: a circle whose last round holds n points of u stitches, then each point worked back and
 *  forth, a stitch off each end every `every` rows, down to one */
function star(s: CoasterSpec, a: number, g: Gauge): CRound[] {
  const n = countOf(s), every = 1 + Math.round(num(s.len, .5) * 2);
  // (an even number of stitches comes down to two, then the last row works them together into one)
  const rowsFor = (u: number) => { let k = 0, c = u; while (c > 1) { k++; if (k % every === 0) c = Math.max(1, c - 2); } return k + 1; };
  let best: [number, number] = [2, 3], err = 1e9;
  // (B 1: the points straight on the magic ring, as many stitches in it as they take - a small star in a tall stitch)
  for (let B = 1; B <= 40; B++) for (let u = 3; u <= 41; u++) {
    const P0 = K6 * (B - 1);
    if (B === 1 ? n * u < K6 || n * u > 2 * K6 : n * u <= P0 || n * u > 2 * P0) continue;
    // the width asked, and the centre's last round flat (a round that ruffles only when nothing flat comes near)
    // (the width across: the tips' farthest reach sideways - an odd star's tips are not straight across)
    let cx = 0; for (let q2 = 0; q2 < n; q2++) cx = Math.max(cx, Math.abs(Math.cos(-Math.PI / 2 + (q2 + .5) * TAU / n)));
    const tipR = B * HB + rowsFor(u) * HB * .96, wide = 2 * Math.max(tipR * cx, (B * HB + HB) * 1.02);
    const q = B === 1 ? 1 : (n * u - P0) * g.w / (TAU * HB), e = Math.abs(wide - a) + (verdictOf(q) === "flat" ? 0 : .5 * HB);
    if (e < err) { err = e; best = [B, u]; }
  }
  const [B, u] = best, rounds: CRound[] = []; for (let r = 1; r < B; r++) rounds.push(circleRound(r, g));
  const last = n * u, prevN = K6 * (B - 1), rad = B * HB;
  if (last === K6 * B) rounds.push(circleRound(B, g));
  else if (B === 1) {
    const pts: CPt[] = []; for (let i = 0; i < last; i++) pts.push(pt(rad, -Math.PI / 2 + (i + .5) / last * TAU, BS));
    rounds.push({ no: 1, step: 0, n: last, prev: 0, groups: [{ into: 0, w: [[BS, last]] }], ring: true, pts, color: 0, got: 0, ref: 0, q: null, why: `매직링에 바로 뾰족 ${n}개가 ${u}코씩 차지하도록 ${last}코를 뜹니다` });
  } else {
    const groups = share(last, new Array(prevN).fill(1), 1, 2).map(k => ({ into: 1, w: [[BS, k]] }) as CG), pts: CPt[] = [];
    for (let i = 0; i < last; i++) pts.push(pt(rad, -Math.PI / 2 + (i + .5) / last * TAU, BS));
    rounds.push({ no: B, step: 1, n: last, prev: prevN, groups, pts, color: 0, ...flatQ(last, prevN, pts, g), why: `${prevN} + 늘림 ${last - prevN} = ${last} · 뾰족 ${n}개가 ${u}코씩 차지하도록 맞춥니다` });
  }
  // the points' rows: the same on every point
  let c = u; const rowsTot = rowsFor(u);
  for (let k = 1; c >= 1; k++) {
    const dec = k > 1 && (k - 1) % every === 0 && c > 1, nc = dec ? Math.max(1, c - 2) : c, groups: CG[] = [], pieces: CPt[][] = [];
    if (dec && nc === 1) groups.push({ into: c, w: [[BS, 1]] });
    else if (dec) { groups.push({ into: 2, w: [[BS, 1]] }); for (let j = 0; j < nc - 2; j++) groups.push({ into: 1, w: [[BS, 1]] }); groups.push({ into: 2, w: [[BS, 1]] }); }
    else for (let j = 0; j < nc; j++) groups.push({ into: 1, w: [[BS, 1]] });
    for (let q = 0; q < n; q++) {
      const c0 = -Math.PI / 2 + (q + .5) * TAU / n, ux = Math.cos(c0), uy = Math.sin(c0), vx = -uy, vy = ux, d = rad + k * HB * .96, row: CPt[] = [];
      // (Kim: 계단식은 말이 안 된다 - the stitches are joined to the ones before and after, so the point's two sides
      // are straight lines from its base to its tip: each row as wide as the triangle is at its height, its
      // stitches drawn together where a row keeps its count and the sides come in)
      // (the first row spans its point's whole share of the round, so two points meet at the valley between them)
      const base = Math.max(u * g.w, 2 * (rad + HB * .96) * Math.sin(Math.PI / n)), wide = base * Math.max(.1, 1 - (k - 1) / Math.max(1, rowsTot)), gap = Math.max(g.w * .45, Math.min(g.w * 1.25, wide / nc));
      for (let j = 0; j < nc; j++) { const o = (j - (nc - 1) / 2) * gap * (k % 2 ? 1 : -1); row.push({ x: ux * d + vx * o, y: uy * d + vy * o, t: BS }); }
      pieces.push(row);
    }
    rounds.push({ no: B + k, label: `뾰족 ${k}줄`, step: 2, n: nc, prev: k === 1 ? u : c, groups, rows: { pieces, turn: k > 1 }, pts: pieces.flat(), color: 0, got: 0, ref: 0, q: null,
      why: k === 1 ? `뾰족마다 ${u}코 위에서 시작합니다 · ${every === 1 ? "줄마다" : `${every}줄마다`} 양 끝에서 1코씩 줄여 삼각형이 됩니다` : dec ? (nc === 1 ? `남은 ${c}코를 ${c}코 모아뜨기로 1코` : `${c} − 2 = ${nc} · 양 끝에서 2코 모아뜨기`) : `${nc}코 그대로 · 줄이지 않는 줄이 있을수록 더 뾰족해집니다` });
    if (nc <= 1) break;
    c = nc;
  }
  return rounds;
}

/** 레몬: a circle - 과육 (the yarn's colour), one round of 흰 띠, the last of 껍질 - its segments worked on it after */
function lemon(s: CoasterSpec, a: number, g: Gauge, base: string): { rounds: CRound[]; palette: string[]; finish: string } {
  const R = Math.max(3, Math.round(a / 2 / HB)), n = countOf(s), rounds: CRound[] = [];
  const palette = [base, PITH, s.rind && /^#[0-9a-f]{6}$/i.test(s.rind) ? s.rind : RIND];
  for (let r = 1; r <= R; r++) {
    const c = circleRound(r, g, r === R ? 2 : r === R - 1 ? 1 : 0);
    if (r === R - 1) c.why += " · 흰 띠: 여기서 흰 실로 바꿉니다";
    if (r === R) { c.why += " · 껍질: 여기서 껍질 색으로 바꿉니다"; c.step = 3; }
    // the segments: the stitches on n lines out from the middle, in the pith's colour (worked on after)
    if (r < R - 1) c.pts.forEach(p => { const t = wrap(Math.atan2(p.y, p.x) + Math.PI / 2), k = Math.round(t / (TAU / n)), d = Math.abs(t - k * TAU / n) * Math.hypot(p.x, p.y); if (d < g.w * .5 && r > 1) p.col = 1; });
    rounds.push(c);
  }
  const finish = `조각 선 ${n}줄 · 흰 실로 가운데에서 흰 띠까지 ${n}곳에 같은 자리를 따라 겉뜨기로 빼뜨기를 걸어(수놓아도 됩니다) 조각을 나눕니다 · 한 줄에 빼뜨기 ${Math.max(1, R - 2)}코`;
  return { rounds, palette, finish };
}
export const PITH = "#FBF7EE", RIND = "#E8C96A";

/** The coaster's rounds, as formulas of the gauge (a 짧은뜨기 round, `g`) and the width asked (`a`, cm). */
export function coasterPlan(p: Pick<PlanInput, "a" | "coaster"> & { color?: string | null; crochetStitch?: string | null }, g: Gauge): CoasterPlan {
  const s = p.coaster ?? { kind: "circle" }, a = Math.max(3, p.a || 10);
  BS = baseOf(p); HB = htOf(BS) * g.h; K6 = circleInc(BS, g);
  let rounds: CRound[], palette = [p.color && /^#[0-9a-f]{6}$/i.test(p.color) ? p.color : "#EFE6D4"], finish: string | undefined;
  let steps: CoasterPlan["steps"] = ["매직링", "원으로 늘리기", "코 높이로 모양 잡기", "테두리"];
  switch (s.kind) {
    case "square": case "hexagon": case "octagon": rounds = polygon(s, a, g); steps = ["매직링", "모서리에 늘림 모으기", "변을 곧게", "마지막 단"]; break;
    case "heart": case "cloud": rounds = outlined(s, a, g); break;
    case "flower": case "daisy": rounds = petals(s, a, g); steps = ["매직링", "원으로 늘리기", "꽃잎 부채", "꽃잎 끝"]; break;
    case "star": rounds = star(s, a, g); steps = ["매직링", "원으로 늘리기", "뾰족 삼각형", "뾰족 끝"]; break;
    case "lemon": { const L = lemon(s, a, g, palette[0]); rounds = L.rounds; palette = L.palette; finish = L.finish; steps = ["매직링", "과육", "흰 띠", "껍질"]; L.rounds.forEach((r, i) => { r.step = i === 0 ? 0 : (r.color === 1 ? 2 : r.color === 2 ? 3 : 1); }); break; }
    default: { const R = Math.max(3, Math.round(a / 2 / HB)); rounds = []; for (let r = 1; r <= R; r++) rounds.push(circleRound(r, g)); }
  }
  // the round the shape is made on: the shaping round with the most kinds of stitch
  let shapeAt = -1, kinds = 1;
  rounds.forEach((r, i) => { if (r.step !== 2 || r.rows) return; const k = new Set(r.pts.map(q => q.t)).size; if (k > kinds || shapeAt < 0) { kinds = k; shapeAt = i; } });
  if (s.kind === "star") shapeAt = rounds.findIndex(r => r.rows);
  const marks: [number, number][] = [];
  rounds.forEach(r => { if (r.step !== 2 || r.rows) return; r.pts.forEach((q, i) => { const o = r.pts[(i - 1 + r.pts.length) % r.pts.length]; if (q.t !== o.t && q.t !== "ch" && o.t !== "ch") marks.push([q.x, q.y]); }); });
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const r of rounds) for (const q of r.pts) { x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y); }
  const pad = g.w * .5;
  return { kind: s.kind, rounds, shapeAt, verdict: overall(rounds), widthCm: Math.round((x1 - x0 + 2 * pad) * 10) / 10, heightCm: Math.round((y1 - y0 + 2 * pad) * 10) / 10, palette, marks, steps, finish };
}

// ---------------------------------------------------------------- a round in words
type Run = { g: CG; k: number };
const keyOf = (g: CG) => `${g.into}${g.over ? "o" : ""}:${g.w.map(([t, n]) => t + n).join(",")}`;
/** the groups as the shortest repeat (a stretch before, a unit repeated at least twice, a stretch after), runs of
 *  one group merged - the same way lib/motif writes a row of colours */
export function sayGroups(gs: CG[]): { head: Run[]; unit: Run[]; times: number; tail: Run[] } {
  const ids: number[] = [], seen = new Map<string, number>(), byId: CG[] = [], keys: string[] = [];
  for (const g of gs) { const k = keyOf(g); if (!seen.has(k)) { seen.set(k, byId.length); byId.push(g); } ids.push(seen.get(k)!); keys.push(k); }
  const ck = keys.join("|"), hit = SAY.get(ck); if (hit) return hit;
  const runs = (a: number, b: number): Run[] => { const o: Run[] = []; for (let i = a; i < b; i++) { const l = o[o.length - 1]; if (l && ids[i - 1] === ids[i] && i > a) l.k++; else o.push({ g: byId[ids[i]], k: 1 }); } return o; };
  // (counted, not built, for every candidate: only the best is built - a long round was slow to write)
  // (runs counted from a running total of where a new run begins: each candidate checked at once)
  const starts = new Int32Array(ids.length + 1); for (let i = 1; i < ids.length; i++) starts[i + 1] = starts[i] + (ids[i] !== ids[i - 1] ? 1 : 0);
  const nRuns = (a: number, b: number) => (b > a ? 1 + starts[b] - starts[a + 1] : 0);
  const n = ids.length; let best: [number, number, number, number] = [n, 0, 0, n], cost = nRuns(0, n);
  for (let p = 1; p <= Math.min(80, Math.floor(n / 2)); p++) {
    let st = 0, L = 0, cs = 0, cl = 0;
    for (let i = 0; i + p < n; i++) { if (ids[i] === ids[i + p]) { if (!cl) cs = i; cl++; if (cl > L) { L = cl; st = cs; } } else cl = 0; }
    for (let j = 0; j < Math.min(p, 7); j++) {
      const h = st + j, k = Math.floor((L + p - j) / p); if (k < 2) break;
      const c = nRuns(0, h) + nRuns(h, h + p) + 1 + nRuns(h + k * p, n);
      if (c < cost) { cost = c; best = [h, p, k, h + k * p]; }
    }
  }
  const [h, p, k, t] = best, out = k ? { head: runs(0, h), unit: runs(h, h + p), times: k, tail: runs(t, n) } : { head: runs(0, n), unit: [] as Run[], times: 0, tail: [] as Run[] };
  if (SAY.size > 2000) SAY.clear();
  SAY.set(ck, out); return out;
}
const SAY = new Map<string, { head: Run[]; unit: Run[]; times: number; tail: Run[] }>();
/** one group in words: "짧은뜨기 1코", "다음 코에 한길긴뜨기 3코", "다음 코에 두길긴뜨기 1코, 사슬 2코, 같은 코에 두길긴뜨기 1코" */
export function groupWords(g: CG): string {
  if (g.over) return `사슬 ${g.w[0][1]}코 (1코 건너뛰고)`;
  if (g.into >= 2) return `${CT_KO[g.w[0][0]]} ${g.into}코 모아뜨기`;
  if (g.into === 1 && !g.w.length) return "1코 건너뛰기";
  if (g.into === 0) return g.w.map(([t, n]) => `${CT_KO[t]} ${n}코`).join(", ");
  if (g.w.length === 1 && g.w[0][1] === 1) return `${CT_KO[g.w[0][0]]} 1코`;
  return g.w.map(([t, n], i) => `${i === 0 ? "다음 코에 " : t === "ch" ? "" : "같은 코에 "}${CT_KO[t]} ${n}코`).join(", ");
}
const runWords = (r: Run) => (r.g.into <= 1 && !r.g.over && r.g.w.length === 1 && r.g.w[0][1] === 1 ? `${CT_KO[r.g.w[0][0]]} ${r.k}코` : r.k === 1 ? groupWords(r.g) : `[${groupWords(r.g)}] × ${r.k}`);
export function roundWords(gs: CG[]): string {
  const s = sayGroups(gs), part = (rs: Run[]) => rs.map(runWords).join(", ");
  return [s.head.length ? part(s.head) : "", s.times ? `[${part(s.unit)}] × ${s.times}` : "", s.tail.length ? part(s.tail) : ""].filter(Boolean).join(", ");
}

/** the coaster's rounds as the plan's rows (the plain circle's rounds as the plan writes them; the others in
 *  their own words, whole: 기둥사슬, the stitches, the closing slip stitch, the round's count) */
export function coasterRows(cp: CoasterPlan, g: Gauge, circleHow: (r: number) => string, opt: { base?: CT; blo?: boolean } = {}): Row[] {
  const rows: Row[] = [], TC = turnOf(opt.base ?? "sc"), bl = opt.blo ? "뒷고리에만 " : "";
  cp.rounds.forEach((r, i) => {
    const base = { part: "bottom" as const, n: r.n, inc: r.prev ? r.n - r.prev : 0, idx: i, label: r.label ?? `${r.no}단`, ...(r.rows ? {} : { no: r.no }), ...(cp.palette.length > 1 ? { color: cp.palette[r.color] } : {}) };
    // (Kim: 평평합니다 같은 문구는 없애 - the flatness is worked out, not said)
    const why = r.why;
    if (!r.groups) { rows.push({ ...base, how: circleHow(r.no), why } as Row); return; }
    const body = roundWords(r.groups);
    const how = r.rows ? `${r.rows.turn ? `기둥사슬 ${TC}, 뒤집어서 ` : `뾰족마다 다음 ${r.n}코에: 기둥사슬 ${TC}, `}${bl}${body} (총 ${r.n}코)${i === cp.rounds.length - 1 ? ` · 뾰족 끝에서 옆선을 따라 빼뜨기로 내려와 다음 뾰족의 첫 코에서 다시 1줄부터 뜹니다` : ""}`
      : r.ring ? `매직링에 기둥사슬 ${TC}, ${body}${r.lead ? ` · ${r.lead}` : ""}, 첫 코에 빼뜨기 (총 ${r.n}코)`
      : `기둥사슬 ${TC}, ${bl}${body}, 첫 코에 빼뜨기 (총 ${r.n}코)`;
    rows.push({ ...base, how, why, own: true, cst: { groups: r.groups, ring: !!r.ring, rows: !!r.rows, turn: !!r.rows?.turn, lead: r.lead, ...(opt.blo && !r.ring ? { blo: true } : {}) } } as Row);
  });
  if (cp.finish) rows.push({ part: "finish", n: 0, inc: 0, own: true, idx: rows.length, label: "조각 선", how: cp.finish, why: "다 뜬 뒤 한 번에 합니다 · 코 수는 바뀌지 않습니다" } as Row);
  void g;
  return rows;
}

// ---------------------------------------------------------------- 도트로 뜨기
export const DOT_RANGE: [number, number] = [10, 40];
/** the outline on a grid of `gw` cells across (as many down as keep the cells square in cm), a cell in where
 *  its middle is inside; the painted colours kept where they lie */
export function coasterPaint(p: Pick<PlanInput, "a" | "coaster"> & { color?: string | null }, g: Gauge): PaintShape {
  const s = p.coaster ?? { kind: "circle" }, a = Math.max(3, p.a || 10), pts = outlinePts(s);
  let y0 = 1e9, y1 = -1e9; for (const [, y] of pts) { y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const hRatio = y1 - y0, gw = Math.max(DOT_RANGE[0], Math.min(DOT_RANGE[1], Math.round(s.cells ?? Math.round(a / g.w / 1.4)))), gh = Math.max(4, Math.round(gw * hRatio));
  const base = p.color && /^#[0-9a-f]{6}$/i.test(p.color) ? p.color : "#EFE6D4", dot = s.dot && s.dot.gw === gw && s.dot.gh === gh ? s.dot : null;
  const palette = dot?.palette?.length ? [base, ...dot.palette.slice(1)] : [base];
  let cells = "";
  for (let r = 0; r < gh; r++) for (let c = 0; c < gw; c++) {
    const x = (c + .5) / gw - .5, y = y1 - (r + .5) / gh * hRatio, t = Math.atan2(y, x), inside = Math.hypot(x, y) <= rayR(pts, t) + 1e-9;
    const v = dot ? dot.cells[r * gw + c] : "0";
    cells += inside ? (v && v !== "." && parseInt(v, 36) < palette.length ? v : "0") : ".";
  }
  return { gw, gh, cells, palette, wCm: a, hCm: Math.round(a * hRatio * 10) / 10 };
}
/** the edging round of a dotted coaster (짧은뜨기 1바퀴): a stitch on each cell edge open to the outside - the
 *  tops and bottoms of the stitches, one on the end of each row - in the plan's stitches and rows */
export function dotEdgeCount(mask: number[], W: number, H: number): number {
  let k = 0; const at = (i: number, r: number) => (i >= 0 && i < W && r >= 0 && r < H ? mask[r * W + i] : -1);
  for (let r = 0; r < H; r++) for (let i = 0; i < W; i++) { if (at(i, r) < 0) continue; if (at(i, r + 1) < 0) k++; if (at(i, r - 1) < 0) k++; if (at(i - 1, r) < 0) k++; if (at(i + 1, r) < 0) k++; }
  return k;
}
