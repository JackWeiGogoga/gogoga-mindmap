import assert from "node:assert/strict";
import { test } from "node:test";
import { tablePan } from "../../src/table-pan";

const box = (left: number, top: number, right: number, bottom: number) => ({ left, top, right, bottom });
const host = box(100, 50, 600, 450);
const bar = { edge: "bottom" as const, rect: box(200, 380, 580, 420) };

test("贴着安全边界的完整格不动，四向越界只移超出部分", () => {
  assert.deepEqual(tablePan(box(108, 58, 592, 372), host, 30, null, bar), { dx: 0, dy: 0 });
  assert.deepEqual(tablePan(box(100, 51, 140, 71), host, 30, null), { dx: 8, dy: 7 });
  assert.deepEqual(tablePan(box(560, 400, 593.5, 415), host, 30, null), { dx: -1.5, dy: -3 });
});

test("状态栏、底部工具栏、软键盘按遮挡最深处避让，不叠加", () => {
  const cell = box(250, 400, 350, 430);
  assert.equal(tablePan(cell, host, 30, null, bar).dy, -58);
  assert.equal(tablePan(cell, host, 80, null, bar).dy, -68);
  assert.equal(tablePan(cell, host, 30, 350, bar).dy, -88);
});

test("超大格对齐起点，再聚焦不动", () => {
  assert.deepEqual(tablePan(box(130, 65, 800, 650), host, 0, null), { dx: -22, dy: -7 });
  assert.deepEqual(tablePan(box(108, 58, 778, 643), host, 0, null), { dx: 0, dy: 0 });
});
