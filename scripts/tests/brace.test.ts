/** 括号图（GitHub #120）：位置和逻辑图一样，子节点记着 brace，大括号的尖对着父节点、两头括住第一个和最后一个子节点 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { braceMapPath, branchStructure, DEFAULT_LAYOUT, floatDefault, layoutMap, plainStructure, rootGap, type Structure } from "../../src/layout";
import { parseMarkdown } from "../../src/markdown";
import type { MindNode } from "../../src/model";
import { xmindBranchLayout, xmindRootStructure } from "../../src/xmind";

const measure = (n: MindNode) => ({ w: 40 + n.text.length * 10, h: 30 });
const SRC = "# R\n\n## A\n- A1\n- A2\n\t- x\n- A3\n\n## B\n- B1\n\n## C\n";
const lay = (src: string, structure: Structure) => {
  const doc = parseMarkdown(src);
  const r = layoutMap(doc.root, measure, { ...DEFAULT_LAYOUT, structure });
  const by = (t: string) => [...r.placed.values()].find((p) => p.node.text === t)!;
  return { doc, r, by };
};
const nums = (d: string) => d.match(/-?[\d.]+/g)!.map(Number);

test("向右、向左：除了中心主题到主主题的距离，位置和逻辑图一样；子节点都记着 brace", () => {
  for (const [brace, logic] of [["brace-right", "logic-right"], ["brace-left", "logic-left"]] as const) {
    const a = lay(SRC, brace);
    const doc = parseMarkdown(SRC);
    const ref = layoutMap(doc.root, measure, { ...DEFAULT_LAYOUT, structure: logic, gapRoot: rootGap(brace, DEFAULT_LAYOUT) });
    for (const q of ref.placed.values()) {
      const p = a.by(q.node.text);
      assert.deepEqual([p.x, p.y, p.w, p.h, p.side], [q.x, q.y, q.w, q.h, q.side], `${brace} ${q.node.text}`);
      assert.equal(!!p.brace, !!q.node.parent, `${brace} ${q.node.text} brace`);
      assert.equal(q.brace, undefined, "逻辑图不带 brace");
    }
  }
});

test("分支设成括号图：只有这个分支里的子节点带 brace；括号图里的逻辑图分支照常连线", () => {
  const a = lay("# R\n\n## A\n%%layout=brace-right%%\n- A1\n\t- x\n\n## B\n- B1\n", "logic-right");
  assert.deepEqual(["A", "A1", "x", "B", "B1"].map((t) => !!a.by(t).brace), [false, true, true, false, false]);
  const b = lay("# R\n\n## A\n%%layout=logic-right%%\n- A1\n\n## B\n- B1\n\n## C\n%%layout=org-down%%\n- C1\n", "brace-right");
  assert.deepEqual(["A", "A1", "B", "B1", "C", "C1"].map((t) => !!b.by(t).brace), [true, false, true, true, true, false]);
});

test("分支方向：左右分布左半边的括号图朝左；挂在右边的 brace-left 不生效，跟随上级", () => {
  const a = lay("# R\n\n## A\n- A1\n\n## B\n%%left layout=brace-right%%\n- B1\n", "mindmap");
  assert.equal(a.by("B1").side, "left");
  assert.equal(a.by("B1").brace, true);
  const b = lay("# R\n\n## A\n%%layout=brace-left%%\n- A1\n", "logic-right");
  assert.equal(b.by("A1").side, "right");
  assert.equal(b.by("A1").brace, undefined);
  assert.deepEqual(branchStructure("brace-left", false, true), { structure: "logic-right", leftward: true, toggle: "left", brace: true });
});

test("自由主题跟着整张图排成括号图；上下分支不算在括号里", () => {
  assert.equal(floatDefault("brace-left"), "brace-left");
  assert.equal(plainStructure("brace-left"), "logic-left");
  const a = lay("# R\n\n## A\n- up1 %%up%%\n- m1\n- m2\n\n## F\n%%float x=0 y=600%%\n- F1\n", "brace-right");
  assert.equal(a.by("F1").brace, true);
  assert.equal(a.by("F").brace, undefined);
  assert.equal(a.by("up1").brace, undefined);
  assert.equal(a.by("m1").brace, true);
});

test("大括号的形状：尖在父节点的高度，开口在子节点前面；只有一个矮的子节点也张得开；离得远时先连一段", () => {
  const d = nums(braceMapPath(0, 50, 36, 0, 120));
  assert.deepEqual(d.slice(0, 2), [30, 0]);
  assert.deepEqual(d.slice(-2), [30, 120]);
  assert.ok(Math.min(...d.filter((_, i) => i % 2 === 0)) >= 6, "尖不碰父节点");
  assert.ok(braceMapPath(0, 50, 36, 0, 120).includes("6,50"));
  const l = nums(braceMapPath(0, 50, -36, 0, 120));
  assert.deepEqual(l.slice(0, 2), [-30, 0]);
  const one = nums(braceMapPath(0, 50, 36, 48, 52)).filter((_, i) => i % 2 === 1);
  assert.ok(Math.min(...one) <= 42 && Math.max(...one) >= 58);
  const off = nums(braceMapPath(0, 50, 36, 60, 120)).filter((_, i) => i % 2 === 1);
  assert.ok(Math.min(...off) < 50, "父节点比第一个子节点还高：括号往上撑开，不折回来");
  assert.ok(braceMapPath(0, 50, 136, 0, 120).startsWith("M0,50 L"));
  for (const g of [0, 4, 12]) assert.ok(!braceMapPath(0, 50, g, 0, 120).includes("NaN"));
});

test("XMind 的括号图标识：整张图和分支都认", () => {
  assert.equal(xmindRootStructure("org.xmind.ui.brace.right"), "brace-right");
  assert.equal(xmindBranchLayout("org.xmind.ui.brace.left"), "brace-left");
});
