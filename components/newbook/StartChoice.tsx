"use client";
// 새 도안 (Kim): start fresh, or go on with something - the draft left half made, or a work already in 나의 도안집
// (it opens in 도안 만들기 to be changed). Shown on the first page while there is something to go on with.
// 도안 올리기 (Kim): a pattern the user already has - a PDF or photos - read into Yarnity's rows.
import type { Draft, Project } from "@/lib/types";
import { freshDraft, ITEM, itemIdOf } from "@/lib/items";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useApp } from "@/components/AppProvider";
import { store } from "@/lib/store";
import { Tiles } from "./WebPages";
import { shots } from "@/lib/shots";
import { binder, type BinderEntry } from "@/lib/binder";
import { useRouter } from "next/navigation";
import { MyImport } from "@/components/my/MyImport";

export function StartChoice({ draft, mode, onMode, onFresh, onDraft, onKept, always }: {
  draft: Draft; projects: Project[]; mode: "new" | "go" | null;
  onMode: (m: "new" | "go") => void; onFresh: () => void; onDraft: () => void; onOpen: (id: string) => void;
  /** a draft kept in the binder (a tab or put away) taken up to go on with */
  onKept: (id: string) => void;
  /** the first page on wide screens (Kim): this choice in place of the name, shown even with nothing to go on with */
  always?: boolean;
}) {
  const { setDraft } = useApp();
  // 가지고 있는 도안 올리기 (Kim): a PDF or photos of a pattern the user already has, onto the same shelf as
  // 나의 도안집's 가져오기 (lib/imported, this browser only), then opened in Yarnity 방식 (/my/imported/[id]/yarnity)
  const router = useRouter(), [up, setUp] = useState(false);
  const upWin = up && <MyImport book onClose={() => setUp(false)} onSaved={id => router.push(`/my/imported/${id}/yarnity`)} />;
  const hasDraft = !draft.editOf && !!(draft.itemPicked || draft.name.trim() || draft.free || draft.paint);
  const [ask, setAsk] = useState<string[] | null>(null), [win, setWin] = useState(false);
  // 선택 (Kim: 나의 도안집처럼): pick several and take them away together
  const [picking, setPicking] = useState(false), [picked, setPicked] = useState<string[]>([]);
  const [undo, setUndo] = useState<{ n: number; d?: Draft; es?: BinderEntry[] } | null>(null);
  useEffect(() => { if (!undo) return; const t = setTimeout(() => setUndo(null), 6000); return () => clearTimeout(t); }, [undo]);
  // 이어서 하기 (Kim): every draft left half made - the one being worked on and the ones kept in the binder (tabs or
  // put away) - in one list; a row pointed at shows its piece as it looked when the 3D was closed
  const [kept, setKept] = useState<BinderEntry[]>([]);
  useEffect(() => { const f = () => setKept(binder.all()); f(); return binder.subscribe(f); }, []);
  const [hover, setHover] = useState<{ id: string; top: number; left: number } | null>(null);
  const kind = (d: Draft) => d.itemPicked ? (d.free || d.paint ? "직접 그린 모양" : ITEM[itemIdOf(d)].name) : "";
  const day = (t: number) => new Date(t).toLocaleDateString("ko-KR", { month: "long", day: "numeric", hour: "numeric", minute: "2-digit" });
  const rows: { id: string; name: string; sub: string; shot: string; go: () => void }[] = [
    ...(hasDraft ? [{ id: "draft", name: draft.name.trim() || "이름 없는 도안", sub: ["지금 만들던 도안", kind(draft)].filter(Boolean).join(" · "), shot: "draft", go: () => { setWin(false); onDraft(); } }] : []),
    ...kept.map(e => ({ id: e.id, name: e.draft.name.trim() || "이름 없는 도안", sub: [kind(e.draft), day(e.at)].filter(Boolean).join(" · "), shot: "b-" + e.id, go: () => { setWin(false); onKept(e.id); } })),
    // saved works are not here (Kim): they are in 나의 도안집, changed only with 고치기
  ];
  const any = rows.length > 0;
  const del = (ids: string[]) => {
    const d = ids.includes("draft") ? draft : undefined, es = kept.filter(x => ids.includes(x.id));
    if (d) { setDraft(freshDraft()); store.set("iyarn.newstep", 1); }
    es.forEach(e => binder.remove(e.id));
    setUndo({ n: ids.length, d, es }); setAsk(null); setHover(null); setPicked([]); setPicking(false);
    if (rows.length <= ids.length) setWin(false);
  };
  const bringBack = () => { if (!undo) return; if (undo.d) setDraft(undo.d); undo.es?.forEach(e => binder.put(e)); setUndo(null); };
  const endPick = () => { setPicking(false); setPicked([]); setAsk(null); };
  const allIds = rows.map(r => r.id), allOn = allIds.length > 0 && allIds.every(id => picked.includes(id));
  if (!hasDraft && !always && !kept.length) return null;
  const hv = hover && rows.find(r => r.id === hover.id), pic = hv ? shots.get(hv.shot) : null;
  // 지우기, asked in a window of its own over the list (Kim: as 내 도안 asks it) - never a browser dialog
  const askWin = ask && createPortal(
    <div className="st-ask-dim" onMouseDown={e => { if (e.target === e.currentTarget) setAsk(null); }}>
      <div className="st-ask-sheet" role="alertdialog" aria-modal="true" aria-label="도안 지우기">
        <h2>{ask.length > 1 ? `${ask.length}개를 지우시겠습니까?` : "이 도안을 지우시겠습니까?"}</h2>
        {ask.length === 1 && <p className="st-ask-text"><b>{rows.find(r => r.id === ask[0])?.name ?? ""}</b></p>}
        <p className="st-ask-text">지운 뒤에도 잠시 되돌릴 수 있습니다.</p>
        <div className="st-ask-foot">
          <button type="button" className="st-ask-btn is-sub" autoFocus onClick={() => setAsk(null)}>취소</button>
          <button type="button" className="st-ask-btn" onClick={() => del(ask)}>지우기</button>
        </div>
      </div>
    </div>, document.body);
  // 지웠습니다, short at the bottom of the screen with 되돌리기 (Kim: as 나의 도안집 shows it)
  const back = undo && createPortal(
    <div className="st-toast" role="status">
      <span>{undo.n > 1 ? `${undo.n}개를 지웠습니다` : "지웠습니다"}</span>
      <button type="button" onClick={bringBack}>되돌리기</button>
    </div>, document.body);
  // Kim: the list opens in a window of its own when 이어서 하기 is pressed, not under the button
  const list = win && any && createPortal(
    <div className="st-pv-dim" onMouseDown={e => { if (e.target === e.currentTarget) { setWin(false); setHover(null); endPick(); } }}>
    <div className="st-pv st-go" role="dialog" aria-modal="true" aria-label="만들던 도안" onMouseLeave={() => setHover(null)}>
      <div className="st-pv-head">
        <p className="st-pv-title"><b>만들던 도안</b><span>{rows.length}개</span></p>
        <div className="st-tools">
          {picking ? <>
            <button type="button" className="nb-link" onClick={() => setPicked(allOn ? [] : allIds)}>{allOn ? "전체 해제" : "전체 선택"}</button>
            <button type="button" className="nb-link st-danger" disabled={!picked.length} onClick={() => setAsk(picked)}>{picked.length}개 지우기</button>
            <button type="button" className="nb-link st-muted" onClick={endPick}>선택 취소</button>
          </> : <button type="button" className="nb-link" onClick={() => { setPicking(true); setHover(null); }}>선택</button>}
        </div>
      </div>
      <ul className="st-list" onScroll={() => setHover(null)}>
        {rows.map(r => {
          // beside the window, on its left (or its right when there is no room)
          const show = (el: HTMLElement) => { const b = el.getBoundingClientRect(), u = (el.closest(".st-pv") as HTMLElement).getBoundingClientRect(), w = 240;
            setHover({ id: r.id, top: Math.max(8, Math.min(b.top, window.innerHeight - 300)), left: u.left - w - 18 >= 8 ? u.left - w - 18 : Math.min(u.right + 18, window.innerWidth - w - 8) }); };
          return (
            <li key={r.id} className={"st-row" + ((picking ? picked.includes(r.id) : hover?.id === r.id) ? " is-on" : "")}>
              {/* picking: a press checks the row (its picture still shows when pointed at) */}
              <button type="button" aria-pressed={picking ? picked.includes(r.id) : undefined}
                onClick={() => picking ? setPicked(x => x.includes(r.id) ? x.filter(i => i !== r.id) : [...x, r.id]) : r.go()} onMouseEnter={e => show(e.currentTarget)} onFocus={e => show(e.currentTarget)}>
                <b>{r.name}</b><span>{r.sub}</span>
                {picking && <i className="st-check" aria-hidden="true">{picked.includes(r.id) ? "✓" : ""}</i>}
              </button>
              {!picking && <button type="button" className="st-del" aria-label={`${r.name} 지우기`} title="지우기" onClick={() => setAsk([r.id])}>×</button>}
            </li>
          );
        })}
      </ul>
      {/* the piece of the row pointed at, beside the list */}
      {hv && createPortal(
        <div className="st-peek" style={{ top: hover!.top, left: hover!.left }} aria-hidden="true">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {pic ? <img src={pic} alt="" /> : <p>아직 사진이 없습니다.<br />3D를 닫을 때 그 모습이 남습니다.</p>}
          <b>{hv.name}</b>
        </div>, document.body
      )}
      <div className="st-pv-acts"><button type="button" className="nb-link st-muted" onClick={() => { setWin(false); setHover(null); endPick(); }}>닫기</button></div>
    </div>
    </div>, document.body
  );
  const none = mode === "go" && !any && !undo && <p className="nb-help st-none">만들다 만 도안이 없습니다.<br />저장한 도안은 나의 도안집에서 고칠 수 있습니다.</p>;
  if (always) return (
    <div className="st st-big">
      <p className="st-kicker" lang="en">new pattern</p>
      <p className="st-ask">어디서부터 시작하시겠습니까?</p>
      <span className="st-rule" aria-hidden="true" />
      <div className="st-labels" role="group" aria-label="시작">
        <button type="button" className="tp-label st-label" aria-pressed={mode === "new"} onClick={() => { onMode("new"); onFresh(); }}>
          <span className="tp-label-top" lang="en">from scratch</span><b>새로 시작</b><span className="st-desc">빈 종이에서</span>
        </button>
        <button type="button" className="tp-label st-label st-label-b" aria-pressed={mode === "go"} aria-expanded={mode === "go"} onClick={() => { onMode("go"); setWin(true); }}>
          <span className="tp-label-top" lang="en">continue</span><b>이어서 하기</b><span className="st-desc">만들던 것 불러오기</span>
        </button>
        <button type="button" className="tp-label st-label st-label-c" aria-haspopup="dialog" onClick={() => setUp(true)}>
          <span className="tp-label-top" lang="en">my pattern</span><b>도안 올리기</b><span className="st-desc">가지고 있는 PDF · 사진</span>
        </button>
      </div>
      {none}{list}{askWin}{back}{upWin}
      <p className="st-foot" lang="en">with love · yarnity</p>
    </div>
  );
  return (
    <div className="st nb-web">
      <p className="st-ask">어디서부터 시작하시겠습니까?</p>
      <Tiles label="시작" value={mode ?? ""} cols={3} onPick={v => { if (v === "up") { setUp(true); return; } onMode(v as "new" | "go"); if (v === "new") onFresh(); else setWin(true); }}
        options={[["new", "새로 시작", "빈 종이에서"], ["go", "이어서 하기", "만들던 것 불러오기"], ["up", "도안 올리기", "PDF · 사진"]]} />
      {none}{list}{askWin}{back}{upWin}
    </div>
  );
}
