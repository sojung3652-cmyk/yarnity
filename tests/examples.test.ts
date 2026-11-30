import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { checkExample, copyOf, exampleFileName, EXAMPLE_ID, exampleJson, knittingOf, pictureOf, readExample, toExample } from "@/lib/examples";
import { examplesIn, loadExamples } from "@/lib/examplesServer";
import { plan, withHandleStyle } from "@/lib/pattern";
import { DEFAULT_DRAFT, type Project } from "@/lib/types";

const work: Project = {
  ...DEFAULT_DRAFT, id: "pAb12", name: "딸기 가방", created: 1000, updatedAt: 2000, current: 7, measuredH: 0.7, measuredW: 0.6, status: "done", pausedAt: 5,
  memo: "비밀 메모", shop: "동네 실집", lot: "L-99", editOf: "pAb12", tryMat: "면", coverAuto: true, cover: "a_02", color: "#D88898", colorNo: "12", mySt10: 20, myRows10: 22,
  moreColors: [{ hex: "#ffffff", name: "흰색", lot: "L-77" }],
};

describe("예시 도안으로 내보내기", () => {
  it("leaves out what is the maker's own", () => {
    const j = exampleJson(work);
    for (const s of ["비밀 메모", "동네 실집", "L-99", "L-77", "tryMat", "editOf"]) expect(j).not.toContain(s);
    const e = toExample(work);
    expect([e.current, e.measuredH, e.measuredW, e.status]).toEqual([0, null, null, "knitting"]);
  });
  it("keeps the pattern: the same rows as the work before it was measured", () => {
    const e = JSON.parse(exampleJson(work)) as Project;
    expect([e.name, e.cover, e.color, e.colorNo, e.mySt10, e.moreColors?.[0].name]).toEqual(["딸기 가방", "a_02", "#D88898", "12", 20, "흰색"]);
    const rows = (p: Project) => plan(withHandleStyle(p)).rows.map(r => [r.label, r.n, r.how]);
    expect(rows(e)).toEqual(rows({ ...work, measuredH: null, measuredW: null }));
  });
  it("does not change the work itself", () => { const before = JSON.stringify(work); toExample(work); expect(JSON.stringify(work)).toBe(before); });
  it("names its file so it can be an address", () => {
    expect(exampleFileName(work)).toBe("minibag-pab12.json");
    expect(exampleFileName({ ...work, id: "딸기_1" }).replace(".json", "")).toMatch(EXAMPLE_ID);
  });
});

describe("내 도안으로 복사", () => {
  it("is a work of its own, not started", () => {
    const ex = readExample("strawberry-bag", toExample(work)), c = copyOf(ex.work, ex.id, 5000);
    expect(ex.work.id).toBe("ex-strawberry-bag");
    expect(c.id).toBe("p" + (5000).toString(36));
    expect([c.name, c.current, c.status, c.created, c.updatedAt]).toEqual(["딸기 가방", 0, "knitting", 5000, 5000]);
    expect(c.fromExample).toBe("strawberry-bag"); expect(toExample(c).fromExample).toBeUndefined();
    c.moreColors![0].name = "x"; expect(ex.work.moreColors![0].name).toBe("흰색");
  });
});

describe("뜨기 시작", () => {
  const ex = readExample("strawberry-bag", toExample(work)), c = copyOf(ex.work, ex.id, 5000);
  it("goes on with the copy that is not finished, and no other work", () => {
    expect(knittingOf([work], "strawberry-bag")).toBeNull();
    expect(knittingOf([work, { ...c, id: "new" }, c], "strawberry-bag")?.id).toBe("new");
    expect(knittingOf([{ ...c, status: "paused" }], "strawberry-bag")?.id).toBe(c.id);
    expect(knittingOf([{ ...c, status: "done" }], "strawberry-bag")).toBeNull();
    expect(knittingOf([c], "cream-bag")).toBeNull();
  });
});

describe("checkExample", () => {
  const bad = (patch: object) => checkExample({ ...toExample(work), ...patch });
  it("takes an exported work, older ones without an item too", () => { expect(bad({})).toBeNull(); expect(bad({ item: undefined })).toBeNull(); });
  it.each([[{ name: " " }, "이름"], [{ item: "rocket" }, "rocket"], [{ object: "hat" }, "object"], [{ a: "15" }, "크기"], [{ hook: undefined }, "hook"], [{ created: undefined }, "만든 날"]])("%j", (patch, word) => expect(bad(patch)).toContain(word));
  it("refuses what is not one pattern", () => { for (const v of [null, [], "x", 3]) expect(checkExample(v)).toBeTruthy(); });
});

describe("the files", () => {
  let d: string, ph: string;
  beforeEach(() => { d = mkdtempSync(path.join(os.tmpdir(), "ex-")); ph = mkdtempSync(path.join(os.tmpdir(), "ph-")); });
  afterEach(() => { rmSync(d, { recursive: true, force: true }); rmSync(ph, { recursive: true, force: true }); });
  const put = (f: string, s = exampleJson(work)) => writeFileSync(path.join(d, f), s);
  it("reads them with the photo of the same name, the newest first", () => {
    put("a-bag.json", "﻿" + exampleJson(work)); put("b-bag.json", exampleJson({ ...work, created: 9000 })); put("README.md", "x");
    writeFileSync(path.join(ph, "a-bag.JPG"), "x"); writeFileSync(path.join(ph, ".gitkeep"), "");
    expect(examplesIn(d, ph).map(e => [e.id, e.photo])).toEqual([["b-bag", undefined], ["a-bag", "/patterns/a-bag.JPG"]]);
  });
  it("takes the 3D picture too, the photo first", () => {
    const d3 = path.join(ph, "3d"); mkdirSync(d3); put("a-bag.json"); put("b-bag.json");
    writeFileSync(path.join(d3, "a-bag.jpg"), "x"); writeFileSync(path.join(d3, "b-bag.jpg"), "x"); writeFileSync(path.join(ph, "b-bag.png"), "x");
    const by = Object.fromEntries(examplesIn(d, ph).map(e => [e.id, pictureOf(e)]));
    expect(by).toEqual({ "a-bag": "/patterns/3d/a-bag.jpg", "b-bag": "/patterns/b-bag.png" });
  });
  it("never shows what a file should not have had", () => { put("raw.json", JSON.stringify(work)); expect(examplesIn(d, ph)[0].work.memo).toBeUndefined(); });
  it("stops with the file's name", () => {
    put("딸기.json"); expect(() => examplesIn(d, ph)).toThrow(/딸기\.json.*영문/); rmSync(path.join(d, "딸기.json"));
    put("half.json", "{"); expect(() => examplesIn(d, ph)).toThrow(/half\.json.*JSON/); rmSync(path.join(d, "half.json"));
    put("ok.json"); writeFileSync(path.join(ph, "ok.heic"), "x"); expect(() => examplesIn(d, ph)).toThrow(/ok\.heic.*HEIC/); rmSync(path.join(ph, "ok.heic"));
    writeFileSync(path.join(ph, "ok.png"), Buffer.alloc(1024 * 1024 + 1)); expect(() => examplesIn(d, ph)).toThrow(/ok\.png.*1MB/);
  });
  it("is empty without the folders", () => expect(examplesIn(path.join(d, "no"), path.join(ph, "no"))).toEqual([]));
  it("the ones in the repository all read", () => expect(Array.isArray(loadExamples())).toBe(true));
});
