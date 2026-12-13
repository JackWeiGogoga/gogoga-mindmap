import assert from "node:assert/strict";
import test from "node:test";
import { imageEdge, imagePosOf, withImagePos } from "../../src/img-side";
import { parseMarkdown, serializeMarkdown } from "../../src/markdown";

const parse = (t: string) => parseMarkdown(t, { fallbackTitle: "" });

test("图片位置（#84）：一张图 + 文字、图在最前或最后才有位置", () => {
  assert.deepEqual(imageEdge("![[a.png|160]] 文字"), { at: "start", token: "![[a.png|160]]", rest: "文字" });
  assert.deepEqual(imageEdge("文字<br>![](https://x.com/a.jpg)"), { at: "end", token: "![](https://x.com/a.jpg)", rest: "文字" });
  assert.equal(imageEdge("![[a.png]]"), null, "只有图片");
  assert.equal(imageEdge("前 ![[a.png]] 后"), null, "图在中间");
  assert.equal(imageEdge("![[a.png]] 文字 ![[b.png]]"), null, "两张图");
  assert.equal(imageEdge("![[笔记]] 文字"), null, "嵌入的不是图片");
  assert.equal(imageEdge("![[clip.mp4]] 文字"), null, "视频");
  assert.equal(imagePosOf("![[a.png]] 文字", false), "top");
  assert.equal(imagePosOf("文字 ![[a.png]]", false), "bottom");
  assert.equal(imagePosOf("![[a.png]] 文字", true), "left");
  assert.equal(imagePosOf("文字 ![[a.png]]", true), "right");
});

test("图片位置（#84）：换位置只动先后和 img=side", () => {
  assert.deepEqual(withImagePos("![[a.png|160]] **粗** 字", "right"), { text: "**粗** 字 ![[a.png|160]]", side: true });
  assert.deepEqual(withImagePos("文字<br>![[a.png]]", "top"), { text: "![[a.png]] 文字", side: false });
  assert.deepEqual(withImagePos("文字 ![[a.png]]", "left"), { text: "![[a.png]] 文字", side: true });
  assert.equal(withImagePos("![[a.png]]", "left"), null);
});

test("图片位置（#84）：img=side 读出来、写回一字不差", () => {
  const src = "# T\n\n## ![[a.png|160]] 甲\n%%img=side%%\n\n- 乙 ![[b.png]] %%img=side blue%%\n- 丙\n";
  const doc = parse(src);
  const [a] = doc.root.children;
  assert.equal(a.imgSide, true);
  assert.equal(a.text, "![[a.png|160]] 甲");
  assert.equal(a.children[0].imgSide, true);
  assert.equal(a.children[1].imgSide, undefined);
  assert.equal(serializeMarkdown(doc), "# T\n\n## ![[a.png|160]] 甲\n%%img=side%%\n\n- 乙 ![[b.png]] %%blue img=side%%\n- 丙\n");
});
