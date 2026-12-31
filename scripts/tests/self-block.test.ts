import assert from "node:assert/strict";
import test from "node:test";
import { applyBlockId, extractBlocks } from "../../src/link-rank";
import { parseMarkdown, serializeMarkdown } from "../../src/markdown";
import { addSibling, findByPath, stripHidden, type MindNode } from "../../src/model";
import { carryNoteChange, pairWithParsed, plainBlockId } from "../../src/self-block";

const parse = (src: string) => {
  const doc = parseMarkdown(src, { fallbackTitle: "图" });
  stripHidden(doc.root);
  return doc;
};
/** 画布上在 after 后面新建一个还没提交的节点，再给 pick 那块写 id，最后提交新节点 */
function refer(src: string, pick: string, after: string | null) {
  const live = parse(src);
  const fresh: MindNode | null = after === null ? null : addSibling(findByPath(live.root, after)!, "", true);
  const block = extractBlocks(src).find((b) => b.display.includes(pick))!;
  const res = applyBlockId(src, block);
  assert.ok(carryNoteChange(live.root, parse(src).root, parse(res.text).root, fresh));
  if (fresh) fresh.text = `[[#^${res.id}]]`;
  return { id: res.id!, out: serializeMarkdown(live) };
}

test("在新节点里引用本笔记的备注：别的节点的备注不串位", () => {
  const src = "# 根\n\n## 甲\n\n甲的备注\n\n## 乙\n\n乙的备注\n\n## 丙\n\n丙的备注\n";
  const { id, out } = refer(src, "丙的备注", "0");
  assert.equal(out.trim(), src.replace("## 乙", `## [[#^${id}]]\n\n## 乙`).replace("丙的备注", `丙的备注 ^${id}`).trim());
});

test("引用概要主题、隐藏节点的备注：id 留在那个节点上，下次保存不丢", () => {
  const topic = refer("# 根\n\n## 甲\n\n## 乙\n\n## 小结 %%summary-topic=2%%\n\n小结的备注\n\n## 丙\n", "小结的备注", "1");
  assert.ok(topic.out.includes(`小结的备注 ^${topic.id}`), topic.out);
  const hidden = refer("# 根\n\n## 甲\n\n## 乙 %%hide%%\n\n乙的备注\n\n## 丙\n", "乙的备注", null);
  assert.ok(hidden.out.includes(`乙的备注 ^${hidden.id}`), hidden.out);
});

test("列表脑图里新节点后面的兄弟配得上，不会配到新节点", () => {
  const src = "# 根\n\n- 甲\n- 乙\n- 丙\n";
  const live = parse(src);
  const fresh = addSibling(live.root.children[0], "", true)!;
  const base = parse(src);
  assert.equal(pairWithParsed(live.root, base.root, fresh).get(base.root.children[1])!.text, "乙");
  // 不知道哪个是新的（刚转成的概要主题之类），按内容也配得上
  assert.equal(pairWithParsed(live.root, base.root).get(base.root.children[1])!.text, "乙");
});

test("Enhancing Mindmap 的文件：引用用的 id 不会读成折叠", () => {
  const id = plainBlockId("a1b2c3", true);
  assert.equal(plainBlockId("a1b2c3", false), "a1b2c3");
  const node = parse(`---\nmindmap-plugin: basic\n---\n# 根\n\n- 甲 ^${id}\n\t- 乙\n`).root.children[0];
  assert.equal(node.folded, false);
  assert.equal(node.blockId, id);
});
