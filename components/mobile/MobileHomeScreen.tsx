"use client";
// ② The phone's home (its medallion and glinting logo are the opening's scene, drawn over the slots - Kim: one home).
// Kim (11/29, 시안 C): the bluebird in its lace frame, large in the middle; the gold Yarnity under it (the gold rule
// under it went: Kim, 차라리 없애라); then words only (no boxes): CONTINUE - the work on the hook · n단, 이어 뜨기 ->
// its 따라 뜨기, a thin progress line. 새 도안 만들기 left the home (Kim, 11/29: 굳이 없어도 될 듯 - 도안집's + 새 도안
// makes one); no work going: the medallion, the logo and the rule alone. Everything else is in the tab bar (PhoneTabBar).
import { useRouter } from "next/navigation";
import { useEffect, useMemo } from "react";
import { useApp } from "@/components/AppProvider";
import { GoldDefs, whereOf } from "@/components/BookCover";
import { statusOf } from "@/lib/status";
import "./mine-mobile.css";
import "./phone-home.css";

export function MobileHomeScreen() {
  const { ready, projects, setActive } = useApp(), router = useRouter();
  // 이어서 뜨기 (Kim): the work on the hook - the most recently knitted one that is going - straight to 따라 뜨기;
  // shown only while one is going
  const hook = useMemo(() => [...projects].filter(p => statusOf(p) === "knitting" && (p.current || 0) > 0)
    .sort((a, b) => (b.updatedAt ?? b.created) - (a.updatedAt ?? a.created))[0] ?? null, [projects]);
  const w = hook ? whereOf(hook) : null;
  const resume = () => { if (!hook) return; setActive(hook.id); router.push("/track"); };
  // the opening's card rise (body.m-intro-cards, PhoneOpening) stays on while this home is shown: taking it off
  // there would hand the cards back their own arrival animation, which then plays a second time (the flash)
  useEffect(() => () => document.body.classList.remove("m-intro-cards"), []);

  return (
    <main id="view-m-home" className={"mf mfh" + (ready && hook ? " has-resume" : "")}>
      <GoldDefs />
      {/* the knitted bird in its lace oval on top, the gold-thread Yarnity under it (Kim swapped them): a picture
          only (no words, not a button) */}
      {/* slots only (Kim: one home): the opening's scene draws the medallion and the glinting logo over them
          (MobileSplash -> PhoneOpening mode "home"); they keep the room and the name */}
      <div className="mfh-lace" aria-hidden="true" />
      <header className="mfh-brand">
        <h1 className="mfh-logo"><span className="sr">Yarnity</span><span className="mfh-foil mfh-slot" aria-hidden="true" /></h1>
      </header>

      {/* Kim (11/29, 시안 C): under the logo a gold rule with one small diamond, then two lines of words only - no
          boxes, borders or fills; the menu buttons left for the tab bar at the bottom (PhoneTabBar) */}
      <div className="mfh-actions mfh-lines">
        {/* only while a work is going (Kim); in the middle of the room under the logo, centred (Kim, 11/29: 로고와 너무
            가까워 - 중앙에) */}
        {ready && hook && w && (
          <button type="button" className="mfh-line mfh-cont" onClick={resume} aria-label={`이어 뜨기: ${hook.name || "이름 없는 작품"}, ${w.cur}단까지 떴습니다`}>
            <small lang="en">CONTINUE</small>
            <b>{hook.name || "이름 없는 작품"} · {w.cur}단</b>
            <span className="mfh-prog" aria-hidden="true"><i style={{ width: `${Math.round(Math.min(1, Math.max(0, w.pct)) * 100)}%` }} /></span>
            <em>이어 뜨기 →</em>
          </button>
        )}
      </div>
    </main>
  );
}
