// 끈 조이기 (Kim, 11/30): an opening closed by a cord - the channel it runs in, the cord's own length, how it is made
// and how much yarn it takes. One place for the numbers: the pattern's words (lib/pattern, lib/knitwear), 지금 조립된 것,
// the 3D (engine) and the yarn (lib/yarnUse) all read them here.
// A work saved before this has closure "drawstring" and no `ds`: its eyelet round and chain cord stay as they were.
import type { Gauge, PlanInput, Row } from "./pattern";

export type CordKind = "chain" | "shrimp" | "icord" | "twist" | "braid" | "ribbon";
export type CordEnd = "knot" | "ball" | "tassel" | "none";
export interface Drawstring {
  /** 조임: 0 활짝 .. 1 꽉 (the 3D only: no stitch moves) */
  tight: number;
  /** 끈 통로: 접어서 꿰매기 / 끈 구멍 단 */
  casing: "fold" | "eyelet";
  /** 양쪽 2개 / 한쪽 1개 */
  cords: 1 | 2;
  cord: CordKind;
  /** 사슬끈 두 겹: slip stitches back along it */
  double?: boolean;
  /** an i-cord's stitches */
  sts?: 3 | 4;
  /** its own colour; none: the yarn's, whatever that becomes */
  color?: string | null;
  end: CordEnd;
}
export const dsDefault = (knit: boolean): Drawstring => ({ tight: .7, casing: "fold", cords: 2, cord: knit ? "icord" : "chain", end: "knot" });
export const CORD_KO: Record<CordKind, string> = { chain: "사슬끈", shrimp: "새우뜨기 끈", icord: "아이코드", twist: "꼰끈", braid: "땋은 끈", ribbon: "리본·시판 끈" };
export const CORD_NOTE: Record<CordKind, string> = {
  chain: "코바늘로 뜹니다. 가늘고 납작합니다.", shrimp: "코바늘로 뜹니다. 둥글고 단단합니다.", icord: "대바늘로 뜹니다. 둥근 관 모양입니다.",
  twist: "뜨지 않고 실을 꼬아 만듭니다.", braid: "뜨지 않고 세 가닥을 땋습니다.", ribbon: "산 끈을 그대로 씁니다. 실 사용량에 넣지 않습니다.",
};
export const END_KO: Record<CordEnd, string> = { knot: "매듭", ball: "방울", tassel: "술", none: "없음" };
export const CASING_KO = { fold: "접어서 꿰매기", eyelet: "끈 구멍 단" } as const;
export const tightText = (t: number) => (t < .12 ? "활짝" : t < .4 ? "조금" : t < .68 ? "반쯤" : t < .9 ? "꽤" : "꽉");

const rnd = (x: number) => Math.round(+x.toFixed(6));
const fmt = (n: number, d = 1) => (Math.round(n * 10 ** d) / 10 ** d).toString();
const LEVEL: Record<string, number> = { thin: 2, medium: 3, thick: 5 };
/** what is added to twice the opening's round for a cord (cm), and left unsewn at a side for it to come out */
export const CORD_PLUS = 20, SLIT = 1.5;
type Src = Pick<PlanInput, "shape" | "a" | "b" | "gusset" | "item"> & { yarnMm?: number | null; weight?: string };

/** the settings in use (null: no drawstring, or a work from before it had any) */
export const dsOf = (p: { closure?: string | null; ds?: Drawstring | null; object?: string; item?: string; build?: unknown; free?: unknown; paint?: unknown }): Drawstring | null =>
  p.closure === "drawstring" && p.ds && p.object === "bag" && p.item !== "backpack" && !p.build && !p.free && !p.paint ? p.ds : null;
export const isFlatBag = (p: Pick<PlanInput, "gusset" | "item">) => p.item === "knitpouch" || p.gusset === "flat";
/** 입구 둘레 (cm): flat - the width twice; with a bottom - the bottom's round */
export function mouthCm(p: Src): number {
  const a = p.a, b = p.b && p.b > 0 ? p.b : 0;
  if (isFlatBag(p)) return 2 * a;
  if (p.shape === "circle") return Math.PI * a;
  if (p.shape === "oval") return b >= a ? Math.PI * a : 2 * (a - b) + Math.PI * b;
  return 2 * (a + b);
}
/** 끈 길이, one cord (cm) */
export const cordCm = (p: Src) => rnd(mouthCm(p) * 2 + CORD_PLUS);
/** 끈 굵기 (cm): from the yarn (an i-cord: its stitches rolled into a tube) */
export function cordThick(ds: Drawstring, p: Src, g: Gauge): number {
  const y = (p.yarnMm && p.yarnMm > 0 ? p.yarnMm : LEVEL[p.weight ?? ""] ?? 3) / 10;
  switch (ds.cord) {
    case "chain": return y * (ds.double ? 2 : 1.4);
    case "shrimp": return y * 2.6;
    case "icord": return (ds.sts ?? 4) * g.w / Math.PI;
    case "twist": return y * 2;
    case "braid": return y * 2.2;
    default: return .6;
  }
}
/** 끈 통로 폭 c (cm): 끈 굵기 x 3, at least 2, to the next half centimetre (an i-cord in a 3mm yarn: 2.5) */
export const casingCm = (ds: Drawstring, p: Src, g: Gauge) => Math.ceil(+(Math.max(2, 3 * cordThick(ds, p, g)) * 2).toFixed(4)) / 2;

/** 끈 구멍: `u` stitches a repeat (2 of them the hole's in knitting, 3 in crochet with its 한길긴뜨기), `holes` of
 *  them - even, a multiple of 4 for two cords - 2 to 3cm apart, on the count nearest to the round's own */
export function eyelets(N: number, w: number, cords: 1 | 2, knit: boolean): { u: number; holes: number; n: number; delta: number; gap: number } {
  const min = knit ? 2 : 3, m = cords === 2 ? 4 : 2;
  let best: { u: number; holes: number; n: number; delta: number; gap: number } | null = null, cost = Infinity;
  for (let u = min; u <= Math.max(min, Math.ceil(6 / w)); u++) {
    const gap = u * w, out = gap < 2 - 1e-9 ? 2 - gap : gap > 3 + 1e-9 ? gap - 3 : 0;
    for (const k of [Math.floor(N / u / m), Math.ceil(N / u / m)]) {
      if (k < 1) continue;
      const holes = k * m, n = holes * u, c = out * 1000 + Math.abs(n - N) * 10 + Math.abs(gap - 2.5);
      if (c < cost) { cost = c; best = { u, holes, n, delta: n - N, gap }; }
    }
  }
  return best ?? { u: min, holes: m, n: m * min, delta: m * min - N, gap: min * w };
}
/** one cord's yarn (cm), by the engine's own rates (lib/yarnUse): CH a chain, SC a stitch, by the stitch's width */
const SC = 10.4, CH = 2.55;
export function cordMake(ds: Drawstring, p: Src, g: Gauge): { yarnCm: number; how: string; why: string; knitted: boolean } {
  const L = cordCm(p);
  switch (ds.cord) {
    case "chain": {
      const n = rnd(L / (g.w * .85));
      return { yarnCm: n * CH * g.w * (ds.double ? 2 : 1), knitted: true, how: `사슬 ${n}코를 뜹니다 (약 ${L}cm)` + (ds.double ? " · 두 겹이 되게 빼뜨기로 되돌아옵니다" : ""), why: `끈 길이 ${L}cm ÷ 사슬 한 코 ${fmt(g.w * 8.5)}mm = ${n}코` };
    }
    case "shrimp": {
      const n = rnd(L / g.w);
      return { yarnCm: n * SC * g.w, knitted: true, how: `사슬 2코로 시작해, 뒤집으며 옆 고리에 짧은뜨기 1코씩 새우뜨기 ${n}코를 이어 뜹니다 (약 ${L}cm)`, why: `끈 길이 ${L}cm ÷ 한 코 ${fmt(g.w * 10)}mm = ${n}코` };
    }
    case "icord": {
      const s = ds.sts ?? 4, r = rnd(L / g.h);
      return { yarnCm: s * r * SC * g.w, knitted: true, how: `대바늘에 ${s}코를 잡아 겉뜨기만 하고, 바늘 반대쪽으로 밀어 다시 겉뜨기합니다. ${r}단을 떠서 코막음합니다 (약 ${L}cm)`, why: `끈 길이 ${L}cm ÷ 코 높이 ${fmt(g.h * 10)}mm = ${r}단 · ${s}코가 둥근 관이 됩니다` };
    }
    case "twist": return { yarnCm: L * 3 * 2, knitted: false, how: `실을 ${L * 3}cm로 2가닥 잘라 한쪽으로 단단히 꼬고, 반으로 접어 저절로 감기게 합니다 (약 ${L}cm)`, why: `완성 길이 ${L}cm의 약 3배 = ${L * 3}cm × 2가닥` };
    case "braid": { const s = Math.round(L * 1.3); return { yarnCm: s * 3, knitted: false, how: `실을 ${s}cm로 3가닥 잘라 세 가닥으로 땋습니다 (약 ${L}cm)`, why: `완성 길이 ${L}cm × 약 1.3 = ${s}cm × 3가닥` }; }
    default: return { yarnCm: 0, knitted: false, how: `리본이나 시판 끈을 ${L}cm로 자릅니다`, why: "산 끈이므로 실 사용량에 넣지 않습니다" };
  }
}
export const ENDS: Record<CordEnd, string> = { knot: " · 끝을 매듭지어 풀리지 않게 합니다", ball: " · 끝에 방울을 답니다", tassel: " · 끝에 술을 답니다", none: "" };

/** the rows of the channel and the cord, after a body of `N` stitches a round. `pre`: the count an eyelet round moves
 *  to - the body's last round is brought to it. Cloth rows are part "rim", the rest steps of their own. */
export function dsRows(ds: Drawstring, p: Src, g: Gauge, N: number, knit: boolean): { cloth: Row[]; steps: Row[]; n: number } {
  const c = casingCm(ds, p, g), L = cordCm(p), mouth = mouthCm(p), K = knit ? "겉뜨기" : "짧은뜨기", two = ds.cords === 2, cloth: Row[] = [], steps: Row[] = [];
  const row = (k: NonNullable<Row["ds"]>["k"], label: string, n: number, how: string, why: string, more: Partial<Row> = {}) => ({ part: "rim", n, inc: 0, own: true, label, how, why, ds: { k }, ...more } as Row);
  const step = (label: string, how: string, why: string, k: NonNullable<Row["ds"]>["k"], more: Partial<Row> = {}) => ({ part: "finish", n: 0, inc: 0, own: true, label, how, why, ds: { k }, ...more } as Row);
  let n = N;
  if (ds.casing === "fold") {
    const R = Math.max(2, rnd(c / g.h)), slit = Math.max(1, rnd(SLIT / g.w));
    cloth.push(row("fold", "접는 선", N, knit ? `모두 안뜨기 ${N}코` : `뒷고리만 주워 짧은뜨기 ${N}코`, knit ? "안뜨기 한 단이 접히는 선이 됩니다" : "뒷고리 이랑 한 단이 접히는 선이 됩니다"));
    for (let i = 0; i < R; i++) cloth.push(row("case", `끈 통로 ${i + 1}단`, N, `${K} ${N}코`, i === 0 ? `통로 폭 ${fmt(c)}cm(끈 굵기 ${fmt(cordThick(ds, p, g))}cm × 3, 최소 2cm) ÷ 코 높이 ${fmt(g.h * 10)}mm = ${R}단` : `${N}코 그대로`));
    steps.push(step("통로 꿰매기", `접는 선에서 안쪽으로 접어, 몸통 안면의 같은 단에 한 코씩 느슨하게 꿰맵니다. ${two ? `양쪽 옆선 자리에 ${SLIT}cm(약 ${slit}코)씩` : `한쪽 옆선 자리에 ${SLIT}cm(약 ${slit}코)를`} 꿰매지 않고 남깁니다`,
      "남긴 자리로 끈이 나옵니다 · 꿰맨 실이 겉에서 보이지 않게 합니다", "sew"));
  } else {
    const E = eyelets(N, g.w, ds.cords, knit); n = E.n;
    if (E.delta) cloth.push(row("even", "구멍 단 준비", n, `${K} ${n}코 (${E.delta > 0 ? `늘림 ${E.delta}코` : `줄임 ${-E.delta}코`}를 고르게 나눠서)`, `구멍이 맞도록 ${N}코에서 ${Math.abs(E.delta)}코를 ${E.delta > 0 ? "늘려" : "줄여"} ${n}코로 바꿨습니다`, { inc: E.delta }));
    const plain = E.u - (knit ? 2 : 2);
    cloth.push(row("eyelet", "끈 구멍 단", n, knit ? `(바늘비우기 1, 2코 모아뜨기 1${plain ? `, 겉뜨기 ${plain}` : ""}) × ${E.holes}` : `(사슬 2, 2코 건너뛰고 한길긴뜨기 ${plain}) × ${E.holes}`,
      `구멍 ${E.holes}개(${two ? "끈 2개라 4의 배수" : "짝수"}) · 간격 ${fmt(E.gap)}cm · ${n} ÷ ${E.holes} = ${E.u}코` + (E.delta ? ` · 코 수가 맞지 않아 ${Math.abs(E.delta)}코를 ${E.delta > 0 ? "늘렸습니다" : "줄였습니다"}` : ""), { eyeletU: E.u }));
    for (let i = 0; i < 2; i++) cloth.push(row("top", i ? "입구 마무리" : "입구 단", n, knit ? (i ? `느슨하게 코막음 ${n}코` : `모두 안뜨기 ${n}코`) : (i ? `빼뜨기 ${n}코로 마무리` : `짧은뜨기 ${n}코`), i ? "입구가 늘어나지 않게 합니다" : knit ? "안뜨기 한 단이 가장자리 말림을 줄입니다" : "구멍 단 위를 단단하게 합니다"));
  }
  const M = cordMake(ds, p, g), many = two ? " 2개" : "";
  for (let i = 0; i < ds.cords; i++) steps.push(step(`${CORD_KO[ds.cord]}${two ? ` ${i + 1}` : ""}`, M.how + ENDS[ds.end], i ? "첫 번째 끈과 똑같이 만듭니다" : `끈 길이 = 입구 둘레 ${fmt(mouth)}cm × 2 + ${CORD_PLUS}cm = ${L}cm${many} · ${M.why}`, "cord", { cordYarn: M.yarnCm }));
  const at = ds.casing === "fold" ? "꿰매지 않은 자리로" : "옆선의 구멍으로";
  steps.push(step("끈 끼우기", two ? `끈 하나는 오른쪽 ${at}, 다른 하나는 왼쪽 ${at} 서로 반대쪽에서 넣어, 각각 입구를 한 바퀴 돌린 뒤 넣은 쪽으로 빼냅니다` : `한쪽 ${at} 넣어 입구를 한 바퀴 돌린 뒤 넣은 쪽으로 빼냅니다`,
    two ? "양옆으로 당기면 입구가 닫힙니다" : "끈을 당기면 입구가 닫힙니다", "thread"));
  return { cloth, steps, n };
}
/** the cord's yarn, every cord (m), as it is added to the whole (10% margin as the rest) */
export const cordYarnM = (ds: Drawstring, p: Src, g: Gauge) => cordMake(ds, p, g).yarnCm * ds.cords / 100 * 1.1;
/** 지금 조립된 것: the opening in one line */
export const dsLine = (ds: Drawstring, p: Src, g?: Gauge) =>
  `끈 조이기 · ${CASING_KO[ds.casing]}${ds.casing === "fold" && g ? ` (통로 ${fmt(casingCm(ds, p, g))}cm)` : ""} · ${CORD_KO[ds.cord]} ${cordCm(p)}cm × ${ds.cords}개`;

// ---------------------------------------------------------------- 3D: the gathered opening
/** how much of its width the opening keeps, and how many pleats stand round it */
export const mouthKeep = (tight: number) => 1 - .6 * Math.min(1, Math.max(0, tight));
export const pleatsOf = (mouth: number) => Math.max(10, Math.round(mouth / 2.1));
/** the height a cord runs at: the channel's middle, under the top (cm) */
export const cordY = (ds: Drawstring, p: Src, g: Gauge, top: number) => top - (ds.casing === "fold" ? casingCm(ds, p, g) / 2 : 2 * g.h);
const smooth = (x: number) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };
/** at a height (0 bottom .. 1 top): the share of the width kept, and how far the pleats stand (0 .. 1) */
export function gatherAt(t: number, tight: number, shoulder: number): { keep: number; pleat: number } {
  const s = smooth((t - (1 - shoulder)) / (shoulder * .75));
  return { keep: 1 - (1 - mouthKeep(tight)) * s, pleat: s * s * Math.sqrt(Math.min(1, Math.max(0, tight))) };
}
