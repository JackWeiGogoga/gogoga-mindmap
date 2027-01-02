import assert from "node:assert/strict";
import test from "node:test";
import { formatSpans, guardHiddenMarks, mergePaste, revealed, type TextEdit } from "../../src/live-preview";

/** 每段写成「种类:中间的文字」，方便看 */
const show = (text: string) => formatSpans(text).map((s) => `${s.kind}:${text.slice(s.innerFrom, s.innerTo)}${s.color ? `@${s.color}` : ""}${s.style ? `{${s.style}}` : ""}`);

test("常用格式：认出种类和中间的文字", () => {
  assert.deepEqual(show("a **粗** b *斜* c ==亮== d ~~删~~ e `码`"), ["strong:粗", "em:斜", "mark:亮", "del:删", "code:码"]);
  assert.deepEqual(show("__粗__ _斜_ <mark>亮</mark>"), ["strong:粗", "em:斜", "mark:亮"]);
});

test("颜色：带上颜色值，里面还能套格式", () => {
  assert.deepEqual(show('<span style="color:#e03e3e">红**粗**</span>'), ["color:红**粗**@#e03e3e", "strong:粗"]);
  assert.deepEqual(show('<mark style="background:#ffd43b99">黄</mark>'), ["bg:黄@#ffd43b99"]);
  assert.deepEqual(show('**<span style="color:red">蓝</span>**'), ["strong:<span style=\"color:red\">蓝</span>", "color:蓝@red"]);
});

test("标记符的位置：两头各自占的范围", () => {
  const text = 'x <span style="color:red">红</span> y';
  const [s] = formatSpans(text);
  assert.equal(text.slice(s.from, s.innerFrom), '<span style="color:red">');
  assert.equal(text.slice(s.innerTo, s.to), "</span>");
});

test("链接、公式、代码里的星号不当格式", () => {
  assert.deepEqual(show("[[a*b*c]] $x*y*z$ `**不粗**`"), ["code:**不粗**"]);
  assert.deepEqual(show("\\*不斜\\*"), []);
});

test("多行：按行找，位置按整段文字算", () => {
  const text = "第一行\n**第二**行";
  const [s] = formatSpans(text);
  assert.equal(text.slice(s.innerFrom, s.innerTo), "第二");
});

const at = (c: number) => ({ from: c, to: c });

test("Markdown 标记：光标或选区一头落在段里（含贴着两头）就露出源码", () => {
  const [s] = formatSpans("ab **粗** cd");
  assert.equal(revealed(s, [at(3)]), true);
  assert.equal(revealed(s, [at(s.to)]), true);
  assert.equal(revealed(s, [at(1), at(10)]), false);
  // 在段里拖选：一直露着，不会一选就收起
  assert.equal(revealed(s, [{ from: s.innerFrom, to: s.innerFrom + 1 }]), true);
  // 从段外选进来
  assert.equal(revealed(s, [{ from: 0, to: s.innerFrom + 1 }]), true);
  // 整段包进去（进入编辑时的全选）：不露
  assert.equal(revealed(s, [{ from: 0, to: 11 }]), false);
  assert.equal(revealed(s, []), false);
});

test("HTML 颜色标签和 <mark>：始终藏着，光标在里面也不露", () => {
  for (const text of ['a <span style="color:red">红</span> b', 'a <mark style="background:#ffd43b">黄</mark> b', "a <mark>亮</mark> b"]) {
    const [s] = formatSpans(text);
    assert.equal(s.html, true, text);
    assert.equal(revealed(s, [at(s.innerFrom)]), false, text);
  }
  assert.equal(formatSpans("a ==亮== b")[0].html, undefined);
});

test("Obsidian 彩色高亮：emoji 算在开头的标记符里，带上颜色", () => {
  const text = "a ==🔴红**粗**== b";
  const spans = formatSpans(text);
  assert.equal(spans[0].kind, "mark");
  assert.equal(spans[0].highlight, "red");
  assert.equal(text.slice(spans[0].from, spans[0].innerFrom), "==🔴");
  assert.equal(text.slice(spans[0].innerFrom, spans[0].innerTo), "红**粗**");
  assert.equal(spans[1].kind, "strong");
  assert.equal(formatSpans("==普通==")[0].highlight, undefined);
});

// ---------- 删字、打字碰到藏着的标记 ----------

/** 模拟编辑框：hidden 为 true 时所有段都藏着（「编辑时不露出格式标记」或 HTML 标签），返回改完的文字 */
function edit(text: string, e: TextEdit, backward: boolean | null, onlyHtml = false): string {
  const hidden = formatSpans(text).filter((s) => !onlyHtml || s.html);
  // tsconfig 的 lib 是 ES2020，没有 Segmenter 的类型；Node 里有
  const Seg = (Intl as unknown as { Segmenter: new () => { segment(s: string): Iterable<{ segment: string }> } }).Segmenter;
  const seg = (s: string) => [...new Seg().segment(s)].map((x) => x.segment);
  const prev = (p: number) => p - (seg(text.slice(0, p)).pop()?.length ?? 1);
  const next = (p: number) => p + (seg(text.slice(p))[0]?.length ?? 1);
  const fixed = guardHiddenMarks(text, hidden, [e], backward, prev, next) ?? [e];
  let out = text;
  for (const f of [...fixed].sort((a, b) => b.from - a.from)) out = out.slice(0, f.from) + f.insert + out.slice(f.to);
  return out;
}
const RED = '<span style="color: red">红字</span>';

test("颜色字后面退格：删最后一个字，</span> 留着", () => {
  const t = `前${RED}后`;
  const end = t.indexOf("后");
  // 编辑器把原子范围整个 </span> 当成要删的
  const r = edit(t, { from: end - "</span>".length, to: end, insert: "" }, true, true);
  assert.equal(r, '前<span style="color: red">红</span>后');
});

test("删到颜色字里一个字都不剩：整段标签一起删", () => {
  const t = '前<span style="color: red">红</span>后';
  const end = t.indexOf("后");
  assert.equal(edit(t, { from: end - "</span>".length, to: end, insert: "" }, true, true), "前后");
});

test("颜色字前面按 Delete：删第一个字", () => {
  const t = `前${RED}后`;
  const open = '<span style="color: red">';
  assert.equal(edit(t, { from: 1, to: 1 + open.length, insert: "" }, false, true), '前<span style="color: red">字</span>后');
});

test("颜色字开头往前退格：删前面那个字", () => {
  const t = `前${RED}后`;
  const open = '<span style="color: red">';
  assert.equal(edit(t, { from: 1, to: 1 + open.length, insert: "" }, true, true), `${RED}后`);
});

test("选区从颜色字中间拖到外面再删：只删看得见的字", () => {
  const t = `前${RED}后面`;
  const from = t.indexOf("字");
  assert.equal(edit(t, { from, to: t.length - 1, insert: "" }, null, true), '前<span style="color: red">红</span>面');
});

test("选区跨过标签打字：字落在选区开头，标签成对", () => {
  const t = `前${RED}后面`;
  const from = t.indexOf("字");
  assert.equal(edit(t, { from, to: t.length - 1, insert: "z" }, null, true), '前<span style="color: red">红z</span>面');
});

test("整段都选中再删：照常整个删掉", () => {
  const t = `前${RED}后`;
  assert.equal(guardHiddenMarks(t, formatSpans(t), [{ from: 1, to: t.length - 1, insert: "" }], null, (p) => p - 1, (p) => p + 1), null);
});

test("没碰到标记的改动：不管", () => {
  const t = `前${RED}后`;
  assert.equal(guardHiddenMarks(t, formatSpans(t), [{ from: 0, to: 1, insert: "" }], true, (p) => p - 1, (p) => p + 1), null);
});

test("藏着的 ** 和 ==：退格删字，标记成对", () => {
  assert.equal(edit("前**粗体**后", { from: 5, to: 7, insert: "" }, true), "前**粗**后");
  assert.equal(edit("前**粗**后", { from: 4, to: 6, insert: "" }, true), "前后");
  assert.equal(edit("前==亮==后", { from: 4, to: 6, insert: "" }, true), "前后");
});

test("套着的格式：内层删空了，外层也空了就一起删", () => {
  // **==亮==**：在最后退格，跳过 ** 和 ==，删「亮」，两层都空了
  const t = "前**==亮==**后";
  assert.equal(edit(t, { from: 8, to: 10, insert: "" }, true), "前后");
  // 外层还有别的字：只删内层
  const u = "前**甲==亮==**后";
  assert.equal(edit(u, { from: 9, to: 11, insert: "" }, true), "前**甲**后");
});

test("组合表情当一个字删", () => {
  const t = "前**👍🏻**后";
  const end = t.indexOf("后");
  assert.equal(edit(t, { from: end - 2, to: end, insert: "" }, true), "前后");
});

test("在最前面往前退格：什么都不删", () => {
  const t = "**粗**后";
  assert.deepEqual(guardHiddenMarks(t, formatSpans(t), [{ from: 0, to: 2, insert: "" }], true, (p) => p - 1, (p) => p + 1), []);
});

test("编辑器自己删掉了段里最后一个字（没碰到标记）：两头的标记一起删", () => {
  const t = '前<span style="color: red">红</span>后';
  const at = t.indexOf("红");
  assert.equal(edit(t, { from: at, to: at + 1, insert: "" }, true, true), "前后");
  assert.equal(edit("粗**甲**尾", { from: 3, to: 4, insert: "" }, true), "粗尾");
});

test("选中段里的字整个打字替换：字留在原来的格式里", () => {
  const t = '前<span style="color: red">红字</span>后';
  const a = t.indexOf("红");
  assert.equal(guardHiddenMarks(t, formatSpans(t), [{ from: a, to: a + 2, insert: "z" }], null, (p) => p - 1, (p) => p + 1), null);
  // 从段里第一个字拖到段外再打字：字落在段里
  assert.equal(edit(t, { from: a, to: t.length, insert: "z" }, null, true), '前<span style="color: red">z</span>');
});

test("下划线 <u>：认成 u，标签藏着，里面还能套格式", () => {
  const spans = formatSpans("前<u>**学校**</u>后");
  const u = spans.find((s) => s.kind === "u")!;
  assert.deepEqual([u.from, u.innerFrom, u.innerTo, u.to, u.html], [1, 4, 10, 14, true]);
  assert.ok(spans.some((s) => s.kind === "strong" && s.innerFrom === 6 && s.innerTo === 8));
});

test("带别的样式的 <span>、<mark>：编辑框里也藏标签、显示样式，里面的格式照认", () => {
  assert.deepEqual(show('<span style="color: #1f3a5f; font-weight: bold;">［**修**改］</span>'), ["styled:［**修**改］{color: #1f3a5f; font-weight: bold}", "strong:修"]);
  assert.deepEqual(show('<mark style="background:#ff9f4399; position: fixed">甲</mark>'), ["styledMark:甲{background: #ff9f4399}"]);
});

test("font 颜色只读预览：保留偏移、嵌套和跨行，只取安全样式", () => {
  const text = '前<font color=" #125db3 ">**蓝**</font>后';
  assert.deepEqual(show(text), ["color:**蓝**@#125db3", "strong:蓝"]);
  const [s] = formatSpans(text);
  assert.equal(text.slice(s.from, s.innerFrom), '<font color=" #125db3 ">');
  assert.equal(text.slice(s.innerTo, s.to), "</font>");
  assert.equal(revealed(s, [{ from: s.innerFrom, to: s.innerFrom }]), false);
  // 单引号、无引号、等号与尖括号前后空白
  assert.deepEqual(show("<font color=' #125db3 '>蓝</font>"), ["color:蓝@#125db3"]);
  assert.deepEqual(show("<font color=#125db3>蓝</font>"), ["color:蓝@#125db3"]);
  assert.deepEqual(show('<font  color = " #125db3 " >蓝</font>'), ["color:蓝@#125db3"]);
  // 嵌套 font
  assert.deepEqual(show('<font color="red">外<font color=" #125db3 ">内</font>外</font>'), ['color:外<font color=" #125db3 ">内</font>外@red', "color:内@#125db3"]);
  // 跨行与 safeStyle 过滤（只保留安全属性）
  assert.deepEqual(show('<font style="background:red; color: rgb(1, 2, 3); position: fixed">甲\n乙</font>'), ["styled:甲\n乙{background: red; color: rgb(1, 2, 3)}"]);
  assert.deepEqual(show('<font style="font-weight: bold; color: #ef1234;">红字</font>'), ["styled:红字{font-weight: bold; color: #ef1234}"]);
  assert.deepEqual(show('<font style="color:url(x);font-weight:bold">甲</font>'), ["styled:甲{font-weight: bold}"]);
  assert.deepEqual(show('<font style="color:url(x); position: fixed">甲</font>'), ["styled:甲"]);
  // 不安全或畸形写法一律拒收
  assert.deepEqual(show('<font color="red;position:fixed">甲</font>'), []);
  assert.deepEqual(show('<font color="red" onclick="x">乙</font>'), []);
  assert.deepEqual(show("<font color=\"red'>丙</font>"), []);
  assert.deepEqual(show('<font color="url(x)">丁</font>'), []);
  // 行内代码优先
  assert.deepEqual(show('`<font color="red">码</font>`'), ['code:<font color="red">码</font>']);
  // 删字碰到藏着的 </font>：标签成对保留，字删光时整段标签一起删
  const ft = '前<font color=" #125db3 ">文字</font>后';
  const fEnd = ft.indexOf("后");
  assert.equal(edit(ft, { from: fEnd - "</font>".length, to: fEnd, insert: "" }, true, true), '前<font color=" #125db3 ">文</font>后');
  const ft1 = '前<font color=" #125db3 ">文</font>后';
  const fEnd1 = ft1.indexOf("后");
  assert.equal(edit(ft1, { from: fEnd1 - "</font>".length, to: fEnd1, insert: "" }, true, true), "前后");
});

test("<strong> 这类标签：编辑时藏着，同义的粘在一起只留外层", () => {
  const text = "二者是<strong>交叉<i>关</i>系</strong>，不是";
  const spans = formatSpans(text);
  assert.deepEqual(spans.map((s) => [s.kind, text.slice(s.innerFrom, s.innerTo), s.html]), [["strong", "交叉<i>关</i>系", true], ["em", "关", true]]);
  assert.equal(revealed(spans[0], [{ from: spans[0].innerFrom, to: spans[0].innerFrom }]), false);
  assert.equal(formatSpans("<ins>甲\n乙</ins>")[0].kind, "u");
  const m = mergePaste("<strong>甲乙</strong>", 9, "<b>丙</b>");
  assert.equal(m?.insert, "丙");
});
