"use client";
// The 3D work screen (web, wide screens; Kim: drawing tools - Photoshop, Illustrator, After Effects, Paint -
// as the reference, in the site's own look). Over the whole screen:
//   top     the way back, the piece's name, 보는 방향, 실 / 구조, 재기, 뜨는 순서
//   centre  the 3D alone, the whole piece in view; no tool buttons (Kim): drag turns it, the wheel zooms, and
//           Space held while dragging moves it - the status line says so
//   right   in 도안 만들기 every section of the shape on one screen (뜰 것, 색, 실, 바늘과 크기, 모양과 입구),
//           an index over them, and one way on (확인); elsewhere what the pattern is made of and its parts
//   bottom  the size in one line, and how to move the view
// It comes down from the top and settles, the book dimming behind it (Kim).
// Phones keep YarnPreview.tsx as it is (YarnPreviewButton picks). The engine loads here, and everything it
// made is disposed on the way out; the book's canvas and its 3D page wait meanwhile (bookPause).
import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ClothLabel } from "@/components/newbook/ClothLabel";
import { useApp } from "@/components/AppProvider";
import { ExtraPicker } from "@/components/newbook/ExtraPicker";
import { BUTTONS, LABEL_GROUPS } from "@/lib/extras";
import type { YarnInfo, YarnLook, YarnMaterial, YarnPattern, YarnRule, YarnViewer } from "./engine";
// (the structure view's step colours, as the engine draws them - kept here so the engine loads only with the 3D)
const GUIDE_HEX = ["#B6944D", "#8FA68A", "#C0787E", "#6B5049"];
import { bookPause } from "./pause";
import { useWide } from "./useWide";
import { WorkLeft, type WorkDesk } from "./WorkLeft";
import "./yarn-work.css";
import "./yarn-desk.css";

export interface WorkExtra {
  title?: string; sub?: string;
  /** the piece's name, given here (Kim: named once the 3D opens, not on the book's first page) */
  name?: { value: string; onChange: (v: string) => void };
  /** the size the pattern is made for (the engine's own measure of the 3D is shown when missing) */
  caption?: string;
  /** 재기: the sizes the pattern is made for, [across, up or deep] in cm, written on the measuring lines (the
   *  engine's own measure of its 3D is written when missing) */
  dims?: [number, number];
  /** panels that change the pattern (도안 만들기) */
  panel?: ReactNode;
  /** the piece's parts in the order they are made: [name, counts] */
  parts?: [string, string][];
  backLabel?: string;
  onClosed?: () => void;
  /** closing with X / Esc (Kim): when something changed here, asked first - keep it, or put it back as it was */
  leave?: { changed: () => boolean; drop: () => void };
  /** 바인더 (Kim, 3D 만들기 only): the drafts being made as tabs - pressed to go between them, + a new one, × to put
   *  one away, 불러오기 to bring a put-away one back (or throw it out) */
  binder?: { tabs: { id: string; name: string; on: boolean }[]; closed: { id: string; name: string; when: string }[];
    pick: (id: string) => void; add: () => void; close: (id: string) => void; remove: (id: string) => void };
  /** 3D로 보면서 만들기 (도안 만들기, Kim): the wizard's own step in the right column - where you are among the
   *  steps, the step's question and inputs, 이전 / 다음 at the foot. Enter goes on, as in the book. */
  making?: { sections: { id: string; title: string; note?: string; body: ReactNode }[]; done: () => void; doneLabel: string; blocked?: boolean; footNote?: string;
    /** what is not picked yet, shown in a short notice when the button is pressed */
    missing?: string;
    /** the bar over the column (Kim): the parts of the work - 실 설정, 모양 - to go between */
    tabs?: { label: string; on: boolean; onClick: () => void }[];
    /** wide screens (Kim, 12/1): what the left column, the sizes on the stage and the foot say */
    desk?: WorkDesk };
  /** 단추 / 라벨 dragged on the 3D and let go: where (Kim: moved freely) */
  onExtraMove?: (kind: string, across: number, up: number) => void;
  /** 고치기 (Kim: from 나의 도안집's 3D): the work opened to be changed - this screen closes first */
  onEdit?: () => void;
  /** the piece from the front, taken as the work is finished here (확인하기) */
  onShot?: (url: string) => void;
  /** a button or label pressed on the 3D (Kim: 클릭해서 크기 조절): its name, bigger or smaller, taken off */
  extraTools?: { name: (kind: string) => string; size: (kind: string, f: number) => void; remove: (kind: string) => void; replace: (kind: string, pic: string) => void; isButton: (kind: string) => boolean; current: (kind: string) => string | undefined };
  /** 크기 틀 (Kim: Ctrl+T처럼): the frame's edge or corner dragged and let go - the piece that much wider (fx)
   *  and taller (fy); a corner gives the same for both */
  onResize?: (fx: number, fy: number) => void;
  /** a window over the whole screen (조립하기: what to make, asked first) */
  ask?: ReactNode;
  /** nothing to draw yet (no item picked): the stage says so instead of showing a piece nobody chose */
  empty?: boolean;
  /** shown on the stage first (도안 만들기: the yarn check, Kim), until the reader goes on to the shape */
  intro?: ReactNode;
  /** open on the shape, the yarn check put aside */
  startShape?: boolean;
  /** phones (Kim's 시안 B): what is put together, in one line beside the way on (코스터: "하트 · 폭 10cm · 6단") */
  sum?: string;
}

type Tool = "rotate" | "pan";
const MATS: [YarnMaterial, string][] = [["cotton", "면"], ["wool", "울"], ["cashmere", "캐시미어"], ["alpaca", "알파카"], ["mohair", "모헤어"], ["angora", "앙고라"], ["sleep", "수면사"], ["chenille", "셔닐"], ["boucle", "부클레"],
  ["fur", "털실"], ["scrub", "수세미실"], ["linen", "리넨"], ["silk", "실크"], ["raffia", "라피아"], ["tshirt", "패브릭얀"], ["ribbon", "리본얀"], ["jute", "황마"], ["cord", "코드사"], ["nylon", "나일론"], ["metal", "메탈사"]];
const Ic = ({ d, s = 22 }: { d: string; s?: number }) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;
const EDIT_D = "M4 20l1-4.5L16.5 4a2 2 0 0 1 2.8 0l.7.7a2 2 0 0 1 0 2.8L8.5 19zM14.5 6l3.5 3.5";
const HINT ="드래그 돌리기 · 스크롤 확대 · 스페이스+드래그 옮기기";

/** how light a colour is, 0 (black) to 1 (white) */
const lum = (h?: string) => { if (!h || !/^#[0-9a-f]{6}$/i.test(h)) return 1; const n = parseInt(h.slice(1), 16), c = [n >> 16 & 255, n >> 8 & 255, n & 255].map(v => { v /= 255; return v <= .04 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; };

/** 탄성's words: firm to very limp */
export const softWord = (k: number) => k < .6 ? "단단하게" : k < .9 ? "조금 단단하게" : k <= 1.15 ? "실 그대로" : k < 1.7 ? "흐물흐물" : k < 3 ? "아주 흐물흐물" : "훌렁훌렁";

const Opt = ({ on, onClick, children, label }: { on?: boolean; onClick: () => void; children: ReactNode; label?: string }) => <button type="button" className="yw-opt" aria-pressed={on} aria-label={label} title={label} onClick={onClick}>{children}</button>;
/** one labelled control on the top bar: its name above, the choices joined in one woven strip under it */
const Group = ({ name, children, plain }: { name: string; children: ReactNode; plain?: boolean }) => (
  <div className={"yw-grp" + (plain ? " is-plain" : "")} role="group" aria-label={name}><span className="yw-grp-n" aria-hidden="true">{name}</span><span className="yw-seg">{children}</span></div>
);

/** 바인더: the tabs, + and 불러오기 (a list under it; 지우기 asks once, in the row) */
function Binder({ b, name }: { b: NonNullable<WorkExtra["binder"]>; name?: WorkExtra["name"] }) {
  const [list, setList] = useState<false | "menu" | "load">(false), [sure, setSure] = useState<string | null>(null);
  return (
    <div className="yw-binder">
      <div className="yw-tabs" role="tablist" aria-label="만들던 도안">
        {b.tabs.map(t => (
          <span key={t.id} className={"yw-tabd" + (t.on ? " is-on" : "")}>
            {/* the open one: its name written right on the tab (작품 이름, faint until given) */}
            {t.on && name
              ? <input className="yw-tabname" role="tab" aria-selected="true" aria-label="작품 이름" value={name.value} maxLength={40} placeholder="작품 이름" autoComplete="off" spellCheck={false}
                  size={Math.max(6, Math.min(18, (name.value || "작품 이름").length + 2))} onChange={e => name.onChange(e.target.value)} onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); e.currentTarget.blur(); } }} />
              : <button type="button" role="tab" aria-selected={t.on} title={t.name} onClick={() => { if (!t.on) b.pick(t.id); }}>{t.name}</button>}
            {b.tabs.length > 1 && <button type="button" className="yw-tabx" aria-label={t.name + " 탭 닫기"} title="탭 닫기 (불러오기로 다시 열 수 있습니다)" onClick={() => b.close(t.id)}>×</button>}
          </span>
        ))}
        {/* + (Kim): a new one, or one being made brought back - asked in a small menu */}
        <span className="yw-load">
          <button type="button" className="yw-tabadd" aria-label="도안 추가" title="새로 만들기 · 만들던 도안 불러오기" aria-expanded={!!list} onClick={() => { setList(v => v ? false : "menu"); setSure(null); }}>+</button>
          {list === "menu" && (
            <div className="yw-loadlist yw-addmenu" role="menu" aria-label="도안 추가">
              <button type="button" role="menuitem" onClick={() => { setList(false); b.add(); }}><b>새로 만들기</b><small>빈 도안에서 시작합니다</small></button>
              <button type="button" role="menuitem" onClick={() => setList("load")}><b>만들던 도안 불러오기{b.closed.length ? ` (${b.closed.length})` : ""}</b><small>닫아 둔 도안을 다시 엽니다</small></button>
            </div>
          )}
          {list === "load" && (
          <div className="yw-loadlist" role="dialog" aria-label="만들던 도안 불러오기">
            <p className="yw-loadh"><button type="button" className="nb-link st-muted" onClick={() => setList("menu")}>←</button> 만들던 도안 불러오기</p>
            {b.closed.length ? (
              <ul>{b.closed.map(e => (
                <li key={e.id}>
                  {sure === e.id
                    ? <><span className="yw-loadq">이 도안을 지우시겠습니까?</span><button type="button" className="nb-link" onClick={() => { b.remove(e.id); setSure(null); }}>지우기</button><button type="button" className="nb-link st-muted" onClick={() => setSure(null)}>취소</button></>
                    : <><button type="button" className="yw-loadname" onClick={() => { b.pick(e.id); setList(false); }}><b>{e.name}</b><small>{e.when}</small></button><button type="button" className="nb-link st-muted" onClick={() => setSure(e.id)}>지우기</button></>}
                </li>
              ))}</ul>
            ) : <p className="yw-loadnone">닫아 둔 도안이 없습니다. 탭의 ×로 닫거나 새로 시작한 도안이 여기에 모입니다.</p>}
          </div>
          )}
        </span>
      </div>
    </div>
  );
}

/** the sizes on the stage (three columns): a thin line with its ends marked, and a small label - the size the pattern
 *  is made for, and its own stitches or rows where it has that count. (TODO: 손잡이 is not drawn - the 3D does not say
 *  where the handle stands on the screen) */
function Sizes({ rules, cm, counts, dim, cnt, el }: { rules: YarnRule[]; cm: (i: number) => number | undefined; counts: WorkDesk["counts"]; dim: boolean; cnt: boolean; el: React.RefObject<HTMLCanvasElement | null> }) {
  const W = el.current?.clientWidth ?? 0, H = el.current?.clientHeight ?? 0;
  return (
    <svg className="yd-sizes" aria-hidden="true">
      {rules.map((r, i) => {
        const up = Math.abs(r.y2 - r.y1) > Math.abs(r.x2 - r.x1), name = i === 0 ? "가로" : up ? "높이" : "세로";
        const t = [dim ? `${name} ${cm(i) ?? r.cm}cm` : "", cnt ? counts[i] ?? "" : ""].filter(Boolean).join(" · ");
        if (!t) return null;
        const L = Math.hypot(r.x2 - r.x1, r.y2 - r.y1) || 1, nx = -(r.y2 - r.y1) / L * 6, ny = (r.x2 - r.x1) / L * 6;
        const w = [...t].reduce((n, c) => n + (/[가-힣]/.test(c) ? 10.8 : /[0-9a-z]/.test(c) ? 6.6 : 4.6), 0) + 24, mx = (r.x1 + r.x2) / 2, my = (r.y1 + r.y2) / 2;
        const x = Math.max(w / 2 + 8, Math.min(W - w / 2 - 8, up ? Math.max(r.x1, r.x2) + 12 + w / 2 : mx)), y = Math.max(18, Math.min(H - (W < 590 ? 118 : 78), my));
        return <g key={i}><line x1={r.x1} y1={r.y1} x2={r.x2} y2={r.y2} /><line x1={r.x1 - nx} y1={r.y1 - ny} x2={r.x1 + nx} y2={r.y1 + ny} /><line x1={r.x2 - nx} y1={r.y2 - ny} x2={r.x2 + nx} y2={r.y2 + ny} />
          <rect x={x - w / 2} y={y - 12} width={w} height="24" rx="4" /><text x={x} y={y + 4.5} textAnchor="middle">{t}</text></g>;
      })}
    </svg>
  );
}

export default function YarnWorkspace({ pattern, onClose, extra }: { pattern: YarnPattern; onClose: () => void; extra?: WorkExtra }) {
  const root = useRef<HTMLDivElement>(null), cv = useRef<HTMLCanvasElement>(null), backRef = useRef<HTMLSpanElement>(null), viewer = useRef<YarnViewer | null>(null);
  const shown = useRef<YarnPattern>(pattern), latest = useRef(pattern); latest.current = pattern;
  const moveEx = useRef(extra?.onExtraMove); moveEx.current = extra?.onExtraMove;
  const [pickEx, setPickEx] = useState<{ k: string; x: number; y: number } | null>(null), [swap, setSwap] = useState(false), [moveHint, setMoveHint] = useState(false);
  useEffect(() => { if (!moveHint) return; const t = setTimeout(() => setMoveHint(false), 3500); return () => clearTimeout(t); }, [moveHint]);
  const leaveT = useRef(0), overPick = useRef(false);
  const { setChat } = useApp();
  const [tool, setTool] = useState<Tool>("rotate"), [ruler, setRuler] = useState(false);
  // 도안 만들기 on wide screens (Kim, 12/1): three columns - the list, the stage, the inputs (yarn-desk.css)
  const wide = useWide(), dk = wide ? extra?.making?.desk : undefined, deskOn = !!dk;
  // there, 치수 and 코 · 단 수 are written on the piece, each on or off at the left
  const [dimOn, setDimOn] = useState(true), [cntOn, setCntOn] = useState(true);
  const wantRule = deskOn ? dimOn || cntOn : ruler, wantRuleRef = useRef(wantRule); wantRuleRef.current = wantRule;
  // 옮기기: dragging moves the piece instead of turning it (as Space held does), until pressed again
  const panRef = useRef(false), [panOn, setPanOn] = useState(false);
  const togglePan = () => { const on = !panRef.current, t = on ? "pan" : "rotate"; panRef.current = on; setPanOn(on); setTool(t); viewer.current?.setTool(t); window.dispatchEvent(new CustomEvent("yc:tool", { detail: t })); };
  // 크기 틀: the piece's box on the screen, and the pull on it while a handle is dragged
  const [frameOn, setFrameOn] = useState(false), [box, setBox] = useState<[number, number, number, number] | null>(null), [pull, setPull] = useState<{ fx: number; fy: number } | null>(null);
  const resize = useRef(extra?.onResize); resize.current = extra?.onResize;
  const toggleFrame = () => { const on = !frameOn; setFrameOn(on); viewer.current?.setFrame(on); if (!on) { setBox(null); setPull(null); } };
  // Ctrl+T (Cmd+T is the browser's own): the frame on and off, as in drawing tools
  useEffect(() => { if (!extra?.onResize) return; const f = (e: KeyboardEvent) => { if (e.ctrlKey && !e.metaKey && e.key.toLowerCase() === "t") { e.preventDefault(); toggleFrame(); } }; window.addEventListener("keydown", f); return () => window.removeEventListener("keydown", f); });
  const grab = (hx: -1 | 0 | 1, hy: -1 | 0 | 1) => (e: React.PointerEvent) => {
    if (!box) return; e.preventDefault(); e.stopPropagation();
    const [l, t, r, b] = box, cx = (l + r) / 2, w = (r - l) / 2, h = b - t, sx = e.clientX, sy = e.clientY; let cur = { fx: 1, fy: 1 };
    const move = (m: PointerEvent) => {
      const fx = hx ? Math.max(.4, Math.min(2.5, (w + (m.clientX - sx) * hx) / w)) : 1, fy = hy ? Math.max(.4, Math.min(2.5, (h - (m.clientY - sy)) / h)) : 1;
      cur = hx && hy ? { fx: Math.max(fx, fy) === 1 ? Math.min(fx, fy) : (Math.abs(fx - 1) > Math.abs(fy - 1) ? fx : fy), fy: 0 } : { fx, fy };
      if (hx && hy) cur.fy = cur.fx; setPull(cur); void cx;
    };
    const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); setPull(null); if (Math.abs(cur.fx - 1) > .02 || Math.abs(cur.fy - 1) > .02) resize.current?.(cur.fx, cur.fy); };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up);
  };
  const [view, setView] = useState<"yarn" | "holo">("yarn");
  const [info, setInfo] = useState<YarnInfo | null>(null);
  const [rules, setRules] = useState<YarnRule[] | null>(null);
  useEffect(() => { viewer.current?.setRuler(wantRule); if (!wantRule) setRules(null); }, [wantRule]);
  const [noGL, setNoGL] = useState(false);
  const [builtMs, setBuiltMs] = useState<number | null>(null), [busy, setBusy] = useState(true);
  // the yarn check first - unless the yarn is set already (opened again from 확인: straight to the shape)
  const [intro, setIntro] = useState(!!extra?.intro && !extra?.startShape);
  // a piece made from a drawing shows at once, beside it (Kim): the yarn check steps aside
  useEffect(() => { const f = () => setIntro(false); window.addEventListener("yw:shape", f); return () => window.removeEventListener("yw:shape", f); }, []);
  // the yarn again (Kim: from the shape too): the yarn check on the stage, the yarn's section on the right
  useEffect(() => {
    const f = () => { setIntro(true); setTimeout(() => toSec("#yw-yarn"), 60); };
    window.addEventListener("yw:yarncheck", f); return () => window.removeEventListener("yw:yarncheck", f);
  }, []);
  // the stage dark by default (Kim), and light by itself when the yarn picked is dark (it would sink into the
  // dark); the reader can still pick either, until the yarn's colour changes again
  const yarnDark = lum(pattern.colors?.[0]) < .22;
  const [dark, setDark] = useState(!yarnDark);
  // (three columns: what was picked there is kept, and stands for every piece)
  const bgKept = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    if (bgKept.current === undefined) { try { bgKept.current = localStorage.getItem("iyarn.yw.bg"); } catch { bgKept.current = null; } }
    setDark(deskOn && bgKept.current ? bgKept.current === "dark" : !yarnDark);
  }, [yarnDark, deskOn]);
  const pickBg = (d: boolean) => { setDark(d); if (!deskOn) return; bgKept.current = d ? "dark" : "light"; try { localStorage.setItem("iyarn.yw.bg", bgKept.current); } catch {} };
  // the stage's bar (Kim, 시안 A: 앞 옆 위 뒤 and the magnifiers in one line, the rest under ⋯, moved by its grip):
  // where it was put (shares of the free room across and down; none: the top right corner), the ⋯ list, and the
  // keys line shown once, the first time a piece is on the stage
  const barKey = deskOn ? "iyarn.yw.dbar" : "iyarn.yw.bar";
  const bar = useRef<HTMLDivElement>(null), [barAt, setBarAt] = useState<[number, number] | null>(() => { try { const v = JSON.parse(localStorage.getItem(barKey) || "null"); return Array.isArray(v) && v.length === 2 ? [v[0], v[1]] : null; } catch { return null; } });
  const [barMore, setBarMore] = useState(false), [keysOn, setKeysOn] = useState(false);
  const barGrab = (e: React.PointerEvent) => {
    const el = bar.current, par = el?.offsetParent as HTMLElement | null; if (!el || !par) return;
    e.preventDefault(); (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const pr = par.getBoundingClientRect(), r = el.getBoundingClientRect(), x0 = r.left - pr.left, y0 = r.top - pr.top, sx = e.clientX, sy = e.clientY;
    const free = () => [Math.max(1, pr.width - r.width), Math.max(1, pr.height - r.height)];
    const move = (ev: PointerEvent) => { const [fw, fh] = free(); setBarAt([Math.max(0, Math.min(1, (x0 + ev.clientX - sx) / fw)), Math.max(0, Math.min(1, (y0 + ev.clientY - sy) / fh))]); };
    const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); setBarAt(v => { try { localStorage.setItem(barKey, JSON.stringify(v)); } catch {} return v; }); };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up);
  };
  const barHome = () => { setBarAt(null); try { localStorage.removeItem(barKey); } catch {} };
  useEffect(() => { if (!barMore) return; const f = (e: PointerEvent) => { if (!bar.current?.contains(e.target as Node)) setBarMore(false); }; window.addEventListener("pointerdown", f, true); return () => window.removeEventListener("pointerdown", f, true); }, [barMore]); // (in the capture: the screen keeps presses to itself)
  // the yarn is set (Kim: the yarn first, then what to make): the page is told, and asks what to make
  const yarnSet = () => window.dispatchEvent(new Event("yw:yarnset"));
  // a section brought into view inside the right column only (scrollIntoView moved the page under this screen too)
  const toSec = (sel: string) => {
    setSecOn(sel.replace("#yw-", "")); // phones show one section at a time: that one
    const col = root.current?.querySelector<HTMLElement>(".yw-mkbody"), el = root.current?.querySelector<HTMLElement>(sel); if (!col || !el) return;
    col.scrollTo({ top: col.scrollTop + el.getBoundingClientRect().top - col.getBoundingClientRect().top, behavior: "smooth" });
  };
  const toShape = () => { setIntro(false); yarnSet(); setTimeout(() => toSec("#yw-draw"), 60); };
  // X / Esc: asked first when something changed (Kim); the window's own Esc goes back to the work
  const leaveRef = useRef(extra?.leave); leaveRef.current = extra?.leave;
  const [leaving, setLeaving] = useState(false), leavingRef = useRef(false); leavingRef.current = leaving;
  // closed and kept: the piece as it looks now is kept as its picture (이어서 하기 shows it, Kim)
  const closeWithShot = () => { if (viewer.current && shown.current !== latest.current) { viewer.current.setPattern(latest.current); shown.current = latest.current; } /* the yarn check held a change back: taken before the picture */ const u = !empty ? viewer.current?.snapshot() : null; if (u) extra?.onShot?.(u); onClose(); };
  // Kim (11/25: x 누르면 저장하고 나갈 건지 확인해): asked every time there is a work to keep, changed or not
  const [leaveChanged, setLeaveChanged] = useState(false);
  const tryClose = () => { if (leaveRef.current) { setLeaveChanged(!!leaveRef.current.changed()); setLeaving(true); } else closeWithShot(); };
  const tryCloseRef = useRef(tryClose); tryCloseRef.current = tryClose;
  useEffect(() => { if (leaving && !extra?.name) root.current?.querySelector<HTMLElement>(".yw-leave-acts > :last-child")?.focus(); }, [leaving]); // eslint-disable-line react-hooks/exhaustive-deps

  // the book stops, the page stays still, the way back takes the focus; Esc closes, Tab stays inside
  useEffect(() => {
    bookPause.set(true);
    const prev = document.body.style.overflow; document.body.style.overflow = "hidden";
    // the page under this screen stays where it was (Kim: the book was left under the bar): going to a section here
    // scrolls the page too, so its place is put back on the way out
    const sx = window.scrollX, sy = window.scrollY;
    // in the next frame, once the screen has been laid out: asked for here, the browser laid the whole new screen
    // out on the spot to answer (0.15s of the opening)
    const focusF = requestAnimationFrame(() => backRef.current?.querySelector("button")?.focus());
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof Element && e.target.closest(".aic-root")) return;
      // (.mg: 칸으로 그리기's board over this screen - its own Esc closes it, Tab stays in it)
      const pop = root.current?.querySelector<HTMLElement>(".yw-leave, .sk-pop, .mg");
      if (e.key === "Escape") { if (pop && !leavingRef.current) return; e.preventDefault(); e.stopPropagation(); if (leavingRef.current) setLeaving(false); else tryCloseRef.current(); return; }
      if (e.key !== "Tab" || !root.current) return;
      e.stopPropagation();
      const f = [...(pop ?? root.current).querySelectorAll<HTMLElement>('button, input, [tabindex="0"]')].filter(x => !x.hasAttribute("disabled") && x.tabIndex >= 0 && x.offsetParent !== null);
      if (!f.length) return;
      const i = f.indexOf(document.activeElement as HTMLElement), j = e.shiftKey ? (i <= 0 ? f.length - 1 : i - 1) : (i < 0 || i === f.length - 1 ? 0 : i + 1);
      e.preventDefault(); f[j].focus();
    };
    // Space held = move (as in drawing tools); not while typing
    const typing = (t: EventTarget | null) => t instanceof HTMLElement && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable);
    const spaceDown = (e: KeyboardEvent) => { if (e.code !== "Space" || typing(e.target)) return; e.preventDefault(); if (!e.repeat) { viewer.current?.setTool("pan"); setTool("pan"); } };
    const spaceUp = (e: KeyboardEvent) => { if (e.code !== "Space") return; const t = panRef.current ? "pan" : "rotate"; viewer.current?.setTool(t); setTool(t); };
    window.addEventListener("keydown", onKey, true); window.addEventListener("keydown", spaceDown); window.addEventListener("keyup", spaceUp);
    return () => { cancelAnimationFrame(focusF); window.removeEventListener("keydown", onKey, true); window.removeEventListener("keydown", spaceDown); window.removeEventListener("keyup", spaceUp); document.body.style.overflow = prev; bookPause.set(false); window.scrollTo(sx, sy); requestAnimationFrame(() => window.scrollTo(sx, sy)); };
  }, [onClose]);

  // the engine: made once, disposed on the way out. Phones (Kim, 11/25: 모바일에서 3D를 틀면 자꾸 꺼진다): while the
  // yarn check shows its own 3D, this one is not made - two 3D views at once ran the phone's graphics memory out
  // and the browser closed the page; it is made when the check gives way to the shape (and let go if it comes back)
  // Nothing picked yet (the stage is empty, its canvas hidden): no 3D is made for a piece nobody chose - it used to
  // be built whole behind the empty stage. Made when the first piece is picked, and kept from then on.
  const [started, setStarted] = useState(!extra?.empty);
  useEffect(() => { if (!extra?.empty) setStarted(true); }, [extra?.empty]);
  const hold = !started || (intro && typeof window !== "undefined" && matchMedia("(max-width: 767.98px)").matches);
  useEffect(() => {
    if (hold) return;
    let gone = false;
    import("./engine").then(({ createYarnViewer, hasWebGL }) => {
      if (gone || !cv.current) return;
      const p = latest.current;
      const v = hasWebGL() ? createYarnViewer(cv.current, p, { phone: matchMedia("(max-width: 767.98px)").matches, fit: true, onInfo: setInfo, onBuilt: setBuiltMs, onBusy: setBusy, onRuler: setRules, onFrame: setBox, onExtraMove: (k, x, y) => moveEx.current?.(k, x, y),
        // a press is for moving it (Kim): let go without moving, the tools stay put away
        onExtraPick: () => { setPickEx(null); },
        // the pointer on one (Kim): its tools show above it; off it, they go after a moment (time to reach them).
        // Pressed: straight into moving it, the tools put away
        onExtraHover: (k, x, y) => {
          if (leaveT.current) { clearTimeout(leaveT.current); leaveT.current = 0; }
          if (!k) { leaveT.current = window.setTimeout(() => { if (!overPick.current) setPickEx(null); }, 700); return; }
          const r = cv.current?.getBoundingClientRect(); if (r) setPickEx(p => p?.k === k ? p : (setSwap(false), { k, x: x - r.left, y: y - r.top }));
        },
        onExtraGrab: () => { setPickEx(null); setSwap(false); } }) : null;
      if (!v) { setNoGL(true); return; }
      viewer.current = v; shown.current = p;
      if (wantRuleRef.current) v.setRuler(true);
      if (panRef.current) v.setTool("pan");
    });
    return () => { gone = true; viewer.current?.dispose(); viewer.current = null; };
  }, [hold]);
  // the pattern changed in a panel: colour and material at once, the shape after 0.2s of quiet
  // while the yarn check covers the stage with its own 3D, this one waits (one 3D at a time works on a change -
  // both used to build the yarn again on every colour and material); it takes the latest when the check steps aside
  useEffect(() => {
    const v = viewer.current; if (!v || intro || pattern === shown.current) return;
    const key = (p: YarnPattern) => JSON.stringify([{ ...p.shape, stitch: undefined }, p.yarnMm, p.hookMm]);
    if (key(pattern) === key(shown.current)) { v.setPattern(pattern); shown.current = pattern; return; }
    const t = setTimeout(() => { v.setPattern(pattern); shown.current = pattern; }, 200);
    return () => clearTimeout(t);
  }, [pattern, intro]);

  const toggleRuler = () => { const on = !ruler; setRuler(on); viewer.current?.setRuler(on); if (!on) setRules(null); };
  const show = (v: "yarn" | "holo") => { setView(v); viewer.current?.setView(v); };
  const look = (v: YarnLook) => viewer.current?.look(v);
  const zoomBy = (f: number) => { if (intro) window.dispatchEvent(new CustomEvent("yc:zoom", { detail: f })); else viewer.current?.zoom(f); };
  const editNow = () => { const go = extra?.onEdit; if (!go) return; onClose(); go(); };
  const mk = extra?.making, empty = !!extra?.empty;
  // the keys line (드래그 돌리기 · 스크롤 확대 · 스페이스+드래그 옮기기): once, for a few seconds, the first time a piece is here
  useEffect(() => {
    if (empty || intro) return; let seen = false; try { seen = !!localStorage.getItem("iyarn.yw.keys"); } catch {} if (seen) return;
    setKeysOn(true); try { localStorage.setItem("iyarn.yw.keys", "1"); } catch {}
    const t = setTimeout(() => setKeysOn(false), 6000); return () => clearTimeout(t);
  }, [empty, intro]);
  // a short notice (Kim: 덜 선택된 경우 알림, 곧바로 사라지게) and the phones' folded panel (Kim: 전체적으로 닫아둘 수 있게)
  const [note, setNote] = useState(""), noteT = useRef(0), [folded, setFolded] = useState(false);
  const grabY = useRef<number | null>(null);
  // phones (Kim: 바인더 안에 바인더 - 실, 바늘, 무늬 테스트 / 모양, 다른 실로 보기): the sheet's sections as a second row of
  // index tabs, one section shown at a time; the first of the part's sections when the part changes
  const secIds = mk ? mk.sections.map(x => x.id).join("|") : "";
  const [secOn, setSecOn] = useState<string | null>(null);
  const curSec = mk && mk.sections.some(x => x.id === secOn) ? secOn : mk?.sections[0]?.id ?? null;
  useEffect(() => { setSecOn(null); }, [secIds]);
  const toSection = (id: string) => { setSecOn(id); body.current?.scrollTo({ top: 0 }); };
  // a place in the yarn's section, or the needle's (the gauge): the section first, then down to it
  const downTo = (sel: string) => { const col = body.current, all = col?.querySelectorAll<HTMLElement>(sel), el = all?.[all.length - 1]; if (col && el) col.scrollTo({ top: col.scrollTop + el.getBoundingClientRect().top - col.getBoundingClientRect().top - 12, behavior: "smooth" }); };
  const toPlace = (sec: string, sel: string, wait = 0) => setTimeout(() => { setSecOn(sec); setTimeout(() => downTo(sel), 80); }, wait);
  const shapeNow = !!mk?.tabs?.[1]?.on;
  const toGauge = () => { if (shapeNow) mk?.tabs?.[0]?.onClick(); toPlace("needle", ".nb-mygauge", shapeNow ? 260 : 0); };
  const say = (t: string) => { setNote(t); clearTimeout(noteT.current); noteT.current = window.setTimeout(() => setNote(""), 1800); };
  // the index shows which section is being read (the column scrolls; the index stays)
  const body = useRef<HTMLDivElement>(null), [cur, setCur] = useState(0), [more, setMore] = useState(false);
  useEffect(() => {
    const el = body.current; if (!el) return;
    // once a frame at most, and in the frame (not in the middle of React putting the screen in: every such ask made
    // the browser lay the whole column out again - 0.3s of the opening)
    let q = 0;
    const f = () => { if (!q) q = requestAnimationFrame(() => { q = 0; measure(); }); };
    const measure = () => {
      const secs = [...el.querySelectorAll<HTMLElement>(".yw-sec")], top = el.getBoundingClientRect().top + 24; let k = 0; secs.forEach((x, i) => { if (x.getBoundingClientRect().top <= top) k = i; }); if (el.scrollTop + el.clientHeight >= el.scrollHeight - 4) k = secs.length - 1; setCur(k);
      // more below (Kim: 아래로 향하는 화살표 - so it is plain the list goes on)
      setMore(el.scrollHeight - el.scrollTop - el.clientHeight > 28);
    };
    f(); el.addEventListener("scroll", f, { passive: true });
    const ro = new ResizeObserver(f); ro.observe(el); if (el.firstElementChild) ro.observe(el.firstElementChild);
    const mo = new MutationObserver(f); mo.observe(el, { childList: true, subtree: true });
    return () => { cancelAnimationFrame(q); el.removeEventListener("scroll", f); ro.disconnect(); mo.disconnect(); };
  }, [mk?.sections.length]);
  const size = empty ? "" : extra?.caption ?? (!info ? "" : (info.round ? `지름 약 ${info.widthCm}cm` : `약 ${info.widthCm} × ${info.depthCm}cm`) + (info.heightCm ? ` · 높이 약 ${info.heightCm}cm` : ""));

  return createPortal(<>
    <div className="yw-dim" aria-hidden="true" />
    <div ref={root} className={"yw" + (mk ? " yw-mk" : "") + (dk ? " yw-desk" : "")} role="dialog" aria-modal="true" aria-label="3D 작업 화면" data-built-ms={builtMs ?? undefined}
      onClick={e => e.stopPropagation()} onMouseDown={e => e.stopPropagation()} onPointerDown={e => e.stopPropagation()} onKeyDown={e => e.stopPropagation()} onSubmit={e => e.stopPropagation()}>
      <div className="yw-top">
        {/* with the binder, the piece's name is written on its own tab (Kim: the binder's title) */}
        {extra?.binder ? <Binder b={extra.binder} name={extra.name} />
          : extra?.name
          ? <label className="yw-name yw-name-in"><span className="sr">작품 이름</span>
              <input value={extra.name.value} maxLength={40} placeholder="작품 이름" autoComplete="off" spellCheck={false}
                onChange={e => extra.name!.onChange(e.target.value)} onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); e.currentTarget.blur(); } }} />
              {/* what it is, beside a given name only (Kim: no name - just "작품 이름", faint) */}
              {extra.sub && extra.name.value.trim() && extra.name.value.trim() !== extra.sub && <small>{extra.sub}</small>}</label>
          : <p className="yw-name">{extra?.title ?? "3D 미리 보기"}{extra?.sub && <small>{extra.sub}</small>}</p>}
        {/* three columns: the two steps in the middle of the top bar */}
        {dk && mk?.tabs && <nav className="yd-steps" aria-label="단계">{mk.tabs.map((t, i) => (
          <button key={t.label} type="button" aria-current={t.on ? "step" : undefined} onClick={t.onClick}><b aria-hidden="true">{i + 1}</b>{t.label}</button>
        ))}</nav>}
        {/* the way back as a plain X at the right end (Kim), 도안 수정하기 beside it; the view tools are on the stage */}
        <span ref={backRef} className="yw-x">
          {extra?.onEdit && <button type="button" className="yw-act yw-edit" onClick={editNow}><Ic s={18} d={EDIT_D} />도안 수정하기</button>}
          {dk ? <button type="button" className="yd-back" title="닫기 (Esc)" onClick={tryClose}>책으로 돌아가기</button>
            : <button type="button" aria-label={(extra?.backLabel ?? "돌아가기").replace(/[←\s]+/, "").trim() + " 돌아가기"} title="닫기 (Esc)" onClick={tryClose}><Ic s={22} d="M6 6l12 12M18 6L6 18" /></button>}
        </span>
      </div>


      {leaving && (
        <div className="yw-leave" role="alertdialog" aria-modal="true" aria-labelledby="yw-leave-q" onClick={e => { if (e.target === e.currentTarget) setLeaving(false); }}>
          <div className="yw-leave-card">
            <p id="yw-leave-q" className="yw-leave-q">{leaveChanged ? "바꾼 내용을 저장하시겠습니까?" : "저장하고 나가시겠습니까?"}</p>
            {leaveChanged && <p className="yw-leave-sub">저장하지 않으면 3D를 열었을 때의 도안으로 돌아갑니다.</p>}
            {/* the name it is kept under (Kim: 저장명 물어봐) - the piece's own name, changeable here */}
            {extra?.name && <label className="yw-leave-name"><span>저장할 이름</span>
              <input value={extra.name.value} maxLength={40} placeholder="작품 이름 (비우면 자동으로)" autoComplete="off" spellCheck={false} autoFocus
                onChange={e => extra.name!.onChange(e.target.value)} onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); setLeaving(false); closeWithShot(); } }} /></label>}
            <div className="yw-leave-acts">
              <button type="button" className="nb-link st-muted" onClick={() => setLeaving(false)}>계속 만들기</button>
              <ClothLabel side="back" type="button" onClick={() => { leaveRef.current?.drop(); setLeaving(false); onClose(); }}>저장 안 함</ClothLabel>
              <ClothLabel side="next" type="button" onClick={() => { setLeaving(false); closeWithShot(); }}>저장</ClothLabel>
            </div>
          </div>
        </div>
      )}
      {dk && mk && <WorkLeft desk={dk} sections={mk.sections} cur={curSec} onSection={toSection} shape={shapeNow} onGauge={toGauge}
        canSize={!empty && !intro && !noGL} dim={dimOn} cnt={cntOn} onDim={() => setDimOn(v => !v)} onCnt={() => setCntOn(v => !v)} />}
      <div className={"yw-stage" + (dark ? " is-dark" : "")}>
        {dk && <>
          <p className="yd-what">{intro ? "지금까지의 도안 3D" : "완성 모양 3D"}</p>
          <div className="yd-view">
            <button type="button" className="yd-moon" aria-label={dark ? "배경 밝게" : "배경 어둡게"} title={dark ? "배경 밝게" : "배경 어둡게"} onClick={() => pickBg(!dark)}>
              <Ic s={16} d={dark ? "M12 8a4 4 0 1 0 0 8a4 4 0 0 0 0-8zM12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3L7 7M17 17l1.7 1.7M5.3 18.7L7 17M17 7l1.7-1.7" : "M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"} /></button>
            {/* the yarn as it knits up, or the piece itself: the two 3D views the screen has */}
            <div className="yd-seg" role="group" aria-label="3D 보기">
              <button type="button" aria-pressed={intro} onClick={() => setIntro(true)}>지금까지의 도안</button>
              <button type="button" aria-pressed={!intro} disabled={empty} title={empty ? "모양에서 뜰 것을 고르면 볼 수 있습니다" : undefined} onClick={() => setIntro(false)}>완성 모양</button>
            </div>
          </div>
        </>}
        {intro && extra?.intro && (
          <div className="yw-intro">
            {extra.intro}
          </div>
        )}
        {noGL ? <p className="yw-nogl">이 기기에서는 3D 보기를 쓸 수 없습니다.</p>
          : <canvas ref={cv} onPointerDown={() => setPickEx(null)} className={"yw-canvas" + (tool === "pan" ? " is-pan" : "")} aria-label="완성 모양 3D" style={empty ? { visibility: "hidden" } : undefined} />}
        {/* a picked button or label (Kim: 클릭해서 크기를 조절하거나 옮기기): its size and 빼기, beside it */}
        {pickEx && extra?.extraTools && (
          <div className="yw-pick" style={{ left: pickEx.x, top: pickEx.y }} role="group" aria-label="고른 장식"
            onPointerEnter={() => { overPick.current = true; if (leaveT.current) { clearTimeout(leaveT.current); leaveT.current = 0; } }}
            onPointerLeave={() => { overPick.current = false; if (!swap) leaveT.current = window.setTimeout(() => setPickEx(null), 500); }}>
            <b>{extra.extraTools.name(pickEx.k)}</b>
            <button type="button" aria-label="작게" onClick={() => extra.extraTools!.size(pickEx.k, 1 / 1.15)}>−</button>
            <button type="button" aria-label="크게" onClick={() => extra.extraTools!.size(pickEx.k, 1.15)}>+</button>
            <button type="button" aria-expanded={swap} onClick={() => setSwap(v => !v)}>교체</button>
            {/* 이동 (Kim): the tools step aside and say how - press on it and drag */}
            <button type="button" onClick={() => { setPickEx(null); setMoveHint(true); }}>이동</button>
            <button type="button" onClick={() => { extra.extraTools!.remove(pickEx.k); setPickEx(null); }}>빼기</button>
            <button type="button" aria-label="닫기" onClick={() => setPickEx(null)}>×</button>
            {/* 교체 (Kim): another picture of the same kind in its place - chosen, the tools close */}
            {swap && <div className="yw-swap"><ExtraPicker label="다른 것으로 교체" wide={!extra.extraTools.isButton(pickEx.k)}
              groups={extra.extraTools.isButton(pickEx.k) ? [["단추", BUTTONS]] : LABEL_GROUPS.map(([g, l]): [string, typeof l] => [g + " 라벨", l])}
              value={extra.extraTools.current(pickEx.k)} onPick={p => { extra.extraTools!.replace(pickEx.k, p.id); setSwap(false); setPickEx(null); }} /></div>}
          </div>
        )}
        {moveHint && <p className="yw-busy yw-movehint" role="status">장식을 눌러 끌면 옮겨집니다</p>}
        {/* 코스터 모양 in 구조 (Kim's 시안): the steps at the top left, in the colours its rounds are drawn in, and the
            dot that marks where a stitch's height changes */}
        {view === "holo" && pattern.guide && !empty && !intro && (
          <ol className="yw-guide" aria-label="뜨는 단계">
            {pattern.guide.steps.map((t, i) => pattern.guide!.bands.includes(i) ? <li key={t}><i style={{ background: GUIDE_HEX[i] }} />{t}</li> : null)}
            {pattern.guide.marks.length > 0 && <li><i className="yw-guide-mk" style={{ background: "#8B6064" }} />코 높이가 바뀌는 자리</li>}
          </ol>
        )}
        {/* 생성 중 (Kim): while a shape is being made, said on the stage */}
        {busy && !noGL && !empty && !intro && <p className="yw-busy" role="status"><i aria-hidden="true" />생성 중…</p>}
        {/* the lower right (Kim): 제작 시뮬레이션 (the piece made round by round) just left of Yarni */}
        <div className="yw-corner">
          {!noGL && !empty && !intro && <button type="button" className="yw-act yw-sim" title="한 단씩 떠 올라가는 모습을 보여 드립니다" onClick={() => { setIntro(false); viewer.current?.playDraw(); }}><Ic s={18} d="M7 4.5v15l12-7.5z" />제작 시뮬레이션</button>}
          {!dk && <button type="button" className="ai-badge yw-badge" aria-label="Yarni에게 물어보기" onClick={() => setChat(c => ({ ...c, open: true }))}>
            <span className="ai-badge__label" aria-hidden="true">Yarni에게 물어보기</span>
          </button>}
        </div>
        {dk && <button type="button" className="yd-btn yd-yarni" onClick={() => setChat(c => ({ ...c, open: true }))}>Yarni에게 물어보기</button>}
        {/* the stage's bar (Kim, 시안 A): its grip, the four directions, the magnifiers and ⋯ in one line; under ⋯ how
            it is shown, the background, 실 설정, 치수, 크기 틀, the look inside and the bar's own place back. Moved by
            its grip and kept where it was let go */}
        {!noGL && (
          <div ref={bar} className={"yw-dock yw-bar" + (barAt ? " is-moved" : "") + (barAt && barAt[1] > .5 ? " is-low" : "")} style={barAt ? { left: `${barAt[0] * 100}%`, top: `${barAt[1] * 100}%`, right: "auto", translate: `${-barAt[0] * 100}% ${-barAt[1] * 100}%` } : undefined}>
            <div className="yw-dock-tools yw-barrow" role="toolbar" aria-label="3D 보기">
              <button type="button" className="yw-grip" aria-label="막대 옮기기" title="끌어서 옮기기" onPointerDown={barGrab}><Ic s={16} d="M7.6 6a1.4 1.4 0 1 0 2.8 0a1.4 1.4 0 1 0 -2.8 0M13.6 6a1.4 1.4 0 1 0 2.8 0a1.4 1.4 0 1 0 -2.8 0M7.6 12a1.4 1.4 0 1 0 2.8 0a1.4 1.4 0 1 0 -2.8 0M13.6 12a1.4 1.4 0 1 0 2.8 0a1.4 1.4 0 1 0 -2.8 0M7.6 18a1.4 1.4 0 1 0 2.8 0a1.4 1.4 0 1 0 -2.8 0M13.6 18a1.4 1.4 0 1 0 2.8 0a1.4 1.4 0 1 0 -2.8 0" /></button>
              {!dk && !empty && !intro && <>
                <Opt onClick={() => look("front")}>앞</Opt><Opt onClick={() => look("side")}>옆</Opt><Opt onClick={() => look("top")}>위</Opt><Opt onClick={() => look("back")}>뒤</Opt>
                <i className="yw-views-sep" aria-hidden="true" />
              </>}
              {dk && <Opt on={panOn} onClick={togglePan}>옮기기</Opt>}
              <Opt label="확대" onClick={() => zoomBy(.8)}>{dk ? "확대" : <Ic s={16} d="M10.5 4a6.5 6.5 0 1 0 0 13a6.5 6.5 0 0 0 0-13zM15.5 15.5l5 5M10.5 8v5M8 10.5h5" />}</Opt>
              <Opt label="축소" onClick={() => zoomBy(1.25)}>{dk ? "축소" : <Ic s={16} d="M10.5 4a6.5 6.5 0 1 0 0 13a6.5 6.5 0 0 0 0-13zM15.5 15.5l5 5M8 10.5h5" />}</Opt>
              <Opt label="처음 각도로" onClick={() => { if (intro) window.dispatchEvent(new Event("yc:home")); else viewer.current?.home(); }}>{dk ? "처음 각도로" : <Ic s={16} d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />}</Opt>
              {!dk && <i className="yw-views-sep" aria-hidden="true" />}
              <Opt on={barMore} label="더 보기" onClick={() => setBarMore(v => !v)}>{dk ? "더 보기" : <Ic s={16} d="M3.9 12a1.6 1.6 0 1 0 3.2 0a1.6 1.6 0 1 0 -3.2 0M10.4 12a1.6 1.6 0 1 0 3.2 0a1.6 1.6 0 1 0 -3.2 0M16.9 12a1.6 1.6 0 1 0 3.2 0a1.6 1.6 0 1 0 -3.2 0" />}</Opt>
            </div>
            {barMore && (
              <div className="yw-dock-tools yw-barmenu" role="group" aria-label="더 보기">
                {dk && !empty && !intro && <Group name="보는 방향" plain><Opt onClick={() => look("front")}>앞</Opt><Opt onClick={() => look("side")}>옆</Opt><Opt onClick={() => look("top")}>위</Opt><Opt onClick={() => look("back")}>뒤</Opt></Group>}
                <Group name="보기"><Opt on={view === "yarn"} onClick={() => show("yarn")}>실</Opt><Opt on={view === "holo"} onClick={() => show("holo")}>구조</Opt></Group>
                {!dk && <Group name="배경"><Opt on={!dark} onClick={() => pickBg(false)}>밝게</Opt><Opt on={dark} onClick={() => pickBg(true)}>어둡게</Opt></Group>}
                <div className="yw-acts" role="group" aria-label="도구">
                  {/* (실 설정 left out - Kim: 모양's 실 설정으로 돌아가기 and the 실 설정 tab are the way there) */}
                  {!dk && <button type="button" className="yw-act" aria-pressed={ruler} onClick={toggleRuler}><Ic s={18} d="M3.5 8h17a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-17a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1zM6.5 8v3M10.5 8v4M14.5 8v3M18.5 8v4" />치수</button>}
                  {extra?.onResize && !empty && <button type="button" className="yw-act" aria-pressed={frameOn} title="크기 틀 (Ctrl+T)" onClick={toggleFrame}><Ic s={18} d="M5 5h14v14H5zM3 3h4v4H3zM17 3h4v4h-4zM3 17h4v4H3zM17 17h4v4h-4z" />크기 틀</button>}
                  {!empty && !intro && <button type="button" className="yw-act" onClick={() => { look("inside"); setBarMore(false); }}>안쪽 보기</button>}
                  {barAt && <button type="button" className="yw-act" onClick={barHome}>막대 처음 자리로</button>}
                </div>
              </div>
            )}
            {keysOn && !empty && !intro && !ruler && !frameOn && <p className="yw-hint yw-keys"><span><kbd>드래그</kbd> 돌리기</span><span><kbd>스크롤</kbd> 확대</span><span><kbd>스페이스+드래그</kbd> 옮기기</span></p>}
          </div>
        )}
        {!noGL && !empty && !intro && ((ruler && !dk) || frameOn) && <p className="yw-hint">{frameOn ? "틀의 옆 손잡이는 가로, 위 손잡이는 높이, 모서리는 전체 크기를 바꿉니다" : ruler ? "가로와 높이를 cm로 보여 드립니다" : HINT}</p>}
        {box && frameOn && !empty && !intro && (() => {
          const [l, t, r, b] = box, cx = (l + r) / 2, w = (r - l) / 2 * (pull?.fx ?? 1), h = (b - t) * (pull?.fy ?? 1), st = { left: cx - w, top: b - h, width: w * 2, height: h };
          return (
            <div className={"yw-frame" + (pull ? " is-pull" : "")} style={st}>
              <i className="h-l" onPointerDown={grab(-1, 0)} title="가로" /><i className="h-r" onPointerDown={grab(1, 0)} title="가로" /><i className="h-t" onPointerDown={grab(0, 1)} title="높이" />
              <i className="h-tl" onPointerDown={grab(-1, 1)} title="전체 크기" /><i className="h-tr" onPointerDown={grab(1, 1)} title="전체 크기" />
              {pull && <b>{pull.fx !== 1 && pull.fy !== 1 ? `전체 ${Math.round(pull.fx * 100)}%` : pull.fx !== 1 ? `가로 ${Math.round(pull.fx * 100)}%` : `높이 ${Math.round(pull.fy * 100)}%`}</b>}
            </div>
          );
        })()}
        {dk && rules && wantRule && !empty && !intro && <Sizes rules={rules} cm={i => extra?.dims?.[i]} counts={dk.counts} dim={dimOn} cnt={cntOn} el={cv} />}
        {!dk && rules && ruler && !empty && (
          <svg className="yw-rules" aria-hidden="true">
            {rules.map((r, i) => {
              const mx = (r.x1 + r.x2) / 2, my = (r.y1 + r.y2) / 2, t = `${extra?.dims?.[i] ?? r.cm}cm`, w = t.length * 8 + 16;
              return <g key={i}><line x1={r.x1} y1={r.y1} x2={r.x2} y2={r.y2} /><circle cx={r.x1} cy={r.y1} r="3" /><circle cx={r.x2} cy={r.y2} r="3" />
                <rect x={mx - w / 2} y={my - 12} width={w} height="24" rx="4" /><text x={mx} y={my + 5} textAnchor="middle">{t}</text></g>;
            })}
          </svg>
        )}
      </div>

      {mk ? (
        <form className={"yw-right yw-mkr" + (folded ? " is-folded" : "")} noValidate onSubmit={e => { e.preventDefault(); e.stopPropagation(); if (mk.blocked && mk.missing) say(mk.missing); if (!mk.blocked && extra?.onShot) { const u = viewer.current?.snapshot(); if (u) extra.onShot(u); } mk.done(); }}>
          <nav className="yw-index" aria-label="항목">
            {/* phones: a grab bar on the sheet's top, as Yarni's sheet has (Kim) - pulled down it folds the whole panel
                away, pulled up (or tapped) it opens again */}
            <button type="button" className="yw-fold" aria-expanded={!folded} aria-label={folded ? "설정 펼치기" : "설정 접기"}
              onPointerDown={e => { grabY.current = e.clientY; }}
              onPointerUp={e => { const dy = e.clientY - (grabY.current ?? e.clientY); grabY.current = null; setFolded(v => dy > 24 ? true : dy < -24 ? false : !v); }}
              onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setFolded(v => !v); } }}><i aria-hidden="true" /></button>
            {mk.tabs ? mk.tabs.map((t, i) => <a key={t.label} href="#" className="yw-tab" aria-current={t.on ? "step" : undefined} onClick={e => { e.preventDefault(); setFolded(false); t.onClick(); }}><b>{i + 1}</b>{t.label}</a>) : mk.sections.map((x, i) => <a key={x.id} href={"#yw-" + x.id} aria-current={i === cur ? "location" : undefined} onClick={e => { e.preventDefault(); toSec("#yw-" + x.id); }}><b>{i + 1}</b>{x.title}</a>)}
          </nav>
          {(mk.sections.length > 1 || dk) && <nav className="yw-subtabs" aria-label="소제목">
            {mk.sections.map(x => <button key={x.id} type="button" className="yw-subtab" aria-current={x.id === curSec ? "true" : undefined} onClick={() => toSection(x.id)}>{x.title}{dk && x.note && x.id !== "draw" && <small>{x.note}</small>}</button>)}
          </nav>}
          <div className="yw-mkbody" ref={body}>
            {mk.sections.map((x, i) => (
              <section key={x.id} id={"yw-" + x.id} className={"yw-sec" + (x.id === curSec ? " is-cur" : "")} aria-labelledby={"yw-h-" + x.id}>
                <h2 id={"yw-h-" + x.id}><b aria-hidden="true">{i + 1}</b>{x.title}{x.note && <small>{x.note}</small>}</h2>
                {x.body}
              </section>
            ))}
            {more && <button type="button" className="yw-more" aria-label="아래에 더 있습니다" title="아래에 더 있습니다" onClick={() => body.current?.scrollBy({ top: body.current.clientHeight * .7, behavior: "smooth" })}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg></button>}
          </div>
          <div className={"yw-mkfoot" + (extra?.sum ? " has-sum" : "")}>
            {/* Kim (11/25: 쓸데없는 말 없애, 다 알아): no "다 정하셨으면 ..." under the button; only what is missing */}
            {dk && !shapeNow && <span className="yd-links">{dk.links.map(l => <button key={l.label} type="button" onClick={() => { l.run?.(); toPlace("yarn", l.to); }}>{l.label}</button>)}</span>}
            <span className="yw-mknote">{mk.blocked ? "정하지 않은 항목이 있습니다." : ""}</span>
            {extra?.sum && <span className="yw-mksum">{extra.sum}</span>}
            <ClothLabel side="next" type="submit" blocked={mk.blocked}>{mk.doneLabel}</ClothLabel>
          </div>
          {note && <p className="yw-toast" role="status">{note}</p>}
        </form>
      ) : (
      <div className="yw-right">
        {extra?.panel ?? (
          <section className="yw-pan" aria-label="실">
            <h3>실</h3>
            <dl className="yw-facts"><div><dt>굵기</dt><dd>{pattern.yarnMm}mm</dd></div><div><dt>바늘</dt><dd>{pattern.hookMm}mm</dd></div>
              <div><dt>실 종류</dt><dd>{MATS.find(([k]) => k === pattern.material)?.[1] ?? "—"}</dd></div>
              <div><dt>색</dt><dd><i className="yw-sw" style={{ background: pattern.colors[0] }} />{pattern.marl && <i className="yw-sw" style={{ background: pattern.marl, marginLeft: 6 }} />}</dd></div>
              {pattern.marl && <div><dt>합사</dt><dd>두 가닥</dd></div>}
              <div><dt>탄성</dt><dd>{softWord(pattern.softK ?? 1)}</dd></div></dl>
            {/* what it is made of, said only (Kim: no trying-on here); changes go through 도안 수정하기 */}
            {extra?.onEdit && <button type="button" className="yw-act yw-edit yw-pan-edit" onClick={editNow}><Ic s={18} d={EDIT_D} />도안 수정하기</button>}
          </section>
        )}
        {!!extra?.parts?.length && (
          <section className="yw-pan" aria-label="부분">
            <h3>부분<small>뜨는 순서대로</small></h3>
            <ol className="yw-parts">{extra.parts.map(([a, b], i) => <li key={i}><b>{i + 1}</b>{a}<span>{b}</span></li>)}</ol>
          </section>
        )}
      </div>
      )}

      {extra?.ask}
      <div className="yw-stat" aria-live="polite">
        <span>{empty ? "" : <>{size ? <b>{size}</b> : "모양을 계산하고 있습니다."}{info && <>{info.fit}</>}</>}</span>
        {/* Kim: the made piece is knitted fabric - it stretches, so it will not keep exactly this shape and size */}
        <span className="yw-stretch">실제 결과물은 뜨개 편물의 특성상 신축성 있게 만들어져, 크기와 모양이 화면과 조금 다를 수 있습니다.</span>
      </div>
    </div>
  </>, document.body);
}
