import assert from "node:assert/strict";
import test from "node:test";
import { parseMarkdown, serializeMarkdown } from "../../src/markdown";
import { createNode, moveNode, numberLabel, typedNumberApplies } from "../../src/model";

const parse = (t: string) => parseMarkdown(t, { fallbackTitle: "" });
const round = (t: string) => serializeMarkdown(parse(t));

test("有序列表读进来就是编号组，写回一字不差（按顺序、全是 1.、补零、1) 都保留）", () => {
  for (const md of [
    "# T\n\n- 步骤\n\t1. 一\n\t2. 二\n\t3. 三\n",
    "# T\n\n1. 一\n1. 二\n1. 三\n",
    "# T\n\n01. 一\n02. 二\n",
    "# T\n\n1) 一\n2) 二\n",
    "# T\n\n5. 五\n6. 六\n",
  ]) assert.equal(round(md), md);
  const doc = parse("# T\n\n- 步骤\n\t1. 一\n\t2. 二\n");
  const steps = doc.root.children[0];
  assert.equal(steps.numbered, true);
  assert.deepEqual(steps.children.map(numberLabel), ["1.", "2."]);
  assert.equal(parse("# T\n\n5. 五\n6. 六\n").root.children.map(numberLabel).join(" "), "5. 6.");
});

test("混着写的（先 - 再 1.）不算编号组，原样写回", () => {
  // 两种列表中间的空行由「保留原格式」那一层保住（真实笔记对照里验过），这里只看项目符号不变
  const md = "# T\n\n- 甲\n- 乙\n1. 一\n2. 二\n";
  assert.equal(round(md), md);
  assert.ok(!parse(md).root.numbered);
});

test("编号组里插入、挪动：写回时重新按顺序编号；拖到没编号的组换回 -", () => {
  const doc = parse("# T\n\n- 步骤\n\t1. 一\n\t2. 二\n\t3. 三\n- 别的\n\t- 甲\n");
  const [steps, other] = doc.root.children;
  const added = createNode({ parent: steps, text: "插在最前", kind: "list", bullet: "" });
  steps.children.unshift(added);
  assert.equal(serializeMarkdown(doc), "# T\n\n- 步骤\n\t1. 插在最前\n\t2. 一\n\t3. 二\n\t4. 三\n- 别的\n\t- 甲\n");
  moveNode(steps.children[3], other, 1, doc.style);
  assert.equal(serializeMarkdown(doc), "# T\n\n- 步骤\n\t1. 插在最前\n\t2. 一\n\t3. 二\n- 别的\n\t- 甲\n\t- 三\n");
});

test("标题子节点编号记在父节点的 %%num%%；列表子节点不用记", () => {
  const doc = parse("# T\n\n## 第一章\n\n## 第二章\n");
  doc.root.numbered = true;
  const md = serializeMarkdown(doc);
  assert.equal(md, "# T\n%%num%%\n\n## 第一章\n\n## 第二章\n");
  const back = parse(md);
  assert.equal(back.root.numbered, true);
  assert.deepEqual(back.root.children.map(numberLabel), ["1.", "2."]);
  assert.equal(serializeMarkdown(back), md);
});

test("取消编号后列表写回普通项目符号", () => {
  const doc = parse("# T\n\n1. 一\n2. 二\n");
  doc.root.numbered = undefined;
  for (const c of doc.root.children) c.bullet = "";
  assert.equal(serializeMarkdown(doc), "# T\n\n- 一\n- 二\n");
});

test("开编号时去掉这组手打的序号：全都带才去，有一个不带就不碰", async () => {
  const { stripTypedNumbers } = await import("../../src/model");
  const doc = parse("# T\n\n- 1. 一\n- 2) 二\n- 3、三\n");
  assert.equal(stripTypedNumbers(doc.root), true);
  assert.deepEqual(doc.root.children.map((c) => c.text), ["一", "二", "三"]);
  doc.root.numbered = true;
  assert.equal(serializeMarkdown(doc), "# T\n\n1. 一\n2. 二\n3. 三\n");
  const mixed = parse("# T\n\n- 1. 一\n- 二\n");
  assert.equal(stripTypedNumbers(mixed.root), false);
  assert.deepEqual(mixed.root.children.map((c) => c.text), ["1. 一", "二"]);
  // 「2024. 年」「1.5 倍」不算序号
  const year = parse("# T\n\n- 2024. 年\n- 1.5 倍\n");
  assert.equal(stripTypedNumbers(year.root), false);
});

// ---------- 编号样式（B 站用户反馈：A. B. C. / a. b. c. / I. II. III. / 层级 1.1） ----------

test("字母编号：A..Z 之后是 AA、AB…，0 和负数照写数字", async () => {
  const { alphaNumber, formatNumber } = await import("../../src/model");
  assert.deepEqual([1, 2, 26, 27, 28, 52, 53, 702, 703].map(alphaNumber), ["A", "B", "Z", "AA", "AB", "AZ", "BA", "ZZ", "AAA"]);
  assert.equal(alphaNumber(0), "0");
  assert.equal(formatNumber(3, "A"), "C.");
  assert.equal(formatNumber(28, "a"), "ab.");
});

test("罗马数字：1–3999，超出照写数字", async () => {
  const { romanNumber, formatNumber } = await import("../../src/model");
  assert.deepEqual([1, 3, 4, 9, 14, 40, 90, 400, 1994, 3999].map(romanNumber), ["I", "III", "IV", "IX", "XIV", "XL", "XC", "CD", "MCMXCIV", "MMMCMXCIX"]);
  assert.equal(romanNumber(4000), "4000");
  assert.equal(romanNumber(0), "0");
  assert.equal(formatNumber(4, "I"), "IV.");
  assert.equal(formatNumber(12, "i"), "xii.");
  assert.equal(formatNumber(7, "1"), "7.");
});

test("%%num=A%% 读写一字不差：列表照旧写 1. 2. 3.，样式记在父节点", () => {
  for (const md of [
    "# T\n\n- 步骤 %%num=A%%\n\t1. 一\n\t2. 二\n",
    "# T\n%%num=i%%\n\n1. 一\n2. 二\n",
    "# T\n\n## 章节\n%%num=I%%\n\n### 一\n\n### 二\n",
    "# T\n\n- 甲 %%blue fold num=a%%\n\t1. 子\n",
    "# T\n%%num=1.1%%\n\n1. 一\n\t1. 一一\n\t2. 一二\n2. 二\n",
  ]) assert.equal(round(md), md);
  const doc = parse("# T\n\n- 步骤 %%num=A%%\n\t1. 一\n\t2. 二\n");
  const steps = doc.root.children[0];
  assert.equal(steps.numbered, true);
  assert.equal(steps.numStyle, "A");
  assert.equal(steps.text, "步骤");
  assert.deepEqual(steps.children.map(numberLabel), ["A.", "B."]);
  // 大小写有区别
  assert.deepEqual(parse("# T\n\n- 步骤 %%num=a%%\n\t1. 一\n").root.children[0].children.map(numberLabel), ["a."]);
  assert.deepEqual(parse("# T\n\n- 步骤 %%num=I%%\n\t1. 一\n\t2. 二\n\t3. 三\n\t4. 四\n").root.children[0].children.map(numberLabel), ["I.", "II.", "III.", "IV."]);
  // 不认识的样式：整段标记当文字，不改
  const bad = "# T\n\n- 步骤 %%num=Q%%\n";
  assert.equal(round(bad), bad);
  assert.equal(parse(bad).root.children[0].text, "步骤 %%num=Q%%");
});

test("有序列表从 3 开始：样式也从 C / III 开始", () => {
  const doc = parse("# T\n\n- 步骤 %%num=A%%\n\t3. 一\n\t4. 二\n");
  assert.deepEqual(doc.root.children[0].children.map(numberLabel), ["C.", "D."]);
});

test("层级编号：子节点接上父节点的编号（2.3.1），下级没写样式的跟着用层级编号", () => {
  const md = "# T\n%%num=1.1%%\n\n1. 一\n2. 二\n\t1. 二一\n\t2. 二二\n\t3. 二三\n\t\t1. 二三一\n\t\t2. 二三二\n";
  const doc = parse(md);
  const [one, two] = doc.root.children;
  assert.equal(numberLabel(one), "1");
  assert.equal(numberLabel(two), "2");
  assert.deepEqual(two.children.map(numberLabel), ["2.1", "2.2", "2.3"]);
  assert.deepEqual(two.children[2].children.map(numberLabel), ["2.3.1", "2.3.2"]);
  assert.equal(serializeMarkdown(doc), md);
  // 下级写了别的样式：盖住层级编号
  const mixed = parse("# T\n%%num=1.1%%\n\n1. 一\n\t1. 甲 %%num=a%%\n\t\t1. 子\n");
  assert.deepEqual(mixed.root.children[0].children.map(numberLabel), ["1.1"]);
  assert.deepEqual(mixed.root.children[0].children[0].children.map(numberLabel), ["a."]);
  // 下级明确要 1. 2. 3.（num=1）
  const plain = parse("# T\n%%num=1.1%%\n\n1. 一 %%num=1%%\n\t1. 子\n");
  assert.deepEqual(plain.root.children[0].children.map(numberLabel), ["1."]);
  assert.equal(serializeMarkdown(plain), "# T\n%%num=1.1%%\n\n1. 一 %%num=1%%\n\t1. 子\n");
  // 上级是字母编号、这一级层级编号：B.1
  const alpha = parse("# T\n%%num=A%%\n\n1. 一\n2. 二 %%num=1.1%%\n\t1. 子\n");
  assert.deepEqual(alpha.root.children[1].children.map(numberLabel), ["B.1"]);
});

test("层级编号的标题子节点：各级标题都记 num，读回来一样", () => {
  const md = "# T\n%%num=1.1%%\n\n## 一\n%%num%%\n\n### 一一\n\n### 一二\n\n## 二\n";
  const doc = parse(md);
  assert.deepEqual(doc.root.children.map(numberLabel), ["1", "2"]);
  assert.deepEqual(doc.root.children[0].children.map(numberLabel), ["1.1", "1.2"]);
  assert.equal(serializeMarkdown(doc), md);
});

test("层级编号下新加子节点接着编；加了又删掉不在文件里留下 num", async () => {
  const { continueHierarchy, removeNode, addChild } = await import("../../src/model");
  const doc = parse("# T\n%%num=1.1%%\n\n1. 一\n2. 二\n");
  const two = doc.root.children[1];
  assert.equal(continueHierarchy(two), true);
  const kid = addChild(two, doc.style, "新");
  assert.equal(numberLabel(kid), "2.1");
  assert.equal(serializeMarkdown(doc), "# T\n%%num=1.1%%\n\n1. 一\n2. 二\n\t1. 新\n");
  removeNode(kid);
  assert.equal(serializeMarkdown(doc), "# T\n%%num=1.1%%\n\n1. 一\n2. 二\n");
  // 不是层级编号的组：不自动编
  const plain = parse("# T\n\n1. 一\n");
  assert.equal(continueHierarchy(plain.root.children[0]), false);
});

test("编号组里插入、挪动：样式标记不丢、不重复，列表照旧重新按顺序写 1. 2. 3.", () => {
  const doc = parse("# T\n\n- 步骤 %%num=A%%\n\t1. 一\n\t2. 二\n- 别的\n");
  const [steps, other] = doc.root.children;
  steps.children.unshift(createNode({ parent: steps, text: "零", kind: "list", bullet: "" }));
  assert.deepEqual(steps.children.map(numberLabel), ["A.", "B.", "C."]);
  moveNode(steps.children[2], other, 0, doc.style);
  const md = serializeMarkdown(doc);
  assert.equal(md, "# T\n\n- 步骤 %%num=A%%\n\t1. 零\n\t2. 一\n- 别的\n\t- 二\n");
  assert.equal(round(md), md);
});

test("复制子树带着样式", async () => {
  const { cloneTree } = await import("../../src/model");
  const doc = parse("# T\n\n- 步骤 %%num=I%%\n\t1. 一\n");
  const copy = cloneTree(doc.root.children[0], null);
  assert.equal(copy.numStyle, "I");
  assert.deepEqual(copy.children.map(numberLabel), ["I."]);
});

test("打字编号：新打的、和位置对得上的序号才触发（花满楼反馈）", () => {
  const doc = parseMarkdown("# 根\n\n- 1-3号楼\n- 乙\n- 丙\n", { fallbackTitle: "" });
  const [a, b, c] = doc.root.children;
  // 第 2 个节点打「1、2、3号楼」：并列写法、位置也对不上
  assert.equal(typedNumberApplies(b, "乙", "1、2、3号楼"), false);
  // 位置对不上
  assert.equal(typedNumberApplies(b, "乙", "1、乙"), false);
  assert.equal(typedNumberApplies(c, "丙", "2. 丙"), false);
  // 位置对得上
  assert.equal(typedNumberApplies(a, "1-3号楼", "1、甲"), true);
  assert.equal(typedNumberApplies(b, "乙", "2. 乙"), true);
  assert.equal(typedNumberApplies(c, "", "3、丙"), true);
  // 原来就有序号：进编辑没改或只改后面的字，不触发
  assert.equal(typedNumberApplies(a, "1、甲", "1、甲"), false);
  assert.equal(typedNumberApplies(a, "1、甲", "1、甲改"), false);
  // 序号后面紧跟数字：多半是正文
  assert.equal(typedNumberApplies(a, "", "1、2号楼"), false);
  assert.equal(typedNumberApplies(a, "", "1. 2023 年总结"), false);
  // 「1.」后面没空格（1.5）不算
  assert.equal(typedNumberApplies(a, "", "1.5 倍"), false);
});
