import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { parseClipboard, parseMarkdown, serializeMarkdown, subtreeToList } from "../../src/markdown";
import { cloneTree, handBoxOver, insertParents, moveNode, removeFrame, removeNode, removeNodeKeepChildren, setFrameTitle, setGroupRange, type MindNode } from "../../src/model";
import { type RelBoxEnds, relGeometry, relOffset, relOrigins } from "../../src/layout";
import { docToXmind } from "../../src/xmind-export";
import { packXmind } from "../../src/xmind-export";
import { parseXmind, xmindSheetToDoc, xmindSheetToMarkdown } from "../../src/xmind";

// GitHub #93：关联线的两头可以是外框
const parse = (t: string) => parseMarkdown(t, { fallbackTitle: "" });
const find = (root: MindNode, text: string): MindNode => {
  const all: MindNode[] = [];
  const visit = (n: MindNode) => {
    all.push(n);
    n.children.forEach(visit);
  };
  visit(root);
  return all.find((n) => n.text === text)!;
};

const THREE = `# T

## 甲
%%blue box=2 "一组" id=_box1 rel=_box2 "依赖" line=straight arrow=both%%

## 乙

## 丙
%%box id=r1 rel=_box1 id=_box2 rel=r1%%
`;

test("框到框、节点到框、框到节点：读出来各归各的，写回一字不差", () => {
  const doc = parse(THREE);
  const [a, , c] = doc.root.children;
  assert.equal(a.color, "blue");
  assert.equal(a.anchor, undefined);
  assert.equal(a.rels, undefined);
  assert.equal(a.box?.anchor, "_box1");
  assert.deepEqual(a.box?.rels, [{ to: "_box2", label: "依赖", arrow: "both", shape: "straight" }]);
  assert.equal(c.anchor, "r1");
  assert.deepEqual(c.rels, [{ to: "_box1", label: "" }]);
  assert.equal(c.box?.anchor, "_box2");
  assert.deepEqual(c.box?.rels, [{ to: "r1", label: "" }]);
  assert.equal(serializeMarkdown(doc), THREE);
});

test("自由主题共用的外框：线只写在第一个成员上，第一个成员没了由下一个接着写", () => {
  const src = `# T\n\n- 甲 %%float x=300 y=0 frame=f1 "一组" id=_frame1 rel=r1 "看"%%\n- 乙 %%float x=300 y=90 frame=f1%%\n- 丙 %%id=r1 rel=_frame1%%\n`;
  const doc = parse(src);
  const [a, b, c] = doc.root.children;
  assert.equal(a.frame, b.frame, "成员共用同一个对象");
  assert.deepEqual(b.frame?.rels, [{ to: "r1", label: "看" }]);
  assert.deepEqual(c.rels, [{ to: "_frame1", label: "" }]);
  assert.equal(serializeMarkdown(doc), src);
  setFrameTitle(doc.root, "f1", "改名");
  assert.equal(a.frame, b.frame);
  removeNode(a);
  assert.equal(serializeMarkdown(doc), `# T\n\n- 乙 %%float x=300 y=90 frame=f1 "改名" id=_frame1 rel=r1 "看"%%\n- 丙 %%id=r1 rel=_frame1%%\n`);
  removeFrame(doc.root, "f1");
  assert.equal(b.frame, undefined);
});

test("节点上没有对应的外框时，_box1 就是普通的 id（旧笔记不受影响）", () => {
  const src = `# T\n\n- 甲 %%rel=x id=_box1 rel=y%%\n- 乙 %%id=x box%%\n- 丙 %%id=y frame=f1%%\n- 丁 %%box id=box-1 rel=_box1%%\n`;
  const doc = parse(src);
  const [a, b, , d] = doc.root.children;
  assert.equal(a.anchor, "_box1");
  assert.equal(a.rels?.length, 2);
  assert.equal(b.anchor, "x");
  assert.equal(b.box?.anchor, undefined);
  assert.equal(d.anchor, "box-1");
  assert.equal(d.box?.rels, undefined);
});

test("改范围换了起始节点：线跟着外框走", () => {
  const doc = parse("# T\n\n- 甲\n- 乙 %%box=2 id=_box1 rel=r1%%\n- 丙\n- 丁 %%id=r1 rel=_box1%%\n");
  setGroupRange(doc.root.children[1], "box", 0, 2);
  assert.equal(serializeMarkdown(doc), "# T\n\n- 甲 %%box=3 id=_box1 rel=r1%%\n- 乙\n- 丙\n- 丁 %%id=r1 rel=_box1%%\n");
});

test("起始节点删掉、移走：连着线的外框交给框里剩下的；整组一起走就跟着走", () => {
  const src = "# T\n\n- 甲 %%box=3 \"组\" id=_box1 rel=r1%%\n\t- 甲一\n\t- 甲二\n- 乙\n- 丙\n- 丁 %%id=r1%%\n";
  let doc = parse(src);
  handBoxOver([doc.root.children[0], doc.root.children[1]]);
  removeNode(doc.root.children[0]);
  removeNode(doc.root.children[0]);
  assert.equal(serializeMarkdown(doc), "# T\n\n- 丙 %%box \"组\" id=_box1 rel=r1%%\n- 丁 %%id=r1%%\n");
  // 只删节点、子节点接上来：接上来的也在框里
  doc = parse(src);
  removeNodeKeepChildren(doc.root.children[0], doc.style);
  assert.equal(serializeMarkdown(doc), "# T\n\n- 甲一 %%box=4 \"组\" id=_box1 rel=r1%%\n- 甲二\n- 乙\n- 丙\n- 丁 %%id=r1%%\n");
  // 整组拖到别处
  doc = parse(src);
  const three = doc.root.children.slice(0, 3);
  handBoxOver(three);
  assert.equal(doc.root.children[0].box?.span, 3);
  const to = find(doc.root, "丁");
  for (const n of three) moveNode(n, to, to.children.length, doc.style);
  assert.ok(serializeMarkdown(doc).includes("\t- 甲 %%box=3 \"组\" id=_box1 rel=r1%%"));
  // 没连线的外框和以前一样
  doc = parse("# T\n\n- 甲 %%box=2%%\n- 乙\n");
  handBoxOver([doc.root.children[0]]);
  assert.equal(doc.root.children[0].box?.span, 2);
});

test("插入父节点把两个外框并成一个：线都留下，指到被并掉的改指留下的", () => {
  const doc = parse("# T\n\n- 甲 %%box id=_box1 rel=r1%%\n- 乙 %%box id=_box2 rel=r1%%\n- 丙 %%id=r1 rel=_box1 rel=_box2%%\n");
  insertParents(doc.root.children.slice(0, 2), doc.style);
  const wrap = doc.root.children[0];
  assert.ok(wrap.box?.anchor);
  assert.equal(wrap.box.rels?.length, 2);
  assert.deepEqual(find(doc.root, "丙").rels?.map((r) => r.to), [wrap.box.anchor, wrap.box.anchor]);
});

test("复制成列表再读回来带着外框的线；深拷贝互不影响", () => {
  const doc = parse(THREE);
  const [copy] = parseClipboard(subtreeToList(doc.root.children[0]));
  assert.equal(copy.box?.anchor, "_box1");
  assert.equal(copy.box?.rels?.length, 1);
  const c = cloneTree(doc.root);
  c.children[0].box!.rels![0].label = "别的";
  assert.equal(doc.root.children[0].box!.rels![0].label, "依赖");
});

// ---------- 几何 ----------

type R = { x: number; y: number; w: number; h: number };
const inside = (r: R, x: number, y: number) => x > r.x + 0.01 && x < r.x + r.w - 0.01 && y > r.y + 0.01 && y < r.y + r.h - 0.01;
/** 把路径（M Q C L H V）采样成点 */
function sample(d: string): [number, number][] {
  const out: [number, number][] = [];
  let p: [number, number] = [0, 0];
  for (const m of d.matchAll(/([MQCLHV])([^MQCLHV]*)/g)) {
    const n = m[2].trim().split(/[ ,]+/).map(Number);
    const pts: [number, number][] = m[1] === "H" ? [[n[0], p[1]]] : m[1] === "V" ? [[p[0], n[0]]] : [];
    if (!pts.length) for (let i = 0; i < n.length; i += 2) pts.push([n[i], n[i + 1]]);
    if (m[1] === "M") {
      p = pts[0];
      continue;
    }
    const ctrl = [p, ...pts];
    for (let i = 0; i <= 60; i++) {
      let q = ctrl;
      while (q.length > 1) q = q.slice(1).map((b, j) => [q[j][0] + ((b[0] - q[j][0]) * i) / 60, q[j][1] + ((b[1] - q[j][1]) * i) / 60] as [number, number]);
      out.push(q[0]);
    }
    p = pts[pts.length - 1];
  }
  return out;
}

test("默认线形：不管框多大、离多近、怎么摆，线都不穿进框里", () => {
  const sizes = [[60, 30], [200, 120], [700, 90], [150, 600], [500, 400]];
  const gaps = [14, 30, 60, 200];
  for (const [aw, ah] of sizes) for (const [bw, bh] of sizes) for (const g of gaps) for (const shift of [0, 0.5, 1, -0.6]) {
    const a: R = { x: 0, y: 0, w: aw, h: ah };
    const spots: R[] = [
      { x: aw + g, y: shift * ah, w: bw, h: bh },
      { x: -bw - g, y: shift * ah, w: bw, h: bh },
      { x: shift * aw, y: ah + g, w: bw, h: bh },
      { x: shift * aw, y: -bh - g, w: bw, h: bh },
    ];
    for (const b of spots) for (const shape of ["curve", "straight", "elbow"] as const) {
      const geo = relGeometry(a, b, undefined, undefined, shape, "end", { a: true, b: true });
      const bad = sample(geo.d).filter(([x, y]) => inside(a, x, y) || inside(b, x, y));
      assert.equal(bad.length, 0, `${shape} ${JSON.stringify({ a, b })} ${geo.d} @${bad[0]}`);
    }
  }
});

test("直角折线连着外框并自定义折点：中间和外侧绕行都不穿进框或节点", () => {
  const box = { x: 0, y: 0, w: 260, h: 160 };
  const node = { x: 420, y: 220, w: 120, h: 40 };
  for (const arrows of ["end", "both", "none"] as const) {
    for (const off of [-260, -80, 0, 80, 260]) {
      const geo = relGeometry(box, node, { x: off, y: 0 }, undefined, "elbow", arrows, { a: true, b: false });
      const bad = sample(geo.d).filter(([x, y]) => inside(box, x, y) || inside(node, x, y));
      assert.equal(bad.length, 0, `elbow box ${arrows} ${off}: ${geo.d} @${bad[0]}`);
    }
  }
  const node2 = { x: 180, y: 260, w: 120, h: 40 };
  for (const off of [-200, -50, 0, 50, 200]) {
    const geo = relGeometry(box, node2, { x: 0, y: off }, undefined, "elbow", "both", { a: true, b: false });
    const bad = sample(geo.d).filter(([x, y]) => inside(box, x, y) || inside(node2, x, y));
    assert.equal(bad.length, 0, `elbow box vert ${off}: ${geo.d} @${bad[0]}`);
  }
});

test("左右两个框：从左框右边出发，到右框左边结束", () => {
  const a = { x: 0, y: 0, w: 300, h: 200 };
  const b = { x: 420, y: 20, w: 260, h: 180 };
  const g = relGeometry(a, b, undefined, undefined, "straight", "end", { a: true, b: true });
  assert.equal(g.s.x, 304);
  assert.equal(g.e.x, 416);
});

test("点过的位置、拖过的控制点：弧顶正好经过它，框长大了弯度跟着那条边走", () => {
  const a = { x: 0, y: 0, w: 300, h: 200 };
  const b = { x: 500, y: 0, w: 80, h: 30 };
  const ends: RelBoxEnds = { a: true };
  const c = relOffset(a, b, { x: 400, y: -120 }, ends);
  assert.deepEqual(relGeometry(a, b, c, undefined, "curve", "end", ends).top, { x: 400, y: -120 });
  const [o1] = relOrigins(a, b, ends);
  const [o2] = relOrigins({ ...a, x: -400, w: 700 }, b, ends);
  assert.deepEqual(o1, o2);
});

// ---------- XMind ----------

test("XMind 来回：连在外框上的关联线带得过去也带得回来", async () => {
  const doc = parse(THREE);
  const out = await docToXmind(doc, { title: "T", structure: "logic-right", loadImage: async () => null });
  assert.equal(out.lost.frameRels, 0);
  const [sheet] = await parseXmind(packXmind(out));
  assert.equal(sheet.lost.relationships, 0);
  const back = xmindSheetToDoc(sheet).root.children;
  assert.deepEqual(back[0].box?.rels?.map((r) => [r.to, r.label]), [[back[2].box!.anchor, "依赖"]]);
  assert.deepEqual(back[2].rels?.map((r) => r.to), [back[0].box!.anchor]);
  assert.deepEqual(back[2].box?.rels?.map((r) => r.to), [back[2].anchor]);
  const md = xmindSheetToMarkdown(sheet);
  assert.equal(serializeMarkdown(parse(md)), md);
});

test("导出：连着自由主题外框的线带不过去，算进提示", async () => {
  const doc = parse("# T\n\n- 甲 %%float x=300 y=0 frame=f1 id=_frame1 rel=r1%%\n- 丙 %%id=r1 rel=_frame1%%\n");
  const out = await docToXmind(doc, { title: "T", structure: "logic-right", loadImage: async () => null });
  assert.equal(out.lost.frameRels, 2);
  assert.equal((out.sheets[0] as { relationships?: unknown }).relationships, undefined);
});

test("XMind 8 的 content.xml：连在外框上的线也不丢", async () => {
  const { writeZip } = await import("../../src/xmind-export");
  const xml = `<?xml version="1.0"?><xmap-content><sheet><title>S</title><topic id="r"><title>T</title><children><topics type="attached"><topic id="a"><title>A</title></topic><topic id="b"><title>B</title></topic></topics></children><boundaries><boundary id="bd" range="(0,0)"><title>框</title></boundary></boundaries></topic><relationships><relationship end1="bd" end2="b"/></relationships></sheet></xmap-content>`;
  const [sheet] = await parseXmind(writeZip(new Map([["content.xml", new TextEncoder().encode(xml)]])));
  assert.equal(sheet.lost.relationships, 0);
  assert.match(xmindSheetToMarkdown(sheet), /%%box "框" id=_box1 rel=r1%%/);
});

test("格式文档里的外框关联线示例：读出来和说明一致，写回一字不差", () => {
  for (const f of ["docs/format.md", "docs/format.zh-CN.md"]) {
    const block = readFileSync(f, "utf8").split("```markdown\n").map((b) => b.split("```")[0]).find((b) => b.includes("id=_box1"))!;
    const t = `---\nmindmap: true\n---\n\n# 图\n\n## 组\n\n${block}`;
    const doc = parseMarkdown(t, { fallbackTitle: "x" });
    assert.equal(serializeMarkdown(doc), t, f);
    const [a, , c, d] = doc.root.children[0].children;
    assert.deepEqual([a.anchor, a.rels?.map((r) => r.to), a.box?.anchor, a.box?.rels?.map((r) => r.to)], ["r1", ["r2"], "_box1", ["_box2"]], f);
    assert.deepEqual([c.anchor, c.box?.anchor, d.anchor, d.rels?.[0].to], [undefined, "_box2", "r2", "r1"], f);
  }
});
