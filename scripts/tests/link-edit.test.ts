import assert from "node:assert/strict";
import test from "node:test";
import { linkRanges } from "../../src/cm-format";
import { headingCandidates, linkInput, rankHeadings, rankLinkTargets } from "../../src/link-rank";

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

test("光标前正在写的链接：文件、标题，别名、块、多级标题不补全", () => {
  assert.deepEqual(linkInput("看 [[周会"), { kind: "file", start: 4, query: "周会" });
  assert.deepEqual(linkInput("[["), { kind: "file", start: 2, query: "" });
  assert.deepEqual(linkInput("[[#"), { kind: "heading", start: 2, path: "", query: "" });
  assert.deepEqual(linkInput("![[周会#第一"), { kind: "heading", start: 3, path: "周会", query: "第一" });
  // # 前多打了空格：还是这篇笔记的标题，不是标签
  assert.deepEqual(linkInput("[[周会 #第"), { kind: "heading", start: 2, path: "周会", query: "第" });
  for (const s of ["[[周会|", "[[周会|别 #", "[[#^", "[[周会^", "[[周会#甲#", "[[周会\\|别"]) assert.deepEqual(linkInput(s), { kind: "other" }, s);
});

test("不在链接里：写完了、换了行、没开始都返回 null", () => {
  for (const s of ["", "#标签", "[单个 #标签", "[[周会]] #标签", "[[周会]", "[[周会\n#标签", "文字 #"]) assert.equal(linkInput(s), null, s);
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
