/** 拖自由主题：多近才挂上去，挂上去之前的预览线 */
import assert from "node:assert/strict";
import test from "node:test";
import { anchorAbove, attachPoint, boxGap, dragEdgePath, dropLink, nearReach, touchedIndex } from "../../src/drop-near";

test("距离：放大时按屏幕像素算，缩小时按画布算，两边都不超过 24", () => {
  for (const k of [0.2, 0.45, 0.8, 1, 1.25, 2, 3]) {
    const r = nearReach(k);
    assert.ok(r > 0 && r <= 24 && r * k <= 24 + 1e-9, `${k} ${r}`);
  }
  assert.equal(nearReach(1), 24);
  assert.equal(nearReach(2), 12);
  assert.equal(nearReach(0.5), 24);
});

test("两个方框之间的空隙：左右、上下、斜着、挨着、叠着、套着", () => {
  const a = { x: 0, y: 0, w: 100, h: 40 };
  const at = (x: number, y: number) => ({ x, y, w: 50, h: 20 });
  for (const [b, want] of [[at(130, 10), 30], [at(-90, 10), 40], [at(20, 60), 20], [at(20, -50), 30], [at(103, 44), 5], [at(100, 0), 0], [at(80, 30), 0], [at(20, 10), 0]] as const) {
    assert.equal(boxGap(a, b), want);
    assert.equal(boxGap(b, a), want);
  }
});

test("预览线：两头正好在方框边上，不穿过方框；叠着时不画", () => {
  let seed = 7;
  const rnd = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
  const onEdge = (x: number, y: number, r: { x: number; y: number; w: number; h: number }) => {
    const near = (p: number, q: number) => Math.abs(p - q) < 1e-6;
    const inX = x >= r.x - 1e-6 && x <= r.x + r.w + 1e-6;
    const inY = y >= r.y - 1e-6 && y <= r.y + r.h + 1e-6;
    return inX && inY && (near(x, r.x) || near(x, r.x + r.w) || near(y, r.y) || near(y, r.y + r.h));
  };
  let drawn = 0;
  let none = 0;
  for (let i = 0; i < 5000; i++) {
    const a = { x: rnd(600) - 300, y: rnd(600) - 300, w: 20 + rnd(200), h: 20 + rnd(80) };
    const b = { x: rnd(600) - 300, y: rnd(600) - 300, w: 20 + rnd(200), h: 20 + rnd(80) };
    const l = dropLink(a, b);
    if (!l) {
      none++;
      assert.equal(boxGap(a, b), 0);
      continue;
    }
    drawn++;
    assert.ok(onEdge(l.x1, l.y1, a) && onEdge(l.x2, l.y2, b), JSON.stringify([a, b, l]));
    // 方向没有反过来：从 a 出来往 b 走
    const dot = (l.x2 - l.x1) * (b.x + b.w / 2 - a.x - a.w / 2) + (l.y2 - l.y1) * (b.y + b.h / 2 - a.y - a.h / 2);
    assert.ok(dot > 0, JSON.stringify([a, b, l]));
  }
  assert.ok(drawn > 200 && none > 200, `${drawn} ${none}`);
});

test("拖拽连线：左右按影子所在侧换边，鱼骨小骨/向上不画", () => {
  const box = (x: number, side: string) => ({ node: {} as never, x, y: 0, w: 80, h: 30, side }) as never;
  const parent = box(0, "right");
  assert.ok(dragEdgePath(parent, box(200, "right"), "curve", 8)?.startsWith("M80,15"));
  assert.ok(dragEdgePath(parent, box(-200, "right"), "curve", 8)?.startsWith("M0,15"));
  assert.ok(dragEdgePath(parent, box(200, "down"), "curve", 8)?.startsWith("M40,"));
  for (const s of ["rib", "up", "tree-up"]) assert.equal(dragEdgePath(parent, box(200, s), "curve", 8), null);
});

test("连到哪一级：影子的边框越过父节点同一条边连祖父，再越过连曾祖父，到根为止", () => {
  // 右侧：根 x=0，祖父 x=100，父 x=200
  const right = [200, 100, 0].map((x) => ({ x, y: 0, w: 60, h: 30 }));
  const at = (x: number, y: number, side: string) => ({ x, y, w: 40, h: 20, side }) as never;
  assert.equal(anchorAbove(right, at(300, 0, "right")), 0);
  assert.equal(anchorAbove(right, at(200, 0, "right")), 0);
  assert.equal(anchorAbove(right, at(150, 0, "right")), 1);
  assert.equal(anchorAbove(right, at(50, 0, "right")), 2);
  assert.equal(anchorAbove(right, at(-500, 0, "right")), 2);
  // 左侧镜像：看右边框
  const left = [-200, -100, 0].map((x) => ({ x, y: 0, w: 60, h: 30 }));
  assert.equal(anchorAbove(left, at(-300, 0, "left")), 0);
  assert.equal(anchorAbove(left, at(-150, 0, "left")), 1);
  assert.equal(anchorAbove(left, at(-50, 0, "left")), 2);
  // 向下看上边框，树形看左边框
  const down = [200, 100, 0].map((y) => ({ x: 0, y, w: 60, h: 30 }));
  assert.equal(anchorAbove(down, at(0, 250, "down")), 0);
  assert.equal(anchorAbove(down, at(0, 150, "down")), 1);
  const tree = [200, 100, 0].map((x) => ({ x, y: 0, w: 60, h: 30 }));
  assert.equal(anchorAbove(tree, at(150, 0, "tree")), 1);
  assert.equal(anchorAbove(right, at(-500, 0, "rib")), 0);
});

test("影子碰到节点：越过同一条边 margin 才算，多个取相叠最大的，鱼骨小骨不算", () => {
  const at = (x: number, y: number, side: string) => ({ x, y, w: 40, h: 20, side }) as never;
  const boxes = [{ x: 100, y: 0, w: 60, h: 30 }, { x: 100, y: 25, w: 60, h: 30 }];
  assert.equal(touchedIndex(boxes, at(100, 0, "right")), -1); // 和兄弟同列排序，不算
  assert.equal(touchedIndex(boxes, at(108, 0, "right")), -1);
  assert.equal(touchedIndex(boxes, at(120, 0, "right")), 0);
  assert.equal(touchedIndex(boxes, at(120, 20, "right")), 1); // 和第二个相叠更多
  assert.equal(touchedIndex(boxes, at(300, 0, "right")), -1); // 不相叠
  assert.equal(touchedIndex(boxes, at(100, 0, "left")), 0); // 左侧看右边框：140 < 160-8
  assert.equal(touchedIndex(boxes, at(100, 40, "down")), 1);
  assert.equal(touchedIndex(boxes, at(120, 0, "rib")), -1);
});

test("影子的出线点：右左上各取对应边的中点", () => {
  const h = (side: string) => ({ x: 10, y: 20, w: 40, h: 20, side }) as never;
  assert.deepEqual(attachPoint(h("right")), { x: 10, y: 30 });
  assert.deepEqual(attachPoint(h("left")), { x: 50, y: 30 });
  assert.deepEqual(attachPoint(h("down")), { x: 30, y: 20 });
  assert.deepEqual(attachPoint(h("tree")), { x: 30, y: 20 });
});
