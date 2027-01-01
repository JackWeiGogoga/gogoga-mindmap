/**
 * 框图结构（layout-panels.ts、panel-geometry.ts）：
 * - 标记读写 %%layout=panels%%
 * - 子项都在父框里、互不重叠；按笔记顺序先从上到下再换列；同列卡片等宽，里层框不撑开；备注算进卡片和框
 * - 整块不过高也不过宽，同级很多时比逻辑图紧凑；结果稳定；几千个节点也快
 * - 分支、自由主题：整块在父节点一侧不镜像，不压到别的节点，连线接在大框边上
 * - 样式用的角色（panelRoles）和排版结果一致
 * - 方向键每个节点都到得了、不卡住；拖动每个插入位置都落得到
 * - .xmind 按逻辑图导出并计数；跨级概要不能拉到框图里
 */
import assert from "node:assert/strict";
import test from "node:test";
import { crossProblem } from "../../src/cross-summary";
import { allSpines, type Bounds, DEFAULT_LAYOUT, edgeGeometry, floatDefault, layoutMap, type LayoutResult, type Placed, STRUCTURES, type Structure } from "../../src/layout";
import { outerBox, panelFrame, PANEL_PAD, panelRoles } from "../../src/layout-panels";
import { parseMarkdown, serializeMarkdown } from "../../src/markdown";
import { BRANCH_LAYOUTS, type MindNode, visibleChildren, walk } from "../../src/model";
import { panelDrop, panelStep } from "../../src/panel-geometry";
import { describeExportLost, docToXmind } from "../../src/xmind-export";

const measure = (n: MindNode) => ({ w: 24 + Math.min(n.text.length, 30) * 9, h: n.text.includes("高") ? 90 : n.depth === 0 ? 48 : 26 });
const measureNote = (n: MindNode) => (n.note ? { w: 60 + (n.note.length % 7) * 30, h: 22 + (n.note.length % 3) * 16 } : null);
const lay = (src: string, structure: Structure = "panels") => {
  const doc = parseMarkdown(src);
  return { doc, res: layoutMap(doc.root, measure, { ...DEFAULT_LAYOUT, structure }, undefined, undefined, measureNote) };
};
const find = (root: MindNode, text: string): MindNode => {
  let hit: MindNode | undefined;
  walk(root, (n) => void (n.text === text && (hit = n)));
  assert.ok(hit, `找不到 ${text}`);
  return hit;
};
const near = (a: number, b: number, msg: string) => assert.ok(Math.abs(a - b) < 0.01, `${msg}：${a} ≠ ${b}`);
const over = (a: Bounds, b: Bounds) => a.x < b.x + b.w - 0.01 && b.x < a.x + a.w - 0.01 && a.y < b.y + b.h - 0.01 && b.y < a.y + a.h - 0.01;
const within = (o: Bounds, i: Bounds) => i.x >= o.x - 0.01 && i.y >= o.y - 0.01 && i.x + i.w <= o.x + o.w + 0.01 && i.y + i.h <= o.y + o.h + 0.01;

function rng(seed: number): () => number {
  let s = seed;
  return () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
}
function genNote(seed: number, marks = ""): string {
  const r = rng(seed);
  const out = [`# 主题 ${seed}${marks}`, ""];
  const add = (depth: number, id: string) => {
    const t = "\t".repeat(depth);
    out.push(`${t}- ${r() < 0.2 ? "比较长的一条文字内容" : r() < 0.1 ? "高" : "项"}${id}${r() < 0.06 ? " %%fold%%" : ""}`);
    if (r() < 0.25) out.push(`${t}\t备注${"字".repeat(Math.floor(r() * 9))}${id}`);
    if (depth < 4 && r() < 0.45) for (let i = 1, n = 1 + Math.floor(r() * 5); i <= n; i++) add(depth + 1, `${id}.${i}`);
  };
  for (let i = 1, n = 1 + Math.floor(r() * 12); i <= n; i++) add(0, String(i));
  return out.join("\n") + "\n";
}

/** 一项连同标题下面的备注 */
const itemBox = (res: LayoutResult, p: Placed): Bounds => {
  const o = outerBox(p);
  const n = p.panel?.frame ? undefined : res.notes.find((x) => x.node === p.node);
  return n ? { x: o.x, y: o.y, w: o.w, h: o.h + n.h } : { x: o.x, y: o.y, w: o.w, h: o.h };
};

/** root 这张框图的通用检查 */
function checkPanels(res: LayoutResult, root: MindNode, where: string): void {
  const visit = (n: MindNode) => {
    const p = res.placed.get(n.id);
    assert.ok(p, `${where}：${n.text} 没排进去`);
    assert.equal(p.panel?.root, root.id, `${where}：${n.text} 属于这张框图`);
    const kids = visibleChildren(n).filter((c) => !res.floating?.has(c));
    const frame = panelFrame(p);
    assert.equal(!!frame, kids.length > 0, `${where}：${n.text} 有子项才有大框`);
    const note = res.notes.find((x) => x.node === n);
    if (!frame) {
      if (note) {
        near(note.x, p.x, `${where}：备注和卡片左对齐`);
        near(note.w, p.w, `${where}：备注和卡片等宽`);
        near(note.y, p.y + p.h, `${where}：备注接在标题下面`);
      }
      return;
    }
    near(p.x, frame.x + PANEL_PAD, `${where}：${n.text} 的标题在左上角`);
    near(p.y, frame.y + PANEL_PAD, `${where}：${n.text} 的标题在左上角`);
    const items = kids.map((c) => res.placed.get(c.id)!);
    const boxes = items.map((q) => itemBox(res, q));
    const head = p.y + p.h + (note ? note.h : 0);
    if (note) assert.ok(within(frame, note) && note.y >= p.y + p.h, `${where}：备注在标题下面、框里`);
    const colX = new Map<number, number>();
    const colW = new Map<number, number>();
    items.forEach((q, i) => {
      const b = boxes[i];
      const c = q.panel!.col!;
      const who = `${where}：${n.text} 里的 ${q.node.text}`;
      assert.ok(within(frame, b), `${who} 在框里`);
      assert.ok(b.y >= head, `${who} 在标题和备注下面`);
      for (let j = 0; j < i; j++) assert.ok(!over(b, boxes[j]), `${who} 和 ${items[j].node.text} 重叠`);
      if (i) {
        const pc = items[i - 1].panel!.col!;
        assert.ok(c === pc || c === pc + 1, `${who} 换列只换到下一列`);
        if (c === pc) assert.ok(b.y >= boxes[i - 1].y + boxes[i - 1].h, `${who} 在上一项下面`);
        else assert.ok(b.x > boxes[i - 1].x, `${who} 换到右边一列`);
      } else assert.equal(c, 0);
      if (colX.has(c)) near(b.x, colX.get(c)!, `${who} 和同列左对齐`);
      colX.set(c, b.x);
      if (!q.panel!.frame) {
        if (colW.has(c)) near(b.w, colW.get(c)!, `${who} 和同列卡片等宽`);
        colW.set(c, b.w);
      }
    });
    kids.forEach(visit);
  };
  visit(root);
}

test("标记读写：%%layout=panels%%，整张图 mindmap-structure: panels", () => {
  const src = "# 根\n\n- 题目 %%layout=panels%%\n\t- 甲\n";
  const doc = parseMarkdown(src);
  assert.equal(doc.root.children[0].layout, "panels");
  assert.equal(serializeMarkdown(doc), src, "原样写回");
  assert.ok(STRUCTURES.some((s) => s.id === "panels"));
  assert.ok(BRANCH_LAYOUTS.includes("panels"));
});

test("整张图：随机 300 份笔记，子项在父框里、不重叠、按顺序换列、同列等宽、备注位置对", () => {
  let multi = 0;
  for (let seed = 1; seed <= 300; seed++) {
    const { doc, res } = lay(genNote(seed));
    checkPanels(res, doc.root, `种子 ${seed}`);
    const rp = res.placed.get(doc.root.id)!;
    near(rp.x + rp.w / 2, 0, "根标题中心在原点");
    near(rp.y + rp.h / 2, 0, "根标题中心在原点");
    const all = itemBox(res, rp);
    for (const p of res.placed.values()) assert.ok(within(res.bounds, itemBox(res, p)));
    near(res.bounds.w, all.w, "范围就是最外面的框");
    if ([...res.placed.values()].some((p) => p.panel!.col! > 0)) multi++;
    assert.deepEqual([...lay(genNote(seed)).res.placed.values()].map((p) => [p.x, p.y, p.w]), [...res.placed.values()].map((p) => [p.x, p.y, p.w]), "再排一遍一样");
  }
  assert.ok(multi > 150, `真的测到了换列（${multi} 份）`);
});

test("同级很多：不过高不过宽，比逻辑图紧凑", () => {
  for (const n of [12, 30, 60, 200]) {
    const src = `# 题库\n\n${Array.from({ length: n }, (_, i) => `- 第${i + 1}题 这是一道题目`).join("\n")}\n`;
    const p = lay(src).res.bounds;
    const l = lay(src, "logic-right").res.bounds;
    const ratio = p.w / p.h;
    assert.ok(ratio > 0.7 && ratio < 3, `${n} 条：宽高比 ${ratio}`);
    if (n >= 30) assert.ok(p.h < l.h / 2, `${n} 条：高 ${p.h}，逻辑图 ${l.h}`);
    // 每列差不多高：除最后一列外都装到了差不多满
    const { res } = lay(src);
    const cols = new Map<number, number>();
    for (const q of res.placed.values()) if (q.panel!.col !== undefined) cols.set(q.panel!.col, (cols.get(q.panel!.col) ?? 0) + 1);
    const full = [...cols.values()].slice(0, -1);
    if (full.length) assert.ok(Math.max(...full) === Math.min(...full), `${n} 条：${[...cols.values()]}`);
  }
});

test("里层框按自己的内容定宽，不跟着同列的卡片变宽；卡片跟着卡片里最宽的", () => {
  const { doc, res } = lay("# 根\n\n- 短\n- 一条非常非常长的卡片文字在这里撑宽\n- 框\n\t- 甲\n");
  const p = (t: string) => res.placed.get(find(doc.root, t).id)!;
  near(p("短").w, p("一条非常非常长的卡片文字在这里撑宽").w, "卡片等宽");
  const f = panelFrame(p("框"))!;
  assert.ok(f.w < p("短").w, `里层框 ${f.w} 没撑开`);
});

test("折叠的是一张卡片，空框不出现", () => {
  const { doc, res } = lay("# 根\n\n- 收起 %%fold%%\n\t- 藏着\n- 展开\n\t- 看得见\n");
  const folded = res.placed.get(find(doc.root, "收起").id)!;
  assert.equal(panelFrame(folded), null);
  assert.ok(!res.placed.has(find(doc.root, "藏着").id));
  checkPanels(res, doc.root, "折叠");
});

test("外框、概要、标注不画，笔记原样写回", () => {
  const src = "# 根\n\n- 甲 %%box=2 \"框\"%%\n- 乙 %%summary \"概要\"%%\n\t- 里 %%layout=org-down%%\n\t\t- 更里\n";
  const { doc, res } = lay(src);
  assert.deepEqual([res.boxes.length, res.summaries.length, res.callouts.length], [0, 0, 0]);
  checkPanels(res, doc.root, "里层设的结构不算");
  assert.equal(serializeMarkdown(doc), src);
});

const OUTER: Structure[] = STRUCTURES.map((s) => s.id).filter((s) => s !== "table" && s !== "table-top" && s !== "panels");

test("分支设成框图（各种整图结构）：整块不镜像、不压到别的节点，连线接在大框边上", () => {
  for (const structure of OUTER) {
    const axis = structure.startsWith("timeline") || structure.startsWith("fishbone");
    for (let seed = 1; seed <= 40; seed++) {
      const sub = genNote(seed).split("\n").slice(2).filter(Boolean).map((l) => (axis ? "\t\t" : "\t") + l).join("\n");
      const branch = axis ? `- 主\n\t- 框图 %%layout=panels%%\n${sub}\n\t- 旁\n` : `- 框图 %%layout=panels%%\n${sub}\n`;
      const { doc, res } = lay(`# 根\n\n- 甲\n\t- 甲一\n\t- 甲二\n${branch}- 乙\n\t- 乙一\n${branch.replace("框图", "框图二")}- 丙\n`, structure);
      for (const name of ["框图", "框图二"]) {
        const where = `${structure} 种子 ${seed} ${name}`;
        const n = find(doc.root, name);
        checkPanels(res, n, where);
        const p = res.placed.get(n.id)!;
        const block = itemBox(res, p);
        assert.equal(p.entry, undefined, where);
        assert.ok(within(res.bounds, block), `${where}：整张图的范围包住大框`);
        for (const q of res.placed.values()) {
          if (q.panel?.root === n.id) continue;
          assert.ok(!over(block, itemBox(res, q)), `${where}：压到了 ${q.node.text}`);
        }
        // 连线的终点在大框边上
        const g = edgeGeometry(res.placed.get(n.parent!.id)!, p);
        const o = outerBox(p);
        const onX = Math.abs(g.x2 - o.x) < 0.01 || Math.abs(g.x2 - o.x - o.w) < 0.01;
        const onY = Math.abs(g.y2 - o.y) < 0.01 || Math.abs(g.y2 - o.y - o.h) < 0.01;
        assert.ok(p.side === "down" || p.side === "up" ? onY : onX, `${where}：连线接在大框边上（${p.side}）`);
        assert.ok(allSpines(res).every((s) => !s.segs.has(n.id)), where);
      }
    }
  }
});

test("自由主题：自己设成框图、跟着整张图是框图，中线两边都不镜像", () => {
  assert.equal(floatDefault("panels"), "panels");
  for (const x of [-900, 900]) {
    const own = lay(`# 根\n\n- 甲\n- 自由 %%float x=${x} y=400 layout=panels%%\n\t- 一\n\t- 二\n\t\t- 二一\n`, "mindmap");
    checkPanels(own.res, find(own.doc.root, "自由"), `自己设 x=${x}`);
    const inner = lay(`# 根\n\n- 甲\n- 自由 %%float x=${x} y=400%%\n\t- 外\n\t\t- 里 %%layout=panels%%\n\t\t\t- 一\n\t\t\t- 二\n\t\t\t\t- 二一\n`, "mindmap");
    checkPanels(inner.res, find(inner.doc.root, "里"), `自由主题里的分支 x=${x}`);
    const follow = lay(`# 根\n\n- 甲\n- 自由 %%float x=${x} y=400%%\n\t- 一\n\t- 二\n`);
    checkPanels(follow.res, find(follow.doc.root, "自由"), `跟着整张图 x=${x}`);
    checkPanels(follow.res, follow.doc.root, "中心主题不含自由主题");
    const b = itemBox(follow.res, follow.res.placed.get(find(follow.doc.root, "自由").id)!);
    assert.ok(within(follow.res.bounds, b), "整张图的范围包住自由主题的大框");
  }
});

test("样式用的角色和排版结果一致（各种整图结构、随机给分支设结构）", () => {
  let heads = 0;
  for (const { id } of STRUCTURES)
    for (let seed = 1; seed <= 60; seed++) {
      const doc = parseMarkdown(genNote(seed) + "- 自由 %%float x=900 y=900%%\n\t- 一\n\t\t- 二\n");
      const r = rng(seed * 13 + 5);
      walk(doc.root, (n) => {
        if (n.parent && r() < 0.4) n.layout = r() < 0.5 ? "panels" : BRANCH_LAYOUTS.filter((l) => l !== "mindmap")[Math.floor(r() * (BRANCH_LAYOUTS.length - 1))];
      });
      const res = layoutMap(doc.root, measure, { ...DEFAULT_LAYOUT, structure: id });
      const roles = panelRoles(doc.root, id);
      for (const p of res.placed.values()) {
        const want = p.panel ? (p.panel.frame ? "head" : "card") : undefined;
        if (want === "head") heads++;
        assert.equal(roles.get(p.node), want, `${id} 种子 ${seed}：${p.node.text}`);
      }
    }
  assert.ok(heads > 500);
});

test("方向键：每个节点都到得了，怎么按都不卡住，走的方向和看到的一致", () => {
  for (let seed = 1; seed <= 120; seed++) {
    const { doc, res } = lay(genNote(seed));
    const seen = new Set<MindNode>([doc.root]);
    const queue = [doc.root];
    for (const n of queue)
      for (const key of ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"]) {
        const to = panelStep(res.placed, n, key);
        if (!to) continue;
        assert.notEqual(to, n);
        const a = res.placed.get(n.id)!;
        const b = res.placed.get(to.id)!;
        const where = `种子 ${seed}：${n.text} 按 ${key} 到 ${to.text}`;
        if (key === "ArrowDown") assert.ok(b.y > a.y, where);
        if (key === "ArrowUp") assert.ok(b.y < a.y, where);
        if (key === "ArrowRight" && to.parent !== n) assert.ok(b.x > a.x, where);
        if (key === "ArrowLeft") assert.ok(b.x < a.x || to === n.parent, where);
        if (!seen.has(to)) {
          seen.add(to);
          queue.push(to);
        }
      }
    assert.equal(seen.size, res.placed.size, `种子 ${seed}：都到得了`);
    // 从哪儿都能一路按左或上回到根
    for (const p of res.placed.values()) {
      let n: MindNode | null = p.node;
      for (let i = 0; n && n !== doc.root && i < 2000; i++) n = panelStep(res.placed, n, "ArrowUp");
      assert.equal(n, doc.root, `种子 ${seed}：${p.node.text} 按上回得到根`);
    }
  }
});

test("方向键：旁边一列、上面的框、走到头", () => {
  const { doc, res } = lay("# 根\n\n- 甲\n- 框\n\t- 一\n\t- 二\n- 乙\n");
  const step = (t: string, key: string) => panelStep(res.placed, find(doc.root, t), key)?.text ?? null;
  assert.equal(step("根", "ArrowDown"), "甲");
  assert.equal(step("框", "ArrowDown"), "一", "往下进到框里");
  assert.equal(step("甲", "ArrowUp"), "根", "列头往上是标题");
  assert.equal(step("甲", "ArrowLeft"), "根");
});

test("拖动：列里每个位置、列的头尾、换列的地方都能插，插入线在实际位置；空白处放到末尾，压在卡片上成为它的子主题", () => {
  let wraps = 0;
  for (let seed = 1; seed <= 120; seed++) {
    const { doc, res } = lay(genNote(seed));
    for (const p of res.placed.values()) {
      if (!p.panel!.frame) continue;
      const parent = p.node;
      const items = visibleChildren(parent).map((c) => res.placed.get(c.id)!);
      const drop = (x: number, y: number) => panelDrop(res.placed, res.notes, x, y, new Set());
      items.forEach((q, i) => {
        const b = itemBox(res, q);
        const where = `种子 ${seed}：${q.node.text}`;
        const x = b.x + b.w / 2;
        const prev = items[i - 1];
        const next = items[i + 1];
        const before = drop(x, b.y + 2)!;
        assert.deepEqual([before.parent, before.index, before.kind], [parent, parent.children.indexOf(q.node), "gap"], `${where} 前面`);
        const after = drop(x, b.y + b.h - 2)!;
        assert.deepEqual([after.parent, after.index, after.kind], [parent, parent.children.indexOf(q.node) + 1, "gap"], `${where} 后面`);
        assert.ok(before.bar!.y <= b.y && before.bar!.y > b.y - 12, `${where}：插入线在它上面`);
        assert.ok(after.bar!.y >= b.y + b.h && after.bar!.y < b.y + b.h + 12, `${where}：插入线在它下面`);
        near(before.bar!.x, b.x, `${where}：插入线和这一列对齐`);
        if (next && next.panel!.col === q.panel!.col) {
          const nb = itemBox(res, next);
          assert.equal(drop(x, (b.y + b.h + nb.y) / 2)!.index, after.index, `${where}：两项中间`);
        }
        // 换列处：上一列的尾、这一列的头是同一个位置，线画在各自那一列
        if (prev && prev.panel!.col !== q.panel!.col) {
          wraps++;
          const pb = itemBox(res, prev);
          const tail = drop(pb.x + pb.w / 2, pb.y + pb.h + 3)!;
          assert.equal(tail.index, before.index, `${where}：上一列的尾`);
          assert.ok(Math.abs(tail.bar!.x - before.bar!.x) > 10, `${where}：两条线不在同一列`);
        }
        if (!q.panel!.frame) {
          const on = drop(x, b.y + b.h / 2)!;
          assert.deepEqual([on.parent, on.kind], [q.node, "node"], `${where} 上面`);
        }
      });
      // 标题上：放到末尾
      const end = drop(p.x + p.w / 2, p.y + p.h / 2)!;
      assert.deepEqual([end.parent, end.index, end.kind], [parent, parent.children.length, "node"]);
    }
    assert.equal(panelDrop(res.placed, res.notes, res.bounds.x - 5, 0, new Set()), null, "框外面不算");
    assert.ok(doc);
  }
  assert.ok(wraps > 100, `测到了换列（${wraps} 处）`);
});

test("拖动：自己的子树不算落点，原来的位置落回原处", () => {
  const { doc, res } = lay("# 根\n\n- 甲\n- 框\n\t- 一\n\t- 二\n- 乙\n");
  const box = find(doc.root, "框");
  const gone = new Set<MindNode>();
  walk(box, (n) => void gone.add(n));
  const b = outerBox(res.placed.get(box.id)!);
  const t = panelDrop(res.placed, res.notes, b.x + b.w / 2, b.y + b.h / 2, gone)!;
  assert.equal(t.parent, doc.root);
  assert.equal(t.kind, "gap");
  const at = doc.root.children.indexOf(box);
  assert.ok(t.index === at || t.index === at + 1, "放回原处");
  const one = panelDrop(res.placed, res.notes, b.x + 20, b.y + b.h - 20, new Set(doc.root.children))!;
  assert.equal(one.parent, doc.root, "全被拖着时仍在这个框里");
});

test("大图：6000 个节点排一遍很快", () => {
  const src = `# 题库\n\n${Array.from({ length: 60 }, (_, i) => `- 章${i}\n${Array.from({ length: 99 }, (_, k) => `\t- 题${i}-${k} ${"字".repeat((k * 7) % 23)}`).join("\n")}`).join("\n")}\n- 平铺\n${Array.from({ length: 3000 }, (_, k) => `\t- 平${k}`).join("\n")}\n`;
  const doc = parseMarkdown(src);
  const t = performance.now();
  layoutMap(doc.root, measure, { ...DEFAULT_LAYOUT, structure: "panels" });
  const ms = performance.now() - t;
  assert.ok(ms < 500, `${Math.round(ms)}ms`);
});

test("跨级概要不能拉到框图里", () => {
  const doc = parseMarkdown("# 根\n\n- 甲 %%layout=panels%%\n\t- 一\n\t\t- 一一\n\t- 二\n- 乙\n\t- 三\n- 丙\n\t- 四\n");
  const n = (t: string) => find(doc.root, t);
  assert.equal(crossProblem(n("一一"), n("二"), "logic-right"), "structure");
  assert.equal(crossProblem(n("一"), n("三"), "logic-right"), "structure");
  assert.equal(crossProblem(n("三"), n("四"), "logic-right"), null, "框图外面照常");
  assert.equal(crossProblem(n("三"), n("四"), "panels"), "structure");
});

test("导出 .xmind：按逻辑图，数出有几处并写进提示", async () => {
  const run = async (src: string, structure: Structure) => {
    const doc = parseMarkdown(src);
    return docToXmind(doc, { structure } as Parameters<typeof docToXmind>[1]);
  };
  const a = await run("# 根\n\n- 甲\n\t- 一\n- 自由 %%float x=900 y=0%%\n", "panels");
  assert.equal(a.lost.panels, 2, "整张图一处、自由主题一处");
  const b = await run("# 根\n\n- 甲 %%layout=panels%%\n\t- 一 %%layout=panels%%\n\t\t- 二\n- 乙\n", "logic-right");
  assert.equal(b.lost.panels, 1, "框图里面再写的不另算");
  assert.match(describeExportLost(b.lost), /1 (处框图|nested-boxes)/);
  const c = await run("# 根\n\n- 甲\n", "logic-right");
  assert.equal(c.lost.panels, 0);
  assert.equal(describeExportLost(c.lost), "");
});
