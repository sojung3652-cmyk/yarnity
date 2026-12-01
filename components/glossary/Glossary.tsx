"use client";
// 뜨개 용어집 (Kim's spec). Phones: the list (/glossary) and a term's own page (/glossary/[id]). Wide screens:
// the category tabs (180px, a column) | the list (420px) | the term in a panel on the right; a row changes only
// the panel (the address follows it, so a link or a reload lands on the same term).
// Cloth labels are the glossary's own patches (public/glossary/patch_{colour}.webp, stretched, no seams), in the
// category's colour; 전체 and the symbol squares are ivory (never white). The section titles of a term's page
// (뜨는 방법 / 자주 하는 실수 / 관련 용어) are slim ivory laces (Kim).
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { MobileTopBar } from "@/components/mobile/MobileTopBar";
import { useMobile, usePhone } from "@/components/mobile/useMobile";
import { CATEGORIES, DIFFICULTY, TERMS, categoryOf, colorOf, searchTerms, shortLine, termById, type GlossColor, type GlossTerm } from "@/lib/glossary";
import { GlossSymbol } from "./GlossSymbol";
import { WikiSummary } from "./WikiSummary";
import { useTermLine } from "@/lib/glossWiki";
import "./glossary.css";

const patch = (c: GlossColor): CSSProperties => ({ ["--gp" as string]: `url(/glossary/patch_${c}.webp)` });
const lace = (c: GlossColor): CSSProperties => ({ ["--gl" as string]: `url(/glossary/lace_${c}.webp)` });
const Chev = () => <svg className="gl-chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 5.5 16 12l-6.5 6.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>;

/** a square ivory patch with the term's symbol (or its first letter) */
const SymPatch = ({ term, size }: { term: GlossTerm; size: number }) => (
  <span className="gl-patch gl-sympatch" style={{ ...patch("ivory"), width: size, height: size }}><GlossSymbol term={term} size={size} /></span>
);

// ---------------------------------------------------------------- the list

function useList() {
  const [q, setQ] = useState(""), [cat, setCat] = useState<string>("all");
  const found = useMemo(() => searchTerms(q), [q]);
  const count = (id: string) => (id === "all" ? found.length : found.filter(t => t.category === id).length);
  const sections = useMemo(() => CATEGORIES.filter(c => cat === "all" || c.id === cat)
    .map(c => ({ c, terms: found.filter(t => t.category === c.id) })).filter(s => s.terms.length), [found, cat]);
  return { q, setQ, cat, setCat, count, sections, total: found.length };
}
type ListState = ReturnType<typeof useList>;

function Tabs({ s, column }: { s: ListState; column?: boolean }) {
  const tabs: { id: string; name: string; color: GlossColor }[] = [{ id: "all", name: "전체", color: "ivory" }, ...CATEGORIES];
  return (
    <div className={"gl-tabs" + (column ? " is-column" : "")} role="tablist" aria-label="카테고리">
      {tabs.map(t => (
        <button key={t.id} type="button" role="tab" aria-selected={s.cat === t.id} className="gl-tab gl-patch" style={patch(t.color)} onClick={() => s.setCat(t.id)}>
          <span>{t.name}</span><small>{s.count(t.id)}</small>
        </button>
      ))}
    </div>
  );
}

function Search({ s }: { s: ListState }) {
  return (
    <label className="gl-search"><span className="sr">용어 찾기</span>
      <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6" fill="none" stroke="currentColor" strokeWidth="1.6" /><path d="m16 16 4 4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
      <input type="search" value={s.q} placeholder="이름이나 약어(sc, dc)로 찾기" onChange={e => s.setQ(e.target.value)} />
    </label>
  );
}

/** `inline` (phones, Kim: 클릭한 위치에서 토글처럼): the picked term opens right under its own row */
function Rows({ s, selected, onPick, inline }: { s: ListState; selected?: string | null; onPick: (t: GlossTerm, e?: { target: EventTarget | null }) => void; inline?: (t: GlossTerm) => ReactNode }) {
  const line = useTermLine();
  if (!s.sections.length) return <p className="gl-none">{s.q ? "찾는 용어가 없습니다" : "이 칸에는 아직 용어가 없습니다"}</p>;
  return (
    <>
      {s.sections.map(({ c, terms }) => (
        <section key={c.id} className="gl-section" aria-labelledby={`gls-${c.id}`}>
          <h2 id={`gls-${c.id}`} className="gl-sec-title"><span className="gl-patch" style={{ ...patch(c.color), ...lace("ivory") }}>{c.name}</span></h2>
          <ul className="gl-rows">
            {terms.map(t => (
              <li key={t.id}>
                <button type="button" className={"gl-row" + (selected === t.id ? " is-on" : "")} aria-current={selected === t.id ? "true" : undefined} aria-expanded={inline ? selected === t.id : undefined} onClick={e => onPick(t, e)}>
                  <SymPatch term={t} size={44} />
                  <span className="gl-row-text"><b>{t.name}</b><span>{line(t)}</span></span>
                  <Chev />
                </button>
                {inline && selected === t.id && <div className="gl-inline">{inline(t)}</div>}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}

function Head({ total }: { total: number }) {
  return (
    <header className="gl-head">
      {/* the name on an ivory cloth label (Kim; it was the Glossary wordmark picture) */}
      <h1 className="gl-title"><span className="title-tag">뜨개 사전</span></h1>
      <p className="gl-count">가나다순 · {total}개</p>
    </header>
  );
}

/** the whole list on its own (the floating glossary over 도안 보기 / 따라 뜨기) */
export function GlossList({ total, onPick }: { total: number; onPick: (t: GlossTerm) => void }) {
  const s = useList();
  return <div className="glf-list"><Head total={total} /><Search s={s} /><Tabs s={s} /><Rows s={s} onPick={onPick} /></div>;
}

// ---------------------------------------------------------------- a term

/** the slim lace with a section's name - ivory on every lace of the glossary (Kim) */
const LaceTitle = ({ children }: { children: ReactNode }) => (
  <h3 className="gl-lace" style={lace("ivory")}><span>{children}</span></h3>
);

export function TermDetail({ term, onGo }: { term: GlossTerm; onGo: (t: GlossTerm) => void }) {
  const related = term.related.map(termById).filter((t): t is GlossTerm => !!t), line = useTermLine();
  return (
    <article className="gl-detail" aria-labelledby={`glt-${term.id}`}>
      <header className="gl-d-head">
        <SymPatch term={term} size={64} />
        <div>
          <p className="gl-d-cat">{categoryOf(term).name}</p>
          <h2 id={`glt-${term.id}`}>{term.name}</h2>
          <p className="gl-d-line">{line(term)}</p>
          {/* 뜨개인의 언어 have no US/UK patch, so an abbreviation's full form (or an English word's origin) goes here (Kim) */}
          {term.category === "community" && term.en.us && <p className="gl-d-alias">원래 말 · <span lang="en">{term.en.us}</span></p>}
          {term.aliases.length > 0 && <p className="gl-d-alias">다른 이름 · {term.aliases.join(", ")}</p>}
        </div>
      </header>
      {/* 뜨개인의 언어 (커뮤니티 표현) have no 난이도 or US/UK name, so no facts patch for them (Kim) */}
      {term.category !== "community" && (
        <dl className="gl-patch gl-facts" style={patch("ivory")}>
          <div><dt>난이도</dt><dd>{DIFFICULTY[term.difficulty] || "—"}</dd></div>
          <div><dt>미국식</dt><dd lang="en">{term.en.us ?? "—"}</dd></div>
          <div><dt>영국식</dt><dd lang="en">{term.en.uk ?? "—"}</dd></div>
        </dl>
      )}
      {/* 커뮤니티 표현: everyone writes the 설명 together (Kim; WikiSummary) */}
      {term.category === "community" ? <WikiSummary key={term.id} term={term} /> : <p className="gl-summary">{term.summary}</p>}
      {term.note && <p className="gl-note">{term.note}</p>}
      {term.steps.length > 0 && (
        <section className="gl-block">
          <LaceTitle>뜨는 방법</LaceTitle>
          <ol className="gl-steps">
            {term.steps.map((st, i) => (
              <li key={i} className={st.image ? undefined : "is-plain"}>
                <span className="gl-step-no" aria-hidden="true">{i + 1}</span>
                <p>{st.text}</p>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {st.image && <img className="gl-step-img" src={st.image} alt={`${i + 1}단계 그림`} />}
              </li>
            ))}
          </ol>
        </section>
      )}
      {term.mistake && (
        <section className="gl-block">
          <LaceTitle>자주 하는 실수</LaceTitle>
          <p className="gl-patch gl-mistake" style={patch("ivory")}>{term.mistake}</p>
        </section>
      )}
      {related.length > 0 && (
        <section className="gl-block">
          <LaceTitle>관련 용어</LaceTitle>
          <div className="gl-related">
            {related.map(r => <button key={r.id} type="button" className="gl-patch gl-chip" style={patch(colorOf(r))} onClick={() => onGo(r)}>{r.name}</button>)}
          </div>
        </section>
      )}
    </article>
  );
}

// ---------------------------------------------------------------- the pages

/** /glossary and /glossary/[id]. `id`: the term shown (a term's page on phones; the panel on wide screens).
 *  `inDict` (wide screens): the 용어집 menu of the 뜨개 사전 (components/dictionary) - /glossary/terms[/id], inside its frame */
export function GlossaryScreen({ id, inDict = false }: { id?: string; inDict?: boolean }) {
  const m = useMobile(), phone = !!usePhone(), router = useRouter(), s = useList();
  const [sel, setSel] = useState<string | null>(id ?? null);
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => { setSel(id ?? null); }, [id]);
  const back = () => { if (history.length > 1) router.back(); else router.push("/"); };
  if (m === null) return null;

  if (m) {
    // phones: a term's page
    const term = id ? termById(id) : null;
    if (id) return (
      <main className="gl gl-phone gl-phone-term">
        <MobileTopBar back={back} center={<h1 className="gl-bar-title">뜨개 사전</h1>} />
        {term ? <TermDetail term={term} onGo={t => router.push(`/glossary/${t.id}`)} /> : <p className="gl-none">이 용어를 찾지 못했습니다</p>}
      </main>
    );
    return (
      <main className="gl gl-phone">
        {/* the Glossary wordmark in the middle of the bar, as 나의 도안집 has My Patterns (Kim); the count under it */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <MobileTopBar back={back} center={<h1 className="gl-bar-logo"><span className="title-tag">뜨개 사전</span></h1>} />
        <p className="gl-count gl-phone-count">가나다순 · {TERMS.length}개</p>
        <Search s={s} />
        <Tabs s={s} />
        <Rows s={s} onPick={t => router.push(`/glossary/${t.id}`)} />
      </main>
    );
  }

  // wide screens: tabs | list | the term. Nothing chosen yet (/glossary): the list's first term comes up on its
  // memo slip by itself, so the page never opens empty (Kim); the address stays /glossary until one is picked
  const first = s.sections[0]?.terms[0] ?? null;
  // phones: nothing open until a row is tapped, and it opens under that row (a tap again closes it)
  const term = sel ? termById(sel) : phone ? null : first;
  const pick = (t: GlossTerm, e?: { target: EventTarget | null }) => {
    if (phone) {
      const row = (e?.target as HTMLElement | null)?.closest?.("li") ?? null;
      const was = sel === t.id; setSel(was ? null : t.id);
      history.replaceState(null, "", was ? (inDict ? "/glossary/terms" : "/glossary") : inDict ? `/glossary/terms/${t.id}` : `/glossary/${t.id}`);
      // the tapped row stays where it was on the screen (a term open above it closes and would pull it up)
      if (row) {
        const y = row.getBoundingClientRect().top, box = row.closest(".gl-list-scroll") as HTMLElement | null;
        const own = !!box && box.scrollHeight > box.clientHeight + 1; // the list's own scroll box, when it has one
        requestAnimationFrame(() => { const d = row.getBoundingClientRect().top - y; if (own) box!.scrollTop += d; else window.scrollBy(0, d); });
      }
      return;
    }
    setSel(t.id);
    // the address follows the panel without leaving the page
    history.replaceState(null, "", inDict ? `/glossary/terms/${t.id}` : `/glossary/${t.id}`);
    panel.current?.scrollTo({ top: 0 });
  };
  const Wrap = inDict ? "div" : "main";
  return (
    <Wrap className="gl gl-wide">
      {/* the heading as on My Page (Kim): 뜨개 사전 (it was 용어집) on the slim ivory lace in the middle, nothing under it */}
      <header className="gl-whead"><h1 className="gl-whead-title">뜨개 사전</h1></header>
      {/* in the 뜨개 사전 the categories are its filter row, over the list and the term (the room is narrower) */}
      {/* (Kim, 12/1) wide screens: the name and how many, the search at the right, a thin line; the categories as plain words */}
      {inDict && !phone && <header className="gl-dict-head"><h1>용어집<small>{TERMS.length}개</small></h1><Search s={s} /></header>}
      {inDict && <div className="gl-dict-tabs"><Tabs s={s} /></div>}
      <div className={"gl-cols" + (inDict ? " is-dict" : "")}>
        {!inDict && <aside className="gl-col-tabs"><Tabs s={s} column /></aside>}
        <div className="gl-col-list">
          {(!inDict || phone) && <Search s={s} />}
          <div className="gl-list-scroll"><Rows s={s} selected={term?.id ?? null} onPick={pick} inline={phone ? t => <TermDetail term={t} onGo={x => pick(x)} /> : undefined} /></div>
        </div>
        {/* wide screens (Kim): the term comes up from below like a memo slip; nothing chosen, no panel at all */}
        {!phone && <div key={term ? term.id : "none"} className={"gl-col-panel" + (term ? " is-memo" : " is-empty")} ref={panel}>
          {term ? <TermDetail term={term} onGo={pick} /> : (
            <div className="gl-panel-empty"><p>왼쪽 목록에서 용어를 고르면<br />여기에 뜨는 방법이 나옵니다.</p></div>
          )}
        </div>}
      </div>
    </Wrap>
  );
}
