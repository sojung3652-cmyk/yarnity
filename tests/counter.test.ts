import { describe, expect, it } from "vitest";
import { stitchStep } from "@/lib/counter";
import { plan } from "@/lib/pattern";

// 단 세기 (Kim): "코 +k" adds the row's repeat; no repeat, one stitch
describe("stitchStep", () => {
  it("a bracket repeated: its stitches", () => {
    expect(stitchStep({ n: 24, how: "기둥사슬 1, (짧은뜨기 2, 늘림 1) × 6, 첫 코에 빼뜨기" })).toBe(4);
    expect(stitchStep({ n: 36, how: "사슬 3(*) - [다음 코에 한길긴뜨기 2코 - 한길긴뜨기 1코] 12회 반복 - (*)빼뜨기 (36코)" })).toBe(3);
  });
  it("a stitch pattern's round: its repeat", () => expect(stitchStep({ n: 60, how: "무늬대로", wall: { reps: 10 } })).toBe(6));
  it("no repeat, or one that does not divide: one stitch", () => {
    expect(stitchStep({ n: 90, how: "기둥사슬 1, 늘림 없이 짧은뜨기 90코, 첫 코에 빼뜨기" })).toBe(1);
    expect(stitchStep({ n: 31, how: "(짧은뜨기 4, 늘림 1) × 6, 짧은뜨기 1" })).toBe(1);
  });
  it("every row of a plan gives a step that divides it", () => {
    const pp = plan({ shape: "circle", a: 15, h: 15, hook: "5호", weight: "medium", object: "bag", handle: "short", measuredH: null });
    for (const r of pp.rows) { const k = stitchStep(r); expect(k).toBeGreaterThanOrEqual(1); if (r.n > 0) expect(Math.round(r.n) % k).toBe(0); }
  });
});

// the rows a work is counted in are the rows it shows (a handle written as the 3D draws it - withHandleStyle):
// 따라 뜨기's 한 단 끝, a work's progress and its 완성 all stop at the same last row
import { shownPlan } from "@/lib/knit";
import { statusOf } from "@/lib/status";
import { whereOf } from "@/components/BookCover";
describe("a work's rows, everywhere", () => {
  const p = { id: "x", name: "", item: "minibag", object: "bag", shape: "circle", a: 18, b: 10, h: 15, hook: "5호", weight: "medium", handle: "short", measuredH: null, current: 50, created: 0 } as never;
  it("progress and 완성 count the shown rows", () => {
    const total = shownPlan(p).rows.length;
    expect(whereOf(p).total).toBe(total);
    expect(statusOf(p)).toBe(50 >= total ? "done" : "knitting");
    expect(statusOf({ ...(p as object), current: total } as never)).toBe("done");
  });
});
