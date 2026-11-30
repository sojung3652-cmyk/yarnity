// 예시 도안's files, read on the server while the site is built (app/my, app/example/[id] - both static; in `npm run dev`
// on every visit). A file that cannot be used stops the build with its name - the site already deployed stays as it is.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { checkExample, EXAMPLE_ID, readExample, type Example } from "./examples";
import type { Project } from "./types";

const PHOTO = /\.(jpe?g|png|webp)$/i, MAX_PHOTO = 1024 * 1024;
const stop = (file: string, why: string): never => { throw new Error(`[예시 도안] ${file}: ${why}`); };
const names = (dir: string) => (existsSync(dir) ? readdirSync(dir, { withFileTypes: true }).filter(f => f.isFile() && !f.name.startsWith(".")).map(f => f.name) : []);

/** photo file names by the pattern they belong to, checked */
export function photosIn(dir: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const f of names(dir)) {
    if (!PHOTO.test(f)) stop(f, "사진은 jpg, png, webp만 쓸 수 있습니다 (HEIC는 jpg로 바꿔 주십시오)");
    if (statSync(path.join(dir, f)).size > MAX_PHOTO) stop(f, "사진이 1MB보다 큽니다. 줄여서 다시 넣어 주십시오");
    const id = f.replace(PHOTO, "");
    if (out.has(id)) stop(f, `같은 이름의 사진이 둘입니다 (${out.get(id)})`);
    out.set(id, f);
  }
  return out;
}

export function examplesIn(dir: string, photoDir: string): Example[] {
  // the photos, and the 3D's own pictures in a folder of theirs (예시 도안으로 내보내기 hands one over too)
  const photos = photosIn(photoDir), shots = photosIn(path.join(photoDir, "3d"));
  return names(dir).filter(f => /\.json$/i.test(f)).map(f => {
    const id = f.replace(/\.json$/i, "");
    if (!EXAMPLE_ID.test(id)) stop(f, "파일 이름은 영문 소문자, 숫자, -만 쓸 수 있습니다");
    let raw: unknown;
    // (a BOM, if an editor left one)
    try { raw = JSON.parse(readFileSync(path.join(dir, f), "utf8").replace(/^﻿/, "")); } catch { stop(f, "JSON을 읽을 수 없습니다"); }
    const wrong = checkExample(raw); if (wrong) stop(f, wrong);
    const photo = photos.get(id), shot = shots.get(id);
    return readExample(id, raw as Project, photo && `/patterns/${photo}`, shot && `/patterns/3d/${shot}`);
  }).sort((a, b) => b.work.created - a.work.created || a.id.localeCompare(b.id));
}

export const loadExamples = () => examplesIn(path.join(process.cwd(), "data", "example-patterns"), path.join(process.cwd(), "public", "patterns"));
