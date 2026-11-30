"use client";
// 끈 조이기 (Kim, 11/30, 시안_3D창_복조리): the opening's settings in the 3D window - how tight, the channel, the cords,
// how they are made, their colour and ends - and how it is made, in the pattern's own numbers (lib/drawstring).
import { gauge, type Plan, type PlanInput } from "@/lib/pattern";
import { CASING_KO, CORD_KO, CORD_NOTE, cordCm, cordMake, cordThick, cordYarnM, casingCm, dsDefault, END_KO, eyelets, mouthCm, tightText, type CordEnd, type CordKind, type Drawstring } from "@/lib/drawstring";
import { isKnit } from "@/lib/knit";
import type { Draft } from "@/lib/types";
import { Slide, Tiles } from "./WebPages";
import { COLORS } from "./YarnStep";

const CROCHET_CORDS: CordKind[] = ["chain", "shrimp", "icord", "twist", "braid", "ribbon"], KNIT_CORDS: CordKind[] = ["icord", "chain", "shrimp", "twist", "braid", "ribbon"];
const r1 = (n: number) => Math.round(n * 10) / 10;

export function DrawstringPanel({ draft, input, pp, knit, onChange }: { draft: Draft; input: PlanInput; /** the pattern now: the body's own count under the opening */ pp: Plan; knit: boolean; onChange: (p: Partial<Draft>) => void }) {
  // a work from before these settings keeps the pattern it has until they are asked for
  if (!draft.ds) return <>
    <p className="ds-note">입구 아래에 끈 구멍 단을 한 단 더 뜨고, 사슬로 뜬 끈을 꿰어 조입니다.</p>
    <button type="button" className="nb-link" onClick={() => onChange({ ds: dsDefault(knit) })}>조임과 끈을 정하기</button>
  </>;
  const ds = draft.ds, set = (p: Partial<Drawstring>) => onChange({ ds: { ...ds, ...p } });
  const g = gauge(input), L = cordCm(draft as never), mouth = mouthCm(draft as never), c = casingCm(ds, draft as never, g), own = !!ds.color;
  const stands = !knit && draft.handle !== "none" && (draft.handleKind === "grown" || draft.handleKind === "rim"), casing = stands ? "eyelet" : ds.casing;
  const n0 = pp.rows.filter(r => r.part === "body").pop()?.n ?? pp.last, E = casing === "eyelet" ? eyelets(n0, g.w, ds.cords, knit) : null;
  return (
    <div className="ds">
      <div className="nb-sliders nb-sliders-1"><Slide label="조임" min={0} max={1} step={.05} value={ds.tight} onChange={v => set({ tight: v })} text={tightText(ds.tight)} /></div>
      <p className="nb-wsubhead">끈 통로</p>
      {stands ? <p className="ds-note">손잡이가 입구에서 이어지므로 끈 구멍 단으로 뜹니다.</p>
        : <Tiles label="끈 통로" value={ds.casing} cols={2} onPick={v => set({ casing: v })} options={[["fold", CASING_KO.fold], ["eyelet", CASING_KO.eyelet]]} />}
      <p className="nb-wsubhead">끈 개수</p>
      <Tiles label="끈 개수" value={ds.cords === 2 ? "2" : "1"} cols={2} onPick={v => set({ cords: v === "2" ? 2 : 1 })} options={[["2", "양쪽 2개"], ["1", "한쪽 1개"]]} />
      <p className="nb-wsubhead">끈 만드는 법</p>
      <Tiles label="끈 만드는 법" value={ds.cord} cols={3} onPick={v => set({ cord: v })} options={(knit ? KNIT_CORDS : CROCHET_CORDS).map((k): [CordKind, string] => [k, CORD_KO[k]])} />
      {ds.cord === "chain" && <Tiles label="사슬끈 겹" value={ds.double ? "2" : "1"} cols={2} onPick={v => set({ double: v === "2" })} options={[["1", "한 겹"], ["2", "두 겹", "빼뜨기로 되돌아오기"]]} />}
      {ds.cord === "icord" && <Tiles label="아이코드 코 수" value={String(ds.sts ?? 4)} cols={2} onPick={v => set({ sts: v === "3" ? 3 : 4 })} options={[["3", "3코"], ["4", "4코"]]} />}
      <p className="ds-note">{CORD_NOTE[ds.cord]}</p>
      <p className="nb-wsubhead">끈 색</p>
      <Tiles label="끈 색" value={own ? "own" : "same"} cols={2} onPick={v => set({ color: v === "own" ? ds.color ?? (draft.color || "#EFE6D4") : null })} options={[["same", "실과 같은 색"], ["own", "다른 색"]]} />
      {own && <div className="ds-colors">
        <div className="cs-dots" role="radiogroup" aria-label="끈 색 고르기">
          {COLORS.map(([nm, hex]) => <button key={nm} type="button" role="radio" className="cs-dot" title={nm} aria-label={nm} aria-checked={ds.color!.toUpperCase() === hex.toUpperCase()} style={{ background: hex }} onClick={() => set({ color: hex })} />)}
        </div>
        <label className="ds-pick"><input type="color" value={ds.color!} onChange={e => set({ color: e.target.value })} />직접 고르기</label>
      </div>}
      <p className="nb-wsubhead">끈 끝</p>
      <Tiles label="끈 끝" value={ds.end} cols={4} onPick={v => set({ end: v as CordEnd })} options={(Object.keys(END_KO) as CordEnd[]).map((k): [CordEnd, string] => [k, END_KO[k]])} />
      <div className="ds-make">
        <h4>만드는 법</h4>
        <ol>
          <li><b>입구 둘레</b> {r1(mouth)}cm</li>
          {casing === "fold" ? <>
            <li><b>접는 선</b> 몸통 위에 한 단 ({knit ? "안뜨기" : "뒷고리 이랑"})</li>
            <li><b>통로</b> {r1(c)}cm 더 뜨고 안으로 접어 꿰매기 · 몸통 총 길이 {r1(draft.h + c + g.h)}cm</li>
          </> : E && <li><b>끈 구멍 단</b> 구멍 {E.holes}개 · 간격 {r1(E.gap)}cm{E.delta ? ` · 코 수가 맞지 않아 ${Math.abs(E.delta)}코를 ${E.delta > 0 ? "늘렸습니다" : "줄였습니다"}` : ""}</li>}
          <li><b>{CORD_KO[ds.cord]} {ds.cords}개</b> {cordMake(ds, draft as never, g).how}</li>
          <li><b>끈 길이</b> 둘레 × 2 + 20cm = {L}cm{ds.cords === 2 ? "씩" : ""} · 굵기 약 {r1(cordThick(ds, draft as never, g) * 10)}mm</li>
          <li><b>끈 끼우기</b> {ds.cords === 2 ? "서로 반대쪽에서 넣어 한 바퀴씩 돌린 뒤 넣은 쪽으로 빼기" : "한쪽에서 넣어 한 바퀴 돌린 뒤 넣은 쪽으로 빼기"}</li>
        </ol>
        <p className="ds-note">{ds.cord === "ribbon" ? "끈은 실 사용량에 넣지 않았습니다." : `끈에 드는 실 약 ${Math.ceil(cordYarnM(ds, draft as never, g))}m를 전체 실 사용량에 더했습니다.`}</p>
      </div>
    </div>
  );
}
/** 입구 of a piece with only these two ways (대바늘 납작 파우치) */
export function DrawstringTop(p: { draft: Draft; input: PlanInput; pp: Plan; onChange: (p: Partial<Draft>) => void }) {
  const knit = isKnit({ item: p.draft.item }), on = p.draft.closure === "drawstring";
  return <>
    <Tiles label="입구" value={on ? "drawstring" : "open"} cols={2} onPick={v => p.onChange({ closure: v as "open" | "drawstring", ...(v === "drawstring" && !p.draft.ds ? { ds: dsDefault(knit) } : {}) })} options={[["open", "열린 채로"], ["drawstring", "끈 조이기"]]} />
    {on && <DrawstringPanel {...p} knit={knit} />}
  </>;
}
