/** 拖节点的落点分区、占位块和插入线 */
import assert from "node:assert/strict";
import test from "node:test";
import { childSide, dropSlot, nodeZone, slotGaps } from "../../src/drop-slot";

const node = (side: string, x = 100, y = 100) => ({ x, y, w: 80, h: 40, side }) as never;

test("分区：靠父节点那半边的两头是前/后兄弟，中间和朝子节点那半边是子节点", () => {
  const r = node("right"); // 100..180 × 100..140，父节点在左
  assert.equal(nodeZone(r, 110, 102), "before");
  assert.equal(nodeZone(r, 110, 138), "after");
  assert.equal(nodeZone(r, 110, 120), "child");
  assert.equal(nodeZone(r, 170, 102), "child"); // 朝子节点那半边
  assert.equal(nodeZone(node("left"), 170, 102), "before");
  assert.equal(nodeZone(node("left"), 110, 102), "child");
  assert.equal(nodeZone(node("tree"), 110, 138), "after");
  const d = node("down"); // 兄弟沿 x 排，父节点在上
  assert.equal(nodeZone(d, 102, 110), "before");
  assert.equal(nodeZone(d, 178, 110), "after");
  assert.equal(nodeZone(d, 140, 110), "child");
  assert.equal(nodeZone(d, 102, 135), "child");
  assert.equal(nodeZone(node("tree-up"), 110, 102), "before"); // 和树形图一样看左半边的上下
  assert.equal(nodeZone(node("tree-up"), 170, 102), "child");
  assert.equal(nodeZone(node("rib"), 102, 102), "child");
});

test("分区：两头只占一小截，高度 40 的节点是 8，很高的节点封顶 12，不随节点变大", () => {
  const r = node("right"); // 高 40：带宽 min(8, 12) = 8
  assert.equal(nodeZone(r, 110, 107), "before");
  assert.equal(nodeZone(r, 110, 109), "child");
  assert.equal(nodeZone(r, 110, 131), "child");
  assert.equal(nodeZone(r, 110, 133), "after");
  const tall = { x: 100, y: 100, w: 80, h: 400, side: "right" } as never; // 带宽 min(80, 12) = 12
  assert.equal(nodeZone(tall, 110, 111), "before");
  assert.equal(nodeZone(tall, 110, 113), "child");
  assert.equal(nodeZone(tall, 110, 487), "child");
  assert.equal(nodeZone(tall, 110, 489), "after");
  const wide = { x: 100, y: 100, w: 400, h: 40, side: "down" } as never; // 向下按宽度，同样封顶 12
  assert.equal(nodeZone(wide, 111, 110), "before");
  assert.equal(nodeZone(wide, 113, 110), "child");
  assert.equal(nodeZone(wide, 487, 110), "child");
  assert.equal(nodeZone(wide, 489, 110), "after");
});

const parent = { x: 0, y: 100, w: 80, h: 40, side: "right" } as never;
const kid = (y: number) => ({ x: 150, y, w: 80, h: 40, side: "right" }) as never;
const base = { parent, held: { w: 60, h: 30 }, box: (k: { x: number; y: number; w: number; h: number }) => k, gap: 12, gapLevel: 36 };

test("占位块：右侧没有子节点时在父节点右边，和父节点垂直居中", () => {
  const s = dropSlot({ ...base, kids: [], pos: -1, side: "right" });
  assert.equal(s.bar, null);
  assert.deepEqual(s.rect, { x: 116, y: 105, w: 60, h: 30, side: "right" });
});

test("占位块：插在两个兄弟之间，中心在缝里，x 和兄弟一列", () => {
  const kids = [kid(0), kid(60)]; // 0..40、60..100，缝在 50
  const s = dropSlot({ ...base, kids, pos: 1, side: "right" });
  assert.deepEqual(s.bar, { x: 150, y: 50, vertical: false });
  assert.deepEqual(s.rect, { x: 150, y: 35, w: 60, h: 30, side: "right" });
});

test("占位块：插在最前、最后，离兄弟一个间距", () => {
  const kids = [kid(0), kid(60)];
  assert.equal(dropSlot({ ...base, kids, pos: 0, side: "right" }).rect?.y, 0 - 12 - 30);
  assert.equal(dropSlot({ ...base, kids, pos: -1, side: "right" }).rect?.y, 100 + 12);
});

test("占位块：左侧靠右对齐，向下沿 x 排，树形缩进", () => {
  const left = { x: 150, y: 0, w: 80, h: 40, side: "left" } as never;
  assert.equal(dropSlot({ ...base, kids: [left], pos: -1, side: "left" }).rect?.x, 150 + 80 - 60);
  assert.equal(dropSlot({ ...base, kids: [], pos: -1, side: "left" }).rect?.x, 0 - 36 - 60);
  const down = { x: 0, y: 200, w: 80, h: 40, side: "down" } as never;
  const s = dropSlot({ ...base, kids: [down], pos: -1, side: "down" });
  assert.deepEqual(s.bar, { x: 80 + 6, y: 200, vertical: true });
  assert.equal(s.rect?.y, 200);
  assert.equal(dropSlot({ ...base, kids: [], pos: -1, side: "tree" }).rect?.x, 32);
});

test("占位块：推不出方向、小骨没有斜骨时没有占位块", () => {
  assert.equal(dropSlot({ ...base, kids: [], pos: -1, side: null }).rect, null);
  assert.equal(dropSlot({ ...base, kids: [], pos: -1, side: "rib" }).rect, null);
});

test("占位块：组织结构图（向上）在父节点上方，一排节点连备注一起底边对齐", () => {
  const held = { w: 60, h: 30, stem: 6 };
  // 没有子节点：底边（含备注）离父节点顶边 gapLevel(36)，水平对着父节点
  assert.deepEqual(dropSlot({ ...base, held: { w: 60, h: 30 }, kids: [], pos: -1, side: "up" }).rect, { x: 10, y: 100 - 36 - 30, w: 60, h: 30, side: "up" });
  const up = (x: number) => ({ x, y: 0, w: 80, h: 40, stem: 10, side: "up" }) as never;
  const kids = [up(150), up(250)]; // 底边（含备注）在 50
  const at = (pos: number) => dropSlot({ ...base, held, kids, pos, side: "up" });
  assert.deepEqual(at(1).rect, { x: 210, y: 50 - 30 - 6, w: 60, h: 30, side: "up" }); // 缝在 230..250 中间 240
  assert.equal(at(0).rect?.x, 150 - 12 - 60);
  assert.equal(at(-1).rect?.x, 330 + 12);
  assert.deepEqual(at(1).bar, { x: 240, y: 0, vertical: true });
});

test("占位块：鱼骨小骨在斜骨靠鱼尾的一侧，鱼头向右在左、向左在右，还没有小骨时离主骨 spine、离斜骨 rib", () => {
  const fish = { spine: 20, rib: 18 };
  // 鱼头向右：斜骨从主骨 (500,0) 往左上倒
  const left = { x: 400, y: -130, w: 80, h: 30, side: "up", bone: { x1: 500, y1: 0, x2: 440, y2: -100 } } as never;
  // 小骨块 y -50..-20，离主骨 20；离斜骨最远处（y=-50）斜骨在 x=470，右边缘 452
  assert.deepEqual(dropSlot({ ...base, parent: left, kids: [], pos: -1, side: "rib", fish }).rect, { x: 392, y: -50, w: 60, h: 30, side: "rib" });
  // 鱼头向左：斜骨往右下倒，小骨在斜骨右边
  const right = { x: 540, y: 130, w: 80, h: 30, side: "down", bone: { x1: 500, y1: 0, x2: 560, y2: 100 } } as never;
  assert.deepEqual(dropSlot({ ...base, parent: right, kids: [], pos: -1, side: "rib", fish }).rect, { x: 548, y: 20, w: 60, h: 30, side: "rib" });
  // 已有小骨：一列左对齐，排在最后一个下面隔 gap
  const rib = (y: number) => ({ x: 392, y, w: 60, h: 30, side: "rib" }) as never;
  assert.deepEqual(dropSlot({ ...base, parent: left, kids: [rib(-80), rib(-40)], pos: -1, side: "rib", fish }).rect, { x: 392, y: 2, w: 60, h: 30, side: "rib" });
});

test("没有子节点的结构根：按结构推子节点往哪边长", () => {
  assert.deepEqual(["logic-right", "logic-left", "org-down", "org-up", "tree-right", "mindmap", "timeline-h", "fishbone-right"].map((s) => childSide(s as never)), ["right", "left", "down", "up", "tree", null, null, null]);
});

test("间距：和排版一致（根下和其余不同；组织结构图父子乘 0.6 再加、兄弟翻倍；树形图都是 gapSibling）", () => {
  const o = { gapMain: 40, gapRoot: 96, gapLevel: 36, gapSibling: 12 };
  assert.deepEqual(slotGaps("right", true, o), { gap: 40, gapLevel: 96 });
  assert.deepEqual(slotGaps("left", false, o), { gap: 12, gapLevel: 36 });
  assert.deepEqual(slotGaps("down", true, o), { gap: 40, gapLevel: 58 });
  assert.deepEqual(slotGaps("up", false, o), { gap: 24, gapLevel: 44 });
  assert.deepEqual(slotGaps("tree", true, o), { gap: 12, gapLevel: 12 });
  assert.deepEqual(slotGaps("tree-up", false, o), { gap: 12, gapLevel: 36 });
});

test("占位块：横向时间轴朝上的分支（tree-up）在主主题上方，兄弟之间的排法和树形图一样", () => {
  // 主主题 y=100..140；没有子节点：缩进一格，下沿离主主题 gapLevel(36)
  assert.deepEqual(dropSlot({ ...base, kids: [], pos: -1, side: "tree-up" }).rect, { x: 32, y: 100 - 36 - 30, w: 60, h: 30, side: "tree-up" });
  const up = (y: number) => ({ x: 32, y, w: 80, h: 40, side: "tree-up" }) as never;
  const kids = [up(0), up(60)]; // 0..40、60..100，缝在 50
  const mid = dropSlot({ ...base, kids, pos: 1, side: "tree-up" });
  assert.deepEqual(mid.bar, { x: 32, y: 50, vertical: false });
  assert.deepEqual(mid.rect, { x: 32, y: 35, w: 60, h: 30, side: "tree-up" });
  assert.equal(dropSlot({ ...base, kids, pos: 0, side: "tree-up" }).rect?.y, 0 - 12 - 30);
  assert.equal(dropSlot({ ...base, kids, pos: -1, side: "tree-up" }).rect?.y, 100 + 12);
});
