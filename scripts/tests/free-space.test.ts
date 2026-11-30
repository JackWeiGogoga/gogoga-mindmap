/** 右键转成自由主题后找空位（#64） */
import assert from "node:assert/strict";
import test from "node:test";
import { freeOffset, splitLayout } from "../../src/free-space";
import { DEFAULT_LAYOUT, layoutMap, STRUCTURES, type Bounds } from "../../src/layout";
import { parseMarkdown } from "../../src/markdown";
import type { MindNode } from "../../src/model";

const R = (x: number, y: number, w: number, h: number): Bounds => ({ x, y, w, h });
const hit = (a: Bounds, b: Bounds, gap = 0) => a.x < b.x + b.w + gap && b.x < a.x + a.w + gap && a.y < b.y + b.h + gap && b.y < a.y + a.h + gap;
const move = (r: Bounds, d: { dx: number; dy: number }) => R(r.x + d.dx, r.y + d.dy, r.w, r.h);

test("原地没有压着别的：不动（挨得近也不动）", () => {
  assert.deepEqual(freeOffset([R(0, 0, 100, 30)], [R(0, 31, 100, 30), R(200, 0, 50, 50)]), { dx: 0, dy: 0 });
  assert.deepEqual(freeOffset([R(0, 0, 100, 30)], []), { dx: 0, dy: 0 });
  assert.deepEqual(freeOffset([], [R(0, 0, 1, 1)]), { dx: 0, dy: 0 });
});

test("压着了：挪到最近的空位，四周留出间距", () => {
  const m = R(0, 0, 100, 30);
  // 竖着挪最近
  assert.deepEqual(freeOffset([m], [R(0, 10, 100, 30)], 40), { dx: 0, dy: -60 });
  assert.deepEqual(freeOffset([m], [R(-5, -10, 100, 30)], 40), { dx: 0, dy: 60 });
  // 上下都是一长条：往旁边挪（往空的那一边）
  const d = freeOffset([m], [R(-400, -2000, 420, 4000)], 40);
  assert.equal(d.dy, 0);
  assert.ok(d.dx >= 60 && d.dx < 60 + 16, String(d.dx));
});

test("中间的缝放不下就不放；刚好放得下就用", () => {
  const m = R(0, 0, 100, 30);
  const wall = (y: number) => R(-5000, y, 10000, 20);
  // 两道墙之间 100：30 高的要 110，放不下
  const tight = freeOffset([m], [wall(0), wall(120)], 40);
  assert.equal(tight.dy, -70);
  const fits = freeOffset([m], [wall(-10), wall(120)], 40);
  assert.equal(fits.dy, 50);
});

test("左右分布：不跨过中线", () => {
  const m = R(30, 0, 60, 30);
  const obstacles = [R(0, -3000, 200, 6000)];
  const d = freeOffset([m], obstacles, 40, (dx) => 60 + dx >= 0);
  assert.ok(d.dx > 0, JSON.stringify(d));
});

test("五千块东西也很快", () => {
  const obstacles = Array.from({ length: 5000 }, (_, i) => R((i % 5) * 150, Math.floor(i / 5) * 40, 120, 30));
  const t = performance.now();
  const d = freeOffset([R(300, 20000, 120, 200)], obstacles);
  assert.ok(performance.now() - t < 500, `${performance.now() - t}ms`);
  assert.ok(!obstacles.some((o) => hit(move(R(300, 20000, 120, 200), d), o, 39)));
});

// ---- 用真正的排版：每种结构、每个节点都转一遍 ----
const MD = `# 中心\n` + ["甲", "乙", "丙", "丁"].map((n) => `\n## ${n}主题\n\n${n}的备注\n\n` + [1, 2, 3].map((k) => `- ${n}${k}\n\t- ${n}${k}下面\n`).join("")).join("");

for (const notes of [false, true]) {
  for (const s of STRUCTURES) {
    test(`${s.id}${notes ? "，备注展开" : ""}：哪个节点转成自由主题都不压着别的，也不压在连线上`, () => {
      const layout = (root: MindNode) =>
        layoutMap(root, (n) => ({ w: 40 + n.text.length * 16, h: 32 }), { ...DEFAULT_LAYOUT, structure: s.id }, undefined, undefined, notes ? (n) => (n.note ? { w: 200, h: 70 } : null) : undefined);
      const paths: number[][] = [];
      const walk = (n: MindNode, p: number[]) => n.children.forEach((c, i) => {
        paths.push([...p, i]);
        walk(c, [...p, i]);
      });
      walk(parseMarkdown(MD).root, []);
      assert.equal(paths.length, 28);
      let moved = 0;
      for (const path of paths) {
        const root = parseMarkdown(MD).root;
        let n = root;
        for (const i of path) n = n.children[i];
        const p0 = layout(root).placed.get(n.id)!;
        n.parent!.children = n.parent!.children.filter((c) => c !== n);
        root.children.push(n);
        n.parent = root;
        n.float = { x: Math.round(p0.x + p0.w / 2), y: Math.round(p0.y + p0.h / 2) };
        const first = splitLayout(layout(root), new Set([n]));
        assert.ok(first.moving.length && first.obstacles.length > 20);
        const left = s.id === "mindmap";
        const x0 = n.float.x;
        const d = freeOffset(first.moving, first.obstacles, 40, (dx) => !left || x0 < 0 === x0 + dx < 0);
        if (d.dx || d.dy) moved++;
        n.float = { x: n.float.x + d.dx, y: n.float.y + d.dy };
        const after = splitLayout(layout(root), new Set([n]));
        for (const a of after.moving) for (const b of after.obstacles) assert.ok(!hit(a, b), `${n.text} 压着了 ${JSON.stringify([a, b])}`);
      }
      assert.ok(moved > 10, `只挪了 ${moved} 个，这组测试没测到东西`);
    });
  }
}
