import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  applyEdgeOutset,
  applySpineEndOutset,
  applySpineSegOutset,
  clampEdgeSpan,
  hasCustomBorder,
  MindMapCanvas,
  nodeBorderOutset,
} from "../../src/canvas";
import type { EdgeGeometry, Placed } from "../../src/layout";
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

const placedOf = (node: MindNode, overrides: Partial<Placed> = {}): Placed => ({
  node,
  x: 0,
  y: 0,
  w: 100,
  h: 40,
  side: "right",
  ...overrides,
});

test("hasCustomBorder 与 nodeBorderOutset：边框宽度、隐藏、表格格子、框图与拼合卡片、PDF++ 优先级", () => {
  const plain = createNode({ parent: null, text: "默认" });
  const colorOnly = createNode({ parent: null, text: "只设色", borderColor: "blue" });
  const styleOnly = createNode({ parent: null, text: "虚线", borderStyle: "dashed" });
  const width2 = createNode({ parent: null, text: "2px", borderWidth: 2 });
  const none = createNode({ parent: null, text: "无框", borderStyle: "none" });
  const hidden = createNode({ parent: null, text: "隐藏", borderColor: "red", borderWidth: 3, hidden: true });

  assert.equal(hasCustomBorder(plain), false);
  assert.equal(hasCustomBorder(colorOnly), true);
  assert.equal(hasCustomBorder(styleOnly), true);
  assert.equal(hasCustomBorder(none), false);
  assert.equal(hasCustomBorder(hidden), false);

  assert.equal(nodeBorderOutset(placedOf(plain)), 0);
  assert.equal(nodeBorderOutset(placedOf(plain), true), 2);
  assert.equal(nodeBorderOutset(placedOf(colorOnly)), 1.5);
  assert.equal(nodeBorderOutset(placedOf(colorOnly), true), 1.5);
  assert.equal(nodeBorderOutset(placedOf(styleOnly)), 1.5);
  assert.equal(nodeBorderOutset(placedOf(width2)), 2);
  assert.equal(nodeBorderOutset(placedOf(none), true), 0);
  assert.equal(nodeBorderOutset(placedOf(hidden), true), 0);

  // 树状表格格子与框图大框返回 0
  assert.equal(nodeBorderOutset(placedOf(width2, { cell: "root" }), true), 0);
  assert.equal(nodeBorderOutset(placedOf(width2, { panel: { root: "root", frame: { x: -12, y: -12, w: 124, h: 80 } } }), true), 0);

  // 框图叶卡片与展开备注拼合卡片仍使用外描边，正常外推
  assert.equal(nodeBorderOutset(placedOf(width2, { panel: { root: "root" } })), 2);
  assert.equal(nodeBorderOutset(placedOf(colorOnly, { card: 48 })), 1.5);
  assert.equal(nodeBorderOutset(placedOf(plain, { card: 48 }), true), 2);
});

test("clampEdgeSpan：正反向正常外推、极窄间距按比例钳位不反转、零值保持原样", () => {
  assert.deepEqual(clampEdgeSpan(100, 140, 2, 3), [102, 137]);
  assert.deepEqual(clampEdgeSpan(140, 100, 2, 3), [138, 103]);
  assert.deepEqual(clampEdgeSpan(100, 104, 3, 3), [102, 102]);
  assert.deepEqual(clampEdgeSpan(100, 103, 2, 4), [101, 101]);
  assert.deepEqual(clampEdgeSpan(100, 100, 2, 2), [100, 100]);
  assert.deepEqual(clampEdgeSpan(100, 140, 0, 0), [100, 140]);
});

test("applyEdgeOutset：全部 7 种方向、stem 区分独立备注与拼合卡片、entry 钳位与下划线保持", () => {
  const n = createNode({ parent: null, text: "n" });
  const mk = (side: Placed["side"], coords: [number, number, number, number], pO: Partial<Placed> = {}, cO: Partial<Placed> = {}): EdgeGeometry => ({
    parent: placedOf(n, pO),
    child: placedOf(n, { side, ...cO }),
    x1: coords[0],
    y1: coords[1],
    x2: coords[2],
    y2: coords[3],
  });

  // right / left（含 entry 钳位和 anchorBottom 跳过外推）
  const r = applyEdgeOutset(mk("right", [100, 20, 140, 20]), 1, 2);
  assert.deepEqual([r.x1, r.x2], [101, 138]);
  const rEntry = applyEdgeOutset(mk("right", [100, 20, 140, 20], {}, { entry: 139 }), 1, 3);
  assert.deepEqual([rEntry.x1, rEntry.x2], [101, 139]);
  const rBot = applyEdgeOutset(mk("right", [100, 20, 140, 40]), 2, 3, true, true);
  assert.deepEqual([rBot.x1, rBot.x2], [100, 140]);

  const l = applyEdgeOutset(mk("left", [140, 20, 100, 20]), 2, 1);
  assert.deepEqual([l.x1, l.x2], [138, 101]);
  const lEntry = applyEdgeOutset(mk("left", [140, 20, 100, 20], {}, { entry: 101 }), 2, 3);
  assert.deepEqual([lEntry.x1, lEntry.x2], [138, 101]);

  // down / up（stem 为独立备注框时不外推，为拼合卡片时正常外推）
  const dPlain = applyEdgeOutset(mk("down", [50, 40, 50, 80]), 2, 3);
  assert.deepEqual([dPlain.y1, dPlain.y2], [42, 77]);
  const dNote = applyEdgeOutset(mk("down", [50, 76, 50, 120], { stem: 36 }), 2, 3);
  assert.deepEqual([dNote.y1, dNote.y2], [76, 117]);
  const dCard = applyEdgeOutset(mk("down", [50, 80, 50, 120], { stem: 40, card: 40 }), 2, 3);
  assert.deepEqual([dCard.y1, dCard.y2], [82, 117]);
  const dEntry = applyEdgeOutset(mk("down", [50, 40, 50, 80], {}, { entry: 79 }), 2, 3);
  assert.deepEqual([dEntry.y1, dEntry.y2], [42, 79]);

  const uNote = applyEdgeOutset(mk("up", [50, 100, 50, 60], {}, { stem: 36 }), 2, 3);
  assert.deepEqual([uNote.y1, uNote.y2], [98, 60]);
  const uCard = applyEdgeOutset(mk("up", [50, 100, 50, 60], {}, { stem: 40, card: 40 }), 2, 3);
  assert.deepEqual([uCard.y1, uCard.y2], [98, 63]);
  const uEntry = applyEdgeOutset(mk("up", [50, 100, 50, 60], {}, { entry: 61 }), 2, 3);
  assert.deepEqual([uEntry.y1, uEntry.y2], [98, 61]);

  // tree / tree-up
  const tr = applyEdgeOutset(mk("tree", [16, 40, 32, 80]), 2, 3);
  assert.deepEqual([tr.y1, tr.x2], [42, 29]);
  const trBot = applyEdgeOutset(mk("tree", [16, 40, 32, 80], { stem: 30 }), 2, 3, false, true);
  assert.deepEqual([trBot.y1, trBot.x2], [40, 32]);
  const tu = applyEdgeOutset(mk("tree-up", [16, 80, 32, 40]), 2, 3);
  assert.deepEqual([tu.y1, tu.x2], [78, 29]);

  // rib（仅子节点端收回）
  const rb = applyEdgeOutset(mk("rib", [10, 50, 40, 50]), 4, 2);
  assert.deepEqual([rb.x1, rb.x2], [10, 38]);
  const rbL = applyEdgeOutset(mk("rib", [80, 50, 40, 50]), 4, 2);
  assert.deepEqual([rbL.x1, rbL.x2], [80, 42]);
  const rbBot = applyEdgeOutset(mk("rib", [10, 50, 40, 50]), 4, 2, false, true);
  assert.deepEqual([rbBot.x1, rbBot.x2], [10, 40]);
});

test("applySpineSegOutset 与 applySpineEndOutset：时间轴与鱼骨图主轴/斜骨/箭头外推", () => {
  const n = createNode({ parent: null, text: "n" });
  const prevCard = placedOf(n, { card: 30 });
  const childUp = placedOf(n, { side: "up", y: -100, h: 40 });

  // 横向时间轴
  assert.deepEqual(applySpineSegOutset({ x1: 100, y1: 0, x2: 140, y2: 0 }, false, undefined, undefined, 2, 3), { x1: 102, y1: 0, x2: 137, y2: 0 });
  assert.deepEqual(applySpineEndOutset({ x1: 200, y1: 0, x2: 260, y2: 0 }, false, undefined, 2), { x1: 202, y1: 0, x2: 260, y2: 0 });

  // 纵向时间轴（含拼合备注卡片）
  assert.deepEqual(applySpineSegOutset({ x1: 0, y1: 40, x2: 0, y2: 120 }, false, prevCard, childUp, 2, 3), { x1: 0, y1: 72, x2: 0, y2: 117 });
  assert.deepEqual(applySpineEndOutset({ x1: 0, y1: 40, x2: 0, y2: 120 }, false, prevCard, 2), { x1: 0, y1: 72, x2: 0, y2: 120 });

  // 鱼骨图斜骨：贴外框按倾角回退，不贴外框（如独立备注在下面）保持原样
  const boneHitUp = applySpineSegOutset({ x1: 0, y1: 0, x2: -60, y2: -60 }, true, undefined, childUp, 0, 3);
  assert.deepEqual(boneHitUp, { x1: 0, y1: 0, x2: -57, y2: -57 });
  const childDown = placedOf(n, { side: "down", y: 60, h: 40 });
  const boneHitDown = applySpineSegOutset({ x1: 0, y1: 0, x2: 30, y2: 60 }, true, undefined, childDown, 0, 3);
  assert.deepEqual(boneHitDown, { x1: 0, y1: 0, x2: 28.5, y2: 57 });
  const boneMiss = applySpineSegOutset({ x1: 0, y1: 0, x2: -60, y2: -60 }, true, undefined, placedOf(n, { side: "up", y: -120, h: 40 }), 0, 3);
  assert.deepEqual(boneMiss, { x1: 0, y1: 0, x2: -60, y2: -60 });

  // 鱼骨图主骨箭头：无框原样，有框叠加 arrowTipPad 且极短不反转
  assert.deepEqual(applySpineEndOutset({ x1: -200, y1: 0, x2: -40, y2: 0 }, true, undefined, 0, 1.5), { x1: -200, y1: 0, x2: -40, y2: 0 });
  assert.deepEqual(applySpineEndOutset({ x1: -200, y1: 0, x2: -40, y2: 0 }, true, undefined, 2, 1.5), { x1: -200, y1: 0, x2: -43.5, y2: 0 });
  assert.deepEqual(applySpineEndOutset({ x1: 200, y1: 0, x2: 40, y2: 0 }, true, undefined, 2, 1.5), { x1: 200, y1: 0, x2: 43.5, y2: 0 });
  assert.deepEqual(applySpineEndOutset({ x1: -42, y1: 0, x2: -40, y2: 0 }, true, undefined, 2, 1.5), { x1: -42, y1: 0, x2: -42, y2: 0 });
});

test("styles.css：.mm-edge 端点改为 butt 且拐角保留 round", () => {
  const css = readFileSync("styles.css", "utf8");
  const m = /\.mm-edge\s*\{([^}]*)\}/.exec(css);
  assert.ok(m, "未找到 .mm-edge 样式块");
  assert.match(m[1], /stroke-linecap:\s*butt\s*;/);
  assert.match(m[1], /stroke-linejoin:\s*round\s*;/);
});
