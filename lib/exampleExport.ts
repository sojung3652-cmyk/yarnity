// 예시 도안으로 내보내기 (Kim): the pattern as one JSON file, for data/example-patterns. `npm run dev` only, and not on
// phones. With its 3D picture, when one is kept (lib/shots), for public/patterns/3d. The menu items test process.env.NODE_ENV themselves: it is a constant in a build, so they and their words
// drop out of the deployed site.
import { exampleFileName, exampleJson } from "./examples";
import { shots } from "./shots";
import type { Project } from "./types";

export function exportExample(p: Project) {
  const give = (href: string, name: string) => { const a = document.createElement("a"); a.href = href; a.download = name; a.click(); };
  const url = URL.createObjectURL(new Blob([exampleJson(p)], { type: "application/json" })), name = exampleFileName(p), shot = shots.get(p.id, p.updatedAt ?? 0);
  give(url, name);
  if (shot) setTimeout(() => give(shot, name.replace(/\.json$/, ".jpg")), 400);
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
