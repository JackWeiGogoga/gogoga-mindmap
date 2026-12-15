/**
 * 表格结构（layout-table.ts）：
 * - 标记读写 %%layout=table%%
 * - 整张图是表格：同一级在同一列、格子拼在一起（叠 TABLE_LINE）、上级格子正好盖住下面几行、浅的叶子延伸到最后一列
 * - 上级文字比下面几行高时，多出来的分给子格子；比几列加起来还宽的浅叶子把最后一列撑宽；折叠的节点当叶子
 * - 分支设成表格：整块在父节点一侧、不压到别的节点；挂在左边时镜像；表格里面再设的结构不生效
 */
import assert from "node:assert/strict";
import test from "node:test";
import { parseMarkdown, serializeMarkdown } from "../../src/markdown";
import { type Bounds, DEFAULT_LAYOUT, layoutMap, type LayoutResult, type Placed, type Structure } from "../../src/layout";
import { TABLE_LINE } from "../../src/layout-table";
import { walk, type MindNode } from "../../src/model";

const L = TABLE_LINE;
const measure = (n: MindNode) => ({ w: 24 + Math.min(n.text.length, 30) * 9, h: n.text.includes("高") ? 90 : n.depth === 0 ? 48 : 26 });
const near = (a: number, b: number, msg: string) => assert.ok(Math.abs(a - b) < 0.01, `${msg}：${a} ≠ ${b}`);
const lay = (src: string, structure: Structure = "table") => {
  const doc = parseMarkdown(src);
  return { doc, res: layoutMap(doc.root, measure, { ...DEFAULT_LAYOUT, structure }) };
};
const byText = (res: LayoutResult, text: string): Placed => [...res.placed.values()].find((p) => p.node.text === text)!;

const PLAN = `# 新品发布计划

- 目标
\t- 三月底前上线
\t- 首月一万个用户
- 分工
\t- 设计：界面稿和图标
\t\t- 界面稿
\t\t- 图标
\t- 开发：前后端联调
\t\t- 接口先定下来
- 风险
\t- 服务器扩容可能来不及
`;

test("标记读写：%%layout=table%%", () => {
  const src = "# 根\n\n- 表 %%layout=table%%\n\t- 甲\n";
  const doc = parseMarkdown(src);
  assert.equal(doc.root.children[0].layout, "table");
  assert.equal(serializeMarkdown(doc), src, "原样写回");
});

/** 整张表的通用检查：每个节点都是这张表的格子；上级盖住下面几行；没有子节点的伸到最右边；格子之间只叠边框 */
function checkTable(res: LayoutResult, root: MindNode, where: string): void {
  const rp = res.placed.get(root.id)!;
  const right = Math.max(...[...res.placed.values()].filter((p) => p.cell === root.id).map((p) => p.x + p.w));
  const cells: Placed[] = [];
  walk(root, (n) => {
    if (n !== root && n.parent && (n.parent.folded || !res.placed.has(n.parent.id))) return;
    const p = res.placed.get(n.id);
    assert.ok(p, `${where}：${n.text} 没排进去`);
    assert.equal(p.cell, root.id, `${where}：${n.text} 是这张表的格子`);
    cells.push(p);
    const kids = n.folded ? [] : n.children;
    if (!kids.length) {
      near(p.x + p.w, right, `${where}：${n.text} 伸到最后一列`);
      return;
    }
    const ks = kids.map((c) => res.placed.get(c.id)!);
    near(ks[0].y, p.y, `${where}：${n.text} 的第一个子格子顶边对齐`);
    near(ks[ks.length - 1].y + ks[ks.length - 1].h, p.y + p.h, `${where}：${n.text} 的最后一个子格子底边对齐`);
    for (let i = 1; i < ks.length; i++) near(ks[i].y, ks[i - 1].y + ks[i - 1].h - L, `${where}：${kids[i].text} 紧挨着上一个`);
    for (const k of ks) near(k.x, p.x + p.w - L, `${where}：${n.text} 的子格子紧挨在右边`);
  });
  for (let i = 0; i < cells.length; i++)
    for (let j = i + 1; j < cells.length; j++) {
      const a = cells[i];
      const b = cells[j];
      const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
      const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
      assert.ok(ox <= L + 0.01 || oy <= L + 0.01, `${where}：${a.node.text} 和 ${b.node.text} 叠得比边框多`);
    }
  // 自然大小都放得下
  for (const p of cells) {
    const s = measure(p.node);
    assert.ok(p.w >= s.w - 0.01 && p.h >= s.h - 0.01, `${where}：${p.node.text} 的格子比文字小`);
  }
  if (!root.parent) assert.ok(rp.x < 0 && rp.x + rp.w > 0 && rp.y < 0 && rp.y + rp.h > 0, `${where}：根格子的中心在原点`);
}

test("整张图是表格：同一级同一列，格子拼在一起，浅的叶子延伸到最后一列", () => {
  const { doc, res } = lay(PLAN);
  checkTable(res, doc.root, "示例");
  // 同一级、有子节点的格子在同一列、一样宽
  const a = byText(res, "目标");
  const b = byText(res, "分工");
  assert.equal(a.x, b.x);
  assert.equal(a.w, b.w);
  // 第二级里没有子节点的（目标下面两条）延伸到最后一列，比有子节点的（设计）宽
  const leaf = byText(res, "首月一万个用户");
  const mid = byText(res, "设计：界面稿和图标");
  assert.equal(leaf.x, mid.x);
  assert.ok(leaf.w > mid.w);
  assert.deepEqual([res.boxes.length, res.summaries.length, res.notes.length, res.callouts.length], [0, 0, 0, 0]);
});

test("上级文字比下面几行高：多出来的平均分给子格子；浅叶子太宽时撑宽最后一列", () => {
  const { doc, res } = lay("# 根\n\n- 很高很高的上级\n\t- 甲\n\t- 乙\n- 丙\n\t- 丁\n\t\t- 戊\n- 一段非常非常非常非常非常非常非常长的叶子文字\n");
  checkTable(res, doc.root, "高、宽");
  const top = byText(res, "很高很高的上级");
  near(top.h, 90, "上级按自己的高度");
  const a = byText(res, "甲");
  const b = byText(res, "乙");
  near(a.h, b.h, "两个子格子平分");
  near(a.h + b.h - L, 90, "两个子格子合起来正好盖住上级");
  const long = byText(res, "一段非常非常非常非常非常非常非常长的叶子文字");
  near(long.w, measure(long.node).w + 1, "最宽的浅叶子正好放下（多留 1px，见 layout-table.ts needW）");
});

test("折叠的节点当叶子排，延伸到最后一列；它的子节点不排", () => {
  const { doc, res } = lay("# 根\n\n- 甲 %%fold%%\n\t- 甲一\n\t\t- 甲一一\n- 乙\n\t- 乙一\n\t\t- 乙一一\n");
  checkTable(res, doc.root, "折叠");
  assert.ok(!res.placed.has(doc.root.children[0].children[0].id));
});

const TABLE = (side: string, tab = "") => `${tab}- 表 %%${side} layout=table%%\n${tab}\t- 第一行\n${tab}\t\t- 细节一\n${tab}\t\t- 细节二 %%layout=org-down%%\n${tab}\t\t\t- 更细\n${tab}\t- 第二行\n`;
const MIXED = (side: string) => `# 根\n\n- 甲\n\t- 甲一\n${TABLE(side)}- 乙\n\t- 乙一\n`;
/** 时间轴、鱼骨图的主主题不能单独设结构：表格放在主主题下面一层 */
const DEEP = `# 根\n\n- 甲\n\t- 甲一\n- 外\n${TABLE("", "\t")}\t- 外二\n- 乙\n\t- 乙一\n`;

for (const structure of ["logic-right", "mindmap", "org-down", "tree-right", "timeline-v-right", "fishbone-left"] as Structure[]) {
  test(`分支设成表格（整图 ${structure}）：整块是一张表，不压到别的节点`, () => {
    const axis = structure.startsWith("timeline") || structure.startsWith("fishbone");
    const { doc, res } = lay(axis ? DEEP : MIXED("right"), structure);
    const t = axis ? doc.root.children[1].children[0] : doc.root.children[1];
    checkTable(res, t, structure);
    const block = [...res.placed.values()].filter((p) => p.cell === t.id);
    for (const p of res.placed.values()) {
      if (p.cell === t.id) continue;
      for (const q of block) {
        const hit = p.x < q.x + q.w - 0.5 && q.x < p.x + p.w - 0.5 && p.y < q.y + q.h - 0.5 && q.y < p.y + p.h - 0.5;
        assert.ok(!hit, `${structure}：${p.node.text} 压到了表格里的 ${q.node.text}`);
      }
    }
    // 表格里面设的结构不生效：「更细」照样是表格的格子，在「细节二」右边
    const deep = byText(res, "更细");
    assert.equal(deep.cell, t.id);
    near(deep.x, byText(res, "细节二").x + byText(res, "细节二").w - L, "更细在右边一列");
  });
}

test("左右分布里挂在左边的表格：整块镜像，根格子在最右边，往左长", () => {
  const { doc, res } = lay(MIXED("left"), "mindmap");
  const t = doc.root.children[1];
  const p = res.placed.get(t.id)!;
  assert.equal(p.side, "left");
  assert.equal(p.toggle, "left");
  const root = res.placed.get(doc.root.id)!;
  assert.ok(p.x + p.w < root.x, "表格在中心主题左边");
  for (const c of t.children) {
    const q = res.placed.get(c.id)!;
    near(q.x + q.w, p.x + L, `${c.text} 紧挨在根格子左边`);
    assert.equal(q.side, "left");
  }
  const block: Bounds[] = [...res.placed.values()].filter((q) => q.cell === t.id);
  assert.ok(block.every((q) => q.x + q.w <= p.x + p.w + 0.01), "整块都在根格子左边或就是它");
});
