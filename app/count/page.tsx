"use client";
// 단 세기 (Kim, 11/29): components/counter/QuickCounter - a screen of its own on phones (opened from 나의 도안집);
// its 닫기 goes back there. The web opens it as a window over 나의 도안집 (CounterHost).
import { useRouter } from "next/navigation";
import { QuickCounter } from "@/components/counter/QuickCounter";

export default function CountPage() {
  const router = useRouter();
  return <QuickCounter onClose={() => router.push("/my")} />;
}
