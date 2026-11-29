"use client";
// 내 작업 보관 (Kim): the window opened from My Page's menu (under 프로필 설정) - 파일로 저장하기 on the left,
// 파일에서 불러오기 on the right, one ruled sheet split by a gold running stitch (Kim picked 시안 A) - and the small
// note at the lower left when the work has not been kept in a file for 10 days and has changed since (web only:
// phones get the menu item alone, Kim). Everything happens in this browser (lib/archive.ts).
import { useCallback, useEffect, useRef, useState } from "react";
import { usePhone } from "@/components/mobile/useMobile";
import {
  applyArchive, archiveName, archiveSummary, currentSummary, lastSavedAt, makeArchive, markSaved, readArchive, reminderDue,
  savedLine, snoozeReminder, type Loaded, type Mode, type Summary,
} from "@/lib/archive";
import "./archive.css";

const OPEN = "yarnity:archive";
/** open the window from anywhere (My Page's menu) */
export const openArchive = () => window.dispatchEvent(new Event(OPEN));
// said once on the page that comes back after a file was read in (the page reloads so every screen reads it)
const DONE = "yarnity.archive.done";

export function ArchiveHost() {
  const phone = usePhone();
  const [open, setOpen] = useState(false);
  const [remind, setRemind] = useState<{ days: number; rows: number; never: boolean } | null>(null);
  const [done, setDone] = useState("");
  useEffect(() => {
    const on = () => { setOpen(true); setRemind(null); };
    window.addEventListener(OPEN, on);
    return () => window.removeEventListener(OPEN, on);
  }, []);
  useEffect(() => {
    let s: string | null = null;
    try { s = sessionStorage.getItem(DONE); if (s) sessionStorage.removeItem(DONE); } catch { /* */ }
    if (!s) return;
    setDone(s); const t = setTimeout(() => setDone(""), 5000); return () => clearTimeout(t);
  }, []);
  // the reminder: looked at once, a while after the page has settled (never in the way of the first paint)
  useEffect(() => {
    if (phone !== false) return;
    let live = true;
    const t = setTimeout(() => { reminderDue().then(r => { if (live) setRemind(r); }).catch(() => {}); }, 2500);
    return () => { live = false; clearTimeout(t); };
  }, [phone]);

  return (
    <>
      {open && <ArchiveDialog onClose={() => setOpen(false)} />}
      {remind && !open && phone === false && (
        <div className="yarc-note" role="status">
          <p>
            {remind.never ? "작업을 파일로 보관한 적이 없습니다" : <>보관한 지 <b>{remind.days}일</b> 지났습니다</>}
            {" · "}
            {remind.rows > 0 ? <>그동안 단 기록이 <b>{remind.rows}번</b> 바뀌었습니다.</> : "그동안 작업이 바뀌었습니다."}
          </p>
          <div>
            <button type="button" className="yarc-btn is-sub" onClick={() => { snoozeReminder(); setRemind(null); }}>다음에</button>
            <button type="button" className="yarc-btn" onClick={() => { setRemind(null); setOpen(true); }}>지금 보관</button>
          </div>
        </div>
      )}
      {done && <div className="yarc-note is-done" role="status"><p>{done}</p></div>}
    </>
  );
}

const X = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="#B08A45" strokeWidth="1.6" strokeLinecap="round" fill="none" /></svg>
);

function ArchiveDialog({ onClose }: { onClose: () => void }) {
  const [sum, setSum] = useState<Summary | null>(null);
  const [last, setLast] = useState<number | null>(null);
  const [busy, setBusy] = useState<"" | "save" | "load">("");
  const [saved, setSaved] = useState("");
  const [file, setFile] = useState<{ name: string; a: Loaded; sum: Summary } | null>(null);
  const [bad, setBad] = useState(""), [over, setOver] = useState(false);
  const [mode, setMode] = useState<Mode>("add"), [ask, setAsk] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  // drawn in two steps (Kim: 렉만 없게): the sheet and its left half first, the right half a frame later - the first
  // opening lays out a page of new Korean text at once (~60ms in one go, measured), in two it stays under 50ms each
  const [both, setBoth] = useState(false);
  useEffect(() => {
    let t = 0; const f = requestAnimationFrame(() => { t = window.setTimeout(() => setBoth(true), 0); });
    return () => { cancelAnimationFrame(f); clearTimeout(t); };
  }, []);

  useEffect(() => {
    setLast(lastSavedAt());
    currentSummary().then(setSum).catch(() => setSum(null));
  }, []);
  const close = useCallback(() => { if (!busy) onClose(); }, [busy, onClose]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, [close]);

  const save = async () => {
    setBusy("save"); setSaved("");
    try {
      const blob = await makeArchive(), a = document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = archiveName(); a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      markSaved(); setLast(Date.now());
      const mb = blob.size / 1024 / 1024;
      setSaved(`${a.download} 파일을 내려받았습니다${mb >= 1 ? ` (약 ${Math.round(mb)}MB)` : ""}.`);
    } catch { setSaved("파일을 만들지 못했습니다. 다시 눌러 주십시오."); }
    finally { setBusy(""); }
  };

  const pick = async (f: File | undefined) => {
    if (input.current) input.current.value = "";
    if (!f) return;
    setBad(""); setFile(null); setAsk(false);
    const r = await readArchive(f);
    if (!r.ok) { setBad(r.why === "broken" ? "파일이 손상되어 읽을 수 없습니다. 지금 작업은 그대로입니다." : "Yarnity 보관 파일이 아닙니다. 지금 작업은 그대로입니다."); return; }
    setFile({ name: f.name, a: r.loaded, sum: archiveSummary(r.loaded) });
  };
  const load = async () => {
    if (!file) return;
    if (mode === "replace" && !ask) { setAsk(true); return; }
    setBusy("load"); setBad("");
    try {
      await applyArchive(file.a, mode);
      try { sessionStorage.setItem(DONE, mode === "add" ? "보관 파일을 지금 것에 더했습니다." : "보관 파일의 내용으로 바꿨습니다."); } catch { /* */ }
      location.reload();
    } catch {
      setBusy(""); setAsk(false);
      setBad("불러오지 못했습니다. 지금 작업은 그대로입니다.");
    }
  };

  const fs = file?.sum;
  return (
    <div className="yarc-dim" onMouseDown={e => { if (e.target === e.currentTarget) close(); }}>
      <div className="yarc-sheet" role="dialog" aria-modal="true" aria-labelledby="yarcTitle">
        <h2 id="yarcTitle" className="yarc-title">내 작업 보관</h2>
        <button type="button" className="yarc-x" aria-label="닫기" onClick={close} disabled={!!busy}><X /></button>
        <div className="yarc-cols">
          <section className="yarc-col" aria-labelledby="yarcSave">
            <h3 id="yarcSave" className="yarc-h">파일로 저장하기</h3>
            <p className="yarc-p">이 브라우저에 있는 작업을 파일 하나로 내려받습니다. 파일은 기기 밖으로 보내지 않습니다.</p>
            <ul className="yarc-list">
              <li><span>작품</span><b>{sum ? `${sum.works}개${sum.imported ? ` · 가져온 도안 ${sum.imported}권` : ""}` : "세는 중"}</b></li>
              <li><span>단 기록과 메모</span><b>{sum ? (sum.days || sum.memos ? `뜬 날 ${sum.days}일 · 메모 ${sum.memos}개` : "아직 없습니다") : ""}</b></li>
              <li><span>갤러리 사진</span><b>{sum ? `${sum.photos}장` : ""}</b></li>
              <li><span>실·바늘 설정</span><b>{sum ? (sum.works || sum.colors ? `작품별 실·바늘${sum.colors ? ` · 자주 쓰는 색 ${sum.colors}개` : ""}` : "아직 없습니다") : ""}</b></li>
              {sum && sum.others.length > 0 && <li className="is-small"><span>그 밖에</span><span>{sum.others.join(", ")}</span></li>}
            </ul>
            <p className="yarc-last">마지막 저장: <b>{last ? savedLine(last) : "아직 없습니다"}</b></p>
            <div className="yarc-save">
              <button type="button" className="yarc-btn" disabled={!!busy} onClick={save}>{busy === "save" ? "만드는 중" : "파일로 저장하기"}</button>
              <span className="yarc-file" role="status">{saved || archiveName()}</span>
            </div>
          </section>
          {both ? <section className="yarc-col" aria-labelledby="yarcLoad">
            <h3 id="yarcLoad" className="yarc-h">파일에서 불러오기</h3>
            <p className="yarc-p">보관해 둔 .yarn 파일을 이 브라우저로 가져옵니다.</p>
            <div
              className={"yarc-drop" + (over ? " is-over" : "") + (file ? " has-file" : "")}
              role="button" tabIndex={0} aria-label="보관 파일 고르기"
              onClick={() => !busy && input.current?.click()}
              onKeyDown={e => { if ((e.key === "Enter" || e.key === " ") && !busy) { e.preventDefault(); input.current?.click(); } }}
              onDragOver={e => { e.preventDefault(); e.dataTransfer.dropEffect = "copy"; setOver(true); }}
              onDragLeave={() => setOver(false)}
              onDrop={e => { e.preventDefault(); setOver(false); if (!busy) pick(e.dataTransfer.files?.[0]); }}
            >
              {file && fs ? (
                <>
                  <b className="yarc-fname">{file.name}</b>
                  <span>{fs.at ? `${savedLine(fs.at).split(" · ")[0]}에 저장한 파일` : "보관 파일"}</span>
                  <span className="yarc-fsum">작품 {fs.works}개{fs.imported ? ` · 가져온 도안 ${fs.imported}권` : ""} · 사진 {fs.photos}장</span>
                  <small><u>다른 파일 고르기</u></small>
                </>
              ) : (
                <>
                  <span>보관 파일을 여기에 끌어 놓으십시오</span>
                  <span>또는 <u>눌러서 고르기</u></span>
                  <small>.yarn 파일</small>
                </>
              )}
            </div>
            <input ref={input} type="file" accept=".yarn,.json,application/json" hidden onChange={e => pick(e.target.files?.[0])} />
            {bad && <p className="yarc-warn" role="alert">{bad}</p>}
            <fieldset className="yarc-how">
              <legend>불러오는 방법</legend>
              <label className="yarc-opt">
                <input type="radio" name="yarcMode" checked={mode === "add"} onChange={() => { setMode("add"); setAsk(false); }} disabled={!!busy} />
                <span>지금 것에 더하기<small>같은 작품이 있으면 더 최근에 바뀐 쪽을 남깁니다.</small></span>
              </label>
              <label className="yarc-opt">
                <input type="radio" name="yarcMode" checked={mode === "replace"} onChange={() => setMode("replace")} disabled={!!busy} />
                <span>지금 것과 바꾸기<small>지금 이 브라우저의 작업은 모두 파일의 내용으로 바뀝니다.</small></span>
              </label>
            </fieldset>
            {ask && file ? (
              <div className="yarc-ask" role="alertdialog" aria-label="바꾸기 확인">
                <p>지금 이 브라우저의 작품 {sum?.works ?? 0}개, 사진 {sum?.photos ?? 0}장이 모두 지워지고 이 파일의 작품 {fs?.works ?? 0}개, 사진 {fs?.photos ?? 0}장으로 바뀝니다. 되돌릴 수 없습니다. 바꾸시겠습니까?</p>
                <div className="yarc-foot">
                  <button type="button" className="yarc-btn is-sub" autoFocus disabled={!!busy} onClick={() => setAsk(false)}>취소</button>
                  <button type="button" className="yarc-btn" disabled={!!busy} onClick={load}>{busy === "load" ? "바꾸는 중" : "바꾸기"}</button>
                </div>
              </div>
            ) : (
              <div className="yarc-foot">
                <button type="button" className="yarc-btn" disabled={!file || !!busy} onClick={load}>{busy === "load" ? "불러오는 중" : "불러오기"}</button>
              </div>
            )}
          </section> : <section className="yarc-col" aria-hidden="true" />}
        </div>
      </div>
    </div>
  );
}
