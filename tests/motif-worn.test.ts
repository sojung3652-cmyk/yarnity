import { describe, expect, it } from "vitest";
import { plan, type PlanInput } from "@/lib/pattern";
import { PROTOS, protoDraft } from "@/lib/prototypes";
import { DEFAULT_DRAFT } from "@/lib/types";
import { across, blankMotif, frontOf, placeMotif, type Motif } from "@/lib/motif";
import { toYarnPattern } from "@/src/features/yarn3d/fromPattern";
import { engineInput } from "@/components/newbook/NewBook";

// 칸으로 그리기 on worn pieces (Kim: 모자·옷처럼 입는 형태도 3D에 색이): the form's courses take the placed colours
type Src = Parameters<typeof toYarnPattern>[0];
const starter = (item: string): PlanInput => {
  const pr = PROTOS.find(p => protoDraft({ ...DEFAULT_DRAFT }, p).item === item)!;
  return engineInput(protoDraft({ ...DEFAULT_DRAFT, hook: "5호", weight: "medium", yarnMode: "mm", yarnMm: 3 }, pr)) as PlanInput;
};
const stripes = (g: { w: number; h: number }, part = "all"): Motif => {
  const m = blankMotif("#EFE6D4", g); m.palette.push({ hex: "#C9A45C", name: "골드" });
  for (let c = 0; c < m.W; c++) m.cells[c] = 1; // row 1 rose all along
  return { ...m, rep: [0, 0, 4, 2], part };
};

describe("worn pieces", () => {
  for (const item of ["buckethat", "bonnet", "balaclava", "bigsocks"]) it(`${item}: its 3D courses carry the colours`, () => {
    const p0 = starter(item), pp0 = plan(p0), m = stripes(pp0.g), p = { ...p0, motif: m }, pp = plan(p), y = toYarnPattern(p as Src, pp)!;
    expect(y.shape.kind).toBe("form");
    if (y.shape.kind !== "form") return;
    const off = y.colors.length - m.palette.length;
    expect(y.colors.slice(off)).toEqual(m.palette.map(c => c.hex));
    const coloured = y.shape.courses.filter(c => c.cols?.some(v => v === off + 1));
    expect(coloured.length).toBeGreaterThan(0);
  });
  it("once: a worn piece's front is half way round from the join at the back, a bag's a quarter", () => {
    expect(frontOf("buckethat")).toBe(.5); expect(frontOf("minibag")).toBe(.25);
    expect(across(40, 4, "once", true, .5).x0).toBe(18);
    const p = starter("buckethat"), pp = plan(p), m = { ...stripes(pp.g), across: "once" as const, up: "once" as const };
    const placed = placeMotif(m, pp, "buckethat"), ri = placed.span.find(i => placed.rows[i]?.includes(1))!, row = placed.rows[ri]!, n = row.length;
    const first = row.indexOf(1); expect(Math.abs(first + 2 - n / 2)).toBeLessThanOrEqual(1);
  });
});
