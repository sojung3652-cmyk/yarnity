"use client";
// My Page comes at once (Kim, 12/1: My Page 들어갈 때 로딩이 너무 길다): while the reader rests on another page, what it needs
// is fetched - the routes, My Page's own code, the 가져온 도안 the shelf waits for, and the pictures and letters the change of
// page is held for (React keeps the page left on the screen until they are there). Not while the opening plays, and in the
// browser's idle moments; once per page load. (The NavBar's places are buttons, not links: nothing was fetched until one
// was pressed, and then the code, and then the store was opened.)
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import { useApp } from "@/components/AppProvider";
import { coverOf, coverSrc } from "@/lib/covers";
import { openingOver } from "@/lib/openingOver";

let done = false;
const held: HTMLImageElement[] = []; // kept, so the page finds them at hand and does not ask for them again
// what My Page's frame is drawn with, and its words (the Korean letters come in many small files, by the letters used)
const PICS = ["/brand/avatar_bird.webp", "/brand/avatar_lace.webp", "/brand/label_title.webp", "/brand/tri_gold.webp"];
const WORDS = "나의 도안집 갤러리 위시 보관함 프로필 설정 내 작업 보관 닉네임 정하기 가장 최근에 뜬 작품 도안 보기 이어서 뜨기 시작 → 전체 내 도안 가져온 도안 뜨는 중 완성 만든 이름순 선택 찾기 새 만들기 가져오기 예시 아직 전 다음 단 코 미니 손가방 파우치 목도리 실 바늘 호 보통 가는 굵은 0123456789 / · () .mm";
const idle = (f: () => void) => { if (typeof window.requestIdleCallback === "function") window.requestIdleCallback(f, { timeout: 3000 }); else setTimeout(f, 200); }; // (Safari has no idle callback)

export function useAhead(on: boolean) {
  const { projects } = useApp(), router = useRouter(), path = usePathname(), over = useSyncExternalStore(openingOver.subscribe, openingOver.get, () => false);
  const ready = on && (path !== "/" || over);
  useEffect(() => {
    if (!ready || done) return;
    const t = window.setTimeout(() => {
      done = true;
      idle(() => {
        for (const u of ["/my", "/glossary", "/about"]) router.prefetch(u);
        idle(() => { import("@/components/my/MyHome").catch(() => {}); });
        idle(() => {
          const covers = [...new Set(projects.slice(0, 14).map(p => coverOf(p.cover)?.id).filter(Boolean) as string[])].map(coverSrc);
          [...PICS, ...covers].forEach(u => { const i = new Image(); i.decoding = "async"; i.src = u; held.push(i); });
          const text = WORDS + projects.slice(0, 14).map(p => p.name).join("");
          for (const w of [400, 500, 700]) document.fonts?.load(`${w} 14px "Noto Serif KR"`, text).catch(() => {});
        });
        idle(() => { import("@/lib/imported").then(m => m.readImported()).catch(() => {}); });
      });
    }, 1000);
    return () => window.clearTimeout(t);
  }, [ready, router]); // eslint-disable-line react-hooks/exhaustive-deps -- (the works as they are then)
}
