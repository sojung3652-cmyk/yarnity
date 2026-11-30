import { describe, expect, it } from "vitest";
import { casingCm, cordCm, cordMake, cordThick, cordYarnM, dsDefault, eyelets, mouthCm, type CordKind } from "@/lib/drawstring";
import { gauge, plan, type PlanInput } from "@/lib/pattern";
import { PROTOS, protoDraft } from "@/lib/prototypes";
import { DEFAULT_DRAFT, type Draft } from "@/lib/types";
import { toYarnPattern } from "@/src/features/yarn3d/fromPattern";
import { yarnUse } from "@/lib/yarnUse";
import { partLines } from "@/lib/assemble";
import { shownPlan } from "@/lib/knit";

const starter = (id: string, more: Partial<Draft> = {}) => ({ ...protoDraft({ ...DEFAULT_DRAFT, yarnMode: "mm", yarnMm: 3, color: "#F0C1CA" } as Draft, PROTOS.find(p => p.id === id)!), ...more }) as Draft;
const inp = (d: Draft) => d as unknown as PlanInput;
const flat = (more: Partial<Draft> = {}) => starter("flatpouch", { a: 20, h: 20, closure: "drawstring", ds: dsDefault(false), ...more });

describe("끈 조이기: the formulas", () => {
  it("입구 둘레 and 끈 길이: flat = width x 2, a bottom = its round; length = round x 2 + 20", () => {
    expect([mouthCm(flat() as never), cordCm(flat() as never)]).toEqual([40, 100]);
    expect(cordCm(flat({ a: 25 }) as never)).toBe(120);
    expect(mouthCm({ ...starter("bucket"), a: 14 } as never)).toBeCloseTo(Math.PI * 14, 6);
  });
  it("끈 통로 폭: 끈 굵기 x 3, at least 2cm (an i-cord in a 3mm yarn: 2.5cm)", () => {
    const d = starter("knitpouch"), g = gauge(inp(d));
    expect(casingCm(d.ds!, d as never, g)).toBe(2.5);
    for (const cord of ["chain", "shrimp", "icord", "twist", "braid", "ribbon"] as CordKind[]) {
      const ds = { ...d.ds!, cord }, c = casingCm(ds, d as never, g);
      expect(c).toBeGreaterThanOrEqual(2); expect(c).toBeGreaterThanOrEqual(3 * cordThick(ds, d as never, g) - 1e-9);
    }
  });
  it("끈 구멍: even, a multiple of 4 for two cords, 2-3cm apart, whole repeats", () => {
    for (const knit of [true, false]) for (const cords of [1, 2] as const) for (let N = 40; N <= 220; N++) {
      const E = eyelets(N, .57, cords, knit);
      expect(E.holes % (cords === 2 ? 4 : 2)).toBe(0); expect(E.n).toBe(E.holes * E.u); expect(E.delta).toBe(E.n - N);
      expect(E.gap).toBeGreaterThanOrEqual(2 - 1e-9); expect(E.gap).toBeLessThanOrEqual(3 + 1e-9);
    }
  });
});

describe("끈 조이기: the pattern", () => {
  it("접어서 꿰매기: a fold line, the channel, its sewing, the cords, the threading", () => {
    for (const d of [flat(), starter("knitpouch")]) {
      const pp = plan(inp(d)), k = pp.rows.map(r => r.ds?.k).filter(Boolean), c = casingCm(d.ds!, d as never, pp.g);
      expect(k.filter(x => x === "fold").length).toBe(1);
      expect(k.filter(x => x === "case").length).toBe(Math.max(2, Math.round(c / pp.g.h)));
      expect(k.slice(-4)).toEqual(["sew", "cord", "cord", "thread"]);
      expect(pp.rows.find(r => r.ds?.k === "sew")!.how).toContain("1.5cm");
      expect(pp.rows.map(r => r.idx)).toEqual(pp.rows.map((_, i) => i));
    }
    expect(plan(inp(starter("knitpouch"))).rows.find(r => r.ds?.k === "fold")!.how).toContain("안뜨기");
    expect(plan(inp(flat())).rows.find(r => r.ds?.k === "fold")!.how).toContain("뒷고리");
  });
  it("끈 구멍 단: the count moved is said", () => {
    for (const a of [17, 18, 19, 20, 21, 22, 23]) {
      const d = starter("knitpouch", { a, ds: { ...dsDefault(true), casing: "eyelet" } }), pp = plan(inp(d)), e = pp.rows.find(r => r.ds?.k === "eyelet")!, ev = pp.rows.find(r => r.ds?.k === "even");
      const body = pp.rows.filter(r => r.part === "body").pop()!.n;
      expect(!!ev).toBe(e.n !== body); if (ev) expect(ev.why).toContain(`${Math.abs(e.n - body)}코`);
      expect(e.how).toContain("바늘비우기");
    }
    expect(plan(inp(flat({ ds: { ...dsDefault(false), casing: "eyelet" } }))).rows.find(r => r.ds?.k === "eyelet")!.how).toContain("사슬 2, 2코 건너뛰고 한길긴뜨기");
  });
  it("a work from before (no settings) keeps its eyelet round and chain cord", () => {
    const d = flat({ ds: undefined }), pp = plan(inp(d));
    expect(pp.rows.some(r => r.ds)).toBe(false); expect(pp.rows.some(r => r.how.startsWith("끈 구멍 단: (사슬 1"))).toBe(true);
  });
  it("the shown pattern has every step, in 합니다체", () => {
    for (const d of [flat(), starter("knitpouch"), starter("bucket")]) {
      const pp = shownPlan(d as never);
      expect(pp.rows.filter(r => r.ds?.k === "cord").length).toBe(d.ds!.cords);
      for (const r of pp.rows.filter(r => r.ds)) expect(r.how + r.why).not.toMatch(/해요|세요/);
    }
  });
  it("조임 and 끈 색 move no stitch", () => {
    const a = plan(inp(flat())), b = plan(inp(flat({ ds: { ...dsDefault(false), tight: 0, color: "#123456" } })));
    expect(b.rows.map(r => [r.n, r.how])).toEqual(a.rows.map(r => [r.n, r.how]));
  });
});

describe("끈 조이기: the cord", () => {
  it("how it is made changes the words, the thickness and the yarn together", () => {
    const d0 = flat(), g = gauge(inp(d0)), seen = new Map<string, unknown>();
    for (const cord of ["chain", "shrimp", "icord", "twist", "braid", "ribbon"] as CordKind[]) {
      const d = flat({ ds: { ...dsDefault(false), cord } }), pp = plan(inp(d));
      const key = JSON.stringify([pp.rows.find(r => r.ds?.k === "cord")!.how, cordThick(d.ds!, d as never, g), yarnUse(pp, { ...d } as never).m, toYarnPattern(d as never, pp)!.drawstring!.thick]);
      expect([...seen.values()]).not.toContain(key); seen.set(cord, key);
    }
    const use = (cord: CordKind) => yarnUse(plan(inp(flat({ ds: { ...dsDefault(false), cord } }))), { weight: "medium", yarnMm: 3 } as never).m;
    expect(use("chain")).toBeGreaterThan(use("ribbon") - 10); expect(cordYarnM({ ...dsDefault(false), cord: "ribbon" }, d0 as never, g)).toBe(0);
    expect(cordMake({ ...dsDefault(false), cord: "twist" }, d0 as never, g).yarnCm).toBe(600);
    expect(cordMake({ ...dsDefault(false), cord: "braid" }, d0 as never, g).yarnCm).toBe(390);
  });
  it("끈 색: the yarn's own until one is picked", () => {
    const col = (d: Draft) => { const y = toYarnPattern(d as never, plan(inp(d)))!; return y.drawstring!.color ?? y.colors[0]; };
    expect(col(flat({ color: "#AABBCC" }))).toBe("#AABBCC"); expect(col(flat({ color: "#112233" }))).toBe("#112233");
    const own = { ...dsDefault(false), color: "#445566" };
    expect(col(flat({ color: "#AABBCC", ds: own }))).toBe("#445566"); expect(col(flat({ color: "#112233", ds: own }))).toBe("#445566");
  });
});

describe("끈 조이기: 3D and the knit pouch", () => {
  it("대바늘 납작 파우치: 20 x 20, 끈 조이기 (접어서 꿰매기, 양쪽 2개, 아이코드), no label, Kim's picture", () => {
    const p = PROTOS.find(x => x.id === "knitpouch")!, d = starter("knitpouch");
    expect([d.a, d.h, d.closure, d.ds!.casing, d.ds!.cords, d.ds!.cord]).toEqual([20, 20, "drawstring", "fold", 2, "icord"]);
    expect(d.extras?.label).toBeFalsy(); expect(p.pic).toBe("/samples/pouch-drawstring-thumb.png");
    expect(partLines(d).find(([k]) => k === "입구")![1]).toContain("아이코드 100cm × 2개");
  });
  it("the opening's width follows 조임 and the sides stay at the bottom", () => {
    const form = (tight: number) => { const d = starter("knitpouch", { ds: { ...dsDefault(true), tight } }), y = toYarnPattern(d as never, plan(inp(d)))!; return y.shape.kind === "form" ? y.shape.courses.filter(c => !c.ghost) : []; };
    const wide = (c: { p: number[] }) => Math.max(...c.p.filter((_, i) => i % 3 === 0)), open = form(0), half = form(.5), shut = form(1);
    expect(wide(open[open.length - 1])).toBeGreaterThan(wide(half[half.length - 1])); expect(wide(half[half.length - 1])).toBeGreaterThan(wide(shut[shut.length - 1]));
    expect(wide(shut[0])).toBeCloseTo(wide(open[0]), 3);
  });
  it("a channel folded in is not drawn; every bag and pouch starter takes the drawstring", () => {
    const d = flat(), y = toYarnPattern(d as never, plan(inp(d)))!, pp = plan(inp(d));
    expect(y.shape.kind === "rect" && y.shape.body.length).toBe(pp.bodyRows);
    for (const id of ["round", "tote", "bucket", "flatpouch", "boxpouch"]) { const s = starter(id, { closure: "drawstring", flapCm: null, ds: dsDefault(false) }), q = plan(inp(s)); expect(q.rows.some(r => r.ds?.k === "thread"), id).toBe(true); expect(toYarnPattern(s as never, q)!.drawstring, id).toBeTruthy(); }
  });
});
