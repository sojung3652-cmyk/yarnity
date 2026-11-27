import { describe, expect, it } from "vitest";
import { shownPlan } from "@/lib/knit";
import { across, blankMotif, fitNote, flipUnit, groupSeq, motifParts, motifYarn, periodOf, placeMotif, placeRow, rowWords, runsOf, SWAP_CROCHET, SWAP_KNIT, tileBoard, upOf, type Motif } from "@/lib/motif";
import { plan, type PlanInput } from "@/lib/pattern";
import { toYarnPattern } from "@/src/features/yarn3d/fromPattern";
import { yarnUse } from "@/lib/yarnUse";

// 칸으로 그리기 (Kim): 반복 배치(둘레 나눔/남는 코), 단 요약 묶음(반복 찾기), 색별 코 수 합 = 총 코 수, 대칭 결과.

const G = { w: .5, h: .5 };
type Src = Parameters<typeof toYarnPattern>[0];
/** a board whose repeat unit is the given rows (top row first, as drawn; "." 바탕, digits the colours) */
function board(rows: string[], extra: Partial<Motif> = {}): Motif {
  const h = rows.length, w = rows[0].length, m = blankMotif("#EFE6D4", G, Math.max(w, 8), Math.max(h, 8));
  m.palette = [{ hex: "#EFE6D4", name: "바탕" }, { hex: "#C98B8B", name: "로즈" }, { hex: "#C9A45C", name: "골드" }];
  // row 0 of the board is the bottom; column 0 the right-hand stitch - drawn rows are read right to left
  rows.slice().reverse().forEach((line, r) => [...line].reverse().forEach((ch, c) => { m.cells[r * m.W + c] = ch === "." ? 0 : Number(ch); }));
  return { ...m, rep: [0, 0, w, h], ...extra };
}
const bag: PlanInput = { object: "bag", shape: "circle", a: 15, h: 12, hook: "5호", weight: "medium", handle: "none" };
const flat: PlanInput = { object: "rows", shape: "rect", a: 20, b: 14, hook: "5호", weight: "medium", handle: "none" };

describe("반복 배치: 둘레 나눔과 남는 코", () => {
  it("a round of 96 takes a unit of 8 twelve times, nothing left", () => {
    expect(across(96, 8, "all", true)).toEqual({ n: 96, reps: 12, left: 0, x0: 0 });
  });
  it("a round of 100 takes a unit of 8 twelve times; the 4 left over are at the round's end, in 바탕", () => {
    const a = across(100, 8, "all", true); expect(a).toMatchObject({ reps: 12, left: 4, x0: 0 });
    const m = board(["11111111"]), row = placeRow(m, 100, 0, upOf(1, 1, "all", "bottom"), true)!;
    expect(row.slice(0, 96).every(c => c === 1)).toBe(true); expect(row.slice(96)).toEqual([0, 0, 0, 0]);
  });
  it("worked flat the stitches left over are shared at both edges", () => {
    const a = across(21, 4, "all", false); expect(a).toMatchObject({ reps: 5, left: 1, x0: 0 });
    expect(across(23, 4, "all", false)).toMatchObject({ reps: 5, left: 3, x0: 1 });
  });
  it("once: one unit in the middle of the row", () => {
    const m = board(["11"], { across: "once" }), row = placeRow(m, 10, 0, upOf(1, 1, "once", "bottom"), false)!;
    expect(row).toEqual([0, 0, 0, 0, 1, 1, 0, 0, 0, 0]);
    // in the round: the middle of the front, a quarter round from the join
    expect(across(40, 4, "once", true)).toMatchObject({ reps: 1, x0: 8 });
  });
  it("up the part: as many units as fit, at the bottom, the middle or the top", () => {
    expect(upOf(20, 6, "all", "bottom")).toEqual({ R: 20, reps: 3, start: 0 });
    expect(upOf(20, 6, "all", "top")).toEqual({ R: 20, reps: 3, start: 2 });
    expect(upOf(20, 6, "once", "middle")).toEqual({ R: 20, reps: 1, start: 7 });
  });
  it("says what it does with the stitches left over (Kim's words) and which unit would fit", () => {
    const pp = plan(bag), m = board(["1.1.1.1"], { part: "body" }), placed = placeMotif(m, pp), n = pp.rows.find(r => r.part === "body")!.n;
    const note = fitNote(m, placed)!;
    if (n % 7) expect(note).toContain(`무늬가 둘레에 맞도록 ${Math.floor(n / 7)}번 반복하고, 남는 ${n % 7}코는 바탕색으로 둡니다.`);
    else expect(note).toBeNull();
    // a unit wider than the row says so
    expect(fitNote(board(["1".repeat(40)], { part: "body" }), placeMotif(board(["1".repeat(40)], { part: "body" }), plan({ ...bag, a: 3 })))).toMatch(/넓습니다/);
  });
  it("only on the part picked: the bottom stays 바탕 when the body is picked", () => {
    const pp = plan(bag), placed = placeMotif(board(["1."], { part: "body" }), pp);
    pp.rows.forEach((r, i) => { if (r.part === "bottom") expect(placed.rows[i]).toBeNull(); });
    expect(pp.rows.some((r, i) => r.part === "body" && placed.rows[i]?.includes(1))).toBe(true);
    expect(motifParts(pp).map(p => p[0])).toEqual(["all", "bottom", "body", "rim"]);
  });
});

describe("단 요약 묶음: 반복 찾기", () => {
  it("finds the unit a row repeats, with what comes before and after it", () => {
    expect(runsOf([0, 0, 1, 1, 1, 0])).toEqual([[0, 2], [1, 3], [0, 1]]);
    const names = ["바탕", "로즈", "골드"];
    expect(rowWords([0, 0, 0, 0, 1, 0, 2, 0, 0, 0, 0, 1, 0, 2], names)).toBe("[바탕 4, 로즈 1, 바탕 1, 골드 1] × 2");
    expect(rowWords([0, 1, 0, 1, 0, 1, 0, 1, 0, 0, 0], names)).toBe("[바탕 1, 로즈 1] × 4, 바탕 3");
    expect(rowWords([0, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0], names)).toBe("바탕 2, [로즈 2, 바탕 1] × 3");
    expect(rowWords([0, 0, 0], names)).toBe("바탕 3");
  });
  it("a row with no repeat is written out run by run", () => {
    expect(groupSeq([0, 1, 2])).toEqual({ head: [[0, 1], [1, 1], [2, 1]], unit: [], times: 0, tail: [] });
  });
  it("a unit that starts and ends in one colour is written as itself, not as runs merged across its joins", () => {
    const unit = [1, 1, 0, 1], seq = [...Array(30)].flatMap(() => unit).concat([0, 0]);
    expect(rowWords(seq, ["바탕", "로즈"])).toBe("[로즈 2, 바탕 1, 로즈 1] × 30, 바탕 2");
  });
  it("the pattern's words: every coloured row says its colours; the colour change is told once", () => {
    const m = board(["1...", ".2.."], { part: "body" }), pp = shownPlan({ ...bag, motif: m });
    const body = pp.rows.filter(r => r.part === "body");
    expect(body.every(r => / · 배색 /.test(r.how))).toBe(true);
    expect(body[0].how).toMatch(/\[[^\]]+\] × \d+/);
    expect(pp.rows.filter(r => r.why.includes(SWAP_CROCHET)).length).toBe(1);
    expect(pp.rows.filter(r => r.part === "bottom").some(r => r.how.includes("배색"))).toBe(false);
  });
  it("knitting says how its strands are carried", () => {
    const pp = shownPlan({ ...flat, craft: "knit", item: "scarf", motif: board(["12"]) });
    expect(pp.rows.filter(r => r.why.includes(SWAP_KNIT)).length).toBe(1);
  });
  it("a wrong-side row is written from the other end", () => {
    const m = board(["..11", "..11"]), pp = shownPlan({ ...flat, a: 2, motif: m }); // 4 stitches a row
    const rows = pp.rows.filter(r => r.part === "rows");
    expect(rows[0].how).toContain("배색 로즈 2, 바탕 2"); // the right side: from the right-hand stitch
    expect(rows[1].how).toContain("배색 바탕 2, 로즈 2"); // coming back
  });
});

describe("색별 코 수 합 = 총 코 수", () => {
  for (const [name, p, m] of [
    ["bag body", bag, board(["12.", ".1."], { part: "body" })],
    ["whole bag", bag, board(["1..2...", "..1...."])],
    ["flat, once, mirrored", flat, board(["112", "1.."], { across: "once", up: "once", at: "middle", mirror: "lr" })],
  ] as [string, PlanInput, Motif][]) it(name, () => {
    const pp = plan(p), placed = placeMotif(m, pp), all = placed.span.reduce((k, i) => k + pp.rows[i].n, 0);
    expect(placed.counts.reduce((a, b) => a + b, 0)).toBe(placed.total);
    expect(placed.total).toBe(all);
    // and each colour's stitches are the cells of that colour laid on the rows
    const recount = [0, 0, 0]; placed.span.forEach(i => { const row = placed.rows[i]; if (row) row.forEach(c => recount[c]++); else recount[0] += pp.rows[i].n; });
    expect(placed.counts).toEqual(recount);
  });
  it("the yarn reckoning gives each colour its share, adding up to the whole", () => {
    const m = board(["12.", ".1."], { part: "body" }), pp = plan({ ...bag, motif: m }), u = yarnUse(pp, { weight: "medium", yarnMm: 3, yarnMode: "mm", motif: m });
    expect(u.byColor!.map(c => c.name)).toEqual(["바탕", "로즈", "골드"]);
    expect(u.byColor!.reduce((a, c) => a + c.m, 0)).toBe(u.m);
    expect(u.byColor![1].st).toBe(placeMotif(m, pp).counts[1]);
  });
  it("yarn of each colour follows its stitches", () => {
    const y = motifYarn([100, 50, 0], G);
    expect(y[0]).toBeGreaterThan(y[1]); expect(y[2]).toBe(0);
  });
});

describe("대칭 결과", () => {
  it("좌우: every other unit is the mirror image", () => {
    const m = board(["112"], { mirror: "lr" }), row = placeRow(m, 9, 0, upOf(1, 1, "all", "bottom"), true)!;
    // the unit read from the right-hand stitch: 2, 1, 1 - then mirrored 1, 1, 2 - then 2, 1, 1
    expect(row).toEqual([2, 1, 1, 1, 1, 2, 2, 1, 1]);
  });
  it("상하: every other unit is upside down", () => {
    const m = board(["1", "2"], { mirror: "ud" }), up = upOf(4, 2, "all", "bottom");
    expect([0, 1, 2, 3].map(j => placeRow(m, 1, j, up, true)![0])).toEqual([2, 1, 1, 2]);
  });
  it("반전 turns the unit, 반복 fills the board with it", () => {
    const m = board(["12"], { mirror: "none" }); m.rep = [0, 0, 2, 1];
    const f = flipUnit(m); expect([f[0], f[1]]).toEqual([1, 2]);
    const t = tileBoard(m); expect(t.slice(0, 6)).toEqual([2, 1, 2, 1, 2, 1]); expect(t[m.W]).toBe(2);
    expect(periodOf(t, m.W, m.H)).toEqual([2, 1]);
    // a chart that does not hold a whole number of repeats still gives its repeat
    const hound = Array.from({ length: 16 * 14 }, (_, k) => { const a = (k % 16) % 4, b = Math.floor(k / 16) % 4; return (a + b) % 4 < 2 ? 1 : 0; });
    expect(periodOf(hound, 16, 14)).toEqual([4, 4]);
  });
});

describe("3D: the colours land on the piece's stitches", () => {
  it("a bag's body rounds get the placed colours, round by round", () => {
    const m = board(["12"], { part: "body" }), p = { ...bag, motif: m }, pp = plan(p), y = toYarnPattern(p as Src, pp)!;
    expect(y.motif).toBeTruthy();
    expect(y.motif!.colors).toEqual(m.palette.map(c => c.hex));
    const bottoms = pp.rows.filter(r => r.part === "bottom").length;
    expect(y.motif!.rows.slice(0, bottoms).every(r => r == null)).toBe(true);
    expect(y.motif!.rows[bottoms]).toEqual(placeMotif(m, pp).rows[pp.rows.findIndex(r => r.part === "body")]);
  });
  it("a flat piece: one colour row for each row", () => {
    const m = board(["1.", ".2"]), p = { ...flat, motif: m }, pp = plan(p), y = toYarnPattern(p as Src, pp)!;
    expect(y.motif!.rows.length).toBe(pp.rows.filter(r => r.part === "rows").length);
  });
});

describe("그림 · 반복 칸 · 샘플 (Kim: 앞판에 토끼, 찍으면 다른 칸에도 바로)", () => {
  it("a picture's board is the part, each cell on its own stitch, once", async () => {
    const { pictureDims, frontCol } = await import("@/lib/motif");
    const pp = plan(bag), [W, H] = pictureDims(pp, "body"), body = pp.rows.filter(r => r.part === "body");
    expect(W).toBe(Math.max(...body.map(r => r.n))); expect(H).toBe(body.length);
    const m: Motif = { ...blankMotif("#EFE6D4", G, W, H), part: "body", kind: "picture", rep: [0, 0, W, H] };
    m.palette.push({ hex: "#C9A45C", name: "골드" });
    m.cells[2 * W + 5] = 1; m.cells[0] = 2;
    const placed = placeMotif(m, pp), ri = pp.rows.findIndex(r => r.part === "body");
    expect(placed.rows[ri]![0]).toBe(2); expect(placed.rows[ri + 2]![5]).toBe(1);
    expect(placed.rows[ri + 1]).toBeNull(); // a row with nothing drawn: no colour change
    expect(placed.counts.reduce((a, b) => a + b, 0)).toBe(placed.total);
    expect(fitNote(m, placed)).toBeNull();
    expect(frontCol(pp, "body", "minibag")).toBe(Math.round(W / 4));
  });
  it("반복 무늬: a square painted anywhere goes to the unit's own square, mirror undone", async () => {
    const { unitCell, shownCells } = await import("@/lib/motif");
    const m = board(["12."], { rep: [0, 0, 3, 1] });
    expect(unitCell(m, 4, 0)).toEqual([1, 0]); expect(unitCell(m, 7, 3)).toEqual([1, 0]);
    expect(unitCell({ ...m, mirror: "lr" }, 3, 0)).toEqual([2, 0]); // the second copy is mirrored
    const shown = shownCells(m); expect(shown.slice(0, 6)).toEqual([0, 2, 1, 0, 2, 1]);
  });
  it("samples are read right to left, bottom up, as the board is", async () => {
    const { PICTURES, PATTERNS, sampleCells } = await import("@/lib/motifSamples");
    const heart = sampleCells(PICTURES.find(s => s.id === "heart")!);
    expect([heart.w, heart.h]).toEqual([11, 10]);
    expect(heart.cells[5]).toBe(1); // the bottom row's middle stitch: the heart's point
    for (const s of [...PICTURES, ...PATTERNS]) { const c = sampleCells(s); expect(Math.max(...c.cells)).toBeLessThanOrEqual(s.colors.length); expect(c.cells.some(v => v > 0)).toBe(true); }
  });
});

describe("그림: only rows of one stitch count (Kim: 코 수 같은 것 고려해서 적용 가능한 범위만큼)", () => {
  it("on the whole bag the picture stands on the body's even rows, not the widening bottom", async () => {
    const { pictureRange, pictureDims, pictureParts } = await import("@/lib/motif");
    const pp = plan(bag), r = pictureRange(pp, "all");
    expect(r.len).toBeGreaterThanOrEqual(4);
    const [W, H] = pictureDims(pp, "all"); expect([W, H]).toEqual([r.n, r.len]);
    expect(pictureParts(pp).map(p => p[0])).not.toContain("bottom");
    const m: Motif = { ...blankMotif("#EFE6D4", G, W, H), part: "all", kind: "picture", rep: [0, 0, W, H] };
    m.cells[0] = 1;
    const placed = placeMotif(m, pp);
    // every row the picture stands on has the run's count; the widening rounds (another count) are left out
    placed.span.slice(r.from, r.from + r.len).forEach(i => expect(Math.round(pp.rows[i].n)).toBe(r.n));
    pp.rows.forEach((x, i) => { if (Math.round(x.n) !== r.n) expect(placed.rows[i]).toBeNull(); });
    expect(placed.rows[placed.span[r.from]]![0]).toBe(1);
  });
});
