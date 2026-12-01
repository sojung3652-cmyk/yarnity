"use client";
// The 3D work screen's left column (wide screens, Kim 12/1): in 실 설정 the yarn's three sections with what is chosen
// in each, in 모양 the shape's own parts; the gauge; and what is written on the stage. It only shows and points: the
// inputs themselves stay in the right column.
import type { ReactNode } from "react";

export interface WorkDesk {
  /** what is chosen in each section (its id), in a few words; a colour as a dot before them */
  sum: Record<string, { text: string; dot?: string }>;
  /** 게이지 in 10cm, as worked with */
  gauge: { st: string; rows: string };
  /** 모양: its parts, as the part rail has them (the rail itself is left out of the right column) */
  parts: { key: string; name: string; note?: string; on: boolean; off?: boolean; pick: () => void }[];
  /** stitches across and rows up, for the sizes on the stage (undefined: the pattern has no such count) */
  counts: [string | undefined, string | undefined];
  /** at the foot: a place further down the yarn's section */
  links: { label: string; to: string; run?: () => void }[];
}

const Group = ({ title, children }: { title: string; children: ReactNode }) => <section className="yd-grp"><h3>{title}</h3>{children}</section>;

export function WorkLeft({ desk, sections, cur, onSection, shape, onGauge, canSize, dim, cnt, onDim, onCnt }: {
  desk: WorkDesk; sections: { id: string; title: string }[]; cur: string | null; onSection: (id: string) => void; shape: boolean; onGauge: () => void;
  canSize: boolean; dim: boolean; cnt: boolean; onDim: () => void; onCnt: () => void;
}) {
  const sw = (label: string, on: boolean, f: () => void) => (
    <button type="button" className="yd-switch" role="switch" aria-checked={on} disabled={!canSize} onClick={f}><span>{label}</span><i aria-hidden="true" /></button>
  );
  return (
    <aside className="yd-left" aria-label="작업 목록">
      {shape ? (desk.parts.length > 0 && (
        <Group title="모양"><div className="yd-list" role="group" aria-label="부품">
          {desk.parts.map(p => <button key={p.key} type="button" aria-pressed={p.on && cur === "draw"} className={p.off ? "is-off" : undefined} onClick={() => { onSection("draw"); p.pick(); }}><span>{p.name}</span>{p.note && <em>{p.note}</em>}</button>)}
        </div></Group>
      )) : (
        <Group title="실 설정"><div className="yd-list" role="group" aria-label="실 설정">
          {sections.map(s => { const v = desk.sum[s.id]; return (
            <button key={s.id} type="button" aria-pressed={s.id === cur} onClick={() => onSection(s.id)}><span>{s.title}</span>{v && <em>{v.dot && <i style={{ background: v.dot }} aria-hidden="true" />}{v.text}</em>}</button>
          ); })}
        </div></Group>
      )}
      <Group title="게이지 · 10cm"><div className="yd-list">
        <button type="button" onClick={onGauge}><span>코 수</span><em>{desk.gauge.st}</em></button>
        <button type="button" onClick={onGauge}><span>단 수</span><em>{desk.gauge.rows}</em></button>
      </div></Group>
      <Group title="화면 표시">
        {sw("치수", dim, onDim)}
        {sw("코 · 단 수", cnt, onCnt)}
      </Group>
    </aside>
  );
}
