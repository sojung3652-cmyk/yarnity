import { describe, expect, it } from "vitest";
import { ENGINE, engineDims, ITEM, type ItemId } from "@/lib/items";
import { withKorean } from "@/lib/koreanNotation";
import { plan, withChains, type PlanInput } from "@/lib/pattern";
import { STITCH_PATTERNS, chartNameOf } from "@/lib/stitchPatterns";
import { readKorean } from "@/lib/stitchGrammar";
import { toYarnPattern } from "@/src/features/yarn3d/fromPattern";

// Kim (11/28): 무늬의 단별 도안 글도 3D에 맞게 - the picked pattern written into every row its 3D draws it on: each such row
// reads back to its own count, and (where the 3D's rounds are the plan's rounds one for one) works the very stitches
// the 3D draws.
const pieceOf = (id: ItemId): PlanInput => {
  const it = ITEM[id], d = { ...it.defaults, item: id, hook: "5호", weight: "medium", color: "#F3DE98", shape: it.defaults.shape ?? "rect", a: it.defaults.a, b: it.defaults.b ?? it.defaults.a, h: it.defaults.h ?? 10, handle: it.defaults.handle ?? "none", circ: it.defaults.circ ?? 56, depth: it.defaults.depth ?? 20 };
  return { ...d, ...engineDims(it, d), object: ENGINE[it.kind] } as PlanInput;
};
const drawn = STITCH_PATTERNS.filter(p => p.needle === "crochet" && p.draw && !p.draw.startsWith("st:"));
const withPick = (base: PlanInput, pk: (typeof drawn)[number]) => { const [k, v] = pk.draw!.split(":"); return { ...base, pattern: pk.id, ...(k === "ch" ? { crochetChart: v } : {}), chartName: chartNameOf(pk.id, "crochet") } as PlanInput; };

describe("무늬 in the words of every crocheted item", () => {
  for (const id of ["coaster", "placemat", "basket", "minibag", "dishcloth", "neckwarmer", "beanie", "buckethat", "kerchief", "bonnet"] as ItemId[]) it(id, () => {
    let patterned = 0;
    for (const pk of drawn) {
      const p = withPick(pieceOf(id), pk), raw = plan(p), ko = withKorean(raw, p), plain = withChains(raw);
      raw.rows.forEach((r, i) => {
        if (!r.pt) return;
        patterned++;
        const where = `${id} ${pk.ko}\n${ko.rows[i].how}`, read = readKorean(/^\d+단$/.test(r.label) ? `${r.label} ${ko.rows[i].how}` : ko.rows[i].how);
        expect(read, where).not.toBeNull();
        expect(read!.total?.n, where).toBe(r.n);
        expect(read!.stitches + read!.chains, where).toBe(r.n);
        expect(plain.rows[i].how, where).toContain(`(총 ${r.n}코)`);
        expect(r.pt.length, where).toBe(r.n);
      });
    }
    expect(patterned, id).toBeGreaterThan(0);
  }, 120_000);
});

describe("the words work the stitches the 3D draws", () => {
  // (a coaster's bottom and a tube: the 3D's rounds are the plan's rounds, one for one)
  for (const id of ["coaster", "neckwarmer"] as ItemId[]) it(id, () => {
    for (const pk of drawn) {
      const p = withPick(pieceOf(id), pk), pp = plan(p), y = toYarnPattern(p as never, pp)!, wl = y.wall!;
      expect(wl, pk.ko).toBeTruthy();
      pp.rows.filter(r => r.pt).forEach((r, k) => r.pt!.forEach((t, i) => expect(t, `${pk.ko} ${r.label} ${i}`).toBe(wl.t[k % wl.H][i % wl.W])));
    }
  }, 120_000);
});
