// Canvas renderers for the 따라 뜨기 stitch map, drawn as a crochet chart with the standard symbols
// (lib/stitchSymbols.ts): a magic ring or a chain base at the centre, single crochet (+) and increases (V)
// around it, each turned to grow outward; rows and tubes as rows of + with their chains / slip stitches.
// Browser-only: reads CSS colour tokens from :root.
import { CHART_MULT } from "./crochetChart";
import { dots, gauge, isKnit, NET, outline, paintMask, paintSize, type PaintShape, type Plan, type Row, type Shape } from "./pattern";
import { coasterPaint, coasterPlan, isDotCoaster, isRoundCoaster, type CPt } from "./coasterShapes";
import { placeMotif, type Placed } from "./motif";
import { drawSym, type StitchSym } from "./stitchSymbols";
import { isChainRow, pieceLayout, pieceOf, pieceRows } from "./structure";
import type { Project } from "./types";

type St = "done" | "now" | "future";
/** a patterned row's stitch (lib/patternRows) as its symbol: 구슬뜨기 drawn as the 한길긴뜨기 it is made of, a chain
 *  over a skipped stitch as a chain */
const PT_SYM: Record<string, StitchSym> = { sc: "sc", hdc: "hdc", dc: "dc", tr: "tr", pop: "dc", ch: "ch" };
const ptSym = (r: Row | undefined, i: number, n: number, dflt: StitchSym): StitchSym => (r?.pt?.length ? PT_SYM[r.pt[Math.min(r.pt.length - 1, Math.floor(i * r.pt.length / Math.max(1, n)))]] ?? dflt : dflt);
const css = (n: string) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();

/** "#rgb" / "#rrggbb" / "rgb(r, g, b)" -> [r, g, b] */
function rgbOf(c: string): [number, number, number] | null {
  const h = c.trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (h) { const x = h[1].length === 3 ? h[1].replace(/./g, ch => ch + ch) : h[1]; return [0, 2, 4].map(i => parseInt(x.slice(i, i + 2), 16)) as [number, number, number]; }
  const m = c.match(/rgba?\(\s*([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)/i); return m ? [+m[1], +m[2], +m[3]] : null;
}
/** Done stitches: the yarn colour deepened with the ink (symbols are thin lines and must read on the cream
 *  paper), else --dot. */
function doneColor(color?: string) {
  const base = css("--dot"), a = color ? rgbOf(color) : null, ink = rgbOf("#6B5C55")!;
  if (!a) return base;
  return `rgb(${a.map((v, i) => Math.round(v * 0.6 + ink[i] * 0.4)).join(",")})`;
}
const colors = (color?: string): Record<St, string> => ({ done: doneColor(color), now: css("--dot-now"), future: css("--dot-future") });

function setup(cv: HTMLCanvasElement) {
  const dpr = Math.min(2, window.devicePixelRatio || 1), rect = cv.getBoundingClientRect();
  const W = Math.max(200, rect.width), H = Math.max(200, rect.height);
  cv.width = W * dpr; cv.height = H * dpr;
  const ctx = cv.getContext("2d")!; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
  return { ctx, W, H };
}

/** A round chart: round 1 is a magic ring (circle) or a chain base (oval / rect), then every stitch as + or
 *  V (increase), each turned to grow outward from the centre. Every round starts at the same place (outline
 *  t = 0). No 기둥사슬 or joining slip stitches are drawn (Kim's call: the chart shows the stitches only). */
export function drawMap(cv: HTMLCanvasElement, pp: Plan, shape: Shape, upto: number, stateOf: (r: number) => St, color?: string) {
  const { ctx, W, H } = setup(cv);
  const ds = dots(pp, shape, upto);
  let mx = 0, my = 0; ds.forEach(d => d.pts.forEach(p => { mx = Math.max(mx, Math.abs(p.x)); my = Math.max(my, Math.abs(p.y)); }));
  const pad = 40, sc = Math.min((W - pad * 2) / (2 * mx + pp.g.w), (H - pad * 2) / (2 * my + pp.g.w));
  const col = colors(color), cx = W / 2, cy = H / 2;
  // a symbol about as tall as the gap between rounds, never wider than the gap between stitches
  const size = Math.max(5, Math.min(18, pp.g.h * sc * 0.86, pp.g.w * sc * 1.25));
  const weight = size < 8 ? 1 : 1.3;

  // the centre: a magic ring, or the chain the oval / rect bottom starts from
  const st1 = stateOf(1);
  if (shape === "circle" || pp.c <= 1) drawSym(ctx, "ring", cx, cy, Math.max(6, pp.g.h * sc * 0.9), 0, col[st1], weight);
  // oval / rect: the chain the bottom starts from
  else { const n = pp.c - 1, gap = pp.g.w * sc; for (let k = 0; k < n; k++) drawSym(ctx, "ch", cx + (k - (n - 1) / 2) * gap, cy, Math.min(size, gap * 1.1), 0, col[st1], weight); }

  // where a round lies (outline t in 0..1) and which way is outward there
  const at = (r: number, t: number) => outline(shape, r, pp.g, pp.c).at(((t % 1) + 1) % 1);
  const outward = (r: number, t: number) => { const [ax, ay] = at(r, t - 0.002), [bx, by] = at(r, t + 0.002); return Math.atan2(by - ay, -(bx - ax)); };
  for (const d of ds) {
    const st = stateOf(d.r), n = d.pts.length;
    // the stitches, evenly round (the increases stay on their stitches)
    d.pts.forEach((p, i) => {
      const t = (i + 0.5) / n, [x, y] = at(d.r, t);
      drawSym(ctx, ptSym(pp.rows[d.r - 1], i, n, p.inc ? "inc" : "sc"), cx + x * sc, cy + y * sc, size, outward(d.r, t), col[st], weight);
    });
  }
  // 표기 (Kim): the rounds' numbers out along where every round starts, the start marked with the way the work goes
  if (ds.length) {
    const fam = getComputedStyle(document.body).fontFamily || "serif", fs = W < 430 ? 9.5 : 11, step = ds.length > 14 ? 2 : 1;
    ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillStyle = "#5B4B45";
    ds.forEach((d, i) => { if (i % step && i !== ds.length - 1) return; const [x, y] = at(d.r, 0); ctx.font = `${stateOf(d.r) === "now" ? "600 " : ""}${fs}px ${fam}`; ctx.globalAlpha = stateOf(d.r) === "future" ? .5 : .9; ctx.fillText(String(d.r), cx + x * sc, cy + y * sc); });
    ctx.globalAlpha = 1;
    const last = ds[ds.length - 1], [x0, y0] = at(last.r, 0), [x1, y1] = at(last.r, .03), ox = cx + x0 * sc, oy = cy + y0 * sc, k = Math.hypot(x1 - x0, y1 - y0) || 1, ux = (x1 - x0) / k, uy = (y1 - y0) / k, o = outward(last.r, 0), nx = Math.sin(o), ny = -Math.cos(o), bx = ox + nx * 20, by = oy + ny * 20;
    ctx.font = `${fs}px ${fam}`; ctx.fillText("시작", bx, by);
    ctx.strokeStyle = "#5B4B45"; ctx.lineWidth = 1.2; ctx.beginPath(); const sx = bx + ux * 18, sy = by + uy * 18, ex = sx + ux * 26, ey = sy + uy * 26; ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.moveTo(ex - ux * 7 - uy * 4, ey - uy * 7 + ux * 4); ctx.lineTo(ex, ey); ctx.lineTo(ex - ux * 7 + uy * 4, ey - uy * 7 - ux * 4); ctx.stroke();
    const fin = ds[ds.length - 1].pts.length; ctx.textAlign = "left"; ctx.globalAlpha = .9; ctx.fillText(`(총 ${fin}코)`, 10, H - 14); ctx.globalAlpha = 1;
  }
}

/** One round of a bag's stitch pattern in the side view (Kim: 반 무늬로 시작하는 단을 기호도안에도): the pattern's
 *  own symbols, a repeat at a time. A round that sits half a repeat over begins with half a pattern at the
 *  round's start (the left edge) and ends with the other half - the start itself never moves sideways.
 *  `n` stitches are shown across `bw`. False: a pattern drawn as plain stitches still (구멍뜨기, V 스티치). */
function drawWall(ctx: CanvasRenderingContext2D, w: NonNullable<Row["wall"]>, n: number, x0: number, bw: number, y: number, size: number, color: string, weight: number): boolean {
  // (a net's arch of 3 or 7 chains - lib/pattern NET - stands over 3 or 5 stitches)
  const A = w.k === "net" && w.ch ? NET[w.ch] : null, ac = A ? w.ch! : 5, ah = A ? A.half : 2;
  const m = A ? A.m : CHART_MULT[w.k][0], gap = bw / n, reps = Math.max(1, Math.floor(n / m)), half = w.i % 2 === 1, at = (s: number) => x0 + (s + .5) * gap;
  const sym = (s: "sc" | "ch" | "dc", x: number, yy = y, ang = 0, k = 1) => drawSym(ctx, s, x, yy, size * k, ang, color, weight);
  // a fan: `count` 한길긴뜨기 from one stitch, leaning from `from` to `to` (radians), their feet together
  const fan = (x: number, count: number, from: number, to: number) => { for (let q = 0; q < count; q++) { const a = count === 1 ? 0 : from + (to - from) * q / (count - 1), r = size * .46; sym("dc", x + Math.sin(a) * r, y + size * .46 - Math.cos(a) * r, a); } };
  // an arch of chains from x1 to x2, rising in the middle
  const arch = (x1: number, x2: number, count: number, rise: number) => { for (let q = 1; q <= count; q++) { const f = q / (count + 1); sym("ch", x1 + (x2 - x1) * f, y - Math.sin(Math.PI * f) * rise * size, 0, .5); } };
  if (w.k === "shell") {
    if (!half) for (let q = 0; q < reps; q++) { sym("sc", at(q * m)); fan(at(q * m + 3), 5, -.7, .7); }
    else { fan(at(0), 3, 0, .7); for (let q = 0; q < reps; q++) { sym("sc", at(q * m + 3)); if (q < reps - 1) fan(at(q * m + 6), 5, -.7, .7); } fan(at(reps * m - 1) + gap * .5, 2, -.7, -.35); }
    return true;
  }
  if (w.k === "moss") { for (let s = 0; s < reps * m; s++) sym(s % 2 === (half ? 1 : 0) ? "sc" : "ch", at(s), y, 0, s % 2 === (half ? 1 : 0) ? 1 : .7); return true; }
  if (w.k === "net") {
    const h = m / 2;
    if (!half) for (let q = 0; q < reps; q++) { sym("sc", at(q * m)); arch(at(q * m), at(q * m + m), ac, .5); }
    else { arch(at(0) - gap * .5, at(h), ah, .25); for (let q = 0; q < reps; q++) { sym("sc", at(q * m + h)); if (q < reps - 1) arch(at(q * m + h), at(q * m + h + m), ac, .5); } arch(at(reps * m - h), at(reps * m - 1) + gap * .5, ah, .25); }
    return true;
  }
  return false;
}

// ---------------------------------------------------------------- 표기 (Kim: 실제 도안들의 표기 원리)
// What the charts drawn in rows share. Rows that are the same row again are folded behind a wavy line and named
// ("○단~○단 같은 단 반복"); stitch numbers run under the chart, every fifth ringed; row numbers stand at its
// side, a coloured dot where a part begins; the start is marked, with the way the work goes; a row's whole count
// stands at its right only where the count changes; the edging is drawn in its own colour. Only the way such
// charts are written is taken - every row and every number here is the plan's own.
export const RIM_INK = "#B5562E";
const NOTE_INK = "#5B4B45";
const PART_DOT: Partial<Record<Row["part"], string>> = { bottom: "#1D9E75", body: "#3B6D11", rim: RIM_INK, flap: "#7F77DD", handle: "#D4537E", rows: "#3B6D11", rounds: "#3B6D11", panel: "#1D9E75", strip: "#BA7517", strap: "#D4537E" };
const PART_NAME: Partial<Record<Row["part"], string>> = { bottom: "바닥", body: "몸통", rim: "테두리", flap: "덮개", handle: "손잡이", rows: "편물", rounds: "몸통", panel: "판", strip: "띠", strap: "끈" };

export type Folded<T> = { row: T; i: number } | { fold: [number, number] };
/** Rows that are the same row again and again, folded: a run of `min` or more keeps its first and its last,
 *  the rows between become one fold [from, to] (indexes into `rows`). The row being made (`keep`) stays in sight
 *  inside a fold. A fold never hides one row alone. */
export function foldRows<T>(rows: T[], same: (a: T, b: T) => boolean, keep = -1, min = 4): Folded<T>[] {
  const out: Folded<T>[] = [], hide = (a: number, b: number) => { if (b < a) return; if (a === b) out.push({ row: rows[a], i: a }); else out.push({ fold: [a, b] }); };
  for (let i = 0; i < rows.length;) {
    let j = i; while (j + 1 < rows.length && same(rows[i], rows[j + 1])) j++;
    if (j - i + 1 < min) for (let k = i; k <= j; k++) out.push({ row: rows[k], i: k });
    else {
      out.push({ row: rows[i], i });
      if (keep > i && keep < j) { hide(i + 1, keep - 1); out.push({ row: rows[keep], i: keep }); hide(keep + 1, j - 1); } else hide(i + 1, j - 1);
      out.push({ row: rows[j], i: j });
    }
    i = j + 1;
  }
  return out;
}
/** what makes two rows "the same row": their part, their count, what they gain or lose and where, their pattern round */
export const rowSig = (r: Row) => [r.part, r.n, r.inc || 0, r.edge ? r.edge.join(",") : "", r.gap ? r.gap.join(",") : "", r.wall ? `${r.wall.k}${r.wall.i ? 1 + (r.wall.i % 2) : 0}` : "", r.post ?? "", r.how.startsWith("빼뜨기") ? "s" : ""].join("|");
/** a row's own number, as it stands at the chart's side ("12단" -> 12, "앞판 기둥1 7단" -> 7, "테두리 1" -> 1) */
export const rowNo = (r: Row) => r.label.match(/(\d+)\s*단?$/)?.[1] ?? "";
/** the count changes in this row (the only rows that carry "(총 ○코)") */
export const rowChanges = (r: Row) => !!(r.inc || (r.edge && (r.edge[0] || r.edge[1])));
const isRim = (r: Row) => r.part === "rim" || r.grown?.k === "edge";

interface ChartSpec {
  /** bottom to top; a line is one row (two for a hobo's posts, which stand side by side) */
  lines: Row[][];
  /** stitch columns across, and the stitches they stand for when not every stitch is drawn */
  cols: number; real?: number;
  /** a row's symbols: [column (may fall between two), symbol, size] */
  cells: (r: Row) => [number, StitchSym, number?][];
  /** a stitch pattern's round drawn in its own symbols (true when it was) */
  wall?: (ctx: CanvasRenderingContext2D, r: Row, y: number, size: number, color: string, wt: number, x0: number, bw: number) => boolean;
  chain?: { row: Row; from: number; n: number } | null;
  /** room under the chain (px) for something drawn there (a handle's edging round) */
  under?: number;
  label: string;
  after?: (g: { ctx: CanvasRenderingContext2D; X: (c: number) => number; y1: number; rowH: number; yOf: (line: number) => number | null; size: number; wt: number; now: string; gap: number }) => void;
}
function drawLines(cv: HTMLCanvasElement, p: Project, s: ChartSpec) {
  const { ctx, W, H } = setup(cv), col = colors(p.color), small = W < 430, fs = small ? 9.5 : 11;
  const stOf = (r: Row): St => (r.idx < p.current ? "done" : r.idx === p.current ? "now" : "future");
  const sig = (l: Row[]) => l.map(rowSig).join("/"), keep = s.lines.findIndex(l => l.some(r => r.idx === p.current));
  let disp = foldRows(s.lines, (a, b) => sig(a) === sig(b), keep), cut = false;
  const CAP = small ? 30 : 40;
  if (disp.length > CAP) { const at = Math.max(0, disp.findIndex(d => "row" in d && d.i >= Math.max(0, keep))), from = Math.max(0, Math.min(at - CAP / 2, disp.length - CAP)); cut = from > 0; disp = disp.slice(from, from + CAP); }
  const left = small ? 30 : 62, right = small ? 50 : 76, bw = Math.min(W - left - right, s.cols * 22, 470), gap = bw / s.cols, x0 = left + (W - left - right - bw) / 2;
  const y1 = H - 58 - (s.under ?? 0), rowH = Math.min(22, (y1 - 18) / (disp.length + 1)), size = Math.max(5, Math.min(rowH * .88, gap * 1.3)), wt = size < 8 ? 1 : 1.2, X = (c: number) => x0 + (c + .5) * gap;
  const fam = getComputedStyle(document.body).fontFamily || "serif", font = (px: number, bold = false) => `${bold ? "600 " : ""}${px}px ${fam}`;
  const rimCol = (st: St) => (st === "now" ? col.now : st === "done" ? RIM_INK : "rgba(181,86,46,.38)");
  if (s.chain && !cut) { const st = stOf(s.chain.row); for (let c = 0; c < s.chain.n; c++) drawSym(ctx, "ch", X(s.chain.from + c), y1, Math.min(size, gap * 1.05), 0, col[st], wt); }
  const ys = new Map<number, number>();
  disp.forEach((d, k) => {
    const y = y1 - (k + 1) * rowH;
    if ("fold" in d) {
      // the fold: two wavy lines across the chart, and what they stand for
      const [a, b] = d.fold, inside = keep >= a && keep <= b;
      ctx.strokeStyle = inside ? col.now : NOTE_INK; ctx.globalAlpha = inside ? 1 : .55; ctx.lineWidth = 1;
      for (const dy of [-3, 3]) { ctx.beginPath(); for (let x = x0; x <= x0 + bw; x += 2) { const yy = y + dy + Math.sin((x - x0) / 7) * 2; if (x === x0) ctx.moveTo(x, yy); else ctx.lineTo(x, yy); } ctx.stroke(); }
      ctx.globalAlpha = 1;
      const text = `${s.lines[a][0].label}~${s.lines[b][0].label} 같은 단 반복`; ctx.font = font(fs); const tw = ctx.measureText(text).width;
      ctx.clearRect(x0 + bw / 2 - tw / 2 - 6, y - fs * .8, tw + 12, fs * 1.6);
      ctx.fillStyle = NOTE_INK; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(text, x0 + bw / 2, y);
      return;
    }
    ys.set(d.i, y);
    const line = d.row, r0 = line[0], st0 = stOf(r0);
    for (const r of line) {
      const st = stOf(r), color = isRim(r) ? rimCol(st) : col[st];
      if (s.wall && s.wall(ctx, r, y, size, color, wt, x0, bw)) continue;
      for (const [c, sym, k2] of s.cells(r)) drawSym(ctx, sym, X(c), y, size * (k2 ?? 1), 0, color, wt);
    }
    // at the side: the row's number, and a dot where its part begins; at the right: its count, where it changes
    ctx.font = font(fs, st0 === "now"); ctx.textBaseline = "middle"; ctx.textAlign = "right"; ctx.fillStyle = NOTE_INK; ctx.globalAlpha = st0 === "future" ? .5 : .9;
    const no = rowNo(r0), nw = ctx.measureText(no).width; ctx.fillText(no, x0 - 8, y);
    const starts = d.i === 0 || s.lines[d.i - 1][0].part !== r0.part || (r0.post != null && s.lines[d.i - 1][0].post == null);
    if (starts && PART_DOT[r0.part]) {
      ctx.globalAlpha = 1; ctx.fillStyle = PART_DOT[r0.part]!; ctx.beginPath(); ctx.arc(x0 - 8 - nw - 7, y, 3, 0, Math.PI * 2); ctx.fill();
      if (!small && PART_NAME[r0.part]) { ctx.font = font(fs - 1); ctx.fillStyle = NOTE_INK; ctx.globalAlpha = .75; ctx.fillText(PART_NAME[r0.part]!, x0 - 8 - nw - 14, y); }
    }
    if (line.some(rowChanges)) { ctx.font = font(fs); ctx.textAlign = "left"; ctx.fillStyle = NOTE_INK; ctx.globalAlpha = st0 === "future" ? .5 : .9; ctx.fillText(small ? `(${r0.n}코)` : `(총 ${r0.n}코)`, x0 + bw + 7, y); }
    ctx.globalAlpha = 1;
  });
  // under the chart: the stitches' numbers, every fifth ringed (when not every stitch is drawn the numbers are
  // the stitches the columns stand for, and only the ringed ones are written)
  const scaled = !!s.real && s.real !== s.cols, noOf = (c: number) => (scaled ? Math.max(1, Math.round((c + .5) * (s.real as number) / s.cols)) : c + 1), yn = y1 + 20 + (s.under ?? 0);
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  for (let c = 0; c < s.cols; c++) {
    const fifth = (c + 1) % 5 === 0;
    if (!fifth && (scaled || small || gap < 15)) continue;
    const t = String(noOf(c)); ctx.font = font(fifth ? fs : fs - 1); ctx.fillStyle = NOTE_INK; ctx.globalAlpha = fifth ? 1 : .7; ctx.fillText(t, X(c), yn);
    if (fifth) { ctx.globalAlpha = 1; ctx.strokeStyle = RIM_INK; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(X(c), yn, Math.max(fs * .78, ctx.measureText(t).width / 2 + 3), 0, Math.PI * 2); ctx.stroke(); }
  }
  ctx.globalAlpha = 1;
  // the start, and the way the work goes: a first row is worked from the right end to the left
  const ya = y1 + 40 + (s.under ?? 0); ctx.font = font(fs); ctx.fillStyle = NOTE_INK; ctx.textAlign = "right"; ctx.fillText("시작", x0 + bw, ya);
  const ax = x0 + bw - ctx.measureText("시작").width - 8; ctx.strokeStyle = NOTE_INK; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(ax, ya); ctx.lineTo(ax - 30, ya); ctx.moveTo(ax - 23, ya - 4); ctx.lineTo(ax - 30, ya); ctx.lineTo(ax - 23, ya + 4); ctx.stroke();
  if (scaled && !small) { ctx.textAlign = "left"; ctx.globalAlpha = .75; ctx.font = font(fs - 1); ctx.fillText(`${s.real}코 가운데 ${s.cols}코만 그렸습니다`, x0, ya); ctx.globalAlpha = 1; }
  s.after?.({ ctx, X, y1, rowH, yOf: i => ys.get(i) ?? null, size, wt, now: col.now, gap });
  cv.setAttribute("aria-label", s.label);
  cv.dataset.folds = String(disp.filter(d => "fold" in d).length); cv.dataset.lines = String(s.lines.length);
}

/** A flat piece that changes width (lib/structure: a panel with rounded corners, a strip, a hobo's posts, a
 *  slant or a triangle, a flap that narrows), row over row as it lies: each row's stitches where pieceLayout
 *  sets them - the same grid the 3D draws. A gain at an edge is a V there, a loss an upturned V; the base chain
 *  lies under the first row. While the piece is being joined (잇기) its edge is ringed with 되돌아짧은뜨기. */
function drawPiece(cv: HTMLCanvasElement, p: Project, pp: Plan) {
  const ci = Math.max(0, Math.min(p.current, pp.rows.length - 1)); let k = ci;
  while (k > 0 && pieceOf(pp.rows[k]) == null) k--;
  // 가장자리 짧은뜨기 round a bag made of panels: the front panel, its top ringed in the edging's colour
  const ring = pp.rows[ci].border === "loop" && pp.rows[ci].part === "rim" ? pp.rows[ci] : null;
  if (ring) { const j = pp.rows.findIndex(r => r.part === "panel"); if (j >= 0) k = j; }
  // joining: the panel being joined (its name leads the step's), not the piece worked last
  if (pp.rows[ci].part === "join") { const name = pp.rows[ci].label.slice(0, 2), j = pp.rows.findIndex(r => r.part === "panel" && (pieceOf(r) === name || !/^(앞판|뒤판)/.test(pp.rows[ci].label))); if (j >= 0) k = j; }
  const key = pieceOf(pp.rows[k]) ?? pieceOf(pp.rows.find(r => pieceOf(r) != null) ?? pp.rows[0]);
  let a = k, b = k; while (a > 0 && pieceOf(pp.rows[a - 1]) === key) a--; while (b < pp.rows.length - 1 && pieceOf(pp.rows[b + 1]) === key) b++;
  const all = pp.rows.slice(a, b + 1), chain = all.find(isChainRow), body = all.filter(r => !isChainRow(r));
  if (!body.length) return drawGrid(cv, p, pp);
  const lay = pieceLayout(body), lines = pieceRows(body), pos = new Map(body.map((r, i) => [r, lay.at[i]] as const)), joining = pp.rows[ci].part === "join";
  drawLines(cv, p, {
    lines, cols: lay.W, chain: chain ? { row: chain, from: lay.at[0][0], n: lay.at[0][1] } : null,
    cells: r => {
      const [cx, n] = pos.get(r)!, e = r.edge ?? [0, 0], g = r.gap, out: [number, StitchSym][] = [];
      for (let c = 0; c < n; c++) {
        // (a ribbed panel's hand hole: nothing there while it is open, chains where the next row crosses it)
        if (g && c >= g[0] && c < g[0] + g[1]) { if (g[2]) out.push([cx + c, "ch"]); continue; }
        out.push([cx + c, (c === 0 && e[0] > 0) || (c === n - 1 && e[1] > 0) ? "inc" : c < -e[0] || c >= n + e[1] ? "dec" : "sc"]);
      }
      return out;
    },
    label: `${key ?? "편물"} 코 도안, ${lines.length}단 중 ${Math.min(lines.length, Math.max(0, lines.findIndex(l => l.some(r => r.idx >= p.current))) + 1)}단째${joining ? ", 잇는 자리 표시" : ring ? ", 가장자리 짧은뜨기 표시" : ""}`,
    after: ring ? g => {
      // the top row's stitches, each with a stitch of the edging over it
      const li = lines.length - 1, y = g.yOf(li); if (y == null) return;
      for (const r of lines[li]) { const [cx, n] = pos.get(r)!; for (let c = 0; c < n; c++) drawSym(g.ctx, "sc", g.X(cx + c), y - g.rowH, g.size * .9, 0, ring.idx === p.current ? g.now : ring.idx < p.current ? RIM_INK : "rgba(181,86,46,.38)", g.wt); }
    } : joining ? g => {
      // the joined edge: along the bottom, and up the two sides as far as the panel goes
      const first = lay.at[0], yb = g.y1 + g.rowH * (chain ? .95 : .2);
      for (let c = 0; c < first[1]; c += 2) drawSym(g.ctx, "crab", g.X(first[0] + c), yb, g.size * .9, 0, g.now, g.wt);
      if (p.item !== "earflap") lines.forEach((l, i) => { const y = g.yOf(i); if (y == null || l[0].post != null || i % 2) return; const [cx, n] = pos.get(l[0])!; drawSym(g.ctx, "crab", g.X(cx) - g.gap * .9, y, g.size * .9, -Math.PI / 2, g.now, g.wt); drawSym(g.ctx, "crab", g.X(cx + n - 1) + g.gap * .9, y, g.size * .9, Math.PI / 2, g.now, g.wt); });
    } : undefined,
  });
}

/** the painted picture as the pattern counts it (lib/pattern paintSize / paintMask): W x H stitches, row-major
 *  from the bottom row, -1 a hole, else a colour of its palette. The 3D reads the very same cells. */
export function paintCells(f: PaintShape, g: Plan["g"]): { W: number; H: number; cells: number[] } { const { W, H } = paintSize(f, g); return { W, H, cells: paintMask(f, W, H) }; }
/** 두 색 그림 넣기 (Kim: 칸 그림으로 만든 도안은 칸 하나 = 짧은뜨기 한 코인 색 배치 기호도안): the picture's
 *  cells, one a stitch, each in its own colour (a hole left empty). Rows done are full, the row being made is
 *  framed, rows to come are pale. Stitch numbers under it (every fifth ringed), row numbers at its side. */
function drawPaint(cv: HTMLCanvasElement, p: Project, pp: Plan) {
  const { ctx, W, H } = setup(cv), f = p.paint!, { W: gw, H: gh, cells } = paintCells(f, pp.g), small = W < 430, fs = small ? 9.5 : 11;
  const left = small ? 26 : 40, bw = Math.min(W - left - 20, gw * 20, 470), cell = Math.min(bw / gw, (H - 96) / gh), x0 = left + (W - left - 20 - cell * gw) / 2, y1 = H - 58;
  const fam = getComputedStyle(document.body).fontFamily || "serif"; let made = 0;
  for (let r = 0; r < gh; r++) {
    const row = cells.slice(r * gw, (r + 1) * gw); if (!row.some(c => c >= 0)) continue;
    const idx = ++made, st: St = idx < p.current ? "done" : idx === p.current ? "now" : "future", y = y1 - (r + 1) * cell;   // pp.rows[0] is the base chain
    row.forEach((c, x) => {
      if (c < 0) return;
      ctx.globalAlpha = st === "future" ? .32 : 1; ctx.fillStyle = f.palette[c] ?? p.color ?? "#C9B79C"; ctx.fillRect(x0 + x * cell, y, cell, cell);
      ctx.globalAlpha = .35; ctx.strokeStyle = NOTE_INK; ctx.lineWidth = .5; ctx.strokeRect(x0 + x * cell + .25, y + .25, cell - .5, cell - .5);
    });
    ctx.globalAlpha = 1;
    if (st === "now") { ctx.strokeStyle = css("--dot-now"); ctx.lineWidth = 1.6; ctx.strokeRect(x0 - 1, y - 1, cell * gw + 2, cell + 2); }
    if (r === 0 || (r + 1) % 5 === 0 || st === "now") { ctx.font = `${st === "now" ? "600 " : ""}${fs}px ${fam}`; ctx.fillStyle = NOTE_INK; ctx.textAlign = "right"; ctx.textBaseline = "middle"; ctx.fillText(String(r + 1), x0 - 6, y + cell / 2); }
  }
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  for (let c = 0; c < gw; c++) {
    const fifth = (c + 1) % 5 === 0; if (!fifth && (small || cell < 15)) continue;
    const t = String(c + 1), xx = x0 + (c + .5) * cell; ctx.font = `${fifth ? fs : fs - 1}px ${fam}`; ctx.fillStyle = NOTE_INK; ctx.globalAlpha = fifth ? 1 : .7; ctx.fillText(t, xx, y1 + 18);
    if (fifth) { ctx.globalAlpha = 1; ctx.strokeStyle = RIM_INK; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(xx, y1 + 18, Math.max(fs * .78, ctx.measureText(t).width / 2 + 3), 0, Math.PI * 2); ctx.stroke(); }
  }
  ctx.globalAlpha = 1; ctx.font = `${fs}px ${fam}`; ctx.fillStyle = NOTE_INK; ctx.textAlign = "right"; const xe = x0 + cell * gw; ctx.fillText("시작", xe, y1 + 38);
  const ax = xe - ctx.measureText("시작").width - 8; ctx.strokeStyle = NOTE_INK; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(ax, y1 + 38); ctx.lineTo(ax - 30, y1 + 38); ctx.moveTo(ax - 23, y1 + 34); ctx.lineTo(ax - 30, y1 + 38); ctx.lineTo(ax - 23, y1 + 42); ctx.stroke();
  cv.setAttribute("aria-label", `색 배치 기호도안, 가로 ${gw}코 세로 ${gh}단, 색 ${f.palette.length}가지`);
  cv.dataset.colors = String(f.palette.length);
}

/** A square motif (lib/wear 모티프 버킷햇): its rounds from the ring out, the corners' increases as V. While the
 *  motifs are being joined, the motif made last, whole. */
function drawMotif(cv: HTMLCanvasElement, p: Project, pp: Plan, at: number) {
  // (a circle worked as a piece of its own - 반달 미니백 - is drawn the same way, as a round chart)
  const of = (r: Row) => r.motif?.name ?? r.disc?.name;
  let k = at; while (k > 0 && !of(pp.rows[k])) k--;
  const name = of(pp.rows[k]), rows = pp.rows.filter(r => of(r) === name);
  if (!rows.length) return drawGrid(cv, p, pp);
  drawMap(cv, { ...pp, c: 1, rows }, rows[0].disc ? "circle" : "rect", rows.length, r => { const i = rows[r - 1].idx; return i < p.current ? "done" : i === p.current ? "now" : "future"; }, p.color);
  cv.setAttribute("aria-label", `${name} 코 도안, ${rows.length}단 중 ${Math.min(rows.length, Math.max(1, rows.filter(r => r.idx <= p.current).length))}단째`);
}

/** A handle made apart (Kim: 손잡이도 다른 도안들처럼 기호도안으로): its chain, the row of 짧은뜨기 worked back
 *  along it, and - with 가장자리 짧은뜨기 - the round of 짧은뜨기 all round it in the edging's colour, above the
 *  row, under the chain and at its two ends. A long chain is drawn shorter (the numbers under it are its own). */
function drawHandle(cv: HTMLCanvasElement, p: Project, pp: Plan, at: number) {
  const r0 = pp.rows[at], h = r0.border ? pp.rows[at - 1] : r0, b = r0.border ? r0 : pp.rows[at + 1]?.border ? pp.rows[at + 1] : null;
  const real = Math.max(1, h.n), cols = Math.min(40, real), stB: St = !b ? "future" : b.idx < p.current ? "done" : b.idx === p.current ? "now" : "future";
  drawLines(cv, p, {
    lines: [[h]], cols, real, chain: { row: h, from: 0, n: cols }, under: b ? 16 : 0,
    cells: () => Array.from({ length: cols }, (_, c): [number, StitchSym] => [c, "sc"]),
    label: `${h.label} 코 도안${b ? ", 가장자리 짧은뜨기 표시" : ""}`,
    after: b ? g => {
      const color = stB === "now" ? g.now : stB === "done" ? RIM_INK : "rgba(181,86,46,.38)", top = g.y1 - 2 * g.rowH, bot = g.y1 + Math.max(12, g.rowH * .8), k = g.size * .85;
      for (let c = 0; c < cols; c++) { drawSym(g.ctx, "sc", g.X(c), top, k, 0, color, g.wt); drawSym(g.ctx, "sc", g.X(c), bot, k, Math.PI, color, g.wt); }
      for (const [x, a] of [[g.X(0) - g.gap, -Math.PI / 2], [g.X(cols - 1) + g.gap, Math.PI / 2]] as const) drawSym(g.ctx, "sc", x, g.y1 - g.rowH / 2, k, a, color, g.wt);
    } : undefined,
  });
}

/** A handle made in rows (lib/pattern madeHandle): its base chain and its rows of 짧은뜨기 - the tube's joining row in
 *  slip stitches - from the bottom up; rows alike folded, a long chain drawn shorter (the numbers are its own). */
function drawMadeHandle(cv: HTMLCanvasElement, p: Project, pp: Plan, at: number) {
  let a = at, b = at;
  while (a > 0 && pp.rows[a - 1].made) a--;
  while (b < pp.rows.length - 1 && pp.rows[b + 1].made) b++;
  const block = pp.rows.slice(a, b + 1), chain = block.find(r => r.made!.chain) ?? null, body = block.filter(r => !r.made!.chain && r.n > 0 && !r.border);
  if (!body.length) return;
  const real = Math.max(...body.map(r => r.n)), cols = Math.min(40, real), now = body.filter(r => r.idx <= p.current).length;
  drawLines(cv, p, {
    lines: body.map(r => [r]), cols, real, chain: chain ? { row: chain, from: 0, n: cols } : null,
    cells: r => Array.from({ length: Math.min(cols, r.n) }, (_, c): [number, StitchSym] => [c, r.made!.slip ? "sl" : "sc"]),
    label: `${body[0].label.replace(/ \d+단$/, "")} 코 도안, ${body.length}단 중 ${Math.max(1, now)}단째`,
  });
}

/** 칸으로 그리기 (Kim: 기호도안에는 칸 색을 그대로): the rows the colour pattern is laid on, a square a stitch in
 *  its colour as the board has it - stitch 1 at the right-hand edge, row 1 at the bottom - a 짧은뜨기 symbol in
 *  each square for crochet (an empty square is a 겉뜨기 in knitting charts). Rows done are full, the row being
 *  made is framed, rows to come are pale; the colours and their names above. */
function drawMotifColors(cv: HTMLCanvasElement, p: Project, pp: Plan, placed: Placed) {
  const { ctx, W, H } = setup(cv), m = p.motif!, small = W < 430, fs = small ? 9.5 : 11, fam = getComputedStyle(document.body).fontFamily || "serif";
  const knit = isKnit(p), span = placed.span, ci = Math.max(0, Math.min(p.current, pp.rows.length - 1)), at = Math.max(0, span.indexOf(ci));
  const CAP = small ? 30 : 40, from = span.length > CAP ? Math.max(0, Math.min(at - CAP / 2, span.length - CAP)) : 0, shown = span.slice(from, from + CAP);
  const maxN = Math.max(1, ...shown.map(i => pp.rows[i].n)), left = small ? 28 : 44, top = 34;
  const cell = Math.max(2, Math.min(22, (W - left - 24) / maxN, (H - top - 70) / shown.length)), bw = cell * maxN, x0 = left + (W - left - 24 - bw) / 2, y1 = H - 58;
  shown.forEach((ri, k) => {
    const r = pp.rows[ri], n = Math.round(r.n), row = placed.rows[ri], st: St = ri < p.current ? "done" : ri === p.current ? "now" : "future", y = y1 - (k + 1) * cell, off = (maxN - n) / 2;
    for (let c = 0; c < n; c++) {
      const x = x0 + (maxN - 1 - c - off) * cell, col = m.palette[row ? row[c] : 0]?.hex ?? p.color ?? "#EFE6D4";
      ctx.globalAlpha = st === "future" ? .35 : 1; ctx.fillStyle = col; ctx.fillRect(x, y, cell, cell);
      if (cell >= 5) { ctx.globalAlpha = st === "future" ? .15 : .35; ctx.strokeStyle = NOTE_INK; ctx.lineWidth = .5; ctx.strokeRect(x + .25, y + .25, cell - .5, cell - .5); }
      if (!knit && cell >= 10) { ctx.globalAlpha = st === "future" ? .25 : .55; drawSym(ctx, "sc", x + cell / 2, y + cell / 2, cell * .62, 0, NOTE_INK, 1); }
    }
    ctx.globalAlpha = 1;
    if (st === "now") { ctx.strokeStyle = css("--dot-now"); ctx.lineWidth = 1.8; ctx.strokeRect(x0 + off * cell - 1, y - 1, n * cell + 2, cell + 2); }
    const no = rowNo(r);
    if (k === 0 || Number(no) % 5 === 0 || st === "now") { ctx.font = `${st === "now" ? "600 " : ""}${fs}px ${fam}`; ctx.fillStyle = NOTE_INK; ctx.textAlign = "right"; ctx.textBaseline = "middle"; ctx.fillText(no, x0 - 6, y + cell / 2); }
  });
  // the stitches' numbers from the right, every fifth ringed; the start at the right, the way the work goes
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  for (let c = 0; c < maxN; c++) {
    const fifth = (c + 1) % 5 === 0; if (!fifth && (small || cell < 15)) continue; if (cell < 6 && (c + 1) % 10) continue;
    const t = String(c + 1), xx = x0 + (maxN - 1 - c + .5) * cell; ctx.font = `${fifth ? fs : fs - 1}px ${fam}`; ctx.fillStyle = NOTE_INK; ctx.globalAlpha = fifth ? 1 : .7; ctx.fillText(t, xx, y1 + 18);
    if (fifth) { ctx.globalAlpha = 1; ctx.strokeStyle = RIM_INK; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(xx, y1 + 18, Math.max(fs * .78, ctx.measureText(t).width / 2 + 3), 0, Math.PI * 2); ctx.stroke(); }
  }
  ctx.globalAlpha = 1; ctx.font = `${fs}px ${fam}`; ctx.fillStyle = NOTE_INK; ctx.textAlign = "right"; const xe = x0 + bw; ctx.fillText("시작", xe, y1 + 38);
  const ax = xe - ctx.measureText("시작").width - 8; ctx.strokeStyle = NOTE_INK; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(ax, y1 + 38); ctx.lineTo(ax - 30, y1 + 38); ctx.moveTo(ax - 23, y1 + 34); ctx.lineTo(ax - 30, y1 + 38); ctx.lineTo(ax - 23, y1 + 42); ctx.stroke();
  // the colours, named as the pattern's words name them
  let lx = left; ctx.textAlign = "left"; ctx.font = `${fs}px ${fam}`;
  m.palette.forEach((c, i) => { ctx.fillStyle = c.hex; ctx.fillRect(lx, 12, 11, 11); ctx.strokeStyle = NOTE_INK; ctx.globalAlpha = .4; ctx.lineWidth = .6; ctx.strokeRect(lx + .3, 12.3, 10.4, 10.4); ctx.globalAlpha = 1; ctx.fillStyle = NOTE_INK; const t = `${c.name || (i ? `배색 ${i}` : "바탕")} ${placed.counts[i] ?? 0}코`; ctx.fillText(t, lx + 16, 18); lx += 16 + ctx.measureText(t).width + 14; });
  cv.setAttribute("aria-label", `배색 기호도안, ${span.length}단 중 ${Math.min(span.length, at + 1)}단째, 색 ${m.palette.length}가지`);
  cv.dataset.colors = String(m.palette.length); cv.dataset.lines = String(span.length);
}

export function drawTrack(cv: HTMLCanvasElement, p: Project, pp: Plan) {
  delete cv.dataset.folds; delete cv.dataset.lines; delete cv.dataset.colors; delete cv.dataset.coaster;
  // 코스터 모양 (lib/coasterShapes): dots as the painted picture they are; the round ones as their own chart
  if (isDotCoaster(p)) return drawPaint(cv, { ...p, paint: coasterPaint(p, gauge({ ...p, crochetStitch: null })) }, pp);
  if (isRoundCoaster(p)) return drawCoaster(cv, p, pp);
  if (p.paint) return drawPaint(cv, p, pp);
  const ci = Math.max(0, Math.min(p.current, pp.rows.length - 1)), cur = pp.rows[ci];
  // 칸으로 그리기: while the row being made is one the colours are laid on, the colour chart of those rows
  if (p.motif) { const placed = placeMotif(p.motif, pp, p.item); if (placed.span.includes(ci) && placed.rows.some(Boolean)) return drawMotifColors(cv, p, pp, placed); }
  if (cur && cur.made) return drawMadeHandle(cv, p, pp, ci);
  if (cur && cur.part === "handle" && !cur.grown && !cur.own) return drawHandle(cv, p, pp, ci);
  if (cur && cur.part === "handle" && cur.border && ci > 0 && !pp.rows[ci - 1].own) return drawHandle(cv, p, pp, ci);
  if (cur && cur.border === "loop" && cur.part === "rim" && pp.rows.some(r => r.part === "panel")) return drawPiece(cv, p, pp);
  // a motif's or a circle's round - and, while they are being joined, the one made last (a top's cups after its
  // motifs are flat pieces of their own: drawn as rows)
  if (cur && (cur.motif || cur.disc || ((cur.part === "join" || cur.part === "finish") && (() => { let k = cur.idx; while (k > 0 && pp.rows[k].part === "join") k--; return !!(pp.rows[k].motif || pp.rows[k].disc); })()))) return drawMotif(cv, p, pp, cur.idx);
  if (cur && (cur.part === "panel" || cur.part === "strip" || cur.part === "strap" || cur.part === "join" || (cur.part === "handle" && pp.rows.some(r => r.part === "panel" && !r.motif && !r.disc)) || (cur.part === "flap" && pp.rows.some(r => r.part === "flap" && r.edge)) || (p.object === "rows" && pp.rows.some(r => r.edge)) || (cur.part === "finish" && pp.rows.some(r => r.part === "panel" || r.edge)))) return drawPiece(cv, p, pp);
  if (p.object === "rows" || p.object === "tube") return drawGrid(cv, p, pp);
  const R = pp.bottomRounds;
  if (p.current < R || p.object !== "bag") {
    drawMap(cv, pp, p.shape, R, r => r - 1 < p.current ? "done" : (r - 1 === p.current ? "now" : "future"), p.color);
    cv.setAttribute("aria-label", `바닥 코 도안, ${R}단 중 ${Math.min(p.current + 1, R)}단째`); return;
  }
  // the body seen from the side: a row of symbols per round (at most 36 across), increases as V and decreases as
  // upturned V spread evenly, a stitch pattern's rounds in their own symbols, the rim's slip stitches as ovals
  const body = pp.rows.filter(r => r.part === "body" || r.part === "rim" || r.part === "flap"), real = Math.max(1, ...body.map(r => r.n)), cols = Math.min(36, real);
  drawLines(cv, p, {
    lines: body.map(r => [r]), cols, real,
    wall: (ctx, r, y, size, color, wt, x0, bw) => !!r.wall && drawWall(ctx, r.wall, Math.min(cols, r.n), x0, bw, y, size, color, wt),
    cells: r => {
      const n = Math.min(cols, r.n), slip = r.part === "rim" && r.how.startsWith("빼뜨기"), ch = Math.min(n, Math.round(Math.abs(r.inc || 0) * n / r.n));
      return Array.from({ length: n }, (_, k): [number, StitchSym, number?] => { const hit = ch > 0 && Math.floor((k + 1) * ch / n) !== Math.floor(k * ch / n); return [(k + .5) * cols / n - .5, slip ? "sl" : r.rib ? "dc" : ptSym(r, k, n, hit ? ((r.inc || 0) > 0 ? "inc" : "dec") : "sc"), slip ? .8 : 1]; });
    },
    label: "몸통을 옆에서 본 코 도안",
  });
}

/** 코스터 모양 as a round chart: every stitch drawn where the formula put it (the 3D's own places), from the
 *  stitch it is worked into out to its head - as long as the stitch is tall - in its own symbol (빼뜨기 a dot, 짧은뜨기
 *  +, 긴뜨기 T, 한길긴뜨기 and 두길긴뜨기 T crossed once and twice, a chain an oval); the ring in the middle, the rounds'
 *  numbers at their starts, the round being made and its count. */
function drawCoaster(cv: HTMLCanvasElement, p: Project, pp: Plan) {
  const { ctx, W, H } = setup(cv), cp = coasterPlan(p, pp.g), col = colors(p.color), g = pp.g;
  let mx = 0, my = 0; cp.rounds.forEach(r => r.pts.forEach(q => { mx = Math.max(mx, Math.abs(q.x)); my = Math.max(my, Math.abs(q.y)); }));
  const pad = 34, sc = Math.min((W - pad * 2) / (2 * mx + g.w), (H - pad * 2) / (2 * my + g.w)), cx = W / 2, cy = H / 2;
  const X = (x: number) => cx + x * sc, Y = (y: number) => cy - y * sc, wpx = g.w * sc, weight = wpx < 7 ? 1 : 1.25;
  const cur = Math.max(0, Math.min(p.current, cp.rounds.length - 1)), stOf = (i: number) => (i < cur ? "done" : i === cur ? "now" : "future") as St;
  drawSym(ctx, "ring", cx, cy, Math.max(6, g.h * sc * .8), 0, col[stOf(0)], weight);
  const SYM: Record<string, StitchSym> = { sl: "sl", sc: "sc", hdc: "hdc", dc: "dc", tr: "tr", ch: "ch" };
  let prev: CPt[] = [{ x: 0, y: 0, t: "sc" }];
  const footOf = (q: CPt, below: CPt[]) => { let b = below[0], bd = 1e9; for (const o of below) { const d = (o.x - q.x) ** 2 + (o.y - q.y) ** 2; if (d < bd) { bd = d; b = o; } } return b; };
  cp.rounds.forEach((r, i) => {
    const st = stOf(i), below = r.rows ? null : prev, colr = col[st];
    const pieces = r.rows ? r.rows.pieces : [r.pts];
    pieces.forEach((pc, k) => {
      const under = below ?? (i > 0 && cp.rounds[i - 1].rows ? cp.rounds[i - 1].rows!.pieces[k] : prev);
      pc.forEach(q => {
        const f = q.t === "ch" ? null : footOf(q, under), fx = f ? f.x : q.x, fy = f ? f.y : q.y;
        const sx = X(q.x) - X(fx), sy = Y(q.y) - Y(fy), len = Math.hypot(sx, sy), ang = len > .5 ? Math.atan2(sx, -sy) : Math.atan2(X(q.x) - cx, -(Y(q.y) - cy));
        if (q.t === "ch") { drawSym(ctx, "ch", X(q.x), Y(q.y), Math.max(5, wpx * .9), ang + Math.PI / 2, colr, weight); return; }
        const size = q.t === "sl" ? Math.max(4, wpx * .6) : Math.max(6, Math.min(len * 1.05, wpx * 3.2));
        drawSym(ctx, SYM[q.t], (X(q.x) + X(fx)) / 2, (Y(q.y) + Y(fy)) / 2, size, ang, colr, weight);
      });
    });
    if (!r.rows) prev = r.pts;
  });
  // the rounds' numbers at their first stitch, the one being made in bold; its count under the chart
  const fam = getComputedStyle(document.body).fontFamily || "serif", fs = W < 430 ? 9.5 : 11;
  ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillStyle = "#5B4B45";
  cp.rounds.forEach((r, i) => { if (r.rows || (cp.rounds.length > 12 && i % 2 && i !== cur)) return; const q = r.pts[0], k = Math.hypot(q.x, q.y) || 1, o = 9 / sc; ctx.font = `${i === cur ? "600 " : ""}${fs}px ${fam}`; ctx.globalAlpha = i > cur ? .5 : .9; ctx.fillText(String(r.no), X(q.x + q.x / k * o), Y(q.y + q.y / k * o)); });
  ctx.globalAlpha = .9; ctx.textAlign = "left"; ctx.font = `${fs}px ${fam}`;
  const now = cp.rounds[cur]; ctx.fillText(`${now.label ?? `${now.no}단`} (총 ${now.n}코)`, 10, H - 14); ctx.globalAlpha = 1;
  cv.dataset.coaster = cp.rounds.map(r => r.pts.length).join(",");
  cv.setAttribute("aria-label", `${cp.rounds.length}단의 코스터 코 도안, ${cur + 1}단째`);
}

/** Flat pieces and tubes: rows of + stacked bottom to top (row 1 at the bottom) over the start chain, stitches
 *  only (no 기둥사슬, Kim's call). Rows that repeat are folded (the old chart showed 12 rows and a bar). */
function drawGrid(cv: HTMLCanvasElement, p: Project, pp: Plan) {
  const rows = pp.rows.filter(r => r.part === "rows" || r.part === "rounds"), tube = p.object === "tube", real = Math.max(1, pp.last), cols = Math.min(40, real), start = pp.rows.find(r => r.part === "start");
  drawLines(cv, p, {
    lines: rows.map(r => [r]), cols, real, chain: start ? { row: start, from: 0, n: cols } : null,
    cells: r => Array.from({ length: cols }, (_, k): [number, StitchSym] => [k, ptSym(r, k, cols, "sc")]),
    label: `${tube ? "둘레뜨기" : "왕복뜨기"} 코 도안, ${rows.length}단 중 ${Math.min(Math.max(1, p.current), rows.length)}단째`,
  });
}
