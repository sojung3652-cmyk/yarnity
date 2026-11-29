"use client";
// 가져온 도안 · Yarnity 방식으로 보기 (/my/imported/[id]/yarnity, web, Kim: mockup A). Left: the pattern's page as
// it is (the row picked on the right shows its page); right: the rows read into Yarnity's way of writing them -
// 단 | 한국식 표기 | 적힌 코 수 | 셈한 코 수 - and under them the chart (a flat crochet piece's in symbols, a round
// bottom's as lib/drawMap draws Yarnity's own), and 3D로 보기: the yarn engine with the pattern's own counts (lib/importRead).
// A row whose sum differs from what is written stays as written, with the sum beside it in red (Kim: 원본 그대로 +
// 표시). A PDF with its own text is read here on the device; a photo or a scan has no text, and is read by Claude
// only after the user agrees for this pattern (Kim: 매번 물어본 뒤 보냄) - the box says the pages go to Anthropic.
// The result is kept on this pattern's own record in this browser only (lib/imported `read`).
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { pdfjs, updateImported, useImported, type Imported } from "@/lib/imported";
import { chartOf, differs, hookOf, labelOf, pdfText, readAiRows, readPattern, roundChartPlan, rowLabel, yarnShapeOf, type PatternRead } from "@/lib/importRead";
import type { Chart } from "@/lib/crochetChart";
import type { Plan, Shape } from "@/lib/pattern";
import { drawMap } from "@/lib/drawMap";
import dynamic from "next/dynamic";
import { ClothLabel } from "@/components/newbook/ClothLabel";
import { DEFAULT_COLOR } from "@/src/features/yarn3d/fromPattern";
import type { YarnPattern } from "@/src/features/yarn3d/engine";
// the 3D (Kim: 그럼 3D는? · 둘 다 해): the same work screen as everywhere, loaded when it is pressed
const YarnWorkspace = dynamic(() => import("@/src/features/yarn3d/YarnWorkspace"), { ssr: false });
import { drawPage, type PdfDoc } from "./ImportedViewer";
import "./imported.css";

const AI_PAGES = 12;
type Phase = "reading" | "ask" | "sending" | "done" | "fail";

/** a page as a JPEG for /api/pattern-read: a photo as it was kept (1600px), a PDF page drawn 1600px wide */
async function pageJpeg(p: Imported, doc: PdfDoc | null, i: number): Promise<string> {
  let blob: Blob | undefined = p.pages?.[i];
  if (p.kind === "pdf" && doc) {
    const c = document.createElement("canvas"); await drawPage(c, p, doc, i, 1600 / Math.min(3, window.devicePixelRatio || 1), 0);
    blob = await new Promise<Blob>((res, rej) => c.toBlob(b => (b ? res(b) : rej(new Error("toBlob"))), "image/jpeg", .85));
  }
  if (!blob) throw new Error("page");
  const buf = new Uint8Array(await blob.arrayBuffer()); let s = "";
  for (let k = 0; k < buf.length; k += 0x8000) s += String.fromCharCode(...buf.subarray(k, k + 0x8000));
  return btoa(s);
}
const AI_SAY: Record<string, string> = {
  not_configured: "AI 읽기가 아직 켜져 있지 않습니다.", not_granted: "AI 읽기 권한이 없습니다.",
  rate_limited: "요청이 많습니다. 잠시 뒤에 다시 해 주십시오.", image_rejected: "이 쪽은 보낼 수 없는 크기입니다.",
};

/** the chart in the usual symbols (JIS): 짧은뜨기 ×, 긴뜨기 T, 한길긴뜨기 T with one bar across, 두길 two, 세길 three,
 *  빼뜨기 a dot, 사슬 a small ring, 구슬 · 팝콘 · 퍼프 an oval, 피코 a ring */
function ChartSymbols({ c }: { c: Chart }) {
  const U = 16, W = (c.W + 1) * U, H = (c.H + 1) * U, X = (x: number) => (x + .5) * U, Y = (y: number) => H - (y + .3) * U, parts: ReactNode[] = [];
  c.ch.forEach((q, i) => parts.push(<ellipse key={"c" + i} cx={X(q[0])} cy={Y(q[1])} rx={U * .3} ry={U * .17} />));
  c.st.forEach((t, i) => {
    const [bx, by] = t.b, [tx, ty] = t.t, k = "s" + i, x0 = X(bx), y0 = Y(by), x1 = X(tx), y1 = Y(ty);
    if (t.type === "sc" || t.type === "crab") { const mx = x0 + (x1 - x0) * .7, my = y0 + (y1 - y0) * .7, r = U * .26; /* near the head: clear of the chain below */ parts.push(<path key={k} d={`M${mx - r} ${my - r}L${mx + r} ${my + r}M${mx + r} ${my - r}L${mx - r} ${my + r}`} />); return; }
    if (t.type === "sl") { parts.push(<circle key={k} cx={(x0 + x1) / 2} cy={(y0 + y1) / 2} r={U * .14} className="iy-fill" />); return; }
    if (t.type === "picot") { parts.push(<circle key={k} cx={x1} cy={y1} r={U * .22} />); return; }
    if (t.type === "bob" || t.type === "pop" || t.type === "puff") { parts.push(<ellipse key={k} cx={(x0 + x1) / 2} cy={(y0 + y1) / 2} rx={U * .3} ry={Math.abs(y1 - y0) * .42} />); return; }
    const bars = t.type === "dc" ? 1 : t.type === "tr" ? 2 : t.type === "dtr" ? 3 : 0, dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len, ny = dx / len, cross: string[] = [];
    for (let b = 0; b < bars; b++) { const f = .38 + b * .16, cx = x0 + dx * f, cy = y0 + dy * f, h = U * .22; cross.push(`M${cx - nx * h - dx / len * 2} ${cy - ny * h + 2}L${cx + nx * h + dx / len * 2} ${cy + ny * h - 2}`); }
    parts.push(<path key={k} d={`M${x0} ${y0}L${x1} ${y1}M${x1 - nx * U * .3} ${y1 - ny * U * .3}L${x1 + nx * U * .3} ${y1 + ny * U * .3}${cross.join("")}`} />);
  });
  return (
    <svg className="iy-chart" viewBox={`0 0 ${W} ${H}`} style={{ maxWidth: W * 1.4 }} role="img" aria-label="기호도안">
      <g fill="none" stroke="#7A7068" strokeWidth={1.3} strokeLinecap="round">{parts}</g>
    </svg>
  );
}

/** 원형 기호도안 (Kim: 둘 다 해): the bottom's rounds drawn as Yarnity draws its own (lib/drawMap) - a magic
 *  ring or the starting chain in the middle, + and V growing outward - with the pattern's own counts */
function RoundChart({ plan, shape }: { plan: Plan; shape: Shape }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current; if (!cv) return;
    const draw = () => drawMap(cv, plan, shape, plan.rows.length, () => "done", "#6E5350");
    draw(); const ro = new ResizeObserver(draw); ro.observe(cv); return () => ro.disconnect();
  }, [plan, shape]);
  return <canvas ref={ref} className="iy-round" role="img" aria-label={`원형 기호도안 ${plan.rows.length}단`} />;
}

export function ImportedYarnity({ id }: { id: string }) {
  const { ready, list } = useImported();
  const p = list.find(x => x.id === id) ?? null;
  const [doc, setDoc] = useState<PdfDoc | null>(null), [page, setPage] = useState(0);
  const [phase, setPhase] = useState<Phase>("reading"), [note, setNote] = useState(""), [prog, setProg] = useState(0);
  const canvasRef = useRef<HTMLCanvasElement>(null), stageRef = useRef<HTMLDivElement>(null), taskRef = useRef<{ destroy: () => unknown } | null>(null);
  const [stageW, setStageW] = useState(0);
  const read = p?.read ?? null;

  // the PDF, opened once
  useEffect(() => {
    if (!p || p.kind !== "pdf" || !p.pdf || doc) return;
    let alive = true;
    (async () => {
      try { const lib = await pdfjs(); const t = lib.getDocument({ data: new Uint8Array(await p.pdf!.arrayBuffer()) }); taskRef.current = t; const d = await t.promise; if (alive) setDoc(d); }
      catch { if (alive) { setPhase("fail"); setNote("이 PDF를 열지 못했습니다."); } }
    })();
    return () => { alive = false; };
  }, [p?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { taskRef.current?.destroy(); }, []);

  // read once: a PDF's own text here on the device; with none (a scan) or a photo, ask before sending
  useEffect(() => {
    if (!p) return;
    if (p.read) { setPhase("done"); return; }
    if (p.kind === "photo") { setPhase("ask"); return; }
    if (!doc) return;
    let alive = true;
    (async () => {
      try {
        const r = readPattern(await pdfText(doc), "text");
        if (!alive) return;
        if (r.rows.length) { await updateImported(p.id, { read: r }); setPhase("done"); } else setPhase("ask");
      } catch { if (alive) setPhase("ask"); }
    })();
    return () => { alive = false; };
  }, [p?.id, !!p?.read, doc]); // eslint-disable-line react-hooks/exhaustive-deps

  // the page shown on the left
  useEffect(() => {
    const el = stageRef.current; if (!el) return;
    const ro = new ResizeObserver(() => setStageW(el.clientWidth)); ro.observe(el); setStageW(el.clientWidth);
    return () => ro.disconnect();
  }, [p?.id]);
  useEffect(() => {
    if (!p || !canvasRef.current || !stageW || (p.kind === "pdf" && !doc)) return;
    drawPage(canvasRef.current, p, doc, Math.min(page, p.pageCount - 1), stageW, p.turns?.[page] ?? 0).catch(() => {});
  }, [p?.id, p?.pages, p?.turns, doc, page, stageW]); // eslint-disable-line react-hooks/exhaustive-deps

  const send = async () => {
    if (!p) return; setPhase("sending"); setNote(""); setProg(0);
    const n = Math.min(p.pageCount, AI_PAGES), pages: string[][] = []; let err = "";
    for (let i = 0; i < n; i++) {
      setProg(i + 1);
      try {
        const res = await fetch("/api/pattern-read", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ image: { mediaType: "image/jpeg", data: await pageJpeg(p, doc, i) } }) });
        const j = await res.json().catch(() => ({}));
        if (!res.ok) { err = j.error ?? "failed"; if (err === "not_configured" || err === "not_granted") break; pages.push([]); continue; }
        pages.push(readAiRows(j.read).lines);
      } catch { err = "failed"; pages.push([]); }
    }
    const r = readPattern(pages, "ai");
    if (r.rows.length) { await updateImported(p.id, { read: r }).catch(() => {}); setPhase("done"); if (err) setNote("몇 쪽은 읽지 못했습니다."); }
    else { setPhase("fail"); setNote(err ? (AI_SAY[err] ?? "읽지 못했습니다. 잠시 뒤에 다시 해 주십시오.") : "이 도안에서 단별 설명을 찾지 못했습니다. 기호도안만 있는 도안은 아직 읽지 못합니다."); }
  };
  const again = async () => { if (!p) return; await updateImported(p.id, { read: undefined }).catch(() => {}); setNote(""); setPhase(p.kind === "photo" || !doc ? "ask" : "reading"); };

  const chart = useMemo(() => (read ? chartOf(read) : null), [read]);
  const ring = useMemo(() => (read && !chart ? roundChartPlan(read) : null), [read, chart]);
  // the 3D: the pattern's own counts in the engine's shapes; the size is a guess from the hook (said on screen)
  const [y3, setY3] = useState(false);
  const yarn = useMemo(() => {
    const y = read ? yarnShapeOf(read, hookOf(p?.yarn ?? "")) : null; if (!y) return null;
    const pattern: YarnPattern = { shape: y.shape, colors: [DEFAULT_COLOR], yarnMm: Math.round(y.hookMm * .85 * 10) / 10 /* hook ÷ yarn ≈ 1.2: the engine calls that a good match */, hookMm: y.hookMm, strap: "none", strapCm: 0, material: "cotton" };
    return { pattern, parts: y.parts };
  }, [read, p?.yarn]);
  if (!ready) return null;
  if (!p) return <div className="iv-missing"><p>이 도안을 찾지 못했습니다.</p><Link href="/my" className="my-btn is-sub">나의 도안집으로</Link></div>;
  const off = read ? read.rows.filter(differs).length : 0;
  const why = !read || chart || ring ? "" : read.craft === "knit" ? "대바늘 도안은 단별 표로만 보여 드립니다."
    : read.round ? "원형으로 뜨는 도안이라 기호도안은 그리지 않았습니다." : !read.base ? "시작 사슬 수가 적혀 있지 않아 기호도안을 그리지 못했습니다." : "이 도안의 단은 기호도안으로 그리지 못했습니다.";

  return (
    <div className="iy">
      <div className="iy-orig">
        <p className="iy-head"><Link href={`/my/imported/${p.id}`} className="iv-back">← 보면서 따라 뜨기</Link><span>원본 {Math.min(page, p.pageCount - 1) + 1} / {p.pageCount}쪽</span></p>
        <div className="iy-paper" ref={stageRef}><canvas ref={canvasRef} className="iv-canvas" role="img" aria-label={`${p.title} 원본 ${page + 1}쪽`} /></div>
        {p.pageCount > 1 && <p className="iv-links iy-turn">
          <button type="button" disabled={page <= 0} onClick={() => setPage(x => Math.max(0, x - 1))}>이전 쪽</button><span aria-hidden="true">·</span>
          <button type="button" disabled={page >= p.pageCount - 1} onClick={() => setPage(x => Math.min(p.pageCount - 1, x + 1))}>다음 쪽</button>
        </p>}
      </div>

      <div className="iy-side">
        <h1 className="iv-title"><span>{p.title}</span></h1>
        <p className="iy-kicker" lang="en">yarnity way</p>

        {phase === "reading" && <p className="iy-say">도안을 읽고 있습니다.</p>}
        {phase === "ask" && (
          <section className="iv-card iy-ask" aria-labelledby="iyAsk">
            <p id="iyAsk" className="iy-ask-h">{p.kind === "photo" ? "사진 도안은 AI가 읽어야 합니다" : "이 PDF는 글자가 그림으로만 들어 있습니다"}</p>
            <p className="iy-say">쪽 사진{p.pageCount > AI_PAGES ? `(앞의 ${AI_PAGES}쪽)` : ""}을 Anthropic의 Claude로 보내 단별 설명을 읽게 합니다. 보낸 사진과 읽은 글은 Yarnity가 서버에 저장하지 않고, 결과는 이 브라우저에만 남습니다.</p>
            <p className="iy-say is-sub">구매한 도안이라면 판매처의 이용 조건을 확인한 뒤 보내 주십시오.</p>
            <div className="iy-acts">
              <Link href={`/my/imported/${p.id}`} className="my-btn is-sub">보내지 않기</Link>
              <button type="button" className="my-btn" onClick={send}>보내서 읽기</button>
            </div>
          </section>
        )}
        {phase === "sending" && <p className="iy-say" aria-live="polite">{prog} / {Math.min(p.pageCount, AI_PAGES)}쪽을 읽고 있습니다.</p>}
        {phase === "fail" && <section className="iv-card"><p className="iy-say">{note}</p><div className="iy-acts"><Link href={`/my/imported/${p.id}`} className="my-btn is-sub">보면서 따라 뜨기</Link><button type="button" className="my-btn" onClick={() => setPhase("ask")}>다시 해 보기</button></div></section>}

        {phase === "done" && read && <>
          <p className="iy-meta">{read.how === "text" ? "PDF의 글자를 이 기기에서 읽었습니다" : "Claude가 사진에서 옮겨 적은 글을 셈했습니다"} · {read.rows.length}줄{off ? <> · <b className="iy-off">코 수가 다른 단 {off}개</b></> : null}</p>
          {yarn && <div className="iy-3d"><ClothLabel side="next" type="button" onClick={() => setY3(true)}>3D로 보기</ClothLabel></div>}
          {note && <p className="iy-say is-sub">{note}</p>}
          <table className="iy-rows">
            <thead><tr><th scope="col">단</th><th scope="col">한국식 표기</th><th scope="col">적힌</th><th scope="col">셈</th></tr></thead>
            <tbody>
              {read.rows.map((r, i) => {
                const bad = differs(r), src = labelOf(r.source)?.rest ?? r.source;
                return (
                  <tr key={i} className={(bad ? "is-off" : "") + (p.pageCount > 1 && r.page === page ? " is-page" : "")} onClick={() => setPage(r.page)}>
                    <th scope="row">{rowLabel(r)}</th>
                    <td>{r.text}{src && src !== r.text && read.how === "text" && !/[가-힣]/.test(src) ? <small>원본 {src}</small> : null}
                      {bad && <em>셈하면 {r.counted}코입니다. 원본을 확인해 주십시오.</em>}</td>
                    <td>{r.written ?? "—"}</td>
                    <td className="iy-sum">{r.counted ?? "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <section className="iy-chart-box" aria-label="기호도안">
            <p className="iv-label">기호도안</p>
            {ring ? <><RoundChart plan={ring.plan} shape={ring.shape} /><p className="iy-say is-sub">{ring.shape === "oval" ? `시작 사슬 ${read.base}코를 돌아 ` : "매직링에서 "}바닥 {ring.plan.rows.length}단까지 그렸습니다.{ring.rest ? ` 그다음 ${ring.rest}단은 코 수를 늘리지 않고 올라가는 옆면입니다.` : ""}</p></> : null}
            {ring ? null : chart ? <><ChartSymbols c={chart} /><p className="iy-say is-sub">시작 사슬 {read.base}코에서 {Math.min(16, read.rows.reduce((a, r) => a + r.to - r.from + 1, 0))}단까지 그렸습니다.</p></> : <p className="iy-say is-sub">{why}</p>}
          </section>
          <p className="iv-links is-sub"><button type="button" onClick={again}>다시 읽기</button></p>
          {y3 && yarn && <YarnWorkspace pattern={yarn.pattern} onClose={() => setY3(false)} extra={{ title: p.title, parts: yarn.parts, caption: `원본 도안의 코 수 그대로 · 크기는 ${yarn.pattern.hookMm}mm 바늘로 어림한 것입니다` }} />}
        </>}
      </div>
    </div>
  );
}
