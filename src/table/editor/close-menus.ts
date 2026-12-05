/**
 * 表格里拦住了往外冒的 pointerdown / mousedown（不然编辑器、Obsidian 自己的表格逻辑会收到），
 * Obsidian 的菜单靠 document 上的 mousedown 判断「点了外面」，就收不到：开着菜单点表格，菜单一直不关（B 站反馈 2026-12-05，
 * gogoga Image 同样的问题）。在捕获阶段替它补一次：页面上开着菜单，就在 body 上发一个 mousedown（点在菜单外面），菜单自己关掉
 */
export function closeMenus(e: PointerEvent): void {
  const doc = (e.target as Node | null)?.ownerDocument;
  if (!doc?.body.querySelector(".menu")) return;
  doc.body.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, view: doc.defaultView, clientX: e.clientX, clientY: e.clientY, button: e.button }));
}
