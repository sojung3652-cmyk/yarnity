"use client";
// 예시 도안 · 뜨기 시작 (Kim, 11/30): an example itself is never knitted - the first press puts a copy among the reader's
// own works and goes to 따라 뜨기; pressed again, the copy being knitted goes on (no second one).
import { useRouter } from "next/navigation";
import { useApp } from "@/components/AppProvider";
import { whereOf } from "@/components/BookCover";
import { copyOf, knittingOf, type Example } from "@/lib/examples";
import { statusOf } from "@/lib/status";

export function useExample(e: Example | null | undefined) {
  const { projects, addProject, setActive, updateProject } = useApp(), router = useRouter();
  const own = e ? knittingOf(projects, e.id) : null, w = own ? whereOf(own) : null;
  return {
    startText: w?.started ? `이어서 뜨기 · ${w.next}부터 →` : "뜨기 시작 →",
    start() {
      if (!e) return;
      if (own) { setActive(own.id); if (statusOf(own) === "paused") updateProject(own.id, { status: "knitting", pausedAt: null }); }
      else addProject(copyOf(e.work, e.id)); // (it becomes the active work)
      router.push("/track");
    },
    /** 내 도안으로 복사: the new work */
    copy() { const c = copyOf(e!.work, e!.id); addProject(c); return c; },
  };
}
