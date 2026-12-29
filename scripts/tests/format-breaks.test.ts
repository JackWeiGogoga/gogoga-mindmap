import assert from "node:assert/strict";
import test from "node:test";
import { carryAcrossBreaks, toEditableText } from "../../src/inline";
import { balancedSlice, breakInsideFormats, formatBreak } from "../../src/live-preview";

const RED = '<span style="color: #e03e3e">';

test("跨 <br> 的颜色：每一行自己收尾、接上", () => {
  assert.deepEqual(carryAcrossBreaks([`${RED}第一行`, "第二行</span>后面"]), [`${RED}第一行</span>`, `${RED}第二行</span>后面`]);
  assert.deepEqual(carryAcrossBreaks(["**粗", "体**"]), ["**粗**", "**体**"]);
  assert.deepEqual(carryAcrossBreaks(["a", "b"]), ["a", "b"]);
  // 嵌套：外层先开、内层先收
  assert.deepEqual(carryAcrossBreaks([`${RED}<u>甲`, "乙</u></span>"]), [`${RED}<u>甲</u></span>`, `${RED}<u>乙</u></span>`]);
});

test("编辑框里：<br> 变成换行，跨行的格式拆好", () => {
  assert.equal(toEditableText(`${RED}一<br>二</span>`), `${RED}一</span>\n${RED}二</span>`);
  assert.equal(toEditableText("一<br>二"), "一\n二");
});

test("复制颜色里的一段：补上开头和收尾", () => {
  const t = `我是，${RED}我要被复制出来</span>。`;
  const a = t.indexOf("我要");
  const b = t.indexOf("</span>");
  assert.equal(balancedSlice(t, a, b), `${RED}我要被复制出来</span>`);
  // 选区带上了开头的标签、没带结尾的（实际复制时常见）
  assert.equal(balancedSlice(t, t.indexOf("<span"), b), `${RED}我要被复制出来</span>`);
  // 只选了一半的字
  assert.equal(balancedSlice(t, a, a + 2), `${RED}我要</span>`);
  // 普通文字不动
  assert.equal(balancedSlice(t, 0, 2), "我是");
  // 选了整段（带两头标签）
  assert.equal(balancedSlice(t, t.indexOf("<span"), t.length), `${RED}我要被复制出来</span>。`);
});

test("复制：嵌套的格式按里外顺序补", () => {
  const t = `${RED}**粗体字**</span>`;
  const a = t.indexOf("体");
  assert.equal(balancedSlice(t, a, a + 1), `${RED}**体**</span>`);
});

test("在颜色里换行：先收尾、换行、再接上", () => {
  const t = `${RED}前半后半</span>`;
  const p = t.indexOf("后");
  assert.equal(breakInsideFormats(t, p), `</span>\n${RED}`);
  assert.equal(breakInsideFormats("普通文字", 2), "\n");
});

test("光标贴着格式开头或结尾换行：换行挪到标签外面，不拆出空的 <span></span>（zhiqiang 反馈）", () => {
  const t = `在联系。${RED}对当时</span>后面`;
  const open = t.indexOf("对");
  assert.deepEqual(formatBreak(t, open), { pos: t.indexOf("<span"), insert: "\n" });
  const close = t.indexOf("</span>");
  assert.deepEqual(formatBreak(t, close), { pos: close + "</span>".length, insert: "\n" });
  // 嵌套：两层一起贴着开头
  const n = `${RED}**粗**</span>`;
  assert.deepEqual(formatBreak(n, n.indexOf("粗")), { pos: 0, insert: "\n" });
  // 中间照旧收尾、接上
  assert.deepEqual(formatBreak(t, t.indexOf("当")), { pos: t.indexOf("当"), insert: `</span>\n${RED}` });
});

import { linkRange, linkWholeText, mdHref, noteHref, pasteLinkRange, unlinkText, wikilinkOf } from "../../src/inline";

test("整个节点做成链接：保留颜色，每段文字各自带链接", () => {
  const t = `我是，${RED}红色的字</span>`;
  const l = linkWholeText(t, "笔记");
  // 颜色那段写成 Markdown 链接、颜色在链接文字里（实时预览不解析标签里的 [[ ]]）
  assert.equal(l, `[[笔记|我是，]][${RED}红色的字</span>](笔记.md)`);
  assert.deepEqual(wikilinkOf(l), { target: "笔记" });
  assert.equal(unlinkText(l, "笔记"), t);
});

test("整个节点做成链接：没有格式时和以前一样", () => {
  assert.equal(linkWholeText("普通文字", "笔记"), "[[笔记|普通文字]]");
  assert.equal(linkWholeText("笔记", "笔记"), "[[笔记]]");
  assert.deepEqual(wikilinkOf("[[笔记|普通文字]]"), { target: "笔记", alias: "普通文字" });
  assert.equal(unlinkText("[[笔记|普通文字]]", "笔记"), "普通文字");
});

test("加粗、高亮颜色、斜体留在链接外面", () => {
  assert.equal(linkWholeText("**粗**和==🔴红==", "N"), "**[[N|粗]]**[[N|和]]==🔴[[N|红]]==");
  assert.equal(linkWholeText("*斜*", "N"), "*[[N|斜]]*");
});

test("指向不同笔记、或者还有普通文字时不算整个节点是链接", () => {
  assert.equal(wikilinkOf("[[甲]]**[[乙]]**"), null);
  assert.equal(wikilinkOf("前面[[甲]]"), null);
});

import { applyInlineFormat } from "../../src/format";

test("整段换文字颜色：原来局部的颜色统一换掉；去掉颜色时其他格式留着", () => {
  const t = `我是，${RED}红色</span>**粗**`;
  const blue = applyInlineFormat(t, 0, t.length, { kind: "color", color: "#2266ff" }).text;
  assert.ok(!blue.includes("#e03e3e"), blue);
  assert.equal((blue.match(/<span/g) ?? []).length, 1, blue);
  assert.ok(blue.includes("**粗**"), blue);
  const none = applyInlineFormat(blue, 0, blue.length, { kind: "nocolor" }).text;
  assert.equal(none, "我是，红色**粗**");
});

test("编辑时选中颜色里的一段做成链接：颜色在两头断开，选中的字单独是带颜色的链接", () => {
  const t = `${RED}前面红字后面</span>`;
  const a = t.indexOf("红字");
  const out = linkRange(t, a, a + 2, "笔记 甲");
  assert.equal(out, `${RED}前面</span>[${RED}红字</span>](笔记%20甲.md)${RED}后面</span>`);
  assert.equal(unlinkText(out, "笔记 甲"), `${RED}前面</span>${RED}红字</span>${RED}后面</span>`);
  // 选中整段颜色里的字：两头不留空标签
  const all = linkRange(t, t.indexOf("前面"), t.indexOf("</span>"), "N");
  assert.equal(all, `[${RED}前面红字后面</span>](N.md)`);
  // 普通文字
  assert.equal(linkRange("链接这一个", 2, 4, "N"), "链接[[N|这一]]个");
});

test("font 颜色标签：跨行拆开、复制补全、换行避开边界、做链接与取消链接", () => {
  const FONT = '<font color=" #125db3 ">';
  assert.deepEqual(carryAcrossBreaks([`${FONT}第一行`, "第二行</font>后面"]), [`${FONT}第一行</font>`, `${FONT}第二行</font>后面`]);
  assert.equal(toEditableText(`${FONT}一<br>二</font>`), `${FONT}一</font>\n${FONT}二</font>`);
  const t = `前${FONT}我要被复制</font>后`;
  const a = t.indexOf("我要");
  assert.equal(balancedSlice(t, a, a + 2), `${FONT}我要</font>`);
  assert.deepEqual(formatBreak(t, a), { pos: t.indexOf("<font"), insert: "\n" });
  assert.deepEqual(formatBreak(t, t.indexOf("</font>")), { pos: t.indexOf("</font>") + "</font>".length, insert: "\n" });
  const whole = `${FONT}文字</font>`;
  const linked = linkWholeText(whole, "笔记");
  assert.equal(linked, `[${FONT}文字</font>](笔记.md)`);
  assert.deepEqual(wikilinkOf(linked), { target: "笔记" });
  assert.equal(unlinkText(linked, "笔记"), whole);
  const sub = linkRange(`${FONT}前面蓝字后面</font>`, `${FONT}前面`.length, `${FONT}前面蓝字`.length, "笔记");
  assert.equal(sub, `${FONT}前面</font>[${FONT}蓝字</font>](笔记.md)${FONT}后面</font>`);
});

test("mdHref / noteHref 子路径与 URL 兼容", () => {
  assert.equal(mdHref("笔记#^k8ue85"), "笔记.md#^k8ue85");
  assert.equal(mdHref("笔记 甲#标题 (1)"), "笔记%20甲.md#标题%20%281%29");
  assert.equal(mdHref("#^k8ue85"), "#^k8ue85");
  assert.equal(mdHref("#标题"), "#标题");
  assert.equal(mdHref("笔记.md#^k8ue85"), "笔记.md#^k8ue85");
  assert.equal(mdHref("https://example.com/a (b)"), "https://example.com/a%20%28b%29");

  assert.equal(noteHref("笔记.md#^k8ue85"), "笔记#^k8ue85");
  assert.equal(noteHref("笔记%20甲.md#标题%20%281%29"), "笔记 甲#标题 (1)");
  assert.equal(noteHref("#^k8ue85"), "#^k8ue85");
  assert.equal(noteHref("#标题"), "#标题");
  assert.equal(noteHref("笔记.md"), "笔记");
});

test("带颜色节点链接到块/标题/URL 全链路闭环", () => {
  const whole = `${RED}整段红字</span>`;
  const linkedBlock = linkWholeText(whole, "笔记#^k8ue85");
  assert.equal(linkedBlock, `[${RED}整段红字</span>](笔记.md#^k8ue85)`);
  assert.deepEqual(wikilinkOf(linkedBlock), { target: "笔记#^k8ue85" });
  assert.equal(unlinkText(linkedBlock, "笔记#^k8ue85"), whole);

  const mixed = `前${RED}红字</span>后`;
  const linkedSelf = linkWholeText(mixed, "#^abc123");
  assert.equal(linkedSelf, `[[#^abc123|前]][${RED}红字</span>](#^abc123)[[#^abc123|后]]`);
  assert.deepEqual(wikilinkOf(linkedSelf), { target: "#^abc123" });
  assert.equal(unlinkText(linkedSelf, "#^abc123"), mixed);

  const linkedUrl = linkWholeText(mixed, "https://example.com/x");
  assert.equal(linkedUrl, `[前](https://example.com/x)[${RED}红字</span>](https://example.com/x)[后](https://example.com/x)`);
  assert.equal(linkWholeText("纯文字", "https://example.com/x"), "[纯文字](https://example.com/x)");
});

test("pasteLinkRange：HTML 标签内自动拆分，普通文字包双链，不覆盖别名", () => {
  const apply = (doc: string, from: number, to: number, clip: string) => {
    const r = pasteLinkRange(doc, from, to, clip);
    return r ? doc.slice(0, r.from) + r.insert + doc.slice(r.to) : null;
  };
  assert.equal(apply("选中文字", 0, 4, "[[笔记#^k8ue85]]"), "[[笔记#^k8ue85|选中文字]]");
  assert.equal(apply("笔记", 0, 2, "[[笔记]]"), "[[笔记]]");
  assert.equal(apply("选中文字", 0, 4, "[[笔记#^k8ue85|原别名]]"), null);
  assert.equal(apply("a|b", 0, 3, "[[笔记#^k8ue85]]"), null);

  const colored = `前${RED}红字</span>后`;
  const i = colored.indexOf("红");
  assert.equal(apply(colored, i, i + 2, "[[笔记#^k8ue85]]"), `前[${RED}红字</span>](笔记.md#^k8ue85)后`);
  assert.equal(apply(colored, i, i + 1, "[[笔记#^k8ue85]]"), `前[${RED}红</span>](笔记.md#^k8ue85)${RED}字</span>后`);
  assert.equal(apply(colored, i, i + 2, "https://example.com"), `前[${RED}红字</span>](https://example.com)后`);

  // 部分跨标签边界（红字</span>后）
  assert.equal(apply(colored, i, colored.length, "[[笔记#^k8ue85]]"), `前[${RED}红字</span>](笔记.md#^k8ue85)[[笔记#^k8ue85|后]]`);
});
