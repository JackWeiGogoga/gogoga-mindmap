import assert from "node:assert/strict";
import { test } from "node:test";
import { fromFraction, inBarZone, nearestEdge, toFraction, validFraction } from "../../src/bar-drag";
import { canvasColor, CANVAS_COLORS, darkVariant } from "../../src/custom-theme";
import { relGeometry, relOffset } from "../../src/layout";
import { frontmatterValue, parseMarkdown, serializeMarkdown, setFrontmatterValue } from "../../src/markdown";
import { BACKGROUND_KEY } from "../../src/theme";

test("主工具栏停在最近的一条边，宽窗口里也按像素算", () => {
  assert.equal(nearestEdge(800, 790, 1600, 800), "bottom");
  assert.equal(nearestEdge(800, 20, 1600, 800), "top");
  assert.equal(nearestEdge(30, 400, 1600, 800), "left");
  assert.equal(nearestEdge(1580, 400, 1600, 800), "right");
  assert.equal(nearestEdge(-50, 300, 1600, 800), "left", "拖出画布也算");
});

test("浮动工具栏的位置：存成比例再换回来不变，换了窗口大小也不出画布", () => {
  for (const [l, top] of [[4, 4], [300, 120], [596, 556]]) {
    const f = toFraction(l, top, 400, 40, 1000, 600);
    const back = fromFraction(f, 400, 40, 1000, 600);
    assert.ok(Math.abs(back.left - l) < 0.5 && Math.abs(back.top - top) < 0.5, JSON.stringify([l, top, back]));
    for (const [w, h] of [[500, 300], [2400, 1400], [300, 30]]) {
      const b = fromFraction(f, 400, 40, w, h);
      assert.ok(b.left >= 4 && b.top >= 4);
      if (w >= 408) assert.ok(b.left + 400 <= w - 4 + 0.01);
      if (h >= 48) assert.ok(b.top + 40 <= h - 4 + 0.01);
    }
  }
  assert.deepEqual(toFraction(-100, 9999, 400, 40, 1000, 600), { x: 0, y: 1 });
  assert.deepEqual(toFraction(10, 10, 400, 40, 300, 30), { x: 0, y: 0 }, "画布比工具栏还小");
});

test("坏掉的位置不用", () => {
  for (const bad of [null, undefined, {}, { x: 1 }, { x: "0", y: 0 }, { x: NaN, y: 0 }, { x: 2, y: 0 }, { x: 0, y: -1 }, 3]) assert.equal(validFraction(bad), null);
  assert.deepEqual(validFraction({ x: 0, y: 1 }), { x: 0, y: 1 });
});

test("自动收起：收着时只有外侧的边和小把手能叫出来，出来后整条都算", () => {
  const W = 1000;
  const H = 600;
  const bar = { x: 400, y: 548, w: 588, h: 40 };
  const handle = { x: 962, y: 562, w: 26, h: 26 };
  const at = (x: number, y: number, shown: boolean) => inBarZone({ x, y }, bar, handle, W, H, "bottom", shown);
  assert.equal(at(600, 595, false), true, "贴着底边");
  assert.equal(at(600, 560, false), false, "工具栏底下的节点照常能点");
  assert.equal(at(970, 558, false), true, "小把手附近");
  assert.equal(at(100, 595, false), false, "底边上离工具栏远的地方");
  assert.equal(at(600, 560, true), true);
  assert.equal(at(600, 540, true), true, "留一圈余量");
  assert.equal(at(600, 500, true), false);
  assert.equal(at(600, 601, true), false, "出了画布");
  // 另外三条边
  assert.equal(inBarZone({ x: 500, y: 5 }, { x: 300, y: 12, w: 400, h: 40 }, null, W, H, "top", false), true);
  assert.equal(inBarZone({ x: 500, y: 40 }, { x: 300, y: 12, w: 400, h: 40 }, null, W, H, "top", false), false);
  assert.equal(inBarZone({ x: 5, y: 300 }, { x: 12, y: 100, w: 40, h: 400 }, null, W, H, "left", false), true);
  assert.equal(inBarZone({ x: 40, y: 300 }, { x: 12, y: 100, w: 40, h: 400 }, null, W, H, "left", true), true);
  assert.equal(inBarZone({ x: 996, y: 300 }, { x: 948, y: 100, w: 40, h: 400 }, null, W, H, "right", false), true);
  assert.equal(inBarZone({ x: 960, y: 300 }, { x: 948, y: 100, w: 40, h: 400 }, null, W, H, "right", false), false);
});

test("关联线：弧顶正好经过点过的位置", () => {
  const a = { x: 0, y: 0, w: 100, h: 40 };
  const b = { x: 500, y: 300, w: 160, h: 60 };
  for (const p of [{ x: 300, y: -200 }, { x: 40, y: 400 }, { x: 900, y: 20 }]) {
    const g = relGeometry(a, b, relOffset(a, b, p));
    assert.ok(Math.hypot(g.top.x - p.x, g.top.y - p.y) < 1e-6);
    // 二次曲线 t=0.5 处就是弧顶（线头停在箭头底边上，差几个像素）
    const n = [...g.d.matchAll(/-?[\d.]+/g)].map((m) => Number(m[0]));
    const mx = n[0] / 4 + n[2] / 2 + n[4] / 4;
    const my = n[1] / 4 + n[3] / 2 + n[5] / 4;
    assert.ok(Math.hypot(mx - p.x, my - p.y) < 4, `${mx},${my}`);
  }
});

test("画布背景只认十六进制颜色，写进属性再读回来一样，清掉以后不留痕迹", () => {
  assert.equal(canvasColor("#F7F5EF"), "#f7f5ef");
  assert.equal(canvasColor("f7f5ef"), "#f7f5ef");
  assert.equal(canvasColor("#abc"), "#aabbcc");
  for (const bad of [null, undefined, "", "red", "#12345", "#12345678", "url(x)", "#fff; color: red"]) assert.equal(canvasColor(bad), null);
  for (const c of CANVAS_COLORS) {
    assert.equal(canvasColor(c), c);
    assert.notEqual(darkVariant(c, "fill"), c, `${c} 在深色模式要换成深色`);
  }
  const src = "---\nmindmap: true\n---\n\n# 图\n\n- 甲\n";
  const doc = parseMarkdown(src, { fallbackTitle: "x" });
  doc.frontmatter = setFrontmatterValue(doc.frontmatter, BACKGROUND_KEY, '"#f7f5ef"');
  const out = serializeMarkdown(doc);
  assert.match(out, /^mindmap-background: "#f7f5ef"$/m);
  const again = parseMarkdown(out, { fallbackTitle: "x" });
  assert.equal(canvasColor(frontmatterValue(again.frontmatter, BACKGROUND_KEY)), "#f7f5ef");
  again.frontmatter = setFrontmatterValue(again.frontmatter, BACKGROUND_KEY, null);
  assert.equal(serializeMarkdown(again), src);
});
