// 가져온 도안 → Yarnity 방식 (lib/importRead). Every line here is made up for the test - nothing from a bought pattern.
import { describe, expect, it } from "vitest";
import { chartOf, countRow, differs, findRows, labelOf, linesOf, readPattern, toKorean } from "@/lib/importRead";

describe("labels", () => {
  it("reads Korean and English row labels", () => {
    expect(labelOf("1단: 매직링에 짧은뜨기 6코")).toMatchObject({ from: 1, to: 1 });
    expect(labelOf("4~6단 짧은뜨기 36코")).toMatchObject({ from: 4, to: 6 });
    expect(labelOf("7단~10단: 짧은뜨기 36코")).toMatchObject({ from: 7, to: 10 });
    expect(labelOf("Rnd 3: *sc, inc* x6 (18)")).toMatchObject({ from: 3, to: 3, rest: "*sc, inc* x6 (18)" });
    expect(labelOf("Row 2-4: sc across")).toMatchObject({ from: 2, to: 4 });
    expect(labelOf("준비물: 면사 2볼")).toBeNull();
  });
});

describe("into the Korean notation, counted", () => {
  it("keeps a row already in the Korean notation", () => {
    const k = toKorean("사슬 1(*) - [짧은뜨기 1코 - 한 코에 짧은뜨기 2코] 6회 반복 - (*)빼뜨기 (18코)");
    expect(k.written).toBe(18);
    expect(countRow(k.text)).toBe(18);
  });
  it("turns US terms into the Korean notation", () => {
    const k = toKorean("*sc, inc* x6 (18)");
    expect(k.text).toBe("[짧은뜨기 - 한 코에 짧은뜨기 2코] 6회 반복 (18코)");
    expect(countRow(k.text)).toBe(18);
    expect(toKorean("6 sc in magic ring (6)").text).toContain("짧은뜨기 6코");
  });
  it("reads a comma row's repeat", () => {
    const k = toKorean("(짧은뜨기 2, 한 코에 짧은뜨기 2) × 6 (24코)");
    expect(k.text).toContain("6회 반복");
    expect(countRow(k.text)).toBe(24);
  });
  it("marks a row whose sum differs, keeping what is written", () => {
    const p = readPattern([["1단: 매직링에 짧은뜨기 6코 (6코)", "2단: [한 코에 짧은뜨기 2코] 6회 반복 (12코)", "3단: [짧은뜨기 1코 - 한 코에 짧은뜨기 2코] 6회 반복 (19코)"]]);
    expect(p.rows.map(r => r.written)).toEqual([6, 12, 19]);
    expect(p.rows.map(r => r.counted)).toEqual([6, 12, 18]);
    expect(p.rows.map(differs)).toEqual([false, false, true]);
    expect(p.round).toBe(true);
    expect(chartOf(p)).toBeNull(); // rounds: no chart
  });
});

describe("the page's lines", () => {
  it("joins pieces on one baseline and a row going on to the next line", () => {
    const lines = linesOf([
      { str: "2단:", transform: [10, 0, 0, 10, 20, 700] }, { str: "짧은뜨기 3코 -", transform: [10, 0, 0, 10, 60, 700] },
      { str: "한 코에 짧은뜨기 2코 (5코)", transform: [10, 0, 0, 10, 20, 686] },
      { str: "1단: 짧은뜨기 4코 (4코)", transform: [10, 0, 0, 10, 20, 720] },
    ]);
    expect(lines).toEqual(["1단: 짧은뜨기 4코 (4코)", "2단: 짧은뜨기 3코 -", "한 코에 짧은뜨기 2코 (5코)"]);
    const rows = findRows([lines]);
    expect(rows).toHaveLength(2);
    expect(rows[1].source).toBe("2단: 짧은뜨기 3코 - 한 코에 짧은뜨기 2코 (5코)");
  });
});

describe("a flat piece's chart", () => {
  it("draws rows worked back and forth on the starting chain", () => {
    const p = readPattern([["기초사슬 12코로 시작합니다.", "1단: 사슬 1, 짧은뜨기 12", "2단: 사슬 3, 한길긴뜨기 12"]]);
    expect(p.base).toBe(12); expect(p.round).toBe(false);
    const c = chartOf(p);
    expect(c).not.toBeNull();
    expect(c!.st.length).toBeGreaterThanOrEqual(20);
  });
});

describe("a photo's rows from the model", () => {
  it("keeps whole rows and drops the broken ones", async () => {
    const { readAiRows } = await import("@/lib/importRead");
    const r = readAiRows({ start: "매직링", rows: [{ label: "1단", text: "짧은뜨기 6코 (6코)" }, { label: "Rnd 2", text: "inc x6 (12)" }, { label: "", text: "x" }, { text: 3 }, null] });
    expect(r.lines).toEqual(["매직링", "1단: 짧은뜨기 6코 (6코)", "Rnd 2: inc x6 (12)"]);
    const p = readPattern([r.lines], "ai");
    expect(p.rows.map(q => [q.written, q.counted])).toEqual([[6, 6], [12, 12]]);
    expect(readAiRows("nonsense")).toEqual({ lines: [], chartOnly: false });
  });
});

describe("two-digit counts", () => {
  it("keeps 18 whole", () => {
    const k = toKorean("짧은뜨기 18코 (18코)");
    expect(k.text).toBe("짧은뜨기 18코 (18코)");
    expect(countRow(k.text)).toBe(18);
    expect(toKorean("sc 18 (18)").text).toBe("짧은뜨기 18코 (18코)");
  });
});

describe("round chart and 3D from the pattern's own counts", async () => {
  const m = await import("@/lib/importRead");
  const cup = m.readPattern([["코바늘 4mm", "1단: 매직링에 짧은뜨기 6코 (6코)", "2단: [한 코에 짧은뜨기 2코] 6회 반복 (12코)", "3단: [짧은뜨기 1코 - 한 코에 짧은뜨기 2코] 6회 반복 (18코)", "4~6단: 짧은뜨기 18코 (18코)"]]);
  it("expands ranges and finds the bottom", () => {
    const cs = m.coursesOf(cup)!;
    expect(cs.map(c => c.n)).toEqual([6, 12, 18, 18, 18, 18]);
    expect(m.flatOf(cs)).toBe(3);
    expect(cup.hookMm).toBe(4);
  });
  it("hands the bottom's rounds to the round chart", () => {
    const r = m.roundChartPlan(cup)!;
    expect(r.shape).toBe("circle"); expect(r.rest).toBe(3);
    expect(r.plan.rows.map(x => [x.n, x.inc])).toEqual([[6, 0], [12, 6], [18, 6]]);
  });
  it("gives the 3D a round piece with the same counts", () => {
    const y = m.yarnShapeOf(cup)!;
    expect(y.shape).toEqual({ kind: "round", counts: [6, 12, 18, 18, 18, 18], flat: 3 });
    expect(y.hookMm).toBe(4);
  });
  it("gives a flat piece its chart, an oval its chain", () => {
    const flat = m.readPattern([["기초사슬 12코로 시작합니다.", "1단: 사슬 1, 짧은뜨기 12 (12코)", "2단: 사슬 3, 한길긴뜨기 12 (12코)"]]);
    expect(m.yarnShapeOf(flat)!.shape.kind).toBe("chart");
    expect(m.roundChartPlan(flat)).toBeNull();
    const oval = m.readPattern([["사슬 10코로 시작해 원형으로 뜹니다.", "1단: 짧은뜨기 22코 (22코)", "2단: 짧은뜨기 28코 (28코)", "3단: 짧은뜨기 28코 (28코)"]]);
    expect(m.yarnShapeOf(oval)!.shape).toEqual({ kind: "oval", chain: 10, bottom: [22, 28], body: [28] });
  });
});
