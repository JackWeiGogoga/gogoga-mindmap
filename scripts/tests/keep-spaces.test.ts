/** 备注渲染后保留连续空格（zhiqiang 12-09）：只切出两个以上的空格，文字拼回去不变 */
import assert from "node:assert/strict";
import test from "node:test";
import { splitSpaceRuns } from "../../src/keep-spaces";

test("没有连续空格：不动", () => {
  assert.equal(splitSpaceRuns("空格 渲染"), null);
  assert.equal(splitSpaceRuns(""), null);
});

test("连续空格切成单独一段，拼回去和原文一样", () => {
  const parts = splitSpaceRuns("空格   渲染又不一致了  ")!;
  assert.deepEqual(parts, [
    { text: "空格", run: false },
    { text: "   ", run: true },
    { text: "渲染又不一致了", run: false },
    { text: "  ", run: true },
  ]);
  assert.equal(parts.map((p) => p.text).join(""), "空格   渲染又不一致了  ");
  assert.deepEqual(splitSpaceRuns("  开头"), [{ text: "  ", run: true }, { text: "开头", run: false }]);
});
