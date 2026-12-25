# 问渠图书馆 · 个人版（WenQuest Library, personal edition）

一个搜索框，同时搜合法的免费书库和自己的文件。方案：`docs/方案/问渠图书馆方案.md`；
细则：`docs/实施细则/第180轮_2026-11-24_问渠图书馆个人版收割与统一检索.md`。

## 用法（开发时）

```bash
pip install -r booklib/requirements-dev.txt
cd booklib
python -m wqbooks model                       # 下载按意思检索的模型（约 130 MB）
python -m wqbooks harvest openstax            # 收一个书库；all = 全部能收的
python -m wqbooks import ~/Documents/books    # 导入自己的文件或文件夹
python -m wqbooks serve                       # 打开 http://127.0.0.1:8765/
python -m pytest -q tests                     # 测试不联网
```

数据默认放 `~/wenquest-library/`（环境变量 `WQBOOKS_HOME` 可改），不进仓库。
只接 `library/sources.yaml` 里登记并核过条款的书库；不接盗版书库。

附带的阅读器库：pdf.js 4.10.38（Apache-2.0）、epub.js 0.3.93（BSD-2）、JSZip 3.10.1（MIT），许可证在 `wqbooks/static/vendor/`。
