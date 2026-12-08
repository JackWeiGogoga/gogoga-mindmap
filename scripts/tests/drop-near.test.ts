/** 拖自由主题：多近才挂上去，挂上去之前的预览线 */
import assert from "node:assert/strict";
import test from "node:test";
import { boxGap, dragEdgePath, dropLink, nearReach } from "../../src/drop-near";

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

test("拖拽连线：左右按占位块所在侧换边，向上、向上的树形图、鱼骨小骨也能画", () => {
  const box = (x: number, side: string) => ({ node: {} as never, x, y: 0, w: 80, h: 30, side }) as never;
  const parent = box(0, "right");
  assert.ok(dragEdgePath(parent, box(200, "right"), "curve", 8).startsWith("M80,15"));
  assert.ok(dragEdgePath(parent, box(-200, "right"), "curve", 8).startsWith("M0,15"));
  assert.ok(dragEdgePath(parent, box(200, "down"), "curve", 8).startsWith("M40,"));
  // 组织结构图（向上）：竖线从父节点顶边中点出发
  assert.ok(dragEdgePath(parent, box(200, "up"), "curve", 8).startsWith("M40,0"));
  // 鱼骨小骨：从斜骨（在 y=15 处 x=107.5）横着接到小骨靠斜骨的一边
  const bone = { x1: 100, y1: 0, x2: 60, y2: -80 };
  const rib = dragEdgePath({ ...(parent as object), bone } as never, box(20, "rib"), "curve", 8);
  assert.equal(rib, "M107.5,15 L100,15");
  // 横向时间轴朝上的分支：竖干从主主题顶边（左起半个缩进，宽 80 取 16）往上
  assert.ok(dragEdgePath(parent, box(200, "tree-up"), "curve", 8).startsWith("M16,0"));
});
