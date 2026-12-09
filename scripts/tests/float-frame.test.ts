/**
 * 框住多个自由主题的外框（B 站用户反馈）：%%float x=… y=… frame=f1 "标题"%%
 * - 标记读写：每个成员写 frame=f1，标题只写在笔记里第一个成员上；读进来每个成员都有标题
 * - 规范文件 serialize(parse(x)) === x；改名、删成员、隐藏成员后照样写对
 * - 排版：外框按成员连同分支的范围画，成员挪动 / 折叠 / 删掉时跟着变；拖动时（relayoutFloats）也对
 * - 挂回树里（clearFloat）就离开外框；不认识的写法整段当普通文字
 */
import assert from "node:assert/strict";
import test from "node:test";
import { parseMarkdown, serializeMarkdown, splitMarker } from "../../src/markdown";
import { BOX_PAD, BOX_TITLE_H, DEFAULT_LAYOUT, layoutMap, relayoutFloats, type LayoutResult } from "../../src/layout";
import { addFrame, clearFloat, frameMembers, hideNode, newFrameId, removeFrame, removeNode, setFrameTitle, walk, type MindNode } from "../../src/model";

const measure = (n: MindNode) => ({ w: 24 + Math.min(n.text.length, 24) * 9, h: n.depth === 0 ? 48 : n.depth === 1 ? 34 : 26 });
const lay = (root: MindNode): LayoutResult => layoutMap(root, measure, { ...DEFAULT_LAYOUT });
const find = (root: MindNode, text: string): MindNode => {
  let f: MindNode | null = null;
  walk(root, (n) => {
    if (n.text === text) f = n;
  });
  assert.ok(f, text);
  return f!;
};

const SRC = `# 中心

- 主主题
- 甲 %%float x=300 y=-200 frame=f1 "一组"%%
	- 甲一
- 乙 %%float x=320 y=0 frame=f1%%
- 丙 %%float x=-400 y=200%%
`;

test("读写：标题只写在第一个成员上，规范文件原样写回", () => {
  const doc = parseMarkdown(SRC);
  const a = find(doc.root, "甲");
  const b = find(doc.root, "乙");
  assert.deepEqual(a.frame, { id: "f1", title: "一组" });
  assert.deepEqual(b.frame, { id: "f1", title: "一组" });
  assert.equal(find(doc.root, "丙").frame, undefined);
  assert.equal(serializeMarkdown(doc), SRC);
});

test("改名、删掉第一个成员：标题交给下一个成员", () => {
  const doc = parseMarkdown(SRC);
  find(doc.root, "甲").text = "甲改";
  find(doc.root, "乙").text = "乙改";
  let out = serializeMarkdown(doc);
  assert.match(out, /- 甲改 %%float x=300 y=-200 frame=f1 "一组"%%/);
  assert.match(out, /- 乙改 %%float x=320 y=0 frame=f1%%/);
  removeNode(find(doc.root, "甲改"));
  out = serializeMarkdown(doc);
  assert.match(out, /- 乙改 %%float x=320 y=0 frame=f1 "一组"%%/);
  assert.equal(serializeMarkdown(parseMarkdown(out)), out);
});

test("标题写在后面的成员上也认，写回时挪到第一个成员", () => {
  const src = SRC.replace('frame=f1 "一组"%%', "frame=f1%%").replace("frame=f1%%\n- 丙", 'frame=f1 "一组"%%\n- 丙');
  const doc = parseMarkdown(src);
  assert.equal(find(doc.root, "甲").frame?.title, "一组");
  assert.equal(serializeMarkdown(doc), SRC);
});

test("隐藏的成员：不画进外框，写回原样（标题不丢不重复）", () => {
  const doc = parseMarkdown(SRC);
  assert.ok(hideNode(find(doc.root, "甲")));
  const out = serializeMarkdown(doc);
  assert.equal(out.match(/"一组"/g)?.length, 1);
  const again = parseMarkdown(out);
  const r = lay(again.root);
  const frame = r.boxes.find((b) => b.frame === "f1");
  assert.ok(frame);
  assert.deepEqual(frame.members.map((m) => m.text), ["乙"]);
  assert.equal(frame.start.frame?.title, "一组");
  assert.equal(serializeMarkdown(again), out);
});

test("新建、改标题、去掉外框", () => {
  const doc = parseMarkdown(SRC);
  const c = find(doc.root, "丙");
  const m = find(doc.root, "主主题");
  assert.equal(newFrameId(doc.root), "f2");
  const id = addFrame(doc.root, [c]);
  assert.equal(id, "f2");
  setFrameTitle(doc.root, id, '新"标%%题');
  let out = serializeMarkdown(doc);
  assert.match(out, /- 丙 %%float x=-400 y=200 frame=f2 "新标%题"%%/);
  assert.equal(serializeMarkdown(parseMarkdown(out)), out);
  removeFrame(doc.root, "f1");
  assert.equal(frameMembers(doc.root, "f1").length, 0);
  out = serializeMarkdown(doc);
  assert.doesNotMatch(out, /frame=f1/);
  assert.equal(m.frame, undefined);
});

test("挂回树里（clearFloat）就离开外框", () => {
  const doc = parseMarkdown(SRC);
  const b = find(doc.root, "乙");
  clearFloat(b);
  assert.equal(b.frame, undefined);
  assert.match(serializeMarkdown(doc), /- 乙\n/);
});

test("不认识的写法整段当普通文字：一个节点两个 frame、frame 后面不是 id", () => {
  assert.equal(splitMarker("甲 %%float x=1 y=2 frame=f1 frame=f2%%").text, "甲 %%float x=1 y=2 frame=f1 frame=f2%%");
  assert.equal(splitMarker("甲 %%float x=1 y=2 frame=%%").text, "甲 %%float x=1 y=2 frame=%%");
  assert.deepEqual(splitMarker('甲 %%float x=1 y=2 frame=a_b-1 "有 空格"%%').marker.frame, { id: "a_b-1", title: "有 空格" });
});

const inside = (outer: { x: number; y: number; w: number; h: number }, inner: { x: number; y: number; w: number; h: number }) =>
  inner.x >= outer.x && inner.y >= outer.y && inner.x + inner.w <= outer.x + outer.w && inner.y + inner.h <= outer.y + outer.h;

test("排版：外框框住每个成员连同分支，标题留一行；不框别的自由主题", () => {
  const doc = parseMarkdown(SRC);
  const r = lay(doc.root);
  const frames = r.boxes.filter((b) => b.frame);
  assert.equal(frames.length, 1);
  const f = frames[0];
  assert.equal(r.boxes[r.boxes.length - 1], f, "外框在最外层，排在最后");
  for (const t of ["甲", "甲一", "乙"]) assert.ok(inside(f, r.placed.get(find(doc.root, t).id)!), t);
  assert.ok(!inside(f, r.placed.get(find(doc.root, "丙").id)!));
  const a = r.floatBounds!.get(find(doc.root, "甲").id)!;
  assert.equal(f.y, a.y - BOX_PAD - BOX_TITLE_H);
  assert.ok(inside(r.bounds, f));
});

test("排版：成员折叠、删掉、挪动时外框跟着变；拖动（relayoutFloats）也一样", () => {
  const doc = parseMarkdown(SRC);
  const a = find(doc.root, "甲");
  const before = lay(doc.root).boxes.find((b) => b.frame)!;
  a.folded = true;
  const folded = lay(doc.root).boxes.find((b) => b.frame)!;
  assert.ok(folded.w < before.w, "折叠后变窄");
  a.folded = false;
  // 拖着乙往下挪 300：只重排乙，外框按新位置算
  const base = lay(doc.root);
  const b = find(doc.root, "乙");
  const args = [measure, { ...DEFAULT_LAYOUT, floatAt: (n: MindNode) => (n === b ? { x: 320, y: 300 } : undefined) }] as const;
  const moved = relayoutFloats(base, [b], ...args);
  const mf = moved.boxes.filter((x) => x.frame);
  assert.equal(mf.length, 1, "不留旧外框");
  assert.ok(inside(mf[0], moved.placed.get(b.id)!));
  assert.ok(mf[0].h > before.h + 250);
  b.float = { x: 320, y: 300 };
  assert.deepEqual(lay(doc.root).boxes.find((x) => x.frame), mf[0]);
  // 删掉甲：只框乙
  removeNode(a);
  const one = lay(doc.root).boxes.find((x) => x.frame)!;
  assert.deepEqual(one.members, [b]);
  assert.equal(one.start, b);
});
