"use client";
// 완성 모양 (Kim: the 3D seen from the front): the work's picture, or - for a work saved without one - its 3D built
// once off the screen, taken from the front and kept (lib/shots). Without WebGL there is none (the drawing stays).
import { useEffect, useState } from "react";
import type { Plan } from "@/lib/pattern";
import { shots } from "@/lib/shots";
import { toYarnPattern, type YarnSource } from "@/src/features/yarn3d/fromPattern";
import type { YarnViewer } from "@/src/features/yarn3d/engine";

// `keep` false (예시 도안): made once while the site is open, never among the reader's own (iyarn.shot.*, 내 작업 보관)
const unkept = new Map<string, string>();

export function useShot(id: string | undefined, src: YarnSource | null | undefined, pp: Plan | null, changed = 0, keep = true) {
  const [shot, setShot] = useState<string | null>(null);
  useEffect(() => {
    if (!id || !src || !pp) { setShot(null); return; }
    // kept, and taken after the work last changed (도안 고치기 takes a new one)
    const have = keep ? shots.get(id, changed) : unkept.get(id); if (have) { setShot(have); return; }
    const pat = toYarnPattern(src, pp); if (!pat) return;
    let gone = false, v: YarnViewer | null = null;
    const c = document.createElement("canvas");
    Object.assign(c.style, { position: "fixed", left: "-10000px", top: "0", width: "560px", height: "480px", pointerEvents: "none" });
    document.body.appendChild(c);
    const done = () => { v?.dispose(); v = null; c.remove(); };
    import("@/src/features/yarn3d/engine").then(async ({ createYarnViewer, hasWebGL }) => {
      if (gone || !hasWebGL()) { done(); return; }
      // the graphics context is asked for first and used a moment later (its first use waits until it is there: 0.1s)
      c.getContext("webgl2", { alpha: true, depth: true, stencil: false, antialias: true, premultipliedAlpha: true, preserveDrawingBuffer: false, powerPreference: "default", failIfMajorPerformanceCaveat: false });
      await new Promise(res => setTimeout(res, 300));
      if (gone) { done(); return; }
      v = createYarnViewer(c, pat, { phone: false, fit: true, onInfo: () => {}, onBuilt: () => {
        // a moment for the yarn to settle and draw, then the picture
        setTimeout(async () => { if (gone || !v) return; let u: string | null = null; try { u = await v.snapshotLater(); } catch { u = gone || !v ? null : v.snapshot(); } if (gone) return; if (u) { if (keep) shots.set(id, u); else unkept.set(id, u); setShot(u); } done(); }, 600);
      } });
      if (!v) done();
    });
    return () => { gone = true; done(); };
  }, [id, changed]); // eslint-disable-line react-hooks/exhaustive-deps
  return shot;
}
