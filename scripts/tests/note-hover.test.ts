import assert from "node:assert/strict";
import test from "node:test";
import {
  BLOCKING_OVERLAY_SELECTOR,
  NOTE_HOVER_CLOSE_DELAY,
  NOTE_HOVER_OPEN_DELAY,
  NoteHoverController,
  type NoteHoverPopoverState,
} from "../../src/note-hover-core";

function createHarness() {
  let now = 0;
  let nextId = 1;
  const timers = new Map<number, { at: number; fn: () => void }>();

  const state = {
    enabled: true,
    busy: false,
    blocked: false,
    previewable: new Set(["a", "b"]),
    popover: null as NoteHoverPopoverState | null,
    events: [] as string[],
  };

  const ctrl = new NoteHoverController({
    isEnabled: () => state.enabled,
    isCanvasBusy: () => state.busy,
    canPreviewNode: (id) => state.previewable.has(id),
    getPopover: () => state.popover,
    isCloseBlocked: () => state.blocked,
    openHover: (id) => {
      state.events.push(`open:${id}`);
      if (state.popover) {
        state.events.push(`close:${state.popover.nodeId}`);
        state.popover = null;
        ctrl.onPopoverClosed();
      }
      state.popover = { nodeId: id, mode: "hover", editing: false };
    },
    closeHover: () => {
      if (!state.popover) return;
      state.events.push(`close:${state.popover.nodeId}`);
      state.popover = null;
      ctrl.onPopoverClosed();
    },
    promoteToClick: () => {
      if (!state.popover) return;
      state.events.push(`promote:${state.popover.nodeId}`);
      state.popover = { ...state.popover, mode: "click" };
    },
    setTimer: (fn, ms) => {
      const id = nextId++;
      timers.set(id, { at: now + ms, fn });
      return id;
    },
    clearTimer: (id) => {
      timers.delete(id);
    },
  });

  const advance = (ms: number) => {
    const target = now + ms;
    while (true) {
      let earliestId: number | null = null;
      let earliestAt = Infinity;
      for (const [id, t] of timers) {
        if (t.at <= target && t.at < earliestAt) {
          earliestAt = t.at;
          earliestId = id;
        }
      }
      if (earliestId === null) break;
      const entry = timers.get(earliestId)!;
      timers.delete(earliestId);
      now = entry.at;
      entry.fn();
    }
    now = target;
  };

  return { state, ctrl, advance, pendingTimers: () => timers.size };
}

test("开关关闭时悬停不弹窗", () => {
  const h = createHarness();
  h.state.enabled = false;
  h.ctrl.onIconEnter("a", "mouse", 0);
  h.advance(500);
  assert.equal(h.state.popover, null);
  assert.deepEqual(h.state.events, []);
  assert.equal(h.pendingTimers(), 0);
});

test("触屏、触控笔和按住鼠标键不触发悬停", () => {
  const h = createHarness();
  h.ctrl.onIconEnter("a", "touch", 0);
  h.ctrl.onIconEnter("a", "pen", 0);
  h.ctrl.onIconEnter("a", "mouse", 1);
  h.advance(500);
  assert.equal(h.state.popover, null);
  assert.equal(h.pendingTimers(), 0);
});

test("快速划过取消定时器不闪窗，停够延迟才打开", () => {
  const h = createHarness();
  h.ctrl.onIconEnter("a", "mouse", 0);
  assert.equal(h.ctrl.hasPendingOpen(), true);
  h.advance(NOTE_HOVER_OPEN_DELAY - 40);
  h.ctrl.onIconLeave("a", "mouse");
  assert.equal(h.ctrl.hasPendingOpen(), false);
  h.advance(500);
  assert.equal(h.state.popover, null);

  h.ctrl.onIconEnter("a", "mouse", 0);
  h.advance(NOTE_HOVER_OPEN_DELAY - 1);
  assert.equal(h.state.popover, null);
  h.advance(1);
  assert.deepEqual(h.state.popover, { nodeId: "a", mode: "hover", editing: false });
});

test("图标移入弹窗保持打开，移回图标也保持打开，离开后经缓冲期关闭", () => {
  const h = createHarness();
  h.ctrl.onIconEnter("a", "mouse", 0);
  h.advance(NOTE_HOVER_OPEN_DELAY);

  // 图标 -> 弹窗（缓冲期内进入）
  h.ctrl.onIconLeave("a", "mouse");
  h.advance(NOTE_HOVER_CLOSE_DELAY - 50);
  h.ctrl.onPopoverEnter("mouse");
  h.advance(500);
  assert.deepEqual(h.state.popover, { nodeId: "a", mode: "hover", editing: false });

  // 弹窗 -> 图标（缓冲期内回来）
  h.ctrl.onPopoverLeave("mouse");
  h.advance(NOTE_HOVER_CLOSE_DELAY - 50);
  h.ctrl.onIconEnter("a", "mouse", 0);
  h.advance(500);
  assert.deepEqual(h.state.popover, { nodeId: "a", mode: "hover", editing: false });

  // 彻底离开图标
  h.ctrl.onIconLeave("a", "mouse");
  h.advance(NOTE_HOVER_CLOSE_DELAY - 1);
  assert.notEqual(h.state.popover, null);
  h.advance(1);
  assert.equal(h.state.popover, null);
});

test("悬停打开后点击图标转为常驻，再次点击走普通关闭路径", () => {
  const h = createHarness();
  h.ctrl.onIconEnter("a", "mouse", 0);
  h.advance(NOTE_HOVER_OPEN_DELAY);

  assert.equal(h.ctrl.onIconClick("a"), "promoted");
  assert.deepEqual(h.state.popover, { nodeId: "a", mode: "click", editing: false });

  h.ctrl.onIconLeave("a", "mouse");
  h.advance(500);
  assert.deepEqual(h.state.popover, { nodeId: "a", mode: "click", editing: false });

  assert.equal(h.ctrl.onIconClick("a"), "normal");
});

test("弹窗内按下：promote=true 转为常驻；promote=false（拖滚动条）松手前不关、松手在外部后关闭", () => {
  const h = createHarness();
  h.ctrl.onIconEnter("a", "mouse", 0);
  h.advance(NOTE_HOVER_OPEN_DELAY);
  h.ctrl.onIconLeave("a", "mouse");
  h.ctrl.onPopoverEnter("mouse");

  h.ctrl.onPopoverPointerDown(false);
  h.ctrl.onPopoverLeave("mouse");
  h.advance(500);
  assert.deepEqual(h.state.popover, { nodeId: "a", mode: "hover", editing: false });

  h.ctrl.onPopoverPointerUp();
  h.advance(NOTE_HOVER_CLOSE_DELAY - 1);
  assert.notEqual(h.state.popover, null);
  h.advance(1);
  assert.equal(h.state.popover, null);

  // promote=true 转为常驻
  h.ctrl.onIconEnter("b", "mouse", 0);
  h.advance(NOTE_HOVER_OPEN_DELAY);
  h.ctrl.onIconLeave("b", "mouse");
  h.ctrl.onPopoverEnter("mouse");
  h.ctrl.onPopoverPointerDown(true);
  h.ctrl.onPopoverLeave("mouse");
  h.advance(500);
  assert.deepEqual(h.state.popover, { nodeId: "b", mode: "click", editing: false });
});

test("关闭阻塞时（选区/菜单/确认框等）不自动关，解除后画布移动鼠标可重新调度关闭", () => {
  const h = createHarness();
  h.ctrl.onIconEnter("a", "mouse", 0);
  h.advance(NOTE_HOVER_OPEN_DELAY);
  h.state.blocked = true;
  h.ctrl.onIconLeave("a", "mouse");
  h.advance(500);
  assert.deepEqual(h.state.popover, { nodeId: "a", mode: "hover", editing: false });

  // 仍在阻塞时不重排关闭
  h.ctrl.onCanvasPointerActivity(false, "mouse");
  h.advance(500);
  assert.notEqual(h.state.popover, null);

  // 阻塞解除后，在弹窗/图标外活动鼠标重新调度关闭
  h.state.blocked = false;
  h.ctrl.onCanvasPointerActivity(false, "mouse");
  h.advance(NOTE_HOVER_CLOSE_DELAY);
  assert.equal(h.state.popover, null);
});

test("已有点击打开弹窗或正在编辑时，悬停其他图标不抢走不关闭", () => {
  const h = createHarness();
  h.state.popover = { nodeId: "a", mode: "click", editing: false };
  h.ctrl.onIconEnter("b", "mouse", 0);
  h.advance(500);
  assert.deepEqual(h.state.popover, { nodeId: "a", mode: "click", editing: false });
  assert.deepEqual(h.state.events, []);

  h.state.popover = { nodeId: "a", mode: "hover", editing: true };
  h.ctrl.onIconEnter("b", "mouse", 0);
  h.advance(500);
  assert.deepEqual(h.state.popover, { nodeId: "a", mode: "hover", editing: true });
  h.ctrl.onIconLeave("a", "mouse");
  h.ctrl.onCanvasLeave("mouse");
  h.advance(500);
  assert.deepEqual(h.state.popover, { nodeId: "a", mode: "hover", editing: true });
});

test("从悬停 A 移到 B 满延迟后切换到 B，关掉 A 时保留 B 的悬停状态", () => {
  const h = createHarness();
  h.ctrl.onIconEnter("a", "mouse", 0);
  h.advance(NOTE_HOVER_OPEN_DELAY);
  h.ctrl.onIconLeave("a", "mouse");
  h.ctrl.onIconEnter("b", "mouse", 0);
  h.advance(NOTE_HOVER_OPEN_DELAY);
  assert.deepEqual(h.state.popover, { nodeId: "b", mode: "hover", editing: false });
  assert.deepEqual(h.state.events, ["open:a", "open:b", "close:a"]);

  // 随后移出 B，应当正常关闭 B
  h.ctrl.onIconLeave("b", "mouse");
  h.advance(NOTE_HOVER_CLOSE_DELAY);
  assert.equal(h.state.popover, null);
});

test("cancelOpen / onPopoverClosed / reset 彻底清定时器，不弹幽灵窗", () => {
  const h = createHarness();
  h.ctrl.onIconEnter("a", "mouse", 0);
  assert.equal(h.ctrl.hasPendingOpen(), true);
  h.ctrl.cancelOpen();
  assert.equal(h.ctrl.hasPendingOpen(), false);
  h.advance(500);
  assert.equal(h.state.popover, null);

  h.ctrl.onIconEnter("a", "mouse", 0);
  h.ctrl.onPopoverClosed();
  h.advance(500);
  assert.equal(h.state.popover, null);

  h.ctrl.onIconEnter("a", "mouse", 0);
  h.ctrl.reset();
  h.advance(500);
  assert.equal(h.state.popover, null);
  assert.equal(h.pendingTimers(), 0);
});

test("画布忙碌或节点卡片已展开时不触发悬停", () => {
  const h = createHarness();
  h.state.busy = true;
  h.ctrl.onIconEnter("a", "mouse", 0);
  h.advance(500);
  assert.equal(h.state.popover, null);

  h.state.busy = false;
  h.state.previewable.delete("a");
  h.ctrl.onIconEnter("a", "mouse", 0);
  h.advance(500);
  assert.equal(h.state.popover, null);

  // 打开等待期间变忙也不弹幽灵窗
  h.state.previewable.add("a");
  h.ctrl.onIconEnter("a", "mouse", 0);
  h.state.busy = true;
  h.advance(500);
  assert.equal(h.state.popover, null);
});

test("dismiss 后忽略同一图标的合成 pointerenter，离开或切到别的图标或点击后恢复", () => {
  const h = createHarness();
  h.ctrl.onIconEnter("a", "mouse", 0);
  h.advance(NOTE_HOVER_OPEN_DELAY);
  assert.notEqual(h.state.popover, null);

  const close = () => {
    h.state.popover = null;
    h.ctrl.onPopoverClosed();
  };

  h.ctrl.dismiss();
  close();
  assert.equal(h.state.popover, null);

  // 弹窗移除后浏览器在同一图标补发 pointerenter，不应重开
  h.ctrl.onIconEnter("a", "mouse", 0);
  h.advance(500);
  assert.equal(h.state.popover, null);

  // 移开再回来后恢复正常悬停
  h.ctrl.onIconLeave("a", "mouse");
  h.ctrl.onIconEnter("a", "mouse", 0);
  h.advance(NOTE_HOVER_OPEN_DELAY);
  assert.deepEqual(h.state.popover, { nodeId: "a", mode: "hover", editing: false });

  // 悬停等待期间 dismiss 后，切到另一个图标立即生效
  close();
  h.ctrl.onIconEnter("a", "mouse", 0);
  h.advance(50);
  h.ctrl.dismiss();
  h.ctrl.onIconEnter("b", "mouse", 0);
  h.advance(NOTE_HOVER_OPEN_DELAY);
  assert.deepEqual(h.state.popover, { nodeId: "b", mode: "hover", editing: false });

  // dismiss 后直接点击图标应清除抑制并走 normal 打开
  close();
  h.ctrl.onIconEnter("a", "mouse", 0);
  h.ctrl.dismiss();
  assert.equal(h.ctrl.onIconClick("a"), "normal");
});

test("BLOCKING_OVERLAY_SELECTOR 包含表格全屏层与原有浮层", () => {
  const parts = BLOCKING_OVERLAY_SELECTOR.split(",").map((s) => s.trim());
  for (const sel of [".menu", ".mm-menu", ".modal-container", ".popover.hover-popover", ".ggt-fs-layer"]) {
    assert.ok(parts.includes(sel), `缺少选择器: ${sel}`);
  }
});
