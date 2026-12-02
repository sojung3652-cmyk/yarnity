// 단 세기 (Kim, 11/29): a row counter that works at once, with no work picked, and can be tied to a work in
// 나의 도안집. Kept in this browser (localStorage "iyarn.counter") so it is still there after the app is closed.
// Tied to a work, the count is that work's own progress (Project.current, as 따라 뜨기 keeps it).
import type { Row } from "./pattern";
import { store } from "./store";

export interface CounterState {
  /** rows finished (the row being worked is n + 1) */
  n: number;
  /** the work it counts for (나의 도안집), or null: counting on its own */
  link: string | null;
  /** stitches made in the row being worked (only while tied to a work) */
  st: number;
  /** keep the screen on while counting (Wake Lock) */
  wake: boolean;
  /** works counted here that are not in 나의 도안집 (Kim, 12/2: 이름만 정하고 추가): each keeps its own count */
  own: OwnCount[];
  /** the one of them being counted (null: a work of 나의 도안집, or counting on its own) */
  cur: string | null;
  /** a 가져온 도안 of 나의 도안집 being counted (Kim, 12/2): its own 지금 뜨는 단 is the count */
  imp: string | null;
}
export interface OwnCount { id: string; name: string; n: number }
const KEY = "iyarn.counter";
export const EMPTY: CounterState = { n: 0, link: null, st: 0, wake: false, own: [], cur: null, imp: null };

export function readCounter(): CounterState {
  const s = store.get<Partial<CounterState>>(KEY, {});
  const own = (Array.isArray(s.own) ? s.own : []).filter(o => o && typeof o.id === "string" && typeof o.name === "string")
    .map(o => ({ id: o.id, name: o.name.slice(0, 30), n: Math.max(0, Math.round(Number(o.n) || 0)) }));
  const cur = typeof s.cur === "string" && own.some(o => o.id === s.cur) ? s.cur : null;
  const imp = !cur && typeof s.imp === "string" ? s.imp : null;
  return { n: Math.max(0, Math.round(s.n ?? 0)), link: cur || imp ? null : s.link ?? null, st: Math.max(0, Math.round(s.st ?? 0)), wake: !!s.wake, own, cur, imp };
}
export const writeCounter = (s: CounterState) => store.set(KEY, s);

/** How many stitches one press of "코 +k" adds in a row: its repeat - the stitches of the bracket the row's words
 *  repeat ("[...] × 6", "(...) × 6", "... 6회 반복") when the row's stitches divide by the times - else 1. */
export function stitchStep(r: Pick<Row, "n" | "how"> & { wall?: { reps: number } }): number {
  const n = Math.round(r.n);
  if (n <= 1) return 1;
  if (r.wall?.reps && r.wall.reps > 1 && n % r.wall.reps === 0) return n / r.wall.reps;
  const m = r.how.match(/[×x]\s*(\d+)|(\d+)\s*회\s*반복/);
  const k = m ? Number(m[1] ?? m[2]) : 0;
  return k > 1 && n % k === 0 ? n / k : 1;
}

/** "12일 전" style ages are not needed here; the row the count stands on, for the screen's words */
export const rowNo = (n: number) => `${n + 1}단`;

/** 단 세기 from 나의 도안집 (Kim, 11/29: 마이페이지 도안북 페이지에, 웹은 팝업으로): asks components/counter/CounterHost
 *  to open it - a window over the page on the web, its own screen (/count) on phones; `work` ties it to that work */
export const openCounter = (work: string | null = null) => {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("yarnity:counter", { detail: { work } }));
};

/** 작품 추가 (Kim, 12/2): a work counted by its name alone, from 0, and counted at once */
export function addOwn(s: CounterState, name: string, now = Date.now()): CounterState {
  const nm = name.replace(/\s+/g, " ").trim().slice(0, 30);
  if (!nm) return s;
  const o: OwnCount = { id: "c" + now.toString(36), name: nm, n: 0 };
  return { ...s, own: [...s.own, o], cur: o.id, link: null, imp: null, st: 0 };
}
/** one of them taken away (its count goes with it); counting on its own if it was the one counted */
export const dropOwn = (s: CounterState, id: string): CounterState =>
  ({ ...s, own: s.own.filter(o => o.id !== id), cur: s.cur === id ? null : s.cur });
/** the count of what is counted now set to v: that work's own, or the plain one */
export const setOwnN = (s: CounterState, v: number): CounterState =>
  s.cur ? { ...s, own: s.own.map(o => (o.id === s.cur ? { ...o, n: v } : o)), st: 0 } : { ...s, n: v, st: 0 };
