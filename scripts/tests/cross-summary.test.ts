import assert from "node:assert/strict";
import test from "node:test";
import { parseMarkdown, serializeMarkdown } from "../../src/markdown";
import { DEFAULT_LAYOUT, layoutMap, type Bounds, type Structure } from "../../src/layout";
import { crossCovered, crossLca, crossProblem } from "../../src/cross-summary";
import { walkMap, type MindNode } from "../../src/model";

const parse = (t: string) => parseMarkdown(t, { fallbackTitle: "" });
const measure = (n: MindNode) => ({ w: 20 + [...n.text].length * 9, h: n.depth === 0 ? 56 : n.depth === 1 ? 36 : 28 });
const measureSummary = (s: MindNode, cross?: boolean) => {
  const text = cross ? s.xsummary?.text ?? "" : s.summary?.text ?? "";
  const lines = text.split("|");
  return { w: 16 + Math.max(...lines.map((l) => [...l].length)) * 8, h: 24 * lines.length };
};
const find = (root: MindNode, text: string): MindNode => {
  let hit: MindNode | null = null;
  walkMap(root, (n) => {
    if (n.text === text) hit = n;
  });
  assert.ok(hit, text);
  return hit;
};
const overlap = (a: Bounds, b: Bounds) => a.x < b.x + b.w - 0.5 && b.x < a.x + a.w - 0.5 && a.y < b.y + b.h - 0.5 && b.y < a.y + a.h - 0.5;

/** 配图那张：一级「居民企业」整支，到另一支深两层的「与本机构有实际联系」 */
const TAX = `# 企业所得税

- 纳税义务人
	- 居民企业 %%summary-to=s1 "都看实际"%%
		- 境内成立
		- 境外成立
			- 实际管理机构在中国
	- 非居民企业
		- 境外成立
			- 境内有机构
				- 与本机构有实际联系 %%id=s1%%
				- 无实际联系
					- 来源于境内所得
					- 来源于境外所得
			- 境内无机构但有来源中国境内所得
- 非纳税义务人
	- 境外成立+无来源中国源境内所得
`;

test("跨级概要：读进来、原样写回", () => {
  const doc = parse(TAX);
  const a = find(doc.root, "居民企业");
  assert.deepEqual(a.xsummary, { to: "s1", text: "都看实际" });
  assert.equal(find(doc.root, "与本机构有实际联系").anchor, "s1");
  assert.equal(serializeMarkdown(doc), TAX);
});

test("跨级概要：宽度、和关联线、颜色写在一起，顺序固定", () => {
  const src = "# T\n\n- 甲\n\t- 子 %%red summary-to=s1 \"概括\" xsw=200 rel=r1%%\n- 乙\n\t- 丑 %%id=s1%%\n- 丙 %%id=r1%%\n";
  const doc = parse(src);
  const z = find(doc.root, "子");
  assert.deepEqual(z.xsummary, { to: "s1", text: "概括", width: 200 });
  assert.equal(z.color, "red");
  assert.equal(serializeMarkdown(doc), src);
});

test("跨级概要：不是我们的写法就整段当文字", () => {
  const doc = parse("# T\n\n- 甲 %%summary-to=a.b%%\n- 乙 %%summary-to=s1 summary-to=s2%%\n");
  assert.equal(doc.root.children[0].text, "甲 %%summary-to=a.b%%");
  assert.equal(doc.root.children[1].text, "乙 %%summary-to=s1 summary-to=s2%%");
});

test("共同上级和能不能加", () => {
  const doc = parse(TAX);
  const a = find(doc.root, "居民企业");
  const b = find(doc.root, "与本机构有实际联系");
  assert.equal(crossLca(a, b)?.text, "纳税义务人");
  assert.equal(crossLca(a, find(doc.root, "境内成立"))?.text, "纳税义务人");
  assert.equal(crossProblem(a, b, "logic-right"), null);
  assert.equal(crossProblem(a, a, "logic-right"), "same");
  assert.equal(crossProblem(doc.root, b, "logic-right"), "root");
  assert.equal(crossProblem(a, b, "timeline-h"), null, "共同上级不是中心主题，时间轴里的分支照常");
  const top = find(doc.root, "纳税义务人");
  const other = find(doc.root, "非纳税义务人");
  assert.equal(crossProblem(top, other, "timeline-h"), "structure");
  assert.equal(crossProblem(top, other, "fishbone-right"), "structure");
  assert.equal(crossProblem(top, other, "mindmap"), null);
});

for (const structure of ["logic-right", "tree-right", "org-down", "mindmap"] as Structure[]) {
  test(`跨级概要排版（${structure}）：括住两头的分支，不压任何东西`, () => {
    const doc = parse(TAX);
    const r = layoutMap(doc.root, measure, { ...DEFAULT_LAYOUT, structure }, measureSummary);
    assert.equal(r.crosses?.length, 1);
    const c = r.crosses![0];
    const ids = (t: string) => {
      const out: string[] = [];
      walkMap(find(doc.root, t), (n) => out.push(n.id));
      return out;
    };
    const covered = [...ids("居民企业"), find(doc.root, "与本机构有实际联系").id];
    const horiz = c.side === "down";
    for (const id of covered) {
      const p = r.placed.get(id)!;
      // 括号在堆叠方向上盖住两头的分支
      if (horiz) assert.ok(c.brace.x <= p.x + 0.5 && p.x + p.w <= c.brace.x + c.brace.w + 0.5, `${p.node.text}`);
      else assert.ok(c.brace.y <= p.y + 0.5 && p.y + p.h <= c.brace.y + c.brace.h + 0.5, `${p.node.text}`);
    }
    for (const p of r.placed.values()) {
      assert.ok(!overlap(p, c.brace), `括号压到 ${p.node.text}`);
      assert.ok(!overlap(p, c.label), `文字压到 ${p.node.text}`);
    }
    assert.ok(r.bounds.x <= c.label.x && c.label.x + c.label.w <= r.bounds.x + r.bounds.w + 0.5);
  });
}

test("文字比括住的一段高：共同上级的兄弟让开，不重叠", () => {
  const src = `# 根

- 上面
	- 很长很长很长很长很长很长很长很长的一个节点
- 中间
	- 甲 %%summary-to=s1 "一|二|三|四|五|六|七|八"%%
	- 乙 %%id=s1%%
		- 乙1
- 下面
	- 很长很长很长很长很长很长很长很长的又一个节点
`;
  for (const structure of ["logic-right", "tree-right"] as Structure[]) {
    const doc = parse(src);
    const r = layoutMap(doc.root, measure, { ...DEFAULT_LAYOUT, structure }, measureSummary);
    const c = r.crosses![0];
    assert.ok(c);
    for (const p of r.placed.values()) assert.ok(!overlap(p, c.label), `${structure}：文字压到 ${p.node.text}`);
  }
});

test("一头折叠起来：括号缩到看得见的那一头；终点不在了就不画", () => {
  const doc = parse(TAX);
  find(doc.root, "非居民企业").folded = true;
  let r = layoutMap(doc.root, measure, DEFAULT_LAYOUT, measureSummary);
  // 折到「非居民企业」：它是共同上级的子节点，还看得见，括到它为止
  const c = r.crosses![0];
  const p = r.placed.get(find(doc.root, "非居民企业").id)!;
  assert.ok(c.brace.y + c.brace.h >= p.y + p.h - 0.5);
  find(doc.root, "纳税义务人").folded = true;
  r = layoutMap(doc.root, measure, DEFAULT_LAYOUT, measureSummary);
  assert.equal(r.crosses, undefined);
  find(doc.root, "纳税义务人").folded = false;
  find(doc.root, "与本机构有实际联系").anchor = undefined;
  r = layoutMap(doc.root, measure, DEFAULT_LAYOUT, measureSummary);
  assert.equal(r.crosses, undefined);
});

test("思维导图：两头分在中心主题两边不画", () => {
  const doc = parse("# 根\n\n- 一 %%summary-to=s1%%\n- 二\n- 三\n- 四 %%id=s1%%\n");
  const r = layoutMap(doc.root, measure, { ...DEFAULT_LAYOUT, structure: "mindmap" }, measureSummary);
  assert.equal(r.crosses, undefined);
  const r2 = layoutMap(doc.root, measure, { ...DEFAULT_LAYOUT, structure: "logic-right" }, measureSummary);
  assert.equal(r2.crosses?.length, 1);
});

test("没有跨级概要时排版和以前一样（不多排一遍、不多字段）", () => {
  const doc = parse("# 根\n\n- 一\n\t- 甲\n- 二 %%summary=1 \"x\"%%\n");
  const r = layoutMap(doc.root, measure, DEFAULT_LAYOUT, measureSummary);
  assert.equal(r.crosses, undefined);
  assert.equal("crosses" in r, false);
});

test("括住的节点：前面那头的分支、中间的，到后面那头为止；后面那头的上级不算", () => {
  const doc = parse(TAX);
  const names = (a: string, b: string) => crossCovered(find(doc.root, a), find(doc.root, b)).map((n) => n.text);
  assert.deepEqual(names("居民企业", "与本机构有实际联系"), ["居民企业", "境内成立", "境外成立", "实际管理机构在中国", "与本机构有实际联系"]);
  // 反过来写一样
  assert.deepEqual(names("与本机构有实际联系", "居民企业"), names("居民企业", "与本机构有实际联系"));
  assert.deepEqual(names("境内成立", "境内有机构"), ["境内成立", "境外成立", "实际管理机构在中国", "境内有机构", "与本机构有实际联系", "无实际联系", "来源于境内所得", "来源于境外所得"]);
  // 一头在另一头的分支里：括外面那头整支
  assert.equal(names("非居民企业", "无实际联系").length, 8);
  // 折起来的不算
  find(doc.root, "无实际联系").folded = true;
  assert.ok(!names("境内成立", "境内有机构").includes("来源于境内所得"));
});

test("虚线：括号开口引回到边界节点那条边", () => {
  for (const structure of ["logic-right", "org-down", "mindmap"] as Structure[]) {
    const doc = parse(TAX);
    const r = layoutMap(doc.root, measure, { ...DEFAULT_LAYOUT, structure }, measureSummary);
    const c = r.crosses![0];
    const top = r.placed.get(find(doc.root, "境内成立").id)!;
    const last = r.placed.get(find(doc.root, "与本机构有实际联系").id)!;
    if (c.side === "down") {
      assert.equal(c.guides[0], top.y + top.h, structure);
      assert.equal(c.guides[1], last.y + last.h, structure);
    } else if (c.side === "right") {
      assert.equal(c.guides[0], top.x + top.w, structure);
      assert.equal(c.guides[1], last.x + last.w, structure);
    } else {
      assert.equal(c.guides[0], top.x, structure);
      assert.equal(c.guides[1], last.x, structure);
    }
  }
});
