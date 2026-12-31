import assert from "node:assert/strict";
import test from "node:test";
import { MindMapCanvas } from "../../src/canvas";
import { getLocale, setLocale, t } from "../../src/i18n";
import { parseMarkdown, serializeMarkdown } from "../../src/markdown";
import { NODE_MAX_WIDTH, NODE_MIN_WIDTH, type MindDoc, type MindNode } from "../../src/model";

function makeCanvas(doc: MindDoc, opts?: {
  editable?: boolean;
  focusRoot?: MindNode | null;
  els?: Map<string, { offsetWidth: number }>;
  sizes?: Map<string, { w: number; h: number }>;
}) {
  const canvas = Object.create(MindMapCanvas.prototype) as MindMapCanvas;
  const counts = { render: 0, notify: 0 };
  Object.assign(canvas, {
    doc,
    focusRoot: opts?.focusRoot ?? null,
    opts: { editable: opts?.editable ?? true },
    els: opts?.els,
    sizes: opts?.sizes,
    render: () => {
      counts.render++;
    },
    notify: () => {
      counts.notify++;
    },
  });
  return { canvas, counts };
}

test("styleTargets：sibling 与 level 范围过滤（常规、独生、根、聚焦、自由主题、概要主题）", () => {
  const src =
    "# 中心\n\n" +
    "## 甲\n" +
    "- 甲一\n" +
    "- 甲二\n" +
    "- 甲概要 %%summary-topic=2%%\n\n" +
    "## 乙\n" +
    "- 乙一\n" +
    "- 乙二\n\n" +
    "## 丙\n" +
    "- 丙独生\n\n" +
    "## 自由 %%float x=100 y=0%%\n" +
    "- 自由子一\n" +
    "- 自由子二\n";
  const doc = parseMarkdown(src, { fallbackTitle: "" });
  const [a, b, c, fl] = doc.root.children;
  const [a1] = a.children;
  const sumTopic = a1.summary!.topic!;
  const [b1] = b.children;
  const [c1] = c.children;
  const [f1] = fl.children;
  const { canvas } = makeCanvas(doc);

  const names = (list: MindNode[]) => list.map((n) => n.text);

  assert.deepEqual(names(canvas.styleTargets(a1, "sibling")), ["甲二"]);
  assert.deepEqual(names(canvas.styleTargets(c1, "sibling")), []);
  assert.deepEqual(names(canvas.styleTargets(doc.root, "sibling")), []);
  assert.deepEqual(names(canvas.styleTargets(doc.root, "level")), []);

  // 主主题的 sibling 排除自由主题；自由主题自身 sibling 为空，但其子节点之间可以互相应用
  assert.deepEqual(names(canvas.styleTargets(a, "sibling")), ["乙", "丙"]);
  assert.deepEqual(names(canvas.styleTargets(fl, "sibling")), []);
  assert.deepEqual(names(canvas.styleTargets(f1, "sibling")), ["自由子二"]);
  assert.deepEqual(names(canvas.styleTargets(fl, "level")), ["甲", "乙", "丙"]);

  // 概要主题自身 sibling 为空，且不出现在任何目标里
  assert.deepEqual(names(canvas.styleTargets(sumTopic, "sibling")), []);
  assert.deepEqual(names(canvas.styleTargets(a1, "level")), ["甲二", "乙一", "乙二", "丙独生", "自由子一", "自由子二"]);

  // 聚焦分支后仅限定在聚焦子树内
  const { canvas: focused } = makeCanvas(doc, { focusRoot: b });
  assert.deepEqual(names(focused.styleTargets(b, "sibling")), []);
  assert.deepEqual(names(focused.styleTargets(b, "level")), []);
  assert.deepEqual(names(focused.styleTargets(b1, "sibling")), ["乙二"]);
  assert.deepEqual(names(focused.styleTargets(b1, "level")), ["乙二"]);
  assert.deepEqual(names(focused.styleTargets(a1, "sibling")), []);
  assert.deepEqual(names(focused.styleTargets(a1, "level")), []);

  // 文件名当中心主题时同样返回空
  const noH1 = parseMarkdown("## 甲\n- 甲一\n\n## 乙\n- 乙一\n", { fallbackTitle: "无标题" });
  const { canvas: fileRootCanvas } = makeCanvas(noH1);
  assert.deepEqual(fileRootCanvas.styleTargets(noH1.root, "sibling"), []);
  assert.deepEqual(fileRootCanvas.styleTargets(noH1.root, "level"), []);
  assert.deepEqual(names(fileRootCanvas.styleTargets(noH1.root.children[0], "sibling")), ["乙"]);
});

test("applyWidth：手动宽度套用、渲染一次通知一次、序列化正确", () => {
  const doc = parseMarkdown("# 根\n- 来源 %%w=240%%\n- 目标A %%w=120%%\n- 目标B\n", { fallbackTitle: "" });
  const [src, a, b] = doc.root.children;
  const { canvas, counts } = makeCanvas(doc);

  canvas.applyWidth(src, [a, b]);
  assert.equal(a.width, 240);
  assert.equal(b.width, 240);
  assert.deepEqual(counts, { render: 1, notify: 1 });
  assert.equal(serializeMarkdown(doc), "# 根\n- 来源 %%w=240%%\n- 目标A %%w=240%%\n- 目标B %%w=240%%\n");

  // 已经是同样宽度：不触发 render / notify
  canvas.applyWidth(src, [a, b]);
  assert.deepEqual(counts, { render: 1, notify: 1 });
});

test("applyWidth：自动宽度源按当前渲染宽度锁定，夹取与取整，sizes 兜底，无测量时恢复自动", () => {
  const doc = parseMarkdown("# 根\n- 自动源\n- 目标A %%w=120%%\n- 目标B\n", { fallbackTitle: "" });
  const [src, a, b] = doc.root.children;

  // offsetWidth 正常值
  const c1 = makeCanvas(doc, { els: new Map([[src.id, { offsetWidth: 186 }]]) });
  c1.canvas.applyWidth(src, [a, b]);
  assert.equal(src.width, undefined);
  assert.equal(a.width, 186);
  assert.equal(b.width, 186);
  assert.deepEqual(c1.counts, { render: 1, notify: 1 });

  // 夹取到最小值 NODE_MIN_WIDTH
  const cMin = makeCanvas(doc, { els: new Map([[src.id, { offsetWidth: 42 }]]) });
  cMin.canvas.applyWidth(src, [a]);
  assert.equal(a.width, NODE_MIN_WIDTH);

  // 夹取到最大值 NODE_MAX_WIDTH
  const cMax = makeCanvas(doc, { els: new Map([[src.id, { offsetWidth: 5000 }]]) });
  cMax.canvas.applyWidth(src, [a]);
  assert.equal(a.width, NODE_MAX_WIDTH);

  // els 不可用时回退到 sizes 并四舍五入
  const cSizes = makeCanvas(doc, { sizes: new Map([[src.id, { w: 185.6, h: 32 }]]) });
  cSizes.canvas.applyWidth(src, [a, b]);
  assert.equal(a.width, 186);
  assert.equal(b.width, 186);

  // 无 DOM 且无 sizes 时回退为清除手动宽度
  const cHeadless = makeCanvas(doc);
  cHeadless.canvas.applyWidth(src, [a, b]);
  assert.equal(a.width, undefined);
  assert.equal(b.width, undefined);
  assert.deepEqual(cHeadless.counts, { render: 1, notify: 1 });

  // 已经是 undefined 再调不重复通知
  cHeadless.canvas.applyWidth(src, [a, b]);
  assert.deepEqual(cHeadless.counts, { render: 1, notify: 1 });
});

test("applyWidth：只读、文件名中心主题、概要主题保护", () => {
  const doc = parseMarkdown("# 根\n- 来源 %%w=200%%\n- 目标 %%w=120%%\n- 概要 %%summary-topic=2%%\n", { fallbackTitle: "" });
  const [src, target] = doc.root.children;
  const sumTopic = src.summary!.topic!;

  const ro = makeCanvas(doc, { editable: false });
  ro.canvas.applyWidth(src, [target]);
  assert.equal(target.width, 120);
  assert.deepEqual(ro.counts, { render: 0, notify: 0 });

  const rw = makeCanvas(doc);
  rw.canvas.applyWidth(src, [sumTopic]);
  assert.equal(sumTopic.width, undefined);
  assert.deepEqual(rw.counts, { render: 0, notify: 0 });

  const noH1 = parseMarkdown("## 甲\n- 甲一 %%w=120%%\n", { fallbackTitle: "文件名" });
  const fileRootC = makeCanvas(noH1, { els: new Map([[noH1.root.id, { offsetWidth: 180 }]]) });
  fileRootC.canvas.applyWidth(noH1.root, [noH1.root.children[0]]);
  assert.equal(noH1.root.children[0].width, undefined);
  assert.deepEqual(fileRootC.counts, { render: 0, notify: 0 });

  const otherSrc = noH1.root.children[0];
  otherSrc.width = 220;
  fileRootC.canvas.applyWidth(otherSrc, [noH1.root]);
  assert.equal(noH1.root.width, undefined);
  assert.deepEqual(fileRootC.counts, { render: 0, notify: 0 });
});

test("i18n：applyWidth 中英文文案齐全", () => {
  const prev = getLocale();
  try {
    setLocale("zh");
    assert.equal(t("menu.applyWidth"), "宽度应用到");
    assert.equal(t("menu.applyWidthSibling"), "同一父级的兄弟");
    assert.equal(t("menu.applyWidthLevel"), "同一层的所有主题");
    assert.equal(t("why.applyWidthSibling"), "同一父级下没有其他同级主题");
    assert.equal(t("why.applyWidthLevel"), "这一层没有别的主题");

    setLocale("en");
    assert.equal(t("menu.applyWidth"), "Apply width to");
    assert.equal(t("menu.applyWidthSibling"), "Siblings under the same parent");
    assert.equal(t("menu.applyWidthLevel"), "Every topic at this level");
    assert.equal(t("why.applyWidthSibling"), "No other siblings under the same parent");
    assert.equal(t("why.applyWidthLevel"), "No other topics on this level");
  } finally {
    setLocale(prev);
  }
});
