import assert from "node:assert/strict";
import test from "node:test";
import { normalizeOutlineDock, planToggleOutline, resolveSidebarTarget, shouldClearOutlineOpenOnSidebarClose } from "../../src/outline-dock";

test("normalizeOutlineDock 兼容旧版配置与非法值", () => {
  assert.equal(normalizeOutlineDock("sidebar"), "sidebar");
  assert.equal(normalizeOutlineDock("view"), "view");
  assert.equal(normalizeOutlineDock(undefined), "view");
  assert.equal(normalizeOutlineDock(null), "view");
  assert.equal(normalizeOutlineDock("left"), "view");
  assert.equal(normalizeOutlineDock(123), "view");
});

test("resolveSidebarTarget 绑定与回退规则", () => {
  const a = { id: "a" };
  const b = { id: "b" };
  const c = { id: "c" };

  // 活动视图是打开着的脑图时切换到它
  assert.equal(
    resolveSidebarTarget({
      current: a,
      active: b,
      openViews: [
        { view: a, shown: true },
        { view: b, shown: true },
      ],
    }),
    b,
  );

  // 点进侧栏自身或非脑图标签页（active 为 null）时保留当前绑定
  assert.equal(
    resolveSidebarTarget({
      current: a,
      active: null,
      openViews: [
        { view: a, shown: false },
        { view: b, shown: true },
      ],
    }),
    a,
  );

  // active 不在打开列表里（已关闭）时同样保留仍开着的 current
  assert.equal(
    resolveSidebarTarget({
      current: a,
      active: c,
      openViews: [
        { view: a, shown: true },
        { view: b, shown: true },
      ],
    }),
    a,
  );

  // 原脑图关闭后优先回退到可见的脑图，其次第一个打开的脑图
  assert.equal(
    resolveSidebarTarget({
      current: a,
      active: null,
      openViews: [
        { view: c, shown: false },
        { view: b, shown: true },
      ],
    }),
    b,
  );
  assert.equal(
    resolveSidebarTarget({
      current: a,
      active: null,
      openViews: [{ view: c, shown: false }],
    }),
    c,
  );

  // 全部脑图关闭后返回 null（空态），新打开脑图后恢复绑定
  assert.equal(
    resolveSidebarTarget({
      current: a,
      active: null,
      openViews: [],
    }),
    null,
  );
  assert.equal(
    resolveSidebarTarget({
      current: null,
      active: null,
      openViews: [{ view: b, shown: true }],
    }),
    b,
  );
});

test("planToggleOutline 覆盖视图内与侧边栏全部组合", () => {
  assert.equal(planToggleOutline({ dock: "view", hasSidebarLeaf: false, sidebarShown: false, viewHasInlineOutline: false }), "open-inline");
  assert.equal(planToggleOutline({ dock: "view", hasSidebarLeaf: false, sidebarShown: false, viewHasInlineOutline: true }), "close-inline");
  assert.equal(planToggleOutline({ dock: "view", hasSidebarLeaf: true, sidebarShown: true, viewHasInlineOutline: true }), "close-inline");

  assert.equal(planToggleOutline({ dock: "sidebar", hasSidebarLeaf: false, sidebarShown: false, viewHasInlineOutline: false }), "open-sidebar");
  assert.equal(planToggleOutline({ dock: "sidebar", hasSidebarLeaf: true, sidebarShown: false, viewHasInlineOutline: false }), "reveal-sidebar");
  assert.equal(planToggleOutline({ dock: "sidebar", hasSidebarLeaf: true, sidebarShown: true, viewHasInlineOutline: false }), "close-sidebar");
  assert.equal(planToggleOutline({ dock: "sidebar", hasSidebarLeaf: true, sidebarShown: true, viewHasInlineOutline: true }), "close-sidebar");
});

test("shouldClearOutlineOpenOnSidebarClose 只在用户关闭最后一个侧栏页时清掉 outlineOpen", () => {
  assert.equal(shouldClearOutlineOpenOnSidebarClose({ unloading: false, movingDock: false, remainingSidebarLeaves: 0, outlineOpen: true }), true);
  assert.equal(shouldClearOutlineOpenOnSidebarClose({ unloading: true, movingDock: false, remainingSidebarLeaves: 0, outlineOpen: true }), false);
  assert.equal(shouldClearOutlineOpenOnSidebarClose({ unloading: false, movingDock: true, remainingSidebarLeaves: 0, outlineOpen: true }), false);
  assert.equal(shouldClearOutlineOpenOnSidebarClose({ unloading: false, movingDock: false, remainingSidebarLeaves: 1, outlineOpen: true }), false);
  assert.equal(shouldClearOutlineOpenOnSidebarClose({ unloading: false, movingDock: false, remainingSidebarLeaves: 0, outlineOpen: false }), false);
});
