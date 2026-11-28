// A stitch pattern's repeat - what is worked in each stitch of each of its rows - read off its chart (lib/stitchCharts,
// lib/crochetChart), so that the 3D (src/features/yarn3d/fromPattern) and the pattern's words (lib/patternRows)
// work the very same stitches (Kim: 3D와 도안 글이 서로 맞게).
import type { Chart, ChartKey } from "./crochetChart";

/** a stitch of a repeat: 짧은뜨기, 긴뜨기, 한길긴뜨기, 두길긴뜨기, 구슬뜨기 (a bobble, puff or popcorn), or a chain over a
 *  skipped stitch (a hole) */
export type RepStitch = "sc" | "hdc" | "dc" | "tr" | "pop" | "ch";
export interface Repeat { W: number; H: number; t: RepStitch[][]; c?: number[][] }

/** the crochet charts' own repeats (lib/crochetChart CHART_ROWS, as each is written), bottom row first. A shell's
 *  five 한길긴뜨기 rise from one stitch, so they are drawn falling off to 긴뜨기 at its edges, the fan's outline */
export const WALL: Record<ChartKey, RepStitch[][]> = {
  shell: [["sc", "hdc", "dc", "dc", "dc", "hdc"], ["dc", "dc", "hdc", "sc", "hdc", "dc"]],
  mesh: [["dc", "ch"]],
  vst: [["dc", "ch", "dc"]],
  moss: [["sc", "ch"], ["ch", "sc"]],
  net: [["sc", "ch", "ch", "ch"], ["ch", "ch", "sc", "ch"]],
};
const WALL_OF: Partial<Record<string, RepStitch>> = { sc: "sc", sl: "sc", crab: "sc", loop: "sc", picot: "sc", bar: "sc", hdc: "hdc", dc: "dc", tr: "tr", dtr: "tr", bob: "pop", puff: "pop", pop: "pop", cl: "pop", bull: "pop", yo: "ch" };

/** a chart built on a grid (lib/stitchCharts: each stitch with its cell) as a repeat for the body; null for a
 *  knitted one (its knit and purl are drawn by the knitting engine, not round a crocheted bag) */
export function wallOfChart(ch0: Chart): { W: number; H: number; t: RepStitch[][]; c: number[][] } | null {
  // (crochet that looks knitted - 와이스트코트 스티치, 튀니지안: its chart draws knit V's, but every one of them is a
  // 짧은뜨기 worked another way - round a crocheted piece it is drawn as 짧은뜨기 in the pattern's own colours)
  const ch: Chart = { ...ch0, st: ch0.st.map(st => (st.type === "k" || st.type === "p" ? { ...st, type: "sc" } : st)) };
  let gs = ch.st.filter(s => s.g);
  // (a chart not built on a grid - arches, rounds, clusters: its rows read off where its stitches stand, each
  // stitch in the cell under its top, a chain where nothing stands - so it repeats round a piece all the same)
  if (!gs.length && ch.st.length && !ch.st.some(s => s.type === "k" || s.type === "p")) {
    const rows: number[] = []; for (const st of [...ch.st].sort((a, b) => a.b[1] - b.b[1])) if (!rows.length || st.b[1] - rows[rows.length - 1] > .4) rows.push(st.b[1]);
    const x0 = Math.min(...ch.st.map(st => st.t[0])), rowOf = (y: number) => { let k = 0; rows.forEach((r, i) => { if (y >= r - .2) k = i; }); return k; };
    gs = ch.st.map(st => ({ ...st, g: [Math.max(0, Math.round(st.t[0] - x0)), rowOf(st.b[1])] as [number, number] }));
  }
  if (!gs.length || gs.some(s => s.type === "k" || s.type === "p")) return null;
  const W = Math.max(...gs.map(s => s.g![0])) + 1, H = Math.max(...gs.map(s => s.g![1])) + 1; if (W < 1 || H < 1 || W > 80 || H > 40) return null;
  const t: RepStitch[][] = Array.from({ length: H }, () => Array<RepStitch>(W).fill("ch")), c = Array.from({ length: H }, () => Array<number>(W).fill(0));
  gs.forEach(s => { const [i, j] = s.g!; t[j][i] = WALL_OF[s.type] ?? "sc"; c[j][i] = s.c ?? 0; });
  return { W, H, t, c };
}

/** a crochet chart's repeat (부채모양뜨기, 구멍뜨기, V 스티치, 모스, 그물) */
export const repeatOfChart = (k: ChartKey): Repeat | null => (WALL[k] ? { W: WALL[k][0].length, H: WALL[k].length, t: WALL[k] } : null);
