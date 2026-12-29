import { test } from "node:test";
import assert from "node:assert/strict";
import {
  JUMP_HISTORY_LIMIT,
  JumpHistory,
  type JumpNodeLike,
  type JumpSpot,
  resolveJumpTarget,
} from "../../src/jump-history";

const spot = (
  nodeId: string | null,
  tx: number,
  ty: number,
  k = 1,
  path: string | null = nodeId,
  focusPath: string | null = null,
): JumpSpot => ({ nodeId, path, tx, ty, k, focusPath });

test("JumpHistory: 压栈、返回、前进与往返恢复", () => {
  const h = new JumpHistory();
  assert.equal(h.canBack(), false);
  assert.equal(h.canForward(), false);
  assert.equal(h.back(spot("cur", 0, 0)), null);
  assert.equal(h.forward(spot("cur", 0, 0)), null);

  assert.equal(h.record(spot("a", 10, 20, 1)), true);
  assert.equal(h.record(spot("b", 100, 200, 1.2)), true);
  assert.equal(h.backCount, 2);
  assert.equal(h.forwardCount, 0);

  const b1 = h.back(spot("c", 300, 400, 1.5));
  assert.deepEqual(b1, spot("b", 100, 200, 1.2));
  assert.equal(h.backCount, 1);
  assert.equal(h.forwardCount, 1);

  const b2 = h.back(spot("b", 100, 200, 1.2));
  assert.deepEqual(b2, spot("a", 10, 20, 1));
  assert.equal(h.canBack(), false);
  assert.equal(h.forwardCount, 2);

  const f1 = h.forward(spot("a", 10, 20, 1));
  assert.deepEqual(f1, spot("b", 100, 200, 1.2));
  const f2 = h.forward(spot("b", 100, 200, 1.2));
  assert.deepEqual(f2, spot("c", 300, 400, 1.5));
  assert.equal(h.canForward(), false);
  assert.equal(h.backCount, 2);
});

test("JumpHistory: 容量上限 50，超出丢弃最旧记录", () => {
  const h = new JumpHistory();
  assert.equal(JUMP_HISTORY_LIMIT, 50);
  for (let i = 0; i < 60; i++) {
    assert.equal(h.record(spot(`n${i}`, i * 20, 0, 1)), true);
  }
  assert.equal(h.backCount, 50);
  const popped: string[] = [];
  let cur = spot("end", 9999, 0, 1);
  for (;;) {
    const prev = h.back(cur);
    if (!prev) break;
    popped.push(prev.nodeId!);
    cur = prev;
  }
  assert.equal(popped.length, 50);
  assert.equal(popped[0], "n59");
  assert.equal(popped[49], "n10");
});

test("JumpHistory: 去重规则（同节点且位移<10px、缩放差<0.01不重复压栈）", () => {
  const h = new JumpHistory();
  assert.equal(h.record(spot("a", 100, 100, 1)), true);
  assert.equal(h.record(spot("a", 106, 107, 1.005)), false); // hypot=9.22<10, dk=0.005<0.01
  assert.equal(h.backCount, 1);

  assert.equal(h.record(spot("a", 110, 100, 1)), true); // dx=10
  assert.equal(h.record(spot("a", 110, 100, 1.01)), true); // dk=0.01
  assert.equal(h.record(spot("b", 110, 100, 1.01)), true); // 不同节点
  assert.equal(h.record(spot("b", 110, 100, 1.01, "b", "0")), true); // 不同 focusPath
  assert.equal(h.backCount, 5);

  // 非法坐标不压栈
  assert.equal(h.record(spot("bad", Number.NaN, 0, 1)), false);
  assert.equal(h.record(spot("bad", 0, 0, 0)), false);
  assert.equal(h.backCount, 5);
});

test("JumpHistory: 防重入标志（恢复期间不入栈）", () => {
  const h = new JumpHistory();
  h.record(spot("a", 0, 0, 1));
  const ret = h.withRestoring(() => {
    assert.equal(h.isRestoring, true);
    assert.equal(h.record(spot("b", 100, 0, 1)), false);
    assert.equal(
      h.withRestoring(() => h.record(spot("c", 200, 0, 1))),
      false,
    );
    assert.equal(h.isRestoring, true);
    return 42;
  });
  assert.equal(ret, 42);
  assert.equal(h.isRestoring, false);
  assert.equal(h.backCount, 1);
  assert.equal(h.record(spot("d", 300, 0, 1)), true);
  assert.equal(h.backCount, 2);
});

test("JumpHistory: 返回后产生新跳转会清空前进栈", () => {
  const h = new JumpHistory();
  h.record(spot("a", 0, 0, 1));
  h.record(spot("b", 100, 0, 1));
  h.back(spot("c", 200, 0, 1));
  assert.equal(h.forwardCount, 1);

  assert.equal(h.record(spot("b", 100, 0, 1)), true);
  assert.equal(h.forwardCount, 0);
  assert.equal(h.canForward(), false);
});

test("JumpHistory: 同一轮搜索连续翻页合并为一条起跳点", () => {
  const h = new JumpHistory();
  assert.equal(h.record(spot("origin", 0, 0, 1), "search:1"), true);
  assert.equal(h.record(spot("hit1", 100, 0, 1), "search:1"), false);
  assert.equal(h.record(spot("hit2", 200, 0, 1), "search:1"), false);
  assert.equal(h.backCount, 1);

  // 关闭搜索后结束轮次，再次新跳转正常入栈
  h.endGroup("search:1");
  assert.equal(h.record(spot("hit2", 200, 0, 1), "search:2"), true);
  assert.equal(h.record(spot("hit3", 300, 0, 1), "search:2"), false);
  assert.equal(h.backCount, 2);

  // 非搜索跳转也会切换出当前分组
  assert.equal(h.record(spot("hit3", 300, 0, 1)), true);
  assert.equal(h.backCount, 3);

  // 执行 back() 后分组重置
  h.record(spot("x", 400, 0, 1), "search:3");
  const prev = h.back(spot("y", 500, 0, 1));
  assert.equal(prev?.nodeId, "x");
  assert.equal(h.record(spot("z", 600, 0, 1), "search:3"), true);
});

test("JumpHistory: clear() 清空返回/前进栈与活动分组", () => {
  const h = new JumpHistory();
  h.record(spot("a", 0, 0, 1), "search:1");
  h.record(spot("b", 100, 0, 1));
  h.back(spot("c", 200, 0, 1));
  assert.equal(h.canBack(), true);
  assert.equal(h.canForward(), true);

  h.clear();
  assert.equal(h.canBack(), false);
  assert.equal(h.canForward(), false);
  assert.equal(h.backCount, 0);
  assert.equal(h.forwardCount, 0);
  assert.equal(h.record(spot("a", 0, 0, 1), "search:1"), true);
});

test("resolveJumpTarget: 优先按 nodeId、失败回退 path、已删回退 null、折叠退到最近可见祖先且不改折叠", () => {
  const root: JumpNodeLike = { id: "root", parent: null, folded: false };
  const branch: JumpNodeLike = { id: "branch", parent: root, folded: true };
  const mid: JumpNodeLike = { id: "mid", parent: branch, folded: false };
  const leaf: JumpNodeLike = { id: "leaf", parent: mid, folded: false };
  const byId = new Map<string, JumpNodeLike>([
    ["root", root],
    ["branch", branch],
    ["mid", mid],
    ["leaf", leaf],
  ]);
  const byPath = new Map<string, JumpNodeLike>([
    ["", root],
    ["0", branch],
    ["0.0", mid],
    ["0.0.0", leaf],
  ]);
  const lookup = {
    findById: (id: string) => byId.get(id) ?? null,
    findByPath: (p: string) => byPath.get(p) ?? null,
  };

  // nodeId 优先，即使 path 指向别处也命中 nodeId 对应节点；且因 branch 折叠，退到 branch 且不改 folded
  const r1 = resolveJumpTarget(spot("leaf", 10, 20, 1, "0"), lookup);
  assert.equal(r1.node, leaf);
  assert.equal(r1.visibleNode, branch);
  assert.equal(branch.folded, true);

  // nodeId 失效时回退 path
  const r2 = resolveJumpTarget(spot("old-id", 10, 20, 1, "0.0"), lookup);
  assert.equal(r2.node, mid);
  assert.equal(r2.visibleNode, branch);
  assert.equal(branch.folded, true);

  // 都找不到（节点已删除）返回 null，由调用方恢复视口
  const r3 = resolveJumpTarget(spot("gone", 10, 20, 1, "9.9"), lookup);
  assert.equal(r3.node, null);
  assert.equal(r3.visibleNode, null);
});
