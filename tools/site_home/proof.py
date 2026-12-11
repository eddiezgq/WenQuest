"""第 189 轮：首页“实测”卡片的数字，从各仓库的对标表和结果文件读出来，写 site/data/proof.json（不手写）。

    python3 tools/site_home/proof.py --cad ../wenquest-cad --parts ../freecad-ai-parts --mbd ../mbd-ai-textbook

读各仓库 origin/main 上的文件（git show），每个数记下来源文件与提交号；读不到的卡片不出（不编）。
首页构建（build.py）只读 proof.json，不联网、不读别的仓库。
"""
from __future__ import annotations

import argparse
import collections
import datetime as dt
import json
import re
import subprocess
import urllib.parse
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "site" / "data" / "proof.json"


def show(repo: Path, path: str) -> tuple[str, str]:
    sha = subprocess.run(["git", "-C", str(repo), "rev-parse", "--short", "origin/main"], capture_output=True,
                         text=True, check=True).stdout.strip()
    txt = subprocess.run(["git", "-C", str(repo), "show", f"origin/main:{path}"], capture_output=True, text=True,
                         check=True).stdout
    return txt, sha


def table_status(md: str) -> collections.Counter:
    """对标表：第一列是“1.2”这样的行号，第三列是状态（有 / 半 / 无 / 文件……）。"""
    c = collections.Counter()
    for line in md.splitlines():
        if not line.startswith("|"):
            continue
        cells = [x.strip() for x in line.strip().strip("|").split("|")]
        if len(cells) >= 3 and re.fullmatch(r"\d+\.\d+", cells[0]):
            st = cells[2]
            c["有" if st.startswith("有") else st] += 1
    return c


def cards(a) -> list[dict]:
    out = []
    repo_url = "https://github.com/eddiezgq/{}/blob/main/{}"  # 中文文件名在 cards() 里转码

    md, sha = show(a.cad, "docs/对标-SolidWorks.md")
    c = table_status(md)
    n = sum(v for k, v in c.items() if k != "—")
    if c["有"]:
        out.append({"key": "sw", "big": f"{c['有']} / {n}",
                    "zh": f"对标 SolidWorks 2026：{n} 项里 {c['有']} 项“有”、{c['半']} 项“半”、{c['无']} 项“无”，逐项装上安装包实测。",
                    "en": f"Benchmarked against SolidWorks 2026: of {n} features, {c['有']} have, {c['半']} partial, {c['无']} missing — each tested on an installed build.",
                    "src": repo_url.format("wenquest-cad", "docs/对标-SolidWorks.md"), "sha": sha})

    md, sha = show(a.cad, "docs/对标-Adams.md")
    c = table_status(md)
    n = sum(c.values())
    if c["有"]:
        out.append({"key": "adams", "big": f"{c['有']} / {n}",
                    "zh": f"多体动力学对标 Adams：{n} 项里 {c['有']} 项“有”，结果在服务器上与手算逐项核对。",
                    "en": f"Multibody dynamics benchmarked against Adams: {c['有']} of {n} features, each result checked against hand calculation on a server.",
                    "src": repo_url.format("wenquest-cad", "docs/对标-Adams.md"), "sha": sha})

    js, sha = show(a.mbd, "results/ch42/ex42_3_arm.json")
    rows = json.loads(js)["values"]["rows"]
    r = next((x for x in rows if x.get("item_txt", "").startswith("j2 扭转")), None)
    if r:
        out.append({"key": "mbd", "big": f"{r['rel'] * 100:.2f}%",
                    "zh": f"六轴协作臂肩关节扭转：问渠算 {r['wq']}′，另用独立实现的公式复算 {r['book']:.3f}′，相差 {r['rel'] * 100:.2f}%。",
                    "en": f"Six-axis cobot shoulder twist: WenQuest {r['wq']}′, recomputed with an independent implementation {r['book']:.3f}′ — {r['rel'] * 100:.2f}% apart.",
                    "src": None, "sha": sha})

    md, sha = show(a.parts, "examples/robots/sewing-loader-xyz/out/report.md")
    m = next((re.search(r"= ([\d.]+) mm，要求 ±([\d.]+) mm", ln) for ln in md.splitlines() if "变形 不通过" in ln), None)
    if m:
        out.append({"key": "gate", "big": f"{m.group(1)} mm",
                    "zh": f"AI 推荐的悬臂龙门被程序判不通过：放料误差 {m.group(1)} mm，要求 ±{m.group(2)} mm。AI 起草，程序把关。",
                    "en": f"The cantilever gantry the AI proposed was rejected by code: placement error {m.group(1)} mm against ±{m.group(2)} mm. AI drafts; code checks.",
                    "src": repo_url.format("freecad-ai-parts", "examples/robots/sewing-loader-xyz/out/report.md"), "sha": sha})
    for c in out:
        if c.get("src"):
            c["src"] = urllib.parse.quote(c["src"], safe=":/%")
    return out


def main():
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--cad", type=Path, required=True)
    ap.add_argument("--parts", type=Path, required=True)
    ap.add_argument("--mbd", type=Path, required=True)
    a = ap.parse_args()
    data = {"_note": "由 tools/site_home/proof.py 生成，不要手改。", "asof": dt.datetime.now(dt.UTC).date().isoformat(), "cards": cards(a)}
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    for c in data["cards"]:
        print(c["key"], c["big"], "|", c["zh"])


if __name__ == "__main__":
    main()
