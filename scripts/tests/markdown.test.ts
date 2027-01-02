import { test } from "node:test";
import assert from "node:assert/strict";
import { convertAllKinds, fillTemplate, lineOfPath, parseMarkdown, pathAtLine, serializeMarkdown, splitMarker, withFrontmatter } from "../../src/markdown";
import { addChild, addSibling, moveNode, pathOf, findByPath, removeNode, removeNodeKeepChildren, groupLimits, groupRange, setGroupRange, insertParents, cloneTree } from "../../src/model";

const canonical = `---
mindmap: true
---

# 周末露营计划

计划说明作为根节点备注。

## 装备清单
%%green%%
- 帐篷 2 顶
	- 睡袋 4 个
	- 防潮垫 4 张

## 路线与行程
%%red%%

### 第一天 出发
- 车程 3 小时
- 午饭 服务区

### 第二天 徒步
- 环湖步道 12 km
	- 提前查好天气，下雨就改走林间小路 %%blue%%
- 傍晚返程
	- 采购清单 6 项
		- 木炭 2 袋 %%red%%
		- 饮用水 12 瓶 %%green fold%%
			- 隐藏的子节点
`;

test("规范格式往返完全一致", () => {
  const doc = parseMarkdown(canonical);
  assert.equal(doc.rootFromHeading, true);
  assert.equal(doc.root.text, "周末露营计划");
  assert.equal(doc.root.note, "计划说明作为根节点备注。");
  assert.equal(doc.root.children.length, 2);
  assert.equal(doc.root.children[0].color, "green");
  assert.equal(doc.root.children[0].children[0].children.length, 2);
  const folded = findByPath(doc.root, "1/1/1/0/1")!;
  assert.equal(folded.text, "饮用水 12 瓶");
  assert.equal(folded.folded, true);
  assert.equal(folded.color, "green");
  assert.equal(folded.children.length, 1);
  assert.equal(doc.style.indent, "\t");
  assert.equal(serializeMarkdown(doc), canonical);
});

test("没有 H1 时用文件名做根，且不写出 H1", () => {
  const src = `## A
- a1

## B
`;
  const doc = parseMarkdown(src, { fallbackTitle: "我的笔记" });
  assert.equal(doc.rootFromHeading, false);
  assert.equal(doc.root.text, "我的笔记");
  assert.deepEqual(doc.root.children.map((c) => c.text), ["A", "B"]);
  assert.equal(serializeMarkdown(doc), src);
});

test("多个 H1 时全部视为主主题", () => {
  const src = `# A

# B
- b1
`;
  const doc = parseMarkdown(src, { fallbackTitle: "T" });
  assert.equal(doc.rootFromHeading, false);
  assert.deepEqual(doc.root.children.map((c) => c.text), ["A", "B"]);
  assert.equal(serializeMarkdown(doc), src);
});

test("代码块里的 # 和 - 不当作节点", () => {
  const src = `# Root

## A

\`\`\`sh
# comment
- not a list
\`\`\`

## B
`;
  const doc = parseMarkdown(src);
  assert.equal(doc.root.children.length, 2);
  assert.equal(doc.root.children[0].note, "```sh\n# comment\n- not a list\n```");
  assert.equal(serializeMarkdown(doc), src);
});

test("标记解析：认识的才摘出来，其余注释留在文本里", () => {
  assert.deepEqual(splitMarker("hello %%red fold%%"), { text: "hello", marker: { color: "red", folded: true } });
  assert.deepEqual(splitMarker("hello %%#ABC%%"), { text: "hello", marker: { color: "#abc", folded: false } });
  assert.deepEqual(splitMarker("hello %%todo later%%"), { text: "hello %%todo later%%", marker: { folded: false } });
  assert.deepEqual(splitMarker("plain"), { text: "plain", marker: { folded: false } });
});

test("列表项备注：缩进行、懒延续、列表后的段落归标题 tail", () => {
  const src = `# Root

## A
- item one
\tnote line for one
- item two
lazy continuation of two

Paragraph after the list belongs to A.

## B
`;
  const doc = parseMarkdown(src);
  const a = doc.root.children[0];
  assert.equal(a.children[0].note, "note line for one");
  assert.equal(a.children[1].note, "lazy continuation of two");
  assert.equal(a.tail, "Paragraph after the list belongs to A.");
  // 懒延续行写回时规范成缩进的备注行，语义不变
  assert.equal(serializeMarkdown(doc), src.replace("\nlazy continuation", "\n\tlazy continuation"));
});

test("两空格缩进会被识别并保留", () => {
  const src = `# R
- a
  - b
    - c
`;
  const doc = parseMarkdown(src);
  assert.equal(doc.style.indent, "  ");
  assert.equal(findByPath(doc.root, "0/0/0")!.text, "c");
  assert.equal(serializeMarkdown(doc), src);
});

test("非规范空行只规范化一次，之后稳定", () => {
  const messy = `# R
## A


- a1
* a2
   - a3

## B
text
`;
  const once = serializeMarkdown(parseMarkdown(messy));
  const twice = serializeMarkdown(parseMarkdown(once));
  assert.equal(once, twice);
  assert.equal(
    once,
    `# R

## A

- a1
* a2
   - a3

## B

text
`,
    "检测到的空行风格和三空格缩进都保留",
  );
});

test("新建节点：跟随兄弟，否则按 maxHeadingLevel 决定标题或列表", () => {
  const doc = parseMarkdown(`# R

## A

### A1
- x
`);
  const a = doc.root.children[0];
  const a1 = a.children[0];
  const n1 = addChild(a1, doc.style, "new under A1");
  assert.equal(n1.kind, "list");
  const n2 = addChild(doc.root, doc.style, "C");
  assert.equal(n2.kind, "heading");
  const a2 = addSibling(a1, "A2")!;
  assert.equal(a2.kind, "heading");
  assert.equal(a2.level, 3);
  const leaf = addChild(a2, doc.style, "leaf");
  assert.equal(leaf.kind, "list", "maxHeadingLevel=3 时四级用列表");
  assert.equal(
    serializeMarkdown(doc),
    `# R

## A

### A1
- x
- new under A1

### A2
- leaf

## C
`,
  );
});

test("移动节点后写回方式跟随新位置", () => {
  const doc = parseMarkdown(`# R

## A
- a1
\t- a11

## B
`);
  const a11 = findByPath(doc.root, "0/0/0")!;
  const b = findByPath(doc.root, "1")!;
  assert.equal(moveNode(a11, b, 0, doc.style), true);
  assert.equal(pathOf(a11), "1/0");
  assert.equal(
    serializeMarkdown(doc),
    `# R

## A
- a1

## B
- a11
`,
  );
  // 把列表项提到根下：跟随兄弟变成标题
  const a1 = findByPath(doc.root, "0/0")!;
  moveNode(a1, doc.root, 2, doc.style);
  assert.equal(a1.kind, "heading");
  assert.equal(serializeMarkdown(doc), `# R

## A

## B
- a11

## a1
`);
});

import { escapeNote, isEscapedNote, normalizeNote, noteNeedsEscape, unescapeNote } from "../../src/markdown";

test("备注里的列表和标题会包成 callout，往返后原文不变", () => {
  const plain = "数据指标\n\n- 指标 1\n- 指标 2\n  - 指标 2.1\n\n## 不是节点的标题";
  assert.equal(noteNeedsEscape(plain), true);
  assert.equal(noteNeedsEscape("普通段落\n\n**加粗** 和 [[链接]]"), false);
  assert.equal(noteNeedsEscape("```\n- 代码块里的列表不算\n```"), false);
  const stored = normalizeNote(plain);
  assert.equal(stored, "> [!note]\n> 数据指标\n>\n> - 指标 1\n> - 指标 2\n>   - 指标 2.1\n>\n> ## 不是节点的标题");
  assert.equal(isEscapedNote(stored), true);
  assert.equal(unescapeNote(stored), plain);
  assert.equal(normalizeNote(stored), stored, "已包装的不会再包一层");
  assert.equal(unescapeNote("> 用户自己写的引用"), "> 用户自己写的引用", "普通引用块不动");

  const doc = parseMarkdown("# R\n\n## A\n- a1\n");
  doc.root.children[0].note = plain;
  const md = serializeMarkdown(doc);
  const again = parseMarkdown(md);
  assert.equal(again.root.children[0].children.length, 1, "备注里的列表没有变成子节点");
  assert.equal(unescapeNote(again.root.children[0].note), plain);
  assert.equal(serializeMarkdown(again), md);

  // 列表节点的备注同样处理，且保持缩进
  doc.root.children[0].children[0].note = "- x\n- y";
  const md2 = serializeMarkdown(doc);
  assert.ok(md2.includes("- a1\n\t> [!note]\n\t> - x\n\t> - y\n"), md2);
  const again2 = parseMarkdown(md2);
  assert.equal(again2.root.children[0].children[0].children.length, 0);
  assert.equal(unescapeNote(again2.root.children[0].children[0].note), "- x\n- y");
  assert.equal(escapeNote("a\n\nb"), "> [!note]\n> a\n>\n> b");
});

import { parseClipboard, subtreeToList } from "../../src/markdown";
import { attachSubtree } from "../../src/model";

test("复制子树 → 缩进列表 → 粘贴回来结构、标记、备注都在", () => {
  const doc = parseMarkdown(`# R

## A
%%green%%

段落备注

### A1
- x %%fold%%
\t- x1
`);
  const a = doc.root.children[0];
  const text = subtreeToList(a);
  assert.equal(
    text,
    `- A %%green%%
\t段落备注
\t- A1
\t\t- x %%fold%%
\t\t\t- x1
`,
  );
  const nodes = parseClipboard(text);
  assert.equal(nodes.length, 1);
  assert.equal(nodes[0].text, "A");
  assert.equal(nodes[0].color, "green");
  assert.equal(nodes[0].note, "段落备注");
  assert.equal(nodes[0].children[0].children[0].folded, true);

  // 粘到 B（二级标题）下：顶层变 H3，再深的按 maxHeadingLevel=3 变列表
  const target = addChild(doc.root, doc.style, "B");
  attachSubtree(nodes[0], target, doc.style);
  const md = serializeMarkdown(doc);
  assert.ok(md.includes("## B\n\n### A\n%%green%%\n\n段落备注\n\n- A1\n\t- x %%fold%%\n\t\t- x1\n"), md);
});

test("粘贴纯文本：每行一个节点；带标题的文本按结构解析", () => {
  const plain = parseClipboard("苹果\n香蕉\n\n橙子\n");
  assert.deepEqual(plain.map((n) => n.text), ["苹果", "香蕉", "橙子"]);
  const mixed = parseClipboard("说明\n- a\n  - a1\n- b");
  assert.deepEqual(mixed.map((n) => n.text), ["说明", "a", "b"]);
  assert.equal(mixed[1].children[0].text, "a1");
  const h1 = parseClipboard("# 标题\n## 子\n");
  assert.equal(h1.length, 1);
  assert.equal(h1[0].children[0].text, "子");
  assert.deepEqual(parseClipboard("   \n"), []);
});

import { convertLevelKind, newBlockId, splitBlockId } from "../../src/markdown";

test("列表项末尾的块 id 往返保留，标记与块 id 共存", () => {
  const src = `# R

## A
- 甲 ^abc123
- 乙 %%red%% ^x-9
- 丙
`;
  const doc = parseMarkdown(src);
  const [a, b, c] = doc.root.children[0].children;
  assert.equal(a.text, "甲");
  assert.equal(a.blockId, "abc123");
  assert.equal(b.text, "乙");
  assert.equal(b.color, "red");
  assert.equal(b.blockId, "x-9");
  assert.equal(c.blockId, undefined);
  assert.equal(serializeMarkdown(doc), src);
  c.blockId = newBlockId();
  assert.match(c.blockId, /^[a-z0-9]{6}$/);
  assert.ok(serializeMarkdown(doc).includes(`- 丙 ^${c.blockId}\n`));
  assert.deepEqual(splitBlockId("文字 ^id1"), { text: "文字", blockId: "id1" });
  assert.deepEqual(splitBlockId("没有 id"), { text: "没有 id" });
});

test("标题下方独立 ^id 往返保留，与 %%标记%%、子列表、备注共存且整篇转列表不丢", () => {
  const src = `# 根

^root01

## 章节一

^sec001

%%red%%

章节备注

- 子项
	- 孙项

## 章节二

^sec002

### 子标题
`;
  const doc = parseMarkdown(src);
  assert.equal(doc.root.blockId, "root01");
  const [sec1, sec2] = doc.root.children;
  assert.equal(sec1.text, "章节一");
  assert.equal(sec1.blockId, "sec001");
  assert.equal(sec1.color, "red");
  assert.equal(sec1.note, "章节备注");
  assert.equal(sec2.blockId, "sec002");
  assert.equal(serializeMarkdown(doc), src);

  // 整篇转列表时保留标题的独立 blockId
  assert.equal(convertAllKinds(doc, "list"), true);
  assert.equal(doc.root.children[0].blockId, "sec001");
  assert.equal(doc.root.children[1].blockId, "sec002");
  assert.ok(serializeMarkdown(doc).includes("- 章节一 %%red%% ^sec001\n"));
  assert.ok(serializeMarkdown(doc).includes("- 章节二 ^sec002\n"));
});

test("整层兄弟在标题与列表之间转换", () => {
  const doc = parseMarkdown(`# R

## A
- a1
- a2
\t- a21
`);
  const a1 = findByPath(doc.root, "0/0")!;
  assert.equal(convertLevelKind(a1, "heading", doc.style), true);
  assert.equal(serializeMarkdown(doc), `# R

## A

### a1

### a2
- a21
`);
  assert.equal(convertLevelKind(findByPath(doc.root, "0/1/0")!, "heading", doc.style), true, "a21 的父节点是 H3，可以变 H4");
  assert.equal(convertLevelKind(a1, "list", doc.style), true);
  assert.equal(serializeMarkdown(doc), `# R

## A
- a1
- a2
\t- a21
`, "a21 随父节点一起回到列表");
  assert.equal(convertLevelKind(doc.root, "list", doc.style), false, "根节点不能转");
});

test("色值不带 # 写回，避免被 Obsidian 当成标签；读时两种都认", () => {
  // 旧文件里的 %%#a3e5a2%% 仍能读，写回时归一成不带 #
  const doc = parseMarkdown("# R\n\n## A\n%%#a3e5a2%%\n\n## B\n%%f9a3a3%%\n\n## C\n%%red%%\n");
  assert.equal(doc.root.children[0].color, "#a3e5a2");
  assert.equal(doc.root.children[1].color, "#f9a3a3");
  assert.equal(doc.root.children[2].color, "red");
  const md = serializeMarkdown(doc);
  assert.equal(md, "# R\n\n## A\n%%a3e5a2%%\n\n## B\n%%f9a3a3%%\n\n## C\n%%red%%\n");
  assert.ok(!md.includes("%%#"), "写回的文件里不应再有 #，否则会进标签面板");
  // 归一之后往返稳定
  assert.equal(serializeMarkdown(parseMarkdown(md)), md);
  assert.deepEqual(splitMarker("x %%#ABC%%"), { text: "x", marker: { color: "#abc", folded: false } });
  assert.deepEqual(splitMarker("x %%abc%%"), { text: "x", marker: { color: "#abc", folded: false } });
});

test("外框标记：box / box=N / 带标题，与颜色、折叠共存且往返不变", () => {
  const md = `# 根

## A
%%box "第一组"%%
- a1 %%red box=2%%
- a2
- a3 %%fold box=3 "跨 度"%%
	- a31

## B
%%box=2%%

## C
`;
  const doc = parseMarkdown(md);
  const a = findByPath(doc.root, "0")!;
  assert.deepEqual(a.box, { span: 1, title: "第一组" });
  const a1 = findByPath(doc.root, "0/0")!;
  assert.equal(a1.color, "red");
  assert.deepEqual(a1.box, { span: 2, title: "" });
  const a3 = findByPath(doc.root, "0/2")!;
  assert.equal(a3.folded, true);
  // 只剩自己一个兄弟，写回时跨度收窄成 1
  assert.deepEqual(a3.box, { span: 3, title: "跨 度" });
  const out = serializeMarkdown(doc);
  assert.equal(out, md.replace('box=3 "跨 度"', 'box "跨 度"'));
  assert.equal(serializeMarkdown(parseMarkdown(out)), out);
  // 不认识的写法整段留在文字里
  assert.equal(splitMarker("x %%boxer%%").text, "x %%boxer%%");
});

test("节点宽度 %%w=N%%：与其他标记共存、往返不变、超范围收进区间", () => {
  const md = `# 根
%%w=480%%

## A
%%red w=200 box%%
- a1 %%w=90000%%
`;
  const doc = parseMarkdown(md);
  assert.equal(doc.root.width, 480);
  const a = findByPath(doc.root, "0")!;
  assert.equal(a.width, 200);
  assert.equal(a.color, "red");
  assert.ok(a.box);
  assert.equal(findByPath(doc.root, "0/0")!.width, 4000);
  const out = serializeMarkdown(doc);
  assert.equal(out, md.replace("w=90000", "w=4000"));
  assert.equal(serializeMarkdown(parseMarkdown(out)), out);
});

test("主主题左右标记 %%left%% / %%right%% 往返不变", () => {
  const md = `# 根

## A
%%red left%%

## B
%%w=200 right box%%
`;
  const doc = parseMarkdown(md);
  assert.equal(findByPath(doc.root, "0")!.side, "left");
  assert.equal(findByPath(doc.root, "1")!.side, "right");
  assert.equal(serializeMarkdown(doc), md.replace("w=200 right box", "w=200 right box"));
});

test("概要标记：summary / summary=N / 带文字，与外框、颜色共存且往返不变；跨度超出时收窄", () => {
  const md = `# R

## A
%%box summary=2 "核心卖点"%%

- a1 %%red summary%%
- a2

## B

## C
%%summary=5 "超出"%%
`;
  const doc = parseMarkdown(md, { fallbackTitle: "R" });
  const [a, b, c] = doc.root.children;
  assert.deepEqual(a.summary, { span: 2, text: "核心卖点" });
  assert.deepEqual(a.box, { span: 1, title: "" });
  assert.equal(a.text, "A");
  assert.deepEqual(a.children[0].summary, { span: 1, text: "" });
  assert.equal(a.children[0].color, "red");
  assert.equal(b.summary, undefined);
  assert.deepEqual(c.summary, { span: 5, text: "超出" });
  // C 后面没有兄弟了，写回时跨度收窄成 1
  assert.equal(serializeMarkdown(doc), md.replace('summary=5 "超出"', 'summary "超出"'));
  // 不认识的词不算标记
  assert.equal(splitMarker("x %%summaryx%%").text, "x %%summaryx%%");
});

test("概要文字可以是 Markdown（链接里的 %E4 编码不截断标记），sw=宽度往返；%% 和 \" 写不进去", async () => {
  const { markerText, formatMarker } = await import("../../src/markdown");
  const md = `# R

## A
%%summary=2 "看 [说明](https://a.cn/%E4%B8%AD) 和 **重点**" sw=240%%

## B
`;
  const doc = parseMarkdown(md, { fallbackTitle: "R" });
  const a = doc.root.children[0];
  assert.equal(a.text, "A");
  assert.deepEqual(a.summary, { span: 2, text: "看 [说明](https://a.cn/%E4%B8%AD) 和 **重点**", width: 240 });
  assert.equal(serializeMarkdown(doc), md);
  // 正文里本来就有的百分号不受影响
  const p = parseMarkdown("# R\n\n## 涨了 50%\n%%red%%\n", { fallbackTitle: "R" }).root.children[0];
  assert.equal(p.text, "涨了 50%");
  assert.equal(p.color, "red");
  assert.equal(markerText('a"b%%c%d'), "ab%c%d");
  assert.equal(formatMarker({ folded: false, summary: { span: 1, text: 'x"%%y' } }), ' %%summary "x%y"%%');
});

test("仅删除节点：子节点按顺序接到原位置，标题降成的列表跟随兄弟，外框跨度跟着变", () => {
  const src = `# 根

## 甲
%%box=3%%

## 乙
- 乙一
	- 乙一一
- 乙二

## 丙
`;
  const doc = parseMarkdown(src);
  const yi = findByPath(doc.root, "1")!;
  const kids = removeNodeKeepChildren(yi, doc.style);
  assert.deepEqual(kids.map((k) => k.text), ["乙一", "乙二"]);
  assert.deepEqual(doc.root.children.map((c) => c.text), ["甲", "乙一", "乙二", "丙"]);
  assert.equal(doc.root.children[0].box?.span, 4);
  assert.equal(kids[0].depth, 1);
  assert.equal(kids[0].children[0].depth, 2);
  assert.equal(
    serializeMarkdown(doc),
    `# 根

## 甲
%%box=4%%

## 乙一
- 乙一一

## 乙二

## 丙
`,
  );
});

test("仅删除没有子节点的节点等于普通删除", () => {
  const doc = parseMarkdown(`# 根\n- 甲\n- 乙\n`);
  const kids = removeNodeKeepChildren(findByPath(doc.root, "0")!, doc.style);
  assert.equal(kids.length, 0);
  assert.deepEqual(doc.root.children.map((c) => c.text), ["乙"]);
});

test("调整概要 / 外框范围：两头都能伸缩，标记挪到新起点，文字和宽度不变，不越过同类邻居", () => {
  const doc = parseMarkdown(`# 根\n- A %%box\n- B\n- C %%summary=2 "小结" sw=120%%\n- D\n- E %%summary%%\n- F\n`.replace(/%%box\n/, "%%box%%\n"));
  const kids = doc.root.children;
  const c = kids[2];
  assert.deepEqual(groupRange(c, "summary"), [2, 3]);
  assert.deepEqual(groupLimits(c, "summary"), { lo: 0, hi: 3 });
  // 起点往前挪到 B：标记换到 B 上
  let start = setGroupRange(c, "summary", 1, 3);
  assert.equal(start, kids[1]);
  assert.equal(c.summary, undefined);
  assert.deepEqual(kids[1].summary, { span: 3, text: "小结", width: 120 });
  // 末端想伸到 F，被后面 E 的概要挡住，只到 D
  start = setGroupRange(start, "summary", 1, 5);
  assert.deepEqual(groupRange(start, "summary"), [1, 3]);
  // 缩到只剩 D（拖起点越过终点也行）
  start = setGroupRange(start, "summary", 3, 3);
  assert.equal(start, kids[3]);
  assert.equal(kids[3].summary?.span, 1);
  // 外框和概要互不限制
  const a = setGroupRange(kids[0], "box", 0, 5);
  assert.deepEqual(groupRange(a, "box"), [0, 5]);
  assert.equal(
    serializeMarkdown(doc),
    `# 根\n- A %%box=6%%\n- B\n- C\n- D %%summary "小结" sw=120%%\n- E %%summary%%\n- F\n`,
  );
});

test("插入父节点：同一父节点下的选中节点收进一个新节点，放在第一个的位置；不是兄弟的各自一个", () => {
  const doc = parseMarkdown(`# 根\n- A\n- B\n\t- B1\n- C\n- D\n`);
  const [a, b, c, d] = doc.root.children;
  const b1 = b.children[0];
  const made = insertParents([c, a, b1], doc.style);
  assert.equal(made.length, 2);
  assert.deepEqual(doc.root.children.map((n) => n.text), ["", "B", "D"]);
  assert.deepEqual(made[0].children.map((n) => n.text), ["A", "C"]);
  assert.equal(made[0].depth, 1);
  assert.equal(a.depth, 2);
  assert.deepEqual(b.children.map((n) => n.text), [""]);
  assert.equal(b.children[0].children[0], b1);
  assert.equal(b1.depth, 3);
  made[0].text = "新";
  b.children[0].text = "包";
  assert.equal(serializeMarkdown(doc), `# 根\n- 新\n\t- A\n\t- C\n- B\n\t- 包\n\t\t- B1\n- D\n`);
  void d;
});

test("插入父节点：标题跟着降级；这一层的外框 / 概要把收进去的节点换成新节点重算范围", () => {
  const doc = parseMarkdown(`# 根\n\n## A\n%%box=3 "框"%%\n\n## B\n\n## C\n\n## D\n%%summary "结"%%\n`);
  const [a, b] = doc.root.children;
  const [wrap] = insertParents([a, b], doc.style);
  wrap.text = "新";
  assert.equal(
    serializeMarkdown(doc),
    `# 根\n\n## 新\n%%box=2 "框"%%\n\n### A\n\n### B\n\n## C\n\n## D\n%%summary "结"%%\n`,
  );
});

test("插入父节点：中心主题跳过", () => {
  const doc = parseMarkdown(`# 根\n- A\n`);
  assert.deepEqual(insertParents([doc.root], doc.style), []);
});

test("节点 ⇄ 行号：标题、列表项、备注行都能对上，frontmatter 里返回 null；没有一级标题的根落在正文第一行", async () => {
  const { lineOfPath, pathAtLine } = await import("../../src/markdown");
  const src = `---\nmindmap: true\n---\n\n# 根\n\n根的备注\n\n## A\n- A1\n\t- A11\n\n  A11 的备注\n- A2\n\n## B\n正文段落\n`;
  assert.equal(lineOfPath(src, ""), 4);
  assert.equal(lineOfPath(src, "0"), 8);
  assert.equal(lineOfPath(src, "0/0/0"), 10);
  assert.equal(lineOfPath(src, "0/1"), 13);
  assert.equal(lineOfPath(src, "1"), 15);
  assert.equal(lineOfPath(src, "9"), null);
  assert.equal(pathAtLine(src, 1), null);
  assert.equal(pathAtLine(src, 6), "");
  assert.equal(pathAtLine(src, 12), "0/0/0");
  assert.equal(pathAtLine(src, 16), "1");
  const noH1 = `---\na: 1\n---\n## A\n- B\n`;
  assert.equal(lineOfPath(noH1, ""), 3);
  assert.equal(lineOfPath(noH1, "0/0"), 4);
});

test("自由主题标记：float x= y= 往返不变，和其他标记共存；单独的 x=/y= 不当标记；挪到非中心节点下就不再是自由主题", () => {
  const src = `# 根\n\n## A\n- a1\n\n## 浮\n%%blue float x=320 y=-80%%\n- 子\n\n## 浮二\n%%float x=-200 y=150 box "框"%%\n`;
  const doc = parseMarkdown(src);
  const [a, f1, f2] = doc.root.children;
  assert.equal(a.float, undefined);
  assert.deepEqual(f1.float, { x: 320, y: -80 });
  assert.equal(f1.color, "blue");
  assert.deepEqual(f2.float, { x: -200, y: 150 });
  assert.equal(f2.box?.title, "框");
  assert.equal(serializeMarkdown(doc), `# 根\n\n## A\n- a1\n\n## 浮\n%%blue float x=320 y=-80%%\n- 子\n\n## 浮二\n%%box "框" float x=-200 y=150%%\n`);
  const odd = parseMarkdown(`# 根\n- 不是 %%x=3%%\n`);
  assert.equal(odd.root.children[0].text, "不是 %%x=3%%");
  moveNode(f1, a, 0, doc.style);
  assert.equal(f1.float, undefined);
});

test("自由主题：给它插入父节点，新节点接替它当自由主题；外框 / 概要范围伸不过自由主题", async () => {
  const { insertParents: ip, groupLimits: gl } = await import("../../src/model");
  const doc = parseMarkdown(`# 根\n\n## A\n%%box%%\n\n## B\n\n## 浮\n%%float x=300 y=0%%\n\n## C\n`);
  const [a, , f] = doc.root.children;
  assert.deepEqual(gl(a, "box"), { lo: 0, hi: 1 });
  assert.deepEqual(gl(f, "box"), { lo: 2, hi: 2 });
  const [wrap] = ip([f], doc.style);
  assert.deepEqual(wrap.float, { x: 300, y: 0 });
  assert.equal(f.float, undefined);
  assert.equal(f.parent, wrap);
});

test("菜单平铺：二级菜单展开在原位置，前后加分隔线，不出现连续或首尾多余的分隔线；禁用的组整组跳过", async () => {
  const { flattenMenu } = await import("../../src/canvas");
  const out = flattenMenu([
    { title: "A" },
    { title: "组", submenu: [{ title: "x" }, { separator: true }, { title: "y" }] },
    { separator: true },
    { title: "禁用组", disabled: true, submenu: [{ title: "z" }] },
    { title: "B" },
  ]);
  assert.deepEqual(out.map((e) => (e.separator ? "-" : e.title)), ["A", "-", "x", "-", "y", "-", "B"]);
});

test("标注标记：callout \"文字\" 读成多行文字，和其他标记共存，往返不变；引号、%% 写回时被换掉", async () => {
  const { calloutToMarker, formatMarker } = await import("../../src/markdown");
  const md = `# R
%%callout "中心"%%

## A
%%red fold box "框" callout "第一行<br>第二行"%%

- a1 %%callout "带 [[链接]] 和 **加粗**，50%"%%
- a2

## B
%%float x=10 y=-20 callout "自由主题的"%%
`;
  const doc = parseMarkdown(md, { fallbackTitle: "R" });
  const [a, b] = doc.root.children;
  assert.equal(doc.root.callout, "中心");
  assert.equal(a.callout, "第一行\n第二行");
  assert.equal(a.color, "red");
  assert.equal(a.folded, true);
  assert.deepEqual(a.box, { span: 1, title: "框" });
  assert.equal(a.text, "A");
  assert.equal(a.children[0].callout, "带 [[链接]] 和 **加粗**，50%");
  assert.equal(a.children[1].callout, undefined);
  assert.deepEqual(b.float, { x: 10, y: -20 });
  assert.equal(b.callout, "自由主题的");
  assert.equal(serializeMarkdown(doc), md);
  // 写回：英文引号换成中文引号，%% 换成 %，首尾空行去掉
  assert.equal(calloutToMarker('他说"好"，100%%\n\n第二段\n'), "他说“好”，100%<br><br>第二段");
  const fm = formatMarker({ folded: false, callout: 'a"b%%c' });
  assert.equal(fm, ' %%callout "a“b%c"%%');
  const back = splitMarker(`x${fm}`);
  assert.equal(back.text, "x");
  assert.equal(back.marker.callout, "a“b%c");
  // 空标注不写；带数字的 callout=2、没引号的 callout 不认
  assert.equal(formatMarker({ folded: false, callout: " \n " }), "");
  assert.equal(splitMarker("x %%callout=2 \"y\"%%").text, 'x %%callout=2 "y"%%');
  assert.equal(splitMarker("x %%callout%%").marker.callout, undefined);
  assert.equal(splitMarker("x %%calloutx%%").text, "x %%calloutx%%");
});

test("标注颜色：cc=颜色名或 hex 跟着 callout 读写，往返不变；没有标注时不写", () => {
  const md = `# R

## A
%%red callout "要点" cc=yellow%%

- a1 %%callout "十六进制" cc=ff8800%%
- a2 %%callout "没颜色"%%
`;
  const doc = parseMarkdown(md, { fallbackTitle: "R" });
  const a = doc.root.children[0];
  assert.equal(a.color, "red");
  assert.equal(a.callout, "要点");
  assert.equal(a.calloutColor, "yellow");
  assert.equal(a.children[0].calloutColor, "#ff8800");
  assert.equal(a.children[1].calloutColor, undefined);
  assert.equal(serializeMarkdown(doc), md);
  assert.equal(cloneTree(a).calloutColor, "yellow");
  // 删了标注，颜色一起不写
  a.callout = undefined;
  assert.ok(serializeMarkdown(doc).includes("## A\n%%red%%\n"));
  // 不认识的 cc 值：整段当普通文字
  assert.equal(splitMarker('x %%callout "y" cc=nope%%').text, 'x %%callout "y" cc=nope%%');
});

test("新建模板：变量替换和 frontmatter 补键", () => {
  const fmt = (p: string) => `<${p}>`;
  assert.equal(fillTemplate("# {{title}}\n{{date}} {{time}} {{date:YYYY年M月}} {{ Title }} <% tp.date.now() %>", "周报", fmt),
    "# 周报\n<YYYY-MM-DD> <HH:mm> <YYYY年M月> 周报 <% tp.date.now() %>");
  // 没有 frontmatter：新建一个
  assert.equal(withFrontmatter("# A\n\n## B\n", [["mindmap", "true"]]), "---\nmindmap: true\n---\n\n# A\n\n## B\n");
  // 已有 frontmatter：保留原来的键，补上 mindmap；icon 已经写了就不覆盖
  assert.equal(
    withFrontmatter("---\ntags: [x]\nicon: 🧠\n---\n\n# A\n", [["mindmap", "true"], ["icon", "lucide:x"]], ["icon"]),
    "---\ntags: [x]\nicon: 🧠\nmindmap: true\n---\n\n# A\n",
  );
  // mindmap: false 也改成 true，不然新建出来不会用脑图打开
  assert.equal(withFrontmatter("---\nmindmap: false\n---\n# A", [["mindmap", "true"]]), "---\nmindmap: true\n---\n# A");
});

test("用文件名作中心主题：唯一的 H1 降为第一级分支，写回不变", () => {
  const src = "# Heading h1\n- Bullet Point 1\n\n## Heading h2\n- Bullet Point 2\n";
  const doc = parseMarkdown(src, { fallbackTitle: "Example Note", rootFromH1: false });
  assert.equal(doc.root.text, "Example Note");
  assert.deepEqual(doc.root.children.map((n) => n.text), ["Heading h1"]);
  assert.deepEqual(doc.root.children[0].children.map((n) => n.text), ["Bullet Point 1", "Heading h2"]);
  assert.equal(serializeMarkdown(doc), src);
  // 默认规则不变
  assert.equal(parseMarkdown(src, { fallbackTitle: "Example Note" }).root.text, "Heading h1");
  // 路径和行号互查用同一种规则
  assert.equal(pathAtLine(src, 3, { rootFromH1: false }), "0/1");
  assert.equal(lineOfPath(src, "0/1", { rootFromH1: false }), 3);
  assert.equal(pathAtLine(src, 3), "1");
});

test("列表中间夹着的文字：解析、写回保持原来的顺序", () => {
  const src = "# 性能\n\n如果主要用于：\n\n* GitHub\n* npm\n\n推荐升级为：\n\n* SOCKS5\n* Xray\n\n速度会明显更快。\n";
  const doc = parseMarkdown(src, { fallbackTitle: "t" });
  assert.deepEqual(doc.root.children.map((n) => n.text), ["GitHub", "npm", "SOCKS5", "Xray"]);
  assert.equal(doc.root.children[2].lead, "推荐升级为：");
  assert.equal(doc.root.tail, "速度会明显更快。");
  assert.equal(serializeMarkdown(doc), src);
  // 嵌套：子列表中间的说明、子列表后面的结尾
  const nested = "# N\n\n- a\n\t- b\n\n\t说明\n\n\t- c\n\n\t结尾\n\n- d\n";
  const d2 = parseMarkdown(nested, { fallbackTitle: "t" });
  const a = d2.root.children[0];
  assert.deepEqual(a.children.map((n) => n.text), ["b", "c"]);
  assert.equal(a.children[1].lead, "说明");
  assert.equal(a.tail, "结尾");
  assert.equal(serializeMarkdown(d2), nested);
});

test("列表中间夹着的文字：节点删掉、挪走、只删本身、粘贴时文字留在原位", () => {
  const src = "# 性能\n\n* GitHub\n* npm\n\n推荐升级为：\n\n* SOCKS5\n* Xray\n";
  const body = (d: ReturnType<typeof parseMarkdown>) => serializeMarkdown(d).split("\n").filter((l) => l && !l.startsWith("#"));
  // 删掉带前置段落的节点：文字交给接替位置的 Xray
  let d = parseMarkdown(src, { fallbackTitle: "t" });
  removeNode(d.root.children[2]);
  assert.deepEqual(body(d), ["* GitHub", "* npm", "推荐升级为：", "* Xray"]);
  // 删掉最后一个：文字并进标题的 tail，还在列表后面
  d = parseMarkdown(src, { fallbackTitle: "t" });
  removeNode(d.root.children[3]);
  removeNode(d.root.children[2]);
  assert.deepEqual(body(d), ["* GitHub", "* npm", "推荐升级为："]);
  // 把 SOCKS5 挪到最前面：文字留在原处
  d = parseMarkdown(src, { fallbackTitle: "t" });
  moveNode(d.root.children[2], d.root, 0, d.style);
  assert.deepEqual(body(d), ["* SOCKS5", "* GitHub", "* npm", "推荐升级为：", "* Xray"]);
  // 只删 npm 本身（没有子节点）不影响后面的文字
  d = parseMarkdown(src, { fallbackTitle: "t" });
  removeNodeKeepChildren(d.root.children[1], d.style);
  assert.deepEqual(body(d), ["* GitHub", "推荐升级为：", "* SOCKS5", "* Xray"]);
  // 复制 SOCKS5 粘到别处：前置段落不跟着复制
  d = parseMarkdown(src, { fallbackTitle: "t" });
  const copy = cloneTree(d.root.children[2]);
  attachSubtree(copy, d.root, d.style, 0);
  assert.deepEqual(body(d), ["* SOCKS5", "* GitHub", "* npm", "推荐升级为：", "* SOCKS5", "* Xray"]);
});

test("标题标记写在下一行：标题行保持干净；老写法照样认，编辑到时才换成新写法", async () => {
  const { preserveFormat } = await import("../../src/merge");
  const canon = (s: string) => serializeMarkdown(parseMarkdown(s, { fallbackTitle: "t" }));
  const oldStyle = "# 根\n\n## 甲 %%red fold%%\n- a\n\n## 乙 %%box \"框\"%%\n- b\n";
  const newStyle = "# 根\n\n## 甲\n%%red fold%%\n- a\n\n## 乙\n%%box \"框\"%%\n- b\n";
  const shape = (s: string) => {
    const d = parseMarkdown(s, { fallbackTitle: "t" });
    return d.root.children.map((n) => [n.text, n.color ?? null, n.folded, n.box?.title ?? null]);
  };
  // 两种写法读出来一样，标题文字里没有标记
  assert.deepEqual(shape(oldStyle), shape(newStyle));
  assert.deepEqual(shape(newStyle).map((x) => x[0]), ["甲", "乙"]);
  // 规范写法是新写法
  assert.equal(canon(oldStyle), newStyle);
  assert.equal(canon(newStyle), newStyle);
  // 编辑别的节点：老写法的标题行原样不动
  let doc = parseMarkdown(oldStyle, { fallbackTitle: "t" });
  doc.root.children[1].children[0].text = "b2";
  assert.equal(preserveFormat(oldStyle, serializeMarkdown(doc), canon), "# 根\n\n## 甲 %%red fold%%\n- a\n\n## 乙 %%box \"框\"%%\n- b2\n");
  // 编辑这个标题的标记：换成新写法
  doc = parseMarkdown(oldStyle, { fallbackTitle: "t" });
  doc.root.children[0].folded = false;
  assert.equal(preserveFormat(oldStyle, serializeMarkdown(doc), canon), "# 根\n\n## 甲\n%%red%%\n- a\n\n## 乙 %%box \"框\"%%\n- b\n");
  // 两处都写了：下一行为准，折叠任一处有就算
  const both = parseMarkdown("# 根\n\n## 甲 %%red%%\n%%blue fold%%\n", { fallbackTitle: "t" });
  assert.equal(both.root.children[0].color, "blue");
  assert.equal(both.root.children[0].folded, true);
  // 标题下一行是用户自己的注释（认不出的标记）：留在备注里
  const own = parseMarkdown("# 根\n\n## 甲\n%%以后再说%%\n- a\n", { fallbackTitle: "t" });
  assert.equal(own.root.children[0].text, "甲");
  assert.equal(own.root.children[0].note, "%%以后再说%%");
  assert.equal(serializeMarkdown(own), "# 根\n\n## 甲\n\n%%以后再说%%\n\n- a\n");
});

test("标题迁到新写法时，找出要跟着改链接的旧标题", async () => {
  const { strippedMarkerRenames, headingTexts } = await import("../../src/markdown");
  const before = "---\nmindmap: true\n---\n# 根\n\n## 甲 %%red fold%%\n\n## 乙 %%box%%\n\n```\n## 代码里的 %%red%%\n```\n";
  const after = "---\nmindmap: true\n---\n# 根\n\n## 甲\n%%red%%\n\n## 乙 %%box%%\n\n```\n## 代码里的 %%red%%\n```\n";
  assert.deepEqual(headingTexts(before), ["根", "甲 %%red fold%%", "乙 %%box%%"]);
  assert.deepEqual([...strippedMarkerRenames(before, after)], [["甲 %%red fold%%", "甲"]]);
  // 标题真的改名（不只是去掉标记）不算
  assert.deepEqual([...strippedMarkerRenames("# 甲 %%red%%\n", "# 丙\n%%red%%\n")], []);
});

test("节点颜色设置：颜色名和色值都认，认不出的忽略，空了用内置九种", async () => {
  const { parseNodeColors, COLOR_NAMES } = await import("../../src/markdown");
  assert.deepEqual(parseNodeColors("red, #FF8800，green 不是颜色 #12 red"), ["red", "#ff8800", "green"]);
  assert.deepEqual(parseNodeColors(""), [...COLOR_NAMES]);
  assert.deepEqual(parseNodeColors("乱写"), [...COLOR_NAMES]);
});

test("标注里的文字颜色、荧光笔：写进标记时属性用单引号，读回来原样还原，标记不被截断", async () => {
  const { calloutToMarker, calloutFromMarker, formatMarker, splitMarker } = await import("../../src/markdown");
  const text = '<span style="color:#e03e3e">红字</span>和<mark style="background:#ffd43b">荧光</mark>，他说"好"';
  const m = calloutToMarker(text);
  assert.equal(m, "<span style='color:#e03e3e'>红字</span>和<mark style='background:#ffd43b'>荧光</mark>，他说“好”");
  assert.equal(calloutFromMarker(m), '<span style="color:#e03e3e">红字</span>和<mark style="background:#ffd43b">荧光</mark>，他说“好”');
  const back = splitMarker(`节点${formatMarker({ folded: false, callout: m })}`);
  assert.equal(back.text, "节点");
  assert.equal(calloutFromMarker(back.marker.callout ?? ""), '<span style="color:#e03e3e">红字</span>和<mark style="background:#ffd43b">荧光</mark>，他说“好”');
});

test("frontmatter 的值后面跟 # 注释：按 YAML 去掉注释（README 的示例照抄也能用）", async () => {
  const { frontmatterValue } = await import("../../src/markdown");
  const fm = '---\nmindmap-structure: mindmap   # 可选：logic-right | mindmap\nmindmap-theme: "rainbow" # 注释\nmindmap-edge: elbow\ntitle: C# 入门\ntag: "#重点"\n---';
  assert.equal(frontmatterValue(fm, "mindmap-structure"), "mindmap");
  assert.equal(frontmatterValue(fm, "mindmap-theme"), "rainbow");
  assert.equal(frontmatterValue(fm, "mindmap-edge"), "elbow");
  // # 前面没有空格不是注释；引号里的 # 是值的一部分
  assert.equal(frontmatterValue(fm, "title"), "C# 入门");
  assert.equal(frontmatterValue(fm, "tag"), "#重点");
});

test("粘贴：Word 软回车、\\u2028、\\u2029、\\r 分的行，照样一行一个节点（B 站反馈 分好行的文字挤成一个节点）", () => {
  for (const sep of ["\u000b", "\u2028", "\u2029", "\r", "\r\n", "\u0085"]) {
    assert.deepEqual(
      parseClipboard(["第一行", "第二行", "第三行"].join(sep)).map((n) => n.text),
      ["第一行", "第二行", "第三行"],
      JSON.stringify(sep),
    );
  }
});

test("概要文字换行：编辑框里的换行存成 <br>，读回来变回换行；首尾空行去掉，颜色属性照旧换引号", async () => {
  const { summaryToMarker, summaryFromMarker } = await import("../../src/markdown");
  assert.equal(summaryToMarker("第一行\n第二行"), "第一行<br>第二行");
  assert.equal(summaryToMarker("\n 第一行 \n\n第三行\n\n"), " 第一行<br><br>第三行");
  assert.equal(summaryFromMarker("第一行<br>第二行<BR/>三"), "第一行\n第二行\n三");
  const colored = '<span style="color: red">红</span>\n下一行';
  assert.equal(summaryToMarker(colored), "<span style='color: red'>红</span><br>下一行");
  assert.equal(summaryFromMarker(summaryToMarker(colored)), colored);
  // 写进文件后再解析：还是同一段文字
  const md = `- 甲 %%summary "${summaryToMarker("一\n二")}"%%\n- 乙\n`;
  const doc = parseMarkdown(md, { fallbackTitle: "" });
  assert.equal(doc.root.children[0].summary?.text, "一<br>二");
  assert.equal(serializeMarkdown(doc), md);
});

test("节点颜色「无背景」%%none%%：读写往返、和别的标记一起写；关联线、标注的颜色不认 none（#88）", () => {
  const src = "# 中心\n\n## 甲\n%%none fold%%\n\n- 甲一 %%none%%\n- 甲二 %%none w=240%%\n";
  const doc = parseMarkdown(src);
  const a = doc.root.children[0];
  assert.deepEqual([a.color, a.folded, a.children[0].color, a.children[1].color, a.children[1].width], ["none", true, "none", "none", 240]);
  assert.equal(a.children[0].text, "甲一");
  assert.equal(serializeMarkdown(doc), src);
  const bad = parseMarkdown('# 中心\n\n- 甲 %%callout "标" cc=none%%\n').root.children[0];
  assert.equal(bad.callout, undefined);
});

test("概要与标注里的 font 颜色 / style 标签：属性引号往返保留", async () => {
  const { summaryToMarker, summaryFromMarker, calloutToMarker, calloutFromMarker } = await import("../../src/markdown");
  const raw = '<font color=" #125db3 ">文字</font>和<font style="font-weight: bold; color: #ef1234;">红字</font>';
  const sm = summaryToMarker(raw);
  assert.equal(sm, "<font color=' #125db3 '>文字</font>和<font style='font-weight: bold; color: #ef1234;'>红字</font>");
  assert.equal(summaryFromMarker(sm), raw);
  const cm = calloutToMarker(raw);
  assert.equal(cm, "<font color=' #125db3 '>文字</font>和<font style='font-weight: bold; color: #ef1234;'>红字</font>");
  assert.equal(calloutFromMarker(cm), raw);
});

test("unquoteMarkerHtml：还原单引号属性并保留 <br>，供 TOKEN_RE 与跨行着色渲染使用", async () => {
  const { unquoteMarkerHtml, summaryToMarker, summaryFromMarker } = await import("../../src/markdown");
  const { TOKEN_RE } = await import("../../src/tokens");
  const { carryAcrossBreaks } = await import("../../src/inline");
  const scanTokens = (s: string): [number, string][] => {
    const re = new RegExp(TOKEN_RE.source, TOKEN_RE.flags);
    const out: [number, string][] = [];
    for (let m = re.exec(s); m; m = re.exec(s)) {
      const g = m.findIndex((v, i) => i > 0 && v !== undefined);
      out.push([g, m[0]]);
    }
    return out;
  };

  const markerCases = [
    ["<span style='color: #2f80ed'>text</span>", '<span style="color: #2f80ed">text</span>', 21],
    ["<span style='color: #2f80ed '>text</span>", '<span style="color: #2f80ed ">text</span>', 21],
    ["<mark style='background: #ffd43b'>高亮</mark>", '<mark style="background: #ffd43b">高亮</mark>', 23],
    ["<span style='color: #e03e3e; font-weight: bold'>粗红</span>", '<span style="color: #e03e3e; font-weight: bold">粗红</span>', 27],
    ["<font color=' #125db3 '>字</font>", '<font color=" #125db3 ">字</font>', 33],
    ["<font style = 'color: #ef1234'>红</font>", '<font style="color: #ef1234">红</font>', 35],
  ] as const;
  for (const [src, want, group] of markerCases) {
    const unq = unquoteMarkerHtml(src);
    assert.equal(unq, want);
    const toks = scanTokens(unq);
    assert.deepEqual(toks, [[group, want]], src);
    assert.ok(!toks.some(([g]) => g === 17), `不应把色值识别为标签: ${src}`);
  }

  // 保留 <br> / <BR/>，而 summaryFromMarker 会把换行符还原成 \n
  const multi = "<span style='color: #2f80ed'>第一行<br>第二行</span><BR/>第三行";
  assert.equal(unquoteMarkerHtml(multi), '<span style="color: #2f80ed">第一行<br>第二行</span><BR/>第三行');
  assert.equal(summaryFromMarker(multi), '<span style="color: #2f80ed">第一行\n第二行</span>\n第三行');

  // 经 summaryToMarker → unquoteMarkerHtml 后按 <br> 切分并跨行补齐颜色标签
  const round = unquoteMarkerHtml(summaryToMarker('<span style="color: #2f80ed">第一行\n第二行</span>'));
  const segs = carryAcrossBreaks(round.split(/<br\s*\/?>/i));
  assert.deepEqual(segs, [
    '<span style="color: #2f80ed">第一行</span>',
    '<span style="color: #2f80ed">第二行</span>',
  ]);
  for (const seg of segs) assert.equal(scanTokens(seg)[0]?.[0], 21, seg);

  // font 属性等号两侧带空格也能对称转换为单引号再还原
  const spacedFont = '<font color = " #125db3 ">字</font>';
  assert.equal(summaryToMarker(spacedFont), "<font color=' #125db3 '>字</font>");
  assert.equal(unquoteMarkerHtml(summaryToMarker(spacedFont)), '<font color=" #125db3 ">字</font>');
});
