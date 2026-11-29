"use client";
// 가져온 도안 · Yarnity 방식으로 보기 (web, Kim: mockup A): components/my/ImportedYarnity.tsx.
import { useParams } from "next/navigation";
import { ImportedYarnity } from "@/components/my/ImportedYarnity";

export default function Page() {
  const { id } = useParams<{ id: string }>();
  return <ImportedYarnity id={id} />;
}
