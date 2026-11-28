import { describe, expect, it } from "vitest";
import { plan, type PlanInput } from "@/lib/pattern";
import { PROTOS, protoDraft } from "@/lib/prototypes";
import { readSpec, specToDraft } from "@/lib/sketchShape";
import { DEFAULT_DRAFT } from "@/lib/types";

// 납작 파우치 (Kim: 맨 처음 사슬에 다음 단을 빙 두르면 납작한 통형 파우치): the chain worked round both its sides, the
// body straight up from it - and a photo of a flat pouch read as that one, not as a box or an oval bottom.
const spec = (o: Record<string, unknown>) => readSpec({ kind: "pouch", bottom: "rect", widthCm: 20, depthCm: 0, heightCm: 13, body: "straight", flap: "none", handles: 0, button: false, summary: "", ...o })!;

describe("the flat pouch", () => {
  it("starts from a chain worked round both its sides, then goes straight up", () => {
    const d = protoDraft(DEFAULT_DRAFT, PROTOS.find(p => p.id === "flatpouch")!);
    expect(d.gusset).toBe("flat");
    const pp = plan(d as unknown as PlanInput), bottom = pp.rows.filter(r => r.part === "bottom");
    expect(bottom).toHaveLength(1);
    expect(bottom[0].how).toMatch(/^사슬 \d+코, 둘째 코부터 짧은뜨기 \d+코 · 끝 코에 3코 · 반대편/);
    const body = pp.rows.filter(r => r.part === "body");
    expect(body.length).toBeGreaterThan(5);
    expect(body.every(r => r.n === bottom[0].n)).toBe(true);
  });

  it("a photo read as flat becomes it", () => {
    const d = specToDraft(DEFAULT_DRAFT, spec({ flat: true, rounded: true, profile: [.8, .95, 1, 1, .9] }));
    expect(d.item).toBe("pouch");
    expect(d.gusset).toBe("flat");
    expect(d.shape).toBe("rect");
    expect(d.profile).toBeUndefined();
    expect(d.a).toBe(20);
  });

  it("a pouch about as thin as a chain is flat even when the reader left flat out", () => {
    expect(specToDraft(DEFAULT_DRAFT, spec({ depthCm: 1.5 })).gusset).toBe("flat");
  });

  it("a box pouch stays a box, and a flat draft read again as a box loses its flatness", () => {
    const d = specToDraft({ ...DEFAULT_DRAFT, gusset: "flat" }, spec({ depthCm: 7 }));
    expect(d.gusset).toBeUndefined();
    expect(d.b).toBe(7);
  });
});
