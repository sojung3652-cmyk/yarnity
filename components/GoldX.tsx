"use client";
// The close mark (Kim, 11/29: 이것들 그냥 평범한 X로): a plain thin X in the warm grey ink - it was a gold-leaf X with
// light and dark edges. Kept under its old name so every close button changes with it; the line stays 1.2px and the mark 16px, whatever box it sits in (Kim: 너무 크고 굵지 않게).
export function GoldX() {
  return (
    <svg className="gold-x" viewBox="0 0 20 20" aria-hidden="true">
      <path d="M5 5 15 15M15 5 5 15" stroke="#7A7068" strokeWidth="1.2" strokeLinecap="round" fill="none" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
