import { describe, expect, it } from "vitest";
import { COASTER_KINDS, htOf, coasterPaint, coasterPlan, countGroups, dotEdgeCount, flatQ, overall, verdictOf, type CoasterKind, type CoasterSpec } from "@/lib/coasterShapes";
import { withKorean } from "@/lib/koreanNotation";
import { gauge, HOOKS, paintMask, paintSize, plan, withChains, type PlanInput } from "@/lib/pattern";
import { readKorean } from "@/lib/stitchGrammar";

// 코스터 모양 (lib/coasterShapes): the formulas' counts are the words' counts, the corners take the increases, the
// flatness is judged as Kim set it (2π × 코 높이), the dots' rows are their painted cells - and the old coasters
// open as they were.
const base = { shape: "circle" as const, a: 10, hook: "5호", weight: "medium", object: "coaster" as const, item: "coaster", color: "#F3DE98" };
const P = (kind: CoasterKind, more: Partial<CoasterSpec> = {}, a = 10, hook = "5호"): PlanInput => ({ ...base, a, hook, coaster: { kind, ...more } });
const g0 = gauge(base as PlanInput);

describe("다각형: the corners take the round's increases", () => {
  for (const kind of ["square", "hexagon", "octagon"] as const) for (const corner of ["inc", "ch"] as const) it(`${kind} · ${corner}`, () => {
    const n = kind === "square" ? 4 : kind === "hexagon" ? 6 : 8, cp = coasterPlan(P(kind, { corner }, 12), g0);
    const per = cp.rounds[2].n - cp.rounds[1].n;
    expect(per % n).toBe(0);
    cp.rounds.slice(1).forEach(r => {
      const inc = r.n - r.prev, gs = r.groups!;
      expect(inc).toBe(per);
      // what the corners add: a corner stitch worked k + 1 times (k more), or k chains on their own
      const corners = gs.filter(x => (corner === "inc" ? x.into === 1 && x.w[0][1] > 1 : x.into === 0));
      expect(corners.length).toBe(n);
      expect(corners.reduce((k, x) => k + (corner === "inc" ? x.w[0][1] - 1 : x.w[0][1]), 0)).toBe(inc);
      // every other stitch is worked once
      expect(gs.filter(x => !corners.includes(x)).every(x => x.into === 1 && x.w.length === 1 && x.w[0][1] === 1)).toBe(true);
    });
  });
});

/** every round written: its Korean words read back to the count, the plain words end on the same count */
function counted(p: PlanInput) {
  const raw = plan(p), ko = withKorean(raw, p), plain = withChains(raw), cp = coasterPlan(p, gauge({ ...p, crochetStitch: null }));
  raw.rows.forEach((r, i) => {
    if (r.part === "finish") return;
    const line = /^\d+단$/.test(r.label) ? `${r.label} ${ko.rows[i].how}` : ko.rows[i].how, read = readKorean(line), where = `${JSON.stringify(p.coaster)}\n${line}`;
    expect(read, where).not.toBeNull();
    expect(read!.ok, where).toBe(true);
    expect(read!.total?.n, where).toBe(r.n);
    // the stitches and chains it is worked of add up to the count at its end
    expect(read!.stitches + read!.chains, where).toBe(r.n);
    // the plain words: their count is the same, and the groups (what the 3D and the chart are drawn from) too
    if (r.cst) { expect(plain.rows[i].how, where).toContain(`(총 ${r.n}코)`); expect(countGroups(r.cst.groups)).toBe(r.n); }
    // the 3D's and the chart's stitches are the round's
    expect(cp.rounds[i].pts.length, where).toBe(cp.rounds[i].rows ? r.n * cp.rounds[i].rows!.pieces.length : r.n);
  });
  return raw;
}

describe("하트 · 꽃 (and every shape): each round's total is the number in its words", () => {
  it("하트: sizes, hooks, dips, points, edging rounds", () => {
    let n = 0;
    for (const [hook] of HOOKS) for (const a of [7, 10, 14, 20]) for (const dip of [0, .5, 1]) for (const point of [0, .5, 1]) for (const edge of [0, 1, 3]) { counted(P("heart", { dip, point, edge }, a, hook)); n++; }
    expect(n).toBe(HOOKS.length * 4 * 27);
  }, 60_000);
  it("꽃 · 데이지: petals and their length", () => {
    for (const kind of ["flower", "daisy"] as const) for (const [hook] of HOOKS) for (const a of [7, 10, 14, 20]) for (let count = kind === "flower" ? 5 : 8; count <= (kind === "flower" ? 8 : 14); count++) for (const len of [0, .5, 1]) counted(P(kind, { count, len }, a, hook));
  }, 60_000);
  it("the rest: 원형 · 사각 · 육각 · 팔각 · 구름 · 별 · 레몬", () => {
    for (const kind of ["square", "hexagon", "octagon", "cloud", "star", "lemon"] as const) for (const [hook] of HOOKS) for (const a of [7, 10, 16]) for (const count of [5, 7, 9]) for (const len of [0, 1]) for (const corner of ["inc", "ch"] as const)
      counted(P(kind, { count, len, corner }, a, hook));
  }, 60_000);
  it("a heart's point is a 두길긴뜨기, chains and a 두길긴뜨기 in one stitch", () => {
    const raw = plan(P("heart", { point: 1 })), r = raw.rows.find(x => x.cst?.groups.some(gr => gr.w.some(([t]) => t === "ch")))!;
    expect(withChains(raw).rows[r.idx].how).toMatch(/다음 코에 두길긴뜨기 1코, 사슬 [12]코, 같은 코에 두길긴뜨기 1코/);
  });
});

describe("평평함 (Kim: 2π × 코 높이)", () => {
  it("a circle of 6 a round is flat", () => {
    expect(coasterPlan(P("circle"), g0).verdict).toBe("flat");
    for (const [hook] of HOOKS) expect(coasterPlan(P("circle", {}, 15, hook), gauge({ ...base, hook } as PlanInput)).verdict).toBe("flat");
  });
  it("too many increases ripple, too few cup", () => {
    const pts = Array.from({ length: 4 }, () => ({ x: 0, y: 0, t: "sc" as const }));
    const round = (inc: number) => flatQ(30 + inc, 30, pts, g0).q!;
    expect(verdictOf(round(6))).toBe("flat");
    expect(verdictOf(round(9))).toBe("wave");
    expect(verdictOf(round(12))).toBe("wave");
    expect(verdictOf(round(3))).toBe("cup");
    expect(overall([{ q: null }, { q: .9 }, { q: .9 }, { q: round(12) }, { q: round(12) }])).toBe("wave");
  });
  it("every shape as it opens is flat, and its verdict follows the sliders", () => {
    for (const [kind] of COASTER_KINDS) expect(coasterPlan(P(kind), g0).verdict, kind).toBe("flat");
    const seen = new Set<string>();
    for (let count = 5; count <= 8; count++) for (const len of [0, .25, .5, .75, 1]) seen.add(coasterPlan(P("flower", { count, len }, 7), g0).verdict);
    for (let count = 8; count <= 14; count++) for (const len of [0, .5, 1]) seen.add(coasterPlan(P("daisy", { count, len }, 7), g0).verdict);
    expect(seen.size).toBeGreaterThan(1);
  });
});

describe("크기와 슬라이더: everything worked out again", () => {
  it("the width asked is the width made (within a round or two)", () => {
    for (const [kind] of COASTER_KINDS) for (const a of [8, 12, 18]) {
      const cp = coasterPlan(P(kind, {}, a), g0);
      expect(Math.abs(cp.widthCm - a), `${kind} ${a}`).toBeLessThan(1.6);
    }
  });
  it("points, petals, bumps and segments change the rounds", () => {
    const rows = (s: Partial<CoasterSpec>, kind: CoasterKind) => plan(P(kind, s)).rows.map(r => r.how).join("|");
    expect(rows({ count: 5 }, "star")).not.toBe(rows({ count: 7 }, "star"));
    expect(rows({ len: 0 }, "star")).not.toBe(rows({ len: 1 }, "star"));
    expect(rows({ count: 5 }, "flower")).not.toBe(rows({ count: 8 }, "flower"));
    expect(rows({ count: 5 }, "cloud")).not.toBe(rows({ count: 9 }, "cloud"));
    expect(rows({ dip: 0 }, "heart")).not.toBe(rows({ dip: 1 }, "heart"));
    expect(rows({ edge: 0 }, "heart")).not.toBe(rows({ edge: 3 }, "heart"));
    expect(rows({ count: 6 }, "lemon")).not.toBe(rows({ count: 12 }, "lemon"));
    // a lemon's rounds: 과육, 흰 띠, 껍질 in their colours
    const lemon = plan(P("lemon", { rind: "#9AAE95" })).rows.filter(r => r.part === "bottom");
    expect(lemon[lemon.length - 1].color).toBe("#9AAE95");
    expect(lemon[0].color).toBe("#F3DE98");
  });
});

describe("도트로 뜨기: the outline on the gauge's cells, worked in rows", () => {
  for (const kind of ["heart", "star", "circle", "cloud"] as const) it(kind, () => {
    const p = P(kind, { make: "dot", cells: 18 }), g = gauge(p), paint = coasterPaint(p, g), { W, H } = paintSize(paint, g), mask = paintMask(paint, W, H);
    const pp = plan(p), rows = pp.rows.filter(r => r.part === "rows");
    // a row's stitches are its painted cells
    let k = 0;
    for (let r = 0; r < H; r++) { const n = mask.slice(r * W, r * W + W).filter(v => v >= 0).length; if (!n) continue; expect(rows[k].n).toBe(n); k++; }
    expect(k).toBe(rows.length);
    expect(rows.reduce((s, r) => s + r.n, 0)).toBe(mask.filter(v => v >= 0).length);
    // the cells across are the slider's, only the outline's inside painted
    expect(paint.gw).toBe(18);
    expect(paint.cells).toContain(".");
    // edged with a round of 짧은뜨기: a stitch on every open cell edge
    const q = { ...p, coaster: { ...p.coaster!, dotEdge: "sc" as const } }, e = plan(q), last = e.rows[e.rows.length - 1];
    expect(last.n).toBe(dotEdgeCount(mask, W, H));
    expect(withKorean(e, q).rows[e.rows.length - 1].how).toContain(`(${last.n}코)`);
  });
  it("painted cells keep their colours", () => {
    const p0 = P("heart", { make: "dot", cells: 12 }), g = gauge(p0), paint = coasterPaint(p0, g), cells = paint.cells.replace(/0/, "1");
    const p = P("heart", { make: "dot", cells: 12, dot: { gw: paint.gw, gh: paint.gh, cells, palette: ["#000000", "#C98B8B"] } });
    const again = coasterPaint(p, g);
    expect(again.cells).toBe(cells);
    expect(again.palette).toEqual(["#F3DE98", "#C98B8B"]);
  });
});

describe("기존 코스터는 그대로", () => {
  it("no shape picked, or 원형 worked round: the coaster's own rows", () => {
    const old = plan({ ...base, a: 12 } as PlanInput);
    expect(plan({ ...base, a: 12, coaster: { kind: "circle" } } as PlanInput)).toEqual(old);
    expect(plan({ ...base, a: 12, coaster: { kind: "circle", make: "round" } } as PlanInput)).toEqual(old);
    // an old square coaster (from a chain) stays one
    const sq = plan({ ...base, shape: "rect", a: 12, b: 12 } as PlanInput);
    expect(sq.rows[0].how).toMatch(/^사슬 /);
  });
});

describe("모든 코는 그 전 코와 다음 코와 이어집니다 (Kim): rows worked back and forth", () => {
  // a 6 x 4 picture (top row first): from the bottom, row 1 cells 0-5, row 2 cells 2-5, row 3 cells 0-3, row 4 cells 2-3
  const paint = { gw: 6, gh: 4, cells: ["..00..", "0000..", "..0000", "000000"].join(""), palette: ["#F3DE98"], wCm: 6 * .57, hCm: 4 * .6 };
  const p = { ...base, object: "rows" as const, item: "dishcloth", a: 6, b: 4, paint } as PlanInput;
  it("each row says how the yarn gets to its first stitch and what is left at its far end", () => {
    const rows = plan(p).rows.filter(r => r.part === "rows"), ko = withKorean(plan(p), p).rows.filter(r => r.part === "rows");
    // row 1 along the chain from the right; row 2 from the left starts 2 in: slip stitches across
    expect(rows[1].pr).toMatchObject({ slip: 2, chain: 0 });
    expect(rows[1].how).toMatch(/^뒤집어서 빼뜨기 2코로 건너가고, 사슬 1, /);
    // row 3 from the right: the row below ended at its right end (cell 5), this one starts at cell 3 - 2 in again
    expect(rows[2].pr).toMatchObject({ slip: 2 });
    // its far (left) end reaches 2 further out than row 2's: made on the last stitch's legs
    expect(rows[2].pr!.more).toBe(2);
    // row 4 from the left: cells 2-3 against row 3's 0-3 - 2 in; its right end is row 3's
    expect(rows[3].pr).toMatchObject({ slip: 2, left: 0 });
    // the counts are the painted cells, the slip stitches are not counted; the Korean words end on the same count
    expect(rows.map(r => r.n)).toEqual([6, 4, 4, 2]);
    ko.forEach((r, i) => { const read = readKorean(`${r.label} ${r.how}`)!; expect(read.total?.n).toBe(rows[i].n); });
  });
});

describe("기법 (Kim: 3D에서 기법 적용): the stitch picked is the coaster's own, in the words and the 3D alike", () => {
  it("every shape in 긴뜨기, 한길긴뜨기 and 이랑뜨기: the words read back to their counts", () => {
    for (const st of ["hdc", "dc", "blo"] as const) for (const [kind] of COASTER_KINDS) for (const a of [8, 12])
      counted({ ...P(kind, kind === "circle" ? { make: "round" } : {}, a), crochetStitch: st, ...(kind === "circle" ? { coaster: { kind: "square" } } : {}) });
  }, 60_000);
  it("the rounds say the stitch and its 기둥사슬, and the 3D has the same stitches", async () => {
    const { toYarnPattern } = await import("@/src/features/yarn3d/fromPattern");
    for (const [st, name, tc] of [["hdc", "긴뜨기", 2], ["dc", "한길긴뜨기", 3]] as const) for (const kind of ["heart", "square", "lemon", "star"] as const) {
      const p = { ...P(kind), crochetStitch: st }, pp = plan(p), plain = withChains(pp);
      expect(pp.turn, kind).toBe(tc);
      expect(plain.rows[1].how, kind).toContain(`기둥사슬 ${tc}`);
      expect(plain.rows[1].how, kind).toContain(name);
      const y = toYarnPattern(p as Parameters<typeof toYarnPattern>[0], pp)!, f = y.shape as Extract<typeof y.shape, { kind: "form" }>;
      // (the 3D draws its stitches at their own heights - no extra stretch on top)
      expect(y.stitchH, kind).toBeUndefined();
      const first = f.courses.find(c => !c.ghost)!;
      expect((first.ty as string[]).every(t => t === st), kind).toBe(true);
    }
    // the width asked holds in a taller stitch too
    for (const st of ["hdc", "dc"] as const) for (const [kind] of COASTER_KINDS) for (const a of [8, 12, 18])
      // (within a round of that stitch: a round of 한길긴뜨기 adds its height twice to the width)
      expect(Math.abs(coasterPlan({ ...P(kind, {}, a), crochetStitch: st }, g0).widthCm - a), `${kind} ${st} ${a}`).toBeLessThan(2 * htOf(st) * g0.h + .3);
    // taller stitches, fewer rounds for the same width
    expect(plan({ ...P("heart"), crochetStitch: "dc" }).rows.length).toBeLessThan(plan(P("heart")).rows.length);
  });
  it("이랑뜨기: every round after the ring says 뒷고리에만, and the 3D draws the ridges", async () => {
    const { toYarnPattern } = await import("@/src/features/yarn3d/fromPattern");
    for (const kind of ["heart", "square", "flower"] as const) {
      const p = { ...P(kind), crochetStitch: "blo" as const }, rows = withChains(plan(p)).rows.filter(r => r.part === "bottom");
      // (a plain circle's round that names no stitch - "모든 코에 늘림" - says nothing, as an old 이랑뜨기 coaster's)
      rows.slice(1).filter(r => r.cst || /짧은뜨기/.test(r.how)).forEach(r => expect(r.how, kind).toMatch(/뒷고리|이랑뜨기/));
      expect(toYarnPattern(p as Parameters<typeof toYarnPattern>[0], plan(p))!.ridge).toBe(true);
    }
  });
  it("칸으로 그리기: the colours laid on the rounds show on a shaped coaster's 3D", async () => {
    const { toYarnPattern } = await import("@/src/features/yarn3d/fromPattern");
    const { blankMotif } = await import("@/lib/motif");
    const p0 = P("heart"), m = blankMotif("#F3DE98", plan(p0).g, 6, 4);
    m.cells = m.cells.map((_, i) => (i % 2 ? 1 : 0)); m.palette = [{ hex: "#F3DE98", name: "바탕" }, { hex: "#C98B8B", name: "로즈" }];
    const p = { ...p0, motif: m }, y = toYarnPattern(p as Parameters<typeof toYarnPattern>[0], plan(p))!, f = y.shape as Extract<typeof y.shape, { kind: "form" }>;
    expect(y.colors).toContain("#C98B8B");
    expect(f.courses.some(c => c.cols?.some(v => y.colors[v] === "#C98B8B"))).toBe(true);
  });
});
