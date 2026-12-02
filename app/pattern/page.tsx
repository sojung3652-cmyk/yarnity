"use client";
import { useMobile } from "@/components/mobile/useMobile";
import { MobilePatternScreen } from "@/components/mobile/MobilePatternScreen";
// 도안: the pattern as a printed pattern sheet (Kim's pick: "인쇄된 도안지", like it was drafted on paper).
// One sheet of paper on the desk: a header (the work's name, what it is, its size), three boxes - the
// finished shape drawn on graph paper, the supplies with the yarn amount, the gauge - then the rows in
// numbered sections (01 바닥, 02 몸통...) as a ruled table, with notes in the margin where to measure.
// The buttons (고치기 / 인쇄 / 뜨기 시작) sit above the sheet; printing shows the sheet alone (pattern.css).
import { useRouter } from "next/navigation";
import { pictureOf, type Example } from "@/lib/examples";
import { useExample } from "@/components/mine/useExample";
import { DiaryIcon, StitchButton } from "@/components/diary/Diary";
import { ClothLabel } from "@/components/newbook/ClothLabel";
import { Fragment, useEffect, useState } from "react";
import { useApp } from "@/components/AppProvider";
import { startEdit3d } from "@/lib/edit3d";
import { useBook } from "@/components/Book/BookProvider";
import { CopyLot } from "@/components/YarnInfo";
import { GlossText } from "@/components/glossary/GlossText";
import { drawing } from "@/lib/drawing";
import { useShot } from "@/lib/useShot";
import { ITEM, itemIdOf } from "@/lib/items";
import { kitSize } from "@/lib/wear";
import { fmt, plan, SHAPE_KO, type Row } from "@/lib/pattern";
import { isKnit, partName, shownPlan } from "@/lib/knit";
import { GAUGE_NOTE, patternGauge } from "@/lib/phrasing";
import { multiSized, SIZE_KEYS, SIZE_NOTE, SIZES } from "@/lib/sizes";
import { StepCards } from "@/components/StepCards";
import "@/components/stepcards.css";
import { KOREAN_LEGEND } from "@/lib/koreanNotation";
import { hookLabel, hookMmOf, yarnWeightText } from "@/lib/yarn";
import { WorkMore } from "@/components/WorkMore";
import { YarnPreviewButton } from "@/src/features/yarn3d/YarnPreviewButton";
import "./pattern.css";
import "@/components/mine/examples.css";

/** 생성 중 (Kim: 최종 도안 확인 - the pattern at once, 생성 중 while it is made): the page's ground, never a blank */
function Making() {
  return <main id="view-pattern" className="ps-main"><p className="ps-making" role="status">도안을 만드는 중입니다…</p></main>;
}

// phones: 완성 도안 as its own screen (components/mobile/MobilePatternScreen.tsx)
export default function PatternPage() {
  const m = useMobile();
  // nothing until the screen is known: the wide screen's PatternScreen must not take the phone's "just made"
  // signal (sessionStorage m.justMade: the links and the book covers) in the render before
  if (m === null) return <Making />;
  if (m) return <MobilePatternScreen />;
  return <PatternScreen />;
}

const STYLE_KEY = "iyarn.notation";
// 단 목록 | 단계 카드 (Kim): which of the two the rows are shown as - kept on this device, the same key the knitting screen uses
const VIEW_KEY = "iyarn.steps";
/** `example`: an 예시 도안 (/example/<id>), read-only - 인쇄, 3D, 내 도안으로 복사 and 뜨기 시작 (a copy is knitted: useExample) */
export function PatternScreen({ example }: { example?: Example } = {}) {
  const { ready, active } = useApp(), p = example?.work ?? active, ex = useExample(example);
  const book = useBook();
  const router = useRouter();
  useEffect(() => { if (ready && !p) router.replace("/new"); }, [ready, p, router]);
  // just made (NewBook save): the cover is picked on 도안 만들기's last step now, or given at random; nothing to ask here - Kim)
  useEffect(() => { try { sessionStorage.removeItem("m.justMade"); } catch {} }, []);
  // the 3D's front view, taken when the work was finished on the work screen (lib/shots; this browser only)
  const given = example && pictureOf(example), made3d = useShot(given ? undefined : p?.id, p, p ? shownPlan(p) : null, p?.updatedAt ?? 0, !example), shot = given ?? made3d;
  // 한국식 표기로 보기 (Kim): the rows' words either way - the choice is kept on this device
  const [style, setStyle] = useState<"plain" | "korean">("plain");
  useEffect(() => { try { if (localStorage.getItem(STYLE_KEY) === "korean") setStyle("korean"); } catch {} }, []);
  const pickStyle = (s: "plain" | "korean") => { setStyle(s); try { localStorage.setItem(STYLE_KEY, s); } catch {} };
  const [view, setView] = useState<"list" | "cards">("list");
  // 여러 사이즈 한 번에 (Kim): S (M) L together, the size picked in bold - kept on this device
  const [sizesAll, setSizesAll] = useState(false);
  useEffect(() => { try { if (localStorage.getItem("iyarn.sizes") === "all") setSizesAll(true); } catch {} }, []);
  const pickSizes = (all: boolean) => { setSizesAll(all); try { localStorage.setItem("iyarn.sizes", all ? "all" : "mine"); } catch {} };
  useEffect(() => { try { if (localStorage.getItem(VIEW_KEY) === "cards") setView("cards"); } catch {} }, []);
  const pickView = (v: "list" | "cards") => { setView(v); try { localStorage.setItem(VIEW_KEY, v); } catch {} };
  if (!ready || !p) return <Making />;

  const knit = isKnit(p), it = ITEM[itemIdOf(p)];
  // S (M) L together (lib/sizes): the size picked's rows, each number as the three sizes' own where they have that row
  const sized = SIZES[p.item ?? ""] ? multiSized(p, q => shownPlan(q, knit ? "plain" : style)) : null, multi = sizesAll && sized ? sized : null;
  const pp = multi?.plan ?? shownPlan(p, knit ? "plain" : style);
  const rounds = p.object === "coaster" || p.object === "bag";

  // the rows in sections by part; runs of identical rows read as one line ("26–50단")
  const sections: { part: Row["part"]; rows: { label: string; r: Row }[] }[] = [];
  for (let i = 0; i < pp.rows.length; i++) {
    const r = pp.rows[i];
    if (!sections.length || sections[sections.length - 1].part !== r.part) sections.push({ part: r.part, rows: [] });
    let label = r.label, j = i;
    if (r.part === "body" || r.part === "rows" || r.part === "rounds") {
      while (j + 1 < pp.rows.length && pp.rows[j + 1].part === r.part && pp.rows[j + 1].how === r.how) j++;
      if (j > i) label = `${r.label.replace("단", "")}–${pp.rows[j].label}`;
    }
    sections[sections.length - 1].rows.push({ label, r });
    i = j;
  }
  const count = (part: Row["part"]) => pp.rows.filter(x => x.part === part).length;

  const size = kitSize(p) ?? (p.object === "rows" ? `폭 ${p.a} × 길이 ${p.b}cm` : p.object === "tube" ? `둘레 ${p.a} · ${it.id === "headband" ? "폭" : "높이"} ${p.h}cm`
    : `${SHAPE_KO[p.shape]} ${p.shape === "circle" ? `지름 ${p.a}cm` : `${p.a} × ${p.b}cm`}${p.object === "bag" ? ` · 높이 ${p.h}cm` : ""}`);
  const colors = [{ hex: p.color, name: p.colorName, no: p.colorNo, lot: p.lot }, ...(p.moreColors ?? [])].filter(c => c.hex || c.name);
  const mm = hookMmOf(p);
  const made = new Date(p.created).toLocaleDateString("ko-KR", { year: "numeric", month: "long", day: "numeric" });

  return (
    <main id="view-pattern" className="ps-main">
      <div className="ps-actions">
        {/* the way back, top right (Kim, 12/2; it was at the left): to 나의 도안집 - going back in the history reopened the book a just-made
            pattern came from, over this page */}
        <span className="ps-back"><ClothLabel side="back" type="button" onClick={() => router.push("/my")}>← 뒤로</ClothLabel></span>
        <div className="ps-btns">
          {/* Girl's Diary (components/diary): two round cloth buttons and the lavender lace tag */}
          {!example && <StitchButton icon={DiaryIcon.pen} patch="/brand/btn_edit.webp" label="고치기" onClick={() => { startEdit3d(); book.editHere(p.id); }} />}
          <StitchButton icon={DiaryIcon.print} patch="/brand/btn_print.webp" label="인쇄" onClick={() => window.print()} />
          <YarnPreviewButton source={p} plan={pp} look="ps" onEdit={example ? undefined : () => { startEdit3d(); book.editHere(p.id); }} />
          {example && <button type="button" className="ps-label" onClick={() => { ex.copy(); router.push("/pattern"); }}><span>내 도안으로 복사</span></button>}
          {/* 이어서 뜨기 on the site's linen label (Kim) */}
          <span id="startBtn" className="ps-start">{example
            ? <ClothLabel side="next" type="button" onClick={ex.start}>{ex.startText}</ClothLabel>
            : <ClothLabel side="next" href="/track">{p.current > 0 ? (p.current >= pp.rows.length ? "뜨기 기록 보기 →" : `이어서 뜨기 · ${pp.rows[p.current].label} →`) : "뜨기 시작 →"}</ClothLabel>}</span>
        </div>
      </div>

      <article className="ps-sheet" aria-labelledby="patTitle">
        {/* header: the maker's line, the name, what it is */}
        <header className="ps-head">
          <p className="ps-kicker" lang="en"><span>Yarnity</span><span>Crochet Pattern</span><span>{made}</span></p>
          {/* the work's ··· at the right end of the title row (Kim) */}
          <div className="ps-title-row"><h1 id="patTitle">{p.name}</h1>{example ? <span className="ex-tag">예시</span> : <WorkMore p={p} />}</div>
          <p className="ps-sub">{it.name} · {size}</p>
        </header>

        <section className="ps-boxes" aria-label="한눈에 보기">
          {/* the finished shape on graph paper (drawing() only interpolates numbers, fixed labels and hex colours) */}
          <div className="ps-box ps-shape">
            <h2 className="ps-box-title">완성 모양</h2>
            {shot
              // eslint-disable-next-line @next/next/no-img-element
              ? <img className="ps-shot" src={shot} alt={example?.photo ? "완성 사진" : "완성 모양 (3D, 앞에서 본 모습)"} />
              : <div className="ps-grid drawing" id="drawing" aria-label="완성 모양 도면" dangerouslySetInnerHTML={{ __html: drawing(p, pp, p.color, p.moreColors?.map(c => c.hex)) }} />}
          </div>
          <div className="ps-box">
            <h2 className="ps-box-title">준비물</h2>
            <dl className="ps-dl">
              <div><dt>실</dt><dd>{[p.yarn, p.materials?.join(" · ")].filter(Boolean).join(" · ") || "—"}<small>{yarnWeightText(p)}</small></dd></div>
              <div><dt>바늘</dt><dd>{hookLabel(mm)}</dd></div>
              {colors.length > 0 && <div><dt>색</dt><dd>{colors.map((c, i) => (
                <span key={i} className="ps-color">{c.hex && <i style={{ background: c.hex }} />}{c.name || (c.hex ? `직접 고른 색 ${c.hex.toUpperCase()}` : "직접 고른 색")}{c.no ? ` ${c.no}` : ""}{c.lot && <small>LOT {c.lot} <CopyLot lot={c.lot} /></small>}</span>
              ))}</dd></div>}
              {/* 실 양: left out until its reckoning is settled (Kim) */}
            </dl>
          </div>
          <div className="ps-box">
            <h2 className="ps-box-title">게이지</h2>
            <p className="ps-gauge"><b>{fmt(pp.g.h * 10)}</b><span>mm</span></p>
            <p className="ps-small">한 코 높이 · {pp.g.measured ? "직접 잰 값" : "예상 값"}</p>
            {/* 게이지 안내 (Kim): the pattern's own gauge in 10cm, and what to do when the reader's differs */}
            <p className="ps-small">{`도안 기준 게이지는 10cm에 ${patternGauge(p).st10}코, ${patternGauge(p).rows10}단입니다. ${GAUGE_NOTE}`}</p>
            <p className="ps-small">{rounds ? "3단을 뜬 뒤 지름을 재면 남은 단을 내 손에 맞게 다시 계산합니다." : "5단을 뜬 뒤 폭과 높이를 재면 남은 단 수를 고쳐 드립니다."}</p>
            {isKnit(p) ? <p className="ps-small ps-rule"><b>겉면 · 안면</b> 홀수 단은 겉면, 짝수 단은 안면에서 뜹니다. 단 끝에서 편물을 뒤집어 다음 단을 뜹니다.</p> : <p className="ps-small ps-rule"><b>기둥사슬</b> {p.object === "rows" ? "단 끝에서 기둥사슬 1코를 세우고 뒤집어 다음 단을 뜹니다." : "한 단을 첫 코에 빼뜨기로 닫고, 바로 그 자리 위에 다음 단의 기둥사슬 1코를 세웁니다."} 짧은뜨기의 기둥사슬은 코 수에 세지 않습니다.</p>}
          </div>
        </section>

        {/* the rows, section by section */}
        <section className="ps-rows" id="patRows" aria-label="단별 도안">
          {sized && <div className="ps-style">
            <span className="sc-seg" role="radiogroup" aria-label="사이즈 표기">
              {([["mine", "내 사이즈만"], ["all", `${SIZE_KEYS.join(" (").replace(/ \(L$/, ") L")} 함께`]] as const).map(([k, t]) => <button key={k} type="button" role="radio" aria-checked={(k === "all") === sizesAll} onClick={() => pickSizes(k === "all")}>{t}</button>)}
            </span>
          </div>}
          {multi && <p className="ps-legend">{SIZE_NOTE} 굵은 숫자가 고른 사이즈({SIZE_KEYS[multi.chosen]})입니다.</p>}
          <div className="ps-style">
            <span className="sc-seg" role="radiogroup" aria-label="도안 보기">
              {([["list", "단 목록"], ["cards", "단계 카드"]] as const).map(([k, t]) => <button key={k} type="button" role="radio" aria-checked={view === k} onClick={() => pickView(k)}>{t}</button>)}
            </span>
          </div>
          {!knit && view === "list" && <div className="ps-style">
            <span className="ps-seg" role="radiogroup" aria-label="도안 글 표기">
              {([["plain", "풀어 쓰기"], ["korean", "한국식 표기"]] as const).map(([k, t]) => <button key={k} type="button" role="radio" aria-checked={style === k} onClick={() => pickStyle(k)}>{t}</button>)}
            </span>
          </div>}
          {!knit && view === "list" && style === "korean" && <p className="ps-legend">{KOREAN_LEGEND}</p>}
          {view === "cards" && <>
            <StepCards p={p} pp={pp} startName={knit ? "코잡기" : undefined} />
            <p className="sc-credit">이 기호도안은 Yarnity가 공식으로 계산해 만든 것입니다.</p>
          </>}
          {view === "list" && sections.map((s, k) => (
            <div key={k} className="ps-part">
              <h2 className="ps-part-title"><span className="ps-part-no">{String(k + 1).padStart(2, "0")}</span>{partName(s.part, p)}
                <span className="ps-part-cnt">{s.part === "handle" && !s.rows.some(x => x.r.grown) ? count(s.part) + "개" : s.part === "start" ? "" : count(s.part) + "단"}</span></h2>
              <table className="ps-table">
                <tbody>
                  {s.rows.map(({ label, r }) => (
                    <Fragment key={r.idx}>
                      <tr>
                        <th scope="row">{label}</th>
                        <td>{multi ? <Sized text={r.how} at={multi.chosen} /> : <GlossText text={r.how} />}<small>{r.why}</small></td>
                        <td className="ps-n">{r.n > 0 && <>{multi && r.nSizes ? <Sized text={r.nSizes.join(" (").replace(/ \((\d+)$/, ") $1")} at={multi.chosen} /> : r.n}<span>코</span></>}</td>
                      </tr>
                      {r.part === "bottom" && r.no === 3 && <tr className="ps-note"><td colSpan={3}><span>※</span>여기서 한 번 지름을 재면 남은 단을 다시 계산합니다.</td></tr>}
                      {(r.part === "rows" || r.part === "rounds") && r.no === 1 && <tr className="ps-note"><td colSpan={3}><span>※</span>5단을 뜬 뒤 폭{r.part === "rounds" ? "(둘레)" : ""}과 높이를 재면 남은 단 수를 고쳐 드립니다.</td></tr>}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        </section>

        <footer className="ps-foot" lang="en"><span>yarnity · intelligent crochet</span><span>{p.name}</span></footer>
      </article>
    </main>
  );
}

/** a row written for three sizes (lib/sizes): "70 (78) 90" with the size picked in bold */
function Sized({ text, at }: { text: string; at: 0 | 1 | 2 }) {
  const parts = text.split(/(\d+(?:\.\d+)? \(\d+(?:\.\d+)?\) \d+(?:\.\d+)?)/);
  return <>{parts.map((s, i) => { const m = s.match(/^(\S+) \((\S+)\) (\S+)$/); if (!m || i % 2 === 0) return <Fragment key={i}>{s}</Fragment>;
    const v = [m[1], m[2], m[3]], b = (k: number) => (k === at ? <b className="ps-size">{v[k]}</b> : <span className="ps-size-other">{v[k]}</span>);
    return <span key={i} className="ps-sizes">{b(0)} ({b(1)}) {b(2)}</span>; })}</>;
}
