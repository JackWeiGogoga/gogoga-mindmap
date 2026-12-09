/**
 * 颜色的名字（B 站用户反馈：黄色 = 核心观点、蓝色 = 关键信息）：存在设置的 colorNames 里，按颜色值对应；
 * 老设置没有这一项、存坏了都能读；颜色清单本身（nodeColors / textColors 字符串）格式不变
 */
import assert from "node:assert/strict";
import test from "node:test";
import { cleanColorName, cleanColorNames, colorName, colorNameIn, legendEntries, moveColorName, useColorNames, withColorName, type ColorNames } from "../../src/color-names";
import { parseNodeColors } from "../../src/markdown";
import { parseColorList } from "../../src/format";

const empty = (): ColorNames => ({ node: {}, text: {} });

test("老设置没有 colorNames、存坏了：读成空的两份", () => {
  assert.deepEqual(cleanColorNames(undefined), empty());
  assert.deepEqual(cleanColorNames(null), empty());
  assert.deepEqual(cleanColorNames("yellow=核心观点"), empty());
  assert.deepEqual(cleanColorNames({ node: null, text: [1, 2] }), empty());
  assert.deepEqual(cleanColorNames({ node: { yellow: 3, blue: "", red: "   " } }), empty());
});

test("读设置：键统一小写，名字去掉多余空白、截断", () => {
  const got = cleanColorNames({ node: { " Yellow ": " 核心\n观点 ", "#2F80ED": "关键信息" }, text: { "#E03E3E": "重点" }, other: { x: "y" } });
  assert.deepEqual(got, { node: { yellow: "核心 观点", "#2f80ed": "关键信息" }, text: { "#e03e3e": "重点" } });
  assert.equal([...cleanColorName("很".repeat(50))].length, 30);
});

test("存回去再读一遍不变（JSON 往返）", () => {
  let n = empty();
  n = withColorName(n, "node", "yellow", "核心观点");
  n = withColorName(n, "node", "#2F80ED", "关键信息");
  n = withColorName(n, "text", "#e03e3e", "重点");
  assert.deepEqual(cleanColorNames(JSON.parse(JSON.stringify(n))), n);
});

test("起名、改名、清空名字；不改原来那份", () => {
  const a = empty();
  const b = withColorName(a, "node", "Yellow", "核心观点");
  assert.deepEqual(a, empty());
  assert.equal(colorNameIn(b, "node", "yellow"), "核心观点");
  assert.equal(colorNameIn(b, "node", "YELLOW"), "核心观点");
  // 节点颜色和文字颜色各是各的
  assert.equal(colorNameIn(b, "text", "yellow"), "");
  const c = withColorName(b, "node", "yellow", "  ");
  assert.deepEqual(c, empty());
  assert.equal(colorNameIn(null, "node", "yellow"), "");
  assert.equal(colorNameIn(b, "node", null), "");
});

test("清单里换了颜色：名字跟到新颜色上", () => {
  const a = withColorName(withColorName(empty(), "node", "yellow", "核心观点"), "node", "blue", "关键信息");
  const b = moveColorName(a, "node", "yellow", "#FFD43B");
  assert.deepEqual(b.node, { "#ffd43b": "核心观点", blue: "关键信息" });
  // 没名字的、换成同一个颜色的：不变
  assert.equal(moveColorName(a, "node", "red", "green"), a);
  assert.equal(moveColorName(a, "node", "yellow", "YELLOW"), a);
  // 新颜色原来的名字被盖掉
  assert.deepEqual(moveColorName(a, "node", "yellow", "blue").node, { blue: "核心观点" });
});

test("颜色清单的字符串格式不变：有没有名字，nodeColors / textColors 解析结果一样", () => {
  assert.deepEqual(parseNodeColors("yellow, blue, #e5484d"), ["yellow", "blue", "#e5484d"]);
  assert.deepEqual(parseColorList("#e03e3e, #2f80ed"), ["#e03e3e", "#2f80ed"]);
});

test("图例：只列图里用到、起了名字的颜色，按清单顺序，清单外的排后面", () => {
  const names = cleanColorNames({ node: { yellow: "核心观点", blue: "关键信息", red: "风险", "#e5484d": "自选" } });
  const palette = ["red", "yellow", "green", "blue"];
  assert.deepEqual(legendEntries(names, palette, ["blue", "#E5484D", "green", "yellow", "blue"]), [
    { color: "yellow", name: "核心观点" },
    { color: "blue", name: "关键信息" },
    { color: "#e5484d", name: "自选" },
  ]);
  assert.deepEqual(legendEntries(names, palette, []), []);
  assert.deepEqual(legendEntries(null, palette, ["yellow"]), []);
});

test("界面取名字：插件接上设置前没有名字，接上后跟着设置变", () => {
  useColorNames(() => null);
  assert.equal(colorName("node", "yellow"), "");
  let names = withColorName(empty(), "node", "yellow", "核心观点");
  useColorNames(() => names);
  assert.equal(colorName("node", "yellow"), "核心观点");
  names = withColorName(names, "node", "yellow", "重点");
  assert.equal(colorName("node", "yellow"), "重点");
  useColorNames(() => null);
});
