import assert from "node:assert/strict";
import test from "node:test";
import { parseClipboard, parseMarkdown, serializeMarkdown, subtreeToList } from "../../src/markdown";
import { addSibling, attachSubtree, createNode, groupRange, keepGroups, moveNode, removeNode, walkAll, type MindNode } from "../../src/model";

const style = parseMarkdown("# 根\n", { fallbackTitle: "" }).style;
/** D [A B C] E F，A 起框 / 概要括三个 */
function row(kind: "box" | "summary" = "box") {
  const doc = parseMarkdown(`# 根\n\n- D\n- A %%${kind}=3 "框"%%\n- B\n- C\n- E\n- F\n`, { fallbackTitle: "" });
  const of = (t: string) => doc.root.children.find((c) => c.text === t)!;
  const framed = () => {
    const starts = doc.root.children.filter((c) => c[kind]);
    return starts.map((s) => {
      const [a, b] = groupRange(s, kind);
      return doc.root.children.slice(a, b + 1).map((c) => c.text).join("");
    });
  };
  return { doc, root: doc.root, of, framed };
}
const move = (r: ReturnType<typeof row>, names: string, to: MindNode, index: number, side?: "up") => {
  const movers = [...names].map(r.of);
  keepGroups(movers, to, () => movers.forEach((m, i) => { if (side) m.side = side; moveNode(m, to, index + i, style); }));
};

for (const kind of ["box", "summary"] as const) {
  test(`${kind}：删掉、移走一个成员，范围不顺延到后面的兄弟`, () => {
    let r = row(kind);
    keepGroups([r.of("B")], null, () => removeNode(r.of("B")));
    assert.deepEqual(r.framed(), ["AC"]);
    r = row(kind);
    keepGroups([r.of("A")], null, () => removeNode(r.of("A")));
    assert.deepEqual(r.framed(), ["BC"]);
    r = row(kind);
    move(r, "B", r.root, 0);
    assert.deepEqual(r.framed(), ["AC"]);
    r = row(kind);
    move(r, "A", r.of("F"), 0);
    assert.deepEqual(r.framed(), ["BC"]);
    assert.equal(r.of("F").children[0][kind], undefined);
  });
  test(`${kind}：框里换顺序还在框里，插进中间的一起框，整组走跟着走`, () => {
    let r = row(kind);
    move(r, "A", r.root, 3);
    assert.deepEqual(r.framed(), ["BAC"]);
    r = row(kind);
    move(r, "E", r.root, 2);
    assert.deepEqual(r.framed(), ["AEBC"]);
    r = row(kind);
    move(r, "ABC", r.of("F"), 0);
    assert.deepEqual(groupRange(r.of("F").children[0], kind), [0, 2]);
    r = row(kind);
    const n = addSibling(r.of("A"), "新", true)!;
    assert.deepEqual(r.framed(), ["A新BC"]);
    keepGroups([n], null, () => removeNode(n));
    assert.deepEqual(r.framed(), ["ABC"]);
  });
}

test("第一个成员换到上侧：不算挨着，框留给剩下的", () => {
  const r = row();
  keepGroups([r.of("A")], r.root, () => (r.of("A").side = "up"));
  assert.deepEqual(r.framed(), ["BC"]);
});

test("中间夹着隐藏的兄弟：删掉别的成员以后，写回再读范围不变", () => {
  const doc = parseMarkdown('# 根\n\n- A %%box=4 "框"%%\n- 藏 %%hide%%\n- B\n- C\n- D\n', { fallbackTitle: "" });
  const c = doc.root.children.find((n) => n.text === "C")!;
  keepGroups([c], null, () => removeNode(c));
  const again = parseMarkdown(serializeMarkdown(doc), { fallbackTitle: "" }).root;
  assert.deepEqual(groupRange(again.children[0], "box"), [0, 1]);
});

test("起始节点删掉，概要主题交给留下的第一个", () => {
  const doc = parseMarkdown("# 根\n\n- A\n- B\n- 总 %%summary-topic=2%%\n\t- 细\n", { fallbackTitle: "" });
  const a = doc.root.children[0];
  keepGroups([a], null, () => removeNode(a));
  assert.equal(serializeMarkdown(doc).trim(), "# 根\n\n- B\n- 总 %%summary-topic%%\n\t- 细".trim().replace("summary-topic%%", "summary-topic=1%%"));
});

test("剪切再粘贴：隐藏的节点、块 id、列表后面的段落都还在", () => {
  const src = "# 根\n\n- 甲 ^a1\n\t- 一 ^b1\n\t- 藏 %%hide%%\n\t\t- 藏的子\n\t- 二\n\n\t列表后的段落\n- 乙\n";
  const doc = parseMarkdown(src, { fallbackTitle: "" });
  const [a, b] = doc.root.children;
  const clip = subtreeToList(a, "\t", false, undefined, true);
  removeNode(a);
  const [pasted] = parseClipboard(clip);
  attachSubtree(pasted, b, doc.style);
  const out = serializeMarkdown(doc);
  for (const part of ["甲 ^a1", "一 ^b1", "藏 %%hide%%", "藏的子", "列表后的段落"]) assert.ok(out.includes(part), `${part}\n${out}`);
  const seen: string[] = [];
  walkAll(parseMarkdown(out, { fallbackTitle: "" }).root, (n) => seen.push(`${n.depth}${n.text}`));
  assert.deepEqual(seen.sort(), ["0根", "1乙", "2甲", "3一", "3二", "3藏", "4藏的子"].sort());
  // 复制不带块 id（原来那份还在），也不带隐藏的
  assert.ok(!subtreeToList(a).includes("^a1") && !subtreeToList(a).includes("藏"));
  void createNode;
});
