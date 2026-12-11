"""第 187 轮：在本机起问渠电子 / 问渠轴承 / 问渠凸轮 / 本机网关的服务（只听 127.0.0.1）。

  python serve.py gw|eda|bearing|cam --port N

根目录是本文件往上两层（仓库根，或问渠 CAD 安装包里的 WenQuestApps）。电子、轴承服务的网关地址、口令由调用方
用环境变量 WQ_GATEWAY_URL、WQ_LOCAL_AUTH 给（问渠 CAD 的 localapps.py 起服务时设好）。
"""

from __future__ import annotations

import os
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent


def load(kind: str):
    if kind == "gw":
        sys.path.insert(0, str(HERE))
        os.environ["WQ_LOCALGW_AUTOSTART"] = "0"
        import localgw

        return localgw.create_app()
    if kind == "eda":
        os.environ.setdefault("EDA_REPO", str(ROOT))
        os.environ.setdefault("EDA_WEB_DIR", str(ROOT / "services" / "eda" / "web"))
        sys.path.insert(0, str(ROOT / "services" / "eda"))
    elif kind == "cam":
        os.environ.setdefault("CAM_WEB_DIR", str(ROOT / "services" / "cam" / "web"))
        sys.path.insert(0, str(ROOT / "services" / "cam"))
    elif kind == "bearing":
        os.environ.setdefault("BEARING_WEB_DIR", str(ROOT / "services" / "bearing" / "web"))
        sys.path.insert(0, str(ROOT / "services" / "bearing"))
    else:
        raise SystemExit("kind: gw | eda | bearing | cam")
    import app

    return app.app


def main(argv):
    kind = argv[0]
    port = int(argv[argv.index("--port") + 1]) if "--port" in argv else 0
    import uvicorn

    uvicorn.run(load(kind), host="127.0.0.1", port=port, log_level="warning")


if __name__ == "__main__":
    main(sys.argv[1:])
