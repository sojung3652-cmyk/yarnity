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
}
const KEY = "iyarn.counter";
export const EMPTY: CounterState = { n: 0, link: null, st: 0, wake: false };

export function readCounter(): CounterState {
  const s = store.get<Partial<CounterState>>(KEY, {});
  return { n: Math.max(0, Math.round(s.n ?? 0)), link: s.link ?? null, st: Math.max(0, Math.round(s.st ?? 0)), wake: !!s.wake };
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
