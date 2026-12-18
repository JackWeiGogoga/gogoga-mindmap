# 竖排工具栏回归

`t_sideinset.py` 复用仓库外的脑图 e2e 公共模块。将此文件放进共用套件目录后，用原有 `vm.sh` 在虚拟机内运行；不调整窗口大小。这里只保存测试源码，便于和修复一起审阅。

```sh
patch -d ~/data/obsidian-projects/gogoga/e2e/mindmap -p1 < scripts/e2e/notespanel-scroll.patch
cp scripts/e2e/t_sideinset.py ~/data/obsidian-projects/gogoga/e2e/mindmap/t_sideinset.py
FROM="$PWD" ~/data/obsidian-projects/gogoga/e2e/vm/vm.sh mindmap smoke t_notespanel t_sideinset t_inset t_tbinset t_toolbarhide t_toolbardrag t_tbconflict t_searchbar
```

覆盖 1024×800、100% 缩放下的左右侧工具栏、宽状态栏、左右及上下分屏、动态增减按钮、真实滚轮、滚动到底后收起和展开，以及空间够用时保持居中。宽状态栏通过临时样式模拟，结束时移除；窗口尺寸和缩放只读不写。截图和诊断保存在 `vm.sh` 结尾 `kept` 指定的 runs 目录。

`notespanel-scroll.patch` 保留原有外框不重叠检查，并将按钮逐个滚进可见区后检查完整可见、中心命中该按钮。原先按未滚动坐标检查所有按钮，会把滚动区外的按钮报成被画布遮住。补丁同时在这个组开始和结束时分别记录库名、窗口尺寸与缩放。

只补跑这一组、且已确认 `mm-test-2` 窗口为 1024×800 时，可把 `t_notespanel_mm2.py` 同样复制到共用套件目录，再运行 `vm.sh mindmap t_notespanel_mm2`。它通过原有 `runset.sh` 在该库做准备、执行 `t_notespanel`、收尾；不修改窗口或缩放。
