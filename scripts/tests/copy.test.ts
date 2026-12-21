import assert from "node:assert/strict";
import test from "node:test";
import { MindMapCanvas } from "../../src/canvas";
import { parseMarkdown, serializeMarkdown, subtreeToList } from "../../src/markdown";
import type { MindNode } from "../../src/model";

test("复制节点：plain 不带 %% 标记，备注照留", () => {
  const doc = parseMarkdown("# 根\n\n- 甲 %%w=744%%\n\t备注一行\n\t- 乙 %%fold%%\n\t\t- 丙\n", { fallbackTitle: "" });
  const a = doc.root.children[0];
  assert.match(subtreeToList(a), /%%w=744%%/);
  assert.equal(subtreeToList(a, "\t", true), "- 甲\n\t备注一行\n\t- 乙\n\t\t- 丙\n");
});

/** 直接走画布的复制、剪切和粘贴入口，只替换需要 DOM 的操作。 */
function clipboardCanvas(text: string, copyPlain = false) {
  const doc = parseMarkdown(text);
  const selected = new Set<MindNode>();
  const canvas = Object.create(MindMapCanvas.prototype) as MindMapCanvas;
  Object.assign(canvas, {
    doc,
    selected,
    opts: { editable: true, copyPlain: () => copyPlain },
    select() {},
    render() {},
    notify() {},
  });
  return {
    canvas,
    doc,
    copy(nodes: MindNode[], target: MindNode) {
      nodes.forEach((node) => selected.add(node));
      const text = canvas.copySelection();
      assert.ok(text);
      selected.clear();
      Object.assign(canvas, { primary: target });
      assert.ok(canvas.pasteText(text));
      return target.children.slice(-nodes.length);
    },
    cut(node: MindNode, target: MindNode) {
      selected.add(node);
      canvas.cutSelection();
      selected.clear();
      Object.assign(canvas, { primary: target });
      assert.ok(canvas.pasteText(Reflect.get(canvas, "clipboardText")));
      return target.children.at(-1)!;
    },
  };
}

test("同图复制 A、粘贴 A：副本不连旧 B，原图保留 A→B", () => {
  const { doc, copy } = clipboardCanvas("# 根\n- A %%rel=r1%%\n- B %%id=r1%%\n- 粘贴处\n");
  const [a, b, target] = doc.root.children;
  const [pasted] = copy([a], target);
  assert.equal(pasted.text, "A");
  assert.equal(pasted.rels, undefined, `副本仍指向旧 B（${b.anchor}）`);
  assert.deepEqual(a.rels, [{ to: b.anchor, label: "" }]);
});

test("复制子树和多选：只留下同批节点之间的线，包含干净 Markdown 的粘回路径", () => {
  const { doc, copy } = clipboardCanvas(
    '# 根\n- A %%rel=r3%%\n\t- A1 %%rel=r2 "内部"%%\n\t- A2 %%id=r2 rel=r1%%\n- B %%id=r1%%\n- C %%id=r3%%\n- 粘贴处\n', true,
  );
  const [a, b, c, target] = doc.root.children;
  const [aCopy, bCopy] = copy([b, a], target);
  const [a1Copy, a2Copy] = aCopy.children;
  assert.equal(aCopy.rels, undefined);
  assert.notEqual(a2Copy.anchor, a.children[1].anchor);
  assert.notEqual(bCopy.anchor, b.anchor);
  assert.deepEqual(a1Copy.rels, [{ to: a2Copy.anchor, label: "内部" }]);
  assert.deepEqual(a2Copy.rels, [{ to: bCopy.anchor, label: "" }]);
  assert.equal(a.rels?.[0]?.to, c.anchor);
  assert.equal(a.children[1].rels?.[0]?.to, b.anchor);
});

test("复制外框：框到框和框到节点跟随副本，框外节点和原来的框只保留在原图连线上", () => {
  const { doc, copy } = clipboardCanvas(
    '# 根\n- A %%rel=_box2 box=2 id=_box1 rel=_box2 rel=r1%%\n- B\n- C %%id=r2 box id=_box2 rel=r2%%\n- D %%id=r1%%\n- 粘贴处\n',
  );
  const [a, b, c, d, target] = doc.root.children;
  const [single] = copy([a], target);
  assert.equal(single.rels, undefined);
  assert.equal(single.box?.rels, undefined);
  const [aCopy, , cCopy] = copy([a, b, c], target);
  assert.equal(aCopy.box?.span, 2);
  assert.notEqual(aCopy.box?.anchor, a.box?.anchor);
  assert.notEqual(cCopy.box?.anchor, c.box?.anchor);
  assert.deepEqual(aCopy.rels?.map((r) => r.to), [cCopy.box?.anchor]);
  assert.deepEqual(aCopy.box?.rels?.map((r) => r.to), [cCopy.box?.anchor]);
  assert.deepEqual(cCopy.box?.rels?.map((r) => r.to), [cCopy.anchor]);
  assert.deepEqual(a.box?.rels?.map((r) => r.to), [c.box?.anchor, d.anchor]);
});

test("框的部分成员参与复制时，副本外框不会带上原框的连线", () => {
  const { doc, copy } = clipboardCanvas(
    "# 根\n- A %%box=2 id=_box1 rel=r1%%\n- B\n- C %%id=r1 rel=_box1%%\n- 粘贴处\n",
  );
  const [a, , c, target] = doc.root.children;
  const [aCopy, cCopy] = copy([a, c], target);
  assert.ok(aCopy.box);
  assert.equal(aCopy.box.anchor, undefined);
  assert.equal(aCopy.box.rels, undefined);
  assert.equal(cCopy.rels, undefined);
});

test("自由主题粘进树后只保留节点间的线", () => {
  const { doc, copy } = clipboardCanvas(
    '# 根\n- A %%float x=1 y=1 frame=f1 id=_frame1 rel=r1%%\n- B %%float x=1 y=90 frame=f1%%\n- C %%id=r1 rel=_frame1 rel=r2%%\n- D %%id=r2%%\n- 粘贴处\n',
  );
  const [a, b, c, d, target] = doc.root.children;
  const [aCopy, bCopy, cCopy, dCopy] = copy([a, b, c, d], target);
  assert.equal(aCopy.frame, undefined);
  assert.equal(bCopy.frame, undefined);
  assert.deepEqual(cCopy.rels?.map((r) => r.to), [dCopy.anchor]);
  assert.deepEqual(c.rels?.map((r) => r.to), [a.frame?.anchor, d.anchor]);
  assert.equal(a.frame?.rels?.[0]?.to, c.anchor);
});

test("同图剪切再粘贴：移走的 A 仍指向原来的 B", () => {
  const { doc, cut } = clipboardCanvas("# 根\n- A %%rel=r1%%\n- B %%id=r1%%\n- C %%rel=r1%%\n- 粘贴处\n");
  const [a, b, c, target] = doc.root.children;
  const moved = cut(a, target);
  assert.deepEqual(doc.root.children, [b, c, target]);
  assert.equal(b.anchor, "r1");
  assert.deepEqual(moved.rels, [{ to: b.anchor, label: "" }]);
  assert.deepEqual(c.rels, moved.rels);
});

test("粘贴带标记的列表：重编号不占用同批中无需修改的锚点", () => {
  const { doc, canvas } = clipboardCanvas("# 根\n- 旧 B %%id=r1%%\n");
  assert.ok(canvas.pasteText("- 新 C %%id=r2%%\n- 新 B %%id=r1%%\n- A %%rel=r1 rel=r2%%\n"));
  const [, c, b, a] = doc.root.children;
  assert.notEqual(b.anchor, c.anchor);
  assert.deepEqual(a.rels?.map((r) => r.to), [b.anchor, c.anchor]);
  assert.match(serializeMarkdown(doc), /旧 B %%id=r1%%/);
});

test("复制含概要主题的分支保留 summary-topic；单独复制概要主题去掉该标记", () => {
  const { doc, copy } = clipboardCanvas(
    "# 根\n- 防潮垫\n\t- 垫1 %%rel=r1 rel=r2%%\n\t- 垫2\n\t- 安全须知 %%summary-topic=2 id=r1%%\n\t\t- 注意安全\n- 外部 %%id=r2%%\n- 粘贴处\n",
  );
  const [branch, ext, target] = doc.root.children;
  const [pastedBranch] = copy([branch], target);
  const md = serializeMarkdown(doc);
  assert.equal(md.match(/安全须知 %%summary-topic=2\b/g)?.length, 2, md);
  assert.ok(pastedBranch.children[0].summary?.topic, "副本应保留概要主题结构");
  assert.deepEqual(pastedBranch.children[0].rels?.map((r) => r.to), [pastedBranch.children[0].summary?.topic?.anchor]);
  assert.deepEqual(branch.children[0].rels?.map((r) => r.to), [branch.children[0].summary?.topic?.anchor, ext.anchor]);
  assert.equal(pastedBranch.children[0].summary?.topic?.children[0]?.text, "注意安全");

  const topic = branch.children[0].summary!.topic!;
  const [soloCopy] = copy([topic], target);
  assert.equal(soloCopy.topicOf, undefined);
  assert.equal(soloCopy.topicSpan, undefined);
  assert.doesNotMatch(subtreeToList(soloCopy), /summary-topic/);
});
