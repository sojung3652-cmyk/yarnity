"use client";
// 내 작품 (나의 도안집): search, filter by status, sort, "선택" (delete several at once), and the works as books
// on shelves - five to a shelf, four or three when the page is narrower (the same covers as the phone's
// 도안집, components/BookCover.tsx). A book opens its details in a popup: its cover, where it is, what it is
// made with (LOT with copy), 도안 보기 / 사진 기록 / 이어서 뜨기, and the old ⋯ menu as small links
// (도안 고치기, 중단 / 다시 시작, 완성으로 표시, 이름 바꾸기, 복제, 삭제하기). Deleting asks first in a popup (DeleteAsk) and can be undone
// for 6 seconds. Light from the upper right: every shadow falls to the lower left (mine.css).
import Link from "next/link";
import { startEdit3d } from "@/lib/edit3d";
import { YarnPreviewButton } from "@/src/features/yarn3d/YarnPreviewButton";
import { useRouter } from "next/navigation";
import { startTransition, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useApp, type Removed } from "@/components/AppProvider";
import { useBook } from "@/components/Book/BookProvider";
import { BookCover, GoldDefs, ProgressBar, tagOf, whereOf } from "@/components/BookCover";
import { CopyLot } from "@/components/YarnInfo";
import { ClothPatch } from "@/components/diary/Diary";
import { ClothLabel } from "@/components/newbook/ClothLabel";
import { CoverPicker } from "@/components/diary/CoverPicker";
import { PhotoLog } from "@/components/PhotoLog";
import { dropOrphans, photoSummary } from "@/lib/photos";
import { ITEM, itemIdOf } from "@/lib/items";
import { STATUS_KO, statusOf, type Status } from "@/lib/status";
import type { Project } from "@/lib/types";
import { hookLabel, hookMmOf, yarnWeightText } from "@/lib/yarn";
import { importedLine, removeImported, useImported, type Imported } from "@/lib/imported";
import { ImportedCover } from "@/components/my/ImportedCover";
import "@/app/mine/mine.css";
import { GoldX } from "@/components/GoldX";
import { ShotOver } from "@/components/mine/ShotOver";
import { useShot } from "@/lib/useShot";
import { shots } from "@/lib/shots";
import { toYarnPattern } from "@/src/features/yarn3d/fromPattern";
import { shownPlan } from "@/lib/knit";
import { openCounter } from "@/lib/counter";
import { copyOf, type Example } from "@/lib/examples";
import { exportExample } from "@/lib/exampleExport";
import { usePhone } from "@/components/mobile/useMobile";
import { ExampleShelf } from "@/components/mine/Examples";
import { DeleteAsk } from "@/components/mine/DeleteAsk";

// 가져온 도안 (Kim): Yarnity's patterns and the imported ones on the same shelves; tabs 전체 / Yarnity 도안 /
// 가져온 도안 / 뜨는 중 / 완성 (an imported one not started counts as 뜨는 중, as a Yarnity one does)
type Filter = "all" | "yarnity" | "imported" | "knitting" | "done";
const FILTER_KO: Record<Filter, string> = { all: "전체", yarnity: "내 도안", imported: "가져온 도안", knitting: "뜨는 중", done: "완성" };
type Book = { y: Project; i?: undefined } | { i: Imported; y?: undefined };
const bookName = (b: Book) => (b.y ? b.y.name : b.i!.title);
const bookTime = (b: Book) => (b.y ? b.y.updatedAt ?? b.y.created : b.i!.updatedAt);
const bookMade = (b: Book) => (b.y ? b.y.created : b.i!.createdAt);
const bookStatus = (b: Book): Status => (b.y ? statusOf(b.y) : b.i!.status === "done" ? "done" : "knitting");
type Sort = "recent" | "created" | "name";
const SORT_KO: Record<Sort, string> = { recent: "최근에 뜬 순", created: "만든 순", name: "이름순" };

/** everything a search can match: name, item, yarn, materials, colour (+ number), LOT */
const haystack = (p: Project) => [p.name, ITEM[itemIdOf(p)].name, p.yarn, ...(p.materials ?? []), p.blend, p.colorName, p.colorNo, p.lot].filter(Boolean).join(" ").toLowerCase();

/** the search: what is typed shows at once, the shelves follow when the typing rests (every letter drew them all again) */
function SearchBox({ value, onValue }: { value: string; onValue: (v: string) => void }) {
  const [t, setT] = useState(value), timer = useRef(0);
  useEffect(() => { setT(value); }, [value]);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return <input id="mineSearch" className="mine-search" type="search" autoComplete="off" placeholder="찾기" value={t}
    onChange={e => { const v = e.target.value; setT(v); window.clearTimeout(timer.current); timer.current = window.setTimeout(() => startTransition(() => onValue(v)), v ? 160 : 0); }} />;
}

/** books per shelf from the shelves' width: 5, then 4, then 3 */
function useColumns() {
  const ref = useRef<HTMLDivElement>(null), [cols, setCols] = useState(5);
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return;
    // smaller books (Kim): seven to a shelf on a wide page, six, five, four as it narrows
  const fit = () => { const w = el.clientWidth; setCols(w >= 1080 ? 7 : w >= 900 ? 6 : w >= 720 ? 5 : w >= 480 ? 4 : 3); /* phones: 3 books a shelf */ };
    fit(); const ro = new ResizeObserver(fit); ro.observe(el); return () => ro.disconnect();
  });
  return [ref, cols] as const;
}

/** A work's details in a popup over the page: Esc, ✕ or the dim close it; focus stays inside while it is
 *  open and goes back to the book after; the page behind does not scroll. */
function Detail({ p, onClose, act, photos }: { p: Project; onClose: () => void; act: (a: string, v?: string) => void; photos?: number }) {
  const it = ITEM[itemIdOf(p)], st = statusOf(p), w = whereOf(p), box = useRef<HTMLDivElement>(null);
  const [asking, setAsking] = useState(false), [renaming, setRenaming] = useState(false), [name, setName] = useState(p.name);
  // the small actions live behind ··· at the top (Kim), a list that opens and closes
  const [more, setMore] = useState(false), moreOpen = useRef(false), phone = usePhone();
  moreOpen.current = more;
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null, body = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    box.current?.querySelector<HTMLElement>(".bk-x")?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); if (moreOpen.current) setMore(false); else onClose(); return; }
      if (e.key !== "Tab" || !box.current) return;
      const f = [...box.current.querySelectorAll<HTMLElement>("button, a[href], input, [tabindex]:not([tabindex='-1'])")].filter(x => !x.hasAttribute("disabled"));
      if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    };
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("keydown", key); document.body.style.overflow = body; back?.focus?.({ preventScroll: true }); };
  }, [onClose]);
  const yarn = [p.yarn, p.colorName ? p.colorName + (p.colorNo ? ` ${p.colorNo}` : "") : "", yarnWeightText(p) !== "—" ? yarnWeightText(p) : ""].filter(Boolean).join(" · ");
  const hook = hookLabel(hookMmOf(p));
  const menu: [string, string][] = [["edit", "도안 고치기"], st === "paused" ? ["unpause", "다시 시작하기"] : ["pause", "중단으로 옮기기"], ...(st !== "done" ? [["done", "완성으로 표시"] as [string, string]] : []), ["rename", "이름 바꾸기"], ["cover", "표지 바꾸기"], ["copy", "복제"]];
  const commit = () => { const n = name.trim().slice(0, 30); if (n && n !== p.name) act("rename-save", n); setRenaming(false); };
  const [picking, setPicking] = useState(false);
  // 완성 모양 (Kim: 팝업에서도 확인 가능하게): the 3D's front view, on the cover's place, by 표지 · 완성 모양 under it.
  // A kept picture is there at once; a work without one has its 3D built once off the screen (lib/useShot) - one
  // popup, one build - and only after the popup has opened, so its opening never waits on it.
  const after = p.updatedAt ?? 0, kept = useMemo(() => !!shots.get(p.id, after), [p.id, after]);
  const [go, setGo] = useState(false);
  useEffect(() => { const t = setTimeout(() => setGo(true), 400); return () => clearTimeout(t); }, []);
  const make = kept || go, pp = useMemo(() => (make ? shownPlan(p) : null), [make, p]);
  const shot = useShot(make ? p.id : undefined, p, pp, after);
  // a book opens on its finished picture (Kim, 11/30); while it is being made, the cover and a word for it
  const [face, setFace] = useState<"cover" | "shot">("shot"), [late, setLate] = useState(false);
  useEffect(() => { const t = setTimeout(() => setLate(true), 20000); return () => clearTimeout(t); }, []);
  const can3d = useMemo(() => !!pp && !!toYarnPattern(p, pp), [p, pp]), making = !shot && !late && can3d;
  return (
    <div className="bk-dim" onClick={onClose}>
      <div ref={box} className="bk-pop" role="dialog" aria-modal="true" aria-labelledby="bkName" onClick={e => { e.stopPropagation(); setMore(false); }}>
        <div className="bk-more">
          <button type="button" className="bk-more-btn" aria-label="더 보기" aria-haspopup="menu" aria-expanded={more} onClick={e => { e.stopPropagation(); setMore(v => !v); }}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.7" fill="currentColor" /><circle cx="12" cy="12" r="1.7" fill="currentColor" /><circle cx="19" cy="12" r="1.7" fill="currentColor" /></svg>
          </button>
          {more && (
            <div className="bk-more-menu" role="menu" onClick={e => e.stopPropagation()}>
              {menu.map(([k, t]) => <button key={k} type="button" role="menuitem" onClick={() => { setMore(false); if (k === "rename") { setName(p.name); setRenaming(true); } else if (k === "cover") setPicking(true); else act(k); }}>{t}</button>)}
              {/* Kim, `npm run dev` only (lib/exampleExport) */}
              {process.env.NODE_ENV === "development" && !phone && <button type="button" role="menuitem" className="ex-export" onClick={() => { setMore(false); exportExample(p); }}>예시 도안으로 내보내기</button>}
              <button type="button" role="menuitem" className="del-word" onClick={() => { setMore(false); setAsking(true); }}>삭제하기</button>
            </div>
          )}
        </div>
        <button type="button" className="bk-x" aria-label="닫기" onClick={onClose}><GoldX /></button>
        <div className="bk-pop-top">
          <div className="bk-pop-cover">
            <BookCover p={p} w={170} over={face === "shot" && shot ? <span className="bk-shot is-shown is-in">{/* eslint-disable-next-line @next/next/no-img-element */}<img src={shot} alt="" /></span> : undefined} />
            {/* the room is kept while the picture is being made, so nothing below moves when the two appear */}
            <div className="bk-face" role="group" aria-label="표지와 완성 모양">
              {making && <span className="bk-making" role="status">완성 모양을 준비하고 있습니다</span>}
              {shot && <>
                <button type="button" aria-pressed={face === "cover"} onClick={() => setFace("cover")}>표지</button>
                <button type="button" aria-pressed={face === "shot"} onClick={() => setFace("shot")}>완성 모양</button>
              </>}
            </div>
          </div>
          <div className="bk-pop-text">
            <p className="bk-pop-kind">{it.name} · <span className={"bk-pop-tag" + (tagOf(p) === "뜨는 중" ? " is-going" : "")}>{tagOf(p)}</span></p>
            {renaming ? (
              <input id="bkName" className="bk-rename" autoFocus maxLength={30} aria-label="새 이름" value={name} onChange={e => setName(e.target.value)} onBlur={commit}
                onKeyDown={e => { if (e.key === "Enter") commit(); if (e.key === "Escape") { e.stopPropagation(); setName(p.name); setRenaming(false); } }} />
            ) : <h2 id="bkName">{p.name}</h2>}
            <p className="bk-pop-where">{w.long}</p>
            <ProgressBar pct={w.pct} />
            <dl className="bk-info">
              {yarn && <div><dt>실</dt><dd>{yarn}</dd></div>}
              {hook && hook !== "—" && <div><dt>바늘</dt><dd>{hook}</dd></div>}
              {p.lot && <div><dt>LOT</dt><dd><b>{p.lot}</b> <CopyLot lot={p.lot} /></dd></div>}
            </dl>
          </div>
        </div>
        <div className="bk-pop-btns">
          {/* Girl's Diary (components/diary): two cloth patches, then the cloth label to knit */}
          <ClothPatch color="cream" href="/pattern" onClick={() => act("view")}>도안 보기</ClothPatch>
          <ClothPatch color="lavender" onClick={() => act("photos")}>{/* the pink cloth (Kim; "pink" draws the blue one) */}사진 기록{photos ? ` ${photos}` : ""}</ClothPatch>
          <YarnPreviewButton source={p} look="patch" onEdit={() => act("edit")} />
          {/* 단 세기 for this work (Kim: a place that makes sense - from the work itself) */}
          {!w.done && <ClothPatch color="cream" onClick={() => openCounter(p.id)}>단 카운터</ClothPatch>}
          {/* no lace buttons (Kim, 11/25): the linen cloth label the pattern page's 뜨기 시작 wears */}
          {w.done
            ? <ClothLabel side="next" type="button" onClick={() => act("again")}>다시 뜨기</ClothLabel>
            : <ClothLabel side="next" type="button" onClick={() => act("resume")}>{w.started ? `이어서 뜨기 · ${w.next}부터 →` : "뜨기 시작 →"}</ClothLabel>}
        </div>
        {asking && <DeleteAsk title="이 도안을 삭제하시겠습니까?" text={`${p.name} · 삭제 후 6초 안에는 되돌릴 수 있습니다.`} onCancel={() => setAsking(false)} onDelete={() => { setAsking(false); act("delete-now"); }} />}
        {picking && <CoverPicker p={p} onPick={id => { act("cover", id); setPicking(false); }} onClose={() => setPicking(false)} />}
      </div>
    </div>
  );
}

/** the shelves of 나의 도안집 (web): on My Page since the NavBar went to Home · New Pattern · Glossary · My Page */
/** `query`: the search box lives in My Page's header (its own box hides); `onNew`: a dashed + 새 도안 slot ends
 *  the shelves (Kim) */
const NONE: Example[] = [];
/** `onImport`: the new slot offers 만들기 · 가져오기 (Kim); `examples`: 예시 도안, a shelf of their own under 전체 - in no
 *  count, never picked */
export function MineList({ query, onNew, onImport, examples = NONE, head, top }: { query?: string; onNew?: () => void; onImport?: () => void; examples?: Example[];
  /** My Page on wide screens: its head with the search in it, and what stands between the tabs and the shelves */
  head?: (search: ReactNode) => ReactNode; top?: ReactNode } = {}) {
  const { ready, projects, setActive, updateProject, addProject, removeProjects, restoreProjects } = useApp();
  const router = useRouter(), book = useBook();
  const [ownQ, setQ] = useState(""), q = query ?? ownQ, [filter, setFilter] = useState<Filter>("all"), [sort, setSort] = useState<Sort>("recent");
  const [open, setOpen] = useState<string | null>(null);
  const [picking, setPicking] = useState(false), [picked, setPicked] = useState<string[]>([]), [askMany, setAskMany] = useState(false);
  const [undo, setUndo] = useState<{ r: Removed; n: number } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  const [shelvesRef, cols] = useColumns();

  // photos: how many each work has (shown on 사진 기록); the dialog's work
  const [photoN, setPhotoN] = useState<Record<string, number>>({});
  const [photoFor, setPhotoFor] = useState<string | null>(null);
  const loadPhotos = async () => {
    try { const s = await photoSummary(), c: Record<string, number> = {}; for (const [id, v] of Object.entries(s)) c[id] = v.n; setPhotoN(c); }
    catch { /* no IndexedDB (private mode) */ }
  };
  useEffect(() => { loadPhotos(); }, []);
  // photos of works deleted for good (no undo pending) are dropped
  useEffect(() => { if (ready && !undo) dropOrphans(projects.map(p => p.id)).catch(() => {}); }, [ready, undo, projects]);

  const imp = useImported();
  const books = useMemo<Book[]>(() => [...projects.map(y => ({ y })), ...imp.list.map(i => ({ i }))], [projects, imp.list]);
  const counts = useMemo(() => {
    const c: Record<Filter, number> = { all: books.length, yarnity: projects.length, imported: imp.list.length, knitting: 0, done: 0 };
    books.forEach(b => { const st = bookStatus(b); if (st === "knitting") c.knitting++; else if (st === "done") c.done++; });
    return c;
  }, [books, projects.length, imp.list.length]);
  const shown = useMemo(() => {
    const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const hay = (b: Book) => (b.y ? haystack(b.y) : [b.i!.title, b.i!.yarn, b.i!.memo].join(" ").toLowerCase());
    const pass = (b: Book) => filter === "all" ? true : filter === "yarnity" ? !!b.y : filter === "imported" ? !!b.i : bookStatus(b) === filter;
    const list = books.filter(b => pass(b) && words.every(w => hay(b).includes(w)));
    return [...list].sort((a, b) => sort === "name" ? bookName(a).localeCompare(bookName(b), "ko") : sort === "created" ? bookMade(b) - bookMade(a) : bookTime(b) - bookTime(a));
  }, [books, q, filter, sort]);
  const shownEx = useMemo(() => {
    const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return filter !== "all" || picking ? NONE : words.length ? examples.filter(e => words.every(w => haystack(e.work).includes(w))) : examples;
  }, [examples, filter, picking, q]);
  // the dashed + 새 도안 slot (null) after the last book
  const shelves = useMemo(() => { const all: (Book | null)[] = onNew && !q.trim() ? [...shown, null] : shown, out: (Book | null)[][] = []; for (let i = 0; i < all.length; i += cols) out.push(all.slice(i, i + cols)); return out; }, [shown, cols, onNew, q]);
  const [newMenu, setNewMenu] = useState(false);
  useEffect(() => {
    if (!newMenu) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setNewMenu(false); };
    const off = (e: MouseEvent) => { if (!(e.target as Element).closest?.(".my-newwrap")) setNewMenu(false); };
    document.addEventListener("keydown", esc); document.addEventListener("mousedown", off);
    return () => { document.removeEventListener("keydown", esc); document.removeEventListener("mousedown", off); };
  }, [newMenu]);
  const delPicked = () => {
    const ys = picked.filter(id => projects.some(p => p.id === id)), is = picked.filter(id => imp.list.some(p => p.id === id));
    if (ys.length) removed(removeProjects(ys));
    is.forEach(id => removeImported(id).catch(() => {}));
  };

  const removed = (r: Removed) => {
    if (timer.current) clearTimeout(timer.current);
    setUndo({ r, n: r.items.length }); timer.current = setTimeout(() => setUndo(null), 6000);
  };
  const act = (p: Project) => (a: string, v?: string) => {
    if (a === "resume") { setActive(p.id); if (statusOf(p) === "paused") updateProject(p.id, { status: "knitting", pausedAt: null }); router.push("/track"); }
    else if (a === "again") { // 다시 뜨기: a fresh copy to knit; the finished one keeps its record
      const now = Date.now(), id = "p" + now.toString(36);
      addProject({ ...p, id, current: 0, measuredH: null, measuredW: null, status: "knitting", pausedAt: null, created: now, updatedAt: now });
      setActive(id); router.push("/track");
    }
    else if (a === "view") setActive(p.id);
    else if (a === "cover" && v) updateProject(p.id, { cover: v, coverAuto: false });
    else if (a === "photos") setPhotoFor(p.id);
    else if (a === "edit") { setOpen(null); startEdit3d(); book.editHere(p.id); } // the book rises over this list; closing it comes back here
    else if (a === "pause") updateProject(p.id, { status: "paused", pausedAt: Date.now() });
    else if (a === "unpause") updateProject(p.id, { status: "knitting", pausedAt: null });
    else if (a === "done") updateProject(p.id, { status: "done", pausedAt: null });
    else if (a === "rename-save" && v) updateProject(p.id, { name: v });
    else if (a === "copy") { const now = Date.now(); addProject({ ...p, id: "p" + now.toString(36), name: `${p.name} (복제)`.slice(0, 30), current: 0, measuredH: null, measuredW: null, status: "knitting", pausedAt: null, created: now, updatedAt: now }); }
    else if (a === "delete-now") { setOpen(null); removed(removeProjects([p.id])); }
  };
  const openP = open ? projects.find(x => x.id === open) ?? null : null;

  if (!ready || !imp.ready) return null;
  if (!books.length && !undo && !onNew) return (
    <section className="bk-empty">
      <div className="bk-shelf" aria-hidden="true" />
      {/* the book is called from the opening's Start and the nav's 새 도안 only (Kim) */}
      <p>아직 도안이 없습니다 · 위의 &lsquo;새 도안&rsquo;으로 시작합니다</p>
    </section>
  );
  const search = (
    <label className="mine-find" htmlFor="mineSearch">
      <svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="7" cy="7" r="4.6" fill="none" stroke="currentColor" strokeWidth="1.5" /><path d="M10.4 10.4 14 14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
      <span className="sr">작품 찾기</span>
      <SearchBox value={q} onValue={setQ} />
    </label>
  );
  return (
    <>
      <GoldDefs />
      {/* the title as on the glossary (Kim): My Patterns in script, the count on the right */}
      {head ? head(search) : <header className="mine-head">
        {/* the My Patterns wordmark again (Kim), small: the glossary's title size */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <h1 className="mine-title"><span className="title-tag">나의 도안집</span></h1>
        <p className="mine-count">나의 도안집 · {counts.all}권</p>
      </header>}
      <div className="mine-tools">
        {/* a small search box with a magnifier (Kim: the long underlined field was too big) */}
        <div className="mine-row">
          <div className="mine-tabs" role="tablist" aria-label="상태로 거르기">
            {(Object.keys(FILTER_KO) as Filter[]).map(f => (
              <button key={f} type="button" role="tab" aria-selected={filter === f} className="mine-tab" onClick={() => setFilter(f)}>{FILTER_KO[f]} <span>{counts[f]}</span></button>
            ))}
          </div>
          <div className="mine-right">
            <label className="sr" htmlFor="mineSort">정렬</label>
            <select id="mineSort" className="mine-sort" value={sort} onChange={e => setSort(e.target.value as Sort)}>{(Object.keys(SORT_KO) as Sort[]).map(s => <option key={s} value={s}>{SORT_KO[s]}</option>)}</select>
            {picking
              ? <>
                  {/* 전체 선택 (Kim): every work shown now (the tab and the search as they are), or none again */}
                  {(() => { const ids = shown.map(b => b.y ? b.y.id : b.i!.id), all = ids.length > 0 && ids.every(id => picked.includes(id));
                    return <button type="button" className="mine-link" disabled={!ids.length} onClick={() => setPicked(all ? [] : ids)}>{all ? "전체 해제" : "전체 선택"}</button>; })()}
                  <button type="button" className="mine-link del-word" disabled={!picked.length} onClick={() => setAskMany(true)}>{picked.length}개 삭제하기</button>
                  <button type="button" className="mine-link muted" onClick={() => { setPicking(false); setPicked([]); setAskMany(false); }}>선택 취소</button>
                </>
              : <>
                  {/* 단 세기 (Kim, 11/29: 마이페이지 도안북 페이지 어딘가에 - 좀 더 가시적으로): the pink cloth label with the tally
                      marks; counting on its own, or for the work it was last tied to */}
                  <ClothPatch color="lavender" small className="mine-count-btn" onClick={() => openCounter()}>
                    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"><path d="M6.5 6v12M10.2 6v12M13.8 6v12M17.5 6v12M4 15.2 20 8.8" /></svg>
                    단 세기
                  </ClothPatch>
                  <button type="button" className="mine-link" onClick={() => setPicking(true)}>선택</button>
                </>}
            {/* the small search box right after 고르기 (Kim): just 찾기 (wide screens: in the page's head) */}
            {!head && search}
          </div>
        </div>
        {askMany && <DeleteAsk title={`고른 도안 ${picked.length}개를 삭제하시겠습니까?`}
          text={picked.some(id => imp.list.some(i => i.id === id)) ? "가져온 도안은 되돌릴 수 없습니다." : "삭제 후 6초 안에는 되돌릴 수 있습니다."}
          onCancel={() => setAskMany(false)} onDelete={() => { delPicked(); setPicked([]); setPicking(false); setAskMany(false); }} />}
      </div>
      {top && filter === "all" && !q.trim() && <div className="my-hook-in-shelf">{top}</div>}
      <div ref={shelvesRef} className="bk-shelves" style={{ "--cols": cols } as React.CSSProperties}>
        {shelves.length ? shelves.map((row, i) => (
          <div key={i} className="bk-row">
            <ul className="bk-books">
              {row.map(b => {
                if (!b) return (
                  <li key="new" className="my-newwrap">
                    {/* the tab says which (Kim): 가져온 도안 -> straight to 가져오기, 내 도안 -> straight to 만들기; the others ask */}
                    {onImport && filter === "imported"
                      ? <button type="button" className="my-newslot" onClick={onImport}><span aria-hidden="true">+</span>도안 가져오기</button>
                      : onImport && filter !== "yarnity"
                      ? <button type="button" className="my-newslot" aria-haspopup="menu" aria-expanded={newMenu} onClick={() => setNewMenu(v => !v)}><span aria-hidden="true">+</span>새 도안<small>만들기 · 가져오기</small></button>
                      : <button type="button" className="my-newslot" onClick={onNew}><span aria-hidden="true">+</span>새 도안</button>}
                    {newMenu && (
                      <div className="my-pop" role="menu">
                        <button type="button" role="menuitem" onClick={() => { setNewMenu(false); onNew?.(); }}>만들기</button>
                        <button type="button" role="menuitem" onClick={() => { setNewMenu(false); onImport?.(); }}>가져오기</button>
                      </div>
                    )}
                  </li>
                );
                if (b.i) {
                  const ip = b.i, on = picked.includes(ip.id);
                  return (
                    <li key={ip.id}>
                      <button type="button" className={"bk-book" + (on ? " is-picked" : "")} aria-pressed={picking ? on : undefined}
                        onClick={() => (picking ? setPicked(x => (x.includes(ip.id) ? x.filter(i => i !== ip.id) : [...x, ip.id])) : router.push(`/my/imported/${ip.id}`))}>
                        <span className="bk-cover-wrap"><ImportedCover p={ip} />{picking && <span className="bk-check" aria-hidden="true">{on ? "✓" : ""}</span>}</span>
                        <span className="bk-name">{ip.title}</span>
                        <span className="bk-where">{importedLine(ip)}</span>
                      </button>
                    </li>
                  );
                }
                const p = b.y!;
                const w = whereOf(p), on = picked.includes(p.id);
                return (
                  <li key={p.id}>
                    {/* the whole book is one button: it opens the details, or picks it while 고르기 is on */}
                    <button type="button" className={"bk-book" + (open === p.id ? " is-open" : "") + (on ? " is-picked" : "")}
                      aria-pressed={picking ? on : undefined} aria-haspopup={picking ? undefined : "dialog"}
                      onClick={() => (picking ? setPicked(x => (x.includes(p.id) ? x.filter(i => i !== p.id) : [...x, p.id])) : setOpen(p.id))}>
                      <span className="bk-cover-wrap"><BookCover p={p} over={<ShotOver id={p.id} after={p.updatedAt ?? 0} />} />{picking && <span className="bk-check" aria-hidden="true">{on ? "✓" : ""}</span>}</span>
                      <span className="bk-name">{p.name}</span>
                      <span className="bk-where">{w.short}</span>
                      <ProgressBar pct={w.pct} />
                    </button>
                  </li>
                );
              })}
            </ul>
            <div className="bk-shelf" aria-hidden="true" />
          </div>
        )) : shownEx.length ? null : <p className="mine-none">찾는 작품이 없습니다</p>}
      </div>
      <ExampleShelf list={shownEx} cols={cols} onCopy={e => { const c = copyOf(e.work, e.id); addProject(c); setQ(""); setOpen(c.id); }} />
      {openP && <Detail p={openP} onClose={() => setOpen(null)} act={act(openP)} photos={photoN[openP.id]} />}
      {photoFor && <PhotoLog projectId={photoFor} name={projects.find(x => x.id === photoFor)?.name ?? ""} onClose={() => setPhotoFor(null)} onChange={loadPhotos} />}
      {undo && (
        <div className="mine-undo" role="status">
          <span>{undo.n > 1 ? `${undo.n}개를 삭제했습니다` : "삭제했습니다"}</span>
          <button type="button" onClick={() => { restoreProjects(undo.r); setUndo(null); if (timer.current) clearTimeout(timer.current); }}>되돌리기</button>
        </div>
      )}
    </>
  );
}
