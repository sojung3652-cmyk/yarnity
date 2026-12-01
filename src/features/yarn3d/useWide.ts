"use client";
// Is the screen wide enough for the 3D work screen's three columns (the width it opens at on the web: NewBook canMake)?
import { useSyncExternalStore } from "react";

export const WIDE_QUERY = "(min-width: 901px)";
const subscribe = (cb: () => void) => { const mq = matchMedia(WIDE_QUERY); mq.addEventListener("change", cb); return () => mq.removeEventListener("change", cb); };
export const useWide = () => useSyncExternalStore(subscribe, () => matchMedia(WIDE_QUERY).matches, () => false);
