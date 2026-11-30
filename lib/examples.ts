// 예시 도안 (Kim): patterns made with Yarnity that everyone sees on 나의 도안집, read-only until copied. Each is one file
// in data/example-patterns (a Project, as it is saved - the rows are not in it, they are worked out every time) with
// its photo of the same name in public/patterns; lib/examplesServer reads them while the site is built.
// Pure functions only: what a file holds, what is checked, what a copy starts with.
// An example is never the app's `active` work and is never put in iyarn.projects - only its copy is.
import { ITEM, itemIdOf } from "./items";
import { plan, withHandleStyle } from "./pattern";
import type { Project } from "./types";

/** `id`: the file's name (its address, /example/<id>); `work.id` is never a saved work's id ("ex-<id>") */
export interface Example { id: string; work: Project; /** a photo of it (public/patterns) */ photo?: string; /** its 3D picture (public/patterns/3d) */ shot?: string }
/** what is shown of it: the photo, else the 3D's picture */
export const pictureOf = (e: Example) => e.photo ?? e.shot;

export const EXAMPLE_ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** A work as an example: its own progress and measurements, and what only its maker needs (the repository is
 *  public), are left out. 내 게이지 (mySt10 / myRows10) stays: the pattern is worked out from it. */
export function toExample(p: Project): Project {
  const e = JSON.parse(JSON.stringify(p)) as Project;
  for (const k of ["memo", "shop", "lot", "editOf", "tryMat", "pausedAt", "coverAuto", "fromExample"] as const) delete e[k];
  e.moreColors?.forEach(c => { delete c.lot; });
  return { ...e, current: 0, measuredH: null, measuredW: null, status: "knitting", updatedAt: e.updatedAt ?? e.created };
}

/** the downloaded file's name (letters, digits and - only: it is a web address too; Kim may rename it) */
export const exampleFileName = (p: Project) => `${[itemIdOf(p), p.id].join("-").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")}.json`;
export const exampleJson = (p: Project) => JSON.stringify(toExample(p), null, 2) + "\n";

/** what is wrong with a file's contents, in words for the build's error (null: nothing) */
export function checkExample(raw: unknown): string | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return "도안 하나의 JSON이 아닙니다";
  const p = raw as Project;
  if (typeof p.name !== "string" || !p.name.trim()) return "이름(name)이 없습니다";
  if (p.item !== undefined && !(p.item in ITEM)) return `모르는 작품 종류(item)입니다: ${String(p.item)}`;
  if (!["coaster", "bag", "rows", "tube"].includes(p.object)) return "object 값이 맞지 않습니다";
  if (![p.a, p.b, p.h].every(n => typeof n === "number" && Number.isFinite(n) && n >= 0)) return "크기(a, b, h)가 숫자가 아닙니다";
  if (typeof p.hook !== "string" || typeof p.weight !== "string" || typeof p.shape !== "string") return "hook, weight, shape 중 빠진 값이 있습니다";
  if (typeof p.created !== "number") return "만든 날(created)이 없습니다";
  try {
    const rows = plan(withHandleStyle(p)).rows;
    if (rows.length < 2 || rows.some(r => !Number.isFinite(r.n))) return "단을 계산할 수 없습니다";
  } catch (e) { return `단을 계산할 수 없습니다 (${e instanceof Error ? e.message : String(e)})`; }
  return null;
}

/** a checked file's contents, as the pages use it */
export const readExample = (id: string, raw: Project, photo?: string, shot?: string): Example => {
  const w = toExample(raw);
  return { id, work: { ...w, id: "ex-" + id, item: itemIdOf(w) }, ...(photo ? { photo } : {}), ...(shot ? { shot } : {}) };
};

/** 내 도안으로 복사 · 뜨기 시작: a work of the reader's own, not started; `from`: the example's id */
export const copyOf = (w: Project, from: string, now = Date.now()): Project => ({
  ...(JSON.parse(JSON.stringify(w)) as Project), id: "p" + now.toString(36), current: 0, measuredH: null, measuredW: null,
  status: "knitting", pausedAt: null, created: now, updatedAt: now, fromExample: from,
});

/** the reader's own copy of an example that is not finished yet (the newest) - 뜨기 시작 goes on with it */
export const knittingOf = (projects: Project[], id: string): Project | null => projects.find(p => p.fromExample === id && p.status !== "done") ?? null;
