"use client";
// "도안 만들기" as an open book in four steps: ① name ② item ③ every input: yarn, hook and colours (left),
// shape and size (right) ④ the check: the supplies with the yarn amount (left), the preview (right).
// Items come from lib/items.ts and map onto the stitch engine (lib/pattern: plan, gauge) unchanged.
// The draft is saved to iyarn.draft and the step to iyarn.newstep, so a refresh resumes where you were.
// The step itself is in the address (/new?step=n, see components/Book/BookProvider.tsx), so Back/Forward
// move between steps. useNewBook() holds all of the state and builds the two pages; they are drawn either
// in the one 3D book (wide screens with WebGL: components/Book/WizardSpread.tsx) or, as before, in this
// one-page CSS book (<NewBook />: phones, no WebGL).
// Editing a saved work: /new?edit=<id> opens step 3 (every input) prefilled; "도안 보기" overwrites that work (its
// knitting progress restarts if the pattern changed - the old row position would no longer match).
import Link from "next/link";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { Fragment, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { useApp } from "@/components/AppProvider";
import { drawing } from "@/lib/drawing";
import { engineDims, ENGINE, fieldsFor, softOf, freshDraft, GROUPS, HANDLE_PRESETS, ITEM, ITEMS, itemIdOf, LEN_RANGE, type FieldKey, type Item, type ItemId } from "@/lib/items";
import { fitNote, gauge, grownHandle, openingN, plan, SHAPE_KO, snapSize, type Handle, type PlanInput, type Shape, withHandleStyle } from "@/lib/pattern";
import { store } from "@/lib/store";
import { binder, hasContent } from "@/lib/binder";
import { BUTTONS, LABEL_GROUPS, extraPic } from "@/lib/extras";
import { shots } from "@/lib/shots";
import { softWord } from "@/src/features/yarn3d/YarnWorkspace";
import { endEdit3d } from "@/lib/edit3d";
import { ExtraPicker } from "./ExtraPicker";
import type { Draft } from "@/lib/types";
import { ItemArt } from "./ItemArt";
import { TitleCover, TitlePage } from "./TitlePage";
import { ClothLabel } from "./ClothLabel";
import { CoverChoice } from "./CoverChoice";
import { ColorStudio } from "./ColorStudio";
import { PhotoShape } from "./PhotoShape";
import { YarnCheck } from "./YarnCheck";
import { SmoothRange } from "./SmoothRange";
import { StartChoice } from "./StartChoice";
import { specToDraft } from "@/lib/sketchShape";
import { CROCHET, type CrochetStitch } from "@/lib/pattern";
import { CHART_MULT, type ChartKey } from "@/lib/crochetChart";
import { DrawPad } from "./DrawPad";
import { PaintPad } from "./PaintPad";
import { CoasterPanel, kindOf } from "./CoasterShapes";
import { COASTER_KO, coasterPlan, isDotCoaster, isShapedCoaster } from "@/lib/coasterShapes";
import { GoldX } from "@/components/GoldX";
import { SuppliesPage, YarnPage, yarnStepOk, yarnThickOk } from "./YarnStep";
import { Head, MotifSwitch, PanelYarn, Slide, Tiles, WebCheck, WebHook, WebItems, WebStitch, WebStitchByNeedle, WebYarn } from "./WebPages";
import { isKnit, stitchOf } from "@/lib/knit";
import { yarnUse } from "@/lib/yarnUse";
import { hookLabel, hookMmOf, yarnWeightText } from "@/lib/yarn";
import { Fold, useOneOpen } from "./Fold";
import { canTurn, snapshot, startTurn, type Snapshot, type Turn } from "./pageTurn";
import { useMobile, usePhone } from "@/components/mobile/useMobile";
import { useBook, type WizStep } from "@/components/Book/BookProvider";
import { AskAiLine } from "@/components/AskAiLine";
import { useWide } from "@/src/features/yarn3d/useWide";
import type { WorkDesk } from "@/src/features/yarn3d/WorkLeft";
import { partsOf, useYarn3D, YarnPreviewButton } from "@/src/features/yarn3d/YarnPreviewButton";
import { YarnPagePreview } from "@/src/features/yarn3d/YarnPagePreview";
import { bookPause } from "@/src/features/yarn3d/pause";
import { setSheet, useSheet, WEB_SHEETS3 } from "@/components/mobile/sheetStore";
import { PATTERN_BY_ID, chartNameOf } from "@/lib/stitchPatterns";
import { autoName, bodyOf, bodyPatch, bodyWidth, coasterLine, partLines, scaleDraft } from "@/lib/assemble";
import { SIZE_KEYS, SIZES, sizeOf, type SizeKey } from "@/lib/sizes";
import { COLORS } from "./YarnStep";
import { DrawstringPanel, DrawstringTop } from "./DrawstringPanel";
import { dsDefault } from "@/lib/drawstring";
import { hoboNote, ribbedNote, stripNote, taper, taperNote } from "@/lib/structure";
import { isWear, KITS, kitSize, kitValue, motifHat, wearNote } from "@/lib/wear";
import { packCord } from "@/lib/pattern";
import { AskInline, NameStart } from "./AskStart";
import "./newbook.css";

type Step = WizStep;
const STEP_KEY = "iyarn.newstep";
// 다른 실로 보기 at the end (Kim): the materials the 3D draws, nylon the firmest
const TRY_MATS = ["코튼", "울", "캐시미어", "알파카", "모헤어", "앙고라", "수면사", "벨벳(셔닐)", "부클레", "페이크퍼", "수세미실", "리넨", "실크", "라피아", "패브릭얀", "리본얀", "황마", "코드사", "나일론", "메탈사"];
const NO_NAME = "이름 없는 작품";
/** Handle length in cm as the engine will use it (older drafts: short 25 / long 90). */
const handleCmOf = (d: Draft) => d.handleCm || (d.handle === "long" ? 90 : 25);
const handleText = (d: Draft) => {
  if (d.handle === "none") return "없음";
  const cm = handleCmOf(d), p = HANDLE_PRESETS.find(([, v]) => v === cm);
  return p ? `${p[0]} ${cm}cm` : `${cm}cm`;
};
const isBag = (it: Item) => it.group === "가방";
const HANDLE_RANGE = LEN_RANGE; // any length (Kim: no limits)

/** The draft as the engine reads it (item -> engine path, beanie conversion, handle and the bag options
 *  only where offered; 0 = an option left with an invalid number, read as unset). */
/** the stitches 모양 offers for a bag's body (Kim): worked in the round, each with how many it needs */
const BAG_STITCHES: [string, string][] = [["c2", "기본 · 아무 코 수"], ["c3", "조금 높게"], ["c4", "높고 성글게"], ["c7", "가로 이랑"], ["c12", "2코 단위"], ["c44", "6코 단위"], ["c45", "3코 단위"], ["c48", "4코 단위 · 구멍"]];

/** 1광수 = 190cm (뜨개 사전 · 커뮤니티 표현 "광수") */
const GWANGSU = 190;

export function engineInput(d: Draft): PlanInput {
  const it = ITEM[itemIdOf(d)], e = engineDims(it, d), bag = isBag(it);
  // every piece with walls can take a handle (Kim: not only the bags the list says) - a pouch, a basket, a pot cover
  const hOk = it.handles || it.kind === "base-body";
  // (a handle written as the 3D draws it when no style was picked - lib/pattern withHandleStyle)
  return withHandleStyle({ ...d, ...e, object: ENGINE[it.kind], handle: hOk ? d.handle : (it.defaults.handle ?? "none"),
    handleCm: hOk ? d.handleCm || null : null, topA: hOk ? d.topA || null : null, flapCm: hOk ? d.flapCm || null : null,
    // flat (면과 면 잇기): no bottom width - drawn and counted that way
    ...(bag && d.gusset === "flat" && d.shape !== "circle" ? { b: Math.min(e.b ?? d.b, 1.5) } : {}) } as PlanInput & { item?: string | null });
}

/** A number in cm typed into a box: kept as typed, passed on only when valid (else null). */
function CmInput({ label, value, range, onValue, autoFocus }: { label: string; value: number | null | undefined; range: [number, number]; onValue: (v: number | null) => void; autoFocus?: boolean }) {
  const [raw, setRaw] = useState(value != null ? String(value) : "");
  const v = Number(raw.trim()), err = !raw.trim() ? "숫자를 적어 주십시오." : !Number.isFinite(v) || v <= 0 ? "0보다 큰 숫자를 적어 주십시오."
    : v < range[0] || v > range[1] ? `${range[0]}~${range[1]}cm 사이로 적어 주십시오.` : "";
  return (
    <Field label={label} error={err || undefined}>
      {(id, eb) => <span className="nb-mm"><input id={id} className="nb-input nb-short" inputMode="decimal" autoComplete="off" autoFocus={autoFocus} aria-invalid={!!err} aria-describedby={eb} value={raw}
        onChange={e => { setRaw(e.target.value); const n = Number(e.target.value.trim()); onValue(e.target.value.trim() && Number.isFinite(n) && n >= range[0] && n <= range[1] ? n : null); }} /><span className="nb-unit">cm</span></span>}
    </Field>
  );
}
const numsOf = (d: Draft): Record<FieldKey, string> => ({ a: String(d.a), b: String(d.b), h: String(d.h), circ: String(d.circ ?? 56), depth: String(d.depth ?? 20) });

// ---- radio group of chips / cards: roving tab stop, arrow keys move and select ----
function Radios<T extends string>({ label, value, options, onPick, kind = "chip" }: { label: string; value: T; options: [T, ReactNode][]; onPick: (v: T) => void; kind?: "chip" | "item" }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const idx = Math.max(0, options.findIndex(([v]) => v === value));
  const key = (e: KeyboardEvent, i: number) => {
    const d = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!d) return;
    e.preventDefault(); const j = (i + d + options.length) % options.length; onPick(options[j][0]); refs.current[j]?.focus();
  };
  return (
    <div className={kind === "item" ? "nb-items" : "nb-chips"} role="radiogroup" aria-label={label}>
      {options.map(([v, t], i) => (
        <button key={v} ref={el => { refs.current[i] = el; }} type="button" role="radio" aria-checked={value === v} tabIndex={i === idx ? 0 : -1}
          className={kind === "item" ? "nb-item" : "nb-chip"} onClick={() => onPick(v)} onKeyDown={e => key(e, i)}>{t}</button>
      ))}
    </div>
  );
}

function Field({ label, error, children }: { label: string; error?: string; children: (id: string, describedBy?: string) => ReactNode }) {
  const id = useId(), eid = id + "e";
  return (
    <div className="nb-field">
      <label htmlFor={id}>{label}</label>
      {children(id, error ? eid : undefined)}
      {error && <p className="nb-err" id={eid}>{error}</p>}
    </div>
  );
}

export interface NewBookView {
  ready: boolean;
  /** the CSS book's form (page turn snapshots); unused in the 3D book */
  formRef: React.RefObject<HTMLFormElement | null>;
  onSubmit: (e: React.FormEvent) => void;
  onKeyDown: (e: KeyboardEvent<HTMLFormElement>) => void;
  ribbon: ReactNode;
  /** 3D로 보기 for the pattern so far (the phone wizard puts it above each sheet) */
  threeD: ReactNode;
  left: ReactNode;
  right: ReactNode;
  /** the same step for the phone's notebook: one page, top to bottom */
  phone?: PhoneStep;
}

export interface PhoneStep {
  step: WizStep;
  title: string;
  ask: "item" | "yarn" | "size" | null;
  body: ReactNode;
  /** 이전 (or 돌아가기 / 메뉴 on the first step) */
  back: { label: string; onClick: () => void };
  nextText: string;
  blocked: boolean;
  final: boolean;
  next: () => void;
}

/** `inBook`: the 3D book passes the step whose pages it shows (it lags behind the address during a turn). */
/** `inSheet`: the sheet of step 3 the book shows now (it can lag behind during a page turn) */
export function useNewBook(inBook?: WizStep, inSheet?: number): NewBookView {
  const { ready, draft, setDraft, addProject, updateProject, projects, setActive, chat } = useApp();
  const router = useRouter();
  const book = useBook(), step = inBook ?? book.step, phone = useMobile();
  // phones take the web's way too (Kim, 11/25): no 3D book there, but the same first page, 3D work screen and
  // 확인 - "staged" is the 3D book's, or a phone's one page
  const wide = useWide();
  const onPhone = usePhone() === true, staged = inBook != null || onPhone;
  // wide screens (Kim): step 3 is up to three spreads, the yarn (sheet 0), the hook and the size (sheet 1)
  // and, for a bag, its shape (sheet 2: body, flap, handle); the 3D book turns its page between them
  // (Book3D reads the sheet). Phones keep their own sheets.
  const web = phone === false, liveSheet = useSheet(3, web ? WEB_SHEETS3 : undefined);
  // the third spread: a bag's shape, or a knitted item's stitch pattern (무늬)
  const bagNow = ITEM[itemIdOf(draft)].group === "가방", knitNow = isKnit({ item: itemIdOf(draft), craft: draft.craft, object: ENGINE[ITEM[itemIdOf(draft)].kind] }), sheets3 = bagNow || knitNow ? 3 : 2;
  const sheet = web && step === 3 ? Math.min(inSheet ?? liveSheet, sheets3 - 1) : 0, pos = step * 3 + sheet;
  const [editId, setEditId] = useState<string | null>(null);
  const [nums, setNums] = useState<Record<FieldKey, string>>(numsOf(draft));
  const [dir, setDir] = useState<1 | -1>(1);
  const [tried, setTried] = useState(false); // step 3: required messages only after trying to move on
  const [groupOpen, toggleGroup] = useOneOpen("납작한 것");
  const [fold4, toggle4] = useOneOpen();
  // bumped when the AI's proposal is applied (책에 적용): the size fields take the new values and the inputs
  // that keep their own typed text remount
  const [rev, setRev] = useState(0), seenApplied = useRef(chat.applied ?? 0);
  useEffect(() => {
    if ((chat.applied ?? 0) === seenApplied.current) return;
    seenApplied.current = chat.applied ?? 0; setNums(numsOf(draft)); setRev(r => r + 1);
    // Yarni settled what to make in 모양 (Kim: 바로 그래픽 적용한 다음 다음 화면으로): drawn now, on to the bottom
    if (draft.itemPicked && !pickedSeen.current) { setAsked(true); setShapeMode("asm"); setAsmPart(ITEM[itemIdOf(draft)].kind === "base-body" ? "bottom" : "size"); window.dispatchEvent(new Event("yw:shape")); }
  }, [chat.applied, draft]);
  // whether a piece was made before the last proposal was applied (only the first one moves the screen on)
  const pickedSeen = useRef(!!draft.itemPicked);
  useEffect(() => { if ((chat.applied ?? 0) === seenApplied.current) pickedSeen.current = !!draft.itemPicked; });
  // 새 도안 (Kim): start fresh or go on with something, asked once on the first page
  const [startMode, setStartMode] = useState<"new" | "go" | null>(null), [startDone, setStartDone] = useState(false);
  const [drawOn, setDrawOn] = useState(false); // 사진으로 만들기 (was 직접 그리기): the photo instead of the item tiles
  const [hRev, setHRev] = useState(0); // the handle length was dragged: its typed box takes the new value
  const [ownHandle, setOwnHandle] = useState(false); // handle: "직접 입력" picked (stays custom even on a preset value)
  const loaded = useRef(false), titleRef = useRef<HTMLHeadingElement>(null), shownStep = useRef(pos);
  // the saved step when the wizard opened: a draft already past step 2 has its item (older drafts carry no flag)
  const startStep = useRef(store.get<number>(STEP_KEY, 1));
  const formRef = useRef<HTMLFormElement>(null), turn = useRef<Turn | null>(null), pending = useRef<Snapshot | null>(null);

  // enter: a saved work to edit (?edit=id; BookProvider opens it on step 4) or the saved draft
  useEffect(() => {
    if (!ready || loaded.current) return;
    loaded.current = true;
    const id = new URLSearchParams(location.search).get("edit");
    const p = id ? projects.find(x => x.id === id) : null;
    let d = draft;
    if (p) {
      const it = ITEM[itemIdOf(p)];
      const { id: _id, measuredH: _mh, measuredW: _mw, current: _cur, created: _cr, ...saved } = p; // eslint-disable-line @typescript-eslint/no-unused-vars
      d = { ...saved, editOf: p.id, itemPicked: true, name: p.name === NO_NAME ? "" : p.name, item: it.id, circ: p.circ ?? it.defaults.circ, depth: p.depth ?? it.defaults.depth,
        yarnMode: p.yarnMode ?? (p.yarnMm ? "mm" : "level") }; // older works: their thin/medium/thick stays
      setDraft(d); setEditId(p.id);
    } else if (!d.itemPicked && startStep.current > 2 && hasContent(d)) {
      // an older draft past step 2 carries no flag: given it once, so nothing else has to guess from the step
      d = { ...d, itemPicked: true }; setDraft(d);
    }
    setNums(numsOf(d));
  }, [ready, draft, projects, setDraft]);
  useEffect(() => { if (loaded.current && !editId) store.set(STEP_KEY, step); }, [step, editId]);

  const item: Item = ITEM[itemIdOf(draft)];
  const patch = (p: Partial<Draft>) => setDraft({ ...draft, ...p });
  /** a change that also moves the typed size boxes (조립하기's sliders, the 크기 틀) */
  const apply = (p: Partial<Draft>) => { const nd = { ...draft, ...p }; setDraft(nd); setNums(numsOf(nd)); };
  // 크기는 무늬 단위로 (Kim: 크기 조절은 "반복 수"와 "단 수"로): a size dragged while a stitch pattern is on stops
  // where the piece holds whole repeats across and whole sets of the pattern's rows up (lib/pattern snapSize); a
  // part in plain stitches moves freely, as before. A number typed into a box is kept as typed - the count is
  // fitted to the pattern either way, and the note under the size says by how much.
  const snapOf = (d: Draft, k: "a" | "b" | "h", v: number) => (itemIdOf(d) === "beanie" || d.free || d.paint || !(v > 0) ? v : snapSize(engineInput({ ...d, [k]: v }), k, v) ?? v);
  // an arrow key on such a slider: the next stop that way (the slider's own half-centimetre step can be less than
  // half the way there, and the size came back to where it was); null where the size is free
  const nextStop = (k: "a" | "b" | "h", dir: 1 | -1): number | null => {
    const cur = draft[k]; if (snapOf(draft, k, cur) === cur && snapSize(engineInput(draft), k, cur) == null) return null;
    for (let j = 1; j <= 120; j++) { const s = snapOf(draft, k, cur + dir * .25 * j); if (dir > 0 ? s > cur + 1e-9 : s < cur - 1e-9) return s; }
    return null;
  };
  const snapAll = (p: Partial<Draft>): Partial<Draft> => {
    const out = { ...p };
    for (const k of ["a", "b", "h"] as const) { const v = out[k]; if (typeof v === "number" && v > 0) out[k] = snapOf({ ...draft, ...out }, k, v); }
    return out;
  };
  // 조립하기 (Kim): the part being changed, 조립하기 or 그리기, and whether the first window has been answered
  const [asmPart, setAsmPart] = useState("bottom"), [shapeMode, setShapeMode] = useState<"asm" | "draw">("asm"), [asked, setAsked] = useState(false);
  // the yarn first (Kim): the work screen opens on the yarn check; what to make is asked once the yarn is set
  // (모양 만들기 on the yarn check). The yarn can still be changed afterwards (its sections, 실 확인 on the top).
  const [yarnSet, setYarnSet] = useState(false), [named, setNamed] = useState(false);
  /** what to make, answered (the window or 모양): the parts on at once, the first part's sliders open */
  const applyAsk = (d: Draft) => { setRepick(false); setDraft(d); setNums(numsOf(d)); setAsked(true); setShapeMode("asm"); setAsmPart(ITEM[itemIdOf(d)].kind === "base-body" ? "body" : "size"); if (yarnSet) window.dispatchEvent(new Event("yw:shape")); };
  useEffect(() => { const f = () => setYarnSet(true); window.addEventListener("yw:yarnset", f); return () => window.removeEventListener("yw:yarnset", f); }, []);
  // back to the yarn (실 다시 정하기): the right column is the yarn's section again
  useEffect(() => { const f = () => setYarnSet(false); window.addEventListener("yw:yarncheck", f); return () => window.removeEventListener("yw:yarncheck", f); }, []);

  // a new item starts from its own defaults (no values carried over from the previous item)
  const fromDefaults = (id: ItemId): Draft => {
    const it = ITEM[id], dv = it.defaults;
    return { ...draft, item: id, object: ENGINE[it.kind], shape: dv.shape ?? "rect", a: dv.a, b: dv.b ?? dv.a, h: dv.h ?? 0, handle: dv.handle ?? "none", handleCm: dv.handleCm ?? null, topA: null, flapCm: null, profile: undefined, depthProfile: undefined, flapColor: undefined, handleColor: undefined, circ: dv.circ, depth: dv.depth, itemPicked: true, free: undefined };
  };
  const pickItem = (id: ItemId) => {
    if (id === item.id && !draft.free) { if (!draft.itemPicked) patch({ itemPicked: true }); return; }
    const d = fromDefaults(id); setDraft(d); setNums(numsOf(d));
  };
  // after what to make is settled (Kim: 재선택이나 초기화도 가능하게): 다른 것 고르기 brings back the two ways to
  // start (Yarni, 기본형) over the parts; 처음 값으로 puts the same item back to its own defaults
  const [repick, setRepick] = useState(false);
  const resetItem = () => { const d = fromDefaults(item.id); setDraft(d); setNums(numsOf(d)); setRepick(false); window.dispatchEvent(new Event("yw:shape")); };
  const pickShape = (s: Shape) => {
    // (a coaster's shape from the phone's 원형 | 사각: the shape made by technique is put away)
    const d: Partial<Draft> = { shape: s, ...(item.id === "coaster" ? { coaster: undefined } : {}) };
    if (s === "oval" && item.ovalDefault) { d.a = item.ovalDefault.a; d.b = item.ovalDefault.b; }
    else if (s === "circle" && item.ovalDefault) { d.a = item.defaults.a; }
    else if (s !== "circle" && item.kind === "base-body" && draft.b >= draft.a) d.b = Math.max(4, draft.a - 5);
    const nd = { ...draft, ...d }; setDraft(nd); setNums(numsOf(nd));
    // (Kim: 박스 파우치 바닥을 타원으로 바꾸면 덮개는 없애는지 물어봐 줘) the bottom changes at once, then a small
    // window asks whether the flap goes too - never taken away without asking
    if (s === "oval" && draft.shape !== "oval" && item.id === "pouch" && (draft.flapCm != null || draft.closure === "flap")) setOvalAsk(true);
  };
  const [ovalAsk, setOvalAsk] = useState(false);
  const ovalWin = ovalAsk && typeof document !== "undefined" && createPortal(
    <div className="st-ask-dim is-over3d" onMouseDown={e => { if (e.target === e.currentTarget) setOvalAsk(false); }}>
      <div className="st-ask-sheet" role="alertdialog" aria-modal="true" aria-label="덮개">
        <h2>덮개도 없앨까요?</h2>
        <p className="st-ask-text">바닥을 타원으로 바꾸었습니다. 덮개는 나중에 입구에서 다시 달 수 있습니다.</p>
        <div className="st-ask-foot">
          <button type="button" className="st-ask-btn is-sub" autoFocus onClick={() => setOvalAsk(false)}>덮개 그대로</button>
          <button type="button" className="st-ask-btn" onClick={() => { patch({ flapCm: null, closure: "open", flapOver: undefined }); setOvalAsk(false); }}>덮개 없애기</button>
        </div>
      </div>
    </div>, document.body);

  const fields = fieldsFor(item, draft.shape, draft.gusset === "flat");
  const errors = useMemo(() => {
    const e: Partial<Record<FieldKey, string>> = {};
    if (draft.paint) return e; // a painted piece: its size is set on the pad (the item's boxes are hidden)
    for (const f of fields) {
      const raw = nums[f.key].trim(), v = Number(raw);
      if (!raw) e[f.key] = "숫자를 적어 주십시오.";
      else if (!Number.isFinite(v) || v <= 0) e[f.key] = "0보다 큰 숫자를 적어 주십시오.";
      else if (v < f.min || v > f.max) e[f.key] = `${f.min}~${f.max}cm 사이로 적어 주십시오.`;
    }
    return e;
  }, [nums, fields, draft.paint]);
  // 목도리 길이의 단위 (Kim): cm, or 광수 (190cm)
  const [lenUnit, setLenUnit] = useState<"cm" | "광수">("cm"), [gRaw, setGRaw] = useState<string | null>(null);
  const setNum = (k: FieldKey) => (raw: string) => {
    setNums(n => ({ ...n, [k]: raw }));
    const f = fields.find(x => x.key === k), v = Number(raw.trim());
    if (f && raw.trim() && Number.isFinite(v) && v >= f.min && v <= f.max) patch({ [k]: v } as Partial<Draft>);
  };

  const input = useMemo(() => engineInput(draft), [draft]);
  const pp = useMemo(() => plan(input), [input]);
  const g = useMemo(() => gauge(input), [input]);
  // 무늬에 코 수를 맞췄다는 안내 (Kim): one small line under the size, only when the pattern moved the size's own count
  const fitText = fitNote(pp.fit), fitLine = fitText ? <p className="nb-fit" role="status">{fitText}</p> : null;
  // the 3D preview reads the pattern's own colour, yarn thickness and material besides the plan input
  // 다른 실로 보기 at the end (Kim): a material tried on the 3D before it is taken - here only, never saved
  const [tryMat, setTryMat] = useState<string | null>(null);
  // 탄성 compared (Kim: in the yarn, the shape and 확인): the 3D shown as the yarn is by itself while 비교 is on
  const [softPeek, setSoftPeek] = useState(false);
  const softRowOf = (label: string) => (
    <div className="nb-soft">
      {/* Kim: 탄탄함 and 흐물거림 under the slider's two ends, and 되돌리기 beside it (not the word "실 그대로") */}
      <div className="nb-slide nb-soft-slide">
        <span>{label}</span>
        <div className="nb-soft-track">
          <SmoothRange onRelease aria-label={label} aria-valuetext={softWord(softOf(draft))} min={.3} max={5} step={.1} value={softOf(draft)} onValue={n => { setSoftPeek(false); patch({ softK: n }); }} />
          <span className="nb-soft-ends" aria-hidden="true"><i>탄탄함</i><i>흐물거림</i></span>
        </div>
        <output><button type="button" className="nb-link nb-soft-back" disabled={draft.softK == null || draft.softK === softOf({ item: draft.item })} onClick={() => { setSoftPeek(false); patch({ softK: undefined }); }}>되돌리기</button></output>
      </div>
      <p className="nb-help">권장보다 큰 바늘로 뜨거나 느슨하게 뜨면 편물이 더 흐물흐물해집니다. 3D 모양만 바뀝니다.</p>
    </div>
  );
  const softRow = softRowOf("탄성");
  const yarnSrc = useMemo(() => ({ ...input, item: draft.item, color: draft.color, yarnMm: draft.yarnMm, materials: tryMat ? [tryMat] : draft.materials, softK: softPeek ? 1 : softOf(draft), stitch: draft.stitch, fuzzK: draft.fuzzK, hairK: draft.hairK, handleW: draft.handleW, handleStyle: draft.handleStyle, handleWcm: draft.handleWcm, topGapCm: draft.topGapCm, topFold: draft.topFold, extras: draft.extras, crochetChart: draft.crochetChart, crochetStitch: draft.crochetStitch, chartName: chartNameOf(draft.pattern, draft.craft ?? (knitNow ? "knit" : "crochet")), moreColors: draft.moreColors }), [input, draft.pattern, draft.craft, knitNow, draft.moreColors, draft.item, draft.color, draft.yarnMm, draft.materials, tryMat, draft.softK, softPeek, draft.stitch, draft.fuzzK, draft.hairK, draft.handleW, draft.handleStyle, draft.handleWcm, draft.topGapCm, draft.topFold, draft.extras, draft.crochetChart, draft.crochetStitch]);
  // the yarn-check swatch (a small piece in the picked yarn, hook and stitch) and its plan, kept while the yarn
  // is the same: made new on every render, the check's 3D worked its pattern out again at every keystroke
  const swatchSrc = useMemo(() => { const k = (draft.craft ?? (knitNow ? "knit" : "crochet")) === "knit"; return { ...yarnSrc, craft: k ? "knit" as const : "crochet" as const, object: "rows" as const, item: k ? "scarf" : "dishcloth", shape: "rect" as const, a: 9, b: 7, h: 0, handle: "none" as const, handleCm: null, topA: null, flapCm: null, free: undefined, paint: undefined, extras: undefined }; }, [yarnSrc, draft.craft, knitNow]);
  const swatchPlan = useMemo(() => plan(swatchSrc), [swatchSrc]);
  // the left page's one line under the 3D (web): the size the pattern is made for
  const freeW = draft.free ? Math.round(Math.max(...draft.free.pts.map(q => q[0])) * 2 * draft.free.hCm * 10) / 10 : 0;
  const itemLabel = draft.free || draft.paint ? "직접 그린 모양" : item.name;
  // 모자·소품 기본형 (lib/wear KITS): their own parts in 조립하기, their own sizes under the 3D
  const kit = !draft.free && !draft.paint ? KITS[item.id] : undefined;
  const sizeCaption = kit ? kit[0].sum(draft) : draft.paint ? `${draft.paint.wCm} × ${draft.paint.hCm}cm${draft.paint.pieces === 2 ? " · 2장" : ""}` : draft.free ? `높이 ${draft.free.hCm}cm · 가장 넓은 곳 ${freeW}cm` : (input.object === "rows" ? `${input.a} × ${input.b}cm` : input.object === "tube" ? `둘레 ${input.a}cm · 높이 ${input.h}cm`
    : (input.shape === "circle" ? `지름 ${input.a}cm` : `${input.a} × ${input.b}cm`) + (input.object === "bag" && input.h ? ` · 높이 ${input.h}cm` : ""))
    + (item.handles && draft.handle !== "none" && handleCmOf(draft) ? ` · 손잡이 ${handleCmOf(draft)}cm` : "");
  // 작업 화면으로 크게 on the left page (web): the 3D work screen, its panels change this draft (the yarn, the
  // size); back in the book the pages' own inputs start again from the draft (rev)
  // web: a size is typed or dragged (Kim: 키우면서 보고, 숫자는 저절로 채워지게) - the slider runs over the
  // item's usual sizes and further when the number typed is beyond them
  const sizeInput = (f: (typeof fields)[number]) => {
    const r = item.range[f.key] ?? [1, 100], v = Number(nums[f.key]), ok = nums[f.key].trim() !== "" && Number.isFinite(v) && v > 0;
    const lo = ok ? Math.min(r[0], Math.floor(v)) : r[0], hi = ok ? Math.max(r[1], Math.ceil(v)) : r[1];
    // 광수 (Kim: 목도리 단위에 광수 - the community's length unit in 뜨개 사전: 190cm, the actor 이광수's height): the
    // scarf's length typed in 광수 when it is picked; the pattern still keeps centimetres
    const gw = item.id === "scarf" && f.key === "b", inG = gw && lenUnit === "광수";
    return (
      <Field key={item.id + f.key + draft.shape} label={inG ? "길이 (광수)" : f.label} error={errors[f.key]}>
        {(id, eb) => <>
          {inG
            ? <input id={id} className="nb-input" inputMode="decimal" autoComplete="off" aria-invalid={!!errors[f.key]} aria-describedby={eb} value={gRaw ?? (ok ? String(Math.round(v / GWANGSU * 100) / 100) : "")}
                onChange={e => { setGRaw(e.target.value); const g = Number(e.target.value.trim()); if (e.target.value.trim() && Number.isFinite(g) && g > 0) setNum(f.key)(String(Math.round(g * GWANGSU * 2) / 2)); }} onBlur={() => setGRaw(null)} />
            : <input id={id} className="nb-input" inputMode="decimal" autoComplete="off" aria-invalid={!!errors[f.key]} aria-describedby={eb} value={nums[f.key]} onChange={e => setNum(f.key)(e.target.value)} />}
          <SmoothRange className="nb-range" aria-label={`${f.label} 조절`} min={lo} max={hi} step={0.5} value={ok ? v : lo} nudge={f.key === "a" || f.key === "b" || f.key === "h" ? (k => d => nextStop(k, d))(f.key) : undefined}
            onValue={(n, raw) => { setGRaw(null); setNum(f.key)(f.key === "a" || f.key === "b" || f.key === "h" ? String(snapOf(draft, f.key, n)) : raw); }} />
          {gw && <span className="nb-gw">
            <span className="nb-seg" role="radiogroup" aria-label="길이 단위">{(["cm", "광수"] as const).map(u => <button key={u} type="button" role="radio" aria-checked={lenUnit === u} onClick={() => { setLenUnit(u); setGRaw(null); }}>{u}</button>)}</span>
            <small>{ok ? (inG ? `${v}cm` : `약 ${Math.round(v / GWANGSU * 100) / 100}광수`) : ""} · 1광수 = 190cm</small>
          </span>}
        </>}
      </Field>
    );
  };
  // the handle's length and how many strands wide it is, dragged (the typed box beside it starts again: hRev)
  const hasHandle = (!!item.handles || item.kind === "base-body") && draft.handle !== "none";
  // a handle grown out of the opening (Kim: 몸통에서 이어 뜨는 손잡이): its counts as the plan has them
  const openN = openingN(pp);
  const GH = hasHandle && draft.handleKind === "grown" && openN ? grownHandle(input, pp.g, openN) : null;
  const handleSliders = GH ? (<>
    <div className="nb-sliders nb-sliders-1">
      <Slide label="길이" min={15} max={Math.max(150, handleCmOf(draft))} step={1} value={handleCmOf(draft)} onChange={v => { setHRev(k => k + 1); patch({ handle: "short", handleCm: v }); }} text={`${handleCmOf(draft)}cm`} />
      <Slide label="끈 너비" min={1} max={6} step={.5} value={draft.handleWcm ?? 2.5} onChange={v => patch({ handleWcm: v })} text={`${draft.handleWcm ?? 2.5}cm`} />
      <Slide label="밑너비" min={1} max={Math.max(1.5, GH.maxBaseCm)} step={.5} value={Math.min(Math.max(1.5, GH.maxBaseCm), draft.handleBaseCm ?? Math.round(GH.baseCm * 2) / 2)} onChange={v => patch({ handleBaseCm: v })} text={`${GH.baseCm}cm`} />
    </div>
    <p className="nb-fit" role="status">{`입구 ${openN}코 가운데 한쪽 ${GH.base}코${GH.wk ? `(무늬 ${GH.base / GH.u}개)` : ""}에서 시작해 ${GH.strap}코${GH.wk ? `(무늬 ${GH.strap / GH.u}개)` : ""}까지 줄이고, 한쪽에 ${GH.rows}단을 뜹니다. 다 뜬 길이는 약 ${GH.lenCm}cm입니다.`}</p>
  </>) : hasHandle ? (
    <div className="nb-sliders nb-sliders-1">
      <Slide label="길이" min={15} max={Math.max(150, handleCmOf(draft))} step={1} value={handleCmOf(draft)} onChange={v => { setHRev(n => n + 1); patch({ handle: "short", handleCm: v }); }} text={`${handleCmOf(draft)}cm`} />
      <Slide label={draft.handleStyle === "tube" ? "굵기" : "너비"} min={1} max={draft.handleStyle === "tube" ? 4 : 6} step={.5} value={draft.handleWcm ?? 2.5} onChange={v => patch({ handleWcm: v })} text={`${draft.handleWcm ?? 2.5}cm`} />
    </div>
  ) : null;
  // how the handle is made (Kim): strands side by side, flat, or a tube; a flat one from a chain joining its two
  // ends then widened, or worked to its width then row by row to its other end
  const hs = draft.handleStyle;
  const handleMake = GH ? null : hasHandle ? (
    <div className="nb-wsub">
      <Tiles label="손잡이 모양" value={hs === "tube" ? "tube" : "flat"} cols={2}
        onPick={v => patch({ handleStyle: v === "tube" ? "tube" : hs && hs !== "tube" ? hs : "flat-rows" })}
        options={[["flat", "평면", "납작한 띠"], ["tube", "원통형", "평면으로 떠서 마주 엮기"]]} />
      {hs !== "tube" && <>
        <p className="nb-wsubhead">뜨는 방법</p>
        <Tiles label="평면 손잡이 뜨는 방법" value={hs ?? "flat-rows"} cols={2} onPick={v => patch({ handleStyle: v as "flat-chain" | "flat-rows" })}
          options={[["flat-chain", "사슬로 잇고 넓히기", "길이 방향으로 단"], ["flat-rows", "너비부터 뜨기", "한 단씩 길게"]]} />
        <p className="nb-help">{hs === "flat-chain" ? "양 끝을 사슬로 이은 뒤, 그 사슬을 따라 단을 늘려 너비를 만듭니다." : "짧은뜨기로 손잡이 너비만큼 뜬 뒤, 반대쪽 끝까지 한 단씩 떠 나갑니다."}</p>
      </>}
    </div>
  ) : null;
  // 단추 / 라벨 / 지퍼: tried on in the 3D only
  const exNow = draft.extras ?? {};
  const setEx = (e: Partial<NonNullable<Draft["extras"]>>) => patch({ extras: { ...exNow, ...e } });
  // where and how big (Kim): across the front, up the body, the size - one row of sliders per thing
  const placeSliders = (k: "buttonAt" | "labelAt", def: [number, number, number], sizeLabel: string, sizeMax: number) => {
    const v = exNow[k] ?? def, set = (i: number, x: number) => { const n = [...v] as [number, number, number]; n[i] = x; setEx({ [k]: n }); };
    return (
      <div className="nb-sliders nb-wsub">
        <Slide label="좌우" min={-1} max={1} step={.05} value={v[0]} onChange={x => set(0, x)} text={v[0] < -.05 ? "왼쪽" : v[0] > .05 ? "오른쪽" : "가운데"} />
        <Slide label="높이" min={0} max={1} step={.05} value={v[1]} onChange={x => set(1, x)} text={`${Math.round(v[1] * 100)}%`} />
        <Slide label={sizeLabel} min={.8} max={sizeMax} step={.1} value={v[2]} onChange={x => set(2, x)} text={`${v[2].toFixed(1)}cm`} />
      </div>
    );
  };
  // 장식 (Kim: 여러 개, 클릭해서 크기·위치): every picture adds one more; each is moved by dragging it on the 3D and
  // made bigger or smaller by pressing it there (or here); the legacy single button/label (Yarni's) is one of them
  const items = exNow.items ?? [];
  const addPic = (id: string) => {
    const p = extraPic(id); if (!p) return; const n = items.length, btn = id.startsWith("b-");
    setEx({ items: [...items, { pic: id, at: [Math.max(-.9, Math.min(.9, (btn ? 0 : .45) + ((n % 3) - 1) * .3)), btn ? .72 - Math.floor(n / 3) * .12 : .34, p.cm] }] });
  };
  const exName = (k: string) => k === "button" ? (extraPic(exNow.buttonPic)?.name ?? "단추") : k === "label" ? (extraPic(exNow.labelPic)?.name ?? "라벨") : (extraPic(items[Number(k.slice(5))]?.pic)?.name ?? "장식");
  const exSize = (k: string, f: number) => {
    const fit = (v: number) => Math.round(Math.max(.6, Math.min(14, v * f)) * 10) / 10;
    if (k === "button") { const a = exNow.buttonAt ?? [0, .72, 1.9]; setEx({ buttonAt: [a[0], a[1], fit(a[2])] }); }
    else if (k === "label") { const a = exNow.labelAt ?? [.5, .34, 2.8]; setEx({ labelAt: [a[0], a[1], fit(a[2])] }); }
    else { const i = Number(k.slice(5)); setEx({ items: items.map((it, j) => j === i ? { ...it, at: [it.at[0], it.at[1], fit(it.at[2])] } : it) }); }
  };
  const exRemove = (k: string) => k === "button" ? setEx({ button: false, buttonAt: undefined }) : k === "label" ? setEx({ label: false, labelAt: undefined }) : setEx({ items: items.filter((_, j) => j !== Number(k.slice(5))) });
  const exMove = (k: string, x: number, y: number) => {
    if (k === "button") setEx({ buttonAt: [x, y, exNow.buttonAt?.[2] ?? 1.9] });
    else if (k === "label") setEx({ labelAt: [x, y, exNow.labelAt?.[2] ?? 2.8] });
    else { const i = Number(k.slice(5)); setEx({ items: items.map((it, j) => j === i ? { ...it, at: [x, y, it.at[2]] } : it) }); }
  };
  const exPicOf = (k: string) => k === "button" ? exNow.buttonPic : k === "label" ? exNow.labelPic : items[Number(k.slice(5))]?.pic;
  const exIsBtn = (k: string) => k === "button" || (k.startsWith("item:") && !!exPicOf(k)?.startsWith("b-"));
  const exReplace = (k: string, id: string) => {
    if (k === "button") setEx({ buttonPic: id }); else if (k === "label") setEx({ labelPic: id });
    else { const i = Number(k.slice(5)); setEx({ items: items.map((it, j) => j === i ? { ...it, pic: id } : it) }); }
  };
  const placed: string[] = [...(exNow.button ? ["button"] : []), ...(exNow.label ? ["label"] : []), ...items.map((_, i) => "item:" + i)];
  const extrasGroup = (
    <div className="nb-wg"><Head note="3D로만 달아 봅니다">장식</Head>
      {/* 단추와 라벨 (Kim: 한 카테고리에): every picture in one place; each press puts on one more */}
      <ExtraPicker label="단추·라벨 넣기" groups={[["단추", BUTTONS], ...LABEL_GROUPS.map(([g, l]): [string, typeof l] => [g + " 라벨", l])]} wide value={[]} onPick={p => addPic(p.id)} />
      {placed.length > 0 && <>
        <p className="nb-help">3D에서 끌어서 옮기고, 눌러서 크기를 바꿉니다.</p>
        <ul className="ex-placed">
          {placed.map(k => {
            const size = k === "button" ? exNow.buttonAt?.[2] ?? 1.9 : k === "label" ? exNow.labelAt?.[2] ?? 2.8 : items[Number(k.slice(5))]?.at[2] ?? 0;
            return <li key={k}><b>{exName(k)}</b><span>{size}cm</span>
              <button type="button" className="nb-link" aria-label={`${exName(k)} 작게`} onClick={() => exSize(k, 1 / 1.15)}>−</button>
              <button type="button" className="nb-link" aria-label={`${exName(k)} 크게`} onClick={() => exSize(k, 1.15)}>+</button>
              <button type="button" className="nb-link nb-exdel" onClick={() => exRemove(k)}>빼기</button></li>;
          })}
        </ul>
      </>}
    </div>
  );
  const workPanel = (
    <>
      <section className="yw-pan" aria-label="실"><h3>실</h3><PanelYarn draft={draft} patch={patch} /></section>
      <section className="yw-pan" aria-label="크기"><h3>크기<small>{item.name}</small></h3>
        <div className="nb-web"><div className="nb-two nb-wtwo">
          {fields.map(sizeInput)}
        </div>{fitLine}{handleSliders && <div className="nb-wg"><Head>손잡이</Head>{handleSliders}</div>}</div>
      </section>
      <section className="yw-pan" aria-label="달아 보기"><div className="nb-web">{extrasGroup}</div></section>
    </>
  );
  // the work screen itself is drawn at the end of this render (big3d.render): in 3D로 보면서 만들기 its right
  // column is this wizard's own step
  const big3d = useYarn3D(yarnSrc, pp);
  // closing the 3D with X / Esc (Kim: 저장할지 말지 물어봐): the draft as it was when the 3D opened, put back
  // if the changes are not kept
  const atOpen = useRef<Draft | null>(null);
  // a draft that already has a name is not asked for it again
  useEffect(() => { atOpen.current = big3d.open ? draft : null; if (big3d.open && draft.name.trim()) setNamed(true); }, [big3d.open]); // eslint-disable-line react-hooks/exhaustive-deps
  // 바인더 (Kim): the drafts being made as tabs on the 3D 만들기 screen - one pressed is worked on at once, the one
  // left kept as it was; + a new one; × puts one away, 불러오기 brings it back. Not while a saved work is changed.
  const [, setBinRev] = useState(0);
  useEffect(() => binder.subscribe(() => setBinRev(r => r + 1)), []);
  const loadDraft = (d: Draft | null) => {
    if (!d) return;
    const p = !!d.itemPicked;
    startStep.current = p ? 4 : 1; setDraft(d); setNums(numsOf(d)); atOpen.current = d; setTryMat(null); setTried(false); setAsked(p); setYarnSet(p); setNamed(p || !!d.name.trim()); setRev(r => r + 1);
    if (p) { window.dispatchEvent(new Event("yw:shape")); window.dispatchEvent(new Event("yw:yarnset")); } else window.dispatchEvent(new Event("yw:yarncheck"));
  };
  const tabName = (d: Draft) => d.name.trim() || (d.itemPicked ? ITEM[itemIdOf(d)].name : "새 도안");
  const binderX = editId ? undefined : {
    tabs: binder.tabs(draft).map(t => ({ id: t.id, name: tabName(t.draft), on: t.on })),
    closed: binder.closed().map(e => ({ id: e.id, name: tabName(e.draft), when: new Date(e.at).toLocaleDateString("ko-KR", { month: "long", day: "numeric" }) })),
    pick: (id: string) => loadDraft(binder.open(id, draft)),
    add: () => loadDraft(binder.add(draft)),
    close: (id: string) => loadDraft(binder.close(id, draft)),
    remove: (id: string) => binder.remove(id),
  };
  const leave3d = {
    changed: () => !!atOpen.current && JSON.stringify(atOpen.current) !== JSON.stringify(draft),
    drop: () => { const d = atOpen.current; if (d) { setDraft(d); setNums(numsOf(d)); } },
  };
  // the work screen opened on the item step (the left page's button): straight on to the whole screen
  useEffect(() => { if (web && big3d.open && step === 2) { setSheet(3, 0); go(3); } }, [web, big3d.open, step]); // eslint-disable-line react-hooks/exhaustive-deps
  // 3D로 보면서 만들기 (Kim): wide screens with the 3D book - after the name, the steps are made in the work
  // screen over the whole window, and the last page (확인) is in the book again
  const canMake = () => web && staged && big3d.supported && (matchMedia("(min-width: 901px)").matches || onPhone);
  const webStart = web && staged && big3d.supported && !editId;
  useEffect(() => {
    if (!ready || step !== 1 || !store.get<number>("iyarn.go3d", 0)) return;
    // the 3D comes a moment after the page (inBook, WebGL): wait for it; phones keep the first page
    if (!webStart) { if (phone) store.set("iyarn.go3d", 0); return; }
    const t = setTimeout(() => { store.set("iyarn.go3d", 0); next(); }, 700); return () => clearTimeout(t);
  }, [ready, step, webStart]); // eslint-disable-line react-hooks/exhaustive-deps
  // 고치기 (Kim: straight into the 3D work screen, the book never seen): a work opened to be changed goes on to
  // its shape at once; closed without finishing, it goes back where it came from (lib/edit3d)
  const edit3d = useRef(false);
  useEffect(() => {
    if (!ready || !editId || !store.get<number>("iyarn.edit3d", 0)) return;
    if (!(web && staged && big3d.supported)) { if (phone) { store.set("iyarn.edit3d", 0); endEdit3d(); } return; }
    const t = setTimeout(() => { store.set("iyarn.edit3d", 0); edit3d.current = true; setNamed(true); setYarnSet(true); bookPause.set(true); big3d.show(); setSheet(3, 0); go(3); setTimeout(() => window.dispatchEvent(new Event("yw:shape")), 400); }, 60);
    return () => clearTimeout(t);
  }, [ready, editId, web, inBook, big3d.supported]); // eslint-disable-line react-hooks/exhaustive-deps
  const was3d = useRef(false);
  useEffect(() => {
    if (big3d.open) { was3d.current = true; return; }
    if (!was3d.current) return; was3d.current = false;
    if (edit3d.current) { edit3d.current = false; book.close(); setTimeout(endEdit3d, 1600); } // kept even as the page changes
  }, [big3d.open]); // eslint-disable-line react-hooks/exhaustive-deps
  // a bag option turned on but left with an invalid number (stored as 0) blocks the last step
  const bagBad = isBag(item) && (draft.topA === 0 || draft.flapCm === 0 || (!!item.handles && draft.handle !== "none" && draft.handleCm === 0));
  // steps 3 and 4: yarn, hook, size and bag options all valid (step 3 holds every input; step 4 checks again)
  // step 2: an item has to be picked (nothing is shown until then)
  // what to make is chosen only by the maker (the ask window, a tile, a drawing read) - never the default item
  // (Kim: 미니 손가방 showed before anything was said)
  const picked = !!draft.itemPicked || !!editId;
  const stepOk = step === 2 ? picked : step < 3 || (yarnStepOk(draft) && Object.keys(errors).length === 0 && !bagBad);
  const blockNext = (step === 4 || step === 2) && !stepOk; // step 3 is never disabled: pressing it shows what is missing

  // Changing step: a turn still running is finished first (never two at once); on the desktop CSS book the
  // current pages are snapshotted for the page turn, which starts once the new step is rendered.
  // Jumping several steps from the progress indicator is one turn. The step changes through the address,
  // so Back/Forward arrive here too (without a snapshot: no turn, just the new step).
  const go = (s: Step, quiet = false) => {
    if (s === step) return;
    turn.current?.finish();
    pending.current = !quiet && formRef.current && canTurn() ? snapshot(formRef.current, s > step ? 1 : -1) : null;
    book.goStep(s, quiet);
  };
  useLayoutEffect(() => {
    const was = shownStep.current; if (was === pos) return;
    shownStep.current = pos;
    setDir(pos > was ? 1 : -1); setTried(false);
    // the CSS book's form, or the 3D book's two page forms
    const book = formRef.current ?? document.querySelector<HTMLElement>(".book3d"); if (!book) return;
    // focus: the new step's first field (the one that had focus is gone)
    const focusFirst = () => (book.querySelector<HTMLElement>('.nb-page .nb-turn input:not([type="color"]), .nb-page .nb-turn textarea, .nb-page .nb-turn [role="radio"][tabindex="0"], .nb-page .nb-turn button') ?? titleRef.current)?.focus({ preventScroll: true });
    const snap = pending.current; pending.current = null;
    if (!snap || !formRef.current) { requestAnimationFrame(focusFirst); return; }
    turn.current = startTurn(formRef.current, snap, () => { turn.current = null; focusFirst(); });
  }, [pos]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => turn.current?.finish(), []);

  // saved and on the way to the finished pattern (Kim: 최종 도안 확인 showed the first page instead): the fresh
  // draft left behind must not send the book back to step 1 - that replaced the way to /pattern
  const leaving = useRef(false);
  const save = () => {
    leaving.current = true; setTimeout(() => { leaving.current = false; }, 4000); // the book may stay mounted for the next 새 도안
    const e = engineInput(draft);
    const d: Draft = { ...draft, shape: e.shape, a: e.a, b: e.b as number, h: e.h as number, object: e.object, handle: e.handle as Handle, handleCm: e.handleCm ?? null, topA: e.topA ?? null, flapCm: e.flapCm ?? null, name: draft.name.trim() || autoName(draft) || NO_NAME, item: item.id };
    if (d.object === "bag" && d.shape !== "circle" && d.b >= d.a) d.b = Math.max(4, d.a - 2); // as the old form did
    setDraft({ ...d, name: draft.name });
    if (editId) {
      const old = projects.find(x => x.id === editId);
      const same = old && (["item", "object", "weight", "hook", "shape", "a", "b", "h", "handle", "handleCm", "topA", "flapCm"] as const).every(k => (old[k] ?? null) === (d[k] ?? null));
      updateProject(editId, { ...d, ...(same ? {} : { current: 0, measuredH: null, measuredW: null }) }); shots.move("draft", editId);
      setActive(editId);
    } else {
      const nid = "p" + Date.now().toString(36); shots.move("draft", nid);
      addProject({ id: nid, ...JSON.parse(JSON.stringify(d)), measuredH: null, current: 0, created: Date.now(), updatedAt: Date.now(), status: "knitting" });
      store.set(STEP_KEY, 1);
      // 완성 도안 (web and phone) then shows its links once (the cover is picked before, on 확인, or given at random)
      try { sessionStorage.setItem("m.justMade", "1"); } catch {}
    }
    // wide screens, in the 3D book (Kim): done, the book sinks and you are back where it rose (the new pattern
    // waits in 나의 도안집); the next 새 도안 starts clean. Phones and the one-page /new go to 완성 도안 as before.
    // wide screens, in the 3D book: the book sinks and the finished pattern is shown (Kim: 완성 · 최종 도안 보기
    // used to put the book away and show nothing); the next 새 도안 starts clean
    // saved (Kim): nothing of it stays as a draft to go on with - a made work is changed only with 고치기
    setDraft(freshDraft()); store.set(STEP_KEY, 1); if (!editId) binder.renew();
    if (inBook && !phone) { book.sinkTo("/pattern"); return; }
    router.push("/pattern");
  };
  // the web's step 3, spread by spread: the yarn needs only its thickness; the hook-and-size spread its
  // hook and sizes (the bag's shape spread follows); the last spread everything (stepOk)
  const sheetOk = !(web && step === 3) ? stepOk : sheet === 0 ? yarnThickOk(draft) : sheet === 1 && sheets3 === 3 ? yarnStepOk(draft) && Object.keys(errors).length === 0 : stepOk;
  const next = () => {
    if (!sheetOk) { setTried(true); requestAnimationFrame(() => ((document.querySelector('.yw [aria-invalid="true"]') ?? document.querySelector('.nb-book [aria-invalid="true"], .mw-form [aria-invalid="true"]')) as HTMLElement | null)?.focus()); return; }
    if (web && step === 3 && sheet < sheets3 - 1) { setSheet(3, sheet + 1); return; }
    if (web && step === 2) setSheet(3, 0);
    // the name is set: on into the work screen (the book waits under it, its pages swapping without a turn)
    if (step === 1 && canMake()) { bookPause.set(true); big3d.show(); setSheet(3, 0); go(3); return; }
    // everything is set there: back to the book for the last check
    if (step === 3 && big3d.open) big3d.close();
    if (step < 4) go((step + 1) as Step); else save();
  };
  // wide screens with the 3D: the book's pages between are gone (Kim) - the work screen closed on them goes to
  // 확인 (something made) or back to the first page
  useEffect(() => {
    if (web && staged && big3d.supported && (step === 2 || step === 3) && !big3d.open) {
      const t = setTimeout(() => { if (!leaving.current) go(picked ? 4 : 1, true); }, 60); return () => clearTimeout(t);
    }
    // 확인 with nothing chosen to make (a step number left from another draft): back to the first page
    if (web && staged && step === 4 && !picked && !big3d.open) { const t = setTimeout(() => { if (!leaving.current) go(1, true); }, 60); return () => clearTimeout(t); }
  }, [web, inBook, step, big3d.open, picked]); // eslint-disable-line react-hooks/exhaustive-deps
  const back = () => {
    if (web && staged && big3d.supported && step === 4) { go(1); return; }
    if (web && step === 3 && sheet > 0) { setSheet(3, sheet - 1); return; }
    if (web && step === 4) setSheet(3, sheets3 - 1);
    go((step - 1) as Step);
  };
  /** 확인's 고치기: back to the spread of step 3 that holds it */
  const fixAt = (sh: number) => { if (web && staged && big3d.supported) { bookPause.set(true); big3d.show(); setSheet(3, 0); go(3); return; } if (web) setSheet(3, Math.min(sh, sheets3 - 1)); go(3); };

  const onSubmit = (e: React.FormEvent) => { e.preventDefault(); next(); };
  // Enter = next step from anywhere in the book (inputs submit by themselves; chips, cards and the
  // title too); other buttons and links keep their own Enter
  const onKeyDown = (e: KeyboardEvent<HTMLFormElement>) => {
    const t = e.target as HTMLElement;
    if (e.key === "Enter" && !e.nativeEvent.isComposing && (t.getAttribute("role") === "radio" || t === titleRef.current)) { e.preventDefault(); next(); }
  };
  if (!ready) return { ready, formRef, onSubmit, onKeyDown, ribbon: null, threeD: null, left: null, right: null };

  // the web's right page from step 2 on: everything that was on the left page (the 3D is there now)
  let rightWeb: ReactNode = null;
  // the work screen's sections (3D로 보면서 만들기: everything on one screen, Kim), filled where they are built
  let rail: [string, string, boolean][] = [], railNow = ""; // the parts of the shape, for the work screen's left column
  let oneAsm: ReactNode = null, oneYarn: ReactNode = null, oneSize: ReactNode = null, oneShape: ReactNode = null, oneHook: ReactNode = null, oneStitch: ReactNode = null, oneDraw: ReactNode = null;
    // the web (Kim: like Photoshop's new-document window): every item at once as tiles, kinds as tabs
    // 직접 그리기 (Kim): the last tile opens a pad; what is drawn becomes the pattern's rounds and the 3D at once
    const setFree = (f: Draft["free"]) => {
      if (!f) { setDrawOn(true); patch({ free: undefined, itemPicked: false }); return; }
      const d: Draft = { ...draft, free: f, paint: undefined, item: "basket", object: ENGINE[ITEM.basket.kind], shape: "circle", handle: "none", handleCm: null, topA: null, flapCm: null, itemPicked: true };
      setDraft(d);
    };
    // 자유롭게 (Kim: like a paint program, holes and all): a flat piece in rows, as wide and tall as set on the pad
    const setPaint = (f: Draft["paint"]) => {
      if (!f) { setDrawOn(true); patch({ paint: undefined, itemPicked: false }); return; }
      setDraft({ ...draft, paint: f, free: undefined, item: "dishcloth", object: ENGINE[ITEM.dishcloth.kind], shape: "rect", a: f.wCm, b: f.hCm, h: 0, handle: "none", handleCm: null, topA: null, flapCm: null, itemPicked: true });
    };
    const drawInfo = draft.free || draft.paint ? `전체 ${pp.rows.filter(r => r.part !== "start").length}단 · 가장 넓은 단 ${Math.max(...pp.rows.map(r => r.n))}코` : undefined;
    const drawPanel = (
      <div className="nb-web">
        {/* Kim (그리기 너무 머리아프다): a photo in place of drawing - the AI reads it as it read a drawing. A draft drawn
            before on the square paper or as half a side view keeps its pad, so it can still be changed */}
        {draft.paint ? <PaintPad value={draft.paint} base={draft.color || "#EFE6D4"} onChange={setPaint} info={drawInfo} />
          : draft.free ? <DrawPad value={draft.free} base={draft.color || "#EFE6D4"} onChange={setFree} info={drawInfo} />
          : <PhotoShape onShape={sp => { const nd = specToDraft(draft, sp); setDraft(nd); setNums(numsOf(nd)); window.dispatchEvent(new Event("yw:shape")); }} />}
      </div>
    );
    oneDraw = drawPanel;
    const listOrDraw = drawOn || draft.free || draft.paint ? drawPanel : (
      <WebItems value={picked ? item.id : ""} onPick={pickItem} tried={tried} hint={big3d.open ? undefined : <AskAiLine which="item" />} />
    );
    // 직접 그리기 from the start (Kim): the two ways side by side over the list
    const itemsPanel = (
      <>
        <Tiles label="고르는 방법" value={drawOn || draft.free || draft.paint ? "draw" : "list"} cols={2}
          onPick={v => { if (v === "draw") setDrawOn(true); else { setDrawOn(false); if (draft.free || draft.paint) patch({ free: undefined, paint: undefined, itemPicked: false }); } }}
          options={[["list", "목록에서 고르기"], ["draw", "사진으로 만들기"]]} />
        {listOrDraw}
      </>
    );


  const titles: Record<Step, string> = { 1: "이 작품의 이름은 무엇입니까?", 2: "무엇을 뜨시겠습니까?", 3: web ? (["어떤 실로 뜨시겠습니까?", "바늘과 크기를 정합니다", bagNow ? "가방 모양을 정합니다" : "어떤 무늬로 뜨시겠습니까?"][sheet]) : "어떤 실로, 어떤 크기로 뜨시겠습니까?", 4: "준비물을 확인합니다" };
  const nextLabel: Record<Step, string> = { 1: web && staged && big3d.supported ? "3D로 보면서 만들기 →" : "다음 · 품목 →", 2: "다음 · 실과 바늘 →", 3: web && sheet === 0 ? "다음 · 바늘과 크기 →" : web && sheet === 1 && bagNow ? "다음 · 가방 모양 →" : web && sheet === 1 && knitNow ? "다음 · 무늬 →" : "다음 · 준비물 확인 →", 4: "완성 · 최종 도안 보기 →" };
  // folios (web): 1-2 이름, 3-4 품목, then two pages per spread of step 3 (실, 바늘과 크기, 가방 모양), then 확인;
  // four spreads on the one-page book
  const folio = web ? (step <= 2 ? step * 2 - 1 : step === 3 ? 5 + sheet * 2 : 5 + sheets3 * 2) : step * 2 - 1;
  // the web's step 3: where you are among its spreads, under the title
  const subSteps = web && step === 3 ? (
    <ol className="nb-substeps" aria-label="실과 크기 단계">{["실", "바늘과 크기", bagNow ? "가방 모양" : "무늬"].slice(0, sheets3).map((t, i) => <li key={t} aria-current={i === sheet ? "step" : undefined}>{t}</li>)}</ol>
  ) : null;

  const progress = (
    <ol className="nb-progress" aria-label="진행 단계">
      {(["이름", "품목", "실과 크기", "확인"] as const).map((t, i) => {
        const s = (i + 1) as Step, done = s < step;
        return (
          <li key={t} className={s === step ? "on" : done ? "done" : ""}>
            <button type="button" disabled={s > step} aria-current={s === step ? "step" : undefined} onClick={() => go(s)}>
              <span className="nb-dot" aria-hidden="true">{done ? "✓" : s}</span>{t}
            </button>
          </li>
        );
      })}
    </ol>
  );

  let left: ReactNode, right: ReactNode, phoneBody: ReactNode = null;
  if (step === 1) {
    // ① the left page is the book's title (logo, month); the right page the name on a woven label (progress moves there)
    const when = editId ? projects.find(x => x.id === editId)?.created ?? Date.now() : Date.now();
    left = <TitleCover month={new Date(when).toLocaleString("en-US", { month: "long", year: "numeric" }).toUpperCase()} />;
    const start = editId || startDone ? null : (
      <StartChoice draft={draft} projects={projects} mode={startMode} onMode={setStartMode}
        onFresh={() => { binder.stash(draft); const f = freshDraft(); startStep.current = 1; setAsked(false); setYarnSet(false); setDraft(f); setNums(numsOf(f)); setDrawOn(false); setStartDone(true); }}
        onDraft={() => setStartDone(true)} onKept={id => { loadDraft(binder.open(id, draft)); setStartDone(true); }} onOpen={id => { setStartDone(true); book.editHere(id); }} />
    );
    // wide screens with the 3D (Kim): the first page asks only where to start - no steps, no name (the name is
    // given on the 3D work screen's top); either way goes straight on into the work screen
    right = webStart ? (
      <div className="tp tp-start">
        <StartChoice always draft={draft} projects={projects} mode={startMode} onMode={setStartMode}
          onFresh={() => { binder.stash(draft); const f = freshDraft(); startStep.current = 1; setAsked(false); setYarnSet(false); setDraft(f); setNums(numsOf(f)); setDrawOn(false); setStartDone(true); next(); }}
          onDraft={() => { setStartDone(true); next(); }} onKept={id => { loadDraft(binder.open(id, draft)); setStartDone(true); next(); }} onOpen={id => { setStartDone(true); book.editHere(id); }} />
      </div>
    ) : <TitlePage name={draft.name} onName={v => patch({ name: v })} onEnter={next} progress={progress} before={start} />;
    if (phone) phoneBody = <TitlePage name={draft.name} onName={v => patch({ name: v })} onEnter={next} progress={null} before={start} />;
  } else if (step === 2) {
    left = (
      <div className="nb-folds nb-groups">
        {tried && !picked && <p className="nb-err" role="alert">뜨고 싶은 것을 하나 골라 주십시오.</p>}
        {GROUPS.map(gname => (
          <Fold key={gname} label={gname} value={picked && item.group === gname ? item.name : ""} open={groupOpen === gname} onToggle={() => toggleGroup(gname)}>
            <Radios kind="item" label={gname} value={picked && item.group === gname ? item.id : ("" as ItemId)} onPick={pickItem}
              options={ITEMS.filter(i => i.group === gname).map(i => [i.id, <><ItemArt id={i.id} /><span>{i.name}{i.beta && <em className="nb-beta">베타</em>}</span></>])} />
          </Fold>
        ))}
      </div>
    );
    // the right page: nothing to show until an item is picked; then the item as a hang tag - its picture
    // on a tag tied with a string, its group, name and a line about it, then a small ruled card: how hard
    // (three dots), how long, and the order it is made in as numbered steps
    const steps = item.method.split("→").map(x => x.trim()).filter(Boolean), lv = item.level === "쉬움" ? 1 : 2;
    if (phone) phoneBody = (
      <>
        <div className="mw-groups">
          {tried && !picked && <p className="nb-err" role="alert">뜨고 싶은 것을 하나 골라 주십시오.</p>}
          {GROUPS.map(gname => (
            <Fold key={gname} label={gname} value={picked && item.group === gname ? item.name : ""} open={groupOpen === gname} onToggle={() => toggleGroup(gname)}>
              <Radios label={gname} value={picked && item.group === gname ? item.id : ("" as ItemId)} onPick={pickItem}
                options={ITEMS.filter(i => i.group === gname).map(i => [i.id, <span key={i.id} className="m-label-in">{i.name}{i.beta && <em className="nb-beta">베타</em>}</span>])} />
            </Fold>
          ))}
        </div>
        {picked && (
          <div className="mw-note" key={item.id}>
            <ItemArt id={item.id} line />
            <div className="mw-note-text">
              <p className="mw-note-group">{item.group}</p>
              <h3>{item.name}{item.beta && <em className="nb-beta">베타</em>}</h3>
              <p>{item.desc}</p>
              <p className="mw-note-facts">{`난이도 ${item.level} · ${item.time}`}</p>
              <p className="mw-note-facts">{`뜨는 순서 · ${steps.join(" → ")}`}</p>
            </div>
          </div>
        )}
      </>
    );
    right = picked ? (
      <div className="sh" key={item.id}>
        <div className="sh-tag">
          <span className="sh-string" aria-hidden="true" /><span className="sh-hole" aria-hidden="true" />
          <ItemArt id={item.id} big fill={draft.color} />
        </div>
        <p className="sh-group">{item.group}</p>
        <h3 className="sh-name">{item.name}{item.beta && <em className="nb-beta">베타</em>}</h3>
        <p className="sh-desc">{item.desc}</p>
        <dl className="sh-facts">
          <div><dt>난이도</dt><dd><span className="sh-dots" aria-hidden="true">{[1, 2, 3].map(i => <i key={i} className={i <= lv ? "on" : ""} />)}</span>{item.level}</dd></div>
          <div><dt>예상 시간</dt><dd>{item.time}</dd></div>
          <div className="sh-steps-row"><dt>뜨는 순서</dt><dd><ol className="sh-steps">{steps.map((x, i) => <li key={x}>{i > 0 && <span className="sh-line" aria-hidden="true" />}<b>{i + 1}</b>{x}</li>)}</ol></dd></div>
        </dl>
        {item.note && <p className="nb-help sh-note">{item.note}</p>}
      </div>
    ) : (
      <div className="sh-empty">
        <span className="sh-empty-tag" aria-hidden="true"><span className="sh-hole" /></span>
        <p>왼쪽에서 뜨고 싶은 것을 골라 보십시오.</p>
        <p className="nb-help">고르면 여기에 소개가 나옵니다.</p>
      </div>
    );
    rightWeb = itemsPanel;
  } else {
    // ③ all the inputs: the yarn and hook (page 5), the shape and size (page 6)
    // ④ the check before the pattern: the supplies with the yarn amount, now that the size is known
    //    (page 7), and the preview (page 8)
    const shapes = item.shapes ?? [];
    const sizeText = kit ? kitSize(draft)! : input.object === "rows" ? `${input.a} × ${input.b}cm` : input.object === "tube" ? `둘레 ${input.a}cm` : input.shape === "circle" ? `지름 ${input.a}cm` : `${input.a} × ${input.b}cm`;
    const handlePick = draft.handle === "none" ? "none" : ownHandle || draft.handleCm === 0 || !HANDLE_PRESETS.some(([, v]) => v === handleCmOf(draft)) ? "own" : String(handleCmOf(draft));
    const handleRow = pp.rows.find(r => r.part === "handle"), flapRows = pp.rows.filter(r => r.part === "flap").length, start = pp.rows.find(r => r.part === "start");
    const sizePage = (
      <>
        <p className="nb-itemline"><ItemArt id={item.id} />{item.name}{item.beta && <em className="nb-beta">베타</em>}</p>
        {shapes.length > 1 && (
          <div className="nb-field"><span className="nb-lbl">{item.kind === "flat-round" ? "모양" : "바닥 모양"}</span>
            <Radios label="모양" value={draft.shape} onPick={v => pickShape(v as Shape)} options={shapes.map(s => [s, SHAPE_KO[s]])} />
          </div>
        )}
        <div className="nb-two">
          {fields.map(f => (
            <Field key={item.id + f.key + draft.shape} label={f.label} error={errors[f.key]}>
              {(id, eb) => <input id={id} className="nb-input" inputMode="decimal" autoComplete="off" aria-invalid={!!errors[f.key]} aria-describedby={eb} value={nums[f.key]} onChange={e => setNum(f.key)(e.target.value)} />}
            </Field>
          ))}
        </div>
        {isBag(item) && (
          <div className="nb-folds">
            {/* body: straight, or wider at the top (the opening measured like the bottom) */}
            <Fold label="몸통 모양" value={draft.topA ? `위로 넓어지는 · 입구 ${draft.topA}cm` : draft.topA === 0 ? "위로 넓어지는" : "일자형"} open={fold4 === "body"} onToggle={() => toggle4("body")}>
              <Radios label="몸통 모양" value={draft.topA != null ? "flare" : "straight"} options={[["straight", "일자형"], ["flare", "위로 넓어지는"]]}
                onPick={v => patch({ topA: v === "flare" ? Math.round(draft.a * 1.3) : null })} />
              {draft.topA != null && <div className="nb-sub"><CmInput key={"top" + draft.shape + draft.a} label={draft.shape === "circle" ? "입구 지름 (cm)" : "입구 가로 (cm)"} value={draft.topA || null}
                range={[Math.floor(draft.a) + 1, LEN_RANGE[1]]} onValue={v => patch({ topA: v ?? 0 })} /></div>}
            </Fold>
            {/* a flap (cover) over the opening, worked back and forth from the back */}
            <Fold label="덮개" value={draft.flapCm ? `있음 · ${draft.flapCm}cm` : draft.flapCm === 0 ? "있음" : "없음"} open={fold4 === "flap"} onToggle={() => toggle4("flap")}>
              <Radios label="덮개" value={draft.flapCm != null ? "yes" : "no"} options={[["no", "없음"], ["yes", "있음"]]}
                onPick={v => patch({ flapCm: v === "yes" ? Math.max(4, Math.round(draft.h * 0.6)) : null })} />
              {draft.flapCm != null && <div className="nb-sub"><CmInput label="덮개 길이 (cm)" value={draft.flapCm || null} range={LEN_RANGE} onValue={v => patch({ flapCm: v ?? 0 })} /></div>}
            </Fold>
            {item.handles && (
              <Fold label="손잡이" value={handleText(draft)} open={fold4 === "handle"} onToggle={() => toggle4("handle")}>
                <Radios label="손잡이" value={handlePick} onPick={v => {
                  setOwnHandle(v === "own");
                  if (v === "none") patch({ handle: "none" });
                  else if (v === "own") patch({ handle: "short", handleCm: handleCmOf(draft) });
                  else patch({ handle: "short", handleCm: Number(v) });
                }} options={[...HANDLE_PRESETS.map(([n, v]): [string, ReactNode] => [String(v), `${n} ${v}cm`]), ["own", "직접 입력"], ["none", "없음"]]} />
                {handlePick === "own" && <div className="nb-sub"><CmInput label="손잡이 길이 (cm)" value={handleCmOf(draft)} range={HANDLE_RANGE} autoFocus={ownHandle} onValue={v => patch({ handle: "short", handleCm: v ?? 0 })} /></div>}
                <p className="nb-help">{draft.handleKind === "wrist" ? "손목에 끼는 고리는 약 20~30cm입니다." : "손에 드는 토트 약 50cm, 어깨에 메는 숄더 약 70cm, 몸에 두르는 크로스 약 120cm입니다."}</p>
              </Fold>
            )}
          </div>
        )}
        {item.note && <p className="nb-help">{item.note}</p>}
      </>
    );
    const previewPage = (
      <div className="nb-preview">
        <h3>미리 보기</h3>
        {/* drawing() only interpolates numbers and fixed labels */}
        <div className="drawing nb-drawing" dangerouslySetInnerHTML={{ __html: drawing(input, pp, draft.color, draft.moreColors?.map(c => c.hex)) }} />
        <p className="nb-counts" aria-live="polite">
          <span>{`${item.name} · ${sizeText}`}</span>
          {kit && <b>{[...new Map(partsOf(pp, undefined, item.id)).entries()].map(([a, b]) => `${a} ${b}`).join(" · ")}</b>}
          {!kit && input.object === "rows" && start && <b>{`시작 사슬 ${start.n}코 · 한 단 ${pp.last}코 · ${pp.bodyRows}단`}</b>}
          {!kit && input.object === "tube" && start && <b>{`시작 사슬 ${start.n}코 (고리) · ${pp.bodyRows}단`}</b>}
          {!kit && (input.object === "coaster" || input.object === "bag") && <b>{`바닥 ${pp.bottomRounds}단 · 마지막 단 ${pp.last}코`}</b>}
          {!kit && input.object === "bag" && <b>{`몸통 ${pp.bodyRows}단` + (flapRows ? ` · 덮개 ${flapRows}단` : "") + (handleRow ? ` · 손잡이 사슬 ${handleRow.n}코` : "")}</b>}
        </p>
        <p className="nb-help">{input.object === "rows" || input.object === "tube"
          ? "코 수는 공식으로 계산합니다. 5단을 뜬 뒤 폭과 높이를 재면 남은 단 수를 내 손에 맞게 고쳐 드립니다."
          : "코 수는 공식으로 계산합니다. 3단을 뜬 뒤 지름을 재면 내 손에 맞게 다시 계산해 드립니다."}</p>
      </div>
    );
    if (step === 3) {
      left = <YarnPage draft={draft} patch={patch} tried={tried} />;
      right = <section className="nb-sec" aria-labelledby="secSize"><h2 className="nb-sec-title" id="secSize">모양과 크기</h2><AskAiLine which="size" />{sizePage}</section>;
    } else {
      // the cover first (Kim: picked before the pattern is made), then the supplies
      left = <><CoverChoice draft={draft} patch={patch} /><SuppliesPage draft={draft} item={item} pp={pp} stitchMm={g.h * 10}
        measureNote={input.object === "rows" || input.object === "tube" ? "5단을 뜬 뒤 재서 정확하게 맞춥니다." : "3단을 뜬 뒤 재서 정확하게 맞춥니다."} /></>;
      right = previewPage;
    }
    if (phone) phoneBody = <>{left}<div className="mw-split" aria-hidden="true" />{right}</>;
    // the web (Kim: easier to read, nothing cut off): the main choices open as tiles, numbers in boxes
    const webSize = (
      <div className="nb-web">
        <WebHook draft={draft} patch={patch} tried={tried} />
        {!knitNow && (
          <div className="nb-wg"><Head note={CROCHET[draft.crochetStitch ?? "sc"].note}>코바늘 무늬</Head>
            <Tiles label="코바늘 무늬" value={draft.crochetStitch ?? "sc"} cols={4} onPick={v => patch({ crochetStitch: v === "sc" ? undefined : v as CrochetStitch })}
              options={(Object.keys(CROCHET) as CrochetStitch[]).map(k => [k, CROCHET[k].ko])} />
          </div>
        )}
        {draft.free && (
          <div className="nb-wg"><Head note="직접 그린 모양">크기</Head>
            <Slide label="높이" min={3} max={60} step={1} value={draft.free.hCm} onChange={v => patch({ free: { ...draft.free!, hCm: v } })} text={`${draft.free.hCm}cm`} />
            <p className="nb-help">{`가장 넓은 곳은 약 ${freeW}cm입니다. 모양은 품목 단계의 종이에서 다시 그릴 수 있습니다.`}</p>
          </div>
        )}
        {draft.paint && <div className="nb-wg"><Head note="직접 그린 모양">크기</Head><p className="nb-help">{`가로 ${draft.paint.wCm}cm · 세로 ${draft.paint.hCm}cm입니다. 크기는 그리는 종이 아래에서 바꿉니다.`}</p></div>}
        {!draft.free && !draft.paint && shapes.length > 1 && (
          <div className="nb-wg"><Head>{item.kind === "flat-round" ? "모양" : "바닥 모양"}</Head>
            <Tiles label="모양" value={draft.shape} cols={3} onPick={v => pickShape(v as Shape)} options={shapes.map(s => [s, SHAPE_KO[s]])} />
          </div>
        )}
        <div className="nb-wg" style={draft.free || draft.paint ? { display: "none" } : undefined}><Head note={item.name}>크기</Head>
          <div className="nb-two nb-wtwo">
            {fields.map(sizeInput)}
          </div>
          {fitLine}
          {item.note && <p className="nb-help">{item.note}</p>}
        </div>
        {!bagNow && extrasGroup}
        <AskAiLine which="size" />
      </div>
    );
    const closureNow: NonNullable<Draft["closure"]> = draft.closure ?? (draft.flapCm != null ? "flap" : "open");
    const zipCm = Math.round(input.shape === "circle" ? input.a * Math.PI / 2 : input.a);
    const webBag = (
      <div className="nb-web">
        <div className="nb-wg"><Head>몸통</Head>
          <Tiles label="몸통 모양" value={draft.profile ? "drawn" : draft.topA == null ? "straight" : draft.topA && draft.topA < draft.a ? "taper" : "flare"} cols={draft.profile ? 4 : 3}
            options={[...(draft.profile ? [["drawn", "그린 모양대로"] as [string, string]] : []), ["straight", "일자형"], ["flare", "위로 넓어지는"], ["taper", "위로 좁아지는"]]}
            onPick={v => { if (v === "drawn") return; patch({ profile: undefined, depthProfile: undefined, topA: v === "flare" ? Math.round(draft.a * 1.3) : v === "taper" ? Math.max(3, Math.round(draft.a * .7)) : null }); }} />
          {draft.topA != null && <div className="nb-wsub"><CmInput key={"top" + draft.shape + draft.a + (draft.topA < draft.a ? "t" : "f")} label={draft.shape === "circle" ? "입구 지름 (cm)" : "입구 가로 (cm)"} value={draft.topA || null}
            range={draft.topA < draft.a ? [Math.max(3, Math.ceil(draft.a * .4)), Math.floor(draft.a) - 1] : [Math.floor(draft.a) + 1, LEN_RANGE[1]]} onValue={v => patch({ topA: v ?? 0 })} /></div>}
        </div>
        {/* 입구 (Kim): how the top is closed - every usual way, or drawn by hand when none of them is it */}
        <div className="nb-wg"><Head note="입구를 닫는 방법">입구</Head>
          <Tiles label="입구" value={closureNow} cols={3} onPick={v => {
            const c = v as NonNullable<Draft["closure"]>, ex = draft.extras ?? {};
            patch({ closure: c, ...(c === "drawstring" && closureNow !== "drawstring" && !draft.ds ? { ds: dsDefault(false) } : {}), flapCm: c === "flap" ? (draft.flapCm ?? Math.max(4, Math.round(draft.h * 0.6))) : null,
              // the zipper and the button also go on the 3D (달아 보기)
              extras: { ...ex, zipper: c === "zipper" ? true : closureNow === "zipper" ? false : ex.zipper, button: c === "button" ? true : closureNow === "button" ? false : ex.button } });
          }} options={[["open", "열린 채로"], ["flap", "덮개"], ["drawstring", "끈 조이기"]]} />
          {/* the zipper and the button are put on under 달아 보기 (Kim) */}
          {closureNow === "flap" && <div className="nb-wsub">
            <Tiles label="덮개 모양" value={draft.flapShape ?? "half"} cols={3} onPick={v => patch({ flapShape: v as "half" | "square" | "triangle" })} options={[["half", "반달"], ["square", "네모"], ["triangle", "세모"]]} />
            <CmInput label="덮개 길이 (cm)" value={draft.flapCm || null} range={LEN_RANGE} onValue={v => patch({ flapCm: v ?? 0 })} />
          </div>}
          {closureNow === "drawstring" && <DrawstringPanel draft={draft} input={input} pp={pp} knit={false} onChange={apply} />}
          {closureNow === "zipper" && <p className="nb-help">{`입구 길이에 맞는 지퍼(약 ${zipCm}cm)를 준비물에 넣었습니다.`}</p>}
          {closureNow === "button" && <p className="nb-help">단추 1개와 단춧고리 사슬을 준비물에 넣었습니다.</p>}
        </div>
        {item.handles && (
          <div className="nb-wg"><Head note="길이">손잡이</Head>
            <Tiles label="손잡이" value={handlePick} cols={5} onPick={v => {
              setOwnHandle(v === "own");
              if (v === "none") patch({ handle: "none" });
              else if (v === "own") patch({ handle: "short", handleCm: handleCmOf(draft) });
              else patch({ handle: "short", handleCm: Number(v) });
            }} options={[["none", "없음"], ...HANDLE_PRESETS.map(([n, v]): [string, ReactNode, ReactNode] => [String(v), n, `${v}cm`]), ["own", "직접", "cm"]]} />
            {draft.handle !== "none" && <Tiles label="손잡이 수" value={String(draft.handleCount ?? (handleCmOf(draft) >= 60 ? 1 : 2))} cols={2} onPick={v => patch({ handleCount: Number(v) as 1 | 2 })} options={[["1", "1개", "위로 가로질러"], ["2", "2개", "앞뒤로"]]} />}
            {handleMake}
            {handleSliders}
            {handlePick === "own" && <div className="nb-wsub"><CmInput key={"wh" + hRev} label="손잡이 길이 (cm)" value={handleCmOf(draft)} range={HANDLE_RANGE} autoFocus={ownHandle} onValue={v => patch({ handle: "short", handleCm: v ?? 0 })} /></div>}
            <p className="nb-help">{draft.handleKind === "wrist" ? "손목에 끼는 고리는 약 20~30cm입니다." : "손에 드는 토트 약 50cm, 어깨에 메는 숄더 약 70cm, 몸에 두르는 크로스 약 120cm입니다."}</p>
          </div>
        )}
        {extrasGroup}
      </div>
    );
    // 탄성 체크 (Kim): under 기타 조절 in the yarn, above the hairs
    oneYarn = <WebYarn draft={draft} patch={patch} tried={tried} noColor soft={softRowOf(wide ? "탄성" : "탄성 체크")} desk={wide} />;
    const craftNow = draft.craft ?? (knitNow ? "knit" : "crochet");
    oneHook = (
      <div className="nb-web">
        <div className="nb-wg"><Head note="무늬가 바늘에 따라 달라집니다">바늘 종류</Head>
          <Tiles label="바늘 종류" value={craftNow} cols={2} onPick={v => patch({ craft: v as "crochet" | "knit" })} options={[["crochet", "코바늘", "짧은뜨기 · 긴뜨기…"], ["knit", "대바늘", "메리야스 · 고무뜨기…"]]} />
          {craftNow === "knit" && !knitNow && <p className="nb-help">대바늘 도안은 목도리처럼 평평하게 뜨는 편물에서 만들 수 있습니다. 이 모양은 코바늘로 계산합니다.</p>}
        </div>
        <WebHook draft={draft} patch={patch} tried={tried} />
      </div>
    );
    // 무늬 by the needle (Kim): the needle picked here or under 바늘 is the same choice
    oneStitch = <WebStitchByNeedle draft={draft} patch={patch} n={pp.last} craft={craftNow} flatOnly={craftNow === "knit" && !knitNow} fit={fitText} pp={draft.free || draft.paint ? undefined : pp} />;
    oneSize = (
      <div className="nb-web">
        {draft.free && <div className="nb-wg"><Head note="직접 그린 모양">높이</Head>
          <Slide label="높이" min={3} max={60} step={1} value={draft.free.hCm} onChange={v => patch({ free: { ...draft.free!, hCm: v } })} text={`${draft.free.hCm}cm`} />
          <p className="nb-help">{`가장 넓은 곳은 약 ${freeW}cm입니다.`}</p></div>}
        {draft.paint && <p className="nb-help">{`가로 ${draft.paint.wCm}cm · 세로 ${draft.paint.hCm}cm입니다. 크기는 그리는 종이 아래에서 바꿉니다.`}</p>}
        {!draft.free && !draft.paint && shapes.length > 1 && (
          <div className="nb-wg"><Head>{item.kind === "flat-round" ? "모양" : "바닥 모양"}</Head>
            <Tiles label="모양" value={draft.shape} cols={3} onPick={v => pickShape(v as Shape)} options={shapes.map(s => [s, SHAPE_KO[s]])} />
          </div>
        )}
        {!draft.free && !draft.paint && <div className="nb-wg"><Head note={itemLabel}>크기</Head><div className="nb-two nb-wtwo">{fields.map(sizeInput)}</div>{fitLine}</div>}
      </div>
    );
    // 입혀 보기: the bag's body, opening, flap, handles and what is sewn on; other pieces what is sewn on
    oneShape = bagNow ? webBag : <div className="nb-web">{extrasGroup}</div>;
    // 조립하기 (Kim: 조립식으로, 슬라이더로 자유롭게): the parts in one row, the picked part's sliders under it.
    // Everything lands in the draft's own sizes, so the counts and the 3D follow at once.
    const base = item.kind === "base-body" && item.id !== "beanie" && !kit && !draft.free && !draft.paint, form = bodyOf(draft);
    const rng = (k: "a" | "b" | "h", d: [number, number]) => item.range[k] ?? d;
    const hasFlap = !!draft.flapCm, flapNow = draft.flapCm ?? 0;
    // 가장자리 짧은뜨기 한 바퀴 (Kim: 손잡이 포함 가방의 테두리를 짧은뜨기로 - 결과물이 깔끔하고 견고): the rounds
    // the plan put in (lib/structure edgeRows), said in one line
    const bagLike = isBag(item) || item.group === "작은 가방", borders = pp.rows.filter(r => r.border);
    const edgeLine = !borders.length ? "이 가방은 입구와 손잡이가 이미 짧은뜨기로 끝나서 더 두를 곳이 없습니다."
      : `${borders.map(r => `${r.label} ${r.n}코`).join(", ")}를 짧은뜨기로 한 바퀴씩 두릅니다.`;
    const edgeBox = bagLike ? (
      <div className="nb-edge">
        <p className="nb-wsubhead">가장자리</p>
        <Tiles label="가장자리" value={draft.edgeSc ? "on" : "off"} cols={2} onPick={v => patch({ edgeSc: v === "on" ? true : undefined })}
          options={[["off", "없음", "뜬 그대로"], ["on", "한 바퀴", "짧은뜨기로 두르기"]]} />
        {draft.edgeSc && <p className="nb-fit" role="status">{edgeLine}</p>}
      </div>
    ) : null;
    // 만드는 방법 (Kim: 구조 원리, lib/structure): a bottom worked round, two panels and a strip, or a hobo panel
    const built = base ? draft.build : undefined;
    const pickBuild = (v: string) => v === "panels" ? apply({ build: "panels", shape: "rect", corner: draft.corner ?? .35, stripCm: draft.stripCm ?? 6, stripHandle: draft.stripHandle ?? true, handle: draft.handle === "none" ? "short" : draft.handle, handleKind: undefined, handleCm: draft.handleCm ?? 50, flapCm: null, closure: "open", profile: undefined, asm: undefined, topA: null })
      : v === "hobo1" ? apply({ build: "hobo1", shape: "rect", corner: draft.corner ?? .6, postSt: draft.postSt ?? 5, strapCm: draft.strapCm ?? 60, handle: "short", handleKind: undefined, flapCm: null, closure: "open", profile: undefined, asm: undefined, topA: null })
      : v === "ribbed" ? apply({ build: "ribbed", shape: "rect", holeW: draft.holeW ?? 10, holeH: draft.holeH ?? 3, handle: "none", handleKind: undefined, flapCm: null, closure: "open", profile: undefined, asm: undefined, topA: null })
      : apply({ build: undefined });
    // 사선 / 삼각형: a flap (a bag) or the piece itself (a flat piece) narrowing at an edge, or both
    const taperRows = pp.rows.filter(r => r.part === (base ? "flap" : "rows")), tipNow = taperRows.length ? taperRows[taperRows.length - 1].n : draft.taperTip ?? 1;
    const taperBox = (<>
      <p className="nb-wsubhead">줄이는 쪽</p>
      <Tiles label="줄이는 쪽" value={draft.taper ?? "none"} cols={4} onPick={v => patch({ taper: v === "none" ? undefined : v as "left" | "right" | "both" })}
        options={[["none", "없음", "네모"], ["left", "왼쪽", "사선"], ["right", "오른쪽", "사선"], ["both", "양쪽", "삼각형"]]} />
      {draft.taper && <>
        <div className="nb-sliders nb-sliders-1"><Slide label="끝에 남길 코" min={1} max={12} step={1} value={Math.min(12, draft.taperTip ?? 1)} onChange={v => patch({ taperTip: v })} text={`${tipNow}코`} /></div>
        <Tiles label="끝을 끈으로" value={draft.taperCord ? "cord" : "end"} cols={2} onPick={v => patch({ taperCord: v === "cord" })} options={[["end", "여기서 마무리"], ["cord", "끈으로 이어 뜨기", "남긴 코 그대로"]]} />
        {draft.taperCord && <div className="nb-sliders nb-sliders-1"><Slide label="끈 길이" min={5} max={80} step={1} value={draft.taperCordCm ?? 20} onChange={v => patch({ taperCordCm: v })} text={`${draft.taperCordCm ?? 20}cm`} /></div>}
        {taperRows.length > 1 && <p className="nb-fit" role="status">{taperNote(taperRows[0].n, taper(taperRows[0].n, taperRows.length, draft.taper, draft.taperTip ?? 1), draft.taper)}</p>}
      </>}
    </>);
    // (a piece set on a head is drawn as it is worn: 단추·라벨 are tried on pieces that stand by themselves)
    const kitPart = kit?.find(p => p.key === asmPart) ?? kit?.[0];
    const kitLine = !kit ? "" : isWear(item.id) ? wearNote(input, pp.g)
      : item.id === "bottlebag" ? `병 지름 ${draft.bottleD ?? 7}cm에 여유를 더한 바닥 지름 ${draft.a}cm, 한 바퀴 ${pp.last}코입니다. 몸통은 ${draft.h}cm, 그물 ${pp.rows.filter(r => r.wall).length}단입니다.`
      : item.id === "stepbag" ? (() => { const fl = pp.rows.filter(r => r.part === "flap"); return `시작 사슬 ${pp.c - 1}코, 한 바퀴 ${pp.last}코로 ${pp.bodyRows}단을 올립니다.` + (fl.length ? ` 덮개는 ${fl[0].n}코에서 ${fl[fl.length - 1].n}코까지 ${fl.length}단, 계단은 ${fl.filter(r => r.step).length}번입니다.` : ""); })()
      : item.id === "phonebag" ? (() => { const edge = pp.rows.find(r => r.part === "rim" && r.wall); return `휴대폰 ${draft.phoneW ?? 7.5} × ${draft.phoneH ?? 16}cm에 여유를 더해 시작 사슬 ${pp.c - 1}코, 한 바퀴 ${pp.last}코로 ${pp.bodyRows}단을 올립니다.` + (edge ? ` 테두리 무늬는 ${edge.wall!.reps}번 들어갑니다.` : ""); })()
      : item.id === "backpack" ? (() => { const N = openingN(pp), P = packCord(input, pp.g, N); return `입구 한 바퀴 ${N}코에 끈 구멍 ${Math.floor(N / 2)}개, 조임끈은 약 ${P.cm}cm(사슬 ${P.cord}코)입니다.`; })()
      // (the bag engine's own starters: 코인 미니백, 사다리꼴 토트, 접는 덮개 클러치, 링 손잡이백, 미니 그물 버킷)
      : (() => { const N = openingN(pp), flap = pp.rows.filter(r => r.part === "flap"), ringRow = pp.rows.find(r => r.how.includes("링에 감싸며"));
        return (draft.shape === "circle" ? `바닥을 ${pp.bottomRounds}단 동안 늘려 한 바퀴 ${pp.last}코` : `시작 사슬 ${pp.c - 1}코, 바닥 ${pp.bottomRounds}단에 한 바퀴 ${pp.last}코`) + `, 몸통은 ${pp.bodyRows}단${N !== pp.last ? `, 입구는 ${N}코` : ""}입니다.`
          + (flap.length ? ` 덮개는 ${flap[0].n}코로 ${flap.length}단입니다.` : "") + (ringRow ? ` 앞뒤 가운데 ${ringRow.n}코씩을 링에 감쌉니다.` : ""); })();
    // 코스터 모양 (Kim's 시안; phones too - Kim picked the phone's 시안 B: the grid one row across, scrolled)
    const coasterWeb = item.id === "coaster" && !draft.free && !draft.paint;
    const railParts: [string, string, boolean][] = kit
      ? [...kit.map((p): [string, string, boolean] => [p.key, p.title, true]), ["stitch", "무늬", !!(draft.motif || draft.crochetChart || (draft.crochetStitch && draft.crochetStitch !== "sc"))] as [string, string, boolean], ...(isWear(item.id) && item.id !== "bonnet" ? [] : [["extra", "장식", !!(exNow.button || exNow.label || exNow.items?.length)] as [string, string, boolean]])]
      : built
      ? [["shape", "판", true], built === "panels" ? ["strip", "띠", true] : built === "ribbed" ? ["hole", "손잡이 구멍", (draft.holeW ?? 10) >= 1] : ["strap", "끈", true], ["stitch", "무늬", !!(draft.motif || draft.crochetChart || (draft.crochetStitch && draft.crochetStitch !== "sc"))], ["extra", "장식", !!(exNow.button || exNow.label || exNow.items?.length)]]
      : base
      // every part for every piece with walls (Kim: 뭘 뜰지에 따라 소환하지 말고, 전체적으로 다) - a pouch can have a
      // wrist loop, a basket a flap
      ? [["bottom", "바닥", true], ["body", "몸통", true], ["handle", "손잡이", draft.handle !== "none"], ["top", "입구", hasFlap || closureNow !== "open" || !!exNow.zipper], ["stitch", "무늬", !!(draft.motif || draft.crochetChart || (draft.crochetStitch && draft.crochetStitch !== "sc"))], ["extra", "장식", !!(exNow.button || exNow.label || exNow.items?.length)]]
      : [["size", coasterWeb ? "모양" : "크기", true], ["stitch", "무늬", !!(draft.motif || draft.crochetChart || (draft.crochetStitch && draft.crochetStitch !== "sc"))], ["extra", "장식", !!(exNow.button || exNow.label || exNow.items?.length)]];
    const partNow = railParts.some(([k]) => k === asmPart) ? asmPart : railParts[0][0];
    if (picked && !repick && !draft.free && !draft.paint) { rail = railParts; railNow = partNow; }
    const setBody = (f: Partial<typeof form>) => apply(bodyPatch(draft, { ...form, ...f }));
    const setBottom = (k: "a" | "b" | "h", v0: number) => { const v = snapOf(draft, k, v0), nd = { ...draft, [k]: v }; apply({ [k]: v, ...(draft.asm && (draft.asm.belly >= .03 || k === "a") ? bodyPatch(nd, draft.asm.belly < .03 && draft.topA == null ? { ...draft.asm, top: nd.a } : draft.asm) : {}) }); };
    const ra = rng("a", [6, 40]), rb = rng("b", [4, 30]), rh = rng("h", [5, 40]);
    const widest = base ? Math.round(Math.max(...[0, .25, .5, .75, 1].map(t => bodyWidth(draft.a, form, t))) * 10) / 10 : 0;
    // nothing made yet (Kim: 주관식): the reader's own words, no list of items to pick from
    const asmPanel = !picked || repick ? (
      <div className="nb-web"><AskInline draft={draft} onApply={applyAsk} />
        {repick && <button type="button" className="nb-link" onClick={() => setRepick(false)}>고르던 것으로 돌아가기</button>}</div>
    ) : (draft.free || draft.paint) ? (
      <div className="nb-web">{oneSize}<div className="nb-wg">{extrasGroup}</div>
        <p className="nb-help">직접 그린 모양은 그린 대로 뜹니다. 손잡이·입구까지 부품으로 조립하려면 부품으로 다시 시작해 주십시오.</p>
        <button type="button" className="nb-tile" onClick={() => { patch({ free: undefined, paint: undefined, itemPicked: false }); setAsked(false); }}>부품으로 다시 시작하기</button></div>
    ) : (
      <div className="nb-web asm">
        {base && <div className="asm-build">
          <Tiles label="만드는 방법" value={built ?? "round"} cols={2} onPick={pickBuild}
            options={[["round", "바닥부터 둘레로", "바닥 위에 몸통"], ["panels", "판 2장 + 띠", "옆·바닥을 띠 하나로"], ["ribbed", "옆으로 뜬 골지 판", "세로 골 · 손잡이 구멍"]]} />
        </div>}
        {draft.a > 0 && !kit && item.id !== "coaster" && <div className="asm-all">
          <Slide label="전체 크기" min={ra[0]} max={ra[1]} step={.5} value={Math.min(ra[1], Math.max(ra[0], draft.a))} onChange={v => apply(snapAll(scaleDraft(draft, v / draft.a)))} text={`폭 ${draft.a}cm`} nudge={d => nextStop("a", d)} />
          <p className="nb-help">전체를 같은 비율로 키우거나 줄입니다. 화면 위 "크기 틀"(Ctrl+T)로 3D에서 바로 끌어도 됩니다.</p>
        </div>}
        <div className="asm-rail" role="tablist" aria-label="부품">
          {railParts.map(([k, t, on]) => <button key={k} type="button" role="tab" aria-selected={partNow === k} className={on ? "" : "is-off"} onClick={() => setAsmPart(k)}>{t}</button>)}
        </div>
        <div className="asm-card" role="tabpanel">
          {kit && kitPart && partNow !== "extra" && partNow !== "stitch" && <>
            <h3>{kitPart.title}<small>{kitPart.sub}</small></h3>
            {/* 사이즈 (Kim: S/M/L) - on the first card of a piece that comes in sizes; 직접 is the slider's own */}
            {kitPart === kit[0] && SIZES[item.id] && (s => <Tiles label="사이즈" value={SIZE_KEYS[sizeOf(draft) ?? -1] ?? "own"} cols={4}
              onPick={v => { const i = SIZE_KEYS.indexOf(v as SizeKey); if (i >= 0) apply({ [s.key]: s.v[i] }); }}
              options={[...SIZE_KEYS.map((k, i): [string, string, string] => [k, k, `${s.label} ${s.v[i]}`]), ["own", "직접", "슬라이더"]]} />)(SIZES[item.id]!)}
            {kitPart.fields.length > 0 && <div className="nb-sliders nb-sliders-1">
              {kitPart.fields.map(f => { const v = kitValue(draft, f); return <Slide key={f.label} label={f.label} min={f.min} max={f.max} step={f.step} value={v} onChange={x => apply(f.set ? f.set(draft, x) : { [f.key]: x })} text={`${v}${f.unit}`} />; })}
            </div>}
            {kitPart.picks?.map(k => <Fragment key={k.label}>
              {kitPart.fields.length > 0 && <p className="nb-wsubhead">{k.label}</p>}
              <Tiles label={k.label} value={k.value(draft)} cols={k.options.length === 3 ? 3 : 2} onPick={v => apply(k.set(v))} options={k.options} />
            </Fragment>)}
            {kitPart.key === "ds" && <DrawstringTop draft={draft} input={input} pp={pp} onChange={apply} />}
            {item.id === "knitpouch" && kitPart === kit[0] && <figure className="ds-sample"><img src="/samples/pouch-drawstring.png" alt="끈을 조인 대바늘 납작 파우치 예시" width={2000} height={1500} loading="lazy" decoding="async" /><figcaption>예시 · 가로 20cm × 세로 20cm, 끈 조이기</figcaption></figure>}
            <p className="nb-fit" role="status">{kitLine}</p>
            {kitPart.help && <p className="nb-help">{kitPart.help}</p>}
            {kitPart === kit[kit.length - 1] && edgeBox}
          </>}
          {partNow === "shape" && <>
            <h3>판<small>{built === "hobo1" ? "사슬에서 시작해 왕복으로 뜹니다" : built === "ribbed" ? "옆으로 떠서 세로 골을 냅니다" : "같은 판을 2장 뜹니다"}</small></h3>
            <div className="nb-sliders nb-sliders-1">
              <Slide label="판 가로" min={ra[0]} max={ra[1]} step={.5} value={Math.min(ra[1], Math.max(ra[0], draft.a))} onChange={v => apply({ a: v })} text={`${draft.a}cm`} />
              <Slide label="판 세로" min={rh[0]} max={rh[1]} step={.5} value={Math.min(rh[1], Math.max(rh[0], draft.h))} onChange={v => apply({ h: v })} text={`${draft.h}cm`} />
              {built !== "ribbed" && <Slide label={built === "hobo1" ? "둥근 정도" : "모서리"} min={0} max={1} step={.05} value={draft.corner ?? 0} onChange={v => patch({ corner: Math.round(v * 100) / 100 })} text={(draft.corner ?? 0) < .03 ? "네모" : `${Math.round((draft.corner ?? 0) * 100)}%`} />}
            </div>
            {built === "hobo1" && <>
              <p className="nb-wsubhead">판 만들기</p>
              <Tiles label="판 만들기" value={draft.hoboFold ? "fold" : "two"} cols={2} onPick={v => patch({ hoboFold: v === "fold" })} options={[["two", "같은 판 2장", "옆과 바닥을 잇기"], ["fold", "한 장으로 이어서", "시작 사슬 양쪽으로 · 옆만 잇기"]]} />
              <p className="nb-fit" role="status">{hoboNote(input, pp.g)}</p>
            </>}
            {built === "ribbed" && <p className="nb-fit" role="status">{ribbedNote(input, pp.g)}</p>}
            <p className="nb-help">{built === "hobo1" ? "처음 몇 단은 양쪽 아래 모서리에서만 늘려 모서리를 둥글립니다. 그 뒤로는 곧게 올라갑니다." : built === "ribbed" ? "판을 옆으로(높이 방향으로) 왕복해 뜹니다. 뒤 고리에만 떠서 세로 골이 생깁니다. 같은 판을 2장 떠서 옆과 바닥을 잇습니다." : "두 판의 아래 모서리를 같은 만큼 둥글립니다. 띠가 그 둘레를 따라 끼워집니다."}</p>
          </>}
          {partNow === "hole" && <>
            <h3>손잡이 구멍<small>판 위쪽 가운데를 비워 둡니다</small></h3>
            <div className="nb-sliders nb-sliders-1">
              <Slide label="구멍 너비" min={0} max={Math.max(4, Math.round(draft.a - 6))} step={.5} value={Math.min(Math.max(4, Math.round(draft.a - 6)), draft.holeW ?? 10)} onChange={v => patch({ holeW: v })} text={(draft.holeW ?? 10) < 1 ? "없음" : `${draft.holeW ?? 10}cm`} />
              <Slide label="구멍 높이" min={1.5} max={6} step={.5} value={draft.holeH ?? 3} onChange={v => patch({ holeH: v })} text={`${draft.holeH ?? 3}cm`} />
            </div>
            <p className="nb-fit" role="status">{ribbedNote(input, pp.g)}</p>
            <p className="nb-help">구멍 자리의 단에서는 아래쪽과 위쪽을 따로 뜨고, 다음 단에서 사슬로 구멍 위를 건너 다시 잇습니다.</p>
            {edgeBox}
          </>}
          {partNow === "strip" && <>
            <h3>띠<small>옆면과 바닥을 한 번에</small></h3>
            <div className="nb-sliders nb-sliders-1"><Slide label="띠 너비" min={2} max={12} step={.5} value={draft.stripCm ?? 6} onChange={v => patch({ stripCm: v })} text={`${draft.stripCm ?? 6}cm`} /></div>
            <p className="nb-wsubhead">띠가 맡는 곳</p>
            <Tiles label="띠가 맡는 곳" value={draft.stripHandle && draft.handle !== "none" ? "handle" : "edge"} cols={2} onPick={v => patch({ stripHandle: v === "handle", handle: draft.handle === "none" ? "short" : draft.handle })}
              options={[["edge", "옆 · 바닥", "손잡이는 따로"], ["handle", "손잡이까지", "띠를 이어서 끈으로"]]} />
            <div className="nb-sliders nb-sliders-1"><Slide label="손잡이" min={15} max={120} step={1} value={Math.min(120, handleCmOf(draft))} onChange={v => patch({ handle: "short", handleCm: v })} text={`${handleCmOf(draft)}cm`} /></div>
            <p className="nb-fit" role="status">{stripNote(input, pp.g)}</p>
            <p className="nb-help">잇기 전에 마커링으로 두 판의 옆면·바닥 위치를 먼저 맞춘 뒤, 되돌아짧은뜨기로 잇습니다.</p>
            {edgeBox}
          </>}
          {partNow === "strap" && <>
            <h3>끈<small>판 양 끝이 그대로 올라갑니다</small></h3>
            <div className="nb-sliders nb-sliders-1">
              <Slide label="기둥 너비" min={2} max={12} step={1} value={Math.min(12, draft.postSt ?? 5)} onChange={v => patch({ postSt: v })} text={`${pp.rows.find(r => r.post != null)?.n ?? draft.postSt ?? 5}코`} />
              <Slide label="끈 길이" min={20} max={120} step={1} value={Math.min(120, draft.strapCm ?? 60)} onChange={v => patch({ strapCm: v })} text={`${draft.strapCm ?? 60}cm`} />
            </div>
            <p className="nb-fit" role="status">{hoboNote(input, pp.g)}</p>
            <p className="nb-help">판 양 끝의 몇 코만 각각 길게 떠서 두 기둥을 만들고, 끝을 이어 어깨끈으로 씁니다.</p>
            {edgeBox}
          </>}
          {partNow === "size" && coasterWeb && <>
            <h3>모양<small>{item.name}</small></h3>
            <CoasterPanel draft={draft} apply={apply} input={input} pp={pp} />
          </>}
          {partNow === "size" && !coasterWeb && <>
            <h3>크기<small>{item.name}</small></h3>
            {shapes.length > 1 && <Tiles label="모양" value={draft.shape} cols={3} onPick={v => pickShape(v as Shape)} options={shapes.map(sh => [sh, SHAPE_KO[sh]])} />}
            <div className="nb-two nb-wtwo">{fields.map(sizeInput)}</div>
            {item.kind === "flat-rows" && !knitNow && taperBox}
            {fitLine}
            {item.note && <p className="nb-help">{item.note}</p>}
          </>}
          {partNow === "bottom" && <>
            <h3>바닥<small>여기서부터 뜹니다</small></h3>
            {shapes.length > 1 && <Tiles label="바닥 모양" value={draft.shape} cols={3} onPick={v => pickShape(v as Shape)} options={shapes.map(sh => [sh, SHAPE_KO[sh]])} />}
            {/* 면과 면 잇기 or 너비 만들기 (Kim): a piece with an oval or square bottom - the width changeable after */}
            {draft.shape !== "circle" && <Tiles label="옆면" value={draft.gusset ?? "box"} cols={2} onPick={v => patch({ gusset: v as "flat" | "box", ...(v === "flat" ? { flapOver: undefined } : {}) })}
              options={[["flat", "면과 면 잇기", "바닥 너비 없이 납작하게"], ["box", "너비 만들기", "바닥과 옆면에 두께"]]} />}
            <div className="nb-sliders nb-sliders-1">
              <Slide label={draft.shape === "circle" ? "지름" : "가로"} min={ra[0]} max={ra[1]} step={.5} value={draft.a} onChange={v => setBottom("a", v)} text={`${draft.a}cm`} nudge={d => nextStop("a", d)} />
              {draft.shape !== "circle" && draft.gusset !== "flat" && <Slide label="너비 (두께)" min={rb[0]} max={Math.min(rb[1], Math.max(rb[0], draft.a - 1))} step={.5} value={draft.b} onChange={v => setBottom("b", v)} text={`${draft.b}cm`} nudge={d => nextStop("b", d)} />}
            </div>
            {/* 바닥 시작 (Kim: 매직링에서 시작하는 둥근 직사각형 바닥) - a square bottom with width */}
            {draft.shape === "rect" && draft.gusset !== "flat" && <>
              <p className="nb-wsubhead">바닥 시작</p>
              <Tiles label="바닥 시작" value={draft.bottomStart ?? "chain"} cols={2} onPick={v => patch({ bottomStart: v === "ring" ? "ring" : undefined })}
                options={[["chain", "사슬에서", "지금 방식"], ["ring", "매직링에서", "네 모서리에 늘림"]]} />
            </>}
            {fitLine}
            <p className="nb-help">{draft.shape === "circle" ? "원 바닥은 통처럼 둥근 몸통이 됩니다." : draft.gusset === "flat" ? "시작 사슬 양쪽을 한 바퀴 떠서 앞판과 뒤판이 바로 맞붙습니다. 납작한 파우치가 됩니다." : draft.shape === "oval" ? "타원 바닥은 두께가 있는 부드러운 몸통이 됩니다. 너비는 언제든 바꿀 수 있습니다." : "네모 바닥은 두께가 있는 각진 몸통이 됩니다. 너비는 언제든 바꿀 수 있습니다."}</p>
          </>}
          {partNow === "body" && <>
            <h3>몸통<small>{`가장 넓은 곳 ${widest}cm`}</small></h3>
            {/* 꺾임선 (Kim): the side's first round in one loop only */}
            <p className="nb-wsubhead">꺾임선 <small>바닥과 옆 사이 첫 단</small></p>
            <Tiles label="꺾임선" value={draft.crease ?? "none"} cols={3} onPick={v => patch({ crease: v === "none" ? undefined : v as "back" | "front" })}
              options={[["none", "없음"], ["back", "뒤이랑", "또렷한 꺾임"], ["front", "앞이랑", "바깥 선"]]} />
            <div className="nb-sliders nb-sliders-1">
              <Slide label="높이" min={rh[0]} max={rh[1]} step={.5} value={draft.h} onChange={v => setBottom("h", v)} text={`${draft.h}cm`} nudge={d => nextStop("h", d)} />
              <Slide label="위 너비" min={Math.max(3, Math.round(draft.a * .4))} max={Math.round(draft.a * 2)} step={.5} value={form.top} onChange={v => setBody({ top: v })} text={`${form.top}cm`} />
              <Slide label="배 부푼 정도" min={0} max={1} step={.05} value={form.belly} onChange={v => setBody({ belly: v })} text={form.belly < .03 ? "없음" : form.belly < .35 ? "조금" : form.belly < .7 ? "볼록" : "아주 볼록"} />
              {form.belly >= .03 && <Slide label="둥근 정도" min={0} max={1} step={.05} value={form.round} onChange={v => setBody({ round: v })} text={form.round < .35 ? "뾰족하게" : form.round < .7 ? "부드럽게" : "공처럼"} />}
            </div>
            <p className="nb-help">{form.belly >= .03 ? "옆선이 부풀었다가 입구로 모입니다. 단마다 코를 늘리고 줄여서 뜹니다." : Math.abs(form.top - draft.a) < .5 ? "바닥에서 곧게 올라갑니다." : form.top > draft.a ? "위로 갈수록 넓어집니다." : "위로 갈수록 좁아집니다."}</p>
            <button type="button" className="nb-link" onClick={() => apply({ asm: undefined, profile: undefined, depthProfile: undefined, topA: null })}>일자 몸통으로 되돌리기</button>
          </>}
          {partNow === "handle" && (draft.handle === "none" ? <>
            <h3>손잡이</h3><p className="nb-help">손잡이가 없습니다.</p>
            <button type="button" className="nb-tile asm-add" onClick={() => patch({ handle: "short", handleCm: draft.handleCm || 45, handleCount: draft.handleCount ?? 2 })}>+ 손잡이 넣기</button>
          </> : <>
            <h3>손잡이<button type="button" className="nb-link asm-del" onClick={() => patch({ handle: "none" })}>이 부품 빼기</button></h3>
            <Tiles label="손잡이 종류" value={draft.handleKind === "wrist" ? "wrist" : draft.handleKind === "grown" ? "grown" : String(draft.handleCount ?? (handleCmOf(draft) >= 60 ? 1 : 2))} cols={2}
              onPick={v => v === "wrist" ? patch({ handleKind: "wrist", handleCount: 1, handleCm: Math.min(handleCmOf(draft), 30) || 25 }) : v === "grown" ? patch({ handleKind: "grown", handleCount: 1, flapCm: null, ...(draft.closure === "flap" ? { closure: "open" as const } : {}) }) : patch({ handleKind: undefined, handleCount: Number(v) as 1 | 2 })}
              options={[["1", "1개", "위로 가로질러"], ["2", "2개", "앞뒤로"], ["wrist", "손목 고리", "모서리에 하나"], ["grown", "이어 뜨기", "몸통에서 올려 뜨기"]]} />
            {handleMake}
            {handleSliders}
            <p className="nb-help">{draft.handleKind === "grown" ? "입구의 양쪽 옆선에서 몸통과 같은 무늬로 양 끝을 줄이며 올려 뜨고, 꼭대기에서 두 끝을 잇습니다. 따로 달지 않습니다." : draft.handleKind === "wrist" ? "손목에 끼는 고리는 약 20~30cm입니다." : "손에 드는 토트 약 50cm, 어깨에 메는 숄더 약 70cm, 몸에 두르는 크로스 약 120cm입니다."}</p>
            {edgeBox}
            {/* 두 색 손잡이 (Kim): the handles made first in their own colour - the colour changeable */}
            {draft.handleFirst && <div className="nb-edge">
              <p className="nb-wsubhead">손잡이 색 <small>먼저 떠서 입구에서 함께 겁니다</small></p>
              <div className="cs-dots" role="radiogroup" aria-label="손잡이 색">
                {COLORS.map(([nm, hex]) => <button key={nm} type="button" role="radio" className="cs-dot" title={nm} aria-label={nm} aria-checked={(draft.handleColor ?? "").toUpperCase() === hex.toUpperCase()} style={{ background: hex }} onClick={() => patch({ handleColor: hex })} />)}
              </div>
            </div>}
          </>)}
          {partNow === "top" && <>
            <h3>입구<small>한 번 더 누르면 뺍니다</small></h3>
            {/* 볼록 테두리 (Kim): the side's end widened and narrowed back - the edge rolls out */}
            <div className="nb-sliders nb-sliders-1"><Slide label="볼록 테두리" min={0} max={1} step={.05} value={draft.bulge ?? 0} onChange={v => patch({ bulge: v < .03 ? undefined : Math.round(v * 100) / 100 })} text={(draft.bulge ?? 0) < .03 ? "없음" : `${Math.round((draft.bulge ?? 0) * 100)}%`} /></div>
            {item.id === "tray" && <>
              <p className="nb-help">트레이는 와이어 코어 실을 권합니다. 손으로 잡은 모양이 그대로 유지됩니다.</p>
              {/* 라벨 위치 (Kim: 트레이 - 라벨 달기 위치 선택) */}
              <p className="nb-wsubhead">라벨 위치</p>
              <Tiles label="라벨 위치" value={!exNow.items?.length ? "none" : (exNow.items[0].at[0] > .5 ? "side" : "front")} cols={3}
                onPick={v => patch({ extras: { ...exNow, items: v === "none" ? [] : [{ pic: exNow.items?.[0]?.pic ?? "f-daisy", at: v === "side" ? [.96, .55, 3] : [0, .55, 3] }] } })}
                options={[["front", "앞 가운데"], ["side", "옆면"], ["none", "없음"]]} />
            </>}
            {(draft.bulge ?? 0) >= .03 && (r => r ? <p className="nb-fit" role="status">{`옆면 끝에서 ${r.inc}코 늘렸다가 한 단 그대로 뜨고, 다음 단에서 다시 줄입니다.`}</p> : null)(pp.rows.find(x => x.bulge && x.inc > 0))}
            <Tiles label="입구" value={exNow.zipper ? "zipper" : closureNow === "flap" || closureNow === "drawstring" || closureNow === "magnet" ? closureNow : "open"} cols={3} onPick={v => {
              const now = exNow.zipper ? "zipper" : closureNow, c = (v === now ? "open" : v) as "open" | "flap" | "drawstring" | "zipper";
              patch({ closure: c === "zipper" ? "zipper" : c, ...(c === "drawstring" && !draft.ds ? { ds: dsDefault(false) } : {}), flapCm: c === "flap" ? (draft.flapCm ?? Math.max(4, Math.round(draft.h * .5))) : null,
                extras: { ...exNow, zipper: c === "zipper", ...(c === "zipper" ? { zipOpen: exNow.zipOpen ?? 0 } : {}) } });
            }} options={draft.handleKind === "grown" ? [["open", "열린 채로"], ["drawstring", "끈 조이기"], ["zipper", "지퍼"]] : [["open", "열린 채로"], ["flap", "덮개"], ["drawstring", "끈 조이기"], ["zipper", "지퍼"]]} />
            {closureNow === "magnet" && <p className="nb-help">다 뜬 뒤 입구 안쪽 가운데에 자석 단추 한 쌍을 답니다. 코 수는 바뀌지 않습니다.</p>}
            {draft.handleKind === "grown" && <p className="nb-help">호보백은 손잡이가 입구에서 그대로 이어지므로 덮개를 달 수 없습니다.</p>}
            {(hasFlap || exNow.zipper) && <>
              <p className="nb-wsubhead">오므리는 방식</p>
              <Tiles label="오므리는 방식" value={draft.topFold ?? "spread"} cols={2} onPick={v => patch({ topFold: v as "spread" | "tuck" })}
                options={[["spread", "그냥 오므리기", "옆이 벌어집니다"], ["tuck", "옆 접어 넣기", "폭은 그대로"]]} />
            </>}
            {exNow.zipper && <>
              <Tiles label="지퍼 색" value={exNow.zipColor ?? "gold"} cols={3} onPick={v => setEx({ zipColor: v as "gold" | "silver" | "brass" })} options={[["gold", "금색"], ["silver", "은색"], ["brass", "황동색"]]} />
              <div className="nb-sliders nb-sliders-1"><Slide label="잠그기" min={0} max={1} step={.05} value={1 - (exNow.zipOpen ?? 0)} onChange={x => setEx({ zipOpen: Math.round((1 - x) * 100) / 100 })} text={(exNow.zipOpen ?? 0) <= .02 ? "잠김" : (exNow.zipOpen ?? 0) >= .98 ? "열림" : `${Math.round((1 - (exNow.zipOpen ?? 0)) * 100)}% 잠김`} /></div>
              <p className="nb-help">잠글수록 윗면이 다물어집니다. 코 수는 그대로이고 모양만 오므려집니다.</p>
            </>}
            {hasFlap && <>
              {/* how the flap goes (Kim): over the whole top then down, or folded straight from the back edge */}
              {draft.gusset !== "flat" && <Tiles label="덮개 방식" value={draft.flapOver ?? "fold"} cols={2} onPick={v => patch({ flapOver: v as "top" | "fold" })}
                options={[["top", "윗면 덮고 내려오기", "두께만큼 덮은 뒤 앞으로"], ["fold", "바로 내려오기", "뒤에서 앞으로 접혀"]]} />}
              <Tiles label="덮개 모양" value={draft.flapShape ?? "half"} cols={3} onPick={v => patch({ flapShape: v as "half" | "square" | "triangle" })} options={[["half", "반달"], ["square", "네모"], ["triangle", "세모"]]} />
              {taperBox}
              <div className="nb-sliders nb-sliders-1"><Slide label="덮개 길이" min={3} max={Math.max(8, Math.round(draft.h))} step={.5} value={Math.min(flapNow, Math.max(8, Math.round(draft.h)))} onChange={v => patch({ flapCm: v })} text={`${flapNow}cm`} /></div>
              {draft.flapOver !== "top" && <div className="nb-sliders nb-sliders-1"><Slide label="입구 여유" min={0} max={Math.max(4, Math.round(draft.a * .6))} step={.5} value={draft.topGapCm ?? 2} onChange={v => patch({ topGapCm: v })} text={(draft.topGapCm ?? 2) < .25 ? "꼭 닫힘" : `${draft.topGapCm ?? 2}cm`} /></div>}
              <p className="nb-help">{draft.flapOver === "top" ? `덮개는 뒷면 마지막 단에서 이어 떠서, 윗면 너비(${draft.b}cm)를 덮은 뒤 앞 모서리에서 꺾여 앞면으로 내려옵니다. 그만큼 덮개 단이 늘어납니다.` : "덮개는 뒷면 마지막 단에서 이어 떠서, 입구 여유만큼 윗면을 지난 뒤 앞면을 덮습니다. 0cm면 윗면이 지퍼처럼 꼭 다물어집니다."}</p>
            </>}
            {closureNow === "drawstring" && <DrawstringPanel draft={draft} input={input} pp={pp} knit={false} onChange={apply} />}
            <p className="nb-help">단추와 라벨은 "장식"에서 붙입니다.</p>
          </>}
          {partNow === "stitch" && <>
            {/* 무늬 (Kim: 모양에서 무늬 적용): the stitches that are worked round a bag - each written into the body's
                rounds with its own stitch multiple (lib/pattern bodyPattern), and seen on the 3D at once */}
            <h3>기법과 무늬<small>{base ? "몸통에 들어갑니다" : "칸에 그려 입힙니다"}</small></h3>
            {/* 칸으로 그리기 here too (Kim: 가방에 무늬 넣으려 했더니 없는데 - 모든 항목에): the same switch as 실 설정's 무늬 */}
            <MotifSwitch draft={draft} patch={patch} pp={pp} craft={draft.craft ?? (knitNow ? "knit" : "crochet")} firstPart="body">{base ? <>
            <Tiles label="무늬" value={draft.pattern && BAG_STITCHES.some(([id]) => id === draft.pattern) ? draft.pattern : "c2"} cols={2}
              onPick={id => { const [k, v] = (PATTERN_BY_ID[id].draw ?? "st:sc").split(":"); patch({ pattern: id, craft: "crochet", ...(k === "st" ? { crochetStitch: v === "sc" ? undefined : v as CrochetStitch, crochetChart: undefined } : { crochetChart: v as ChartKey, crochetStitch: undefined }) }); }}
              options={BAG_STITCHES.map(([id, sub]) => [id, PATTERN_BY_ID[id].ko.replace(/ \(.*\)$/, ""), sub])} />
            <p className="nb-help">{draft.crochetChart ? `바닥 마지막 단에서 한 바퀴를 ${CHART_MULT[draft.crochetChart][0]}코 단위로 맞춘 뒤 몸통에 무늬를 뜨고, 테두리에서 다시 짧은뜨기로 정리합니다. 무늬 몸통은 코를 늘리지 않고 곧게 올라갑니다.` : draft.crochetStitch && draft.crochetStitch !== "sc" ? "바닥과 몸통을 모두 이 코로 뜹니다. 코가 높을수록 단 수가 줄어듭니다." : "바닥부터 몸통까지 짧은뜨기로 촘촘하게 뜹니다."}</p>
            </> : <p className="nb-patfit">이 모양의 기법(코)은 실 설정의 기법과 무늬에서 고릅니다.</p>}</MotifSwitch>
          </>}
          {partNow === "extra" && extrasGroup}
        </div>
        <div className="asm-sum"><h3>지금 조립된 것</h3>
          <ul>{partLines(draft).map(([a, b]) => <li key={a}><b>{a}</b><span>{b}</span></li>)}</ul>
        </div>
      </div>
    );
    oneAsm = (
      // (phones, Kim's 시안 B: a coaster's shapes first under the tabs - the way back and 다른 것 · 처음 값으로 after them)
      <div className={"nb-web" + (coasterWeb && partNow === "size" ? " is-coaster" : "")}>
        {/* (Kim: 이 버튼 세 개 한 줄로) the way back, 다른 것 고르기 and 처음 값으로 side by side */}
        <div className="asm-top">
          <button type="button" className="asm-btn asm-yarn" onClick={() => window.dispatchEvent(new Event("yw:yarncheck"))}><span aria-hidden="true">←</span>실 설정으로 돌아가기</button>
          {picked && !repick && !draft.free && !draft.paint && <>
            <button type="button" className="asm-btn" onClick={() => setRepick(true)}>다른 것 고르기</button>
            <button type="button" className="asm-btn" onClick={resetItem}>처음 값으로</button>
          </>}
        </div>
        {/* Kim: 모양 starts with two ways only - Yarni와 대화하기, 기본형으로 시작하기 (AskInline) - then the parts */}
        {asmPanel}
      </div>
    );
    // 확인: short rows with 고치기, the yarn amount, the counts as small cards
    const hookMm = draft.hook ? hookMmOf(draft) : NaN;
    const ucolors = [{ hex: draft.color, name: draft.colorName }, ...(draft.moreColors ?? [])].filter(c => c.hex || c.name);
    const use = yarnUse(pp, { weight: draft.weight, yarnMm: draft.yarnMm, yarnMode: draft.yarnMode, skeinG: draft.skeinG, skeinM: draft.skeinM, skeins: draft.skeins, colors: Math.max(1, ucolors.length), materials: draft.materials });
    const yarnBits = [draft.materials?.join(" · "), yarnWeightText(draft) !== "—" ? yarnWeightText(draft) : "", ucolors.map(c => c.name || (c.hex ? `직접 고른 색 ${c.hex.toUpperCase()}` : "직접 고른 색")).join(" · ")].filter(Boolean).join(" · ");
    // 입구 for 확인 (the drawn one shows its drawing)
    const closureText = closureNow === "flap" ? `${{ half: "반달", square: "네모", triangle: "세모" }[draft.flapShape ?? "half"]} 덮개${draft.flapCm ? ` ${draft.flapCm}cm` : ""}` : closureNow === "drawstring" ? "끈 조이기" : closureNow === "zipper" ? `지퍼 약 ${zipCm}cm` : closureNow === "button" ? "단추로 닫기" : "";
    const checkRows = [
      { k: "실", v: <>{ucolors[0]?.hex && <i className="nb-swatch" style={{ background: ucolors[0].hex }} />}{yarnBits || "고르지 않음"}</>, fix: () => fixAt(0) },
      { k: "바늘", v: Number.isFinite(hookMm) ? hookLabel(hookMm) : "고르지 않음", fix: () => fixAt(1) },
      { k: "크기", v: draft.free || draft.paint ? sizeCaption : kit ? sizeText : sizeText.replace("cm", "cm") + (input.object === "bag" && draft.h ? ` · 높이 ${draft.h}cm` : ""), fix: () => fixAt(1) },
      // the named pattern picked (lib/stitchPatterns), else a knitted piece's stitch
      ...(draft.pattern && PATTERN_BY_ID[draft.pattern] ? [{ k: "무늬", v: `${PATTERN_BY_ID[draft.pattern].ko} (${PATTERN_BY_ID[draft.pattern].needle === "knit" ? "대바늘" : "코바늘"})`, fix: () => fixAt(2) }]
        : isKnit({ item: item.id }) ? [{ k: "무늬", v: stitchOf(draft.stitch).ko, fix: () => fixAt(2) }] : []),
      ...(isBag(item) ? [{ k: "모양", v: [draft.topA ? `위로 넓어지는 (입구 ${draft.topA}cm)` : "일자형", closureText, item.handles ? `손잡이 ${handleText(draft)}` : ""].filter(Boolean).join(" · "), fix: () => fixAt(2) }] : []),
    ];
    const facts: [string, string][] = [["한 코", `약 ${Math.round(g.h * 10)}mm`]];
    // (모자·소품 기본형: its own parts - 정수리, 옆, 챙 ... - with their rows and stitches)
    // (a part made more than once - a motif hat's motifs and seams - is said once: its facts are a list of names)
    if (kit && item.id === "motifhat") { const M = motifHat(input, pp.g); facts.push(["모티프", `${M.R}단 · 한 변 ${M.E}코`], ["장 수", `옆 ${M.n} · 챙 ${M.n} · 정수리 1`], ["잇기", `짧은뜨기 ${M.ring}코`]); }
    else if (kit) { const seen = new Set<string>(); for (const f of partsOf(pp, undefined, item.id)) if (!seen.has(f[0])) { seen.add(f[0]); facts.push(f); } }
    else if (input.object === "rows" && start) facts.push(["시작 사슬", `${start.n}코`], ["단 수", `${pp.bodyRows}단`]);
    if (!kit && input.object === "tube" && start) facts.push(["시작 사슬", `${start.n}코`], ["단 수", `${pp.bodyRows}단`]);
    if (!kit && (input.object === "coaster" || input.object === "bag")) facts.push(["바닥", `${pp.bottomRounds}단 · ${pp.last}코`]);
    if (!kit && input.object === "bag") facts.push(["몸통", `${pp.bodyRows}단` + (handleRow ? ` · 손잡이 ${handleRow.n}코` : "")]);
    const basis = use.basis === "label" ? "실 라벨" : use.basis === "mm" ? `실 굵기 ${draft.yarnMm}mm` : "실 굵기";
    const skeinText = draft.skeinG && draft.skeinM ? `한 타래 ${draft.skeinG}g · ${draft.skeinM}m 기준` : draft.skeinG ? `한 타래 ${draft.skeinG}g 기준` : draft.skeinM ? `한 타래 ${draft.skeinM}m 기준` : "";
    rightWeb = step === 3
      ? [<WebYarn key="y" draft={draft} patch={patch} tried={tried} />, webSize, bagNow ? webBag : <WebStitch key="s" draft={draft} patch={patch} n={pp.last} fit={fitText} />][sheet]
      // the cover first (Kim: picked before the pattern is made; none = a random one), then the check
      : <><CoverChoice draft={draft} patch={patch} /><WebCheck draft={draft} itemName={itemLabel} rows={checkRows} facts={facts} onName={v => patch({ name: v })}
          use={{ g: use.g, m: use.m, skeins: use.skeins ?? null, short: !!use.short, labelOdd: !!use.labelOdd, perColor: !!use.perColor, colors: ucolors.length, per100: use.per100, basis, skeinText }}
          measureNote={input.object === "rows" || input.object === "tube" || (kit && pp.bottomRounds < 4) ? "5단을 뜬 뒤 폭과 높이를 재서 정확하게 맞춥니다." : "3단을 뜬 뒤 지름을 재서 정확하게 맞춥니다."} /></>;
  }

  const phoneNext: Record<Step, string> = { 1: "다음 · 품목 ↑", 2: "다음 · 실과 바늘 ↑", 3: "다음 · 준비물 확인 ↑", 4: "완성 · 최종 도안 보기" };
  const phoneStep: PhoneStep | undefined = phone ? {
    step, title: titles[step], ask: step === 2 ? "item" : step === 3 ? "yarn" : null, body: phoneBody,
    back: step > 1 ? { label: "이전", onClick: () => go((step - 1) as Step) } : editId ? { label: "돌아가기", onClick: book.close } : { label: "메뉴", onClick: book.toHome },
    nextText: phoneNext[step], blocked: blockNext || (step === 3 && !stepOk), final: step === 4, next,
  } : undefined;

  // the work screen (3D로 보면서 만들기, Kim: "all of this is deciding the shape"): every section on one screen -
  // 뜰 것, 색, 실, 바늘과 크기, then the bag's shape and opening (or the knitted stitch) - and one way on, to 확인
  // the yarn-check swatch: a small piece in the picked yarn, hook and stitch, seen close up
  // what the three-column screen says beside the inputs (Kim, 12/1): each section in a few words, the gauge as worked
  // with, the parts, and the counts that are the pattern's own (a round piece: the stitches once round)
  const desk = (): WorkDesk => {
    const mats = draft.materials ?? [], knit = (draft.craft ?? (isKnit({ item: item.id }) ? "knit" : "crochet")) === "knit", hookMm = draft.hook ? hookMmOf(draft) : NaN;
    const notes = picked ? new Map(partsOf(pp, undefined, item.id)) : new Map<string, string>(), first = pp.rows.find(r => r.part === "rows");
    const plain = picked && !kit && !draft.free && !draft.paint && !draft.build && !isKnit({ item: item.id });
    return {
      sum: {
        yarn: { text: [draft.colorName || draft.color?.toUpperCase(), mats.length ? mats[0] + (mats.length > 1 ? ` 외 ${mats.length - 1}` : "") : ""].filter(Boolean).join(" · ") || "고르지 않음", dot: draft.color },
        needle: { text: Number.isFinite(hookMm) ? `${knit ? "대바늘" : "코바늘"} ${hookLabel(hookMm)}` : "고르지 않음" },
        stitch: { text: draft.motif ? "모티프" : draft.pattern && PATTERN_BY_ID[draft.pattern] ? PATTERN_BY_ID[draft.pattern].ko : draft.crochetChart ? "그린 무늬" : isKnit({ item: item.id }) ? stitchOf(draft.stitch).ko : CROCHET[draft.crochetStitch ?? "sc"].ko },
      },
      gauge: { st: draft.mySt10 ? `내 게이지 ${draft.mySt10}코` : `${Math.round(10 / pp.g.w)}코`, rows: draft.myRows10 ? `내 게이지 ${draft.myRows10}단` : `${Math.round(10 / pp.g.h)}단` },
      parts: rail.map(([k, t, on]) => ({ key: k, name: t, note: notes.get(t), on: railNow === k, off: !on, pick: () => setAsmPart(k) })),
      counts: plain && (input.object === "bag" || input.object === "tube") ? [`둘레 ${pp.last}코`, `${pp.bodyRows}단`]
        : input.object === "rows" && picked && !kit && !draft.free && !draft.paint && first ? [`${first.n}코`, `${pp.bodyRows}단`] : [undefined, undefined],
      links: [
        { label: "실 추가", to: ".xy-card", run: () => { const ex = draft.moreColors ?? []; if (ex.length < 4) patch({ moreColors: [...ex, { held: true }] }); } },
        { label: "실 라벨 정보", to: ".nb-web > .nb-labelbox", run: () => window.dispatchEvent(new Event("yw:label")) },
      ],
    };
  };
  const making = web && (step === 2 || step === 3) ? {
    desk: wide ? desk() : undefined,
    // two parts (Kim: 무늬 테스트까지가 한 섹션): first the yarn - 실 (with its colour), 바늘, 무늬 테스트해보기 -
    // and on to 모양 만들기; then the shape alone, the parts put together. 실 다시 정하기 goes back.
    sections: !yarnSet ? [
      { id: "yarn", title: "실", body: <><ColorStudio draft={draft} patch={patch} /><div className="yw-sub">{oneYarn}</div></> },
      { id: "needle", title: "바늘", body: oneHook },
      { id: "stitch", title: "기법과 무늬", note: "선택", body: oneStitch },
    ] : [
      { id: "draw", title: "모양", note: picked ? itemLabel : undefined, body: oneAsm },
      // the last step (Kim): another yarn tried on the piece, taken if it is liked better; and how limp it is
      ...(picked ? [{ id: "try", title: "다른 실로 보기", note: "선택", body: (
        <div className="nb-web">
          <div className="nb-tiles nb-tiles-4" role="radiogroup" aria-label="다른 실로 보기">
            {TRY_MATS.map(m => <button key={m} type="button" role="radio" aria-checked={(tryMat ?? draft.materials?.[draft.materials.length - 1]) === m} className="nb-tile" onClick={() => setTryMat(m === tryMat ? null : m)}>{m === "벨벳(셔닐)" ? "셔닐" : m}</button>)}
          </div>
          {/* Kim: 되돌리기 and 실 변경 as real buttons, big enough to press */}
          {tryMat && <div className="try-acts"><span>{tryMat}(으)로 보는 중입니다.</span>
            <span className="try-btns">
              <button type="button" className="try-btn is-sub" onClick={() => setTryMat(null)}>되돌리기</button>
              <button type="button" className="try-btn" onClick={() => { patch({ materials: [tryMat] }); setTryMat(null); }}>실 변경</button>
            </span></div>}
          {softRow}
        </div>
      ) }] : []),
    ],
    done: !yarnSet
      ? () => { window.dispatchEvent(new Event("yw:shape")); window.dispatchEvent(new Event("yw:yarnset")); }
      : () => {
        if (!stepOk) { setTried(true); requestAnimationFrame(() => (document.querySelector('.yw [aria-invalid="true"]') as HTMLElement | null)?.focus()); return; }
        edit3d.current = false; endEdit3d(); big3d.close(); setSheet(3, sheets3 - 1); go(4, true);
      },
    doneLabel: !yarnSet ? "모양 만들기 →" : "확인하기 →", blocked: yarnSet && (!picked || !stepOk),
    // what is still missing, said in a short notice when 확인하기 is pressed (Kim: xx가 선택되지 않았습니다)
    missing: (() => {
      const m: string[] = [];
      if (!picked) m.push("뜰 것");
      if (!yarnThickOk(draft)) m.push("실 굵기");
      else if (!yarnStepOk(draft)) m.push("바늘");
      if (Object.keys(errors).length) m.push("크기");
      if (bagBad) m.push("부품 길이");
      if (!m.length) return undefined;
      const last = m[m.length - 1], c = last.charCodeAt(last.length - 1) - 0xAC00, jong = c >= 0 && c < 11172 && c % 28 !== 0;
      return `${m.join(", ")}${jong ? "이" : "가"} 선택되지 않았습니다.`;
    })(),
    tabs: [
      { label: "실 설정", on: !yarnSet, onClick: () => window.dispatchEvent(new Event("yw:yarncheck")) },
      { label: "모양", on: yarnSet, onClick: () => { window.dispatchEvent(new Event("yw:shape")); window.dispatchEvent(new Event("yw:yarnset")); } },
    ],
  } : undefined;
  // 코스터 모양: its size as made, and whether it lies flat (Kim's 시안: the status line under the 3D)
  const shapedNow = item.id === "coaster" && isShapedCoaster(input), coasterNow = shapedNow && !isDotCoaster(input) ? coasterPlan(input, gauge({ ...input, crochetStitch: null })) : null;
  const workNode = web ? big3d.render({ title: draft.name.trim() || NO_NAME, name: { value: draft.name, onChange: v => patch({ name: v }) }, sub: picked ? itemLabel : undefined, sum: item.id === "coaster" && !draft.free && !draft.paint && (draft.coaster || draft.shape === "circle") ? coasterLine({ ...draft, coaster: draft.coaster ?? { kind: "circle" } }) : undefined, caption: shapedNow ? `${COASTER_KO[kindOf(draft)]} · 폭 ${coasterNow ? coasterNow.widthCm : draft.a}cm${coasterNow ? ` × ${coasterNow.heightCm}cm` : ""}` : sizeCaption, backLabel: "← 책으로", making, leave: leave3d, binder: binderX, panel: making ? undefined : workPanel,
    empty: !picked,
    // the first window asks only the name (Kim: 처음에는 이름만, 나머지는 제작에서) - the yarn next; what to make is
    // said in 모양 (words, drawing, or a 기본형 there)
    ask: big3d.open && !picked && !named && !editId ? <NameStart name={draft.name} onName={v => patch({ name: v })} onNext={() => { setNamed(true); setAsked(true); setShapeMode("asm"); }} /> : undefined,
    onResize: picked && !draft.free && !draft.paint && !kit ? (fx, fy) => {
      if (fx !== 1 && fx === fy) { apply(snapAll(scaleDraft(draft, fx))); return; }
      const lim = (k: "a" | "b" | "h", v: number) => { const r = item.range[k]; const x = Math.round(v * 2) / 2; return r ? Math.min(r[1], Math.max(r[0], x)) : x; };
      const up: "h" | "b" = input.object === "bag" || input.object === "tube" ? "h" : "b", p: Partial<Draft> = {};
      if (fx !== 1) { p.a = lim("a", draft.a * fx); if (draft.shape === "circle" && item.kind !== "base-body") p.b = p.a; }
      if (fy !== 1) { if (draft.shape === "circle" && item.kind === "flat-round") p.a = lim("a", draft.a * fy); else p[up] = lim(up, draft[up] * fy); }
      const sp = snapAll(p), nd = { ...draft, ...sp }; apply({ ...sp, ...(draft.asm ? bodyPatch(nd, draft.asm) : {}) });
    } : undefined,
    // the first thing on the stage (Kim): the yarn as it will look, before any shape
    intro: <YarnCheck source={swatchSrc} plan={swatchPlan} big />, startShape: yarnSet,
    dims: kit ? undefined : coasterNow ? [coasterNow.widthCm, coasterNow.heightCm] : input.object === "coaster" || input.object === "bag" ? [input.a, input.object === "bag" && input.h ? input.h : input.shape === "circle" ? input.a : input.b ?? input.a] : undefined,
    parts: partsOf(pp, isKnit({ item: item.id }) ? "코잡기" : undefined, item.id), onClosed: () => setRev(r => r + 1),
    // 단추 / 라벨 dragged on the 3D (Kim): kept where they were let go, their size as it was
    onExtraMove: exMove, extraTools: { name: exName, size: exSize, remove: exRemove, replace: exReplace, isButton: exIsBtn, current: exPicOf },
    onShot: url => shots.set("draft", url) }) : null;

  return {
    ready, formRef, onSubmit, onKeyDown, phone: phoneStep,
    // 3D로 보기 on every step (Kim: from the start and between steps), the pattern so far; hidden while the
    // draft is not a round coaster or bag
    threeD: <YarnPreviewButton source={yarnSrc} plan={pp} className="nb-3d" />,
    // the gold ribbon closes the book, as on the menu page (the draft is saved on every change)
    // the very same ribbon as the menu page's (PageSpread.tsx): all gold leaf, hanging from the page's top
    // edge, "책 덮기" beside it on hover
    ribbon: (
      <button type="button" className="nb-ribbon" aria-label="책 덮기" onClick={book.close}>
        <span className="nb-ribbon-tab"><GoldX /></span>
        <span className="nb-ribbon-tip" aria-hidden="true">책 덮기</span>
      </button>
    ),
    left: web && step > 1 ? (
      // the web from step 2 (Kim): the left page is the 3D; at its foot 이전 and the work screen (full screen).
      // Nothing picked yet: where the piece will stand, empty
      <section className="nb-page nb-left nb-3dleft" aria-label="3D 미리 보기">
        {/* while the work screen covers the book its page's own 3D is let go (it would rebuild unseen on every
            change, a third WebGL scene next to the book's and the work screen's: drawing there made the book's
            context get lost, which dropped the 3D book and the work screen with it) */}
        {big3d.open ? <div className="y3-page" aria-hidden="true" /> : step === 2 && !picked
          ? <div className="y3-page-empty"><i aria-hidden="true" /><p>오른쪽에서 고르면<br />여기에 실로 뜬 모습이 나타납니다.</p></div>
          : <YarnPagePreview source={yarnSrc} plan={pp} fabric={knitNow && step === 3 && sheet === 2} caption={sizeCaption} />}
        <div className="nb-foot">
          <ClothLabel side="back" type="button" onClick={back}>← 이전</ClothLabel>
          {/* from 확인: back into the whole making screen on 모양 (Kim: every part there), not a view with only a few */}
          {big3d.supported && <ClothLabel side="next" type="button" onClick={step === 4 && web ? () => {
            go(3, true); setYarnSet(true); setAsked(true); big3d.show();
            setTimeout(() => { window.dispatchEvent(new Event("yw:shape")); window.dispatchEvent(new Event("yw:yarnset")); }, 120);
          } : big3d.show}>{step === 4 ? "다시 3D로 고치기" : "3D로 보면서 만들기"}</ClothLabel>}
          <span className="nb-folio">{folio}</span>
        </div>
      </section>
    ) : (
      <section className="nb-page nb-left" aria-labelledby="nbTitle">
        {step !== 1 && progress}
        <div key={"l" + pos + "-" + rev} className={"nb-turn " + (dir > 0 ? "nb-dir-fwd" : "nb-dir-back")} onAnimationEnd={e => e.currentTarget.classList.remove("nb-dir-fwd", "nb-dir-back")}>
          <h1 id="nbTitle" ref={titleRef} tabIndex={-1} className={step === 1 ? "sr" : undefined}>{titles[step]}</h1>
          {step === 2 && <AskAiLine which="item" />}{step === 3 && <AskAiLine which="yarn" />}
          {left}
        </div>
        <div className={"nb-foot" + (step === 1 && !editId ? " is-menu" : "")}>
          {step > 1 ? <ClothLabel side="back" type="button" onClick={back}>← 이전</ClothLabel> : editId ? <ClothLabel side="back" type="button" onClick={book.close}>← 돌아가기</ClothLabel>
            // the first page: no ← 메뉴 (Kim, 11/29: 뒤로가기 버튼 딱히 없어도 될 것 같아) - the X at the top closes the book
            : null}
          <span className="nb-folio">{folio}</span>
        </div>
      </section>
    ),
    right: (
      <section className="nb-page nb-right" aria-labelledby={web && step > 1 ? "nbTitle" : undefined} aria-label={web && step > 1 ? undefined : step === 4 ? "미리 보기" : step === 3 ? "모양과 크기" : "지금까지"}>
        {web && step > 1 && !(staged && big3d.supported) && progress}
        <div key={"r" + pos + "-" + rev} className={"nb-turn " + (dir > 0 ? "nb-dir-fwd" : "nb-dir-back")} onAnimationEnd={e => e.currentTarget.classList.remove("nb-dir-fwd", "nb-dir-back")}>
          {web && step > 1 ? <>
            <h1 id="nbTitle" ref={titleRef} tabIndex={-1}>{titles[step]}</h1>
            {subSteps}
            {step === 3 && sheet === 0 && <AskAiLine which="yarn" />}
            {/* while the work screen is open its right column holds this step: one copy of the inputs */}
            {big3d.open && step < 4 ? null : rightWeb}
          </> : right}
        </div>
        {workNode}
        {ovalWin}
        <div className="nb-foot">
          <span className="nb-folio">{folio + 1}</span>
          {step === 4
            // the last step: the mocha lace tag (Girl's Diary), unlike the small cloth labels of the steps before
            ? <ClothLabel side="next" type="submit" blocked={blockNext}>완성 · 최종 도안 보기 →</ClothLabel>
            : step === 1 && webStart ? null
            : <ClothLabel side="next" type="submit" blocked={blockNext || (step === 3 && !sheetOk)}>{nextLabel[step]}</ClothLabel>}
        </div>
      </section>
    ),
  };
}

/** The one-page CSS book: phones and browsers without WebGL. */
export function NewBook() {
  const v = useNewBook();
  if (!v.ready) return <main id="view-new" className="nb-main" />;
  return (
    <main id="view-new" className="nb-main">
      <form ref={v.formRef} className="nb-book" noValidate onSubmit={v.onSubmit} onKeyDown={v.onKeyDown}>
        {v.ribbon}
        <span className="nb-marker" aria-hidden="true" />
        {v.left}
        {v.right}
      </form>
    </main>
  );
}
