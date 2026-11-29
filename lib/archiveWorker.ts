// 내 작업 보관's heavy work off the page (Kim: 렉만 없게): making the .yarn file and reading one back are a JSON of
// tens of MB with every picture and PDF in base64 - done on the page they froze it for 0.2-0.6s (measured: 30
// photos + an 8MB PDF -> save 578ms, read 184ms, decode 321ms). A Web Worker does them instead: the file is put
// together as Blob parts (no one giant JSON.stringify), and a read file is parsed, checked and its pictures
// decoded to Blobs there. Still all in this browser: the worker is made from the text below, nothing is fetched.
// The checks here must match lib/archive.ts readArchiveHere (the fallback when no worker can be made).
const SRC = String.raw`
"use strict";
const isStr = v => typeof v === "string";
const isData = v => isStr(v) && v.startsWith("data:");
const isObj = v => v && typeof v === "object" && !Array.isArray(v);
function fromDataUrl(d) {
  const i = d.indexOf(","); if (i < 0) throw new Error("data URL");
  const head = d.slice(5, i), b64 = head.endsWith(";base64"), type = (b64 ? head.slice(0, -7) : head) || "application/octet-stream";
  const body = d.slice(i + 1);
  if (!b64) return new Blob([decodeURIComponent(body)], { type });
  const s = atob(body), u = new Uint8Array(s.length);
  for (let k = 0; k < s.length; k++) u[k] = s.charCodeAt(k);
  return new Blob([u], { type });
}
function check(a, max) {
  if (!isObj(a) || a.app !== "yarnity") return false;
  if (a.version !== undefined && (typeof a.version !== "number" || a.version > max)) return false;
  if (!isObj(a.local) || !Array.isArray(a.photos)) return false;
  for (const [k, v] of Object.entries(a.local)) if (!k.startsWith("iyarn.") || !isStr(v)) return false;
  let works = [];
  if (a.local["iyarn.projects"] !== undefined) { try { works = JSON.parse(a.local["iyarn.projects"]); } catch { return false; } }
  if (!Array.isArray(works) || !works.every(w => w && typeof w === "object" && isStr(w.id))) return false;
  if (!a.photos.every(p => p && isStr(p.id) && isStr(p.projectId) && typeof p.at === "number" && isData(p.data))) return false;
  if (a.imported !== undefined && (!Array.isArray(a.imported) || !a.imported.every(p => p && isStr(p.id) && isData(p.coverBlob)
    && (p.pages === undefined || (Array.isArray(p.pages) && p.pages.every(isData))) && (p.pdf === undefined || isData(p.pdf))))) return false;
  return true;
}
const fr = () => new FileReaderSync();
const data = b => fr().readAsDataURL(b);
self.onmessage = async e => {
  const m = e.data;
  try {
    if (m.op === "read") {
      let a;
      try { a = JSON.parse(await m.file.text()); } catch { postMessage({ ok: false, why: "bad" }); return; }
      if (!check(a, m.max)) { postMessage({ ok: false, why: "bad" }); return; }
      let photos, imported;
      try {
        photos = a.photos.map(p => ({ id: p.id, projectId: p.projectId, at: p.at, blob: fromDataUrl(p.data) }));
        imported = (a.imported || []).map(p => ({ ...p, coverBlob: fromDataUrl(p.coverBlob),
          pages: p.pages ? p.pages.map(fromDataUrl) : undefined, pdf: p.pdf ? fromDataUrl(p.pdf) : undefined }));
      } catch { postMessage({ ok: false, why: "broken" }); return; }
      postMessage({ ok: true, loaded: { version: a.version ?? 1, at: a.at ?? 0, withPdf: a.withPdf, local: a.local, photos, imported } });
    } else if (m.op === "make") {
      // version first (Kim: 맨 위에 version 값); data URLs hold no quote or backslash, so they go in as they are
      const parts = ['{"version":' + m.version + ',"app":"yarnity","kind":"archive","at":' + m.at + ',"parts":["local","photos","imported"],"withPdf":' + m.withPdf
        + ',"local":' + JSON.stringify(m.local) + ',"photos":['];
      m.photos.forEach((p, i) => { parts.push((i ? "," : "") + '{"id":' + JSON.stringify(p.id) + ',"projectId":' + JSON.stringify(p.projectId) + ',"at":' + p.at + ',"data":"', data(p.blob), '"}'); });
      parts.push('],"imported":[');
      m.imported.forEach((p, i) => {
        const { coverBlob, pages, pdf, ...rest } = p;
        const s = JSON.stringify(rest);
        parts.push((i ? "," : "") + s.slice(0, -1) + (s.length > 2 ? "," : "") + '"coverBlob":"', data(coverBlob), '"');
        if (pages) { parts.push(',"pages":['); pages.forEach((b, j) => parts.push((j ? "," : "") + '"', data(b), '"')); parts.push("]"); }
        if (pdf && m.withPdf) parts.push(',"pdf":"', data(pdf), '"');
        parts.push("}");
      });
      parts.push("]}");
      postMessage({ ok: true, blob: new Blob(parts, { type: "application/json" }) });
    }
  } catch (err) { postMessage({ ok: false, why: "error", msg: String(err) }); }
};
`;

/** Run one job in a fresh worker; null when no worker can be made here (the caller then does it on the page). */
export function inWorker<T>(msg: unknown): Promise<T> | null {
  let w: Worker, url: string;
  try {
    if (typeof Worker === "undefined") return null;
    url = URL.createObjectURL(new Blob([SRC], { type: "text/javascript" }));
    w = new Worker(url);
  } catch { return null; }
  return new Promise<T>((res, rej) => {
    const end = () => { w.terminate(); URL.revokeObjectURL(url); };
    w.onmessage = e => { end(); res(e.data as T); };
    w.onerror = e => { end(); rej(new Error(e.message || "worker")); };
    w.postMessage(msg);
  });
}
