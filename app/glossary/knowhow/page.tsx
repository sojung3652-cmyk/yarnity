"use client";
// 뜨개 사전 · 뜨개 상식 (components/dictionary). It was the dictionary's first screen; 용어집 is now (Kim, 11/29: 핸드북
// 처음 들어가면 용어집이 맨 먼저), so 뜨개 상식 has its own address.
import { KnowhowScreen } from "@/components/dictionary/Dictionary";
import { useMobile } from "@/components/mobile/useMobile";

export default function KnowhowPage() {
  const m = useMobile();
  if (m === null) return null;
  return <KnowhowScreen />;
}
