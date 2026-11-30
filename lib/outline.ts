// A drawn body's own shape in space (Kim: the 3D came out a lemon, not the bag I drew). The drawing is the
// answer: at every height the body is as wide as the drawing is there. So the 3D no longer lets the stitches
// settle into whatever their counts give and then bends the result; every round is laid on this surface.
//   prof   the drawn widths from the bottom to the opening (measured from a drawing), any scale
//   a, h   the bottom's width and the body's height in cm (the pattern's own: lib/pattern PlanInput)
//   depth  depth against width at evenly spaced heights
// Rounds are worked along the wall, so a round's place is a share of the wall's length (as lib/pattern counts
// its rows), not of the height.
import { profAt } from "./pattern";

export interface Outline { prof: number[]; a: number; h: number; depth: number[]; bottom: number; rounds: number;
  /** how square a round's section is: 2 an ellipse (the default), more a rounded box (a box pouch's square bottom) */
  sq?: number;
  /** the bottom starts from a chain (a pouch's: the width less the depth long) - its rounds go round that chain and
   *  grow by the same width on every side, not as the same shape made larger */
  chain?: boolean }

/** the wall's curve: [half-width, height] in cm at a share (0-1) of its length */
export function wallCurve(o: Pick<Outline, "prof" | "a" | "h">) {
  const N = 60, R0 = o.a / 2 / o.prof[0], pts: [number, number][] = [];
  for (let i = 0; i <= N; i++) { const t = i / N; pts.push([R0 * profAt(o.prof, t), o.h * t]); }
  const acc = [0]; for (let i = 1; i <= N; i++) acc.push(acc[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return (s: number): [number, number] => {
    const sv = Math.min(1, Math.max(0, s)) * acc[N]; let i = 1; while (i < N && acc[i] < sv) i++;
    const f = (sv - acc[i - 1]) / Math.max(1e-9, acc[i] - acc[i - 1]);
    return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * f, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * f];
  };
}

/** A round's section: half its width and half its depth (cm) and its height, for the round `r` (0 = the first)
 *  of `o.rounds`; the first `o.bottom` rounds lie flat, growing out to the bottom's edge. */
export function roundSection(o: Outline, r: number): { hw: number; hd: number; y: number } {
  const dAt = (t: number) => Math.max(.03, Math.min(1.2, profAt(o.depth.length >= 2 ? o.depth : [.35, .35], t)));
  const wall = wallCurve(o), body = Math.max(1, o.rounds - o.bottom);
  if (r < o.bottom) { const k = (r + 1) / Math.max(1, o.bottom), [hw] = wall(0), hd = hw * dAt(0); return o.chain && hd < hw ? { hw: hw - hd * (1 - k), hd: hd * k, y: 0 } : { hw: hw * k, hd: hd * k, y: 0 }; }
  const s = body <= 1 ? 1 : (r - o.bottom) / (body - 1), [hw, y] = wall(s);
  return { hw, hd: hw * dAt(y / Math.max(1e-9, o.h)), y };
}

/** `n` points evenly spaced round an ellipse (half-axes a along x, b along z), from angle 0, by arc length; `sq`
 *  above 2 squares it into a rounded box (a superellipse) */
export function ellipseRing(a: number, b: number, n: number, sq = 2): [number, number][] {
  // (a squared one walked by its angle from the middle, not by the curve's own parameter: that one leaps across the
  // middle of each long side, and the stitches there came out three times as far apart - a seam down the front)
  const q = Math.max(2, sq), at = (t: number): [number, number] => {
    const c = Math.cos(t), s = Math.sin(t);
    if (q === 2) return [a * c, b * s];
    const r = (Math.abs(c / a) ** q + Math.abs(s / b) ** q) ** (-1 / q); return [r * c, r * s];
  };
  const M = 720, acc = [0]; let [px, pz] = at(0);
  for (let i = 1; i <= M; i++) { const [x, z] = at(i / M * Math.PI * 2); acc.push(acc[i - 1] + Math.hypot(x - px, z - pz)); px = x; pz = z; }
  const out: [number, number][] = []; let j = 0;
  for (let k = 0; k < n; k++) { const want = acc[M] * k / n; while (j < M && acc[j + 1] < want) j++; const f = (want - acc[j]) / Math.max(1e-9, acc[j + 1] - acc[j]); out.push(at((j + f) / M * Math.PI * 2)); }
  return out;
}
