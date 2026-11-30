// 칸으로 그리기 (Kim): a colour pattern drawn on squared paper, one square a stitch - 짧은뜨기 for crochet, 겉뜨기
// (메리야스) for knitting - and put on the piece. Pure: the board's numbers, how its repeat is laid on a part's
// rows, a row's colours as the pattern writes them ("[바탕 4, 로즈 1] × 12"), the stitches of each colour and
// the yarn they take. The 3D (src/features/yarn3d), the symbol chart (lib/drawMap) and the pattern's words
// (lib/knit shownPlan) all read the same placement, so they cannot disagree.
//
// The board is read as charts are: row 1 at the bottom, stitch 1 at the right-hand edge (a right-side row is
// worked from the right). `cells` is row-major from the bottom row, column 0 the right-hand stitch.
import { CROCHET, isKnit, partKo, type Part, type Plan, type Row } from "./pattern";

export interface MotifColor { hex: string; name: string }
export type MotifSpan = "once" | "all";
export interface Motif {
  /** the board: W stitches across, H rows up; each cell a palette index (0 = 바탕) */
  W: number; H: number; cells: number[];
  palette: MotifColor[];
  /** one cell's width and height in cm - the gauge of the yarn and hook it was drawn for */
  cw: number; ch: number;
  /** the repeat unit on the board: its first column (from the right), first row (from the bottom), columns, rows */
  rep: [number, number, number, number];
  /** across a row and up the part: the unit once, or as many times as fit */
  across: MotifSpan; up: MotifSpan;
  /** every other unit mirrored: left-right (across) or upside down (up) */
  mirror: "none" | "lr" | "ud";
  /** the part it goes on ("all" = the whole piece), and where on it when it does not fill it */
  part: string; at: "bottom" | "middle" | "top";
  /** 반복 무늬 (the unit repeated, as above) or 그림 (Kim: 앞판에 토끼 - a picture, once): the board is the part
   *  itself, W stitches by H rows, each cell the stitch it stands on; repeat, mirror and place do not apply */
  kind?: "repeat" | "picture";
}

export const MOTIF_W = 32, MOTIF_H = 24;
/** the first colours offered (dusty rose and gold of the site, then a sage, a deep brown) */
export const MOTIF_INKS: MotifColor[] = [{ hex: "#C98B8B", name: "로즈" }, { hex: "#C9A45C", name: "골드" }, { hex: "#9AAE95", name: "세이지" }, { hex: "#5E4744", name: "모카" }];
export const ROLE = (i: number) => (i === 0 ? "바탕" : `배색 ${String.fromCharCode(64 + i)}`);

export function blankMotif(base: string, g: { w: number; h: number }, W = MOTIF_W, H = MOTIF_H): Motif {
  return { W, H, cells: new Array(W * H).fill(0), palette: [{ hex: base, name: "바탕" }, { ...MOTIF_INKS[0] }], cw: g.w, ch: g.h, rep: [0, 0, 8, 8], across: "all", up: "all", mirror: "none", part: "all", at: "bottom" };
}

/** the repeat unit kept on the board (never empty, never past its edges) */
export function repOf(m: Pick<Motif, "W" | "H" | "rep">): [number, number, number, number] {
  const [c0, r0, w, h] = m.rep, x = Math.max(0, Math.min(m.W - 1, c0)), y = Math.max(0, Math.min(m.H - 1, r0));
  return [x, y, Math.max(1, Math.min(m.W - x, w)), Math.max(1, Math.min(m.H - y, h))];
}
/** the unit's colour at (column, row) of the unit */
export function unitAt(m: Motif, c: number, r: number): number {
  const [c0, r0] = repOf(m); return m.cells[(r0 + r) * m.W + c0 + c] ?? 0;
}

// ---------------------------------------------------------------- placing the repeat on a part's rows
export interface Across { n: number; reps: number; left: number; x0: number }
/** where the unit's columns fall on a row of n stitches. In the round the stitches left over are at the round's
 *  end (just before the join, at the side); worked flat they are shared at the two edges so the pattern sits in
 *  the middle. Once: in the middle of a flat row; in the round in the middle of the front - a quarter of the way
 *  round from the join at the side. */
export function across(n: number, w: number, span: MotifSpan, round: boolean, front = .25): Across {
  if (span === "all" && n >= w) { const reps = Math.floor(n / w), left = n - reps * w; return { n, reps, left, x0: round ? 0 : Math.floor(left / 2) }; }
  const x0 = round && n >= w ? Math.min(n - w, Math.max(0, Math.round(n * front - w / 2))) : Math.floor((n - w) / 2);
  return { n, reps: n >= w ? 1 : 0, left: Math.max(0, n - w), x0 };
}
export interface Up { R: number; reps: number; start: number }
/** where the unit's rows fall on a part of R rows: as many as fit (or once), at its bottom, middle or top */
export function upOf(R: number, h: number, span: MotifSpan, at: Motif["at"]): Up {
  const reps = span === "all" ? Math.max(1, Math.floor(R / h)) : 1, spare = R - reps * h;
  return { R, reps, start: at === "bottom" ? 0 : at === "top" ? spare : Math.floor(spare / 2) };
}

/** One row of n stitches (chart order: stitch 0 the right-hand one) at the part's row j: each stitch's colour.
 *  null: the unit does not reach this row (all 바탕). */
export function placeRow(m: Motif, n: number, j: number, up: Up, round: boolean, front = .25): number[] | null {
  const [, , w, h] = repOf(m), t = j - up.start;
  if (t < 0 || t >= up.reps * h) return null;
  const ky = Math.floor(t / h); let ry = t % h; if (m.mirror === "ud" && ky % 2) ry = h - 1 - ry;
  const a = across(n, w, m.across, round, front), out = new Array<number>(n).fill(0);
  for (let i = 0; i < n; i++) {
    const s = i - a.x0; if (s < 0 || s >= Math.max(1, a.reps) * w || (a.reps === 0 && s >= w)) continue;
    const kx = Math.floor(s / w); let rx = s % w; if (m.mirror === "lr" && kx % 2) rx = w - 1 - rx;
    out[i] = unitAt(m, rx, ry);
  }
  return out;
}

/** the parts a pattern can go on: worked rows (not a chain, a handle's chain, a join or a finishing step) */
const WORKED: Part[] = ["bottom", "body", "rim", "flap", "rows", "rounds", "panel", "strip"];
const isWorked = (r: Row) => WORKED.includes(r.part) && r.n > 0 && !r.grown && !r.border;
export const roundPart = (p: Part) => p === "bottom" || p === "body" || p === "rim" || p === "rounds";
/** the parts offered under WHERE, by their names in this piece */
export function motifParts(pp: Plan, item?: string | null): [string, string][] {
  const seen: Part[] = []; pp.rows.forEach(r => { if (isWorked(r) && !seen.includes(r.part)) seen.push(r.part); });
  return [["all", "전체"], ...seen.filter(p => pp.rows.filter(r => r.part === p && isWorked(r)).length >= 2).map((p): [string, string] => [p, partKo(p, item)])];
}
/** the rows the pattern is laid on (indices into pp.rows): the part's, or every worked row (a part missing from
 *  this piece - the swatch, another item - falls back to the whole piece) */
export function spanRows(pp: Plan, part: string): number[] {
  const all = pp.rows.map((r, i) => (isWorked(r) ? i : -1)).filter(i => i >= 0);
  const one = part === "all" ? [] : all.filter(i => pp.rows[i].part === part);
  return one.length ? one : all;
}

export interface Placed {
  /** per row of the plan (pp.rows index): each stitch's colour in chart order, or null (no colour change) */
  rows: (number[] | null)[];
  span: number[];
  up: Up;
  /** the row the note speaks of: of the rows the unit reaches, the count most of them have (a bag's body round,
   *  not the first rounds of its bottom), the wider on a tie */
  ref: Across | null;
  /** stitches of each colour over the part, and all of them */
  counts: number[]; total: number;
}
/** where the front's middle is along a round, from its join: a bag's rounds join at a side (a quarter round on),
 *  a worn piece's - a hat, a hood, a top, a sock - at the back (half way round) */
export const frontOf = (item?: string | null) => (item && WORN.has(item) ? .5 : .25);
const WORN = new Set(["knitfold", "knittop", "knitpouch", "buckethat", "motifhat", "hoodscarf", "earflap", "kerchief", "bonnet", "bustier", "halter", "balaclava", "motifscarf", "bigsocks"]);
/** 그림 (Kim: 코 수 같은 것 고려해서 적용 가능한 범위만큼): a picture stands on rows of one stitch count - the longest
 *  run of the part's rows that keep their count (a bag's body, not its bottom, whose rounds widen): where it starts
 *  among the part's rows, how many, their stitches */
export function pictureRange(pp: Plan, part: string): { from: number; len: number; n: number } {
  const span = spanRows(pp, part), n = span.map(i => Math.round(pp.rows[i].n));
  let best = { from: 0, len: span.length ? 1 : 0, n: n[0] ?? 0 };
  for (let a = 0; a < n.length;) { let b = a; while (b + 1 < n.length && n[b + 1] === n[a]) b++; if (b - a + 1 > best.len) best = { from: a, len: b - a + 1, n: n[a] }; a = b + 1; }
  return best;
}
/** the parts a picture can go on: those with at least a few rows of one count */
export const pictureParts = (pp: Plan, item?: string | null) => motifParts(pp, item).filter(([k]) => pictureRange(pp, k).len >= 4);
/** 그림: the board as big as that run - its stitches by its rows (kept to what a board can hold) */
export function pictureDims(pp: Plan, part: string): [number, number] {
  const r = pictureRange(pp, part);
  return [Math.max(4, Math.min(240, r.n)), Math.max(2, Math.min(200, r.len))];
}
/** 그림 on a part worked round: the column of the front's middle (to draw it where it will be seen), else null */
export function frontCol(pp: Plan, part: string, item?: string | null): number | null {
  const span = spanRows(pp, part), r = pictureRange(pp, part), ri = span[r.from];
  return ri != null && roundPart(pp.rows[ri].part) ? Math.round(pictureDims(pp, part)[0] * frontOf(item)) : null;
}
/** a board made the size of another (a picture moved to another part): what fits is kept, from the first stitch and row */
export function resized(m: Motif, W: number, H: number): number[] {
  const out = new Array<number>(W * H).fill(0);
  for (let r = 0; r < Math.min(H, m.H); r++) for (let c = 0; c < Math.min(W, m.W); c++) out[r * W + c] = m.cells[r * m.W + c];
  return out;
}

/** the motif laid on the plan's rows (`item`: where its front is, frontOf) */
export function placeMotif(m: Motif, pp: Plan, item?: string | null): Placed {
  if (m.kind === "picture") return placePicture(m, pp);
  const front = frontOf(item);
  const span = spanRows(pp, m.part), [, , , h] = repOf(m), up = upOf(span.length, h, m.up, m.at);
  const rows: (number[] | null)[] = pp.rows.map(() => null), counts = new Array<number>(m.palette.length).fill(0);
  let total = 0; const seen = new Map<number, [number, boolean]>();
  span.forEach((ri, j) => {
    const r = pp.rows[ri], n = Math.max(0, Math.round(r.n)), round = roundPart(r.part), row = placeRow(m, n, j, up, round, front);
    rows[ri] = row; total += n;
    if (row) { row.forEach(c => { counts[c] = (counts[c] ?? 0) + 1; }); const k = seen.get(n); seen.set(n, [(k?.[0] ?? 0) + 1, round]); }
    else counts[0] += n;
  });
  const best = [...seen.entries()].sort((a, b) => b[1][0] - a[1][0] || b[0] - a[0])[0];
  const ref = best ? across(best[0], repOf(m)[2], m.across, best[1][1], front) : null;
  return { rows, span, up, ref, counts, total };
}

/** 그림: the board's row j on the run's row j (pictureRange), its column i on the row's stitch i (chart order) */
function placePicture(m: Motif, pp: Plan): Placed {
  const span = spanRows(pp, m.part), from = pictureRange(pp, m.part).from, rows: (number[] | null)[] = pp.rows.map(() => null), counts = new Array<number>(m.palette.length).fill(0);
  let total = 0;
  span.forEach((ri, k) => {
    const n = Math.max(0, Math.round(pp.rows[ri].n)), j = k - from; total += n;
    if (j < 0 || j >= m.H) { counts[0] += n; return; }
    const row = Array.from({ length: n }, (_, i) => (i < m.W ? m.cells[j * m.W + i] ?? 0 : 0));
    if (row.some(v => v > 0)) { rows[ri] = row; row.forEach(c => { counts[c] = (counts[c] ?? 0) + 1; }); } else counts[0] += n;
  });
  return { rows, span, up: { R: span.length, reps: 1, start: from }, ref: null, counts, total };
}

/** the line under the board when the repeat does not divide the round (Kim's words) */
export function fitNote(m: Motif, p: Placed): string | null {
  if (m.kind === "picture") return null;
  const a = p.ref; if (!a) return null;
  const w = repOf(m)[2];
  if (a.reps === 0) return `반복 단위(${w}코)가 이 부품의 한 단(${a.n}코)보다 넓습니다. 반복 단위를 ${a.n}코 이하로 줄여 주십시오.`;
  if (m.across === "once" || !a.left) return null;
  // the widths near this one that divide the row (the other way: the unit made to fit)
  const fits = [w - 1, w + 1, w - 2, w + 2].filter(k => k >= 2 && a.n % k === 0);
  return `무늬가 둘레에 맞도록 ${a.reps}번 반복하고, 남는 ${a.left}코는 바탕색으로 둡니다.` + (fits.length ? ` 반복 단위를 ${fits[0]}코로 하면 남는 코 없이 맞습니다.` : "");
}

// ---------------------------------------------------------------- a row in words
/** runs of one colour: [colour, how many] */
export function runsOf(seq: number[]): [number, number][] {
  const out: [number, number][] = [];
  for (const c of seq) { const l = out[out.length - 1]; if (l && l[0] === c) l[1]++; else out.push([c, 1]); }
  return out;
}
export interface Grouped { head: [number, number][]; unit: [number, number][]; times: number; tail: [number, number][] }
/** A row said the shortest way: stitches before, a unit of stitches repeated (at least twice), stitches after. The
 *  unit is found on the stitches, not on the runs, so a unit that begins and ends in the same colour is still
 *  written as itself ("[로즈 2, 바탕 1, 로즈 1] × 30", not runs merged across the units' joins). The fewest chips
 *  written wins; on a tie the earlier start and the shorter unit. No repeat: all of it as the head. */
export function groupSeq(seq: number[]): Grouped {
  const key = seq.join(","), hit = CACHE.get(key); if (hit) return hit;
  const n = seq.length, all = runsOf(seq);
  let best: Grouped = { head: all, unit: [], times: 0, tail: [] }, cost = all.length;
  for (let p = 1; p <= Math.min(64, Math.floor(n / 2)); p++) {
    // the longest stretch where every stitch matches the one p further on
    let s = 0, L = 0, cs = 0, cl = 0;
    for (let i = 0; i + p < n; i++) { if (seq[i] === seq[i + p]) { if (!cl) cs = i; cl++; if (cl > L) { L = cl; s = cs; } } else cl = 0; }
    for (let j = 0; j < Math.min(p, 7); j++) {
      const h = s + j, k = Math.floor((L + p - j) / p); if (k < 2) break;
      const head = runsOf(seq.slice(0, h)), unit = runsOf(seq.slice(h, h + p)), tail = runsOf(seq.slice(h + k * p)), c = head.length + unit.length + 1 + tail.length;
      if (c < cost) { cost = c; best = { head, unit, times: k, tail }; }
    }
  }
  if (CACHE.size > 400) CACHE.clear();
  CACHE.set(key, best); return best;
}
const CACHE = new Map<string, Grouped>();
const say = (rs: [number, number][], names: string[]) => rs.map(([c, n]) => `${names[c] ?? ROLE(c)} ${n}`).join(", ");
/** "[바탕 4, 로즈 1] × 12" (with what comes before and after it) */
export function rowWords(seq: number[], names: string[]): string {
  const g = groupSeq(seq);
  if (!g.times) return say(g.head, names);
  return [g.head.length ? say(g.head, names) : "", `[${say(g.unit, names)}] × ${g.times}`, g.tail.length ? say(g.tail, names) : ""].filter(Boolean).join(", ");
}
/** a row's stitches in the order they are worked: in the round and on a right-side row from the right-hand
 *  stitch; a wrong-side row (every other row worked flat) comes back from the left */
export const worked = (row: number[], round: boolean, k: number) => (round || k % 2 === 0 ? row : [...row].reverse());

export const SWAP_CROCHET = "앞 코의 마지막 고리를 빼기 직전에 다음 색으로 바꿉니다. 쓰지 않는 색은 안에 감싸서 함께 가져갑니다.";
export const SWAP_KNIT = "쓰지 않는 실은 뒤로 걸쳐 가져가고, 5코 넘게 떨어지면 중간에 한 번 걸어 줍니다.";

/** The pattern's rows with the colours written in: every row the motif reaches says its colours in the order
 *  they are worked; the first row that changes colour says how. Counts and stitches are left as they are. */
export function withMotif(pp: Plan, p: { motif?: Motif | null; item?: string; craft?: string | null; object?: string }): Plan {
  const m = p.motif; if (!m || !m.palette.length) return pp;
  const placed = placeMotif(m, pp, p.item), names = m.palette.map((c, i) => c.name || ROLE(i)), knit = isKnit(p);
  let told = false;
  const rows = pp.rows.map((r, i) => {
    const row = placed.rows[i]; if (!row) return r;
    const k = placed.span.indexOf(i), seq = worked(row, roundPart(r.part), k), changes = runsOf(seq).length > 1;
    const why = changes && !told ? `${r.why} · 색 바꾸기: ${knit ? SWAP_KNIT : SWAP_CROCHET}` : r.why;
    if (changes) told = true;
    return { ...r, how: `${r.how} · 배색 ${rowWords(seq, names)}`, why };
  });
  return { ...pp, rows };
}

// ---------------------------------------------------------------- yarn of each colour
/** yarn one stitch takes (cm): the rule lib/yarnUse uses for 짧은뜨기 (10.4 x the stitch's width), its margin */
const PER_ST = 10.4, MARGIN = 1.1;
/** metres of each colour for the stitches placed (the main colour also works every part the motif is not on:
 *  lib/yarnUse's total less the others) */
export function motifYarn(counts: number[], g: { w: number }): number[] {
  return counts.map(n => Math.ceil(n * PER_ST * g.w / 100 * MARGIN));
}

// ---------------------------------------------------------------- the board's own tools
/** a copy of the board with each cell set by f (row-major from the bottom) */
export const mapCells = (m: Motif, f: (c: number, r: number, v: number) => number): number[] => m.cells.map((v, k) => f(k % m.W, Math.floor(k / m.W), v));
/** 반전: the repeat unit turned left to right, in place */
export function flipUnit(m: Motif): number[] {
  const [c0, r0, w, h] = repOf(m);
  return mapCells(m, (c, r, v) => (c >= c0 && c < c0 + w && r >= r0 && r < r0 + h ? m.cells[r * m.W + (c0 + w - 1 - (c - c0))] : v));
}
/** 반복: the whole board filled with the repeat unit (mirrored as set), so it shows how the pattern runs on */
export function tileBoard(m: Motif): number[] {
  const [c0, r0, w, h] = repOf(m);
  return mapCells(m, (c, r) => {
    const sx = c - c0, sy = r - r0, kx = Math.floor(sx / w), ky = Math.floor(sy / h);
    let rx = ((sx % w) + w) % w, ry = ((sy % h) + h) % h;
    if (m.mirror === "lr" && kx % 2) rx = w - 1 - rx;
    if (m.mirror === "ud" && ky % 2) ry = h - 1 - ry;
    return m.cells[(r0 + ry) * m.W + c0 + rx];
  });
}
/** the cells from (c0, r0) to (c1, r1), one cell after another along the straight line (직선) */
export function lineCells(c0: number, r0: number, c1: number, r1: number): [number, number][] {
  const out: [number, number][] = [], dx = Math.abs(c1 - c0), dy = Math.abs(r1 - r0), sx = c0 < c1 ? 1 : -1, sy = r0 < r1 ? 1 : -1;
  let err = dx - dy, c = c0, r = r0;
  for (;;) { out.push([c, r]); if (c === c1 && r === r1) break; const e2 = 2 * err; if (e2 > -dy) { err -= dy; c += sx; } if (e2 < dx) { err += dx; r += sy; } }
  return out;
}
/** what the board shows in 반복 무늬 (Kim: 찍으면 다른 칸에도 바로): every cell the unit's, repeated (mirrored as set);
 *  in 그림 the cells as they are */
export const shownCells = (m: Motif): number[] => (m.kind === "picture" ? m.cells : tileBoard(m));
/** where a cell painted on the board goes: in 반복 무늬 the unit's own cell it repeats (the mirror undone) */
export function unitCell(m: Motif, c: number, r: number): [number, number] {
  if (m.kind === "picture") return [c, r];
  const [c0, r0, w, h] = repOf(m), sx = c - c0, sy = r - r0, kx = Math.floor(sx / w), ky = Math.floor(sy / h);
  let rx = ((sx % w) + w) % w, ry = ((sy % h) + h) % h;
  if (m.mirror === "lr" && kx % 2) rx = w - 1 - rx;
  if (m.mirror === "ud" && ky % 2) ry = h - 1 - ry;
  return [c0 + rx, r0 + ry];
}

/** cells of each colour on the board */
export const boardCounts = (m: Motif) => m.palette.map((_, i) => m.cells.reduce((k, v) => k + (v === i ? 1 : 0), 0));

/** the smallest repeat of a picture that runs on in both directions (a loaded pattern's unit) */
export function periodOf(cells: number[], W: number, H: number): [number, number] {
  const at = (c: number, r: number) => cells[r * W + c];
  // (a chart need not hold a whole number of repeats: 하운드투스 is 4 x 4 on a chart 16 x 14)
  const pw = [...Array(W).keys()].map(k => k + 1).find(p => cells.every((v, k) => v === at((k % W) % p, Math.floor(k / W)))) ?? W;
  const ph = [...Array(H).keys()].map(k => k + 1).find(p => cells.every((v, k) => v === at(k % W, Math.floor(k / W) % p))) ?? H;
  return [pw, ph];
}

/** a 10cm gauge from the plan's stitch (what the board's cells are drawn to) */
export const per10 = (g: { w: number; h: number }) => [Math.round(10 / g.w * 10) / 10, Math.round(10 / g.h * 10) / 10] as const;
/** the crochet stitch a cell is (the plan's gauge is for 짧은뜨기) */
export const CELL_ST = { crochet: CROCHET.sc.ko, knit: "겉뜨기" } as const;
