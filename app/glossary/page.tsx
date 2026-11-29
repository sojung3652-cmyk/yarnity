"use client";
// 뜨개 사전's first screen: 용어집 (Kim, 11/29: 핸드북 처음 들어가면 용어집이 맨 먼저), inside the dictionary's frame, as
// /glossary/terms shows it. 뜨개 상식 moved to /glossary/knowhow.
import { GlossaryScreen } from "@/components/glossary/Glossary";
import { MyHead } from "@/components/my/MyLayout";
import { useMobile } from "@/components/mobile/useMobile";

export default function GlossaryPage() {
  const m = useMobile();
  if (m === null) return null;
  return <><MyHead title="용어집" /><GlossaryScreen inDict /></>;
}
