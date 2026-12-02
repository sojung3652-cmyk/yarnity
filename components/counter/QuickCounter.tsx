"use client";
// 단 세기 (Kim, 11/29): count rows at once, no work needed - a big number, the lower half of the screen one wide
// place to press for +1 (한 단 끝), and under it − 하나 빼기 / 초기화 / 도안 연결. Tied to a work in 나의 도안집 it
// shows the work's card, the row's own words and a stitch counter for the row ("코 +k": the row's repeat), and
// moves the work's progress (as 따라 뜨기 does). Kept in this browser (lib/counter). 초기화 asks in a sheet inside
// the screen (no confirm window) and can be undone for 10 seconds. Presses at least 48px; a short buzz where the
// phone can. 화면 켜 두기 only where the browser has Wake Lock.
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useApp } from "@/components/AppProvider";
import { ProgressBar } from "@/components/BookCover";
import { GoldX } from "@/components/GoldX";
import { ItemArt } from "@/components/newbook/ItemArt";
import { itemIdOf } from "@/lib/items";
import { useImported, updateImported, type Imported } from "@/lib/imported";
import { statusOf } from "@/lib/status";
import { shots } from "@/lib/shots";
import { shownPlan } from "@/lib/knit";
import { logRow } from "@/lib/knitLog";
import { addOwn, dropOwn, EMPTY, readCounter, rowNo, setOwnN, stitchStep, writeCounter, type CounterState } from "@/lib/counter";
import type { Project } from "@/lib/types";
import "./counter.css";

/** a work's small picture: its 3D front view when one is kept (lib/shots), else its item drawn in gold lines */
function Thumb({ p }: { p: Project }) {
  const [u, setU] = useState<string | null>(null);
  useEffect(() => { setU(shots.get(p.id)); }, [p.id]);
  // eslint-disable-next-line @next/next/no-img-element
  return <span className="qc-thumb" aria-hidden="true">{u ? <img src={u} alt="" /> : <ItemArt id={itemIdOf(p)} line stroke="#A88A55" />}</span>;
}

/** a 가져온 도안's small picture: its first page */
function ImpThumb({ p }: { p: Imported }) {
  const [u, setU] = useState<string | null>(null);
  useEffect(() => { const x = URL.createObjectURL(p.coverBlob); setU(x); return () => URL.revokeObjectURL(x); }, [p.coverBlob]);
  // eslint-disable-next-line @next/next/no-img-element
  return <span className="qc-thumb" aria-hidden="true">{u && <img src={u} alt="" />}</span>;
}

const buzz = () => { try { navigator.vibrate?.(12); } catch { /* not on this device */ } };

/** `work`: tie it to this work at once (else the address's ?work=, else as it was); `onClose`: a 닫기 X at the top
 *  right (the web's window, CounterHost; /count goes back to 나의 도안집) */
export function QuickCounter({ work, onClose }: { work?: string | null; onClose?: () => void } = {}) {
  const { ready, projects, updateProject } = useApp();
  const [s, setS] = useState<CounterState>(EMPTY), [loaded, setLoaded] = useState(false);
  // opened from a work (나의 도안집's 단 세기: /count?work=id): tied to it at once, its own progress as the count
  useEffect(() => {
    const st = readCounter(), w = work !== undefined ? work : new URLSearchParams(location.search).get("work");
    const next = w && w !== st.link ? { ...st, link: w, cur: null, imp: null, st: 0 } : st;
    setS(next); if (next !== st) writeCounter(next); setLoaded(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const save = useCallback((next: CounterState) => { setS(next); writeCounter(next); }, []);

  // the work it counts for: its count is the work's own progress
  const p: Project | null = useMemo(() => (s.link ? projects.find(x => x.id === s.link) ?? null : null), [s.link, projects]);
  const pp = useMemo(() => (p ? shownPlan(p) : null), [p]);
  const total = pp?.rows.length ?? 0;
  // a work added here by its name (Kim, 12/2): its own count; a 가져온 도안: its own 지금 뜨는 단
  const mine = !p && s.cur ? s.own.find(o => o.id === s.cur) ?? null : null;
  const imp = useImported(), ip = !p && !mine && s.imp ? imp.list.find(x => x.id === s.imp) ?? null : null;
  const n = p ? Math.min(p.current || 0, total) : mine ? mine.n : ip ? ip.row : s.n;
  const row = pp && n < total ? pp.rows[n] : null;
  const step = row ? stitchStep(row) : 1;

  // a work that is gone from 나의 도안집: count on its own again
  useEffect(() => { if (ready && loaded && s.link && !p) save({ ...s, link: null, st: 0 }); }, [ready, loaded, s, p, save]);
  useEffect(() => { if (imp.ready && loaded && s.imp && !ip) save({ ...s, imp: null, st: 0 }); }, [imp.ready, loaded, s, ip, save]);
  // a 가져온 도안's row set as 따라 뜨기 does it (its status, when it was started and left)
  const impRow = useCallback((x: Imported, v: number) => {
    const now = Date.now();
    void updateImported(x.id, { row: v, leftAt: now, ...(v > 0 && x.status === "new" ? { status: "knitting", startedAt: x.startedAt ?? now } : {}) });
    logRow("imported:" + x.id, v - x.row, false);
  }, []);

  const setCount = useCallback((to: number) => {
    const v = Math.max(0, p ? Math.min(total, to) : to);
    if (v === n) return;
    buzz();
    if (p) {
      logRow(p.id, v - n, v >= total);
      updateProject(p.id, { current: v, status: v >= total ? "done" : "knitting", pausedAt: null });
    }
    if (ip) impRow(ip, v);
    save(p || ip ? { ...s, n: v, st: 0 } : setOwnN(s, v));
  }, [p, ip, impRow, total, n, s, save, updateProject]);

  // 초기화: asked in a sheet; undone for 10 seconds from the note at the top
  const [asking, setAsking] = useState(false), [undo, setUndo] = useState<{ n: number; st: number } | null>(null), undoT = useRef(0);
  const reset = () => {
    setAsking(false);
    const was = { n, st: s.st };
    buzz();
    if (p) updateProject(p.id, { current: 0, status: "knitting", pausedAt: null });
    if (ip) impRow(ip, 0);
    save(p || ip ? { ...s, n: 0, st: 0 } : setOwnN(s, 0));
    setUndo(was); clearTimeout(undoT.current); undoT.current = window.setTimeout(() => setUndo(null), 10_000);
  };
  const restore = () => {
    if (!undo) return;
    buzz();
    if (p) updateProject(p.id, { current: Math.min(total, undo.n), status: undo.n >= total ? "done" : "knitting" });
    if (ip) impRow(ip, undo.n);
    save(p || ip ? { ...s, n: undo.n, st: undo.st } : { ...setOwnN(s, undo.n), st: undo.st });
    setUndo(null); clearTimeout(undoT.current);
  };
  useEffect(() => () => clearTimeout(undoT.current), []);

  // 도안 연결: a sheet listing the works
  const [picking, setPicking] = useState(false), [naming, setNaming] = useState(""), [adding, setAdding] = useState(false);
  const link = (id: string | null) => {
    setPicking(false);
    save({ ...s, link: id, cur: null, imp: null, st: 0 });
  };
  const pickImp = (id: string) => { setPicking(false); save({ ...s, imp: id, link: null, cur: null, st: 0 }); };
  // the shelf (Kim, 12/2): what has been started comes first by itself, then the rest of 나의 도안집, both kinds
  const shelf = useMemo(() => {
    const all = [...projects.map(w => ({ y: w as Project, i: null as Imported | null, t: w.updatedAt ?? w.created, go: (w.current || 0) > 0 && statusOf(w) !== "done" })),
      ...imp.list.map(x => ({ y: null as Project | null, i: x, t: x.updatedAt, go: x.row > 0 && x.status !== "done" }))].sort((a, b) => b.t - a.t);
    return { going: all.filter(x => x.go), rest: all.filter(x => !x.go) };
  }, [projects, imp.list]);
  // 작품 추가: by a name alone; another added work, or one taken out
  const pickOwn = (id: string) => { setPicking(false); save({ ...s, cur: id, link: null, imp: null, st: 0 }); };
  const addNamed = () => { const nm = naming.trim(); if (!nm) return; save(addOwn(s, nm)); setNaming(""); setAdding(false); setPicking(false); };
  const [dropping, setDropping] = useState<string | null>(null);

  // 화면 켜 두기 (Wake Lock): only where the browser has it; taken again when the page comes back into view
  const [canWake, setCanWake] = useState(false), lock = useRef<WakeLockSentinel | null>(null);
  useEffect(() => { setCanWake(typeof navigator !== "undefined" && "wakeLock" in navigator); }, []);
  useEffect(() => {
    if (!canWake || !s.wake) { lock.current?.release().catch(() => {}); lock.current = null; return; }
    let gone = false;
    const take = async () => { try { if (!lock.current && document.visibilityState === "visible") { const l = await navigator.wakeLock.request("screen"); if (gone) l.release().catch(() => {}); else { lock.current = l; l.addEventListener("release", () => { lock.current = null; }); } } } catch { /* refused: the switch stays as set */ } };
    take();
    const onVis = () => { if (document.visibilityState === "visible") take(); };
    document.addEventListener("visibilitychange", onVis);
    return () => { gone = true; document.removeEventListener("visibilitychange", onVis); lock.current?.release().catch(() => {}); lock.current = null; };
  }, [canWake, s.wake]);

  // Escape closes a sheet
  useEffect(() => {
    if (!asking && !picking) return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") { setAsking(false); setPicking(false); setAdding(false); setDropping(null); } };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, [asking, picking]);

  const done = !!p && n >= total;
  return (
    <main className={"qc" + (onClose ? " has-x" : "")} aria-label="단 카운터">
      <div className="qc-sheet">
        <div className="qc-top">
          {/* 단 카운터 (Kim, 11/29: 단 세기 말고 단 카운터로) */}
          <h1 className="qc-title"><span className="title-tag">단 카운터</span></h1>
          {canWake && (
            <label className="qc-wake">
              <span>화면 켜 두기</span>
              <input type="checkbox" role="switch" checked={s.wake} onChange={e => save({ ...s, wake: e.target.checked })} />
              <i aria-hidden="true" />
            </label>
          )}
          {onClose && <button type="button" className="qc-x" aria-label="닫기" onClick={onClose}><GoldX /></button>}
        </div>

        {undo && (
          <div className="qc-undo" role="status">
            <span>{undo.n}단을 0단으로 되돌렸습니다</span>
            <button type="button" onClick={restore}>되살리기</button>
          </div>
        )}

        {ip && (
          <button type="button" className="qc-work" onClick={() => setPicking(true)} aria-label={`${ip.title}, 작품 바꾸기`}>
            <ImpThumb p={ip} />
            <span className="qc-work-text"><b>{ip.title}</b><span>가져온 도안 · {n}단까지 떴습니다</span></span>
          </button>
        )}

        {mine && (
          <button type="button" className="qc-work" onClick={() => setPicking(true)} aria-label={`${mine.name}, 작품 바꾸기`}>
            <span className="qc-thumb qc-thumb-own" aria-hidden="true">{[...mine.name][0]}</span>
            <span className="qc-work-text"><b>{mine.name}</b><span>{n}단까지 떴습니다</span></span>
          </button>
        )}

        {p && (
          <button type="button" className="qc-work" onClick={() => setPicking(true)} aria-label={`${p.name || "이름 없는 작품"}, 연결 바꾸기`}>
            <Thumb p={p} />
            <span className="qc-work-text">
              <b>{p.name || "이름 없는 작품"}</b>
              <span>{total}단 중 {n}단</span>
              <ProgressBar pct={total ? n / total : 0} />
            </span>
          </button>
        )}

        <div className="qc-count" aria-live="polite">
          <b className="qc-num">{n}</b>
          <span className="qc-cap">{done ? "다 떴습니다" : `지금 뜨는 단 · ${rowNo(n)}`}</span>
        </div>

        {row && (
          <div className="qc-row">
            <p className="qc-how">{row.how}</p>
            {row.n > 0 && (
              <div className="qc-st">
                <span>이 단에서 뜬 코 <b>{Math.min(s.st, Math.round(row.n))}</b> / {Math.round(row.n)}</span>
                <button type="button" className="qc-btn qc-st-add" disabled={s.st >= row.n}
                  onClick={() => { buzz(); save({ ...s, st: Math.min(Math.round(row.n), s.st + step) }); }}>코 +{step}</button>
              </div>
            )}
          </div>
        )}

        {/* the lower half: one wide place to press for the next row */}
        <button type="button" className="qc-tap" disabled={done} onClick={() => setCount(n + 1)} aria-label={`한 단 끝, ${rowNo(n)} 끝내기`}>
          <b>한 단 끝</b>
          {/* no hint under it (Kim, 11/29: 이 칸 어디든 - 이 문구 없애고); only the last row's note */}
          {done && <span>마지막 단까지 떴습니다</span>}
        </button>

        <div className="qc-acts">
          <button type="button" className="qc-btn" disabled={n <= 0} onClick={() => setCount(n - 1)}>− 하나 빼기</button>
          <button type="button" className="qc-btn" disabled={n <= 0 && s.st === 0} onClick={() => setAsking(true)}>초기화</button>
          <button type="button" className="qc-btn" onClick={() => setPicking(true)}>{p || mine || ip ? "작품 바꾸기" : "작품 고르기"}</button>
        </div>
      </div>

      {asking && (
        <div className="qc-dim" onClick={e => { if (e.target === e.currentTarget) setAsking(false); }}>
          <div className="qc-bottom" role="alertdialog" aria-modal="true" aria-labelledby="qcAskT">
            <p id="qcAskT" className="qc-bottom-q">처음부터 다시 셀까요?</p>
            <p className="qc-bottom-sub">{n}단을 0단으로 되돌립니다.{p || mine || ip ? " 이 작품의 뜬 기록도 0단이 됩니다." : ""}</p>
            <div className="qc-bottom-acts">
              <button type="button" className="qc-btn" autoFocus onClick={() => setAsking(false)}>그대로 두기</button>
              <button type="button" className="qc-btn is-main" onClick={reset}>0단으로 되돌리기</button>
            </div>
          </div>
        </div>
      )}

      {picking && (
        <div className="qc-dim" onClick={e => { if (e.target === e.currentTarget) setPicking(false); }}>
          <div className="qc-bottom" role="dialog" aria-modal="true" aria-labelledby="qcPickT">
            <p id="qcPickT" className="qc-bottom-q">어느 작품의 단을 세시겠습니까?</p>
            <div className="qc-picks">
              {([["뜨는 중", shelf.going], ["나의 도안집", shelf.rest]] as const).map(([g, list]) => list.length > 0 && (
                <Fragment key={g}>
                  <p className="qc-group">{g}</p>
                  <ul className="qc-list">
                    {list.map(x => x.y ? (
                      <li key={x.y.id}>
                        <button type="button" className={"qc-pick" + (x.y.id === s.link ? " is-on" : "")} onClick={() => link(x.y!.id)}>
                          <Thumb p={x.y} />
                          <span className="qc-work-text"><b>{x.y.name || "이름 없는 작품"}</b><span>{statusOf(x.y) === "done" ? "완성" : (x.y.current || 0) > 0 ? `${x.y.current}단까지 떴습니다` : "아직 시작 전"}</span></span>
                        </button>
                      </li>
                    ) : (
                      <li key={x.i!.id}>
                        <button type="button" className={"qc-pick" + (x.i!.id === s.imp ? " is-on" : "")} onClick={() => pickImp(x.i!.id)}>
                          <ImpThumb p={x.i!} />
                          <span className="qc-work-text"><b>{x.i!.title}</b><span>가져온 도안 · {x.i!.status === "done" ? "완성" : x.i!.row > 0 ? `${x.i!.row}단까지 떴습니다` : "아직 시작 전"}</span></span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </Fragment>
              ))}
              {/* works not in 나의 도안집, added here by a name (Kim, 12/2) */}
              {s.own.length > 0 && <>
                <p className="qc-group">추가한 작품</p>
                <ul className="qc-list">
                  {s.own.map(o => (
                    <li key={o.id} className="qc-own">
                      {dropping === o.id ? (
                        <div className="qc-drop" role="group" aria-label={`${o.name} 빼기`}>
                          <span>{o.name}을(를) 목록에서 빼시겠습니까?</span>
                          <button type="button" className="qc-btn" onClick={() => setDropping(null)}>그대로 두기</button>
                          <button type="button" className="qc-btn is-del" onClick={() => { save(dropOwn(s, o.id)); setDropping(null); }}>빼기</button>
                        </div>
                      ) : <>
                        <button type="button" className={"qc-pick" + (o.id === s.cur ? " is-on" : "")} onClick={() => pickOwn(o.id)}>
                          <span className="qc-thumb qc-thumb-own" aria-hidden="true">{[...o.name][0]}</span>
                          <span className="qc-work-text"><b>{o.name}</b><span>{o.n}단까지 떴습니다</span></span>
                        </button>
                        <button type="button" className="qc-own-x" aria-label={`${o.name} 빼기`} onClick={() => setDropping(o.id)}>×</button>
                      </>}
                    </li>
                  ))}
                </ul>
              </>}
            </div>
            {adding ? (
              <form className="qc-add" onSubmit={e => { e.preventDefault(); addNamed(); }}>
                <label className="sr" htmlFor="qcName">작품 이름</label>
                <input id="qcName" autoFocus maxLength={30} autoComplete="off" placeholder="작품 이름" value={naming} onChange={e => setNaming(e.target.value)} />
                <button type="submit" className="qc-btn is-main" disabled={!naming.trim()}>추가</button>
              </form>
            ) : <button type="button" className="qc-btn qc-add-btn" onClick={() => setAdding(true)}>+ 작품 추가</button>}
            <div className="qc-bottom-acts">
              {(p || mine || ip) && <button type="button" className="qc-btn" onClick={() => link(null)}>작품 없이 그냥 세기</button>}
              <button type="button" className="qc-btn" onClick={() => { setPicking(false); setAdding(false); }}>닫기</button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
