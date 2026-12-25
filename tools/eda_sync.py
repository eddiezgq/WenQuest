#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""问渠电子的只读拷贝（第 207 轮；eddiezgq/wenquest-eda 的 ADR-0008）。

引擎、元器件、三块真板子的源头在 https://github.com/eddiezgq/wenquest-eda ；这里按版本号取一份，放在原来的路径，
线上三处服务和问渠 CAD 安装包照旧按这些路径取文件。根目录 eda.lock 记着取自哪个版本、每个文件的指纹。

    python3 tools/eda_sync.py check              # 核对：谁在这边直接改了、多了、少了，就报出来（CI 每次跑）
    python3 tools/eda_sync.py fetch <提交号>     # 换到那边 main 上的某个提交（要联网）
    python3 tools/eda_sync.py fetch <提交号> --from ../wenquest-eda     # 从本机的克隆里取

要改这些文件：到 wenquest-eda 改、发版本，再来这里 fetch。固件 fw/、下单文件 order/ 归本仓库，不在拷贝里。"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import shutil
import subprocess
import sys
import tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LOCK = os.path.join(ROOT, "eda.lock")
URL = "https://github.com/eddiezgq/wenquest-eda"
BOARDS = ("drv-joint", "drv-joint-b", "ctrl-ls")
# 那边的文件夹或文件 → 这边的路径
COPY = {
    "wqeda": "eda/wqeda",
    "parts": "eda/parts",
    "examples": "eda/examples",
    "kicad-plugin": "eda/kicad-plugin",
    "pyproject.toml": "eda/pyproject.toml",
    **{"designs/" + b: "factory/designs/" + b for b in BOARDS},
    # 只取读设计描述的三个脚本（固件测试、数字工厂测试要用）；导出板子的脚本留在那边，那边锁着 KiCad 9
    **{"designs/tools/" + f: "factory/designs/tools/" + f for f in ("drv_joint.py", "drv_joint_b.py", "ctrl_ls.py")},
}
# 拷贝的文件夹里归本仓库管的，不动、不查
OURS = {"factory/designs/drv-joint-b/fw", "factory/designs/ctrl-ls/fw", "factory/designs/ctrl-ls/order"}
# 两边文件夹层次不同，这几处路径取的时候改写（改写后的内容记指纹）
REWRITE = [
    ("eda/examples/", "variant.yaml", "base: ../../designs/", "base: ../../../factory/designs/"),
    (
        "factory/designs/tools/",
        ".py",
        "sys.path.insert(0, os.path.dirname(_DESIGNS))",
        'sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(_DESIGNS)), "eda"))',
    ),
]


def _git(*a, cwd=ROOT):
    return subprocess.run(["git", "-c", "core.quotepath=off", *a], cwd=cwd, check=True, capture_output=True).stdout.decode()


def _ours(path):
    return any(path == o or path.startswith(o + "/") for o in OURS)


def _sha(path):
    with open(path, "rb") as f:
        return hashlib.sha256(f.read()).hexdigest()


def _here(managed):
    """拷贝范围里现在有哪些文件：git 管着的，加上还没提交的新文件（忽略规则挡掉的不算）"""
    out = _git("ls-files", "-z", "--cached", "--others", "--exclude-standard", "--", *managed)
    return {p for p in out.split("\0") if p and not _ours(p) and os.path.exists(os.path.join(ROOT, p))}


def check():
    with open(LOCK, encoding="utf-8") as f:
        lock = json.load(f)
    want, have = lock["files"], _here(COPY.values())
    bad = ["少了 " + p for p in sorted(set(want) - have)] + ["多了 " + p for p in sorted(have - set(want))]
    bad += ["改过 " + p for p in sorted(have & set(want)) if _sha(os.path.join(ROOT, p)) != want[p]]
    if not bad:
        print("问渠电子 {}：{} 个文件都和取来时一样".format(lock["version"], len(want)))
        return 0
    print("问渠电子的只读拷贝被改动了（{} 处）：".format(len(bad)))
    print("\n".join(bad[:40]))
    print("这些文件的源头在 {}：到那边改、合并到 main，再跑 python3 tools/eda_sync.py fetch <提交号>".format(URL))
    return 1


def fetch(ref, source=None):
    with tempfile.TemporaryDirectory() as t:
        src = os.path.join(t, "src")
        os.makedirs(src)
        _git("init", "-q", cwd=src)
        _git("fetch", "-q", "--depth", "1", "file://" + os.path.abspath(source) if source else URL, ref, cwd=src)
        _git("checkout", "-q", "FETCH_HEAD", cwd=src)
        commit = _git("rev-parse", "HEAD", cwd=src).strip()
        with open(os.path.join(src, "wqeda", "VERSION"), encoding="utf-8") as f:
            version = f.read().strip()
        listed = [p for p in _git("ls-files", "-z", cwd=src).split("\0") if p]
        plan = {}
        for a, b in COPY.items():
            hit = {p: b + p[len(a) :] for p in listed if p == a or p.startswith(a + "/")}
            if not hit:
                raise SystemExit("{} 里没有 {}，没有动任何文件".format(version, a))
            plan.update({p: q for p, q in hit.items() if not _ours(q)})
        for p in _here(COPY.values()) - set(plan.values()):
            os.remove(os.path.join(ROOT, p))
        files = {}
        for p, q in sorted(plan.items(), key=lambda x: x[1]):
            dst = os.path.join(ROOT, q)
            os.makedirs(os.path.dirname(dst), exist_ok=True)
            shutil.copy(os.path.join(src, p), dst)
            for folder, end, old, new in REWRITE:
                if q.startswith(folder) and q.endswith(end):
                    with open(dst, encoding="utf-8") as f:
                        s = f.read()
                    if old in s:
                        with open(dst, "w", encoding="utf-8", newline="") as f:
                            f.write(s.replace(old, new))
            files[q] = _sha(dst)
    with open(LOCK, "w", encoding="utf-8") as f:
        json.dump(
            {"source": URL, "version": version, "commit": commit, "files": files}, f, ensure_ascii=False, indent=1
        )
        f.write("\n")
    print("已取 {}（{}），{} 个文件".format(version, commit[:12], len(files)))
    return 0


def main(argv=None):
    ap = argparse.ArgumentParser(description="问渠电子的只读拷贝")
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("check")
    f = sub.add_parser("fetch")
    f.add_argument("ref", help="wenquest-eda 的提交号（40 位）或分支、标签")
    f.add_argument("--from", dest="source")
    a = ap.parse_args(argv)
    return check() if a.cmd == "check" else fetch(a.ref, a.source)


if __name__ == "__main__":
    sys.exit(main())
