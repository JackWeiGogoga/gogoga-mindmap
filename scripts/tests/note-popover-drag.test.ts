import assert from "node:assert/strict";
import test from "node:test";
import { anchorOf, cleanAnchor, clampPopover, linkSegment, placeByAnchor, popoverZoom } from "../../src/note-popover-drag";
import { FileStateStore } from "../../src/state";
import type { DataAdapter } from "obsidian";

(globalThis as unknown as { window: typeof globalThis }).window ??= globalThis;

const node = { left: 100, top: 100, width: 80, height: 30 };

test("备注弹窗拖开：记下的位置换回来不变", () => {
  for (const pop of [
    { left: 220, top: 40, width: 300, height: 200 }, // 右上
    { left: -260, top: 300, width: 300, height: 200 }, // 左下
    { left: 120, top: 140, width: 300, height: 200 }, // 正下方（左右有重叠）
    { left: 90, top: 90, width: 300, height: 200 }, // 盖在节点上
  ]) {
    const a = anchorOf(pop, node);
    assert.deepEqual(placeByAnchor(a, node, pop.width, pop.height), { left: pop.left, top: pop.top }, JSON.stringify(pop));
  }
});

test("备注弹窗拖开：按离节点哪条边多远记，放大后节点变大也不压到节点上", () => {
  // 弹窗在节点右边隔 40、下边隔 10
  const a = anchorOf({ left: 220, top: 140, width: 300, height: 200 }, node);
  assert.deepEqual(a, { ax: 1, x: 40, ay: 1, y: 10 });
  const big = { left: 50, top: 80, width: 200, height: 60 };
  const p = placeByAnchor(a, big, 300, 200);
  assert.equal(p.left, 50 + 200 + 40);
  assert.equal(p.top, 80 + 60 + 10);
  // 在左边：弹窗变宽（查看切到编辑）时右边还和节点隔着一样的距离
  const l = anchorOf({ left: -230, top: 0, width: 300, height: 50 }, node);
  assert.deepEqual(l, { ax: -1, x: -30, ay: -1, y: -50 });
  const q = placeByAnchor(l, node, 460, 320);
  assert.equal(q.left + 460, 100 - 30);
  assert.equal(q.top + 320, 100 - 50);
});

test("备注弹窗拖动、打开时收进画布，比画布还大就靠左上", () => {
  assert.deepEqual(clampPopover(-50, -50, 300, 200, 1000, 700), { left: 8, top: 8 });
  assert.deepEqual(clampPopover(900, 650, 300, 200, 1000, 692), { left: 1000 - 300 - 8, top: 692 - 200 });
  assert.deepEqual(clampPopover(400, 300, 300, 200, 1000, 692), { left: 400, top: 300 });
  assert.deepEqual(clampPopover(400, 300, 1200, 900, 1000, 692), { left: 8, top: 8 });
});

test("备注弹窗的连线：从节点边到弹窗边，挨着、叠着时不画", () => {
  const seg = linkSegment(node, { left: 300, top: 100, width: 200, height: 30 })!;
  assert.deepEqual(seg, { x1: 180, y1: 115, x2: 300, y2: 115 });
  assert.equal(linkSegment(node, { left: 185, top: 100, width: 200, height: 30 }), null, "隔 5px 太短");
  assert.equal(linkSegment(node, { left: 90, top: 90, width: 200, height: 100 }), null, "叠在一起");
  const diag = linkSegment(node, { left: 400, top: 400, width: 100, height: 100 })!;
  assert.ok(diag.x1 >= 100 && diag.x1 <= 180 && diag.y1 >= 100 && diag.y1 <= 130);
  assert.ok(diag.x2 >= 400 && diag.y2 >= 400 && (Math.abs(diag.x2 - 400) < 1e-9 || Math.abs(diag.y2 - 400) < 1e-9));
});

test("备注弹窗的位置：坏数据不认，state.json 读写带着它", async () => {
  for (const bad of [null, 3, {}, { ax: 2, x: 1, ay: 0, y: 0 }, { ax: 1, x: "1", ay: 0, y: 0 }, { ax: 1, x: NaN, ay: 0, y: 0 }, { ax: 1, x: 1e9, ay: 0, y: 0 }]) assert.equal(cleanAnchor(bad), undefined, JSON.stringify(bad));
  assert.deepEqual(cleanAnchor({ ax: -1, x: -30.4, ay: 0, y: 12, extra: 1 }), { ax: -1, x: -30, ay: 0, y: 12 });
  const files = new Map<string, { text: string; mtime: number }>();
  files.set("s.json", { text: JSON.stringify({ noteCards: { "a.md": { 甲: { at: { ax: 1, x: 40, ay: 0, y: 0 }, pw: 300, ph: 200 }, 乙: { at: { ax: 9 } } } } }), mtime: 1 });
  const adapter = {
    exists: async (p: string) => files.has(p),
    read: async (p: string) => files.get(p)!.text,
    write: async (p: string, text: string) => void files.set(p, { text, mtime: 2 }),
    stat: async (p: string) => (files.has(p) ? { type: "file", ctime: 0, mtime: files.get(p)!.mtime, size: 0 } : null),
  } as unknown as DataAdapter;
  const s = new FileStateStore(adapter, "s.json");
  await s.load();
  assert.deepEqual(s.get("noteCards", "a.md"), { 甲: { at: { ax: 1, x: 40, ay: 0, y: 0 }, pw: 300, ph: 200 } });
});

test("备注弹窗的放大倍数：跟着画布和节点字号放大，缩小不跟，最多 2 倍，小画布少放大", () => {
  const big = { w: 1400, h: 800 };
  assert.equal(popoverZoom(1, 1, big), 1);
  assert.equal(popoverZoom(1.5, 1, big), 1.5);
  assert.equal(popoverZoom(4, 1, big), 2, "最多 2 倍");
  assert.equal(popoverZoom(0.3, 1, big), 1, "画布缩小时保持原大");
  assert.equal(popoverZoom(1, 1.2, big), 1.2, "节点字号调大");
  assert.equal(popoverZoom(1, 0.7, big), 1, "节点字号调小不跟");
  assert.equal(popoverZoom(0.5, 1.2, big), 1.2);
  assert.equal(popoverZoom(1.5, 1.5, big), 2, "乘起来也不超过 2 倍");
  assert.equal(popoverZoom(2, 1, { w: 359, h: 600 }), 1.122, "手机：至少排得下 320 宽");
  assert.equal(popoverZoom(2, 1, { w: 1400, h: 250 }), 1.25, "矮画布：至少排得下 200 高");
  assert.equal(popoverZoom(2, 1, { w: -16, h: -16 }), 1, "画布还没量出大小");
  assert.equal(popoverZoom(NaN, NaN, big), 1);
});
