import assert from "node:assert/strict";
import test from "node:test";
import {
  chooseOutlineTipPlacement,
  normalizeOutlineDock,
  planToggleOutline,
  resolveSidebarTarget,
  shouldClearOutlineOpenOnSidebarClose,
  shouldRevealOutlineTarget,
} from "../../src/outline-dock";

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

test("chooseOutlineTipPlacement 按左右与上下可用空间动态选择提示框位置", () => {
  const vp = { width: 1440, height: 900 };

  // 普通右侧边栏：左边空间充足
  assert.equal(
    chooseOutlineTipPlacement({ rect: { left: 1120, right: 1420, top: 100, bottom: 126, width: 300 }, viewport: vp, preferredSide: null }),
    "left",
  );
  // 普通左侧边栏：右边空间充足
  assert.equal(
    chooseOutlineTipPlacement({ rect: { left: 20, right: 320, top: 100, bottom: 126, width: 300 }, viewport: vp, preferredSide: null }),
    "right",
  );

  // 拉宽的右侧边栏（左右均不足）：靠上/靠中 -> bottom，靠底 -> top
  assert.equal(
    chooseOutlineTipPlacement({ rect: { left: 180, right: 1420, top: 120, bottom: 146, width: 1240 }, viewport: vp, preferredSide: null }),
    "bottom",
  );
  assert.equal(
    chooseOutlineTipPlacement({ rect: { left: 180, right: 1420, top: 820, bottom: 846, width: 1240 }, viewport: vp, preferredSide: null }),
    "top",
  );

  // 拉宽的左侧边栏（左右均不足）：靠上 -> bottom，靠底 -> top
  assert.equal(
    chooseOutlineTipPlacement({ rect: { left: 20, right: 1260, top: 200, bottom: 226, width: 1240 }, viewport: vp, preferredSide: null }),
    "bottom",
  );
  assert.equal(
    chooseOutlineTipPlacement({ rect: { left: 20, right: 1260, top: 810, bottom: 836, width: 1240 }, viewport: vp, preferredSide: null }),
    "top",
  );

  // 占满主编辑区：靠上 -> bottom，靠底 -> top
  assert.equal(
    chooseOutlineTipPlacement({ rect: { left: 40, right: 1400, top: 90, bottom: 116, width: 1360 }, viewport: vp, preferredSide: null }),
    "bottom",
  );
  assert.equal(
    chooseOutlineTipPlacement({ rect: { left: 40, right: 1400, top: 830, bottom: 856, width: 1360 }, viewport: vp, preferredSide: null }),
    "top",
  );

  // 视图内停靠：期望侧充足用期望侧，期望侧不足切到另一侧，两侧都不足改用 bottom/top
  assert.equal(
    chooseOutlineTipPlacement({ rect: { left: 20, right: 280, top: 120, bottom: 146, width: 260 }, viewport: vp, preferredSide: "right" }),
    "right",
  );
  assert.equal(
    chooseOutlineTipPlacement({ rect: { left: 1140, right: 1400, top: 120, bottom: 146, width: 260 }, viewport: vp, preferredSide: "left" }),
    "left",
  );
  assert.equal(
    chooseOutlineTipPlacement({ rect: { left: 500, right: 760, top: 120, bottom: 146, width: 260 }, viewport: { width: 800, height: 900 }, preferredSide: "right" }),
    "left",
  );
  assert.equal(
    chooseOutlineTipPlacement({ rect: { left: 100, right: 700, top: 120, bottom: 146, width: 600 }, viewport: { width: 800, height: 600 }, preferredSide: "left" }),
    "bottom",
  );
  assert.equal(
    chooseOutlineTipPlacement({ rect: { left: 100, right: 700, top: 520, bottom: 546, width: 600 }, viewport: { width: 800, height: 600 }, preferredSide: "right" }),
    "top",
  );

  // 零宽度回退
  assert.equal(
    chooseOutlineTipPlacement({ rect: { left: 0, right: 0, top: 0, bottom: 0, width: 0 }, viewport: vp, preferredSide: null }),
    "left",
  );
  assert.equal(
    chooseOutlineTipPlacement({ rect: { left: 0, right: 0, top: 0, bottom: 0, width: 0 }, viewport: vp, preferredSide: "right" }),
    "right",
  );
  // 零高度视口回退 bottom
  assert.equal(
    chooseOutlineTipPlacement({ rect: { left: 40, right: 1400, top: 90, bottom: 116, width: 1360 }, viewport: { width: 1440, height: 0 }, preferredSide: null }),
    "bottom",
  );
});

test("shouldRevealOutlineTarget 覆盖全部 8 种组合", () => {
  // 目标脑图已可见：无论停靠位置和原因都不切换
  assert.equal(shouldRevealOutlineTarget({ targetShown: true, inMainArea: false, reason: "locate" }), false);
  assert.equal(shouldRevealOutlineTarget({ targetShown: true, inMainArea: false, reason: "open-note" }), false);
  assert.equal(shouldRevealOutlineTarget({ targetShown: true, inMainArea: true, reason: "locate" }), false);
  assert.equal(shouldRevealOutlineTarget({ targetShown: true, inMainArea: true, reason: "open-note" }), false);

  // 目标脑图不可见：打开备注总是切回；普通定位在主编辑区留在大纲内、在侧边栏仍切回脑图
  assert.equal(shouldRevealOutlineTarget({ targetShown: false, inMainArea: false, reason: "locate" }), true);
  assert.equal(shouldRevealOutlineTarget({ targetShown: false, inMainArea: false, reason: "open-note" }), true);
  assert.equal(shouldRevealOutlineTarget({ targetShown: false, inMainArea: true, reason: "locate" }), false);
  assert.equal(shouldRevealOutlineTarget({ targetShown: false, inMainArea: true, reason: "open-note" }), true);
});
