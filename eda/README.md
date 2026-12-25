# 问渠电子 WenQuest Electronics（`eda/`）——只读拷贝

源头在 https://github.com/eddiezgq/wenquest-eda 。这个文件夹（除本文件外）和 `factory/designs/` 里三块板子的设计、产物，都是从那边按版本取来的；取自哪个版本、每个文件的指纹记在根目录 `eda.lock`。

- **不要在这里改。** 到 wenquest-eda 改、测、发版本，再回来 `python3 tools/eda_sync.py fetch <提交号>`。直接改了，推送检查会报红。
- 核对：`python3 tools/eda_sync.py check`。
- 归本仓库、可以直接改的：`factory/designs/drv-joint-b/fw`、`factory/designs/ctrl-ls/fw`、`factory/designs/ctrl-ls/order`、`factory/designs/wq-encif`、`factory/designs/tools/ctrl_ls_sim.py`。
- 怎么用、格式说明、测试：看 wenquest-eda 的 README。
