// The things you can make, as data. Each item maps onto one engine path (lib/pattern ObjectKind):
//   flat-round -> "coaster" (round / oval / rect bottom only)
//   base-body  -> "bag"     (bottom + body + rim, handle only where the item has one)
//   flat-rows  -> "rows"    (flat piece back and forth)       a = width, b = length
//   tube       -> "tube"    (ring in the round, no bottom)    a = circumference, h = height
// Inputs: "a" / "b" / "h" go to the engine as they are; the beanie's "circ" / "depth" are converted
// (crown = round bottom, diameter = circumference / pi x 0.95; body = depth - crown radius).
import type { Handle, ObjectKind, Shape } from "./pattern";
import { DEFAULT_DRAFT, type Draft } from "./types";

export type ItemKind = "flat-round" | "base-body" | "flat-rows" | "tube";
export type ItemId =
  | "coaster" | "scrubber" | "trivet" | "placemat" | "rug"
  | "basket" | "planter" | "pencil" | "cupholder"
  | "minibag" | "bucket" | "pouch"
  | "scarf" | "neckwarmer" | "headband"
  | "dishcloth" | "bookmark" | "blanket" | "beanie"
  // 모자·소품 기본형 (Kim; lib/wear): shown among the 기본형 only (their groups are not in GROUPS)
  | "buckethat" | "motifhat" | "hoodscarf" | "earflap" | "kerchief" | "bottlebag" | "backpack"
  // 작은 가방 · 보닛 · 옷 기본형 (Kim; lib/wear, lib/pattern)
  | "trapbag" | "moonbag" | "stepbag" | "phonebag" | "bonnet" | "bustier" | "halter"
  // 10종 더 (Kim)
  | "knotbag" | "coinbag" | "traptote" | "clutch" | "ringbag" | "netbucket" | "twoway" | "balaclava" | "motifscarf" | "bigsocks"
  // 대바늘 기본형 · 트레이 (Kim; lib/knitwear, lib/pattern)
  | "knitfold" | "knittop" | "knitpouch" | "tray";
export type FieldKey = "a" | "b" | "h" | "circ" | "depth";
export interface Field { key: FieldKey; label: string; min: number; max: number }
/** Any length may be typed (Kim: no limits on sizes): from 1cm, and up to 30m only so that a slip of the
 *  finger (15000 for 150) is caught. An item's `range` is its usual size, told to the AI as a hint only. */
export const LEN_RANGE: [number, number] = [1, 3000];
/** 탄성 a piece starts with (1 = the yarn's own). (Kim: 파우치류는 기본적으로 탄성 많이 주지 마) a pouch is worked
 *  tight and holds its shape, so it starts firm (단단하게 - Kim: 그냥 단단하게); the reader's own setting always wins */
export const POUCH_SOFT = .4;
export const softOf = (d: { item?: string; softK?: number | null }) => d.softK ?? (d.item === "pouch" ? POUCH_SOFT : 1);

export interface Item {
  id: ItemId; name: string; group: string; kind: ItemKind;
  shapes?: Shape[];          // flat-round / base-body
  square?: boolean;          // a rect bottom is a square: one size field (a = b)
  handles?: boolean;         // offers the handle chips (and the bag options: wider opening, flap)
  defaults: { shape?: Shape; a: number; b?: number; h?: number; handle?: Handle; handleCm?: number; circ?: number; depth?: number };
  ovalDefault?: { a: number; b: number }; // a second size when switching a round item to oval
  range: Partial<Record<FieldKey, [number, number]>>;
  desc: string; level: "쉬움" | "보통"; time: string; method: string;
  note?: string; beta?: boolean;
}

export const GROUPS = ["납작한 것", "담는 것", "가방", "두르는 것", "그 밖에"] as const;
/** the groups that are 기본형 only (Kim: 모자·소품 기본형): not in the lists of things to pick, nor told to Yarni */
export const STARTER_GROUPS = ["모자", "소품", "작은 가방", "옷"] as const;
export const isStarterOnly = (it: { group: string }) => (STARTER_GROUPS as readonly string[]).includes(it.group);

export const ITEMS: Item[] = [
  // ---- 납작한 것 (flat-round) ----
  { id: "coaster", name: "코스터", group: "납작한 것", kind: "flat-round", shapes: ["circle", "rect"], square: true, defaults: { shape: "circle", a: 10 }, range: { a: [6, 25] },
    desc: "컵 아래 두는 작은 받침", level: "쉬움", time: "1~2시간", method: "바닥만 둥글게" },
  { id: "scrubber", name: "수세미", group: "납작한 것", kind: "flat-round", shapes: ["circle", "rect"], square: true, defaults: { shape: "circle", a: 11 }, range: { a: [8, 15] },
    desc: "설거지할 때 쓰는 도톰한 수세미", level: "쉬움", time: "1~2시간", method: "바닥만 둥글게" },
  { id: "trivet", name: "냄비받침", group: "납작한 것", kind: "flat-round", shapes: ["circle", "rect"], square: true, defaults: { shape: "circle", a: 18 }, range: { a: [14, 25] },
    desc: "뜨거운 냄비를 올려 두는 받침", level: "쉬움", time: "2~3시간", method: "바닥만 둥글게" },
  { id: "placemat", name: "테이블 매트", group: "납작한 것", kind: "flat-round", shapes: ["circle", "oval", "rect"], defaults: { shape: "oval", a: 40, b: 30 }, range: { a: [25, 120], b: [20, 90] },
    desc: "접시 아래 까는 식탁 매트", level: "보통", time: "반나절", method: "가운데 사슬에서 바깥으로" },
  { id: "rug", name: "러그", group: "납작한 것", kind: "flat-round", shapes: ["circle", "oval"], defaults: { shape: "circle", a: 60 }, ovalDefault: { a: 90, b: 60 }, range: { a: [40, 120], b: [30, 90] },
    desc: "바닥에 까는 작은 러그", level: "보통", time: "주말 이틀", method: "바닥만 크게", note: "굵은 실을 추천합니다." },
  // ---- 담는 것 (base-body, no handle) ----
  { id: "basket", name: "바구니", group: "담는 것", kind: "base-body", shapes: ["circle", "oval", "rect"], defaults: { shape: "circle", a: 18, b: 12, h: 12, handle: "none" }, range: { a: [6, 35], b: [8, 30], h: [5, 30] },
    desc: "자잘한 물건을 담는 바구니", level: "보통", time: "하루", method: "바닥 → 몸통" },
  { id: "planter", name: "화분 커버", group: "담는 것", kind: "base-body", shapes: ["circle"], defaults: { shape: "circle", a: 14, h: 13, handle: "none" }, range: { a: [8, 25], h: [8, 25] },
    desc: "화분을 감싸는 커버", level: "쉬움", time: "반나절", method: "원형 바닥 → 몸통" },
  { id: "pencil", name: "연필꽂이", group: "담는 것", kind: "base-body", shapes: ["circle"], defaults: { shape: "circle", a: 8, h: 10, handle: "none" }, range: { a: [6, 12], h: [8, 15] },
    desc: "책상 위 연필꽂이", level: "쉬움", time: "두세 시간", method: "원형 바닥 → 몸통" },
  { id: "cupholder", name: "컵 홀더", group: "담는 것", kind: "base-body", shapes: ["circle"], defaults: { shape: "circle", a: 7.5, h: 9, handle: "none" }, range: { a: [6, 10], h: [6, 12] },
    desc: "컵을 감싸는 홀더", level: "쉬움", time: "한두 시간", method: "원형 바닥 → 몸통" },
  // ---- 가방 (base-body) ----
  { id: "minibag", name: "미니 손가방", group: "가방", kind: "base-body", shapes: ["circle", "oval", "rect"], handles: true, defaults: { shape: "circle", a: 15, b: 10, h: 15, handle: "short", handleCm: 50 }, range: { a: [4, 40], b: [4, 30], h: [2, 40] },
    desc: "주말 하루면 완성하는 작은 손가방", level: "보통", time: "주말 하루", method: "바닥 → 몸통 → 손잡이" },
  { id: "bucket", name: "버킷백", group: "가방", kind: "base-body", shapes: ["circle"], handles: true, defaults: { shape: "circle", a: 16, h: 20, handle: "long", handleCm: 70 }, range: { a: [12, 25], h: [12, 30] },
    desc: "깊고 둥근 어깨 가방", level: "보통", time: "주말 하루", method: "원형 바닥 → 몸통 → 손잡이" },
  { id: "pouch", name: "파우치", group: "가방", kind: "base-body", shapes: ["oval", "rect"], defaults: { shape: "oval", a: 18, b: 6, h: 12, handle: "none" }, range: { a: [12, 25], b: [4, 10], h: [8, 20] },
    desc: "작은 물건을 넣는 납작한 파우치", level: "보통", time: "반나절", method: "타원 바닥 → 몸통" },
  // ---- 두르는 것 ----
  { id: "scarf", name: "목도리", group: "두르는 것", kind: "flat-rows", defaults: { a: 18, b: 150 }, range: { a: [10, 40], b: [80, 220] },
    desc: "길게 왕복으로 뜨는 목도리", level: "쉬움", time: "일주일", method: "사슬 → 왕복뜨기" },
  { id: "neckwarmer", name: "넥워머", group: "두르는 것", kind: "tube", defaults: { a: 60, h: 25 }, range: { a: [44, 80], h: [4, 35] },
    desc: "목에 쏙 끼우는 통 모양 워머", level: "쉬움", time: "하루", method: "사슬 고리 → 둘레뜨기" },
  { id: "headband", name: "헤어밴드", group: "두르는 것", kind: "tube", defaults: { a: 52, h: 8 }, range: { a: [44, 60], h: [4, 12] },
    desc: "머리 둘레의 약 93%로 뜨는 밴드", level: "쉬움", time: "두세 시간", method: "사슬 고리 → 둘레뜨기" },
  // ---- 그 밖에 ----
  { id: "dishcloth", name: "행주", group: "그 밖에", kind: "flat-rows", defaults: { a: 22, b: 22 }, range: { a: [3, 150], b: [10, 200] },
    desc: "도톰한 면사 행주", level: "쉬움", time: "두세 시간", method: "사슬 → 왕복뜨기" },
  { id: "bookmark", name: "책갈피", group: "그 밖에", kind: "flat-rows", defaults: { a: 4, b: 16 }, range: { a: [3, 8], b: [10, 25] },
    desc: "책 사이에 끼우는 얇은 책갈피", level: "쉬움", time: "한 시간", method: "사슬 → 왕복뜨기" },
  { id: "blanket", name: "담요", group: "그 밖에", kind: "flat-rows", defaults: { a: 80, b: 100 }, range: { a: [50, 150], b: [60, 200] },
    desc: "무릎에 덮는 담요", level: "보통", time: "한 달", method: "사슬 → 왕복뜨기" },
  { id: "beanie", name: "비니", group: "그 밖에", kind: "base-body", shapes: ["circle"], beta: true, defaults: { shape: "circle", a: 0, h: 0, handle: "none", circ: 56, depth: 20 }, range: { circ: [44, 62], depth: [15, 26] },
    desc: "정수리부터 둥글게 뜨는 모자", level: "보통", time: "주말 하루", method: "정수리(원형) → 몸통", note: "베타: 정수리가 평평하게 나올 수 있습니다." },
  // ---- 모자 (lib/wear: counted from the head's round and height, not from a / b) ----
  { id: "buckethat", name: "버킷햇", group: "모자", kind: "base-body", shapes: ["circle"], defaults: { shape: "circle", a: 18, h: 8, handle: "none", circ: 56 }, range: { circ: [44, 64], h: [4, 14] },
    desc: "정수리 원형에 곧은 옆과 챙이 달린 모자", level: "보통", time: "주말 하루", method: "정수리(원형) → 옆 → 챙" },
  { id: "motifhat", name: "모티프 버킷햇", group: "모자", kind: "base-body", shapes: ["circle"], defaults: { shape: "circle", a: 18, h: 7, handle: "none", circ: 56 }, range: { circ: [44, 64] },
    desc: "사각 모티프를 이어 붙인 모자", level: "보통", time: "주말 이틀", method: "모티프 → 잇기" },
  { id: "hoodscarf", name: "후드 스카프", group: "모자", kind: "base-body", shapes: ["circle"], defaults: { shape: "circle", a: 18, h: 18, handle: "none", circ: 56 }, range: { circ: [44, 64] },
    desc: "원형에서 시작하는 후드에 긴 끈이 이어진 스카프", level: "보통", time: "일주일", method: "정수리(원형) → 왕복뜨기 → 끈" },
  { id: "earflap", name: "이어플랩 후드", group: "모자", kind: "base-body", shapes: ["rect"], defaults: { shape: "rect", a: 28, b: 2, h: 24, handle: "none", circ: 56 }, range: { circ: [44, 64] },
    desc: "판을 반 접어 잇고 귀덮개를 길게 내린 후드", level: "쉬움", time: "주말 이틀", method: "판 → 귀덮개 → 잇기" },
  { id: "kerchief", name: "삼각 헤드스카프", group: "모자", kind: "flat-rows", defaults: { a: 50, b: 26, circ: 56 }, range: { circ: [44, 64] },
    desc: "한 꼭짓점에서 늘려 뜨는 삼각 스카프", level: "쉬움", time: "하루", method: "꼭짓점 → 왕복뜨기 → 끈" },
  // ---- 소품 ----
  { id: "bottlebag", name: "보틀백", group: "소품", kind: "base-body", shapes: ["circle"], handles: true, defaults: { shape: "circle", a: 8, h: 16.5, handle: "long", handleCm: 110 }, range: { a: [5, 14], h: [8, 30] },
    desc: "병을 넣어 메는 그물 가방", level: "쉬움", time: "하루", method: "원형 바닥 → 그물 몸통 → 끈" },
  { id: "backpack", name: "드로스트링 백팩", group: "소품", kind: "base-body", shapes: ["circle"], defaults: { shape: "circle", a: 22, h: 30, handle: "none" }, range: { a: [14, 32], h: [18, 45] },
    desc: "끈 하나로 조이고 메는 원통 배낭", level: "보통", time: "주말 이틀", method: "원형 바닥 → 몸통 → 끈 구멍 단 → 끈" },
  // ---- 작은 가방 (the 기본형 list shows them among 가방) ----
  { id: "trapbag", name: "사다리꼴 주머니백", group: "작은 가방", kind: "base-body", shapes: ["rect"], defaults: { shape: "rect", a: 12, b: 2, h: 20, handle: "short", handleCm: 40 }, range: { a: [6, 24], h: [10, 36] },
    desc: "사다리꼴 판 두 장을 이은 주머니 가방", level: "쉬움", time: "주말 하루", method: "판 2장 → 잇기 → 손잡이" },
  { id: "moonbag", name: "반달 미니백", group: "작은 가방", kind: "base-body", shapes: ["circle"], defaults: { shape: "circle", a: 20, h: 2, handle: "none" }, range: { a: [12, 32] },
    desc: "원 두 장의 아래 반원만 이은 가방", level: "쉬움", time: "주말 하루", method: "원 2장 → 아래 반원 잇기" },
  { id: "stepbag", name: "계단 덮개 미니백", group: "작은 가방", kind: "base-body", shapes: ["rect"], handles: true, defaults: { shape: "rect", a: 18, b: 1.5, h: 12, handle: "short", handleCm: 50 }, range: { a: [10, 30], h: [8, 24] },
    desc: "납작한 통에 계단 모양 덮개를 단 가방", level: "보통", time: "주말 하루", method: "납작 통 → 덮개 → 끈" },
  { id: "phonebag", name: "폰 크로스백", group: "작은 가방", kind: "base-body", shapes: ["rect"], handles: true, defaults: { shape: "rect", a: 8.5, b: 1.5, h: 17, handle: "long", handleCm: 120 }, range: { a: [6, 12], h: [11, 21] },
    desc: "휴대폰이 들어가는 납작한 크로스백", level: "쉬움", time: "하루", method: "납작 통 → 테두리 → 끈" },
  { id: "knotbag", name: "매듭 손잡이백", group: "작은 가방", kind: "base-body", shapes: ["rect"], defaults: { shape: "rect", a: 24, b: 2, h: 22, handle: "none" }, range: { a: [14, 36], h: [14, 34] },
    desc: "긴 끈을 짧은 고리에 끼워 드는 가방", level: "쉬움", time: "주말 하루", method: "판 → 고리와 끈 → 잇기" },
  { id: "coinbag", name: "코인 미니백", group: "작은 가방", kind: "base-body", shapes: ["rect"], handles: true, defaults: { shape: "rect", a: 11, b: 5, h: 9, handle: "short", handleCm: 18 }, range: { a: [8, 16], b: [3, 8], h: [6, 14] },
    desc: "체인을 걸 수 있는 아주 작은 가방", level: "쉬움", time: "한나절", method: "박스 바닥 → 몸통 → 손잡이 → 고리" },
  { id: "traptote", name: "사다리꼴 토트", group: "작은 가방", kind: "base-body", shapes: ["rect"], handles: true, defaults: { shape: "rect", a: 14, b: 8, h: 20, handle: "short", handleCm: 40 }, range: { a: [8, 26], b: [4, 14], h: [12, 34] },
    desc: "바닥은 좁고 입구는 넓은 토트", level: "보통", time: "주말 하루", method: "바닥 → 늘리는 몸통 → 손잡이" },
  { id: "clutch", name: "접는 덮개 클러치", group: "작은 가방", kind: "base-body", shapes: ["rect"], handles: true, defaults: { shape: "rect", a: 24, b: 1.5, h: 14, handle: "none" }, range: { a: [16, 34], h: [9, 20] },
    desc: "뒤판을 길게 올려 앞으로 접는 클러치", level: "쉬움", time: "주말 하루", method: "납작 통 → 덮개" },
  { id: "ringbag", name: "링 손잡이백", group: "작은 가방", kind: "base-body", shapes: ["rect"], handles: true, defaults: { shape: "rect", a: 26, b: 1.5, h: 20, handle: "none" }, range: { a: [18, 36], h: [14, 30] },
    desc: "금속 링을 손잡이로 쓰는 가방", level: "보통", time: "주말 하루", method: "납작 통 → 링에 감싸 붙이기" },
  { id: "netbucket", name: "미니 그물 버킷", group: "작은 가방", kind: "base-body", shapes: ["circle"], handles: true, defaults: { shape: "circle", a: 16, h: 14, handle: "short", handleCm: 30 }, range: { a: [10, 24], h: [8, 22] },
    desc: "짧고 넓은 그물 버킷", level: "쉬움", time: "하루", method: "원형 바닥 → 그물 몸통 → 손잡이" },
  { id: "twoway", name: "2WAY 조임 토트", group: "작은 가방", kind: "base-body", shapes: ["rect"], defaults: { shape: "rect", a: 30, b: 2, h: 28, handle: "short", handleCm: 36 }, range: { a: [20, 40], h: [18, 38] },
    desc: "끈으로 조이면 복주머니가 되는 토트", level: "쉬움", time: "주말 이틀", method: "판 2장 → 잇기 → 손잡이 → 조임끈" },
  { id: "balaclava", name: "바라클라바", group: "모자", kind: "base-body", shapes: ["circle"], defaults: { shape: "circle", a: 18, h: 8, handle: "none", circ: 56 }, range: { circ: [44, 64] },
    desc: "목부터 머리까지 감싸고 얼굴만 내놓는 모자", level: "보통", time: "일주일", method: "목 원통 → 얼굴 구멍 → 정수리" },
  { id: "motifscarf", name: "모티프 머플러", group: "소품", kind: "base-body", shapes: ["rect"], defaults: { shape: "rect", a: 14, b: 140, h: 1, handle: "none" }, range: { a: [8, 24], b: [80, 220] },
    desc: "사각 모티프를 한 줄로 이은 머플러", level: "쉬움", time: "일주일", method: "모티프 → 한 줄로 잇기" },
  { id: "bigsocks", name: "오버사이즈 양말", group: "소품", kind: "base-body", shapes: ["circle"], defaults: { shape: "circle", a: 9, h: 16, handle: "none" }, range: { h: [8, 34] },
    desc: "넉넉한 통으로 뜨는 긴 양말", level: "쉬움", time: "일주일", method: "발끝(원형) → 긴 통 → 접는 단" },
  { id: "knitfold", name: "접어 만드는 대바늘 가방", group: "작은 가방", kind: "base-body", shapes: ["rect"], defaults: { shape: "rect", a: 30, b: 2, h: 26, handle: "none" }, range: { a: [16, 44], h: [14, 40] },
    desc: "긴 직사각형 하나를 접어 만드는 대바늘 가방", level: "보통", time: "일주일", method: "긴 판 → 접어 옆선 → 남긴 코로 끈 → 메리야스 잇기" },
  { id: "knitpouch", name: "대바늘 납작 파우치", group: "작은 가방", kind: "base-body", shapes: ["rect"], defaults: { shape: "rect", a: 20, b: 1, h: 20, handle: "none" }, range: { a: [12, 30], h: [12, 30] },
    desc: "둘레로 떠서 입구를 끈으로 조이는 납작 파우치", level: "쉬움", time: "주말 이틀", method: "둘레 뜨기 → 접는 선 → 끈 통로 → 바닥 잇기 → 끈" },
  { id: "knittop", name: "위에서부터 뜨는 니트 탑", group: "옷", kind: "base-body", shapes: ["circle"], defaults: { shape: "circle", a: 30, h: 52, handle: "none" }, range: { h: [36, 70] },
    desc: "뒤판 어깨에서 시작해 위에서부터 뜨는 니트 탑", level: "보통", time: "한 달", method: "뒤판 → 앞판 어깨 줍기 → 원통 몸통 → 소매 줍기" },
  { id: "tray", name: "트레이", group: "소품", kind: "base-body", shapes: ["rect"], defaults: { shape: "rect", a: 24, b: 16, h: 4, handle: "none" }, range: { a: [10, 40], b: [8, 30], h: [2, 10] },
    desc: "꺾임선과 볼록 테두리로 모양이 잡히는 트레이", level: "보통", time: "한나절", method: "매직링 네모 바닥 → 꺾임선 → 낮은 옆면 → 볼록 테두리" },
  { id: "bonnet", name: "보닛", group: "모자", kind: "base-body", shapes: ["circle"], defaults: { shape: "circle", a: 18, h: 10, handle: "none", circ: 56 }, range: { circ: [44, 64] },
    desc: "뒤통수를 감싸고 턱끈으로 묶는 모자", level: "보통", time: "주말 하루", method: "정수리(원형) → 왕복뜨기 → 턱끈" },
  // ---- 옷 ----
  { id: "bustier", name: "모티프 뷔스티에", group: "옷", kind: "base-body", shapes: ["circle"], defaults: { shape: "circle", a: 27, h: 14, handle: "none" }, range: { h: [8, 24] },
    desc: "모티프 띠에 삼각 컵을 올린 상의", level: "보통", time: "일주일", method: "모티프 띠 → 컵 → 어깨끈" },
  { id: "halter", name: "그물 홀터 탑", group: "옷", kind: "base-body", shapes: ["circle"], defaults: { shape: "circle", a: 27, h: 30, handle: "none" }, range: { h: [18, 50] },
    desc: "그물을 둘레로 떠서 앞을 V로 모은 상의", level: "보통", time: "일주일", method: "그물 둘레 → 앞 V → 목끈" },
];

/** Handle lengths offered for bags (cm): carried in the hand, on the shoulder, across the body. */
export const HANDLE_PRESETS: [string, number][] = [["토트", 50], ["숄더", 70], ["크로스", 120]];

export const ITEM: Record<ItemId, Item> = Object.fromEntries(ITEMS.map(i => [i.id, i])) as Record<ItemId, Item>;
export const ENGINE: Record<ItemKind, ObjectKind> = { "flat-round": "coaster", "base-body": "bag", "flat-rows": "rows", tube: "tube" };

/** A new, empty draft (the mini bag with its tote handle): 새 도안 만들기, or leaving without saving. */
export const freshDraft = (): Draft => ({ ...DEFAULT_DRAFT, item: "minibag", handleCm: ITEM.minibag.defaults.handleCm ?? null });

/** Old saved works have no item: a bag was the mini bag, a coaster the coaster. */
export const itemIdOf = (p: { item?: string; object: ObjectKind }): ItemId =>
  p.item && p.item in ITEM ? (p.item as ItemId) : p.object === "bag" ? "minibag" : "coaster";

/** The input fields of an item for a bottom shape, with their labels and ranges. `flat`: a piece with no bottom
 *  depth (Draft.gusset "flat") - it has no 바닥 세로 to set (Kim: 납작이면 숨겨) */
export function fieldsFor(item: Item, shape: Shape, flat = false): Field[] {
  const f = (key: FieldKey, label: string): Field => ({ key, label, min: LEN_RANGE[0], max: LEN_RANGE[1] });
  if (item.id === "kerchief") return [f("circ", "머리 둘레 (cm)")];
  switch (item.kind) {
    case "flat-rows": return [f("a", "폭 (cm)"), f("b", "길이 (cm)")];
    case "tube": return [f("a", "둘레 (cm)"), f("h", item.id === "headband" ? "폭 (cm)" : "높이 (cm)")];
    case "flat-round":
      if (shape === "circle") return [f("a", "지름 (cm)")];
      if (item.square) return [f("a", "한 변 (cm)")];
      return [f("a", "가로 (cm)"), f("b", "세로 (cm)")];
    case "base-body":
      if (item.id === "beanie") return [f("circ", "머리 둘레 (cm)"), f("depth", "깊이 (cm)")];
      // 모자 기본형 (lib/wear): counted from the head's round
      if (item.group === "모자") return [f("circ", "머리 둘레 (cm)"), ...(item.id === "buckethat" ? [f("h", "옆 높이 (cm)")] : [])];
      return [...(shape === "circle" ? [f("a", "바닥 지름 (cm)")] : [f("a", "바닥 가로 (cm)"), ...(flat ? [] : [f("b", "바닥 세로 (cm)")])]), f("h", "높이 (cm)")];
  }
}

/** Engine dimensions from the item's inputs. */
export function engineDims(item: Item, v: { shape: Shape; a: number; b: number; h: number; circ?: number; depth?: number }) {
  if (item.id === "beanie") {
    const circ = v.circ ?? 56, depth = v.depth ?? 20, a = Math.round((circ / Math.PI) * 0.95 * 10) / 10;
    return { shape: "circle" as Shape, a, b: a, h: Math.max(2, Math.round((depth - a / 2) * 10) / 10) };
  }
  if (item.kind === "flat-round" && item.square && v.shape === "rect") return { shape: v.shape, a: v.a, b: v.a, h: v.h };
  return { shape: v.shape, a: v.a, b: v.b, h: v.h };
}
