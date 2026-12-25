"""List the existing web labs (textbook/<book>/chNN/lab/labN_M.js) with their titles -> labs/registry/existing.yaml."""
import pathlib, re, yaml
ROOT = pathlib.Path(__file__).resolve().parents[2]
TITLE = re.compile(r'title:\s*\[\s*"((?:[^"\\]|\\.)*)"\s*,\s*"((?:[^"\\]|\\.)*)"')
rows = []
for js in sorted((ROOT / "textbook").glob("*/ch*/lab/lab*.js")):
    book = js.parts[-4]
    code = js.read_text(encoding="utf-8")
    m = TITLE.search(code)
    no = js.stem[3:]
    rows.append({"id": f"{book}/{no}", "book": book, "file": str(js.relative_to(ROOT)),
                 "title": m.group(1) if m else "", "title_en": m.group(2) if m else "",
                 "guide": js.with_suffix(".yaml").exists(), "threed": "view: \"3d\"" in code or "view:'3d'" in code or "mjcf(" in code})
pathlib.Path(__file__).with_name("existing.yaml").write_text(
    "# 现有网页实验清单（inventory.py 生成，不手改）\n" + yaml.safe_dump(rows, allow_unicode=True, sort_keys=False, width=200))
print(len(rows), {b: sum(r["book"] == b for r in rows) for b in sorted({r["book"] for r in rows})}, sum(not r["title"] for r in rows), "untitled")
