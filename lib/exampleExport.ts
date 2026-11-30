// 예시 도안으로 내보내기 (Kim): the pattern as one JSON file, for data/example-patterns. `npm run dev` only, and not on
// phones. The menu items test process.env.NODE_ENV themselves: it is a constant in a build, so they and their words
// drop out of the deployed site.
import { exampleFileName, exampleJson } from "./examples";
import type { Project } from "./types";

export function exportExample(p: Project) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([exampleJson(p)], { type: "application/json" }));
  a.download = exampleFileName(p); a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}
