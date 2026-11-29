import { describe, expect, it } from "vitest";
import { madeHandle, plan, withHandleStyle, type PlanInput } from "@/lib/pattern";
import { shownPlan } from "@/lib/knit";
import { edgeRows } from "@/lib/structure";
import { yarnUse } from "@/lib/yarnUse";

// A handle made apart is written as the 3D draws it (Kim: 손잡이 모양과 너비가 도안 글과 뜨개 도우미에도)
const bag: PlanInput = { shape: "circle", a: 18, b: 10, h: 15, hook: "5호", weight: "medium", object: "bag", handle: "short", measuredH: null };
const g = plan(bag).g;
const stitched = (rows: ReturnType<typeof madeHandle>) => rows.filter(r => r.made && !r.made.chain && r.n > 0 && !r.made.slip);

describe("a handle made apart, as the 3D makes it", () => {
  it("flat-rows: a chain as wide as the handle, then a row a row-height to its length", () => {
    const rows = madeHandle({ ...bag, handleStyle: "flat-rows", handleWcm: 3, handleCm: 30 } as never, g, 30, 90), body = stitched(rows);
    expect(rows[0].made?.chain).toBe(true);
    expect(rows[0].n).toBe(Math.round(3 / g.w));
    expect(body.length).toBe(Math.round(30 / g.h));
    expect(body.every(r => r.n === rows[0].n)).toBe(true);
    expect(body.at(-1)!.made?.last).toBe(true);
  });
  it("flat-chain: a chain as long as the handle, rows to its width", () => {
    const rows = madeHandle({ ...bag, handleStyle: "flat-chain", handleWcm: 3 } as never, g, 25, 90), body = stitched(rows);
    expect(rows[0].n).toBe(Math.round(25 / g.w));
    expect(body.length).toBe(Math.round(3 / g.h));
  });
  it("tube: as wide as its round, then the long edges joined in slip stitches", () => {
    const rows = madeHandle({ ...bag, handle: "long", handleStyle: "tube", handleWcm: 2 } as never, g, 90, 90), body = stitched(rows);
    expect(body.length).toBe(Math.round(Math.PI * 2 / g.h));
    const join = rows.find(r => r.made?.slip)!;
    expect(join.n).toBe(rows[0].n);
    expect(rows.some(r => r.made?.last)).toBe(false); // no edging round a tube
  });
  it("two short handles: one written, the other the same; one long strap from side to side", () => {
    const two = madeHandle({ ...bag, handleStyle: "flat-rows" } as never, g, 25, 90), one = madeHandle({ ...bag, handle: "long", handleStyle: "flat-rows" } as never, g, 90, 90);
    expect(two.some(r => r.how === "같은 방법으로 손잡이를 하나 더 뜹니다")).toBe(true);
    expect(two.every(r => r.made?.times === 2)).toBe(true);
    expect(one.some(r => r.how.includes("하나 더"))).toBe(false);
    expect(one.at(-1)!.how).toContain("양 옆선");
  });
  it("no style picked: plan() keeps the prototype's strap; the shown pattern takes the 3D's flat one", () => {
    expect(plan(bag).rows.filter(r => r.part === "handle").map(r => r.how)[0]).toMatch(/짧은뜨기로 되돌아 뜨고 양쪽에 연결$/);
    expect(withHandleStyle(bag).handleStyle).toBe("flat-rows");
    expect(shownPlan(bag).rows.some(r => r.made?.k === "flat-rows")).toBe(true);
    expect(withHandleStyle({ ...bag, item: "backpack" }).handleStyle).toBeUndefined();
    expect(withHandleStyle({ ...bag, handle: "none" }).handleStyle).toBeUndefined();
  });
  it("the edging goes round a flat handle after its last row; the yarn counts both handles", () => {
    const p = { ...bag, handleStyle: "flat-rows" as const, handleWcm: 2.5 }, pp = plan(p), out = edgeRows(pp, p);
    const last = out.findIndex(r => r.made?.last), ring = out[last + 1];
    expect(ring.border).toBe("loop");
    expect(ring.n).toBe(2 * out[last].n + 2 * Math.max(2, Math.round(stitched(pp.rows).length * pp.g.h / pp.g.w)));
    const one = yarnUse(plan({ ...p, handle: "long", handleCm: 25 }), { weight: "medium" } as never).m, two = yarnUse(pp, { weight: "medium" } as never).m;
    expect(two).toBeGreaterThan(one);
  });
});
