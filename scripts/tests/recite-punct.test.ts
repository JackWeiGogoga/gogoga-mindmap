/**
 * 背诵模式「只留标点」：按标点和空白切段，标点和空白露出来，其余遮住
 */
import assert from "node:assert/strict";
import test from "node:test";
import { parseHTML } from "linkedom";
import { splitPunct, togglePunct, unwrapPunct, wrapPunct } from "../../src/recite-punct";

const show = (s: string) => splitPunct(s).map((p) => (p.blank ? "_".repeat([...p.text].length) : p.text)).join("");

test("中文按标点切段，只露标点", () => {
  assert.equal(show("床前明月光，疑是地上霜。"), "_____，_____。");
  assert.equal(show("《静夜思》——李白"), "《___》——__");
  assert.deepEqual(splitPunct("甲，乙").map((p) => p.blank), [true, false, true]);
});

test("英文按空格和标点切成一个个词", () => {
  assert.equal(show("To be, or not to be."), "__ __, __ ___ __ __.");
});

test("emoji 标记、数字前后的符号照常露出；纯标点没有要遮的", () => {
  assert.equal(show("🔥 第1条：重点"), "🔥 ___：__");
  assert.deepEqual(splitPunct("，。！").filter((p) => p.blank), []);
  assert.deepEqual(splitPunct(""), []);
});

function label(html: string) {
  const { document } = parseHTML(`<html><body><div class="mm-label">${html}</div></body></html>`);
  const root = document.querySelector<HTMLElement>(".mm-label")!;
  wrapPunct(root);
  return root;
}

function groups(root: HTMLElement) {
  return Array.from(root.querySelectorAll<HTMLElement>(".mm-pb"), (pb) => pb.dataset.pbGroup);
}

test("跨颜色、斜体、链接和粗体分组，标签内标点、独立空白和换行切段", () => {
  const root = label('坚持<font color="red">应用，发展</font><em>新</em><a><b>方向</b></a> <code>甲</code><br>乙');
  assert.deepEqual(groups(root), ["0", "0", "1", "1", "1", "2", "3"]);
});

test("块、公式、图片、预览和编辑区不拆，隔开两边", () => {
  for (const mid of ['<p>段</p>', '<span class="math">式</span>', '<img>', '<span class="mm-img-wrap">图</span>',
    '<span class="mm-map-preview">图</span>', '<span contenteditable="true">编辑</span>']) {
    assert.deepEqual(groups(label("甲" + mid + "乙")), ["0", "1"], mid);
  }
});

test("同组一起揭开和盖回，重复包裹保留状态，追加文字另起组，退出还原", () => {
  const html = '要求：秉承<span style="color:red">联</span>结为先，继续';
  const root = label(html);
  const parts = root.querySelectorAll(".mm-pb");
  togglePunct(parts[1], "mark");
  assert.equal(root.querySelectorAll(".is-revealed").length, 3);
  const wrapped = root.innerHTML;
  wrapPunct(root);
  assert.equal(root.innerHTML, wrapped);
  root.append("新增");
  wrapPunct(root);
  assert.deepEqual(groups(root), ["0", "1", "1", "1", "2", "3"]);
  togglePunct(parts[2], "mark");
  assert.equal(root.querySelectorAll(".is-revealed").length, 0);
  unwrapPunct(root);
  assert.equal(root.innerHTML, html + "新增");
  assert.equal(root.childNodes.length, 3);
});

test("嵌套高亮和加粗随任一已揭开的段显示，点高亮本身整块切换", () => {
  const html = "前<mark><strong>甲，乙</strong></mark>后";
  const root = label(html);
  const parts = root.querySelectorAll(".mm-pb");
  const mark = root.querySelector("mark")!;
  const toggle = (el: Element) => togglePunct(el, "mark, strong, b");
  const state = () => Array.from(root.querySelectorAll(".is-revealed"), (el) => el.textContent);
  toggle(parts[0]);
  assert.deepEqual(state(), ["前", "甲，乙", "甲，乙", "甲"]);
  toggle(mark);
  assert.equal(state().length, 6);
  toggle(parts[1]);
  assert.deepEqual(state(), ["甲，乙", "甲，乙", "乙", "后"]);
  toggle(parts[3]);
  assert.deepEqual(state(), []);
  toggle(mark);
  toggle(mark);
  assert.deepEqual(state(), []);
  toggle(parts[0]);
  unwrapPunct(root);
  assert.equal(root.innerHTML, html);
});
