// 내 작업 보관 (My Page, Kim): everything Yarnity keeps in this browser as one .yarn file (JSON inside, `version` on
// top), and reading such a file back - added to what is here (the newer of the same work stays) or in place of it.
// Nothing is sent anywhere: the file is made and read in the browser (no fetch, data URLs are decoded by hand).
//
// What goes in:
//   local     every "iyarn." localStorage entry (works, the draft and its step, the binder, 뜬 날 log, gallery,
//             wishes, profile, chats and their unsent words, favourite colours, 3D pictures "iyarn.shot.<id>",
//             view choices) - except this feature's own record ("iyarn.archive": when it was last saved)
//   photos    IndexedDB "yarnity"/"photos": work, gallery, wish and profile pictures (data URLs)
//   imported  IndexedDB "yarnity"/"importedPatterns": 가져온 도안 with their pages / PDF (data URLs)
// Not in it: "book.fail" (a crash note) and "m.*" / sessionStorage (one-visit hints) - not the user's work.
//
// Later parts (Kim's 가져온 PDF 따라가기 may let the PDFs be left out): add a key to `Archive`, list it in `parts`,
// and read it as optional - files without it still load. `withPdf: false` already writes the 가져온 도안 without
// their PDF; reading keeps a PDF that is here when the file has none for that pattern.
import { allPhotos, openDb, putPhotos, type Photo } from "./photos";
import { allImported, putAllImported, type Imported } from "./imported";
import { inWorker } from "./archiveWorker";

export const ARCHIVE_VERSION = 1;
const META = "iyarn.archive";

type PhotoRec = { id: string; projectId: string; at: number; data: string };
type ImportedRec = Omit<Imported, "pages" | "pdf" | "coverBlob"> & { pages?: string[]; pdf?: string; coverBlob: string };
export interface Archive {
  version: number;
  app: "yarnity";
  kind?: "archive";
  at: number;
  /** which parts the file holds ("local", "photos", "imported", later more) */
  parts?: string[];
  /** false: the 가져온 도안 were saved without their PDF */
  withPdf?: boolean;
  local: Record<string, string>;
  photos: PhotoRec[];
  imported?: ImportedRec[];
}

// ---------- reading this browser
const ourKeys = () => {
  const out: string[] = [];
  for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith("iyarn.") && k !== META) out.push(k); }
  return out;
};
const parse = <T>(s: string | null | undefined, d: T): T => { if (s == null) return d; try { return JSON.parse(s) as T; } catch { return d; } };
const toDataUrl = (b: Blob) => new Promise<string>((res, rej) => {
  const r = new FileReader(); r.onload = () => res(r.result as string); r.onerror = () => rej(r.error); r.readAsDataURL(b);
});
function fromDataUrl(d: string): Blob {
  const m = /^data:([^;,]*)(;base64)?,(.*)$/s.exec(d);
  if (!m) throw new Error("not a data URL");
  const body = m[2] ? atob(m[3]) : decodeURIComponent(m[3]);
  const bytes = new Uint8Array(body.length);
  for (let i = 0; i < body.length; i++) bytes[i] = body.charCodeAt(i);
  return new Blob([bytes], { type: m[1] || "application/octet-stream" });
}
const safePhotos = async () => { try { return await allPhotos(); } catch { return [] as Photo[]; } };
const safeImported = async () => { try { return await allImported(); } catch { return [] as Imported[]; } };

/** rows knitted in all (the 뜬 날 log's days) - what the reminder compares with the last save */
const rowsIn = (local: (k: string) => string | null) => {
  const l = parse<{ days?: Record<string, number> }>(local("iyarn.log"), {});
  return Object.values(l.days ?? {}).reduce((s, n) => s + (Number(n) || 0), 0);
};

export interface Summary {
  works: number; imported: number;
  /** days with rows knitted (뜬 날), works and 가져온 도안 with a memo */
  days: number; memos: number;
  photos: number;
  /** favourite colours kept (실 색), works with a yarn or hook set */
  colors: number;
  /** the other things in it, in words */
  others: string[];
  at?: number;
}
function summarize(get: (k: string) => string | null, photos: { projectId: string }[], imported: { memo?: string; rowMemos?: Record<number, string> }[]): Summary {
  const works = parse<{ memo?: string }[]>(get("iyarn.projects"), []);
  const list = Array.isArray(works) ? works : [];
  const days = Object.values(parse<{ days?: Record<string, number> }>(get("iyarn.log"), {}).days ?? {}).filter(n => n > 0).length;
  // a work's memo, a 가져온 도안's memo and its 이 단 메모 (one per row, PDF 따라가기)
  const memos = list.filter(w => w?.memo?.trim()).length
    + imported.reduce((n, p) => n + (p.memo?.trim() ? 1 : 0) + Object.values(p.rowMemos ?? {}).filter(m => m?.trim()).length, 0);
  const colors = parse<unknown[]>(get("iyarn.favColors"), []);
  const others: string[] = [];
  const has = (k: string) => { const v = parse<unknown>(get(k), null); return Array.isArray(v) ? v.length > 0 : v != null && typeof v === "object" ? Object.keys(v).length > 0 : !!v; };
  if (has("iyarn.wish")) others.push("위시");
  if (has("iyarn.profile")) others.push("프로필");
  if (has("iyarn.chats")) others.push("Yarni 대화");
  if (has("iyarn.draft") || has("iyarn.binder")) others.push("만들던 도안");
  return {
    works: list.length, imported: imported.length, days, memos,
    // the 갤러리's pictures: a work's or a gallery record's (the avatar and wish pictures are counted apart)
    photos: photos.filter(p => !p.projectId.startsWith("profile:") && !p.projectId.startsWith("wish:")).length,
    colors: Array.isArray(colors) ? colors.length : 0, others,
  };
}

/** the pictures' owners only - walked by their index keys, so no picture is read (reading 30 of them held the
 *  page ~20ms as the window opened) */
async function photoOwners(): Promise<{ projectId: string }[]> {
  try {
    const db = await openDb();
    return await new Promise((res, rej) => {
      const out: { projectId: string }[] = [], t = db.transaction("photos"), c = t.objectStore("photos").index("project").openKeyCursor();
      c.onsuccess = () => { const k = c.result; if (k) { out.push({ projectId: String(k.key) }); k.continue(); } };
      t.oncomplete = () => { db.close(); res(out); };
      t.onerror = () => { db.close(); rej(t.error); };
    });
  } catch { return []; }
}
/** what a file made now would hold */
export async function currentSummary(): Promise<Summary> {
  const [photos, imported] = await Promise.all([photoOwners(), safeImported()]);
  return summarize(k => localStorage.getItem(k), photos, imported);
}
/** a file read, checked, and its pictures already Blobs (ready to be put in) */
export interface Loaded { version: number; at: number; withPdf?: boolean; local: Record<string, string>; photos: Photo[]; imported: Imported[] }
/** what a read file holds */
export function archiveSummary(a: Loaded): Summary {
  return { ...summarize(k => a.local[k] ?? null, a.photos, a.imported), at: a.at };
}

// ---------- the record of the last save, and the reminder
interface Meta { lastAt?: number; rows?: number; since?: number; sinceRows?: number; snoozeUntil?: number }
const readMeta = (): Meta => parse<Meta>(localStorage.getItem(META), {});
const writeMeta = (m: Meta) => { try { localStorage.setItem(META, JSON.stringify(m)); } catch { /* full: not kept */ } };
export const lastSavedAt = () => readMeta().lastAt ?? null;

/** "11월 17일 · 12일 전" (today: "오늘", yesterday: "어제") */
export function savedLine(at: number, now = Date.now()) {
  const d = new Date(at), a = new Date(d.getFullYear(), d.getMonth(), d.getDate()), n0 = new Date(now), b = new Date(n0.getFullYear(), n0.getMonth(), n0.getDate());
  const days = Math.round((b.getTime() - a.getTime()) / 864e5);
  return `${d.getMonth() + 1}월 ${d.getDate()}일 · ${days <= 0 ? "오늘" : days === 1 ? "어제" : `${days}일 전`}`;
}

export const REMIND_AFTER = 10 * 864e5, SNOOZE = 3 * 864e5;
/** The reminder, when it is due: 10 days or more since the last save (never saved: since Yarnity first saw work
 *  here) and the work changed since; not while 다음에 holds it back. `rows`: how much the row count moved. */
export async function reminderDue(now = Date.now()): Promise<{ days: number; rows: number; never: boolean } | null> {
  const m = readMeta();
  if (m.snoozeUntil && now < m.snoozeUntil) return null;
  const works = parse<{ updatedAt?: number; created?: number }[]>(localStorage.getItem("iyarn.projects"), []);
  const imported = await safeImported();
  if (!works.length && !imported.length) return null;
  const rows = rowsIn(k => localStorage.getItem(k));
  let since = m.lastAt, base = m.rows ?? 0;
  if (!since) {
    if (!m.since) { writeMeta({ ...m, since: now, sinceRows: rows }); return null; }
    since = m.since; base = m.sinceRows ?? 0;
  }
  if (now - since < REMIND_AFTER) return null;
  const moved = Math.abs(rows - base);
  const changed = moved > 0
    || works.some(w => (w.updatedAt ?? w.created ?? 0) > since!)
    || imported.some(p => (p.updatedAt ?? p.createdAt ?? 0) > since!);
  if (!changed) return null;
  return { days: Math.floor((now - since) / 864e5), rows: moved, never: !m.lastAt };
}
export function snoozeReminder(now = Date.now()) { writeMeta({ ...readMeta(), snoozeUntil: now + SNOOZE }); }

// ---------- making the file
/** yarnity-보관-MMDD.yarn */
export function archiveName(d = new Date()) { return `yarnity-보관-${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}.yarn`; }

export async function makeArchive(opts: { withPdf?: boolean } = {}): Promise<Blob> {
  const withPdf = opts.withPdf ?? true;
  const local: Record<string, string> = {};
  for (const k of ourKeys()) local[k] = localStorage.getItem(k) ?? "";
  const [photos, imported] = await Promise.all([safePhotos(), safeImported()]);
  const at = Date.now();
  // put together in a worker (lib/archiveWorker.ts: on the page it froze the screen); on the page only if no worker
  const job = inWorker<{ ok: boolean; blob?: Blob }>({ op: "make", version: ARCHIVE_VERSION, at, withPdf, local,
    photos: photos.map(p => ({ id: p.id, projectId: p.projectId, at: p.at, blob: p.blob })), imported });
  if (job) { try { const r = await job; if (r.ok && r.blob) return r.blob; } catch { /* the page does it below */ } }
  return makeHere(at, withPdf, local, photos, imported);
}
async function makeHere(at: number, withPdf: boolean, local: Record<string, string>, ph: Photo[], im: Imported[]): Promise<Blob> {
  const photos = await Promise.all(ph.map(async p => ({ id: p.id, projectId: p.projectId, at: p.at, data: await toDataUrl(p.blob) })));
  const imported = await Promise.all(im.map(async p => ({
    ...p, coverBlob: await toDataUrl(p.coverBlob),
    pages: p.pages ? await Promise.all(p.pages.map(toDataUrl)) : undefined,
    pdf: withPdf && p.pdf ? await toDataUrl(p.pdf) : undefined,
  })));
  // `version` first (Kim: 맨 위에 version 값)
  const a: Archive = { version: ARCHIVE_VERSION, app: "yarnity", kind: "archive", at, parts: ["local", "photos", "imported"], withPdf, local, photos, imported };
  return new Blob([JSON.stringify(a)], { type: "application/json" });
}

/** the file was handed to the browser: remember when, and the row count then (for the reminder) */
export function markSaved(now = Date.now()) {
  const m = readMeta();
  writeMeta({ lastAt: now, rows: rowsIn(k => localStorage.getItem(k)), since: m.since, sinceRows: m.sinceRows });
}

// ---------- reading a file
const isStr = (v: unknown): v is string => typeof v === "string";
const isData = (v: unknown) => isStr(v) && v.startsWith("data:");
export type ReadResult = { ok: true; loaded: Loaded } | { ok: false; why: "bad" | "broken" };
/** A file read, checked through and its pictures decoded - in a worker (lib/archiveWorker.ts), on the page only if
 *  no worker can be made. "bad": not a Yarnity file; "broken": one, but a picture in it cannot be read. Nothing here
 *  is changed by reading. The older 내 데이터 .json (프로필 설정's 내보내기) has the same shape and reads too. */
export async function readArchive(file: File): Promise<ReadResult> {
  const job = inWorker<ReadResult | { ok: false; why: "error" }>({ op: "read", file, max: ARCHIVE_VERSION });
  if (job) { try { const r = await job; if (r.ok || r.why !== "error") return r as ReadResult; } catch { /* the page does it below */ } }
  const a = await readArchiveHere(file);
  if (!a) return { ok: false, why: "bad" };
  try {
    return { ok: true, loaded: {
      version: a.version ?? 1, at: a.at ?? 0, withPdf: a.withPdf, local: a.local,
      photos: a.photos.map(p => ({ id: p.id, projectId: p.projectId, at: p.at, blob: fromDataUrl(p.data) })),
      imported: (a.imported ?? []).map(p => ({ ...p, coverBlob: fromDataUrl(p.coverBlob), pages: p.pages ? p.pages.map(fromDataUrl) : undefined, pdf: p.pdf ? fromDataUrl(p.pdf) : undefined })),
    } };
  } catch { return { ok: false, why: "broken" }; }
}
/** the checks on the page (the same as the worker's) */
async function readArchiveHere(file: File): Promise<Archive | null> {
  try {
    if (file.size > 1024 * 1024 * 1024) return null;
    const a = JSON.parse(await file.text()) as Archive;
    if (!a || typeof a !== "object" || a.app !== "yarnity") return null;
    if (a.version !== undefined && (typeof a.version !== "number" || a.version > ARCHIVE_VERSION)) return null;
    if (!a.local || typeof a.local !== "object" || Array.isArray(a.local) || !Array.isArray(a.photos)) return null;
    if (!Object.entries(a.local).every(([k, v]) => k.startsWith("iyarn.") && isStr(v))) return null;
    // the works must be a list of works with an id
    const works = parse<unknown>(a.local["iyarn.projects"], []);
    if (!Array.isArray(works) || !works.every(w => w && typeof w === "object" && isStr((w as { id?: unknown }).id))) return null;
    if (!a.photos.every(p => p && isStr(p.id) && isStr(p.projectId) && typeof p.at === "number" && isData(p.data))) return null;
    if (a.imported !== undefined && (!Array.isArray(a.imported) || !a.imported.every(p => p && isStr(p.id) && isData(p.coverBlob)
      && (p.pages === undefined || (Array.isArray(p.pages) && p.pages.every(isData))) && (p.pdf === undefined || isData(p.pdf))))) return null;
    return a;
  } catch { return null; }
}

// ---------- putting it back
export type Mode = "add" | "replace";
type Stamped = { id: string; updatedAt?: number; updated?: number; at?: number; createdAt?: number; created?: number };
const stamp = (x: Stamped) => x.updatedAt ?? x.updated ?? x.at ?? x.createdAt ?? x.created ?? 0;
const isIdList = (v: unknown): v is Stamped[] => Array.isArray(v) && v.every(x => x && typeof x === "object" && isStr((x as Stamped).id));
/** two lists by id: the more recently changed of the same id stays; the file's new ones are added. `won`: the ids
 *  whose file copy was kept. */
function byId<T extends Stamped>(here: T[], file: T[], won?: Set<string>): T[] {
  const out = [...here], at = new Map(here.map((x, i) => [x.id, i]));
  for (const f of file) {
    const i = at.get(f.id);
    if (i === undefined) { out.push(f); won?.add(f.id); }
    else if (stamp(f) > stamp(out[i])) { out[i] = f; won?.add(f.id); }
  }
  return out;
}

/** "지금 것에 더하기": the localStorage entries joined key by key */
function addLocal(here: Record<string, string>, file: Record<string, string>): Record<string, string> {
  const out = { ...here }, wonWorks = new Set<string>();
  // the works first: which ones came from the file decides whose 3D picture is kept
  if (file["iyarn.projects"]) {
    const h = parse<unknown>(here["iyarn.projects"], []), f = parse<unknown>(file["iyarn.projects"], []);
    if (isIdList(f)) out["iyarn.projects"] = JSON.stringify(byId(isIdList(h) ? h : [], f, wonWorks));
  }
  for (const [k, fv] of Object.entries(file)) {
    if (k === "iyarn.projects" || k === META) continue;
    const hv = here[k];
    if (hv === undefined) { out[k] = fv; continue; }
    if (k.startsWith("iyarn.shot.")) { if (wonWorks.has(k.slice(11))) out[k] = fv; continue; }
    const h = parse<unknown>(hv, null), f = parse<unknown>(fv, null);
    if (k === "iyarn.log" && h && f && typeof h === "object" && typeof f === "object") {
      // 뜬 날: the same days may be in both (one browser saved, then went on) - the larger count of a day, not the sum
      type L = { days?: Record<string, number>; ms?: number; doneAt?: Record<string, number> };
      const a = h as L, b = f as L, days = { ...a.days };
      for (const [d, n] of Object.entries(b.days ?? {})) days[d] = Math.max(days[d] ?? 0, n);
      out[k] = JSON.stringify({ days, ms: Math.max(a.ms ?? 0, b.ms ?? 0), doneAt: { ...b.doneAt, ...a.doneAt } });
    } else if (k === "iyarn.binder" && h && f && typeof h === "object" && typeof f === "object") {
      const a = h as { list?: Stamped[] }, b = f as { list?: Stamped[] };
      if (isIdList(a.list) && isIdList(b.list)) out[k] = JSON.stringify({ ...a, list: byId(a.list, b.list) });
    } else if (isIdList(h) && isIdList(f)) {
      out[k] = JSON.stringify(byId(h, f)); // 갤러리, 위시, Yarni 대화
    } else if (h && f && typeof h === "object" && typeof f === "object" && !Array.isArray(h) && !Array.isArray(f) && k === "iyarn.chatDrafts") {
      out[k] = JSON.stringify({ ...(f as object), ...(h as object) });
    }
    // anything else (the draft, the profile, view choices): what is here stays
  }
  return out;
}

const snapshotLocal = () => { const s: Record<string, string> = {}; for (const k of ourKeys()) s[k] = localStorage.getItem(k) ?? ""; return s; };
function writeLocal(next: Record<string, string>) {
  for (const k of ourKeys()) if (!(k in next)) localStorage.removeItem(k);
  for (const [k, v] of Object.entries(next)) if (k.startsWith("iyarn.") && k !== META) localStorage.setItem(k, v);
}

/** Put a checked file into this browser. Everything was decoded before anything is written; if writing fails half
 *  way, what was here is put back and the error is thrown. */
export async function applyArchive(a: Loaded, mode: Mode): Promise<void> {
  // (decoded when it was read: a broken picture stopped it there, with nothing changed)
  const { photos, imported } = a;
  const [herePhotos, hereImported] = await Promise.all([safePhotos(), safeImported()]);
  const hereLocal = snapshotLocal();

  let nextLocal: Record<string, string>, nextPhotos: Photo[], nextImported: Imported[];
  if (mode === "replace") {
    nextLocal = Object.fromEntries(Object.entries(a.local).filter(([k]) => k !== META));
    nextPhotos = photos; nextImported = imported;
  } else {
    nextLocal = addLocal(hereLocal, a.local);
    // pictures are never changed once taken: the ones not here are added
    const have = new Set(herePhotos.map(p => p.id));
    nextPhotos = [...herePhotos, ...photos.filter(p => !have.has(p.id))];
    const mine = new Map(hereImported.map(p => [p.id, p]));
    nextImported = byId(hereImported, imported).map(p => (p.pdf || !mine.get(p.id)?.pdf ? p : { ...p, pdf: mine.get(p.id)!.pdf }));
  }
  try {
    await putPhotos(nextPhotos, true);
    await putAllImported(nextImported, true);
    writeLocal(nextLocal);
  } catch (e) {
    try { await putPhotos(herePhotos, true); await putAllImported(hereImported, true); writeLocal(hereLocal); } catch { /* as far as it goes */ }
    throw e;
  }
}
