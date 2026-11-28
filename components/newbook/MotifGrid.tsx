"use client";
// 칸으로 그리기 (Kim's 시안 - 웹): a colour pattern drawn on squared paper over the whole work screen. One square =
// one stitch (짧은뜨기 for crochet, 겉뜨기 for knitting); the squares are as wide and tall as the yarn and hook's
// stitch (lib/pattern gauge), so what is drawn is what the piece shows. Left: the tools; middle: the board (row
// numbers up its left side from the bottom, stitch numbers under it from the right, every fifth stronger; the
// repeat unit in a gold dashed box, the row picked framed); right: PALETTE, REPEAT, WHERE, PREVIEW; under it the
// picked row as it will be worked; top right 되돌리기 and 작품에 입히기. Nothing reaches the draft (and the 3D)
// until 작품에 입히기 - drawing never rebuilds the 3D; the board as drawn is kept (motifEdit) when it is closed.
// The board's sums and placement are lib/motif's, the same the 3D, the words and the chart use.
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Draft } from "@/lib/types";
import type { Plan } from "@/lib/pattern";
import { across, frontOf, blankMotif, boardCounts, fitNote, flipUnit, frontCol, pictureParts, pictureRange, groupSeq, lineCells, MOTIF_H, MOTIF_INKS, MOTIF_W, motifParts, per10, periodOf, pictureDims, placeMotif, repOf, resized, ROLE, shownCells, tileBoard, unitCell, worked, roundPart, type Motif, type MotifColor } from "@/lib/motif";
import { PATTERNS, PICTURES, sampleCells, type Sample } from "@/lib/motifSamples";
import { coasterPlan, isRoundCoaster, type CPt } from "@/lib/coasterShapes";
import { STITCH_PATTERNS } from "@/lib/stitchPatterns";
import { chartFor } from "@/lib/stitchCharts";
import { yarnUse } from "@/lib/yarnUse";
import "./motif.css";

type Patch = (p: Partial<Draft>) => void;
type Tool = "move" | "paint" | "erase" | "line" | "lasso";
const TOOLS: [Tool, string, string, string?][] = [
  ["move", "이동", "M12 3v18M3 12h18M12 3l-2.5 2.5M12 3l2.5 2.5M12 21l-2.5-2.5M12 21l2.5-2.5M3 12l2.5-2.5M3 12l2.5 2.5M21 12l-2.5-2.5M21 12l-2.5 2.5"],
  ["paint", "칠하기", "M4 20c2.5 0 4-1.5 4-3.5S9.5 13 11 13l7-7a2 2 0 0 0-3-3l-7 7c0 1.5-1 3-3.5 3S4 15.5 4 20z", "B"],
  ["erase", "지우기", "M8 20h12M5.5 14.5l7-7a2 2 0 0 1 2.8 0l3.2 3.2a2 2 0 0 1 0 2.8L12 20H9.5l-4-4a1 1 0 0 1 0-1.5z", "E"],
  ["line", "직선", "M5 19 19 5M5 19h.01M19 5h.01"],
  ["lasso", "올가미", "M4 6h4M11 6h3M17 6h3v3M20 12v3M20 18v2h-3M14 20h-3M8 20H4v-3M4 14v-3M4 8V6", "L"],
];
const Ic = ({ d }: { d: string }) => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;
const GOLD = "#B99447", INK = "#5B4B45", LINE5 = "rgba(91,75,69,.42)", LINE1 = "rgba(150,120,90,.18)";

/** square buttons joined in a row (Kim: 네모난 칸 이어 붙인 버튼, 고른 칸은 진한 색) */
function Seg<T extends string>({ label, value, options, onPick }: { label: string; value: T; options: [T, string][]; onPick: (v: T) => void }) {
  return (
    <div className="mg-segrow"><span>{label}</span>
      <div className="mg-seg" role="radiogroup" aria-label={label}>
        {options.map(([v, t]) => <button key={v} type="button" role="radio" aria-checked={value === v} onClick={() => onPick(v)}>{t}</button>)}
      </div>
    </div>
  );
}

/** 배색 charts of the pattern engine (lib/stitchPatterns 배색 family, drawn by lib/stitchCharts) as boards */
function engineBoards(craft: "crochet" | "knit"): { id: string; ko: string; W: number; H: number; cells: number[]; colors: number }[] {
  const out: { id: string; ko: string; W: number; H: number; cells: number[]; colors: number }[] = [];
  for (const p of STITCH_PATTERNS) {
    if (p.fam !== "배색" || p.needle !== craft || !p.draw?.startsWith("cc:")) continue;
    const c = chartFor(p.draw.slice(3)); if (!c) continue;
    const gs = c.st.filter(s => s.g); if (!gs.length) continue;
    const W = Math.max(...gs.map(s => s.g![0])) + 1, H = Math.max(...gs.map(s => s.g![1])) + 1, cells = new Array<number>(W * H).fill(0);
    gs.forEach(s => { cells[s.g![1] * W + s.g![0]] = Math.min(2, s.c ?? 0); });
    const colors = Math.max(...cells) + 1; if (colors < 2) continue;
    out.push({ id: p.id, ko: p.ko, W, H, cells, colors });
  }
  return out;
}

export function MotifGrid({ draft, patch, pp, craft, onClose, phone = false, firstPart }: { draft: Draft; patch: Patch; pp: Plan; craft: "crochet" | "knit"; /** "pick": 무늬 고르기 was pressed */ onClose: (to?: "pick") => void; /** a phone: Kim's 시안 A */ phone?: boolean; /** the part a new board starts on */ firstPart?: string }) {
  const base = draft.color || "#EFE6D4", g = pp.g;
  const [m, setM] = useState<Motif>(() => { const s = draft.motifEdit ?? draft.motif; return s ? { ...s, cw: g.w, ch: g.h } : { ...blankMotif(base, g), ...(firstPart && motifParts(pp, draft.item).some(q => q[0] === firstPart) ? { part: firstPart } : {}) }; });
  const [tool, setTool] = useState<Tool>("paint"), [ink, setInk] = useState(1), [row, setRow] = useState(0);
  const [zoom, setZoom] = useState(1), [pan, setPan] = useState<[number, number]>([0, 0]), [lib, setLib] = useState(false);
  const undo = useRef<Motif[]>([]), redo = useRef<Motif[]>([]), [, bump] = useState(0);
  const cv = useRef<HTMLCanvasElement>(null), box = useRef<HTMLDivElement>(null), pv = useRef<HTMLCanvasElement>(null);
  const work = useRef<Motif | null>(null), drag = useRef<{ from: [number, number]; at: [number, number]; pan?: [number, number]; px?: [number, number] } | null>(null);
  const [size, setSize] = useState<[number, number]>([600, 480]);
  const [sheet, setSheet] = useState(false), [tab, setTab] = useState<"tools" | "color" | "repeat" | "where">("color");
  const cellTxt = craft === "knit" ? "겉뜨기 1코" : "짧은뜨기 1코";

  // every change to the board goes through here: kept for 되돌리기 (60 steps)
  const commit = (next: Motif) => { undo.current.push(m); if (undo.current.length > 60) undo.current.shift(); redo.current = []; setM(next); bump(k => k + 1); };
  const doUndo = () => { const u = undo.current.pop(); if (!u) return; redo.current.push(m); setM(u); bump(k => k + 1); };
  const doRedo = () => { const r = redo.current.pop(); if (!r) return; undo.current.push(m); setM(r); bump(k => k + 1); };

  // the board's place: as big as the middle allows, the squares in the stitch's own proportion
  useEffect(() => {
    const el = box.current; if (!el) return;
    const ro = new ResizeObserver(() => setSize([el.clientWidth, el.clientHeight])); ro.observe(el); setSize([el.clientWidth, el.clientHeight]);
    return () => ro.disconnect();
  }, []);
  // room for the row numbers (left), stitch numbers (under), the unit's label (over)
  const LM = phone ? 24 : 40, BM = phone ? 24 : 34, TM = phone ? 22 : 26, RM = phone ? 6 : 12;
  const aspect = m.ch / m.cw, fit = Math.max(1.5, Math.min((size[0] - LM - RM) / m.W, (size[1] - TM - BM) / (m.H * aspect)));
  const cw = fit * zoom, chh = cw * aspect, bw = cw * m.W, bh = chh * m.H;
  const ox = LM + Math.max(0, (size[0] - LM - RM - bw) / 2) + pan[0], oy = TM + Math.max(0, (size[1] - TM - BM - bh) / (phone ? 1 : 2)) + pan[1]; // (a phone's board sits on the row line under it)
  // board cell (column from the right, row from the bottom) <-> screen
  const X = (c: number) => ox + (m.W - 1 - c) * cw, Y = (r: number) => oy + (m.H - 1 - r) * chh;
  const cellAt = (e: { clientX: number; clientY: number }): [number, number] | null => {
    const rc = cv.current!.getBoundingClientRect(), x = e.clientX - rc.left, y = e.clientY - rc.top;
    if (shapeCells) {
      const G = shapeGeo(), inside = (poly: [number, number][]) => { let c = false; for (let a = 0, b = poly.length - 1; a < poly.length; b = a++) { const [xa, ya] = [G.X(poly[a][0]), G.Y(poly[a][1])], [xb, yb] = [G.X(poly[b][0]), G.Y(poly[b][1])]; if ((ya > y) !== (yb > y) && x < (xb - xa) * (y - ya) / (yb - ya) + xa) c = !c; } return c; };
      for (let q = shapeCells.cells.length - 1; q >= 0; q--) { const c = shapeCells.cells[q]; if (inside(c.poly)) return ringCell(m, c.k, c.i); }
      return null;
    }
    if (ringView) {
      const G = ringGeo(), dx = x - G.cx, dy = y - G.cy, k = Math.floor(Math.hypot(dx, dy) / G.dr - .5); if (k < 0 || k >= G.K) return null;
      const n = Math.round(pp.rows[placed.span[k]].n), a = ((Math.atan2(dy, dx) + Math.PI / 2) / (2 * Math.PI) + 1) % 1;
      return ringCell(m, k, Math.min(n - 1, Math.floor(a * n)));
    }
    const c = m.W - 1 - Math.floor((x - ox) / cw), r = m.H - 1 - Math.floor((y - oy) / chh);
    return c >= 0 && c < m.W && r >= 0 && r < m.H ? [c, r] : null;
  };

  const placed = useMemo(() => placeMotif(m, pp, draft.item), [m, pp, draft.item]);
  const [c0, r0, uw, uh] = repOf(m);
  // (Kim: 원형을 뜨는데 이렇게 나오면 어떡해 - 설정된 편물의 모양을 따라가야지) a part worked in rounds from a magic ring
  // (a round coaster, a shaped one, a round bottom) is drawn as it is: its rounds as rings, each split into its own
  // stitches, coloured as the pattern lands on them; a stitch painted there paints the unit's cell it comes from
  const ringView = m.kind !== "picture" && placed.span.length >= 2 && placed.span.every(i => pp.rows[i].part === "bottom") && /매직링/.test(pp.rows[placed.span[0]].how);
  const ringGeo = () => { const K = placed.span.length, R = Math.max(40, Math.min(size[0] - LM - RM, size[1] - TM - BM) / 2) * zoom, dr = R / (K + .6); return { K, dr, cx: LM + (size[0] - LM - RM) / 2 + pan[0], cy: TM + (size[1] - TM - BM) / 2 + pan[1] }; };
  // (Kim: 하트를 골랐는데 원이 나와 - 이 화면은 무조건 지금 모양과 같아야) a shaped coaster's board is the shape
  // itself: every stitch a cell, from its head back to the round under it, where the 3D draws it
  const shapeCells = useMemo(() => {
    if (!ringView || !isRoundCoaster({ ...draft, object: "coaster" } as never)) return null;
    const cp = coasterPlan({ a: draft.a, coaster: draft.coaster, color: draft.color, crochetStitch: draft.crochetStitch }, pp.g);
    const out: { k: number; i: number; poly: [number, number][] }[] = [];
    const mid = (a: CPt, b: CPt): [number, number] => [(a.x + b.x) / 2, (a.y + b.y) / 2];
    // (each cell stands on the course under it: its two sides come down to where they meet that course's line, and
    // its foot runs along that line between them - so the cells close up with no gaps, even in the heart's notch)
    type Under = { pts: CPt[]; closed: boolean; ends?: [number, number][] } | null;
    const c0 = cp.rounds[0]?.pts.length ? cp.rounds[0].pts.reduce((s, q) => [s[0] + q.x / cp.rounds[0].pts.length, s[1] + q.y / cp.rounds[0].pts.length], [0, 0]) : [0, 0];
    /** the point of the course under nearest to q, and where it is along that course (vertex j at j) */
    const onto = (q: [number, number], u: NonNullable<Under>): { s: number; p: [number, number] } => {
      const N = u.pts.length, segs = u.closed ? N : N - 1; let best = { s: 0, p: [u.pts[0].x, u.pts[0].y] as [number, number] }, bd = 1e18;
      for (let j = 0; j < Math.max(1, segs); j++) {
        const a = u.pts[j], b = u.pts[(j + 1) % N], dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy;
        const t = L2 ? Math.max(0, Math.min(1, ((q[0] - a.x) * dx + (q[1] - a.y) * dy) / L2)) : 0, px = a.x + t * dx, py = a.y + t * dy, d = (px - q[0]) ** 2 + (py - q[1]) ** 2;
        if (d < bd) { bd = d; best = { s: j + t, p: [px, py] }; }
      }
      return best;
    };
    const course = (k: number, pts: CPt[], closed: boolean, under: Under) => { const ends: [number, number][] = []; pts.forEach((h, i) => {
      const n = pts.length, pv = pts[(i - 1 + n) % n], nx = pts[(i + 1) % n];
      let L: [number, number] = closed || i > 0 ? mid(pv, h) : [h.x - (nx.x - h.x) / 2, h.y - (nx.y - h.y) / 2];
      let R: [number, number] = closed || i < n - 1 ? mid(h, nx) : [h.x + (h.x - pv.x) / 2, h.y + (h.y - pv.y) / 2];
      // (a row of one stitch - a star point's tip - is as wide as a stitch of the row under it, along that row)
      if (n === 1 && under && under.pts.length > 1) {
        const u = under.pts, f = u[0], l = u[u.length - 1], d = Math.hypot(l.x - f.x, l.y - f.y) || 1, w = Math.hypot(u[1].x - f.x, u[1].y - f.y) / 2;
        L = [h.x - (l.x - f.x) / d * w, h.y - (l.y - f.y) / d * w]; R = [h.x + (l.x - f.x) / d * w, h.y + (l.y - f.y) / d * w];
      }
      if (!under) { out.push({ k, i, poly: [[c0[0], c0[1]], L, [h.x, h.y], R] }); return; }
      if (!closed && i === 0) ends.push(L); if (!closed && i === n - 1) ends.push(R);
      const a = onto(L, under), b = onto(R, under), N = under.pts.length, between: [number, number][] = [];
      // (a row's two end stitches come down to the ends of the row under it - a point narrows in a straight slant,
      // not in steps)
      const near = (q: [number, number]) => under.ends!.reduce((m, e) => ((e[0] - q[0]) ** 2 + (e[1] - q[1]) ** 2 < (m[0] - q[0]) ** 2 + (m[1] - q[1]) ** 2 ? e : m));
      if (!closed && under.ends?.length && i === 0) a.p = near(L);
      if (!closed && under.ends?.length && i === n - 1) b.p = near(R);
      // (the under course's stitches between the two feet, walked back from the right one; round the join when the
      // feet straddle it)
      let sa = a.s, sb = b.s; if (under.closed && sa - sb > N / 2) sb += N; if (under.closed && sb - sa > N / 2) sa += N;
      if (sb > sa) for (let j = Math.floor(sb - 1e-9); j > sa + 1e-9; j--) { const u = under.pts[((j % N) + N) % N]; between.push([u.x, u.y]); }
      out.push({ k, i, poly: [a.p, L, [h.x, h.y], R, b.p, ...between] });
    }); return ends; };
    let prev: Under = null, rowsPrev: CPt[][] | null = null, endsPrev: [number, number][][] = [];
    cp.rounds.forEach((r, k) => {
      if (k >= placed.span.length) return;
      if (r.rows) { const e = r.rows.pieces.map((pc, q) => course(k, pc, false, rowsPrev ? { pts: rowsPrev[q], closed: false, ends: endsPrev[q] } : prev)); rowsPrev = r.rows.pieces; endsPrev = e; return; }
      course(k, r.pts, true, prev); prev = { pts: r.pts, closed: true };
    });
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const c of out) for (const [x, y] of c.poly) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    return { cells: out, box: [x0, y0, x1, y1] as [number, number, number, number] };
  }, [ringView, draft, pp, placed.span.length]);
  const shapeGeo = () => { const [x0, y0, x1, y1] = shapeCells!.box, k = Math.min((size[0] - LM - RM) / (x1 - x0 || 1), (size[1] - TM - BM) / (y1 - y0 || 1)) * zoom, cx = LM + (size[0] - LM - RM) / 2 + pan[0], cy = TM + (size[1] - TM - BM) / 2 + pan[1];
    return { k, X: (x: number) => cx + (x - (x0 + x1) / 2) * k, Y: (y: number) => cy - (y - (y0 + y1) / 2) * k }; };
  /** a round's stitch -> the unit's cell it is (null: the pattern does not reach it) */
  const ringCell = (t: Motif, k: number, i: number): [number, number] | null => {
    const [a0, b0, w, h] = repOf(t), ri = placed.span[k], n = Math.round(pp.rows[ri].n), u = placed.up.start, tt = k - u;
    if (tt < 0 || tt >= placed.up.reps * h) return null;
    let ry = tt % h; if (t.mirror === "ud" && Math.floor(tt / h) % 2) ry = h - 1 - ry;
    const ac = across(n, w, t.across, true, frontOf(draft.item)), sx = i - ac.x0;
    if (sx < 0 || sx >= Math.max(1, ac.reps) * w) return null;
    let rx = sx % w; if (t.mirror === "lr" && Math.floor(sx / w) % 2) rx = w - 1 - rx;
    return [a0 + rx, b0 + ry];
  };

  // ---- drawing the board
  useEffect(() => {
    const c = cv.current; if (!c) return; const dpr = Math.min(2, window.devicePixelRatio || 1), [W, H] = size;
    if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
    const x = c.getContext("2d")!; x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, W, H);
    const show = work.current ?? m, d = drag.current, preview = new Set<number>(), pic = show.kind === "picture";
    if (shapeCells) {
      // the shape itself: each stitch's cell where the 3D has it, in the colours the pattern lays on it
      const G = shapeGeo(), lay = work.current ? placeMotif(work.current, pp, draft.item) : placed, fam = getComputedStyle(document.body).fontFamily || "serif";
      for (const c of shapeCells.cells) {
        const rowc = lay.rows[placed.span[c.k]];
        x.beginPath(); c.poly.forEach(([px, py], j) => (j ? x.lineTo(G.X(px), G.Y(py)) : x.moveTo(G.X(px), G.Y(py)))); x.closePath();
        x.fillStyle = show.palette[rowc ? rowc[c.i] ?? 0 : 0]?.hex ?? show.palette[0].hex; x.fill();
        x.strokeStyle = LINE1; x.lineWidth = 1; x.stroke();
      }
      x.font = `${phone ? 10.5 : 12}px ${fam}`; x.fillStyle = GOLD; x.textAlign = "left"; x.textBaseline = "top";
      x.fillText(`반복 단위 ${uw}코 × ${uh}단 · 한 칸이 한 코입니다`, 8, 6);
      return;
    }
    if (ringView) {
      // the rounds as rings from the magic ring out, each stitch a cell, in the colours the pattern lays on it
      const G = ringGeo(), lay = work.current ? placeMotif(work.current, pp, draft.item) : placed, fam = getComputedStyle(document.body).fontFamily || "serif";
      placed.span.forEach((ri, k) => {
        const n = Math.round(pp.rows[ri].n), rowc = lay.rows[ri], r0k = (k + .5) * G.dr, r1k = (k + 1.5) * G.dr;
        for (let i = 0; i < n; i++) {
          const a0 = -Math.PI / 2 + i / n * 2 * Math.PI, a1 = -Math.PI / 2 + (i + 1) / n * 2 * Math.PI;
          x.beginPath(); x.arc(G.cx, G.cy, r1k, a0, a1); x.arc(G.cx, G.cy, r0k, a1, a0, true); x.closePath();
          x.fillStyle = show.palette[rowc ? rowc[i] : 0]?.hex ?? show.palette[0].hex; x.fill();
          x.strokeStyle = LINE1; x.lineWidth = 1; x.stroke();
        }
        x.strokeStyle = (k + 1) % 5 === 0 ? LINE5 : LINE1; x.beginPath(); x.arc(G.cx, G.cy, r1k, 0, 2 * Math.PI); x.stroke();
        if ((k + 1) % 5 === 0 || k === 0 || k === placed.span.length - 1) { x.font = `11px ${fam}`; x.fillStyle = INK; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(String(k + 1), G.cx, G.cy - (k + 1) * G.dr); }
      });
      x.font = `${phone ? 10.5 : 12}px ${fam}`; x.fillStyle = GOLD; x.textAlign = "left"; x.textBaseline = "top";
      x.fillText(`반복 단위 ${uw}코 × ${uh}단 · 한 칸이 한 코입니다`, 8, 6);
      return;
    }
    if (d && tool === "line") lineCells(d.from[0], d.from[1], d.at[0], d.at[1]).forEach(([cc, rr]) => { const [uc, ur] = unitCell(show, cc, rr); preview.add(ur * m.W + uc); });
    // squares - in 반복 무늬 every cell is the unit's, repeated, so a square painted shows on every copy at once
    // (Kim: 찍을 때 즉시 다른 도트에 반영); the copies under a light veil, the unit itself clear
    const vis = shownCells(preview.size ? { ...show, cells: show.cells.map((v, k) => (preview.has(k) ? ink : v)) } : show);
    for (let r = 0; r < m.H; r++) for (let k = 0; k < m.W; k++) {
      const v = vis[r * m.W + k];
      x.fillStyle = show.palette[v]?.hex ?? show.palette[0].hex; x.fillRect(X(k), Y(r), cw + .5, chh + .5);
      if (!pic && (k < c0 || k >= c0 + uw || r < r0 || r >= r0 + uh)) { x.fillStyle = "rgba(255,253,248,.3)"; x.fillRect(X(k), Y(r), cw + .5, chh + .5); }
    }
    // grid: every square thin, every fifth (counted from the first stitch and the first row) stronger
    x.lineWidth = 1;
    for (let k = 0; k <= m.W; k++) { x.strokeStyle = k % 5 === 0 || k === m.W ? LINE5 : LINE1; const xx = Math.round(ox + (m.W - k) * cw) + .5; x.beginPath(); x.moveTo(xx, oy); x.lineTo(xx, oy + bh); x.stroke(); }
    for (let r = 0; r <= m.H; r++) { x.strokeStyle = r % 5 === 0 || r === m.H ? LINE5 : LINE1; const yy = Math.round(oy + (m.H - r) * chh) + .5; x.beginPath(); x.moveTo(ox, yy); x.lineTo(ox + bw, yy); x.stroke(); }
    // the row picked: a dark frame
    x.strokeStyle = "#3A322D"; x.lineWidth = 2; x.strokeRect(ox - 1, Y(row) - 1, bw + 2, chh + 2);
    const fam0 = getComputedStyle(document.body).fontFamily || "serif";
    // 그림 on a part worked round: where the front's middle is (Kim: 앞판에 토끼), a line down the board
    if (pic && fc != null && fc < m.W) { const fx = X(fc) + cw / 2; x.setLineDash([4, 4]); x.strokeStyle = "rgba(142,95,100,.7)"; x.lineWidth = 1.5; x.beginPath(); x.moveTo(fx, oy - 4); x.lineTo(fx, oy + bh); x.stroke(); x.setLineDash([]); x.font = `${phone ? 10.5 : 12}px ${fam0}`; x.fillStyle = "#8E5F64"; x.textAlign = "center"; x.textBaseline = "bottom"; x.fillText("앞 가운데", fx, oy - 6); }
    // the repeat unit (or the one being dragged out with 올가미): gold, dashed, and what it is
    let u: [number, number, number, number] = [c0, r0, uw, uh];
    if (d && tool === "lasso") { const a = Math.min(d.from[0], d.at[0]), b = Math.min(d.from[1], d.at[1]); u = [a, b, Math.abs(d.from[0] - d.at[0]) + 1, Math.abs(d.from[1] - d.at[1]) + 1]; }
    const ux = X(u[0] + u[2] - 1), uy = Y(u[1] + u[3] - 1), fam = fam0;
    if (!pic || (d && tool === "lasso")) {
      x.setLineDash([6, 4]); x.strokeStyle = GOLD; x.lineWidth = 2; x.strokeRect(ux - 1, uy - 1, u[2] * cw + 2, u[3] * chh + 2); x.setLineDash([]);
      x.font = `${phone ? 10.5 : 12}px ${fam}`; x.fillStyle = GOLD; x.textAlign = "left"; x.textBaseline = "bottom"; x.fillText(`${pic ? "고른 곳" : "반복 단위"} ${u[2]}코 × ${u[3]}단`, ux, uy - 5);
    }
    // numbers: rows up the left side from the bottom, stitches under the board from the right; every fifth stronger
    x.textBaseline = "middle"; x.textAlign = "right";
    const every = (px: number, room: number) => { let k = 5; while (k * px < room) k *= 2; return k; }, er = every(chh, 14), ec = every(cw, 24);
    for (let r = 0; r < m.H; r++) { const f = (r + 1) % 5 === 0; if (!f && r !== 0 && chh < 13) continue; if (chh < 13 && r !== 0 && (r + 1) % er) continue; x.font = `${f || r === row ? "600 " : ""}${f ? 12 : 11}px ${fam}`; x.fillStyle = r === row ? "#3A322D" : f ? INK : "rgba(91,75,69,.6)"; x.fillText(String(r + 1), ox - (phone ? 4 : 8), Y(r) + chh / 2); }
    x.textAlign = "center";
    for (let k = 0; k < m.W; k++) { const f = (k + 1) % 5 === 0; if (!f && k !== 0 && cw < 13) continue; if (cw < 13 && k !== 0 && (k + 1) % ec) continue; x.font = `${f ? "600 12" : "11"}px ${fam}`; x.fillStyle = f ? INK : "rgba(91,75,69,.6)"; x.fillText(String(k + 1), X(k) + cw / 2, oy + bh + (phone ? 12 : 14)); }
  });

  // ---- the small preview: the part as it will be worked, a pixel a stitch, the bottom row at the bottom
  useEffect(() => {
    const c = pv.current; if (!c) return; const span = placed.span, maxN = Math.max(1, ...span.map(i => pp.rows[i].n));
    const PW = 240, PH = 130, k = Math.min(PW / maxN, PH / Math.max(1, span.length * aspect)), cwp = k, chp = k * aspect, w = cwp * maxN, h = chp * span.length;
    const dpr = Math.min(2, window.devicePixelRatio || 1); c.width = PW * dpr; c.height = PH * dpr; const x = c.getContext("2d")!; x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, PW, PH);
    const x0 = (PW - w) / 2, y0 = (PH - h) / 2;
    span.forEach((ri, j) => {
      const n = Math.round(pp.rows[ri].n), rowc = placed.rows[ri], off = (maxN - n) / 2, yy = y0 + h - (j + 1) * chp;
      for (let s = 0; s < n; s++) { x.fillStyle = m.palette[rowc ? rowc[s] : 0]?.hex ?? base; x.fillRect(x0 + (maxN - 1 - s - off) * cwp, yy, cwp + .4, chp + .4); }
    });
  });

  // ---- pointer on the board
  const paintAt = (t: Motif, cells: [number, number][], v: number) => { const next = t.cells.slice(); cells.forEach(([c, r]) => { const [uc, ur] = unitCell(t, c, r); next[ur * t.W + uc] = v; }); return { ...t, cells: next }; };
  // two fingers (Kim: 두 손가락으로 확대 · 이동): a second finger down drops the stroke the first began and pinches -
  // the board as much bigger as the fingers spread, moved with their middle; nothing is painted until both lift
  const fingers = useRef(new Map<number, [number, number]>()), pinch = useRef<{ d: number; mid: [number, number]; zoom: number; pan: [number, number] } | null>(null);
  const spread = () => { const f = [...fingers.current.values()]; return { d: Math.hypot(f[0][0] - f[1][0], f[0][1] - f[1][1]) || 1, mid: [(f[0][0] + f[1][0]) / 2, (f[0][1] + f[1][1]) / 2] as [number, number] }; };
  const onDown = (e: React.PointerEvent) => {
    e.preventDefault(); cv.current!.setPointerCapture(e.pointerId);
    fingers.current.set(e.pointerId, [e.clientX, e.clientY]);
    if (fingers.current.size === 2) { work.current = null; drag.current = null; const s0 = spread(); pinch.current = { d: s0.d, mid: s0.mid, zoom, pan }; bump(k => k + 1); return; }
    if (fingers.current.size > 2 || pinch.current) return;
    if (tool === "move" || e.button === 1) { drag.current = { from: [0, 0], at: [0, 0], pan, px: [e.clientX, e.clientY] }; return; }
    const at = cellAt(e); if (!at) return; setRow(at[1]);
    drag.current = { from: at, at };
    if (tool === "paint" || tool === "erase") work.current = paintAt(m, [at], tool === "erase" ? 0 : ink);
    bump(k => k + 1);
  };
  const onMove = (e: React.PointerEvent) => {
    if (fingers.current.has(e.pointerId)) fingers.current.set(e.pointerId, [e.clientX, e.clientY]);
    const pc = pinch.current;
    if (pc && fingers.current.size >= 2) { const s1 = spread(); setZoom(Math.max(1, Math.min(4, pc.zoom * s1.d / pc.d))); setPan([pc.pan[0] + s1.mid[0] - pc.mid[0], pc.pan[1] + s1.mid[1] - pc.mid[1]]); return; }
    const d = drag.current; if (!d) return;
    if (d.px) { setPan([d.pan![0] + e.clientX - d.px[0], d.pan![1] + e.clientY - d.px[1]]); return; }
    const at = cellAt(e); if (!at || (at[0] === d.at[0] && at[1] === d.at[1])) return;
    if ((tool === "paint" || tool === "erase") && work.current) work.current = paintAt(work.current, lineCells(d.at[0], d.at[1], at[0], at[1]), tool === "erase" ? 0 : ink);
    d.at = at; bump(k => k + 1);
  };
  const onUp = (e?: React.PointerEvent) => {
    if (e) fingers.current.delete(e.pointerId);
    if (pinch.current) { if (!fingers.current.size) pinch.current = null; return; }
    const d = drag.current; drag.current = null; if (!d || d.px) return;
    if (work.current) { const w = work.current; work.current = null; commit(w); return; }
    if (tool === "line") commit(paintAt(m, lineCells(d.from[0], d.from[1], d.at[0], d.at[1]), ink));
    if (tool === "lasso") { const a = Math.min(d.from[0], d.at[0]), b = Math.min(d.from[1], d.at[1]), rep: Motif["rep"] = [a, b, Math.abs(d.from[0] - d.at[0]) + 1, Math.abs(d.from[1] - d.at[1]) + 1];
      // (반복 무늬: the unit is what is seen there now; 그림: the part picked becomes a repeat unit of its own)
      commit(m.kind === "picture" ? { ...m, rep } : { ...m, cells: shownCells(m), rep }); }
  };
  const onWheel = (e: React.WheelEvent) => { if (!e.ctrlKey && tool !== "move") return; e.preventDefault(); setZoom(z => Math.max(.6, Math.min(4, z * (e.deltaY < 0 ? 1.12 : 1 / 1.12)))); };

  // ---- keys (web): Ctrl+Z / Ctrl+Shift+Z (Ctrl+Y), B 칠하기, E 지우기, L 올가미; Esc closes a list, then the board
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null; if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA") && e.key !== "Escape") return;
      const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase(), done = () => { e.preventDefault(); e.stopPropagation(); };
      if (mod && k === "z") { done(); if (e.shiftKey) doRedo(); else doUndo(); }
      else if (mod && k === "y") { done(); doRedo(); }
      else if (!mod && !e.altKey && k === "b") { done(); setTool("paint"); } else if (!mod && !e.altKey && k === "e") { done(); setTool("erase"); } else if (!mod && !e.altKey && k === "l") { done(); setTool("lasso"); }
      else if (k === "escape") { done(); if (lib) setLib(false); else close(); }
    };
    // (on the way down: the page under the board stops some keys on their way up)
    window.addEventListener("keydown", f, true); return () => window.removeEventListener("keydown", f, true);
  });
  // the board takes the keyboard when it opens (Tab then stays in it - the work screen keeps it there)
  useEffect(() => { cv.current?.focus({ preventScroll: true }); }, []);

  const close = (to?: "pick") => { patch({ motifEdit: m }); onClose(to); };
  const apply = () => {
    // 칸 = 짧은뜨기 (crochet) or 겉뜨기 - 메리야스 (knitting): the piece is worked in that stitch, its gauge the board's
    patch({ motif: m, motifEdit: m, ...(craft === "knit" ? { pattern: "k82", stitch: undefined } : { pattern: "c2", crochetStitch: undefined, crochetChart: undefined }) });
    onClose();
  };
  const set = (p: Partial<Motif>) => commit({ ...m, ...p });
  const pic = m.kind === "picture", fc = pic ? frontCol(pp, m.part, draft.item) : null;
  // 반복 무늬 | 그림 (Kim: 반복되는 무늬 말고 그냥 그림도): a picture's board is the part itself, what was drawn kept
  const toPicture = (part0 = m.part, base: Motif = m): Motif => { const part = pictureParts(pp, draft.item).some(q => q[0] === part0) ? part0 : (pictureParts(pp, draft.item).find(q => q[0] === "body") ?? pictureParts(pp, draft.item)[0] ?? ["all"])[0]; const [W, H] = pictureDims(pp, part); return { ...base, part, kind: "picture", W, H, cells: resized({ ...base, cells: shownCells(base) }, W, H), rep: [0, 0, W, H], across: "once", up: "once", mirror: "none" }; };
  const toRepeat = (base: Motif = m): Motif => { const W = Math.min(base.W, 60), H = Math.min(base.H, 40), small = base.W > 60 || base.H > 40; return { ...base, kind: "repeat", ...(small ? { W: MOTIF_W, H: MOTIF_H, cells: resized(base, MOTIF_W, MOTIF_H) } : { W, H }), rep: [0, 0, Math.min(8, small ? MOTIF_W : W), Math.min(8, small ? MOTIF_H : H)], across: "all", up: "all" }; };
  const setPart = (part: string) => commit(pic ? toPicture(part) : { ...m, part });
  // a sample's colours found in the palette (or added to it): its colour numbers -> the palette's
  const withColors = (base: Motif, cols: MotifColor[]): [MotifColor[], number[]] => {
    const pal = base.palette.slice(), map = [0];
    cols.forEach(c => { let k = pal.findIndex(p => p.hex.toUpperCase() === c.hex.toUpperCase()); if (k < 0 && pal.length < 8) { pal.push({ ...c }); k = pal.length - 1; } map.push(k < 0 ? 1 : k); });
    return [pal, map];
  };
  const loadSample = (s: Sample) => {
    const sc = sampleCells(s);
    if (s.kind === "picture") {
      // a picture: on the part, its middle at the front's middle (a round) or the middle (flat), half way up
      const b = pic ? m : toPicture(), [pal, map] = withColors(b, s.colors), cells = b.cells.slice();
      const mid = fc ?? frontCol(pp, b.part, draft.item) ?? Math.floor(b.W / 2), c0s = Math.max(0, Math.min(b.W - sc.w, mid - Math.floor(sc.w / 2))), r0s = Math.max(0, Math.floor((b.H - sc.h) / 2));
      for (let r = 0; r < sc.h && r0s + r < b.H; r++) for (let c = 0; c < sc.w && c0s + c < b.W; c++) { const v = sc.cells[r * sc.w + c]; if (v) cells[(r0s + r) * b.W + c0s + c] = map[v]; }
      commit({ ...b, palette: pal, cells });
    } else {
      // a repeat: its unit at the corner, the board showing it repeated
      const b = pic ? toRepeat() : m, [pal, map] = withColors(b, s.colors), cells = new Array<number>(b.W * b.H).fill(0);
      for (let r = 0; r < Math.min(sc.h, b.H); r++) for (let c = 0; c < Math.min(sc.w, b.W); c++) cells[r * b.W + c] = map[sc.cells[r * sc.w + c]];
      commit({ ...b, palette: pal, cells, rep: [0, 0, Math.min(sc.w, b.W), Math.min(sc.h, b.H)], mirror: "none" });
    }
    setLib(false); setInk(1); setTool("paint");
  };
  const clearAll = () => commit({ ...m, cells: new Array<number>(m.W * m.H).fill(0) });
  // (Kim: 반복될 패턴의 크기를 사용자가 설정) the unit's size typed or stepped; a unit bigger than the board grows the
  // board (up to 60 × 40), what was drawn kept where it was
  const setUnit = (w0: number, h0: number) => {
    const [a, b] = repOf(m), w = Math.max(1, Math.min(60 - a, Math.round(w0))), h = Math.max(1, Math.min(40 - b, Math.round(h0)));
    const W = Math.max(m.W, a + w), H = Math.max(m.H, b + h), shown = shownCells(m), cells = new Array<number>(W * H).fill(0);
    for (let r = 0; r < m.H; r++) for (let c = 0; c < m.W; c++) cells[r * W + c] = shown[r * m.W + c];
    commit({ ...m, W, H, cells, rep: [a, b, w, h] });
  };
  const unitSize = (dw: number, dh: number) => { const [, , w, h] = repOf(m); setUnit(w + dw, h + dh); };
  const loadBoard = (b: ReturnType<typeof engineBoards>[number]) => {
    // the engine's chart, its repeat found, laid over the whole board from the bottom right corner
    const base = pic ? toRepeat() : m, [pw, ph] = periodOf(b.cells, b.W, b.H), cells = new Array<number>(base.W * base.H).fill(0);
    for (let r = 0; r < base.H; r++) for (let c = 0; c < base.W; c++) cells[r * base.W + c] = b.cells[(r % b.H) * b.W + (c % b.W)];
    const pal = [m.palette[0], m.palette[1] ?? MOTIF_INKS[0], m.palette[2] ?? MOTIF_INKS[1]].slice(0, Math.max(2, b.colors));
    commit({ ...base, cells, palette: pal, rep: [0, 0, Math.min(pw, base.W), Math.min(ph, base.H)] }); setLib(false); setInk(1);
  };
  // (worked out only when the list is opened: the charts are built from their recipes)
  const boards = useMemo(() => (lib ? engineBoards(craft) : []), [craft, lib]);
  const counts = boardCounts({ ...m, cells: shownCells(m) }), parts = motifParts(pp, draft.item);
  // each colour's yarn as the yarn reckoning gives it (lib/yarnUse): the 바탕 also works the rest of the piece
  const use = useMemo(() => yarnUse(pp, { weight: draft.weight, yarnMm: draft.yarnMm, yarnMode: draft.yarnMode, skeinG: draft.skeinG, skeinM: draft.skeinM, materials: draft.materials, motif: m, item: draft.item }), [draft.item, pp, m, draft.weight, draft.yarnMm, draft.yarnMode, draft.skeinG, draft.skeinM, draft.materials]);
  const yarn = use.byColor?.map(c => c.m) ?? [], note = fitNote(m, placed), [s10, r10] = per10(pp.g);

  // ---- the bottom strip: the picked row as it is worked on the piece (or as drawn, outside the unit)
  const strip = (() => {
    const inUnit = pic ? row < m.H && row + placed.up.start < placed.span.length : row >= r0 && row < r0 + uh;
    let seq: number[], label: string, dir: string;
    const j = pic ? (inUnit && placed.rows[placed.span[row + placed.up.start]] ? row + placed.up.start : -1) : inUnit ? placed.span.findIndex((_, k) => k - placed.up.start >= 0 && (k - placed.up.start) % uh === row - r0 && (k - placed.up.start) < placed.up.reps * uh) : -1;
    if (j >= 0) {
      const ri = placed.span[j], r = pp.rows[ri], rr = placed.rows[ri]!, round = roundPart(r.part);
      seq = worked(rr, round, j); label = r.label; dir = round || j % 2 === 0 ? "오른쪽에서 왼쪽으로" : "왼쪽에서 오른쪽으로";
    } else { seq = m.cells.slice(row * m.W, row * m.W + m.W); label = `판 ${row + 1}단`; dir = "오른쪽에서 왼쪽으로"; }
    const per = m.palette.map((_, i) => seq.filter(v => v === i).length), gr = groupSeq(seq);
    return { seq, label, dir, per, gr, inUnit: j >= 0 };
  })();
  const chip = (rs: [number, number][]) => rs.map(([c, n], i) => <span key={i} className="mg-chip"><i style={{ background: m.palette[c]?.hex }} />{m.palette[c]?.name || ROLE(c)} {n}</span>);
  const heightCm = Math.round((pic ? m.H : placed.up.reps * uh) * pp.g.h * 10) / 10;

  // ---- the pieces, laid out for the web (tools left, board, panel right, strip under) or a phone (Kim's 시안 A:
  // the board over most of the screen, the row's line right under it, a sheet at the foot that folds - folded the
  // tools and the colour being painted, unfolded the tabs 도구 · 색 · 반복 · 위치)
  const toolButtons = <>
    {TOOLS.map(([k, t, d, key]) => <button key={k} type="button" aria-pressed={tool === k} title={key ? `${t} (${key})` : t} onClick={() => setTool(k)}><Ic d={d} /><span>{t}</span></button>)}
    <i className="mg-sep" aria-hidden="true" />
    <button type="button" title="반복 단위를 좌우로 뒤집습니다" onClick={() => set({ cells: flipUnit(m) })}><Ic d="M12 3v18M9 7 4 12l5 5V7zM15 7l5 5-5 5V7z" /><span>반전</span></button>
    <button type="button" title="판을 모두 바탕색으로 비웁니다" onClick={clearAll}><Ic d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" /><span>초기화</span></button>
    <button type="button" aria-expanded={lib} title="샘플 그림과 무늬를 불러옵니다" onClick={() => { setLib(v => !v); if (phone) { setSheet(true); setTab("tools"); } }}><Ic d="M5 4h11l3 3v13H5zM8 10h8M8 14h8M8 18h5" /><span>샘플</span></button>
  </>;
  // 샘플 (Kim: 몇 가지 샘플 그림이나 패턴도): pictures drawn here, repeats from simple formulas, and the pattern
  // engine's 배색 charts - each loaded onto the board to go on drawing
  const samplePic = (s: Sample) => { const sc = sampleCells(s), pal = [m.palette[0].hex, ...s.colors.map(c => c.hex)]; return <Mini b={{ W: sc.w, H: sc.h, cells: sc.cells }} pal={pal} once={s.kind === "picture"} />; };
  const libList = lib && (
    <div className="mg-lib" role="dialog" aria-label="샘플">
      <p className="mg-libh">그림 <small>한 번, 앞 가운데에</small></p>
      <div className="mg-libgrid">{PICTURES.map(s => <button key={s.id} type="button" onClick={() => loadSample(s)}>{samplePic(s)}{s.ko}</button>)}</div>
      <p className="mg-libh">무늬 <small>반복</small></p>
      <div className="mg-libgrid">{PATTERNS.map(s => <button key={s.id} type="button" onClick={() => loadSample(s)}>{samplePic(s)}{s.ko}</button>)}</div>
      <p className="mg-libh">무늬 엔진의 배색</p>
      {boards.map(b => <button key={b.id} type="button" onClick={() => loadBoard(b)}><Mini b={b} pal={[m.palette[0].hex, m.palette[1]?.hex ?? MOTIF_INKS[0].hex, m.palette[2]?.hex ?? MOTIF_INKS[1].hex]} />{b.ko}</button>)}
      {!boards.length && <p>불러올 배색 무늬가 없습니다.</p>}
    </div>
  );
  const boardEl = (
    <div className="mg-board" ref={box} onWheel={onWheel}>
      <canvas ref={cv} className={"mg-cv is-" + tool} style={{ width: size[0], height: size[1], touchAction: "none" }} tabIndex={0}
        aria-label={`칸 판, 가로 ${m.W}칸 세로 ${m.H}칸`} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} />
      {phone && <>
        <span className="mgp-pinch" aria-hidden="true">두 손가락으로 확대 · 이동</span>
        <span className="mgp-zoom"><button type="button" aria-label="확대" onClick={() => setZoom(z => Math.min(4, z * 1.25))}>+</button><button type="button" aria-label="축소" onClick={() => { const z = Math.max(1, zoom / 1.25); setZoom(z); if (z === 1) setPan([0, 0]); }}>−</button></span>
      </>}
    </div>
  );
  const paletteEl = <>
    <div className="mg-pal" role="radiogroup" aria-label="칠할 색">
      {m.palette.map((c, i) => (
        <div key={i} className={"mg-col" + (ink === i && tool !== "erase" ? " is-on" : "")}>
          <button type="button" role="radio" aria-checked={ink === i && tool !== "erase"} className="mg-dot" aria-label={`${c.name || ROLE(i)}로 칠하기`} title="이 색으로 칠하기" style={{ background: c.hex }} onClick={() => { setInk(i); setTool("paint"); }} />
          <span className="mg-colname"><small>{ROLE(i)}</small><input aria-label={`${ROLE(i)} 이름`} value={c.name} maxLength={8} onChange={e => { const pal = m.palette.slice(); pal[i] = { ...c, name: e.target.value }; setM({ ...m, palette: pal }); }} /></span>
          <span className="mg-n">{counts[i]}칸<small>약 {yarn[i] ?? 0}m</small></span>
          <label className="mg-change" title="색 바꾸기 - 같은 색 칸이 한 번에 바뀝니다">바꾸기<input type="color" aria-label={`${ROLE(i)} 색 바꾸기`} value={c.hex} onChange={e => { const pal = m.palette.slice(); pal[i] = { ...c, hex: e.target.value.toUpperCase() }; set({ palette: pal }); }} /></label>
          {i > 0 ? <button type="button" className="mg-del" aria-label={`${c.name || ROLE(i)} 빼기`} title="이 색 빼기 (칸은 바탕이 됩니다)" onClick={() => { const pal = m.palette.filter((_, k) => k !== i); set({ palette: pal, cells: m.cells.map(v => (v === i ? 0 : v > i ? v - 1 : v)) }); setInk(Math.min(ink, pal.length - 1)); }}><Ic d="M7 7l10 10M17 7 7 17" /></button> : <i className="mg-del" aria-hidden="true" />}
        </div>
      ))}
    </div>
    {m.palette.length < 8 && <button type="button" className="mg-add" onClick={() => { const n = MOTIF_INKS[(m.palette.length - 1) % MOTIF_INKS.length]; set({ palette: [...m.palette, { ...n }] }); setInk(m.palette.length); setTool("paint"); }}>색 더하기</button>}
  </>;
  const step = (label: string, v: number, d: (k: number) => void) => <span className="mg-step"><button type="button" aria-label={`${label} 줄이기`} onClick={() => d(-1)}>−</button><input className="mg-stepin" aria-label={label} inputMode="numeric" value={v} onChange={e => { const n = parseInt(e.target.value, 10); if (Number.isFinite(n) && n > 0) d(n - v); }} /><button type="button" aria-label={`${label} 늘리기`} onClick={() => d(1)}>+</button></span>;
  const repeatEl = <>
    <Seg label="방식" value={pic ? "picture" : "repeat"} options={[["repeat", "반복 무늬"], ["picture", "그림"]]} onPick={v => { if (v === "picture" && !pic) commit(toPicture()); if (v === "repeat" && pic) commit(toRepeat()); }} />
    {pic ? <p className="mg-note">{(r => `판은 이 부품에서 코 수가 같은 ${r.from + 1}~${r.from + r.len}째 단(${r.n}코 × ${r.len}단)입니다. 칸 하나가 그 자리의 한 코가 되고, 한 번만 들어갑니다.`)(pictureRange(pp, m.part))}</p> : <>
      <div className="mg-segrow"><span>단위</span><span className="mg-unit">{step("반복 단위 너비", uw, k => unitSize(k, 0))}코 ×{step("반복 단위 높이", uh, k => unitSize(0, k))}단</span></div>
      <Seg label="가로" value={m.across} options={[["once", "한 번"], ["all", "끝까지"]]} onPick={v => set({ across: v })} />
      <Seg label="세로" value={m.up} options={[["once", "한 번"], ["all", "끝까지"]]} onPick={v => set({ up: v })} />
      <Seg label="대칭" value={m.mirror} options={[["none", "없음"], ["lr", "좌우"], ["ud", "상하"]]} onPick={v => set({ mirror: v })} />
    </>}
  </>;
  const whereEl = <>
    <Seg label="부품" value={(pic ? pictureParts(pp, draft.item) : parts).some(p => p[0] === m.part) ? m.part : "all"} options={pic ? pictureParts(pp, draft.item) : parts} onPick={setPart} />
    {!pic && <Seg label="위치" value={m.at} options={[["bottom", "아래"], ["middle", "가운데"], ["top", "위"]]} onPick={v => set({ at: v })} />}
  </>;
  const guide = pic ? `그림은 이 부품의 코와 단 그대로 놓입니다${fc != null ? " (점선이 앞 가운데)" : ""}. 칸 비율은 지금 게이지(10cm에 ${s10}코 × ${r10}단)입니다.`
    : `칸 하나를 칠하면 반복되는 칸이 모두 함께 바뀝니다. 칸 비율은 지금 실과 바늘의 게이지(10cm에 ${s10}코 × ${r10}단)에 맞춰져 있습니다.`;
  const previewEl = <>
    <canvas ref={pv} className="mg-pv" style={{ width: 240, height: 130 }} aria-label="작품에 놓인 모습" />
    <p className="mg-note">3D에는 칸 색이 그대로 입혀집니다.</p>
  </>;
  const noteEl = note && <p className="mg-note is-fit" role="status">{note}</p>;
  const seqEl = <span className="mg-seq">{strip.gr.times ? <>{chip(strip.gr.head)}<span className="mg-group">[{chip(strip.gr.unit)}]</span><em>× {strip.gr.times}</em>{chip(strip.gr.tail)}</> : chip(strip.gr.head)}</span>;

  if (phone) return (
    <div className="mg mg-phone" role="dialog" aria-modal="true" aria-label="무늬 그리기">
      <header className="mgp-top">
        <button type="button" className="mg-x" aria-label="닫기" onClick={() => close()}><Ic d="M6 6l12 12M18 6 6 18" /></button>
        <span className="mgp-title"><b>무늬 그리기</b><small>칸 하나 = {cellTxt}</small></span>
        <button type="button" className="mg-btn mgp-ic" aria-label="되돌리기" onClick={doUndo} disabled={!undo.current.length}><Ic d="M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3" /></button>
        <button type="button" className="mg-btn mg-dark" onClick={apply}>작품에 입히기</button>
      </header>
      {boardEl}
      <footer className="mg-strip mgp-strip" aria-live="polite">
        <b className="mg-row">[{strip.label}]</b><span className="mg-dir" aria-label={strip.dir}>{strip.dir.startsWith("오른쪽") ? "←" : "→"}</span>
        {seqEl}<span className="mg-sum">총 {strip.seq.length}코</span>
      </footer>
      <section className={"mgp-sheet" + (sheet ? " is-open" : "")} aria-label="도구와 색">
        <button type="button" className="mgp-grab" aria-expanded={sheet} onClick={() => setSheet(v => !v)}><i aria-hidden="true" />{sheet ? "접기" : "펼치기"}</button>
        {!sheet ? <>
          <nav className="mg-tools mgp-tools" aria-label="그리기 도구">{toolButtons}</nav>
          {pic ? <div className="mgp-inks" role="radiogroup" aria-label="칠할 색">{m.palette.map((c, i) => <button key={i} type="button" role="radio" aria-checked={ink === i && tool !== "erase"} className="mg-dot" aria-label={`${c.name || ROLE(i)}로 칠하기`} style={{ background: c.hex }} onClick={() => { setInk(i); setTool("paint"); }} />)}{m.palette.length < 8 && <button type="button" className="mgp-add" onClick={() => { setSheet(true); setTab("color"); }}>색 더하기</button>}</div>
          : <div className="mgp-ink"><button type="button" className="mg-dot" aria-label="색 고르기 (시트 펼치기)" style={{ background: m.palette[ink]?.hex }} onClick={() => { setSheet(true); setTab("color"); }} /><span>{tool === "erase" ? "지우는 중 (바탕으로)" : m.palette[ink]?.name || ROLE(ink)}</span><small>칠하는 색 · 색은 펼쳐서</small></div>}
        </> : <>
          <div className="mgp-tabs" role="tablist" aria-label="시트">
            {([["tools", "도구"], ["color", "색"], ["repeat", "방식"], ["where", "위치"]] as const).map(([k, t]) => <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{t}</button>)}
          </div>
          <div className="mgp-pane">
            {tab === "tools" && <><nav className="mg-tools mgp-tools" aria-label="그리기 도구">{toolButtons}</nav>
              <p className="mgp-redo"><button type="button" className="mg-btn mg-quiet" onClick={doRedo} disabled={!redo.current.length}>다시 하기</button></p>{libList}
              <p className="mg-guide">{guide}</p></>}
            {tab === "color" && <><h3>PALETTE</h3>{paletteEl}</>}
            {tab === "repeat" && <><h3>REPEAT</h3>{repeatEl}{noteEl}<h3 className="mgp-h">PREVIEW</h3>{previewEl}</>}
            {tab === "where" && <><h3>WHERE</h3>{whereEl}{noteEl}</>}
          </div>
        </>}
      </section>
    </div>
  );

  return (
    <div className="mg" role="dialog" aria-modal="true" aria-label="무늬 그리기">
      <header className="mg-top">
        <div className="mg-mode" role="radiogroup" aria-label="무늬 정하는 방법">
          <button type="button" role="radio" aria-checked={false} onClick={() => close("pick")}>기법 고르기</button>
          <button type="button" role="radio" aria-checked>무늬 그리기</button>
        </div>
        <span className="mg-cell">칸 하나 = {cellTxt}</span>
        <span className="mg-sp" />
        <button type="button" className="mg-btn" onClick={doUndo} disabled={!undo.current.length} title="되돌리기 (Ctrl+Z)">되돌리기</button>
        <button type="button" className="mg-btn mg-quiet" onClick={doRedo} disabled={!redo.current.length} title="다시 하기 (Ctrl+Shift+Z)">다시 하기</button>
        <button type="button" className="mg-btn mg-dark" onClick={apply}>작품에 입히기</button>
        <button type="button" className="mg-x" aria-label="닫기" title="닫기 (Esc)" onClick={() => close()}><Ic d="M6 6l12 12M18 6 6 18" /></button>
      </header>

      <div className="mg-body">
        <nav className="mg-tools" aria-label="그리기 도구">{toolButtons}{libList}</nav>
        <main className="mg-mid">
          {boardEl}
          <p className="mg-guide">{guide}</p>
        </main>
        <aside className="mg-side">
          <section aria-labelledby="mgPal"><h3 id="mgPal">PALETTE</h3>{paletteEl}</section>
          <section aria-labelledby="mgRep"><h3 id="mgRep">REPEAT</h3>{repeatEl}</section>
          <section aria-labelledby="mgWhere"><h3 id="mgWhere">WHERE</h3>{whereEl}</section>
          <section aria-labelledby="mgPv"><h3 id="mgPv">PREVIEW</h3>{previewEl}{noteEl}</section>
        </aside>
      </div>

      <footer className="mg-strip" aria-live="polite">
        <b className="mg-row">[{strip.label}]</b>
        <span className="mg-dir">{strip.dir}</span>
        {seqEl}
        <span className="mg-sum">총 {strip.seq.length}코 · {m.palette.map((c, i) => strip.per[i] ? `${c.name || ROLE(i)} ${strip.per[i]}` : "").filter(Boolean).join(" · ")}<i aria-hidden="true">|</i>높이 {heightCm}cm</span>
      </footer>
    </div>
  );
}

/** a loaded pattern's small picture (its first 12 x 12 stitches) */
function Mini({ b, pal, once }: { b: { W: number; H: number; cells: number[] }; pal: string[]; /** a picture: drawn once, not repeated */ once?: boolean }): ReactNode {
  const N = 12, s = 3;
  return (
    <svg width={N * s} height={N * s} viewBox={`0 0 ${N * s} ${N * s}`} aria-hidden="true">
      {Array.from({ length: N * N }, (_, k) => { const c = k % N, r = Math.floor(k / N), v = once ? (c < b.W && r < b.H ? b.cells[r * b.W + c] : 0) : b.cells[(r % b.H) * b.W + (c % b.W)]; return <rect key={k} x={(N - 1 - c) * s} y={(N - 1 - r) * s} width={s} height={s} fill={pal[v] ?? pal[0]} />; })}
    </svg>
  );
}
