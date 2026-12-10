"""第 187 轮：按 manifest.txt 把问渠电子、问渠轴承本机运行要的文件拷到 dest（保持仓库里的相对位置）。

  python services/localapps/pack.py <仓库根> <目标文件夹> [--web 轴承网页构建产物(apps/bearing/dist)]

问渠 CAD 打包、服务器实测都用它。拷完写 dest/PACKED.json（仓库提交号若能取到、文件数）。
"""

from __future__ import annotations

import json
import shutil
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent


def entries(manifest: Path) -> list[str]:
    out = []
    for line in manifest.read_text(encoding="utf-8").splitlines():
        line = line.split("#", 1)[0].strip()
        if line:
            out.append(line)
    return out


def pack(root: Path, dest: Path, web: Path | None = None) -> dict:
    root, dest = Path(root).resolve(), Path(dest)
    dest.mkdir(parents=True, exist_ok=True)
    n = 0
    missing = []
    for rel in entries(HERE / "manifest.txt"):
        src = root / rel
        dst = dest / rel
        if src.is_dir():
            if dst.exists():
                shutil.rmtree(dst)
            shutil.copytree(src, dst, ignore=shutil.ignore_patterns("__pycache__", "*.pyc", "tests", "node_modules"))
            n += sum(1 for p in dst.rglob("*") if p.is_file())
        elif src.is_file():
            dst.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(src, dst)
            n += 1
        else:
            missing.append(rel)
    if missing:
        raise FileNotFoundError("清单里这些文件仓库里没有：" + "、".join(missing))
    if web is not None:
        w = dest / "services" / "bearing" / "web"
        if w.exists():
            shutil.rmtree(w)
        shutil.copytree(web, w)
        n += sum(1 for p in w.rglob("*") if p.is_file())
    try:
        commit = subprocess.run(["git", "-C", str(root), "rev-parse", "HEAD"], capture_output=True, text=True,
                                check=True).stdout.strip()
    except Exception:  # noqa: BLE001
        commit = ""
    info = {"commit": commit, "files": n, "bearing_web": web is not None}
    (dest / "PACKED.json").write_text(json.dumps(info, ensure_ascii=False, indent=1), encoding="utf-8")
    return info


if __name__ == "__main__":
    args = sys.argv[1:]
    web = None
    if "--web" in args:
        i = args.index("--web")
        web = Path(args[i + 1])
        args = args[:i] + args[i + 2:]
    print(json.dumps(pack(Path(args[0]), Path(args[1]), web), ensure_ascii=False))
