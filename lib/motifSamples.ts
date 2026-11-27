// 샘플 (Kim: 몇 가지 샘플 그림이나 패턴도): small pictures drawn here, square by square, and repeats made from simple
// formulas - Yarnity's own, nothing taken from anyone's chart. A picture's rows are written top row first, as drawn;
// "." is the 바탕 (the yarn's own colour), a digit the sample's colour of that number.
import type { MotifColor } from "./motif";

export interface Sample { id: string; ko: string; kind: "picture" | "repeat"; rows: string[]; colors: MotifColor[] }

const MOCHA = { hex: "#8A6E62", name: "모카" }, ROSE = { hex: "#C98B8B", name: "로즈" }, GOLD = { hex: "#C9A45C", name: "골드" }, SAGE = { hex: "#9AAE95", name: "세이지" }, INK = { hex: "#5E4744", name: "먹색" };

export const PICTURES: Sample[] = [
  { id: "rabbit", ko: "토끼", kind: "picture", colors: [MOCHA, ROSE], rows: [
    "...11...11...",
    "..1221.1221..",
    "..1221.1221..",
    "..1221.1221..",
    "..1221.1221..",
    "..111111111..",
    ".11111111111.",
    ".11.11111.11.",
    ".11111211111.",
    ".11111111111.",
    "..111111111..",
    "...1111111...",
    "..111111111..",
    ".11111111111.",
    ".11111111111.",
    ".11111111111.",
    "..111...111..",
  ] },
  { id: "heart", ko: "하트", kind: "picture", colors: [ROSE], rows: [
    ".111...111.",
    "11111.11111",
    "11111111111",
    "11111111111",
    "11111111111",
    ".111111111.",
    "..1111111..",
    "...11111...",
    "....111....",
    ".....1.....",
  ] },
  { id: "flower", ko: "꽃", kind: "picture", colors: [ROSE, GOLD, SAGE], rows: [
    "...11.11...",
    "..1111111..",
    ".111222111.",
    ".112222211.",
    "..1122211..",
    "...11111...",
    ".....3.....",
    "..33.3.....",
    "...333.....",
    ".....3.33..",
    ".....333...",
    ".....3.....",
    ".....3.....",
  ] },
  { id: "star", ko: "별", kind: "picture", colors: [GOLD], rows: [
    ".....1.....",
    ".....1.....",
    "....111....",
    "11111111111",
    ".111111111.",
    "..1111111..",
    "..1111111..",
    ".1111.1111.",
    ".111...111.",
    ".11.....11.",
    "11.......11",
  ] },
  { id: "bear", ko: "곰", kind: "picture", colors: [MOCHA, INK, ROSE], rows: [
    ".11.....11.",
    "11111111111",
    "11111111111",
    "11211111211",
    "13111111131",
    "11112221111",
    "11111211111",
    ".111111111.",
    "..1111111..",
  ] },
];

/** a repeat from a formula: w x h, f(column from the right, row from the bottom) the colour number */
const grid = (w: number, h: number, f: (c: number, r: number) => number) => Array.from({ length: h }, (_, k) => { const r = h - 1 - k; return Array.from({ length: w }, (_, i) => { const v = f(w - 1 - i, r); return v ? String(v) : "."; }).join(""); });
const tri = (i: number, n: number) => { const m = ((i % n) + n) % n; return m < n / 2 ? m : n - m; };
export const PATTERNS: Sample[] = [
  { id: "check", ko: "체크", kind: "repeat", colors: [ROSE], rows: grid(8, 8, (c, r) => ((Math.floor(c / 4) + Math.floor(r / 4)) % 2 ? 1 : 0)) },
  { id: "diamond", ko: "다이아", kind: "repeat", colors: [GOLD], rows: grid(8, 8, (c, r) => (Math.abs(c - 3.5) + Math.abs(r - 3.5) === 3 ? 1 : 0)) },
  { id: "dots", ko: "물방울", kind: "repeat", colors: [ROSE], rows: grid(6, 6, (c, r) => ((c === 1 && r === 1) || (c === 4 && r === 4) ? 1 : 0)) },
  { id: "zigzag", ko: "지그재그", kind: "repeat", colors: [SAGE], rows: grid(8, 5, (c, r) => (tri(c, 8) === r ? 1 : 0)) },
  { id: "stripe", ko: "두 줄 줄무늬", kind: "repeat", colors: [ROSE, GOLD], rows: grid(1, 6, (_c, r) => (r < 2 ? 1 : r === 3 ? 2 : 0)) },
  { id: "hearts", ko: "작은 하트", kind: "repeat", colors: [ROSE], rows: [
    "........",
    ".11.11..",
    "1111111.",
    ".11111..",
    "..111...",
    "...1....",
    "........",
  ] },
];

/** a sample's cells, row-major from the bottom row, column 0 the right-hand stitch (the board's order) */
export function sampleCells(s: Sample): { w: number; h: number; cells: number[] } {
  const h = s.rows.length, w = Math.max(...s.rows.map(r => r.length)), cells = new Array<number>(w * h).fill(0);
  s.rows.forEach((line, k) => { const r = h - 1 - k; [...line.padEnd(w, ".")].forEach((ch, i) => { cells[r * w + (w - 1 - i)] = ch === "." ? 0 : Number(ch); }); });
  return { w, h, cells };
}
