import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { canConvertAll, convertAllKinds, parseMarkdown, type ParseOptions, serializeMarkdown } from "../../src/markdown";
import { preserveFormat } from "../../src/merge";
import { addChild, addSibling, fileChildren, type MindDoc, type MindNode } from "../../src/model";

const FM = "---\nmindmap: true\n---\n";
const parse = (s: string, opts: ParseOptions = {}) => parseMarkdown(s, { fallbackTitle: "文件名", ...opts });
/** 和视图一样：序列化后再按原文合并 */
const save = (src: string, doc: MindDoc, opts: ParseOptions = {}) => preserveFormat(src, serializeMarkdown(doc), (t) => serializeMarkdown(parse(t, opts)));

const SKIP = new Set(["id", "parent", "topicOf", "depth", "kind", "level", "bullet", "markerGap", "hardBreak", "note", "lead", "tail", "blockId", "text", "children"]);
/** 树的内容：文字（连同块 id）和所有标记；备注、段落另外比 */
function shape(node: MindNode): unknown {
  const marks = JSON.parse(JSON.stringify(Object.fromEntries(Object.entries(node).filter(([k, v]) => !SKIP.has(k) && v !== undefined && v !== false && v !== "")), (k, v: unknown) => (k === "topic" || k === "hiddenAfter" || k === "hiddenFirst" ? undefined : v))) as unknown;
  return [node.blockId ? `${node.text} ^${node.blockId}` : node.text, marks, fileChildren(node).map(shape)];
}
/** 备注、夹在中间的段落里的每一行（转换后可以换地方，不能少） */
function loose(doc: MindDoc): string[] {
  const out: string[] = [];
  const visit = (n: MindNode) => {
    for (const t of [n.note, n.lead, n.tail]) out.push(...t.split("\n").map((l) => l.replace(/^> ?/, "").trim()).filter((l) => l && l !== "[!note]"));
    fileChildren(n).forEach(visit);
  };
  visit(doc.root);
  return out.sort();
}
function roundtrip(src: string, kind: "list" | "heading", name = src): string {
  const doc = parse(src);
  const [tree, text] = [shape(doc.root), loose(doc)];
  if (!convertAllKinds(doc, kind)) return src;
  const out = save(src, doc);
  const back = parse(out);
  assert.deepEqual(shape(back.root), tree, `${name}\n→ ${kind}\n${out}`);
  assert.deepEqual(loose(back), text, `${name}\n→ ${kind}\n${out}`);
  // 再写一次不变
  assert.equal(save(out, back), out, name);
  return out;
}

test("子列表后面的多行段落、代码块是完整的一段，不拆进备注", () => {
  const code = "```js\n\tcode\n\n\tmore\n\t```";
  const src = `${FM}\n- a\n\t- b\n\n\t${code}\n- c\n`;
  const doc = parse(src);
  const a = doc.root.children[0];
  assert.equal(a.note, "");
  assert.equal(a.tail, "```js\ncode\n\nmore\n```");
  a.children = [];
  assert.ok(save(src, doc).includes(code), "删掉子节点，代码块还是完整的");
  const doc2 = parse(src);
  doc2.root.children[0].note = "新备注";
  assert.ok(save(src, doc2).includes(code), "改备注，代码块还是完整的");
  assert.equal(parse(`${FM}- a\n\t- b\n\n\t一\n\t二\n- c\n`).root.children[0].tail, "一\n二");
  // 夹在两个列表项中间的也一样
  assert.equal(parse(`${FM}- a\n\t- b\n\n\t一\n\t二\n\n\t- c\n`).root.children[0].children[1].lead, "一\n二");
});

test("空白脑图：第一个节点按设置写，之后跟着已有的走", () => {
  const list = parse(FM, { style: { listRoot: true } });
  const a = addChild(list.root, list.style, "a");
  addChild(a, list.style, "b");
  addSibling(a, "c");
  assert.equal(serializeMarkdown(list), `${FM}- a\n\t- b\n- c\n`);
  const head = parse(FM);
  addChild(head.root, head.style, "a");
  assert.equal(serializeMarkdown(head), `${FM}\n## a\n`);
  // 已经有标题的图不受这个设置影响
  const old = parse(`${FM}\n# R\n\n## A\n`, { style: { listRoot: true } });
  addChild(old.root, old.style, "B");
  addChild(old.root.children[0], old.style, "A1");
  assert.equal(serializeMarkdown(old), `${FM}\n# R\n\n## A\n\n### A1\n\n## B\n`);
});

test("只把标题当节点：没有标题、只有列表的笔记，列表照样是节点", () => {
  const on = { headingsOnly: true };
  const doc = parse(`${FM}- a\n\t- b\n`, on);
  assert.equal(doc.root.children[0].children[0].text, "b");
  assert.equal(doc.style.headingsOnly, undefined);
  assert.equal(parse(`${FM}# R\n\n- a\n`, on).root.children.length, 0, "有标题就照旧算备注");
  assert.equal(parse(FM, on).style.headingsOnly, true);
  assert.equal(parse(`${FM}只有一段话\n`, on).style.headingsOnly, true);
});

test("整篇转为列表", () => {
  const out = roundtrip(`${FM}\n# R\n\n## A\n%%blue fold%%\n\n说明\n\n### A1\n\n#### A11\n\n## B ^id1\n\n- 已有\n\n中间\n两行\n\n### B1\n`, "list");
  assert.equal(out, `${FM}\n# R\n\n- A %%blue fold%%\n\t说明\n\t- A1\n\t\t- A11\n- B ^id1\n\t- 已有\n\n\t中间\n\t两行\n\n\t- B1\n`);
  const doc = parse(out);
  assert.equal(canConvertAll(doc, "list"), false);
  assert.equal(canConvertAll(doc, "heading"), true);
});

test("整篇转为标题：只到「标题的最深级别」，更深的还是列表", () => {
  assert.equal(roundtrip(`${FM}- a %%red%%\n\t说明\n\t- b\n\t\t- c\n\t\t\t- d\n- e\n`, "heading"), `${FM}\n## a\n%%red%%\n\n说明\n\n### b\n- c\n\t- d\n\n## e\n`);
});

test("整篇转为标题：空节点、末尾的 #、编号、段落都不丢", () => {
  roundtrip(`${FM}- a\n- C \\#\n\n\t- 空\n`, "heading");
  const sharp = parse(`${FM}- C #\n- b\n`);
  convertAllKinds(sharp, "heading");
  assert.equal(parse(serializeMarkdown(sharp)).root.children[0].text, "C \\#");
  const num = parse(`${FM}1. 甲\n2. 乙\n\t1. 丙\n`);
  convertAllKinds(num, "heading");
  const back = parse(serializeMarkdown(num));
  assert.deepEqual(back.root.children.map((c) => c.text), ["1. 甲", "2. 乙"], "中心主题是文件名，编号写进文字");
  assert.equal(back.root.children[1].numbered, true, "别的层写 %%num%%");
  roundtrip(`${FM}- a\n\t- b\n\n\t中间\n\n\t- c\n\n\t末尾\n- d\n`, "heading");
  roundtrip(`${FM}\n# R\n\n##\n\n## B\n\n###\n`, "list");
});

test("转换对示例笔记、测试语料：树、标记、备注都不变", () => {
  const dir = "examples";
  let n = 0;
  for (const f of readdirSync(dir, { recursive: true }) as string[]) {
    if (!f.endsWith(".md")) continue;
    const src = readFileSync(`${dir}/${f}`, "utf8");
    roundtrip(roundtrip(src, "list", f), "heading", f);
    n++;
  }
  assert.ok(n > 0);
});

test("转换对随机笔记：树、标记、备注都不变", () => {
  let seed = 7;
  const rnd = (k: number) => (seed = (seed * 1103515245 + 12345) % 2147483648) % k;
  const notes = ["一段话", "一\n二", "一\n\n二", "```js\ncode\n\n- x\n# y\n```", "| a | b |\n| - | - |\n| 1 | 2 |", "> 引用", "> [!note]\n> - x\n> # y", "![[图.png]]"];
  const marks = ["", "", "", " %%red%%", " %%fold w=240%%", " %%box \"框\"%%", " %%callout \"注\"%%"];
  for (let i = 0; i < 600; i++) {
    const lines: string[] = rnd(2) ? ["# 中心", ""] : [];
    const top = 2;
    let level = top - 1;
    let id = 0;
    const listBlock = (depth: number) => {
      for (let k = 1 + rnd(3); k > 0; k--) {
        const pad = "\t".repeat(depth);
        lines.push(`${pad}- 项${id++}${marks[rnd(marks.length)]}${rnd(6) ? "" : ` ^b${id}`}`);
        if (!rnd(4)) lines.push(...notes[rnd(notes.length)].split("\n").map((l) => (l ? `${pad}\t${l}` : "")), ...(rnd(2) ? [""] : []));
        if (depth < 3 && !rnd(3)) listBlock(depth + 1);
        if (!rnd(6)) lines.push("", ...notes[rnd(notes.length)].split("\n").map((l) => (l ? `${pad}${l}` : "")), "");
      }
    };
    if (rnd(3)) {
      for (let k = 1 + rnd(5); k > 0; k--) {
        level = Math.max(top, Math.min(level + 1, top + rnd(4)));
        lines.push(`${"#".repeat(level)} 标题${id++}`);
        const m = marks[rnd(marks.length)].trim();
        if (m) lines.push(m);
        lines.push("");
        if (!rnd(3)) lines.push(...notes[rnd(notes.length)].split("\n"), "");
        if (!rnd(2)) {
          listBlock(0);
          lines.push("");
        }
      }
    } else listBlock(0);
    const src = `${FM}\n${lines.join("\n").replace(/\n+$/, "")}\n`;
    const list = roundtrip(src, "list", `#${i}\n${src}`);
    roundtrip(list, "heading", `#${i} 再转回标题\n${list}`);
    roundtrip(src, "heading", `#${i}\n${src}`);
  }
});
