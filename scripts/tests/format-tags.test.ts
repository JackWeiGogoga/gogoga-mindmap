/** 加格式、清除格式都不能把 <span style=…> 这类标签拆成两半：样式没了，里面的颜色代码还会变成 Obsidian 的标签 */
import assert from "node:assert/strict";
import test from "node:test";
import { tagScraps, type InlineFormat } from "../../src/format";
import { applyFormat } from "../../src/format-apply";

const K = '<mark style="background:#ffd43b99">';
const FORMATS: InlineFormat[] = [
  { kind: "color", color: "#e03e3e" },
  { kind: "bg", color: "#69db7c99" },
  { kind: "bold" },
  { kind: "italic" },
  { kind: "highlight" },
  { kind: "underline" },
  { kind: "strike" },
  { kind: "nocolor" },
  { kind: "nobg" },
  { kind: "clear" },
];

test("选区从标签中间开始：只给选中的字加格式", () => {
  const text = `前${K}荧光字</mark>后`;
  const at = text.indexOf("#ffd43b99");
  const end = text.indexOf("光") + 1;
  assert.equal(applyFormat(text, at, end, { kind: "bold" }).text, `前${K}**荧光**字</mark>后`);
  assert.equal(applyFormat(text, at, end, { kind: "color", color: "#e03e3e" }).text, `前${K}<span style="color:#e03e3e">荧光</span>字</mark>后`);
});

test("选区在收尾标签、<u>、<br> 中间结束：标签还是完整的", () => {
  const text = `${K}荧光</mark>后`;
  assert.equal(applyFormat(text, text.indexOf("光"), text.indexOf("</mark>") + 3, { kind: "bold" }).text, `${K}荧**光**</mark>后`);
  assert.equal(applyFormat("甲乙<br>丙", 1, 4, { kind: "bold" }).text, "甲**乙**<br>丙");
  assert.equal(applyFormat("甲<u>乙丙</u>", 2, 5, { kind: "bold" }).text, "甲<u>**乙**丙</u>");
});

test("只选了标签里的字：什么都不改", () => {
  const text = `前${K}荧光</mark>后`;
  const at = text.indexOf("#ffd43b99");
  for (const fmt of FORMATS.filter((f) => f.kind !== "clear")) assert.deepEqual(applyFormat(text, at, at + 9, fmt), { text, start: at, end: at + 9 }, fmt.kind);
});

test("普通文字里的 color:、style= 照样能加减格式", () => {
  const text = "写 color: red 和 style=x";
  const bold = applyFormat(text, 4, 6, { kind: "bold" });
  assert.equal(bold.text, "写 co**lo**r: red 和 style=x");
  assert.equal(applyFormat(bold.text, bold.start, bold.end, { kind: "bold" }).text, text);
});

test("tagScraps：残缺的、不成对的才算", () => {
  assert.equal(tagScraps(`${K}字</mark><u>字</u><br>color: #ffffff style=x`), 0);
  for (const bad of ['#ffd43b99">字</mark>', '<mark style="background: | #ffd43b99">字</mark>', `${K}字</ma**rk>`, "<u>字", '<sp**an style="color:#e03e3e">字</span>']) assert.ok(tagScraps(bad) > 0, bad);
});

test("随便选、反复加减格式（选区可以落在标签中间）：标签始终完整、成对", () => {
  let seed = 7;
  const rnd = (n: number) => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) % n;
  const bases = ["甲乙丙丁戊己庚辛", "甲乙\n丙丁\n\n戊己", "甲 **乙丙** 丁 [[链接]] 戊", "甲`代码`乙==亮==丙", `${K}甲乙</mark>丙<u>丁</u>`];
  let changed = 0;
  for (let i = 0; i < 4000; i++) {
    let text = bases[rnd(bases.length)];
    for (let k = 0; k < 6; k++) {
      const a = rnd(text.length + 1);
      const b = rnd(text.length + 1);
      const r = applyFormat(text, Math.min(a, b), Math.max(a, b), FORMATS[rnd(FORMATS.length)]);
      assert.equal(tagScraps(r.text), 0, `${JSON.stringify(text)} [${a},${b}] → ${JSON.stringify(r.text)}`);
      if (r.text !== text) changed++;
      text = r.text;
    }
  }
  assert.ok(changed > 8000, `只改了 ${changed} 次，这组测试没测到东西`);
});

test("safeStyle：只留颜色、底色、粗细、斜体、下划线 / 删除线，值要对得上", async () => {
  const { safeStyle } = await import("../../src/format");
  assert.equal(safeStyle("color: #1f3a5f; font-weight: bold;"), "color: #1f3a5f; font-weight: bold");
  assert.equal(safeStyle("color: #d32f2f; background-color: #fff3cd;"), "color: #d32f2f; background-color: #fff3cd");
  assert.equal(safeStyle("position: fixed; color: red; background: url(x.png); font-style: italic"), "color: red; font-style: italic");
  assert.equal(safeStyle("color: expression(alert(1)); font-weight: 900"), "font-weight: 900");
  assert.equal(safeStyle("text-decoration: underline; width: 100px"), "text-decoration: underline");
});

test("tagScraps：带别的样式的完整标签不算残缺", () => {
  assert.equal(tagScraps('<span style="color: #1f3a5f; font-weight: bold;">字</span>'), 0);
  assert.equal(tagScraps('<span style="color: #1f3a5f; font-weight: bold;">字'), 1);
});

// 群友 zhiqiang（2026-12-13）：选区连看不见的 == / ** 一起选上，或只盖住一段下划线的一半，加的格式和原来的交错，渲染成源码
test("选到格式最前、最后的字时不把标记符包进去", async () => {
  const { applyFormat } = await import("../../src/format-apply");
  const U = { kind: "underline" } as const;
  const h = "==下划线如果在两边，样式渲染不正确==";
  assert.equal(applyFormat(h, 0, 5, U).text, "==<u>下划线</u>如果在两边，样式渲染不正确==");
  assert.equal(applyFormat(h, h.length - 5, h.length, U).text, "==下划线如果在两边，样式渲染<u>不正确</u>==");
  const b = "**下划线如果在两边**";
  assert.equal(applyFormat(b, 0, 5, U).text, "**<u>下划线</u>如果在两边**");
  assert.equal(applyFormat(b, b.length - 4, b.length, U).text, "**下划线如果在<u>两边</u>**");
  // 连标签一起选中整段下划线：还是去掉下划线
  assert.equal(applyFormat("甲<u>下划线</u>乙", 1, 11, U).text, "甲下划线乙");
});

test("选区只盖住一段格式的一半：扩到整段，标签不交错", async () => {
  const { applyFormat } = await import("../../src/format-apply");
  const C = { kind: "color", color: "#1e7d45" } as const;
  const u = "<u>下划线</u>如果在两边，样式渲染<u>不正确</u>";
  const want = '<span style="color:#1e7d45"><u>下划线</u>如果在两边，样式渲染<u>不正确</u></span>';
  assert.equal(applyFormat(u, 3, u.length - 4, C).text, want);
  assert.equal(applyFormat(u, 3, u.length, C).text, want);
  assert.equal(applyFormat(u, 0, u.length - 4, C).text, want);
  // 选区在一段格式里面：照旧只改选中的
  assert.equal(applyFormat("==甲乙丙==", 3, 4, { kind: "underline" }).text, "==甲<u>乙</u>丙==");
});

test("正好选中整段格式（连两头标记）：照旧当整段，不往里退", async () => {
  const { applyFormat } = await import("../../src/format-apply");
  const b = "**整段节点**";
  assert.equal(applyFormat(b, 0, b.length, { kind: "color", color: "purple" }).text, '<span style="color:purple">**整段节点**</span>');
});

test("safeColor 与 font 标签安全：完整不算残缺、选区不拆坏标签、清除格式可去掉", async () => {
  const { safeColor } = await import("../../src/format");
  assert.equal(safeColor(' " #125db3 " '), "#125db3");
  assert.equal(safeColor("'rgb(1, 2, 3)'"), "rgb(1, 2, 3)");
  assert.equal(safeColor("red"), "red");
  assert.equal(safeColor("red;position:fixed"), "");
  assert.equal(safeColor("url(x)"), "");
  assert.equal(safeColor('"red\''), "");

  const f = '<font color=" #125db3 ">文字</font>';
  const fs = '<font style="font-weight: bold; color: #ef1234;">字</font>';
  assert.equal(tagScraps(f), 0);
  assert.equal(tagScraps(fs), 0);
  assert.ok(tagScraps('<font color=" #125db3 ">字') > 0);
  assert.ok(tagScraps('<font col**or="#125db3">字</font>') > 0);

  const text = `前${f}后`;
  const hexAt = text.indexOf("#125db3");
  const mid = text.indexOf("文");
  // 从标签内部拖到字上：标签完整，只给选中的字加格式
  assert.equal(applyFormat(text, hexAt, mid + 1, { kind: "bold" }).text, '前<font color=" #125db3 ">**文**字</font>后');
  // 只选标签里的色号：不改动
  assert.deepEqual(applyFormat(text, hexAt, hexAt + 7, { kind: "bold" }), { text, start: hexAt, end: hexAt + 7 });
  // 清除格式去掉 font 标签
  assert.equal(applyFormat(text, mid, mid + 2, { kind: "clear" }).text, "前文字后");
});
