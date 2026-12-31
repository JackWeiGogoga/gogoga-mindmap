import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { MindMapCanvas } from "../../src/canvas";
import { parseMarkdown, serializeCopiedNodes, serializeMarkdown } from "../../src/markdown";
import {
  cloneTree,
  handSummaryOver,
  hideNode,
  insertParents,
  isNodeInDoc,
  moveNode,
  pruneRels,
  removeNode,
  removeNodeKeepChildren,
  setGroupRange,
  walkAll,
  type MindNode,
} from "../../src/model";
import { docToXmind, packXmind, writeZip } from "../../src/xmind-export";
import { parseXmind, xmindSheetToDoc, xmindSheetToMarkdown } from "../../src/xmind";

// GitHub #116：普通概要框与跨分支概要框直连关联线，以及概要主题关联线 3+1 个 bug 回归
const parse = (t: string) => parseMarkdown(t, { fallbackTitle: "" });
const find = (root: MindNode, text: string): MindNode => {
  const all: MindNode[] = [];
  walkAll(root, (n) => all.push(n));
  const hit = all.find((n) => n.text === text);
  assert.ok(hit, `node not found: ${text}`);
  return hit;
};

const MIXED = `# T

## 甲
%%box=2 "框" summary=2 "普通概要" summary-to=r2 "跨分支" id=r1 rel=r2 id=_box1 rel=_sum1 id=_sum1 rel=_xsum1 "到跨" line=straight arrow=both id=_xsum1 rel=r1 "回甲"%%

## 乙

## 丙
%%id=r2 rel=_sum1 rel=_xsum1%%
`;

test("普通概要、跨分支概要与节点 / 外框同节点混用：顺序固定、解析写回一字不差", () => {
  const doc = parse(MIXED);
  const [a, , c] = doc.root.children;
  assert.equal(a.anchor, "r1");
  assert.deepEqual(a.rels, [{ to: "r2", label: "" }]);
  assert.equal(a.box?.anchor, "_box1");
  assert.deepEqual(a.box?.rels, [{ to: "_sum1", label: "" }]);
  assert.equal(a.summary?.anchor, "_sum1");
  assert.deepEqual(a.summary?.rels, [{ to: "_xsum1", label: "到跨", arrow: "both", shape: "straight" }]);
  assert.equal(a.xsummary?.anchor, "_xsum1");
  assert.deepEqual(a.xsummary?.rels, [{ to: "r1", label: "回甲" }]);
  assert.equal(c.anchor, "r2");
  assert.deepEqual(c.rels, [{ to: "_sum1", label: "" }, { to: "_xsum1", label: "" }]);
  assert.equal(serializeMarkdown(doc), MIXED);
});

test("节点上没有 summary / summary-to 时，_sum1 / _xsum1 当作普通节点标识", () => {
  const src = `# T

- 甲 %%id=_sum1 rel=x%%
- 乙 %%id=_xsum1 rel=y%%
- 丙 %%id=x summary "有概要"%%
- 丁 %%id=y%%
`;
  const doc = parse(src);
  const [a, b, c] = doc.root.children;
  assert.equal(a.anchor, "_sum1");
  assert.equal(a.rels?.length, 1);
  assert.equal(b.anchor, "_xsum1");
  assert.equal(b.rels?.length, 1);
  assert.equal(c.summary?.anchor, undefined);
});

test("改范围换起始节点、删/移/隐藏/仅删节点本身：带线普通概要不丢", () => {
  const base = `# T

- 甲 %%summary=3 "组" id=_sum1 rel=r1%%
\t- 甲一
\t- 甲二
- 乙
- 丙
- 丁 %%id=r1 rel=_sum1%%
`;
  // 改范围换起始节点
  let doc = parse("# T\n\n- 甲\n- 乙 %%summary=2 \"组\" id=_sum1 rel=r1%%\n- 丙\n- 丁 %%id=r1 rel=_sum1%%\n");
  setGroupRange(doc.root.children[1], "summary", 0, 2);
  assert.equal(serializeMarkdown(doc), "# T\n\n- 甲 %%summary=3 \"组\" id=_sum1 rel=r1%%\n- 乙\n- 丙\n- 丁 %%id=r1 rel=_sum1%%\n");

  // 删掉前两个：交给留下的丙
  doc = parse(base);
  handSummaryOver([doc.root.children[0], doc.root.children[1]]);
  removeNode(doc.root.children[0]);
  removeNode(doc.root.children[0]);
  assert.equal(serializeMarkdown(doc), "# T\n\n- 丙 %%summary \"组\" id=_sum1 rel=r1%%\n- 丁 %%id=r1 rel=_sum1%%\n");

  // 整组移走：不交接，跟着起始节点走
  doc = parse(base);
  const three = doc.root.children.slice(0, 3);
  handSummaryOver(three);
  assert.equal(doc.root.children[0].summary?.span, 3);
  const to = find(doc.root, "丁");
  for (const n of three) moveNode(n, to, to.children.length, doc.style);
  assert.ok(serializeMarkdown(doc).includes("\t- 甲 %%summary=3 \"组\" id=_sum1 rel=r1%%"));

  // 仅删起始节点本身：交给接上来的第一个子节点
  doc = parse(base);
  removeNodeKeepChildren(doc.root.children[0], doc.style);
  assert.equal(serializeMarkdown(doc), "# T\n\n- 甲一 %%summary=4 \"组\" id=_sum1 rel=r1%%\n- 甲二\n- 乙\n- 丙\n- 丁 %%id=r1 rel=_sum1%%\n");

  // 隐藏起始节点：交给下一个兄弟
  doc = parse(base);
  hideNode(doc.root.children[0]);
  assert.equal(serializeMarkdown(doc), "# T\n\n- 甲 %%hide%%\n\t- 甲一\n\t- 甲二\n- 乙 %%summary=2 \"组\" id=_sum1 rel=r1%%\n- 丙\n- 丁 %%id=r1 rel=_sum1%%\n");

  // 没连线的普通概要不交给下一位（维持原有行为）
  doc = parse("# T\n\n- 甲 %%summary=2 \"无\"%%\n- 乙\n");
  handSummaryOver([doc.root.children[0]]);
  assert.equal(doc.root.children[0].summary?.span, 2);
});

test("插入父节点合并两个普通概要（纯文本+纯文本、纯文本+概要主题）：线都保留并改指", () => {
  // 纯文本 + 纯文本
  let doc = parse('# T\n\n- 甲 %%summary "一" id=_sum1 rel=r1%%\n- 乙 %%summary "二" id=_sum2 rel=r1%%\n- 丙 %%id=r1 rel=_sum1 rel=_sum2%%\n');
  insertParents(doc.root.children.slice(0, 2), doc.style);
  const wrap1 = doc.root.children[0];
  assert.ok(wrap1.summary?.anchor);
  assert.equal(wrap1.summary.rels?.length, 2);
  assert.deepEqual(find(doc.root, "丙").rels?.map((r) => r.to), [wrap1.summary.anchor, wrap1.summary.anchor]);

  // 纯文本 + 概要主题
  doc = parse('# T\n\n- 甲 %%summary "一" id=_sum1 rel=r1%%\n- 乙\n- 主题 %%summary-topic=1 id=r2 rel=r1%%\n- 丙 %%id=r1 rel=_sum1 rel=r2%%\n');
  insertParents([doc.root.children[0], doc.root.children[1]], doc.style);
  const wrap2 = doc.root.children[0];
  const topic = wrap2.summary?.topic;
  assert.ok(topic);
  assert.equal(topic.anchor, "r2");
  assert.equal(topic.rels?.length, 2);
  assert.deepEqual(find(doc.root, "丙").rels?.map((r) => r.to), ["r2", "r2"]);
});

test("cloneTree 深拷贝 summary / xsummary 的 rels、c、c1、c2", () => {
  const doc = parse('# T\n\n- 甲 %%summary "S" id=_sum1 rel=r1 c1=1,2 c2=3,4 summary-to=r1 "X" id=_xsum1 rel=r1 c=5,6%%\n- 乙 %%id=r1%%\n');
  const copy = cloneTree(doc.root);
  copy.children[0].summary!.rels![0].c1!.x = 99;
  copy.children[0].xsummary!.rels![0].c!.y = 88;
  assert.equal(doc.root.children[0].summary!.rels![0].c1!.x, 1);
  assert.equal(doc.root.children[0].xsummary!.rels![0].c!.y, 6);
});

test("pruneRels：先清失效跨分支概要，再收 anchors，防止指向死 _xsumN 的外链漏删", () => {
  const doc = parse('# T\n\n- 甲 %%summary-to=r1 "跨" id=_xsum1 rel=r2%%\n- 乙 %%id=r1%%\n- 自由 %%id=r2 rel=_xsum1%%\n');
  removeNode(find(doc.root, "乙"));
  pruneRels(doc.root);
  assert.equal(find(doc.root, "甲").xsummary, undefined);
  const free = find(doc.root, "自由");
  assert.equal(free.rels, undefined, "指向失效 _xsum1 的外链必须被删掉");
  assert.equal(free.anchor, undefined, "不再被任何线引用的 r2 也应清掉");
});

function clipboardCanvas(text: string) {
  const doc = parse(text);
  const selected = new Set<MindNode>();
  const canvas = Object.create(MindMapCanvas.prototype) as MindMapCanvas;
  Object.assign(canvas, {
    doc,
    selected,
    opts: { editable: true, copyPlain: () => false },
    select() {},
    render() {},
    notify() {},
  });
  return {
    canvas,
    doc,
    copy(nodes: MindNode[], target: MindNode) {
      nodes.forEach((n) => selected.add(n));
      const text = canvas.copySelection();
      assert.ok(text);
      selected.clear();
      Object.assign(canvas, { primary: target });
      assert.ok(canvas.pasteText(text));
      return target.children.slice(-nodes.length);
    },
  };
}

test("复制粘贴：普通概要整组保留、部分剥离；跨分支概要成对保留、半截剥离", () => {
  // 普通概要：整组复制保留并重编号，只复制一半剥离
  const src = '# T\n\n- 甲 %%summary=2 "S" id=_sum1 rel=r1%%\n- 乙\n- 丙 %%id=r1 rel=_sum1%%\n- 粘贴处\n';
  const { doc, copy } = clipboardCanvas(src);
  const [a, b, c, target] = doc.root.children;
  const [partialA, partialC] = copy([a, c], target);
  assert.equal(partialA.summary?.anchor, undefined);
  assert.equal(partialA.summary?.rels, undefined);
  assert.equal(partialC.rels, undefined);
  const [fullA, , fullC] = copy([a, b, c], target);
  assert.notEqual(fullA.summary?.anchor, "_sum1");
  assert.deepEqual(fullA.summary?.rels?.map((r) => r.to), [fullC.anchor]);
  assert.deepEqual(fullC.rels?.map((r) => r.to), [fullA.summary?.anchor]);

  // 跨分支概要：只有两端都在复制批内才保留连线
  const xsrc = '# T\n\n- 甲 %%summary-to=r1 "X" id=_xsum1 rel=r2%%\n- 乙 %%id=r1%%\n- 丙 %%id=r2 rel=_xsum1%%\n- 粘贴处\n';
  const c2 = clipboardCanvas(xsrc);
  const [xa, xb, xc, xtarget] = c2.doc.root.children;
  const [halfA, halfC] = c2.copy([xa, xc], xtarget);
  assert.equal(halfA.xsummary, undefined);
  assert.equal(halfC.rels, undefined);
  const [pairA, pairB, pairC] = c2.copy([xa, xb, xc], xtarget);
  assert.ok(pairA.xsummary?.anchor);
  assert.notEqual(pairA.xsummary.anchor, "_xsum1");
  assert.equal(pairA.xsummary.to, pairB.anchor);
  assert.deepEqual(pairA.xsummary.rels?.map((r) => r.to), [pairC.anchor]);
  assert.deepEqual(pairC.rels?.map((r) => r.to), [pairA.xsummary.anchor]);

  // serializeCopiedNodes 也不带出半截 xsummary 的线
  const serialized = serializeCopiedNodes([xa, xc]);
  assert.doesNotMatch(serialized, /_xsum1/);
});

test("画布生命周期与 Bug 1/2/4 回归", () => {
  const mkCanvas = (src: string) => {
    const doc = parse(src);
    const canvas = Object.create(MindMapCanvas.prototype) as MindMapCanvas;
    let notifies = 0;
    const selected = new Set<MindNode>();
    Object.assign(canvas, {
      doc,
      selected,
      primary: null as MindNode | null,
      activeGroup: null as MindNode | null,
      activeKind: "box" as "box" | "summary",
      activeX: null as MindNode | null,
      editing: null as MindNode | null,
      editingIsNew: false,
      nodeEditor: null as { savedText: string; destroy: () => void } | null,
      pendingTopicRevert: null as unknown,
      els: new Map(),
      elSigs: new WeakMap(),
      elContent: new WeakMap(),
      opts: { editable: true, newNodeName: () => false },
      select(node: MindNode | null, mode: "replace" | "add" = "replace") {
        const self = canvas as unknown as { selected: Set<MindNode>; primary: MindNode | null };
        if (mode === "replace") {
          self.selected.clear();
          self.primary = null;
        }
        if (node) {
          self.selected.add(node);
          self.primary = node;
        }
      },
      activateGroup(start: MindNode | null, kind: "box" | "summary" = "box") {
        Object.assign(canvas, { activeGroup: start, activeKind: kind, activeX: null });
      },
      render() {},
      refocus() {},
      updateFormatBar() {},
      updateKeyboardEditing() {},
      closeLinkSuggest() {},
      followSelection() {},
      startEdit(node: MindNode, isNew = false) {
        Object.assign(canvas, { editing: node, editingIsNew: isNew, nodeEditor: { savedText: "", destroy() {} } });
      },
      notify() {
        notifies++;
      },
      isFloating: () => false,
    });
    return { canvas, doc, selected, notifies: () => notifies };
  };

  // 普通概要 ↔ 概要主题双向迁线并重写全图 rel.to
  const t1 = mkCanvas('# T\n\n- 甲 %%summary "小结" id=_sum1 rel=r1%%\n- 自由 %%id=r1 rel=_sum1%%\n');
  const start = t1.doc.root.children[0];
  const free = t1.doc.root.children[1];
  const topic = Reflect.apply(t1.canvas["ensureSummaryTopic"], t1.canvas, [start]) as MindNode;
  assert.ok(topic.anchor && !topic.anchor.startsWith("_sum"));
  assert.equal(free.rels?.[0].to, topic.anchor);
  assert.deepEqual(topic.rels?.map((r) => r.to), [free.anchor]);
  t1.canvas.topicToText(start);
  assert.equal(start.summary?.topic, undefined);
  assert.match(start.summary?.anchor ?? "", /^_sum\d+$/);
  assert.equal(free.rels?.[0].to, start.summary?.anchor);
  assert.deepEqual(start.summary?.rels?.map((r) => r.to), [free.anchor]);

  // Bug 1：toggleSummaryOnSelected 删概要主题清掉自由节点上的悬空 rel= / id=
  const t2 = mkCanvas('# T\n\n- 甲\n- 主题 %%summary-topic=1 id=r1 rel=r2%%\n- 自由 %%id=r2 rel=r1%%\n');
  t2.selected.add(t2.doc.root.children[0]);
  t2.canvas.toggleSummaryOnSelected();
  assert.equal(t2.doc.root.children[0].summary, undefined);
  assert.equal(t2.doc.root.children[1].rels, undefined);
  assert.equal(t2.doc.root.children[1].anchor, undefined);

  // Bug 2：addTopicChild + 空 Esc（commitEdit）回退为普通概要并恢复 _sum1 与 rel.to，且不触发脏 notify
  const t3 = mkCanvas('# T\n\n- 甲 %%summary "小结" id=_sum1 rel=r1%%\n- 自由 %%id=r1 rel=_sum1%%\n');
  t3.canvas.addTopicChild(t3.doc.root.children[0]);
  assert.ok(t3.doc.root.children[0].summary?.topic);
  t3.canvas.commitEdit(true, false);
  assert.equal(t3.doc.root.children[0].summary?.topic, undefined);
  assert.equal(t3.doc.root.children[0].summary?.text, "小结");
  assert.equal(t3.doc.root.children[0].summary?.anchor, "_sum1");
  assert.equal(t3.doc.root.children[1].rels?.[0].to, "_sum1");
  assert.equal(t3.notifies(), 0);

  // Bug 4：isNodeInDoc 对概要主题及其子树返回 true，移除后返回 false
  const doc4 = parse('# T\n\n- 甲\n- 主题 %%summary-topic=1%%\n\t- 子\n');
  const st4 = doc4.root.children[0].summary!.topic!;
  const sub4 = st4.children[0];
  assert.equal(isNodeInDoc(doc4.root, st4), true);
  assert.equal(isNodeInDoc(doc4.root, sub4), true);
  removeNode(st4);
  assert.equal(isNodeInDoc(doc4.root, st4), false);
  assert.equal(isNodeInDoc(doc4.root, sub4), false);
});

test("XMind 往返：普通概要连线保留、无子节点概要主题不丢线（Bug 3）、跨分支概要连线记丢失", async () => {
  // 普通概要双向往返
  const md = '# T\n\n## 甲\n%%summary=2 "普通" id=_sum1 rel=r1 "说明"%%\n\n## 乙\n\n## 丙\n%%id=r1 rel=_sum1%%\n';
  const out = await docToXmind(parse(md), { title: "T", structure: "logic-right", loadImage: async () => null });
  assert.equal(out.lost.summaryRels, 0);
  const [sheet] = await parseXmind(packXmind(out));
  assert.equal(sheet.lost.relationships, 0);
  const back = xmindSheetToDoc(sheet).root.children;
  assert.deepEqual(back[0].summary?.rels?.map((r) => [r.to, r.label]), [[back[2].anchor, "说明"]]);
  assert.deepEqual(back[2].rels?.map((r) => r.to), [back[0].summary?.anchor]);
  const rt = xmindSheetToMarkdown(sheet);
  assert.equal(serializeMarkdown(parse(rt)), rt);

  // Bug 3：无子节点概要主题导出再导回不丢关联线
  const topicMd = '# T\n\n## 甲\n\n## 主题\n%%summary-topic=1 id=r1 rel=r2%%\n\n## 丙\n%%id=r2 rel=r1%%\n';
  const topicOut = await docToXmind(parse(topicMd), { title: "T", structure: "logic-right", loadImage: async () => null });
  const [topicSheet] = await parseXmind(packXmind(topicOut));
  assert.equal(topicSheet.lost.relationships, 0);
  const topicBack = xmindSheetToDoc(topicSheet).root.children;
  assert.ok(topicBack[0].summary?.anchor?.startsWith("_sum"));
  assert.deepEqual(topicBack[0].summary?.rels?.map((r) => r.to), [topicBack[1].anchor]);
  assert.deepEqual(topicBack[1].rels?.map((r) => r.to), [topicBack[0].summary?.anchor]);

  // XMind 8 content.xml：普通概要关联线也不丢
  const xml = `<?xml version="1.0"?><xmap-content><sheet><title>S</title><topic id="r"><title>T</title><children><topics type="attached"><topic id="a"><title>A</title></topic><topic id="b"><title>B</title></topic></topics><topics type="summary"><topic id="sm"><title>概</title></topic></topics></children><summaries><summary range="(0,0)" topic-ref="sm"/></summaries></topic><relationships><relationship end1="sm" end2="b"/></relationships></sheet></xmap-content>`;
  const [xs] = await parseXmind(writeZip(new Map([["content.xml", new TextEncoder().encode(xml)]])));
  assert.equal(xs.lost.relationships, 0);
  assert.match(xmindSheetToMarkdown(xs), /%%summary "概" id=_sum1 rel=r1%%/);

  // 跨分支概要（与自由主题外框互连）导出丢线统计不重复计数
  const lostMd = '# T\n\n- 甲 %%summary-to=r1 "跨" id=_xsum1 rel=r2 rel=_frame1%%\n- 乙 %%id=r1%%\n- 自由 %%float x=200 y=0 frame=f1 id=_frame1 rel=_xsum1%%\n- 丙 %%id=r2 rel=_xsum1%%\n';
  const lostOut = await docToXmind(parse(lostMd), { title: "T", structure: "logic-right", loadImage: async () => null });
  assert.equal(lostOut.lost.summaries, 1);
  // 跨分支概要出线 2 条（→ r2、→ _frame1）+ 丙 → _xsum1 1 条 = 3 条；frame → _xsum1 计在 frameRels 1 条
  assert.equal(lostOut.lost.summaryRels, 3);
  assert.equal(lostOut.lost.frameRels, 1);
});

test("格式文档里的概要关联线示例：读出来和说明一致，写回一字不差", () => {
  for (const f of ["docs/format.md", "docs/format.zh-CN.md"]) {
    const block = readFileSync(f, "utf8").split("```markdown\n").map((b) => b.split("```")[0]).find((b) => b.includes("id=_sum1"))!;
    assert.ok(block, `missing id=_sum1 example in ${f}`);
    const t = `---\nmindmap: true\n---\n\n# 图\n\n## 组\n\n${block}`;
    const doc = parseMarkdown(t, { fallbackTitle: "x" });
    assert.equal(serializeMarkdown(doc), t, f);
    const [a, , note, b1, b2] = doc.root.children[0].children;
    assert.deepEqual([a.summary?.anchor, a.summary?.rels?.map((r) => r.to)], ["_sum1", ["r1"]], f);
    assert.deepEqual([note.anchor, note.rels?.map((r) => r.to)], ["r1", ["_sum1"]], f);
    assert.deepEqual([b1.xsummary?.to, b1.xsummary?.anchor, b1.xsummary?.rels?.map((r) => r.to), b2.anchor], ["r2", "_xsum1", ["r1"], "r2"], f);
  }
});
