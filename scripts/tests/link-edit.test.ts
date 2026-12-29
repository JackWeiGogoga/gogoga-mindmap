import assert from "node:assert/strict";
import test from "node:test";
import { linkRanges } from "../../src/cm-format";
import {
  applyBlockId,
  collectBlockIds,
  completeLinkTail,
  extractBlocks,
  generateBlockId,
  headingCandidates,
  insertBlockId,
  linkInput,
  rankBlocks,
  rankHeadings,
  rankLinkTargets,
} from "../../src/link-rank";
import { findTables } from "../../src/table/core/find";
import { clipboardDisplay, clipboardTarget, isValidNoteName, parseNotePickerQuery, shouldOfferCreateNote } from "../../src/note-picker-core";

// B 站 FORMORE（2026-11-28）：编辑框里输入 [[ 后的字是白的，官方是链接色；表格里 [[ 补全图片排在笔记前面

const texts = (s: string, caret: number | null = null) => linkRanges(s, caret).map((l) => [s.slice(l.textFrom, l.textTo), l.syntax.map(([a, b]) => s.slice(a, b)).join("")]);

test("编辑框里的链接：[[笔记]]、别名、嵌入、[文字](网址)", () => {
  assert.deepEqual(texts("看 [[周会纪要]] 和 [[a|别名]]"), [["周会纪要", "[[]]"], ["a|别名", "[[]]"]]);
  assert.deepEqual(texts("![[图.png]]"), [["图.png", "![[]]"]]);
  assert.deepEqual(texts("[b站](https://b.cn)"), [["b站", "[](https://b.cn)"]]);
  assert.deepEqual(texts("普通文字 [不是链接] (x)"), []);
});

test("正在打的 [[…：光标前没写完的那段也是链接色", () => {
  const s = "前面 [[周会";
  assert.deepEqual(texts(s, s.length), [["周会", "[["]]);
  assert.deepEqual(texts("![[图", 4), [["图", "![["]]);
  // 光标不在后面（选区、没给光标）就不算
  assert.deepEqual(texts(s, null), []);
  // 已经写完的不重复
  const t = "[[甲]] 后";
  assert.deepEqual(texts(t, t.length), [["甲", "[[]]"]]);
  // 换了行就不算
  assert.deepEqual(texts("[[甲\n乙", 5), []);
});

test("行内代码里的 [[ 不算链接", () => {
  const s = "`[[x]]` 和 [[y]]";
  assert.deepEqual(
    linkRanges(s, null, [{ from: 0, to: 7 }]).map((l) => s.slice(l.textFrom, l.textTo)),
    ["y"],
  );
});

const files = [
  { name: "Pasted image 1.png", folder: "附件", isNote: false },
  { name: "周会纪要", folder: "", isNote: true },
  { name: "周.png", folder: "附件", isNote: false },
  { name: "年度计划", folder: "项目", isNote: true },
];

test("[[ 补全：同一档里笔记排在图片前面", () => {
  assert.deepEqual(rankLinkTargets(files, "周", 12).map((x) => x.name), ["周会纪要", "周.png"]);
  // 没输入：按传进来的顺序（最近修改），笔记在前
  assert.deepEqual(rankLinkTargets(files, "", 12).map((x) => x.name), ["周会纪要", "年度计划", "Pasted image 1.png", "周.png"]);
  // 完全同名排最前，路径里包含排最后
  assert.deepEqual(rankLinkTargets(files, "年度计划", 12).map((x) => x.name), ["年度计划"]);
  assert.deepEqual(rankLinkTargets(files, "项目", 12).map((x) => x.name), ["年度计划"]);
  assert.equal(rankLinkTargets(files, "", 1).length, 1);
});

// 表格 #25：格子里输入 [[# 不补全标题

test("光标前正在写的链接：文件、标题、块，别名、多级标题、全局块搜索不补全", () => {
  assert.deepEqual(linkInput("看 [[周会"), { kind: "file", start: 4, query: "周会" });
  assert.deepEqual(linkInput("[["), { kind: "file", start: 2, query: "" });
  assert.deepEqual(linkInput("[[#"), { kind: "heading", start: 2, path: "", query: "" });
  assert.deepEqual(linkInput("![[周会#第一"), { kind: "heading", start: 3, path: "周会", query: "第一" });
  // # 前多打了空格：还是这篇笔记的标题，不是标签
  assert.deepEqual(linkInput("[[周会 #第"), { kind: "heading", start: 2, path: "周会", query: "第" });
  // 块引用：[[笔记^、[[笔记#^、[[#^、[[^ 及带空格/嵌入前缀
  assert.deepEqual(linkInput("[[周会^"), { kind: "block", start: 2, path: "周会", query: "" });
  assert.deepEqual(linkInput("[[周会^段"), { kind: "block", start: 2, path: "周会", query: "段" });
  assert.deepEqual(linkInput("[[周会 ^段"), { kind: "block", start: 2, path: "周会", query: "段" });
  assert.deepEqual(linkInput("[[周会#^"), { kind: "block", start: 2, path: "周会", query: "" });
  assert.deepEqual(linkInput("[[周会#^段"), { kind: "block", start: 2, path: "周会", query: "段" });
  assert.deepEqual(linkInput("[[周会 #^段"), { kind: "block", start: 2, path: "周会", query: "段" });
  assert.deepEqual(linkInput("[[#^"), { kind: "block", start: 2, path: "", query: "" });
  assert.deepEqual(linkInput("[[#^段"), { kind: "block", start: 2, path: "", query: "段" });
  assert.deepEqual(linkInput("[[^"), { kind: "block", start: 2, path: "", query: "" });
  assert.deepEqual(linkInput("[[^段"), { kind: "block", start: 2, path: "", query: "段" });
  assert.deepEqual(linkInput("[[ ^段"), { kind: "block", start: 2, path: "", query: "段" });
  assert.deepEqual(linkInput("![[周会^段"), { kind: "block", start: 3, path: "周会", query: "段" });
  assert.deepEqual(linkInput("![[#^"), { kind: "block", start: 3, path: "", query: "" });
  assert.deepEqual(linkInput("![[^"), { kind: "block", start: 3, path: "", query: "" });
  assert.deepEqual(linkInput("[[周会^## 标题"), { kind: "block", start: 2, path: "周会", query: "## 标题" });
  assert.deepEqual(linkInput("[[周会#^## 标题"), { kind: "block", start: 2, path: "周会", query: "## 标题" });
  for (const s of ["[[周会|", "[[周会|别 #", "[[周会|别 ^", "[[周会#甲#", "[[周会#甲^", "[[周会# ^段", "[[^^", "[[周会\\|别"]) assert.deepEqual(linkInput(s), { kind: "other" }, s);
});

test("不在链接里：写完了、换了行、没开始都返回 null", () => {
  for (const s of ["", "#标签", "[单个 #标签", "[[周会]] #标签", "[[周会]] ^a", "[[周会]", "[[周会\n#标签", "[[周会\n^a", "文字 #"]) assert.equal(linkInput(s), null, s);
});

test("补全光标后紧跟的 |别名]] 与 ]]", () => {
  assert.deepEqual(completeLinkTail("|试试]]"), { consume: 5, suffix: "|试试" });
  assert.deepEqual(completeLinkTail(" |试试]]"), { consume: 6, suffix: "|试试" });
  assert.deepEqual(completeLinkTail("]]"), { consume: 2, suffix: "" });
  assert.deepEqual(completeLinkTail(" ]]"), { consume: 3, suffix: "" });
  assert.deepEqual(completeLinkTail("|试试]] [[别的]]"), { consume: 5, suffix: "|试试" });
  assert.deepEqual(completeLinkTail("|未闭合\n[[别的]]"), { consume: 0, suffix: "" });
  assert.deepEqual(completeLinkTail("|未闭合 [[别的]]"), { consume: 0, suffix: "" });
  assert.deepEqual(completeLinkTail(" 后面"), { consume: 0, suffix: "" });
});

const SAMPLE_MD = `---
title: 示例
---

%%单行纯注释%%

%%
多行注释
里面有内容
%%

# 总标题

## 副标题 %%red%%

^hd1111

已有标识的段落 ^exist1

普通段落第一行
第二行

- [ ] 待办列表项 %%green%%
  - 嵌套子项
- 带标识列表项 ^li2222

| 列A | 列B |
| --- | --- |
| 1 | 2 |
<!-- gogoga-table: {"w":[120,120]} -->

\`\`\`ts
const answer = 42;
\`\`\`

> [!note] 提示标题
> 提示内容

> 普通引用块

$$E = mc^2$$

$$
a^2 + b^2 = c^2
$$
`;

test("块候选提取：排除 frontmatter 与纯注释，覆盖标题/段落/列表/表格/代码块/callout/引用/公式", () => {
  const blocks = extractBlocks(SAMPLE_MD);
  assert.deepEqual(
    blocks.map((b) => [b.kind, b.display, b.id ?? null, b.idPlacement]),
    [
      ["heading", "# 总标题", null, "after"],
      ["heading", "## 副标题", "hd1111", "after"],
      ["paragraph", "已有标识的段落", "exist1", "inline"],
      ["paragraph", "普通段落第一行 第二行", null, "inline"],
      ["listItem", "待办列表项", null, "inline"],
      ["listItem", "嵌套子项", null, "inline"],
      ["listItem", "带标识列表项", "li2222", "inline"],
      ["table", "列A 列B 1 2", null, "after"],
      ["code", "const answer = 42;", null, "after"],
      ["callout", "提示标题 提示内容", null, "after"],
      ["blockquote", "普通引用块", null, "after"],
      ["math", "E = mc^2", null, "after"],
      ["math", "a^2 + b^2 = c^2", null, "after"],
    ],
  );
  // 表格已有空行+^id+空行也应识别复用
  const tblWithId = `| a | b |\n| - | - |\n| 1 | 2 |\n\n^tb9999\n\n<!-- gogoga-table {"w":[80,80]} -->\n`;
  assert.equal(extractBlocks(tblWithId)[0].id, "tb9999");
  // 表格紧跟 ^id 也识别
  const tblTightId = `| a | b |\n| - | - |\n| 1 | 2 |\n^tb8888\n\n`;
  assert.equal(extractBlocks(tblTightId)[0].id, "tb8888");
  // 列表内缩进表格/代码块不拆成碎块
  const listNote = `- 节点 %%table%%\n\t| x | y |\n\t| - | - |\n\t| 1 | 2 |\n\t<!-- gogoga-table {"w":[60,60]} -->\n- 下一节点\n`;
  assert.deepEqual(extractBlocks(listNote).map((b) => [b.kind, b.display]), [
    ["listItem", "节点"],
    ["listItem", "下一节点"],
  ]);
  // 标题内联 ^id 也会被识别
  assert.equal(extractBlocks("## 内联标题 ^in1234\n")[0].id, "in1234");
  // 波浪号代码块
  assert.deepEqual(extractBlocks("~~~\nfoo\n~~~\n").map((b) => [b.kind, b.display]), [["code", "foo"]]);
});

test("表格块提取：兼容单元格内转义竖线 \\|", () => {
  const md = [
    "| A \\| B | C |",
    "| --- | --- |",
    "| x\\|y | z \\| |",
    "",
    "\\|首列 | 尾列 \\|",
    "--- | ---",
    "1 | 2",
    "",
  ].join("\n");
  assert.deepEqual(
    extractBlocks(md).map((b) => [b.kind, b.display]),
    [
      ["table", "A | B C x|y z |"],
      ["table", "|首列 尾列 | 1 2"],
    ],
  );
});

test("筛块候选：空查询保序、精确ID与开头优先、多词分词、忽略不可见字符、截断上限", () => {
  const list = [
    { kind: "paragraph" as const, display: "关于项目的总结", id: undefined, startOffset: 0, endOffset: 7, startLine: 0, endLine: 0, idPlacement: "inline" as const },
    { kind: "heading" as const, display: "## 项目计划", id: undefined, startOffset: 8, endOffset: 15, startLine: 1, endLine: 1, idPlacement: "after" as const },
    { kind: "paragraph" as const, display: "隐藏\u2060字符 测试", id: "ab12cd", startOffset: 16, endOffset: 24, startLine: 2, endLine: 2, idPlacement: "inline" as const },
    { kind: "paragraph" as const, display: "项目 甲 乙 方案", id: undefined, startOffset: 25, endOffset: 34, startLine: 3, endLine: 3, idPlacement: "inline" as const },
  ];
  assert.equal(rankBlocks(list, "", 2).length, 2);
  assert.deepEqual(rankBlocks(list, "", 10), list);
  assert.deepEqual(rankBlocks(list, "项目", 10).map((b) => b.display), ["## 项目计划", "项目 甲 乙 方案", "关于项目的总结"]);
  assert.deepEqual(rankBlocks(list, "ab12cd", 10).map((b) => b.display), ["隐藏\u2060字符 测试"]);
  assert.deepEqual(rankBlocks(list, "ab12", 10).map((b) => b.display), ["隐藏\u2060字符 测试"]);
  assert.deepEqual(rankBlocks(list, "项目 方案", 10).map((b) => b.display), ["项目 甲 乙 方案"]);
  assert.deepEqual(rankBlocks(list, "隐藏字", 10).map((b) => b.display), ["隐藏\u2060字符 测试"]);
  assert.deepEqual(rankBlocks(list, "不存在", 10), []);
});

test("生成不冲突的 6 位块 ID（大小写不敏感）", () => {
  const used = new Set(["000000"]);
  let step = 0;
  const seq = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1];
  assert.equal(generateBlockId(used, () => seq[step++] / 16), "000001");
  assert.match(generateBlockId(collectBlockIds("a ^ABCDEF\nb ^123456")), /^[0-9a-f]{6}$/);
});

test("写回 ^id：复用已有 ID 不改原文；段落/列表写行尾；标题/表格/代码/引用/公式另起空行", () => {
  const fixedRand = () => 0.1; // 6 个 '1' -> "111111"
  // 已有 ID 复用，逐字节不变
  const existing = extractBlocks(SAMPLE_MD).find((b) => b.id === "exist1")!;
  assert.deepEqual(applyBlockId(SAMPLE_MD, existing), { id: "exist1", text: SAMPLE_MD });

  // 段落行尾
  const p = extractBlocks("普通段落\n\n下一段\n")[0];
  assert.deepEqual(applyBlockId("普通段落\n\n下一段\n", p, undefined, fixedRand), {
    id: "111111",
    text: "普通段落 ^111111\n\n下一段\n",
  });

  // 脑图列表项带 %%标记%%：^id 写在标记之后、子列表之前
  const liSrc = "- 节点 %%red%%\n\t- 子项\n";
  const li = extractBlocks(liSrc)[0];
  assert.deepEqual(applyBlockId(liSrc, li, undefined, fixedRand), {
    id: "111111",
    text: "- 节点 %%red%% ^111111\n\t- 子项\n",
  });

  // 标题：另起空行，保留标题行干净及后续标记行
  const hSrc = "## 标题\n%%red%%\n\n正文\n";
  const h = extractBlocks(hSrc)[0];
  assert.deepEqual(applyBlockId(hSrc, h, undefined, fixedRand), {
    id: "111111",
    text: "## 标题\n\n^111111\n\n%%red%%\n\n正文\n",
  });

  // 表格：在表格与 gogoga-table 注释之间写 \n\n^id\n\n，findTables 仍完整识别注释
  const tSrc = `| A | B |\n| --- | --- |\n| 1 | 2 |\n<!-- gogoga-table: {"w":[120,120]} -->\n`;
  const tBlock = extractBlocks(tSrc)[0];
  const tRes = applyBlockId(tSrc, tBlock, undefined, fixedRand);
  assert.equal(tRes.text, `| A | B |\n| --- | --- |\n| 1 | 2 |\n\n^111111\n\n<!-- gogoga-table: {"w":[120,120]} -->\n`);
  const found = findTables(tRes.text.split("\n"));
  assert.equal(found.length, 1);
  assert.deepEqual(found[0].meta?.w, [120, 120]);
  assert.deepEqual(found[0].tail, ["", "^111111", ""]);

  // 代码块、callout、引用、公式（文末与文中、CRLF）
  const codeSrc = "```js\nconst x = 1;\n```";
  assert.equal(insertBlockId(codeSrc, extractBlocks(codeSrc)[0], "abcdef"), "```js\nconst x = 1;\n```\n\n^abcdef");
  const qSrc = "> [!note] 标题\n> 内容\n\n后文";
  assert.equal(insertBlockId(qSrc, extractBlocks(qSrc)[0], "abcdef"), "> [!note] 标题\n> 内容\n\n^abcdef\n\n后文");
  const bqSrc = "> 引用\n> 第二行\n\n后文";
  assert.equal(insertBlockId(bqSrc, extractBlocks(bqSrc)[0], "abcdef"), "> 引用\n> 第二行\n\n^abcdef\n\n后文");
  const mSrc = "$$x+1$$\n后文";
  assert.equal(insertBlockId(mSrc, extractBlocks(mSrc)[0], "abcdef"), "$$x+1$$\n\n^abcdef\n\n后文");
  const crlfSrc = "```js\r\nx\r\n```\r\n后文";
  assert.equal(insertBlockId(crlfSrc, extractBlocks(crlfSrc)[0], "abcdef"), "```js\r\nx\r\n```\r\n\r\n^abcdef\r\n\r\n后文");

  // 目标前新增行时仍能准确命中；目标被删时安全放弃
  const origTarget = extractBlocks("目标段落\n")[0];
  const shifted = applyBlockId("新增一行\n\n目标段落\n", origTarget, undefined, fixedRand);
  assert.equal(shifted.text, "新增一行\n\n目标段落 ^111111\n");
  assert.deepEqual(applyBlockId("别的段落\n", origTarget), { id: null, text: "别的段落\n" });
  // 并发写入时目标已有新 ID：直接复用不覆盖
  assert.deepEqual(applyBlockId("新增\n\n目标段落 ^race99\n", origTarget), { id: "race99", text: "新增\n\n目标段落 ^race99\n" });
});

const strip = (h: string) => h.replace(/[:#|^\\\r\n]|%%|\[\[|\]\]/g, " ").replace(/\s+/g, " ").trim();
const heads = headingCandidates(
  [
    { heading: "总标题", level: 1 },
    { heading: "甲乙 %%box=2%%", level: 2 },
    { heading: "隐藏\u2060字符", level: 2 },
    { heading: "带 | 竖线 # 井号: 冒号", level: 3 },
    { heading: "标题", level: 2 },
    { heading: "###", level: 2 },
  ],
  strip,
);

test("标题候选：显示时去掉注释，链接照 Obsidian 的来，看不见的字符留着", () => {
  assert.deepEqual(heads.map((h) => [h.name, h.link, h.level]), [
    ["总标题", "总标题", 1],
    ["甲乙", "甲乙 box=2", 2],
    ["隐藏\u2060字符", "隐藏\u2060字符", 2],
    ["带 | 竖线 # 井号: 冒号", "带 竖线 井号 冒号", 3],
    ["标题", "标题", 2],
  ]);
});

test("筛标题：没打字按笔记里的先后，开头匹配的在前，打不出来的字符不影响", () => {
  const names = (q: string, max = 50) => rankHeadings(heads, q, max).map((h) => h.link);
  assert.deepEqual(names(""), heads.map((h) => h.link));
  assert.deepEqual(names("", 2), ["总标题", "甲乙 box=2"]);
  assert.deepEqual(names("标题"), ["标题", "总标题"]);
  assert.deepEqual(names("隐藏字"), ["隐藏\u2060字符"]);
  assert.deepEqual(names("带 竖线"), ["带 竖线 井号 冒号"]);
  assert.deepEqual(names("没有"), []);
});

test("NotePickerModal 查询解析与防误建笔记校验", () => {
  assert.deepEqual(parseNotePickerQuery("周会"), { kind: "file", query: "周会" });
  assert.deepEqual(parseNotePickerQuery(""), { kind: "file", query: "" });
  assert.deepEqual(parseNotePickerQuery("笔记#"), { kind: "heading", path: "笔记", query: "" });
  assert.deepEqual(parseNotePickerQuery("#节"), { kind: "heading", path: "", query: "节" });
  assert.deepEqual(parseNotePickerQuery("笔记#^k8"), { kind: "block", path: "笔记", query: "k8" });
  assert.deepEqual(parseNotePickerQuery("笔记^"), { kind: "block", path: "笔记", query: "" });
  assert.deepEqual(parseNotePickerQuery("#^"), { kind: "block", path: "", query: "" });
  assert.deepEqual(parseNotePickerQuery("^abc"), { kind: "block", path: "", query: "abc" });
  assert.deepEqual(parseNotePickerQuery("^^"), { kind: "other" });
  assert.deepEqual(parseNotePickerQuery("笔记|别名"), { kind: "other" });
  assert.deepEqual(parseNotePickerQuery("[[笔记#^k8ue85]]"), { kind: "direct", link: { kind: "wiki", target: "笔记#^k8ue85" } });
  assert.deepEqual(parseNotePickerQuery("[[笔记#^k8ue85|旧别名]]"), { kind: "direct", link: { kind: "wiki", target: "笔记#^k8ue85", alias: "旧别名" } });
  assert.deepEqual(parseNotePickerQuery("https://example.com"), { kind: "direct", link: { kind: "url", url: "https://example.com", display: "https://example.com" } });

  assert.equal(isValidNoteName("普通笔记"), true);
  for (const bad of ["", "  ", "笔记#标题", "笔记#^k8ue85", "^id", "a/b", "a|b", "[[笔记]]", "a*b"]) {
    assert.equal(isValidNoteName(bad), false, bad);
    assert.equal(shouldOfferCreateNote(bad, "默认名", false), bad.trim() ? null : "默认名", bad);
  }
  assert.equal(shouldOfferCreateNote("新笔记", "默认名", false), "新笔记");
  assert.equal(shouldOfferCreateNote("已有笔记", "默认名", true), null);

  assert.equal(clipboardTarget({ kind: "wiki", target: "笔记#^k8ue85", alias: "旧" }), "笔记#^k8ue85");
  assert.equal(clipboardDisplay({ kind: "wiki", target: "笔记#^k8ue85", alias: "旧" }), "笔记#^k8ue85");
  assert.equal(clipboardTarget({ kind: "url", url: "https://a.cn/x%20y", display: "https://a.cn/x y" }), "https://a.cn/x%20y");
  assert.equal(clipboardDisplay({ kind: "url", url: "https://a.cn/x%20y", display: "https://a.cn/x y" }), "https://a.cn/x y");
});
