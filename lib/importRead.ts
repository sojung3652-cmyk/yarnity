// 가져온 도안 → Yarnity 방식 (Kim: "도안 그대로 분석해서"; picked: 단별 표 + 코 수 확인, 기호도안). A pattern the
// user already has, read row by row into the shape Yarnity shows its own patterns in: each 단 in the Korean
// notation, the count the pattern writes beside the count the row adds up to (lib/stitchGrammar readKorean), and a
// chart for a flat piece worked back and forth (chartFromSteps). The numbers stay the pattern's own - nothing here
// computes counts the way plan() does; a row whose written count and its sum differ is shown as written with the
// sum beside it (Kim: 원본 그대로 + 표시).
// Private (Kim: 구매한 도안은 비공개): this works on the text it is handed and gives rows back. The result is kept
// only on the pattern's own record in this browser (lib/imported), never in Yarnity's starters or data, never sent.
// The text comes from the PDF's own text layer, on the device (pdfText); a photo or a scan has none, and is read
// by Claude only after the user agrees on screen (app/api/pattern-read).
import { chartFromSteps, isKorean, readKorean } from "./stitchGrammar";
import type { Chart } from "./crochetChart";
import type { Plan, Row, Shape } from "./pattern";
import type { YarnShape } from "@/src/features/yarn3d/engine";

export interface ReadRow {
  /** the rows it covers ("4~6단": 4 and 6) */
  from: number; to: number;
  /** 0-based page it was read on */
  page: number;
  /** the line as the pattern writes it */
  source: string;
  /** the same in the Korean notation (as written when it is already) */
  text: string;
  /** the count the row closes with, as written */
  written: number | null;
  /** what the row adds up to (null when it cannot be counted) */
  counted: number | null;
}
export interface PatternRead {
  at: number;
  /** "text": the PDF's own text; "ai": a photo or scan read by Claude */
  how: "text" | "ai";
  craft: "crochet" | "knit" | "unknown";
  /** worked in rounds (from a ring or joined): no chart is drawn for it */
  round: boolean;
  /** the starting chain (a flat piece's, or the chain an oval bottom is worked round), when the pattern says it */
  base: number | null;
  /** the hook the pattern names (mm), for the 3D's size; unset in reads made before it was kept */
  hookMm?: number | null;
  rows: ReadRow[];
}

// ---------------------------------------------------------------- the PDF's text, on the device
type TextItem = { str: string; transform: number[]; hasEOL?: boolean };
type PdfLike = { numPages: number; getPage(n: number): Promise<{ getTextContent(): Promise<{ items: unknown[] }> }> };
/** each page's text as lines, top to bottom (pieces on one baseline joined left to right) */
export async function pdfText(doc: PdfLike, maxPages = 40): Promise<string[][]> {
  const out: string[][] = [];
  for (let n = 1; n <= Math.min(doc.numPages, maxPages); n++) {
    const tc = await (await doc.getPage(n)).getTextContent();
    out.push(linesOf(tc.items.filter((x): x is TextItem => typeof (x as TextItem).str === "string")));
  }
  return out;
}
export function linesOf(items: TextItem[]): string[] {
  const rows: { y: number; parts: { x: number; s: string }[] }[] = [];
  for (const it of items) {
    if (!it.str.trim()) continue;
    const x = it.transform[4], y = it.transform[5], h = Math.abs(it.transform[3]) || 8;
    let r = rows.find(q => Math.abs(q.y - y) < h * .45);
    if (!r) { r = { y, parts: [] }; rows.push(r); }
    r.parts.push({ x, s: it.str });
  }
  return rows.sort((a, b) => b.y - a.y).map(r => r.parts.sort((a, b) => a.x - b.x).map(p => p.s).join(" ").replace(/\s+/g, " ").trim()).filter(Boolean);
}

// ---------------------------------------------------------------- finding the rows
// "1단", "1단:", "1 단)", "4~6단", "4-6단", "7단~10단", "R1", "Rnd 1", "Row 1-3", "Round 2"
const LABEL = /^\s*(?:(\d{1,3})\s*(?:단)?\s*(?:[~∼\-–]\s*(\d{1,3}))?\s*단(?:\s*부터)?|(?:rnds?|rounds?|rows?|r)\s*\.?\s*(\d{1,3})(?:\s*[~\-–]\s*(\d{1,3}))?)\s*[:：).\]]?\s*/i;
export function labelOf(line: string): { from: number; to: number; rest: string } | null {
  const m = line.match(LABEL); if (!m) return null;
  const a = Number(m[1] ?? m[3]), b = Number(m[2] ?? m[4] ?? a);
  if (!a || b < a || b - a > 200) return null;
  return { from: a, to: b, rest: line.slice(m[0].length).trim() };
}
const closes = (s: string) => /\(\s*(?:총\s*)?\d+\s*(?:코|sts?|stitches)?\s*\)\s*$|[-–=]\s*\d+\s*(?:코|sts?)\s*$/i.test(s);

/** the lines of a pattern -> its rows (a row's text going on onto the next line is joined to it) */
export function findRows(pages: string[][]): Omit<ReadRow, "text" | "written" | "counted">[] {
  const out: Omit<ReadRow, "text" | "written" | "counted">[] = [];
  pages.forEach((lines, page) => {
    let open: (typeof out)[number] | null = null;
    for (const line of lines) {
      const l = labelOf(line);
      if (l && l.rest) { open = { from: l.from, to: l.to, page, source: line.trim() }; out.push(open); if (closes(l.rest)) open = null; continue; }
      // a line going on: not a heading, and the row so far not closed with its count
      if (open && !closes(open.source) && line.length < 160 && /[,\-\[\]{}()*]|코|뜨기|사슬|sc|dc|ch|st/i.test(line)) { open.source += " " + line.trim(); if (closes(open.source)) open = null; continue; }
      open = null;
    }
  });
  return out;
}

// ---------------------------------------------------------------- into the Korean notation
const EN: [RegExp, string][] = [
  [/\bsc\s*inc\b|\binc\b/gi, "한 코에 짧은뜨기 2코"], [/\bsc\s*dec\b|\binv\s*dec\b|\bsc2tog\b|\bdec\b/gi, "짧은뜨기 2코 모아뜨기"],
  [/\bdc2tog\b/gi, "한길긴뜨기 2코 모아뜨기"], [/\bdtr\b/gi, "세길긴뜨기"], [/\btr\b|\btc\b/gi, "두길긴뜨기"],
  [/\bhdc\b/gi, "긴뜨기"], [/\bdc\b/gi, "한길긴뜨기"], [/\bsc\b/gi, "짧은뜨기"], [/\bsl\s*st\b|\bslst\b|\bss\b/gi, "빼뜨기"],
  [/\bch(?:ain)?\b/gi, "사슬"], [/\bmagic\s*ring\b|\bmr\b/gi, "매직링"], [/\bblo\b/gi, "뒤이랑"], [/\bflo\b/gi, "앞이랑"],
];
const STITCH = "(?:세길긴뜨기|두길긴뜨기|한길긴뜨기|긴뜨기|짧은뜨기|빼뜨기|사슬)";
/** one piece of a row ("2 sc in next st", "sc 6", "짧은뜨기 6") -> "다음 코에 짧은뜨기 2코", "짧은뜨기 6코" */
function piece(p0: string): string {
  let p = p0.trim();
  for (const [re, ko] of EN) p = p.replace(re, ko);
  p = p.replace(/\b(in|into)\s+(the\s+)?(next|same)\s+(st|stitch)\b/gi, (_a, _b, _c, w) => (w.toLowerCase() === "same" ? "같은 코에" : "다음 코에"))
    .replace(/\bin\s+(each|every)\s+st(itch)?\b/gi, "").replace(/\b(each|every|around|in\s+next|next|st|sts|stitch(es)?)\b/gi, "").replace(/\s+/g, " ").trim();
  // a number before the stitch ("2 짧은뜨기") goes after it; a place ("다음 코에") goes first
  const place = p.match(/(다음 코에|같은 코에)/)?.[1] ?? ""; p = p.replace(/(다음 코에|같은 코에)/, "").trim();
  p = p.replace(new RegExp(`^(\\d+)\\s*(${STITCH})`), "$2 $1").replace(new RegExp(`(${STITCH})\\s*(\\d+)(?!\\d)(?!\\s*코)`), "$1 $2코");
  return (place ? place + " " : "") + p.replace(/\s+/g, " ").trim();
}
/** a row's text (without its label) -> the Korean notation, the count as written */
export function toKorean(rest: string): { text: string; written: number | null } {
  let s = rest.replace(/\s+/g, " ").trim(), written: number | null = null;
  // the closing count: "(18)", "(18 sts)", "(총 18코)", "- 18 sts", "= 18코"
  const tm = s.match(/\(\s*(?:총\s*)?(\d+)\s*(?:코|sts?|stitches)?\s*\)\s*\.?$|[-–=]\s*(\d+)\s*(?:코|sts?)\s*\.?$/i);
  if (tm) { written = Number(tm[1] ?? tm[2]); s = s.slice(0, tm.index).trim().replace(/[,.]$/, ""); }
  if (isKorean(s + (written !== null ? ` (${written}코)` : "")) && /[가-힣]/.test(s) && /\s-\s|\[|\{|\(\*\)/.test(s)) {
    return { text: s + (written !== null ? ` (${written}코)` : ""), written };
  }
  // repeats: "*a, b* x6", "*a, b; rep from * 5 more times", "(a, b) x 6", "[a, b] 6 times", "(a, b) × 6", "(a, b)을 6회"
  s = s.replace(/\*\s*([^*]+?)\s*\*\s*(?:x|×)\s*(\d+)/gi, (_m, b, n) => `[${b}] ${n}회 반복`)
    .replace(/\*\s*([^*;]+?)\s*;?\s*rep(?:eat)?\s*from\s*\*\s*(\d+)\s*more\s*times?/gi, (_m, b, n) => `[${b}] ${Number(n) + 1}회 반복`)
    .replace(/[([]\s*([^()[\]]+?)\s*[)\]]\s*(?:[을를]\s*)?(?:(?:x|×)\s*(\d+)|(\d+)\s*(?:times|회|번)(?:\s*반복)?)/gi, (_m, b, n1, n2) => `[${b}] ${n1 ?? n2}회 반복`);
  // the pieces, comma or "-" apart, each in the Korean words
  const body = s.replace(/\[([^\]]*)\]/g, (_m, b: string) => `[${b.split(/\s*[,;]\s*|\s+-\s+/).map(piece).filter(Boolean).join(" - ")}]`);
  const parts: string[] = []; let depth = 0, cur = "";
  for (const ch of body) {
    if (ch === "[") depth++; if (ch === "]") depth--;
    if (!depth && (ch === "," || ch === ";")) { parts.push(cur); cur = ""; continue; }
    cur += ch;
  }
  parts.push(cur);
  // a piece repeated on its own ("inc x6", "2 sc × 3")
  const one = (x: string) => { const m = x.trim().match(/^(.+?)\s*(?:x|×)\s*(\d+)$/i); return m ? `[${piece(m[1])}] ${m[2]}회 반복` : piece(x); };
  const text = parts.map(x => /\[/.test(x) ? x.trim() : one(x)).filter(Boolean).join(" - ");
  return { text: text + (written !== null ? ` (${written}코)` : ""), written };
}

/** what a row adds up to, when it can be counted (named stitches with their numbers) */
export function countRow(text: string): number | null {
  if (!/\d/.test(text.replace(/\(\s*(?:총\s*)?\d+\s*코\s*\)\s*$/, ""))) return null;
  const k = readKorean(text.includes(" - ") || isKorean(text) ? text : text + " - ");
  if (!k) return null;
  // a single chain marked (*) is a 짧은뜨기 row's 기둥사슬: it never stands as a stitch (readKorean counts any chain
  // marked (*) as one, which is right for 사슬 2 or 3 standing as a 긴뜨기 / 한길긴뜨기)
  const one = /^\s*사슬\s*1\s*코?\s*\(\*\)/.test(text) ? 1 : 0;
  const n = k.base && !k.stitches ? k.base : k.stitches + k.chains - one;
  return n > 0 ? n : null;
}

const KNIT = /겉뜨기|안뜨기|대바늘|\bk\d|\bp\d|\bk2tog\b|\bknit\b|\bpurl\b|\bssk\b/i;
const CROCHET = /짧은뜨기|긴뜨기|사슬|빼뜨기|코바늘|\bsc\b|\bdc\b|\bhdc\b|\bch\b/i;
const ROUND = /매직링|원형|원통|링\s*에|빼뜨기로\s*연결|magic\s*ring|\bmr\b|\brnds?\b|\bround\b|join\s+with\s+sl/i;

/** the whole read: pages of lines -> the rows in the Korean notation, counted */
export function readPattern(pages: string[][], how: PatternRead["how"] = "text"): PatternRead {
  const all = pages.flat().join("\n");
  const rows: ReadRow[] = findRows(pages).map(r => {
    const rest = labelOf(r.source)?.rest ?? r.source, { text, written } = toKorean(rest);
    return { ...r, text, written, counted: KNIT.test(rest) ? null : countRow(text) };
  });
  const craft = CROCHET.test(all) ? "crochet" : KNIT.test(all) ? "knit" : "unknown";
  const bm = all.match(/기초\s*사슬\s*(\d+)|사슬\s*(\d+)\s*코?\s*(?:로|을|를)?\s*(?:시작|만들|떠)|\bch(?:ain)?\s*(\d+)\b/i);
  return { at: Date.now(), how, craft, round: ROUND.test(all), base: bm ? Number(bm[1] ?? bm[2] ?? bm[3]) : null, hookMm: hookOf(all), rows };
}

/** a row whose written count and its sum differ (shown as written, with the sum beside it) */
export const differs = (r: ReadRow) => r.written !== null && r.counted !== null && r.written !== r.counted;
export const rowLabel = (r: ReadRow) => (r.from === r.to ? `${r.from}단` : `${r.from}~${r.to}단`);

/** the chart of a flat crochet piece worked back and forth from its starting chain; null for rounds, knitting,
 *  or when the rows do not read (the table is still shown) */
export function chartOf(p: PatternRead, maxRows = 16): Chart | null {
  if (p.craft !== "crochet" || p.round || !p.base || p.base > 80 || !p.rows.length) return null;
  const lines: string[] = [];
  // chartFromSteps reads the Korean notation when it has its marks, and the comma form otherwise
  const steps = (t: string) => (isKorean(t) ? t : t.replace(/\s+-\s+/g, ", ").replace(/(\d+)\s*코(?!\s*(건너|모아))/g, "$1"));
  for (const r of p.rows) for (let n = r.from; n <= r.to && lines.length < maxRows; n++) lines.push(`${n}단: ${steps(r.text)}`);
  try { return chartFromSteps(lines, p.base, Math.min(maxRows, lines.length)); } catch { return null; }
}

/** /api/pattern-read's answer for one page -> its lines, ready for readPattern; tolerant of anything missing or
 *  malformed (Rule 5): a row without its label or words is left out, nothing is guessed */
export function readAiRows(x: unknown): { lines: string[]; chartOnly: boolean } {
  const o = (x && typeof x === "object" ? x : {}) as { start?: unknown; rows?: unknown; chartOnly?: unknown };
  const lines: string[] = [];
  if (typeof o.start === "string" && o.start.trim()) lines.push(o.start.trim().slice(0, 300));
  if (Array.isArray(o.rows)) for (const r of o.rows.slice(0, 200)) {
    const q = (r && typeof r === "object" ? r : {}) as { label?: unknown; text?: unknown };
    if (typeof q.label !== "string" || typeof q.text !== "string" || !q.text.trim()) continue;
    const label = q.label.trim().slice(0, 20), line = `${label}${/[:：)]$/.test(label) ? "" : ":"} ${q.text.trim().slice(0, 600)}`;
    if (labelOf(line)) lines.push(line);
  }
  return { lines, chartOnly: o.chartOnly === true && !lines.some(l => labelOf(l)) };
}

/** the hook a text names: "4mm 코바늘", "코바늘 5/0호 (3.0mm)", "hook 3.5 mm" (between 1.5 and 15mm) */
export function hookOf(text: string): number | null {
  const m = text.match(/(?:코바늘|대바늘|바늘|hook|needle)[^\n\d]{0,12}(\d{1,2}(?:\.\d)?)\s*mm|(\d{1,2}(?:\.\d)?)\s*mm[^\n]{0,6}(?:코바늘|대바늘|바늘|hook|needle)/i)
    ?? text.match(/(\d{1,2}(?:\.\d)?)\s*mm/i);
  const v = m ? Number(m[1] ?? m[2]) : NaN;
  return v >= 1.5 && v <= 15 ? v : null;
}

// ---------------------------------------------------------------- 원형 기호도안 and 3D (Kim: 둘 다 해)
// Both take the pattern's own counts as they are - every round or row as many stitches as it writes (or, when it
// writes none, as it adds up to) - and hand them to what draws Yarnity's own patterns: lib/drawMap for a round
// chart, the yarn engine's shapes for the 3D. Nothing here is computed by plan(); a size in cm is only the 3D's
// guess from the hook (shown as such).
export type Course = { n: number; type: "sc" | "hdc" | "dc" | "tr" };
const typeIn = (t: string): Course["type"] => (/두길|세길/.test(t) ? "tr" : /한길/.test(t) ? "dc" : /긴뜨기/.test(t.replace(/한길긴뜨기|두길긴뜨기|세길긴뜨기/g, "")) ? "hdc" : "sc");
/** every round or row in order ("4~6단" three of them), its count and its main stitch; null when the first has none */
export function coursesOf(p: PatternRead, max = 200): Course[] | null {
  const out: Course[] = [];
  for (const r of [...p.rows].sort((a, b) => a.from - b.from)) {
    const n = r.written ?? r.counted ?? out[out.length - 1]?.n;
    if (!n || n < 1) return out.length ? out : null;
    for (let k = r.from; k <= r.to && out.length < max; k++) if (k > out.length) out.push({ n, type: typeIn(r.text) });
  }
  return out.length ? out : null;
}
/** a piece worked in the round: from a magic ring ("circle"), round a starting chain ("oval"), or a ring of chain
 *  with no bottom ("tube"); null for a flat piece */
export function roundKind(p: PatternRead, cs: Course[]): "circle" | "oval" | "tube" | null {
  if (!p.round || p.craft === "knit") return cs.length && p.craft === "knit" && p.round ? "tube" : null;
  const grows = cs.some((c, i) => i > 0 && c.n > cs[i - 1].n);
  if (p.base && grows) return "oval";
  return grows || cs[0].n <= 12 ? "circle" : "tube";
}
/** how many rounds lie flat: up to the last one that grows (the bottom); the rest stand (a wall) */
export const flatOf = (cs: Course[]) => { let f = 1; cs.forEach((c, i) => { if (i > 0 && c.n > cs[i - 1].n) f = i + 1; }); return f; };

/** the bottom's rounds as a plan lib/drawMap draws (the pattern's counts; increases = what a round adds) */
export function roundChartPlan(p: PatternRead): { plan: Plan; shape: Shape; rest: number } | null {
  if (p.craft !== "crochet") return null;
  const cs = coursesOf(p); if (!cs) return null;
  const kind = roundKind(p, cs); if (kind !== "circle" && kind !== "oval") return null;
  const f = flatOf(cs), bottom = cs.slice(0, Math.min(f, 40));
  const rows: Row[] = bottom.map((c, i) => ({ part: "bottom", n: c.n, inc: i ? Math.max(0, c.n - bottom[i - 1].n) : 0, idx: i, label: `${i + 1}단`, how: "", why: "", ...(c.type !== "sc" ? { pt: [c.type] } : {}) } as Row));
  return { plan: { g: { w: .95, h: 1, measured: false }, c: kind === "oval" ? p.base! : 1, rows, bottomRounds: rows.length, bodyRows: 0, last: rows[rows.length - 1].n }, shape: kind, rest: cs.length - bottom.length };
}

const HT: Record<Course["type"], number> = { sc: 1, hdc: 1.45, dc: 2.1, tr: 2.8 };
/** the piece for the yarn engine; `hookMm` sets the guessed size (the pattern's, else 5mm) */
export function yarnShapeOf(p: PatternRead, hookMm?: number | null): { shape: YarnShape; hookMm: number; parts: [string, string][] } | null {
  const cs = coursesOf(p); if (!cs) return null;
  const hook = hookMm ?? p.hookMm ?? 5, h = hook * .2, w = h * .95;
  const kind = roundKind(p, cs), counts = cs.map(c => c.n), f = flatOf(cs);
  const hCm = (xs: Course[]) => Math.round(xs.reduce((a, c) => a + HT[c.type] * h, 0) * 10) / 10;
  const say = (a: number, b: number) => `${a}단${b ? ` · ${b}단` : ""}`;
  if (kind === "circle") return { shape: { kind: "round", counts, flat: f }, hookMm: hook, parts: [["바닥", `${f}단`], ...(cs.length > f ? [["옆면", `${cs.length - f}단`] as [string, string]] : [])] };
  if (kind === "oval") return { shape: { kind: "oval", chain: p.base!, bottom: counts.slice(0, f), body: counts.slice(f) }, hookMm: hook, parts: [["시작 사슬", `${p.base}코`], ["바닥", say(f, 0)], ...(cs.length > f ? [["옆면", `${cs.length - f}단`] as [string, string]] : [])] };
  if (kind === "tube") { const W = Math.max(...counts); return { shape: { kind: "tube", W, H: cs.length, circCm: Math.round(W * w * 10) / 10, hCm: hCm(cs) }, hookMm: hook, parts: [["원통", `${cs.length}단`]] }; }
  // flat: stitch by stitch when the chart reads, else rows of the widest count
  const chart = chartOf(p, 40), W = p.base ?? Math.max(...counts), wCm = Math.round(W * w * 10) / 10;
  if (chart) return { shape: { kind: "chart", chart, wCm, hCm: hCm(cs.slice(0, 40)) }, hookMm: hook, parts: [["시작 사슬", `${W}코`], ["몸판", `${Math.min(40, cs.length)}단`]] };
  return { shape: { kind: "rows", W: Math.max(...counts), H: cs.length, wCm: Math.round(Math.max(...counts) * w * 10) / 10, hCm: hCm(cs), knit: p.craft === "knit" }, hookMm: hook, parts: [["몸판", `${cs.length}단`]] };
}
