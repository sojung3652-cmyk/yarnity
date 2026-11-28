// 무늬의 단별 도안 글 (Kim: 3D에서 무늬가 나오면 도안 글도 맞게): a stitch pattern picked for a piece is written into the
// very rounds and rows its 3D draws it on - from the same repeat (lib/patternRepeat) - so the words, the symbol
// chart and the 3D work the same stitches:
//   a bag's body                              its body and rim rounds (a named chart: the crochet charts' own
//                                             rounds are written by lib/pattern bodyPattern already)
//   a coaster's bottom, a tube, a worn piece  every round
//   a flat piece                              every row
// Each such row keeps its count (the plan's own: the formula's), its increases and decreases as the plan spreads
// them; only what is worked in each stitch changes - the repeat's row (the row's number in the piece, from its
// first patterned one) laid along it from its first stitch: a 한길긴뜨기, a 구슬뜨기, a chain over a stitch skipped
// (a hole: still a stitch of the round - the next round works into it). An increase works its two stitches into
// one, a decrease its stitches together.
import { CT_KO, roundWords, type CG, type CW } from "./coasterShapes";
import type { Plan, PlanInput, Row } from "./pattern";
import { repeatOfChart, wallOfChart, type Repeat, type RepStitch } from "./patternRepeat";
import { chartFor } from "./stitchCharts";
import { chartNameOf } from "./stitchPatterns";
import { isWear } from "./wear";

/** a named chart's repeat - its chart built from its recipe once (it was built again for every plan: a page of
 *  sizes tried a pattern thousands of times) */
const NAMED = new Map<string, Repeat | null>();
const namedRepeat = (name: string): Repeat | null => { if (!NAMED.has(name)) { const ch = chartFor(name); NAMED.set(name, ch ? wallOfChart(ch) : null); } return NAMED.get(name)!; };
/** which rows a picked pattern goes on, and its repeat - the 3D's own choice (src/features/yarn3d/fromPattern) */
export function patternOn(p: PlanInput & { chartName?: string | null }, pp: Plan, knit: boolean, shaped: boolean): { rep: Repeat; rows: number[] } | null {
  if (knit || p.free || p.paint || p.motif || shaped) return null;
  const name = p.chartName ?? chartNameOf(p.pattern ?? undefined, "crochet"), named = name ? namedRepeat(name) : null;
  // (a row that gains or loses at its ends - a head scarf's - is patterned too: its ends as it works them)
  const rowOk = (r: Row) => r.n > 0 && (!r.own || !!r.edge) && !r.wall && !r.border && !r.cst && !r.work && !r.gap && !r.motif && !r.disc && !r.grown && !r.lace && !r.rib && !/^빼뜨기/.test(r.how);
  const pick = (f: (r: Row) => boolean) => pp.rows.map((r, i) => (f(r) && rowOk(r) ? i : -1)).filter(i => i >= 0);
  const worn = isWear(p.item);
  if (p.object === "bag" && !worn) {
    // (a crochet chart's rounds are written already; a named chart goes on the body and the rim, as drawn)
    if (p.crochetChart || !named) return null;
    const rep = named; return rep ? { rep, rows: pick(r => r.part === "body" || r.part === "rim") } : null;
  }
  if (p.object === "rows" && !worn) {
    const rep = named; return rep ? { rep, rows: pick(r => r.part === "rows") } : null;
  }
  const rep = named ?? (p.crochetChart ? repeatOfChart(p.crochetChart) : null);
  if (!rep) return null;
  if (p.object === "coaster") return { rep, rows: pick(r => r.part === "bottom") };
  if (p.object === "tube") return { rep, rows: pick(r => r.part === "rounds") };
  if (worn) return { rep, rows: pick(r => r.part !== "start" && r.part !== "finish" && r.part !== "join" && r.part !== "handle" && r.part !== "strap") };
  return null;
}

const KO: Record<RepStitch, string> = { sc: CT_KO.sc, hdc: CT_KO.hdc, dc: CT_KO.dc, tr: CT_KO.tr, pop: CT_KO.pop, ch: CT_KO.ch };
/** a round's 기둥사슬 by its first stitch: 짧은뜨기 1, 긴뜨기 2, 한길긴뜨기 3, 두길긴뜨기 4, 구슬뜨기 3 */
const TURN: Record<RepStitch, number> = { sc: 1, hdc: 2, dc: 3, tr: 4, pop: 3, ch: 1 };

/** `prev` stitches worked into `n`, the increases (or decreases) spread as the plan spreads them, each stitch made
 *  the repeat's: the groups, and every stitch made in order */
export function patternGroups(prev: number, n: number, row: RepStitch[], ring: boolean, ends?: [number, number]): { groups: CG[]; made: RepStitch[] } {
  const made: RepStitch[] = [], at = () => row[made.length % row.length];
  const take = (): RepStitch => { const t = at(); made.push(t); return t; };
  const single = (): CG => { const t = take(); return t === "ch" ? { into: 1, w: [["ch", 1]], over: true } : { into: 1, w: [[t as CW, 1]] }; };
  const pair = (): CG => { const a = take(), b = take(); return { into: 1, w: a === b ? [[a as CW, 2]] : [[a as CW, 1], [b as CW, 1]] }; };
  const tog = (k: number): CG => { const t = take(); return { into: k, w: [[(t === "ch" ? "sc" : t) as CW, 1]] }; };
  const groups: CG[] = [];
  // (gained at the row's two ends, as a head scarf's rows are: the first and the last stitch worked twice; lost there:
  // two worked together)
  if (ends && !ring && prev > 0 && (ends[0] || ends[1])) {
    const [l, rr] = ends, end = (k: number) => (k > 0 ? Array.from({ length: k }, pair) : k < 0 ? [tog(2)] : []);
    const left = end(l), mid = prev - Math.max(0, l) - Math.max(0, rr) - (l < 0 ? 2 : 0) - (rr < 0 ? 2 : 0);
    groups.push(...left); for (let i = 0; i < mid; i++) groups.push(single()); groups.push(...end(rr));
    return { groups, made };
  }
  if (ring || prev <= 0) { for (let i = 0; i < n; i++) groups.push({ into: 0, w: [[take() as CW, 1]] }); return { groups, made }; }
  const inc = n - prev;
  if (!inc) { for (let i = 0; i < n; i++) groups.push(single()); return { groups, made }; }
  if (inc > 0) {
    // (as lib/koreanNotation evenToks: prev = k q + rem - rem units of q plain stitches and an increase, the rest q - 1)
    const k = Math.min(inc, prev), q = Math.floor(prev / k), rem = prev % k;
    for (let u = 0; u < k; u++) { for (let i = 0; i < (u < rem ? q : q - 1); i++) groups.push(single()); groups.push(pair()); }
    // (more increases than stitches: the rest worked into the last ones again)
    for (let i = k; i < inc; i++) groups.push(pair());
    return { groups, made };
  }
  const d = Math.min(-inc, Math.floor(prev / 2)), q = Math.floor(prev / d), rem = prev % d;
  for (let u = 0; u < d; u++) { for (let i = 0; i < (u < rem ? q - 1 : q - 2); i++) groups.push(single()); groups.push(tog(2)); }
  return { groups, made };
}

const DONE = new Map<string, { groups: CG[]; made: RepStitch[]; body: string }>();
/** the plan with a picked pattern written into the rows its 3D draws it on (none picked, or none that applies:
 *  the plan as it is) */
export function withPatternRows(pp: Plan, p: PlanInput, knit: boolean, shaped: boolean): Plan {
  const on = patternOn(p, pp, knit, shaped); if (!on || !on.rows.length) return pp;
  const { rep, rows: idx } = on, flat = p.object === "rows";
  const rows = pp.rows.map(r => ({ ...r }));
  idx.forEach((ri, k) => {
    const r = rows[ri], before = ri > 0 ? pp.rows[ri - 1] : null;
    const ring = /매직링/.test(r.how), first = flat && (r.no === 1 || before?.part === "start");
    const prev = ring || first ? 0 : before && before.n > 0 ? before.n : r.n - (r.inc || 0);
    // (a body's rounds are mostly the same round again - its count, the pattern's few rows: worked out once each)
    const key = `${rep.t[k % rep.H].join("")}|${prev}|${r.n}|${ring || first ? 1 : 0}|${r.edge ?? ""}`;
    let hit = DONE.get(key);
    if (!hit) { const pg = patternGroups(prev, r.n, rep.t[k % rep.H], ring || first, r.edge); hit = { ...pg, body: roundWords(pg.groups) }; if (DONE.size > 4000) DONE.clear(); DONE.set(key, hit); }
    const { groups, made, body } = hit, tc = TURN[made[0] ?? "sc"], round = !flat;
    const how = round
      ? `${ring ? "매직링에 " : ""}기둥사슬 ${tc}, ${body}, 첫 코에 빼뜨기 (총 ${r.n}코)`
      : `기둥사슬 ${tc}, ${first ? "첫 사슬부터 " : "뒤집어서 "}${body} (총 ${r.n}코)`;
    rows[ri] = { ...r, how, own: true, pt: made, why: `${r.why} · 무늬 ${(k % rep.H) + 1}번째 줄 (무늬 한 줄 ${rep.W}코 · ${rep.H}줄 반복)`,
      cst: { groups, ring, rows: !round, turn: !round && !first, tc, ...(first ? { lead: "첫 사슬부터" } : {}) } };
  });
  return { ...pp, rows };
}
