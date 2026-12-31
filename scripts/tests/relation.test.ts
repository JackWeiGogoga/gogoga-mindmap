import assert from "node:assert/strict";
import test from "node:test";
import { parseMarkdown, serializeMarkdown } from "../../src/markdown";

const parse = (t: string) => parseMarkdown(t, { fallbackTitle: "" });

test("关联线：id 和 rel 读出来，写回一字不差", () => {
  const src = "# T\n\n## 甲\n%%blue rel=r1 \"依赖\" c=40,-60 rel=r2%%\n\n## 乙\n%%id=r1%%\n\n- 丙 %%id=r2 rel=r1%%\n";
  const doc = parse(src);
  const [a, b] = doc.root.children;
  assert.equal(a.color, "blue");
  assert.deepEqual(a.rels, [
    { to: "r1", label: "依赖", c: { x: 40, y: -60 } },
    { to: "r2", label: "" },
  ]);
  assert.equal(b.anchor, "r1");
  const c = b.children[0];
  assert.equal(c.text, "丙");
  assert.equal(c.anchor, "r2");
  assert.deepEqual(c.rels, [{ to: "r1", label: "" }]);
  assert.equal(serializeMarkdown(doc), src);
});

test("关联线：改了以后按固定顺序写，文字里的引号去掉", () => {
  const doc = parse("# T\n\n- 甲\n- 乙\n");
  const [a, b] = doc.root.children;
  b.anchor = "r1";
  a.rels = [{ to: "r1", label: '他说"好"', c: { x: 12.4, y: -3.6 } }];
  assert.equal(serializeMarkdown(doc), "# T\n\n- 甲 %%rel=r1 \"他说好\" c=12,-4%%\n- 乙 %%id=r1%%\n");
});

test("不认识的写法不当标记：c= 前面没有 rel、id 里有怪字符", () => {
  const doc = parse("# T\n\n- 甲 %%c=1,2%%\n- 乙 %%id=a.b%%\n");
  assert.equal(doc.root.children[0].text, "甲 %%c=1,2%%");
  assert.equal(doc.root.children[1].text, "乙 %%id=a.b%%");
});

test("关联线几何：两端落在节点外面，文字在弧顶，c 就是弧顶相对中点的偏移", async () => {
  const { relGeometry } = await import("../../src/layout");
  const a = { x: 0, y: 0, w: 100, h: 40 };
  const b = { x: 300, y: 0, w: 100, h: 40 };
  const g = relGeometry(a, b);
  // 默认朝上鼓
  assert.ok(g.top.y < 20, JSON.stringify(g.top));
  assert.equal(g.top.x, 200);
  const [sx, sy] = g.d.slice(1).split(" ")[0].split(",").map(Number);
  assert.ok(sx <= 0 || sx >= 100 || sy <= 0 || sy >= 40, g.d);
  // 拖过的 c 原样用
  const h = relGeometry(a, b, { x: 10, y: 80 });
  assert.deepEqual(h.top, { x: 210, y: 100 });
  assert.deepEqual(h.c, { x: 10, y: 80 });
});

// #28：两个控制点
import { relGeometry } from "../../src/layout";

test("两个控制点：c1= c2= 读出来，写回一字不差；旧的 c= 照旧", () => {
  const src = "# T\n\n- 甲 %%rel=r1 \"依赖\" c1=40,-60 c2=-30,-50 rel=r2 c=10,20%%\n- 乙 %%id=r1%%\n- 丙 %%id=r2%%\n";
  const doc = parse(src);
  assert.deepEqual(doc.root.children[0].rels, [
    { to: "r1", label: "依赖", c1: { x: 40, y: -60 }, c2: { x: -30, y: -50 } },
    { to: "r2", label: "", c: { x: 10, y: 20 } },
  ]);
  assert.equal(serializeMarkdown(doc), src);
});

test("拖过手柄（有 c1、c2）就不再写旧的 c=", () => {
  const doc = parse("# T\n\n- 甲 %%rel=r1 c=10,20%%\n- 乙 %%id=r1%%\n");
  const rel = doc.root.children[0].rels![0];
  rel.c1 = { x: 1, y: 2 };
  rel.c2 = { x: 3, y: 4 };
  rel.c = undefined;
  assert.equal(serializeMarkdown(doc), "# T\n\n- 甲 %%rel=r1 c1=1,2 c2=3,4%%\n- 乙 %%id=r1%%\n");
});

test("只有一个 c1 没有 c2：按旧样子画、不写（半截的不认）", () => {
  const doc = parse("# T\n\n- 甲 %%rel=r1 c1=1,2%%\n- 乙 %%id=r1%%\n");
  assert.equal(serializeMarkdown(doc), "# T\n\n- 甲 %%rel=r1%%\n- 乙 %%id=r1%%\n");
});

test("两个控制点的线：三次曲线，控制点跟着各自节点；文字在中间，箭头沿终点切线", () => {
  const a = { x: 0, y: 0, w: 100, h: 40 };
  const b = { x: 300, y: 0, w: 100, h: 40 };
  const g = relGeometry(a, b, undefined, { c1: { x: 0, y: -100 }, c2: { x: 0, y: -100 } });
  assert.match(g.d, /^M50,-\d+(\.\d+)? C50,-80 350,-80 /);
  assert.deepEqual(g.h1, { x: 50, y: -80 });
  assert.deepEqual(g.h2, { x: 350, y: -80 });
  // 终点从节点顶边上方出来，箭头朝下
  assert.equal(g.e.x, 350);
  assert.ok(g.e.y < 0);
  assert.ok(g.top.y < -40 && Math.abs(g.top.x - 200) < 1);
  // 节点挪了，控制点跟着挪
  const g2 = relGeometry(a, { ...b, y: 200 }, undefined, { c1: { x: 0, y: -100 }, c2: { x: 0, y: -100 } });
  assert.deepEqual(g2.h2, { x: 350, y: 120 });
});

test("一个控制点的线也给出画同一条线的两个手柄位置（拖手柄从这里接着拖）", () => {
  const a = { x: 0, y: 0, w: 100, h: 40 };
  const b = { x: 300, y: 0, w: 100, h: 40 };
  const q = relGeometry(a, b, { x: 0, y: -60 });
  // 二次升三次：手柄在起点、终点到二次控制点的 2/3 处，它们的 t=0.5 点就是弧顶
  const mid = { x: (q.s.x + 3 * q.h1.x + 3 * q.h2.x + q.e.x) / 8, y: (q.s.y + 3 * q.h1.y + 3 * q.h2.y + q.e.y) / 8 };
  assert.ok(Math.abs(mid.x - q.top.x) < 0.01 && Math.abs(mid.y - q.top.y) < 0.01, JSON.stringify([mid, q.top]));
});

test("线形（#53）：line= 跟在 rel 后面，读出来、写回一字不差；没有 rel 的 line= 不认", () => {
  const src = "# T\n\n- 甲 %%rel=r1 \"依赖\" line=straight rel=r2 c1=40,-60 c2=-40,-60 line=elbow%%\n- 乙 %%id=r1%%\n- 丙 %%id=r2%%\n";
  const doc = parse(src);
  const a = doc.root.children[0];
  assert.equal(a.rels?.[0].shape, "straight");
  assert.equal(a.rels?.[1].shape, "elbow");
  assert.equal(serializeMarkdown(doc), src);
  const bad = parse("# T\n\n- 甲 %%line=straight%%\n");
  assert.equal(bad.root.children[0].text, "甲 %%line=straight%%");
  const odd = parse("# T\n\n- 甲 %%rel=r1 line=wavy%%\n- 乙 %%id=r1%%\n");
  assert.equal(odd.root.children[0].rels?.[0].shape, undefined);
});

test("直线：两头在节点外、朝着对方，文字在中点，箭头沿线", async () => {
  const { relGeometry } = await import("../../src/layout");
  const a = { x: 0, y: 0, w: 100, h: 40 };
  const b = { x: 300, y: 0, w: 100, h: 40 };
  const g = relGeometry(a, b, undefined, undefined, "straight");
  assert.ok(g.s.x > 100 && g.s.x < 110 && g.s.y === 20, JSON.stringify(g.s));
  assert.ok(g.e.x < 300 && g.e.x > 290 && g.e.y === 20, JSON.stringify(g.e));
  assert.match(g.d, /^M[\d.]+,20 L[\d.]+,20$/);
  assert.equal(g.top.y, 20);
  assert.equal(Math.round(g.top.x), Math.round((g.s.x + g.e.x) / 2));
  // 有弯曲（c、c1/c2）也照样画直线
  assert.equal(relGeometry(a, b, { x: 0, y: -80 }, { c1: { x: 50, y: -60 }, c2: { x: -50, y: -60 } }, "straight").d, g.d);
});

test("直角折线：左右分开时横—竖—横，上下分开时竖—横—竖，文字在中间那段", async () => {
  const { relGeometry } = await import("../../src/layout");
  const a = { x: 0, y: 0, w: 100, h: 40 };
  const g = relGeometry(a, { x: 300, y: 200, w: 100, h: 40 }, undefined, undefined, "elbow");
  assert.match(g.d, /^M[\d.]+,20 H[\d.]+ V220 H[\d.]+$/);
  assert.equal(g.top.y, 120);
  // 上下分开、左右叠着：竖着走
  const v = relGeometry(a, { x: 20, y: 300, w: 100, h: 40 }, undefined, undefined, "elbow");
  assert.match(v.d, /^M50,[\d.]+ V[\d.]+ H70 V[\d.]+$/);
  assert.equal(v.top.x, 60);
  // 往左上：从左上角外侧出发
  const back = relGeometry({ x: 400, y: 200, w: 100, h: 40 }, a, undefined, undefined, "elbow");
  assert.ok(back.s.x < 400 && back.e.x > 100, back.d);
});

type BoxRect = { x: number; y: number; w: number; h: number };
const insideRect = (r: BoxRect, x: number, y: number) => x > r.x + 0.01 && x < r.x + r.w - 0.01 && y > r.y + 0.01 && y < r.y + r.h - 0.01;
function sampleElbow(d: string): [number, number][] {
  const out: [number, number][] = [];
  let p: [number, number] = [0, 0];
  for (const m of d.matchAll(/([MHV])([^MHV]*)/g)) {
    const n = m[2].trim().split(/[ ,]+/).map(Number);
    const next: [number, number] = m[1] === "M" ? [n[0], n[1]] : m[1] === "H" ? [n[0], p[1]] : [p[0], n[0]];
    if (m[1] !== "M") {
      for (let i = 0; i <= 40; i++) out.push([p[0] + ((next[0] - p[0]) * i) / 40, p[1] + ((next[1] - p[1]) * i) / 40]);
    }
    p = next;
  }
  return out;
}
function parseArrows(arrow: string): { tip: [number, number]; baseMid: [number, number] }[] {
  return [...arrow.matchAll(/M(-?[\d.]+),(-?[\d.]+) L(-?[\d.]+),(-?[\d.]+) L(-?[\d.]+),(-?[\d.]+) Z/g)].map((m) => ({
    tip: [Number(m[1]), Number(m[2])],
    baseMid: [(Number(m[3]) + Number(m[5])) / 2, (Number(m[4]) + Number(m[6])) / 2],
  }));
}

test("直角折线自定义折点：横/竖方向偏移、忽略另一轴、对称反转", () => {
  const a = { x: 0, y: 0, w: 100, h: 40 };
  const b = { x: 300, y: 200, w: 100, h: 40 };
  const h0 = relGeometry(a, b, undefined, undefined, "elbow");
  assert.equal(h0.elbowAxis, "x");
  assert.deepEqual(h0.c, { x: 0, y: 0 });
  // 曲线留下的纯 y 偏移不影响横—竖—横折线
  assert.equal(relGeometry(a, b, { x: 0, y: -80 }, undefined, "elbow").d, h0.d);

  const h1 = relGeometry(a, b, { x: 40, y: 0 }, undefined, "elbow");
  assert.equal(h1.top.x, h0.top.x + 40);
  assert.equal(h1.top.y, 120);
  assert.deepEqual(h1.c, { x: 40, y: 0 });
  assert.match(h1.d, /^M[\d.]+,20 H240 V220 H[\d.]+$/);

  // sx = -1 反向
  const hr = relGeometry(b, a, { x: 40, y: 0 }, undefined, "elbow");
  assert.equal(hr.elbowAxis, "x");
  assert.equal(hr.top.x, h1.top.x);
  assert.deepEqual(hr.c, { x: 40, y: 0 });

  // 竖—横—竖（斜向堆叠）
  const c = { x: 160, y: 300, w: 100, h: 40 };
  const v0 = relGeometry(a, c, undefined, undefined, "elbow");
  assert.equal(v0.elbowAxis, "y");
  assert.deepEqual(v0.c, { x: 0, y: 0 });
  assert.equal(relGeometry(a, c, { x: 75, y: 0 }, undefined, "elbow").d, v0.d);

  const v1 = relGeometry(a, c, { x: 0, y: 50 }, undefined, "elbow");
  assert.equal(v1.top.y, v0.top.y + 50);
  assert.equal(v1.top.x, v0.top.x);
  assert.deepEqual(v1.c, { x: 0, y: 50 });

  // sy = -1 反转对称
  const vr = relGeometry(c, a, { x: 0, y: 50 }, undefined, "elbow");
  assert.equal(vr.elbowAxis, "y");
  assert.equal(vr.top.y, v1.top.y);
  assert.deepEqual(vr.c, { x: 0, y: 50 });
});

test("直角折线自定义折点：中间走廊钳制、外侧绕行箭头朝向、不穿框", () => {
  const cases: [string, BoxRect, BoxRect, "x" | "y", number[]][] = [
    ["horiz-pos", { x: 0, y: 0, w: 100, h: 40 }, { x: 300, y: 200, w: 100, h: 40 }, "x", [-300, -160, -120, -90, 90, 160, 260]],
    ["horiz-neg", { x: 300, y: 0, w: 100, h: 40 }, { x: 0, y: 200, w: 100, h: 40 }, "x", [-300, -160, -120, -90, 90, 160, 260]],
    ["vert-pos", { x: 0, y: 0, w: 100, h: 40 }, { x: 160, y: 300, w: 100, h: 40 }, "y", [-300, -160, -130, -110, 110, 160, 300]],
    ["vert-neg", { x: 0, y: 300, w: 100, h: 40 }, { x: 160, y: 0, w: 100, h: 40 }, "y", [-300, -160, -130, -110, 110, 160, 300]],
  ];
  for (const [name, a, b, axis, offs] of cases) {
    for (const arrows of ["end", "both", "none"] as const) {
      for (const off of offs) {
        const c = axis === "x" ? { x: off, y: 0 } : { x: 0, y: off };
        const g = relGeometry(a, b, c, undefined, "elbow", arrows);
        assert.equal(g.elbowAxis, axis, name);
        assert.match(g.d, axis === "x" ? /^M-?[\d.]+,-?[\d.]+ H-?[\d.]+ V-?[\d.]+ H-?[\d.]+$/ : /^M-?[\d.]+,-?[\d.]+ V-?[\d.]+ H-?[\d.]+ V-?[\d.]+$/, `${name} ${arrows} ${off}: ${g.d}`);
        const bad = sampleElbow(g.d).filter(([x, y]) => insideRect(a, x, y) || insideRect(b, x, y));
        assert.equal(bad.length, 0, `${name} ${arrows} ${off}: ${g.d} @${bad[0]}`);
        const heads = parseArrows(g.arrow);
        assert.equal(heads.length, arrows === "both" ? 2 : arrows === "end" ? 1 : 0, `${name} ${arrows} ${off}`);
        // 每个箭头尖对着节点中心的方向必须指向节点里面（底边在节点外侧）
        for (const h of heads) {
          const nearA = Math.hypot(h.tip[0] - g.s.x, h.tip[1] - g.s.y) < 0.1;
          const r = nearA ? a : b;
          const dx = h.tip[0] - h.baseMid[0];
          const dy = h.tip[1] - h.baseMid[1];
          assert.ok(insideRect(r, h.tip[0] + dx, h.tip[1] + dy) && !insideRect(r, h.baseMid[0], h.baseMid[1]), `${name} ${arrows} ${off} arrow ${JSON.stringify(h)}`);
        }
        // 中间走廊靠近箭头处不被反转
        const segs = [...g.d.matchAll(/([MHV])([^MHV]*)/g)];
        const m0 = axis === "x" ? Number(segs[0][2].split(",")[0]) : Number(segs[0][2].split(",")[1]);
        const mEnd = Number(segs[3][2]);
        const mMid = Number(segs[1][2]);
        if (Math.abs(mMid - m0) > 1e-6 && arrows === "both") {
          assert.ok(Math.sign(mMid - m0) === (nearDir(g.s, a, axis)), `${name} ${arrows} ${off} stub start ${g.d}`);
        }
        assert.ok(Math.sign(mEnd - mMid) === -nearDir(g.e, b, axis) || Math.abs(mEnd - mMid) < 1e-6, `${name} ${arrows} ${off} stub end ${g.d}`);
      }
    }
  }
  // 同一行无法从外侧绕过（aClear/bClear 为 false）：钳制在中间走廊，不穿框
  const rowA = { x: 0, y: 0, w: 100, h: 40 };
  const rowB = { x: 300, y: 0, w: 100, h: 40 };
  for (const off of [-200, 200]) {
    const g = relGeometry(rowA, rowB, { x: off, y: 0 }, undefined, "elbow", "both");
    assert.equal(sampleElbow(g.d).filter(([x, y]) => insideRect(rowA, x, y) || insideRect(rowB, x, y)).length, 0);
    assert.ok(g.top.x >= 113 && g.top.x <= 287, JSON.stringify(g.top));
  }
});

function nearDir(pt: { x: number; y: number }, r: BoxRect, axis: "x" | "y"): number {
  return axis === "x" ? (pt.x > r.x + r.w / 2 ? 1 : -1) : (pt.y > r.y + r.h / 2 ? 1 : -1);
}

test("关联线颜色 rc= 和带格式的文字（GitHub #83）：读出来，写回一字不差", () => {
  const src = "# T\n\n## 甲\n%%rel=r1 \"**依赖** <span style='color: #e03131'>强</span>\" stroke=solid rc=red rel=r2 rc=3b82f6%%\n\n## 乙\n%%id=r1%%\n\n## 丙\n%%id=r2%%\n";
  const doc = parse(src);
  const rels = doc.root.children[0].rels!;
  assert.equal(rels[0].color, "red");
  assert.equal(rels[0].label, "**依赖** <span style='color: #e03131'>强</span>");
  assert.equal(rels[1].color, "#3b82f6");
  assert.equal(serializeMarkdown(doc), src);
  // 没有 rel 在前面的 rc= 不认，也不吞掉
  const lone = parse("# T\n\n## 甲\n%%rc=red%%\n");
  assert.equal(lone.root.children[0].rels, undefined);
});

test("画曲线时留下的弧度，折线不用；折线自己拖出来的照用", () => {
  const a = { x: 0, y: 0, w: 100, h: 36 };
  const b = { x: 400, y: 200, w: 100, h: 36 };
  const plain = relGeometry(a, b, undefined, undefined, "elbow").d;
  assert.equal(relGeometry(a, b, { x: -260, y: -40 }, undefined, "elbow").d, plain);
  assert.notEqual(relGeometry(a, b, { x: 40, y: 0 }, undefined, "elbow").d, plain);
});
