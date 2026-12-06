import { test } from "node:test";
import assert from "node:assert/strict";
import { pickFollowTarget } from "../../src/follow-core";

const m = (id: string, win: string, file: string | null, activeTime: number, pinned = false, follow = true) => ({ id, win, file, activeTime, pinned, follow });

test("两个窗口各有脑图：只换同一个窗口里的", () => {
  const maps = [m("A", "main", "a.md", 10), m("B", "pop", "b.md", 20)];
  assert.equal(pickFollowTarget(maps, "main", "c.md")?.id, "A");
  assert.equal(pickFollowTarget(maps, "pop", "c.md")?.id, "B");
});

test("同一个窗口里已经显示着这篇：不换（别的窗口显示着不算）", () => {
  const maps = [m("A", "main", "c.md", 10), m("B", "pop", "b.md", 20)];
  assert.equal(pickFollowTarget(maps, "main", "c.md"), null);
  assert.equal(pickFollowTarget(maps, "pop", "c.md")?.id, "B");
});

test("这个窗口里没有脑图：跟别的窗口里的（脑图单独放在第二块屏幕）", () => {
  const maps = [m("B", "pop", "b.md", 20)];
  assert.equal(pickFollowTarget(maps, "main", "c.md")?.id, "B");
});

test("钉住的不换；挑最近用过的", () => {
  const maps = [m("A", "main", "a.md", 30, true), m("B", "main", "b.md", 10), m("C", "main", "x.md", 20)];
  assert.equal(pickFollowTarget(maps, "main", "c.md")?.id, "C");
  assert.equal(pickFollowTarget([m("A", "main", "a.md", 30, true)], "main", "c.md"), null);
});

test("每个标签页单独开关（#56）：只换开着跟随的", () => {
  const maps = [m("A", "main", "a.md", 30, false, false), m("B", "main", "b.md", 10, false, true)];
  assert.equal(pickFollowTarget(maps, "main", "c.md")?.id, "B", "最近用过的 A 关了跟随，换 B");
  assert.equal(pickFollowTarget([m("A", "main", "a.md", 30, false, false)], "main", "c.md"), null, "都关了就不换");
});

test("同一个窗口里有脑图、只是没开跟随：不去换别的窗口里的", () => {
  const maps = [m("A", "main", "a.md", 30, false, false), m("B", "pop", "b.md", 10, false, true)];
  assert.equal(pickFollowTarget(maps, "main", "c.md"), null);
  assert.equal(pickFollowTarget([m("B", "pop", "b.md", 10, false, true)], "main", "c.md")?.id, "B", "这个窗口没脑图时照旧跟别的窗口");
});
