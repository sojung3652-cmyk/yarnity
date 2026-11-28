import { describe, expect, it } from "vitest";
import { ENGINE, engineDims, ITEM, type ItemId } from "@/lib/items";
import { plan, type PlanInput } from "@/lib/pattern";
import { STITCH_PATTERNS, chartNameOf } from "@/lib/stitchPatterns";
import { toYarnPattern } from "@/src/features/yarn3d/fromPattern";

// Kim (11/28): "3D에서 무늬 선택하면 그냥 짧은뜨기로 나오던데" - every crochet stitch pattern the list draws shows in the
// 3D of every crocheted item: a bag's body and a flat piece as before, and now a coaster's rounds, a tube's, and
// a hat or a hood set on the head.
const pieceOf = (id: ItemId): PlanInput => {
  const it = ITEM[id], d = { ...it.defaults, item: id, hook: "5호", weight: "medium", color: "#F3DE98", shape: it.defaults.shape ?? "rect", a: it.defaults.a, b: it.defaults.b ?? it.defaults.a, h: it.defaults.h ?? 10, handle: it.defaults.handle ?? "none", circ: it.defaults.circ ?? 56, depth: it.defaults.depth ?? 20 };
  return { ...d, ...engineDims(it, d), object: ENGINE[it.kind] } as PlanInput;
};
const drawn = STITCH_PATTERNS.filter(p => p.needle === "crochet" && p.draw && !p.draw.startsWith("st:"));

describe("무늬 in the 3D of every crocheted item", () => {
  for (const id of ["coaster", "placemat", "rug", "basket", "minibag", "dishcloth", "neckwarmer", "headband", "beanie", "buckethat", "hoodscarf", "kerchief", "bonnet", "balaclava", "earflap"] as ItemId[]) it(id, () => {
    const base = pieceOf(id), plainShape = JSON.stringify(toYarnPattern(base as never, plan(base))!.shape);
    const missing = drawn.filter(pk => {
      const [k, v] = pk.draw!.split(":"), p = { ...base, pattern: pk.id, ...(k === "ch" ? { crochetChart: v } : {}), chartName: chartNameOf(pk.id, "crochet") };
      const y = toYarnPattern(p as never, plan(p as PlanInput))!;
      return !(y.wall || y.shape.kind === "chart" || JSON.stringify(y.shape) !== plainShape);
    }).map(p => p.ko);
    expect(missing).toEqual([]);
  });
});
