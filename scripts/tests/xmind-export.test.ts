import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { parseMarkdown } from "../../src/markdown";
import { setLocale } from "../../src/i18n";
import { parseXmind, xmindSheetToMarkdown } from "../../src/xmind";
import { describeExportLost, docToXmind, noteToPlain, packXmind, type XmindExportOptions } from "../../src/xmind-export";
import { STRUCTURES, type Structure } from "../../src/layout";

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3, 250]);
const opts = (o: Partial<XmindExportOptions> = {}): XmindExportOptions => ({
  title: "测试",
  structure: "mindmap",
  loadImage: async (l) => (l.includes("缺") ? null : { data: PNG, ext: "png", width: 800, height: 400 }),
  ...o,
});
type T = { id: string; title: string; children?: { attached?: T[]; detached?: T[]; summary?: T[]; callout?: T[] } } & Record<string, any>;
async function run(md: string, o?: Partial<XmindExportOptions>) {
  const out = await docToXmind(parseMarkdown(`---\nmindmap: true\n---\n\n${md}`), opts(o));
  const sheet = out.sheets[0] as unknown as { rootTopic: T; relationships?: any[]; title: string };
  return { out, sheet, root: sheet.rootTopic, kids: sheet.rootTopic.children?.attached ?? [] };
}

test("节点、备注、折叠、颜色", async () => {
  const { kids, root, sheet } = await run("# 根\n\n## 甲 %%red fold%%\n第一行\n\n第二行\n\n- 子 %%#123456%%\n\n## 乙\n");
  assert.equal(sheet.title, "测试");
  assert.equal(root.structureClass, "org.xmind.ui.map.unbalanced");
  assert.deepEqual(kids.map((k) => k.title), ["甲", "乙"]);
  assert.equal(kids[0].branch, "folded");
  assert.equal(kids[0].notes.plain.content, "第一行\n\n第二行");
  assert.equal(kids[0].style.properties["svg:fill"], "#f9a3a3");
  assert.equal(kids[0].style.properties["fo:color"], "#1f1f1f");
  assert.equal(kids[0].children!.attached![0].style.properties["fo:color"], "#ffffff");
});

test("行内格式只留文字，网址当超链接，标记和任务框留在文字里", async () => {
  const { kids, out } = await run(
    [
      "# 根", "",
      "- **粗** ==🔴红== <span style=\"color:#e03e3e\">字</span> `a*b`",
      "- 看 [官网](https://a.com/x) 和 https://b.com",
      "- [ ] ⭐ 事项",
      "- 1️⃣ [x] 做完",
      "- 一<br>二",
      "- [[别的笔记|叫法]]",
      "- 2\\*3 #标签 $x^2$",
      "- [文档](附件/a.pdf)",
    ].join("\n"),
  );
  assert.deepEqual(kids.map((k) => k.title), ["粗 红 字 a*b", "看 官网 和 https://b.com", "☐ ⭐ 事项", "☑ 1️⃣ 做完", "一\n二", "叫法", "2*3 #标签 $x^2$", "文档"]);
  assert.equal(kids[1].href, "https://a.com/x");
  assert.equal(out.lost.links, 2);
  assert.equal(out.lost.math, 1);
});

test("图片：打包、尺寸、位置；多的放成子主题；读不到的留名字", async () => {
  const { kids, out } = await run(
    ["# 根", "", "- ![[a.png|300]] 说明", "- 说明 ![[a.png]]", "- ![[a.png]] 左 %%img=side%%", "- ![[a.png]]![[b.png]]", "  - 原来的子节点", "- ![[夹/缺.png]]", "- ![图|120](https://x.com/c.webp)"].join("\n"),
  );
  assert.deepEqual([kids[0].title, kids[0].image.width, kids[0].image.height, kids[0].image.align], ["说明", 300, 150, "top"]);
  assert.deepEqual([kids[1].title, kids[1].image.width, kids[1].image.align], ["说明", 240, "bottom"]);
  assert.equal(kids[2].image.align, "left");
  assert.equal(kids[3].title, "");
  assert.deepEqual(kids[3].children!.attached!.map((c) => [c.title, !!c.image]), [["原来的子节点", false], ["", true]]);
  assert.equal(kids[4].title, "缺.png");
  assert.equal(kids[5].image.width, 120);
  // 同一张图只存一份
  assert.equal(out.resources.size, 3);
  assert.equal(kids[0].image.src, kids[1].image.src);
  assert.ok(out.resources.has(kids[0].image.src.slice(4)));
  assert.equal(out.lost.moreImages, 1);
  assert.equal(out.lost.images, 1);
});

test("外框、概要、标注、关联线、自由主题、编号", async () => {
  const { root, kids, sheet } = await run(
    [
      "# 根", "",
      "## 自由 %%float x=300 y=-80%%", "", "- 下面", "",
      '## 甲 %%box=2 "框" rel=r1 "关系"%%', "",
      "## 乙 %%summary=2 \"小结\"%%", "",
      '## 丙 %%callout "注<br>二" cc=blue%%', "", "1. 一", "2. 二", "",
      "## 丁 %%id=r1 layout=org-down%%", "",
    ].join("\n"),
  );
  assert.deepEqual(kids.map((k) => k.title), ["甲", "乙", "丙", "丁"]);
  assert.deepEqual(root.children!.detached!.map((d) => [d.title, d.position]), [["自由", { x: 300, y: -80 }]]);
  assert.deepEqual(root.boundaries.map((b: any) => [b.range, b.title]), [["(0,1)", "框"]]);
  assert.equal(root.summaries[0].range, "(1,2)");
  assert.deepEqual(root.children!.summary!.map((s) => [s.id === root.summaries[0].topicId, s.title]), [[true, "小结"]]);
  assert.equal(kids[2].children!.callout![0].title, "注\n二");
  assert.deepEqual(kids[2].children!.attached!.map((c) => c.title), ["1. 一", "2. 二"]);
  assert.equal(kids[3].structureClass, "org.xmind.ui.org-chart.down");
  assert.deepEqual(sheet.relationships!.map((r) => [r.end1Id === kids[0].id, r.end2Id === kids[3].id, r.title]), [[true, true, "关系"]]);
});

test("图里跳转的链接写成主题链接；隐藏的节点不带", async () => {
  const { kids, out } = await run("# 根\n\n## 甲\n\n- [[#乙|去乙]]\n- [[#没有]]\n- [[#^b1]]\n\n## 乙\n\n- 丙 ^b1\n- 藏着 %%hide%%\n");
  const a = kids[0].children!.attached!;
  assert.equal(a[0].href, `xmind:#${kids[1].id}`);
  assert.equal(a[1].href, undefined);
  assert.equal(a[2].href, `xmind:#${kids[1].children!.attached![0].id}`);
  assert.equal(out.lost.links, 1);
  assert.ok(!JSON.stringify(out.sheets).includes("藏着"));
});

test("备注里的格式、表格、代码", () => {
  assert.equal(
    noteToPlain("> [!note]\n> **粗** [站](https://a.com)\n> - [x] 项\n>\n> ```js\n> a ** b\n> ```"),
    "粗 站 (https://a.com)\n- ☑ 项\n\na ** b",
  );
  assert.equal(noteToPlain('| 甲 | 乙 |\n| --- | --- |\n| 1 | **2** |\n<!-- gogoga-table: {"w":[1]} -->\n完'), "甲 | 乙\n1 | 2\n\n完");
});

test("每种结构导出再打开还是它（XMind 没有的纵向左、右、左右两侧换成交错，标题在顶部的表格换成普通表格，框图换成逻辑图）", async () => {
  for (const { id } of STRUCTURES) {
    const { out } = await run("# 根\n\n## 甲\n", { structure: id });
    const [sheet] = await parseXmind(packXmind(out));
    const back = /mindmap-structure: (\S+)/.exec(xmindSheetToMarkdown(sheet))?.[1];
    const want: Partial<Record<Structure, Structure>> = { "timeline-v-left": "timeline-v-alt", "timeline-v-right": "timeline-v-alt", "timeline-v-both": "timeline-v-alt", "table-top": "table", panels: "logic-right" };
    assert.equal(back, want[id] ?? id);
  }
});

test("导出再用插件打开：内容一样", async () => {
  const md = [
    "# 根", "",
    "## 甲 %%box=2 \"框\"%%", "", "备注一行", "", "- ![[a.png|300]] 图", "- [网](https://a.com)", "",
    "## 乙 %%fold #a3e5a2%%", "", "- 子 %%callout \"注\"%%", "",
    "## 丙 %%summary=1 \"小结\"%%", "",
    "## 自由 %%float x=10 y=20%%", "",
  ].join("\n");
  const { out } = await run(md, { structure: "logic-right" });
  const [sheet] = await parseXmind(packXmind(out));
  const back = xmindSheetToMarkdown(sheet, {}, () => "a.png");
  for (const s of ['%%box=2 "框"%%', "备注一行", "![[a.png|300]] 图", "[网](https://a.com)", "%%a3e5a2 fold%%", '%%callout "注"%%', '%%summary "小结"%%', "%%float x=10 y=20%%"]) {
    assert.ok(back.includes(s), `${s}\n---\n${back}`);
  }
  assert.deepEqual([...sheet.images!.values()][0], PNG);
});

test("zip 用系统的 unzip 校验得过", async () => {
  const { out } = await run("# 根\n\n- ![[a.png]]\n");
  const f = path.join(mkdtempSync(path.join(tmpdir(), "xm-")), "a.xmind");
  writeFileSync(f, new Uint8Array(packXmind(out)));
  assert.match(execFileSync("unzip", ["-t", f], { encoding: "utf8" }), /No errors detected/);
});

test("提示里列出变了样的内容；都带上了不提示", async () => {
  setLocale("zh");
  const a = await run("# 根\n\n- $x$\n- ![[v.mp4]]\n");
  assert.equal(describeExportLost(a.out.lost), "有些内容到 XMind 里变了样：1 个公式只留源码、1 个视频、音频或嵌入的文件只留名字");
  assert.equal(describeExportLost((await run("# 根\n\n- 甲\n")).out.lost), "");
});

test("无背景（%%none%%）：导出写 svg:fill none，导回来还是无背景（#88）", async () => {
  const { out, kids } = await run("# 根\n\n- 甲 %%none%%\n- 乙\n");
  assert.equal(kids[0].style.properties["svg:fill"], "none");
  assert.equal(kids[1].style, undefined);
  const back = xmindSheetToMarkdown((await parseXmind(packXmind(out)))[0], { maxHeadingLevel: 1 });
  assert.match(back, /甲 %%none%%/);
  assert.ok(!/乙 %%/.test(back));
});

test("font 颜色与 style 标签导出成 XMind 纯文字，不露源码", async () => {
  const { kids } = await run('# 根\n\n- 前<font color=" #125db3 ">文字</font>和<font style="color: #ef1234">红字</font>后\n');
  assert.equal(kids[0].title, "前文字和红字后");
});

test("带单引号颜色 / 高亮的概要与关联线文字导出成 XMind 纯文字，不露源码", async () => {
  const { root, sheet } = await run(
    [
      "# 根", "",
      `- 甲 %%summary=1 "<span style='color: #e03e3e'>红结论</span>" rel=r1 "<span style='color: #2f80ed'>蓝关系</span>"%%`,
      `- 乙 %%id=r1 summary=1 "<mark style='background: #ffd43b'>黄结论</mark>"%%`,
    ].join("\n"),
  );
  assert.deepEqual(root.children!.summary!.map((s) => s.title), ["红结论", "黄结论"]);
  assert.deepEqual(sheet.relationships!.map((r) => r.title), ["蓝关系"]);
});
