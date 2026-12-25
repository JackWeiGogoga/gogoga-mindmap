import assert from "node:assert/strict";
import test from "node:test";
import { MindMapCanvas } from "../../src/canvas";
import { formatMarker, parseMarkdown, serializeCopiedNodes, serializeMarkdown, splitMarker, subtreeToList } from "../../src/markdown";
import { preserveFormat } from "../../src/merge";
import { cloneTree, createNode, type MindNode } from "../../src/model";

const canonical = (text: string) => serializeMarkdown(parseMarkdown(text, { fallbackTitle: "" }));

test("节点边框标记：解析、序列化与往返（命名色 / 6位hex / 3位hex / #hex / 粗细 / 线型 / 组合）", () => {
  const src = [
    "---",
    "mindmap: true",
    "---",
    "",
    "# 中心",
    "%%bc=blue bw=2 bs=dashed%%",
    "",
    "## 子标题",
    "%%none bc=3b82f6 bw=1.5 fold%%",
    "",
    "- 命名色 %%bc=red%%",
    "- 三位hex %%bc=f0a bw=0.5 bs=solid%%",
    "- 粗虚线 %%bw=4 bs=dashed%%",
    "- 无边框 %%bs=none%%",
    "- 组合 %%none bc=green bw=3 bs=dashed w=240 fs=1.15%%",
    "",
  ].join("\n");
  const doc = parseMarkdown(src, { fallbackTitle: "" });
  assert.equal(doc.root.borderColor, "blue");
  assert.equal(doc.root.borderWidth, 2);
  assert.equal(doc.root.borderStyle, "dashed");

  const heading = doc.root.children[0];
  assert.equal(heading.color, "none");
  assert.equal(heading.borderColor, "#3b82f6");
  assert.equal(heading.borderWidth, 1.5);
  assert.equal(heading.borderStyle, undefined);
  assert.equal(heading.folded, true);

  const [named, hex3, thick, noBorder, combo] = heading.children;
  assert.equal(named.borderColor, "red");
  assert.equal(named.borderWidth, undefined);
  assert.equal(named.borderStyle, undefined);

  assert.equal(hex3.borderColor, "#f0a");
  assert.equal(hex3.borderWidth, 0.5);
  assert.equal(hex3.borderStyle, "solid");

  assert.equal(thick.borderColor, undefined);
  assert.equal(thick.borderWidth, 4);
  assert.equal(thick.borderStyle, "dashed");

  assert.equal(noBorder.borderStyle, "none");
  assert.equal(noBorder.borderColor, undefined);
  assert.equal(noBorder.borderWidth, undefined);

  assert.equal(combo.color, "none");
  assert.equal(combo.borderColor, "green");
  assert.equal(combo.borderWidth, 3);
  assert.equal(combo.borderStyle, "dashed");
  assert.equal(combo.width, 240);
  assert.equal(combo.textScale, 1.15);

  assert.equal(serializeMarkdown(doc), src);

  // 读的时候带 # 也认，写回时去掉 #（不触发 Obsidian 标签索引）
  const withHash = parseMarkdown("# 根\n- 项 %%bc=#3B82F6 bw=2%%\n", { fallbackTitle: "" });
  assert.equal(withHash.root.children[0].borderColor, "#3b82f6");
  assert.equal(serializeMarkdown(withHash), "# 根\n- 项 %%bc=3b82f6 bw=2%%\n");
});

test("未设置边框时不写任何边框标记，且 preserveFormat 保持旧笔记逐字节不变", () => {
  const plain = "---\nmindmap: true\n---\n\n# 标题\n\n- 甲\n  \n- 乙 %%blue fold%%\n";
  const doc = parseMarkdown(plain, { fallbackTitle: "" });
  assert.equal(formatMarker(doc.root.children[0]), "");
  assert.equal(formatMarker(doc.root.children[1]), " %%blue fold%%");
  assert.equal(preserveFormat(plain, serializeMarkdown(doc), canonical), plain);

  doc.root.children[0].borderColor = "blue";
  const updated = preserveFormat(plain, serializeMarkdown(doc), canonical);
  assert.equal(updated, "---\nmindmap: true\n---\n\n# 标题\n\n- 甲 %%bc=blue%%\n  \n- 乙 %%blue fold%%\n");
});

test("非法边框标记整段当普通文字，不吞节点文字", () => {
  const invalids = [
    "%%bc=none%%",
    "%%bc=unknown%%",
    "%%bc=12345%%",
    "%%bw=0%%",
    "%%bw=-1%%",
    "%%bw=5%%",
    "%%bw=abc%%",
    "%%bw=1.234%%",
    "%%bs=dotted%%",
    "%%bc=red bs=dotted%%",
  ];
  for (const raw of invalids) {
    const line = `文字 ${raw}`;
    const res = splitMarker(line);
    assert.equal(res.text, line, raw);
    assert.equal(res.marker.borderColor, undefined, raw);
    assert.equal(res.marker.borderWidth, undefined, raw);
    assert.equal(res.marker.borderStyle, undefined, raw);
  }
});

test("bs=none 清除 borderColor 和 borderWidth（splitMarker / createNode / mergeMarker），下一行覆盖时解除 none", () => {
  const parsed = splitMarker("项 %%bc=red bw=2 bs=none%%");
  assert.equal(parsed.marker.borderStyle, "none");
  assert.equal(parsed.marker.borderColor, undefined);
  assert.equal(parsed.marker.borderWidth, undefined);

  const created = createNode({ parent: null, text: "x", borderStyle: "none", borderColor: "blue", borderWidth: 3 });
  assert.equal(created.borderStyle, "none");
  assert.equal(created.borderColor, undefined);
  assert.equal(created.borderWidth, undefined);
  assert.equal(formatMarker(created), " %%bs=none%%");

  // 标题行写旧标记，下一行写 bs=none -> 清除颜色和粗细
  const h1 = parseMarkdown("## 标题 %%bc=red bw=2%%\n%%bs=none%%\n", { fallbackTitle: "" }).root.children[0];
  assert.equal(h1.borderStyle, "none");
  assert.equal(h1.borderColor, undefined);
  assert.equal(h1.borderWidth, undefined);

  // 标题行写 bs=none，下一行写 bc=blue -> 解除 none 并保留新颜色
  const h2 = parseMarkdown("## 标题 %%bs=none%%\n%%bc=blue bw=2%%\n", { fallbackTitle: "" }).root.children[0];
  assert.equal(h2.borderStyle, undefined);
  assert.equal(h2.borderColor, "blue");
  assert.equal(h2.borderWidth, 2);

  // 标题行写 bc=red，下一行写 bs=dashed -> 合并保留 bc=red
  const h3 = parseMarkdown("## 标题 %%bc=red%%\n%%bs=dashed%%\n", { fallbackTitle: "" }).root.children[0];
  assert.equal(h3.borderColor, "red");
  assert.equal(h3.borderStyle, "dashed");
});

test("cloneTree 与复制/序列化保留边框属性，plain 模式去掉标记", () => {
  const doc = parseMarkdown("# 根\n- 甲 %%none bc=purple bw=2 bs=dashed%%\n- 乙 %%bs=none%%\n", { fallbackTitle: "" });
  const copy = cloneTree(doc.root);
  assert.equal(copy.children[0].borderColor, "purple");
  assert.equal(copy.children[0].borderWidth, 2);
  assert.equal(copy.children[0].borderStyle, "dashed");
  assert.equal(copy.children[1].borderStyle, "none");

  copy.children[0].borderColor = "red";
  assert.equal(doc.root.children[0].borderColor, "purple");

  const copied = serializeCopiedNodes(doc.root.children);
  assert.match(copied, /- 甲 %%none bc=purple bw=2 bs=dashed%%/);
  assert.match(copied, /- 乙 %%bs=none%%/);
  assert.equal(subtreeToList(doc.root.children[0], "\t", true), "- 甲\n");
});

test("applyStyle 同步并清除节点边框属性（含 bs=none）", () => {
  const doc = parseMarkdown("# 根\n- 来源 %%bc=blue bw=2 bs=dashed%%\n- 目标A %%bc=red bw=3%%\n- 目标B %%bs=none%%\n- 无边框源 %%bs=none%%\n- 默认源\n", { fallbackTitle: "" });
  const [src, a, b, noneSrc, defaultSrc] = doc.root.children;
  const canvas = Object.create(MindMapCanvas.prototype) as MindMapCanvas;
  let rendered = 0;
  let notified = 0;
  Object.assign(canvas, {
    opts: { editable: true },
    render: () => { rendered++; },
    notify: () => { notified++; },
  });

  canvas.applyStyle(src, [a, b]);
  for (const n of [a, b] as MindNode[]) {
    assert.equal(n.borderColor, "blue");
    assert.equal(n.borderWidth, 2);
    assert.equal(n.borderStyle, "dashed");
  }
  assert.equal(rendered, 1);
  assert.equal(notified, 1);

  canvas.applyStyle(noneSrc, [a]);
  assert.equal(a.borderStyle, "none");
  assert.equal(a.borderColor, undefined);
  assert.equal(a.borderWidth, undefined);

  canvas.applyStyle(defaultSrc, [a, b]);
  for (const n of [a, b] as MindNode[]) {
    assert.equal(n.borderStyle, undefined);
    assert.equal(n.borderColor, undefined);
    assert.equal(n.borderWidth, undefined);
  }
});
