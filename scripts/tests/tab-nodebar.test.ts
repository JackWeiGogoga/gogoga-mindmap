import assert from "node:assert/strict";
import test from "node:test";
import { readTabNodebarState, resolveTabNodebar, withTabState, writeTabNodebarState } from "../../src/tab-nodebar";

test("resolveTabNodebar：未单独设置时回退全局默认，显式设置优先", () => {
  assert.equal(resolveTabNodebar(null, true), true);
  assert.equal(resolveTabNodebar(null, false), false);
  assert.equal(resolveTabNodebar(true, false), true);
  assert.equal(resolveTabNodebar(false, true), false);
  assert.equal(resolveTabNodebar(true, true), true);
  assert.equal(resolveTabNodebar(false, false), false);
});

test("readTabNodebarState：仅接受 boolean，其余保持当前值", () => {
  assert.equal(readTabNodebarState({ nodebar: true }, null), true);
  assert.equal(readTabNodebarState({ nodebar: false }, true), false);
  assert.equal(readTabNodebarState({ nodebar: undefined }, true), true);
  assert.equal(readTabNodebarState({ nodebar: null }, false), false);
  assert.equal(readTabNodebarState({ nodebar: "true" }, null), null);
  assert.equal(readTabNodebarState({ nodebar: 1 }, false), false);
  assert.equal(readTabNodebarState({}, true), true);
  assert.equal(readTabNodebarState(null, null), null);
});

test("writeTabNodebarState：仅在非 null 时写入 nodebar", () => {
  const empty = writeTabNodebarState({ file: "a.md" }, null);
  assert.deepEqual(empty, { file: "a.md" });
  assert.equal("nodebar" in empty, false);

  assert.deepEqual(writeTabNodebarState({ file: "a.md" }, true), { file: "a.md", nodebar: true });
  assert.deepEqual(writeTabNodebarState({ file: "a.md" }, false), { file: "a.md", nodebar: false });
});

test("withTabState：仅拷贝显式 boolean 的 follow / nodebar，且不修改原对象", () => {
  const base: Record<string, unknown> = { file: "a.md" };
  assert.deepEqual(withTabState(base, { follow: null, nodebar: null }), { file: "a.md" });
  assert.deepEqual(withTabState(base, { follow: true, nodebar: null }), { file: "a.md", follow: true });
  assert.deepEqual(withTabState(base, { follow: null, nodebar: false }), { file: "a.md", nodebar: false });
  assert.deepEqual(withTabState(base, { follow: false, nodebar: true }), { file: "a.md", follow: false, nodebar: true });
  assert.deepEqual(base, { file: "a.md" });
});
