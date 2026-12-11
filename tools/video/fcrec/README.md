# 问渠 CAD 培训课程录屏（fcrec）

真软件录屏：云端 Linux 上的 FreeCAD 1.1.4（官方 AppImage 解开）+ 问渠 CAD 品牌（`wenquest-cad/branding.xml` 拷到 `usr/bin/`）+ AI 工作台（freecad-ai-parts 固定提交，`--standalone` 装进 `~/.local/share/WenQuest CAD/v1-1/Mod`），界面中文。Xvfb 1600×900，ffmpeg x11grab 25 帧实录；剧本里按时间表操作，鼠标平滑移动，点击处事后叠黄圈（`rings.py`）。

```bash
export WQ_REC=/某个工作目录 FC=/解开的/squashfs-root WQLS_TE=/整机STEP目录
Xvfb :77 -screen 0 1600x900x24 &
$FC/usr/bin/freecadcmd build_model.py              # 110 个 STEP + 机壳 STL → model/WQ-LS.FCStd（按八个部件分组）
HOME=$WQ_REC/home DISPLAY=:77 $FC/AppRun color.py  # 上色、机壳半透明
./rec.sh l01.py 输出.mp4                            # 第 1 课试录
```
- 第一次启动要先在 `$WQ_REC/home/.config/WenQuest CAD/v1-1/user.cfg` 里把 `Language` 设成 `Chinese (Simplified)`，并关掉“首次启动设置”（`Mod/Start` 的 `FirstStart2024=0`）。
- 只差 27 个内核补丁（补丁不改界面）；“检查几何”“展开面”两处结果不同，不录屏（细则 D-5）。

## 第二版录屏（2026-12，问渠命令区）

用本机编好的问渠 CAD（conda FreeCAD 1.1 + 内核补丁库 + wenquest-cad 的界面层 + 钣金 / 紧固件插件），不用官方 AppImage：

```bash
export WQ_REC=/某个工作目录 FC=wq FCOV=…/fcov WQCAD_MOD=…/wenquest-cad/mod WQ_ADDONS=…/addons-pinned WQPY=…/envs/fc/bin/python DISPLAY=:77
# 整机零件：tools/wqls/cad 的 mech、hook、motor、housing（直接 -c exec），feed、oil、ctrl（要 __file__）各跑一遍，WQ_OUT 指同一个目录 → WQLS_TE
freecadcmd build_model.py      # 95 个零件、七组，放进一个装配（打开时命令区是装配体的页）
python wqlaunch.py color.py；freecadcmd model_en.py
./rec.sh l01a.py 输出.mp4       # WQ_LANG=en 录英文
```
- 剧本里点命令用 `yield from d.rb("命令名")`（先点页签、再点按钮；组里的命令点 ▾ 再点菜单项），翻页用 `d.rb_tab("页键")`。
- 读文件这类干等用 `d.skip(True/False)` 剪掉。
- 界面语言名是 `Chinese (Simplified)`（带括号），写错 FreeCAD 本身不切中文。
