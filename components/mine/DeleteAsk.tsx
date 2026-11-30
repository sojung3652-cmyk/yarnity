"use client";
// 삭제하기 asked in a popup of its own (Kim, 11/30: 지우기 대신 삭제하기 빨간색 글씨, 물어보는 건 팝업으로) - the same one
// wherever a work is deleted: the shelves' 선택, a book's popup, ··· on 도안 보기 / 따라 뜨기, a 가져온 도안. It sits over
// everything (a portal), Esc and the dim close it, and the keys stay in it while it is open (a book's popup under it
// listens for Esc too).
import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import "./deleteAsk.css";

export function DeleteAsk({ title, text, onCancel, onDelete }: { title: string; text: string; onCancel: () => void; onDelete: () => void }) {
  const box = useRef<HTMLDivElement>(null), cancel = useRef(onCancel);
  cancel.current = onCancel;
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null;
    box.current?.querySelector<HTMLElement>("button")?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); cancel.current(); return; }
      if (e.key === " " || e.key === "Backspace") { e.stopPropagation(); return; } // 따라 뜨기's own keys
      if (e.key !== "Tab" || !box.current) return;
      e.preventDefault(); e.stopImmediatePropagation();
      const f = [...box.current.querySelectorAll<HTMLElement>("button")], i = f.indexOf(document.activeElement as HTMLElement);
      f[(i + (e.shiftKey ? f.length - 1 : 1)) % f.length]?.focus();
    };
    window.addEventListener("keydown", key, true);
    return () => { window.removeEventListener("keydown", key, true); if (back?.isConnected) back.focus({ preventScroll: true }); };
  }, []);
  return createPortal(
    <div className="del-dim" onMouseDown={e => { if (e.target === e.currentTarget) onCancel(); }} onClick={e => e.stopPropagation()}>
      <div ref={box} className="del-sheet" role="alertdialog" aria-modal="true" aria-labelledby="delT" aria-describedby="delD">
        <h2 id="delT">{title}</h2>
        <p id="delD">{text}</p>
        <div className="del-foot">
          <button type="button" onClick={onCancel}>취소</button>
          <button type="button" className="is-del" onClick={onDelete}>삭제하기</button>
        </div>
      </div>
    </div>, document.body);
}
