# 竖排工具栏回归

`t_sideinset.py` 复用仓库外的脑图 e2e 公共模块。将此文件放进共用套件目录后，用原有 `vm.sh` 在虚拟机内运行；不调整窗口大小。这里只保存测试源码，便于和修复一起审阅。

```sh
patch -d ~/data/obsidian-projects/gogoga/e2e/mindmap -p1 < scripts/e2e/notespanel-scroll.patch
cp scripts/e2e/t_sideinset.py ~/data/obsidian-projects/gogoga/e2e/mindmap/t_sideinset.py
cp scripts/e2e/t_toolbar_related.py ~/data/obsidian-projects/gogoga/e2e/mindmap/t_toolbar_related.py
FROM="$PWD" ~/data/obsidian-projects/gogoga/e2e/vm/vm.sh mindmap t_toolbar_related
```

覆盖 1024×800、100% 缩放下的左右侧工具栏、宽状态栏、左右及上下分屏、动态增减按钮、真实滚轮、滚动到底后收起和展开，以及空间够用时保持原间距居中。宽状态栏通过临时样式模拟，结束时移除；窗口尺寸和缩放只读不写。截图和诊断保存在 `vm.sh` 结尾 `kept` 指定的 runs 目录。

`notespanel-scroll.patch` 保留原有外框不重叠检查，并将按钮逐个滚进可见区后检查完整可见、中心命中该按钮。原先按未滚动坐标检查所有按钮，会把滚动区外的按钮报成被画布遮住。补丁同时在这个组开始和结束时分别记录库名、窗口尺寸与缩放。

新增首屏检查在任何逐个滚动检查之前运行：左面板 260 宽、默认按钮、左右工具栏，必须在 scrollTop=0 时全部完整可见并命中，保留至少 28×28 点击区，再真实点击收起和展开。`407b73e` 上右侧两项失败，收紧留白后的版本应全部通过；更矮窗格与更多按钮仍保留滚动检查。

`t_toolbar_related` 使用默认 6 路准备同步构建，但只占一条外层线路，内部在 mm-test-2 依次跑 t_notespanel、t_toolbarhide、t_toolbardrag、t_tbconflict、t_inset、t_tbinset、t_barwhen，再在 mm-test-5 跑 t_sideinset。仅传这个包装组，不另加并发组，以免其他线路也使用相同目标库。每个内部组的标签以 DIAG 保留，kept 中包含 8 份 RESULT；外层汇总的组数是 1。两个目标组仍各自核对实际窗口及缩放，包装组不改变窗口。

只补跑这一组、且已确认 `mm-test-2` 窗口为 1024×800 时，可把 `t_notespanel_mm2.py` 同样复制到共用套件目录，再运行 `vm.sh mindmap t_notespanel_mm2`。它通过原有 `runset.sh` 在该库做准备、执行 `t_notespanel`、收尾；不修改窗口或缩放。
