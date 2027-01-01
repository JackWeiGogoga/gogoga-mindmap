/**
 * 展开的备注和标题连成一张卡片（设置「展开的备注」）：备注紧贴标题、和标题一样宽，各种结构下都不压到别的节点和连线；
 * 没开这个设置时排版和以前一个坐标都不差（NOTES_DIGEST 是 1.49.0 的代码算出来的）
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { parseMarkdown } from "../../src/markdown";
import { isBrace, type Bounds, DEFAULT_LAYOUT, edgeGeometry, layoutMap, type LayoutOptions, type LayoutResult, type Size, STRUCTURES, type Structure } from "../../src/layout";
import { outerBox } from "../../src/layout-panels";
import { type MindNode, pathOf, visibleChildren, walkMap } from "../../src/model";

const ALL: Structure[] = STRUCTURES.map((s) => s.id);
const measure = (n: { text: string; depth: number }) => ({ w: 20 + n.text.length * 8, h: n.depth === 0 ? 60 : 30 });

function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

interface Case {
  root: MindNode;
  notes: Map<string, Size>;
  callouts: Map<string, Size>;
}

/** 随机的图：备注宽窄高矮都有，带标注、外框、概要、自由主题，有的分支设了自己的结构 */
function randomCase(rand: () => number, extras: boolean): Case {
  const lines = ["# R"];
  let count = 0;
  const gen = (depth: number) => {
    const k = depth === 0 ? 1 + Math.floor(rand() * 5) : Math.floor(rand() * (depth < 4 ? 4 : 1));
    for (let i = 0; i < k && count < 40; i++) {
      count++;
      const marks: string[] = [];
      if (extras && rand() < 0.1) marks.push("box");
      if (extras && rand() < 0.1) marks.push('summary "概要"');
      if (extras && depth > 0 && rand() < 0.1) marks.push(`layout=${["org-down", "tree-right", "logic-right", "timeline-h", "fishbone"][Math.floor(rand() * 5)]}`);
      lines.push(`${"\t".repeat(depth)}- ${"n".repeat(1 + Math.floor(rand() * 12))}${count}${marks.length ? ` %%${marks.join(" ")}%%` : ""}`);
      gen(depth + 1);
    }
  };
  gen(0);
  const { root } = parseMarkdown(lines.join("\n") + "\n");
  const notes = new Map<string, Size>();
  const callouts = new Map<string, Size>();
  walkMap(root, (n) => {
    if (rand() < 0.4) {
      n.note = "x";
      notes.set(n.id, { w: 60 + Math.floor(rand() * 280), h: 20 + Math.floor(rand() * 200) });
    }
    if (rand() < 0.15) {
      n.callout = "c";
      callouts.set(n.id, { w: 30 + Math.floor(rand() * 200), h: 20 + Math.floor(rand() * 40) });
    }
    if (n.depth === 1 && rand() < 0.15) n.float = { x: 2000 + Math.floor(rand() * 400), y: -300 + Math.floor(rand() * 600) };
  });
  return { root, notes, callouts };
}

const run = (c: Case, structure: Structure, opts: Partial<LayoutOptions> = {}): LayoutResult =>
  layoutMap(c.root, measure, { ...DEFAULT_LAYOUT, structure, ...opts }, (s) => ({ w: 16 + (s.summary?.text.length ?? 0) * 8, h: 24 }), (n) => c.callouts.get(n.id) ?? null, (n) => c.notes.get(n.id) ?? null);

const r2 = (v: number) => Math.round(v * 100) / 100;
const rect = (b: Bounds) => [b.x, b.y, b.w, b.h].map(r2);
/** 排版结果里所有的坐标 */
const coords = (r: LayoutResult) => ({
  placed: [...r.placed.values()].map((p) => [pathOf(p.node), ...rect(p), p.side, p.stem ?? null, p.toggle ?? null, p.entry === undefined ? null : r2(p.entry)]),
  notes: r.notes.map((n) => [pathOf(n.node), ...rect(n), n.far]),
  boxes: r.boxes.map(rect),
  summaries: r.summaries.map((s) => [rect(s.brace), s.label && rect(s.label)]),
  callouts: r.callouts.map(rect),
  bounds: rect(r.bounds),
});

// 和 1.49.0 只差一种：向上的组织结构图里，自己设了结构的分支上的外框 / 概要（原来压着节点，已修）
const NOTES_DIGEST = "b97cc8fe7b8df2c1c5f8b0469c4e4ce4c7d3a8b4";

test("单独一个框（默认）：所有结构的坐标不变", () => {
  const rand = rng(20261218);
  const hash = createHash("sha1");
  for (let i = 0; i < 60; i++) {
    const c = randomCase(rand, true);
    // 括号图、标题在顶部的表格是后加的结构，不算进这份摘要（坐标由 brace.test.ts、table.test.ts 查）
    for (const s of ALL.filter((x) => !isBrace(x) && x !== "table-top")) hash.update(JSON.stringify(coords(run(c, s))));
  }
  const got = hash.digest("hex");
  if (process.env.PRINT_DIGEST) console.log(`DIGEST ${got}`);
  assert.equal(got, NOTES_DIGEST);
});

test("没有展开备注的图：开着卡片也和没开一样", () => {
  const rand = rng(7);
  for (let i = 0; i < 20; i++) {
    const c = randomCase(rand, true);
    c.notes.clear();
    for (const s of ALL) assert.deepEqual(coords(run(c, s, { noteCard: () => true })), coords(run(c, s)), s);
  }
});

const hit = (a: Bounds, b: Bounds) => a.x < b.x + b.w - 0.01 && b.x < a.x + a.w - 0.01 && a.y < b.y + b.h - 0.01 && b.y < a.y + a.h - 0.01;

function check(c: Case, r: LayoutResult, structure: Structure, label: string, lines: boolean): void {
  const nodes = [...r.placed.values()];
  const note = new Map(r.notes.map((n) => [n.node, n]));
  const top = (n: MindNode) => {
    let t = n;
    while (t.parent && !r.floating?.has(t)) t = t.parent;
    return t;
  };
  for (const p of nodes) {
    const n = note.get(p.node);
    if (p.panel || p.cell) {
      assert.equal(p.card, undefined, `${label}: 框图、表格不归这个设置管`);
      continue;
    }
    assert.equal(p.card, n?.h, `${label}: card 就是备注的高度`);
    if (!n) continue;
    assert.ok(!n.far && Math.abs(n.y - p.y - p.h) < 0.01, `${label}: 「${p.node.text}」的备注紧贴标题`);
    assert.ok(Math.abs(n.x - p.x) < 0.01 && Math.abs(n.w - p.w) < 0.01, `${label}: 「${p.node.text}」的标题和备注一样宽`);
    assert.ok(p.w >= c.notes.get(p.node.id)!.w && p.w > measure(p.node).w, `${label}: 标题、备注都放得下`);
  }
  const whole = nodes.map((p) => ({ p, b: p.card === undefined ? outerBox(p) : { x: p.x, y: p.y, w: p.w, h: p.h + p.card }, t: top(p.node) }));
  const b = r.bounds;
  for (const a of whole) {
    assert.ok(a.b.x >= b.x - 0.01 && a.b.y >= b.y - 0.01 && a.b.x + a.b.w <= b.x + b.w + 0.01 && a.b.y + a.b.h <= b.y + b.h + 0.01, `${label}: 整体范围没包含「${a.p.node.text}」`);
    for (const o of whole) if (a.p !== o.p && a.t === o.t && !(a.p.panel && o.p.panel) && !(a.p.cell && o.p.cell)) assert.ok(!hit(a.b, o.b), `${label}: 「${a.p.node.text}」和「${o.p.node.text}」重叠`);
    for (const co of r.callouts) if (top(co.node) === a.t) assert.ok(!hit(a.b, co), `${label}: 「${a.p.node.text}」压到了「${co.node.text}」的标注`);
  }
  if (!lines) return;
  for (const child of nodes) {
    const parent = child.node.parent && r.placed.get(child.node.parent.id);
    if (!parent || r.floating?.has(child.node)) continue;
    const g = edgeGeometry(parent, child);
    const line = { x: Math.min(g.x1, g.x2), y: Math.min(g.y1, g.y2), w: Math.abs(g.x2 - g.x1), h: Math.abs(g.y2 - g.y1) };
    for (const n of r.notes) if (top(n.node) === top(child.node)) assert.ok(!hit(n, line), `${label}: 「${parent.node.text}」→「${child.node.text}」的连线穿过了「${n.node.text}」的备注`);
    if (structure === "org-down" || structure === "tree-right") assert.ok(g.y1 >= parent.y + parent.h + (parent.card ?? 0) - 0.01, `${label}: 连线从整张卡片的底边出来`);
  }
}

test("连成一张卡片：备注紧贴标题、一样宽，各种结构都不重叠", () => {
  const rand = rng(99);
  // 时间轴、鱼骨图的连线是主轴和斜骨，不按父子框之间的线算
  const plain = new Set<Structure>(["logic-right", "logic-left", "mindmap", "org-down", "org-up", "tree-right"]);
  for (let i = 0; i < 200; i++) {
    const c = randomCase(rand, false);
    for (const s of ALL) check(c, run(c, s, { noteCard: () => true }), s, `第 ${i} 轮 ${s}`, plain.has(s));
  }
});

test("连成一张卡片：带外框、概要、自己结构的分支时，备注照样紧贴标题", () => {
  const rand = rng(5);
  for (let i = 0; i < 60; i++) {
    const c = randomCase(rand, true);
    for (const s of ALL) {
      const r = run(c, s, { noteCard: () => true });
      for (const n of r.notes) {
        const p = r.placed.get(n.node.id)!;
        if (p.panel) continue;
        assert.ok(!n.far && Math.abs(n.y - p.y - p.h) < 0.01 && Math.abs(n.x - p.x) < 0.01 && Math.abs(n.w - p.w) < 0.01, `第 ${i} 轮 ${s}「${p.node.text}」`);
      }
      // 外框把成员整张卡片都框进去
      for (const b of r.boxes) for (const m of b.members) {
        const p = r.placed.get(m.id);
        if (p && !b.frame) assert.ok(p.x >= b.x && p.y >= b.y && p.x + p.w <= b.x + b.w && p.y + p.h + (p.card ?? 0) <= b.y + b.h, `第 ${i} 轮 ${s} 外框没框住「${m.text}」`);
      }
    }
  }
});

test("子节点往旁边让：备注越宽，子节点离得越远，标题不动位置的高度", () => {
  const { root } = parseMarkdown("# R\n\n- A\n\t- a1\n\t- a2\n\t- a3\n");
  const a = visibleChildren(root)[0];
  a.note = "x";
  const at = (w: number) => {
    const r = layoutMap(root, measure, { ...DEFAULT_LAYOUT, noteCard: () => true }, undefined, undefined, (n) => (n === a ? { w, h: 80 } : null));
    return { a: r.placed.get(a.id)!, kid: r.placed.get(a.children[0].id)! };
  };
  const [x, y] = [at(200), at(500)];
  assert.equal(y.kid.x - x.kid.x, 300);
  assert.equal(x.kid.x - (x.a.x + x.a.w), DEFAULT_LAYOUT.gapLevel);
});
