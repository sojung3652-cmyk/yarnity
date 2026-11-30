"use client";
// ② The phone's home (its medallion and glinting logo are the opening's scene, drawn over the slots - Kim: one home).
// Kim (11/29, 시안 C): the bluebird in its lace frame, large in the middle; the gold Yarnity under it. No CONTINUE
// (Kim, 11/30: 이어서 뜨기는 그냥 없애버려): the first screen is these alone, with a small arrow at its foot - About
// is under it, out of sight until it is scrolled to. Everything else is in the tab bar (PhoneTabBar).
import dynamic from "next/dynamic";
import { useEffect, useSyncExternalStore } from "react";
import { openingOver } from "@/lib/openingOver";
import { GoldDefs } from "@/components/BookCover";
import { ScrollHint } from "@/components/home/ScrollHint";
import "./mine-mobile.css";
import "@/components/about/about.css";
import "./phone-home.css";

// (About's looks come with the home, not with its words: scrolled at once, its name stood at the left unstyled - Kim, 11/30)
// About under the home (Kim, 11/30: 탭바 대신 홈 아래쪽에 스크롤링으로): its words come once the opening is over
const AboutHome = dynamic(() => import("@/components/about/About").then(m => m.AboutHome), { ssr: false });

export function MobileHomeScreen() {
  const over = useSyncExternalStore(openingOver.subscribe, openingOver.get, () => false);
  // the opening's card rise (body.m-intro-cards, PhoneOpening) stays on while this home is shown: taking it off
  // there would hand the cards back their own arrival animation, which then plays a second time (the flash)
  useEffect(() => () => document.body.classList.remove("m-intro-cards"), []);

  return (<>
    <main id="view-m-home" className="mf mfh">
      <GoldDefs />
      {/* the knitted bird in its lace oval on top, the gold-thread Yarnity under it (Kim swapped them): a picture
          only (no words, not a button) */}
      {/* slots only (Kim: one home): the opening's scene draws the medallion and the glinting logo over them
          (MobileSplash -> PhoneOpening mode "home"); they keep the room and the name */}
      <div className="mfh-lace" aria-hidden="true" />
      <header className="mfh-brand">
        <h1 className="mfh-logo"><span className="sr">Yarnity</span><span className="mfh-foil mfh-slot" aria-hidden="true" /></h1>
      </header>

      <ScrollHint to="mAbout" />
    </main>
    <section className="ab mfh-about" id="mAbout" aria-labelledby="mAboutT">
      <h2 className="ab-eye" id="mAboutT" lang="en">About Yarnity</h2>
      {over && <AboutHome />}
    </section>
  </>);
}
