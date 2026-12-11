"""本机网关（第 187 轮）：问渠电子、问渠轴承在问渠 CAD 里本机运行时，代替学习平台网关的那几条接口（问渠凸轮同样）。

服务器版的电子、轴承服务把 AI 起草、云端项目转给学习平台的网关（登录、开通、限次、记录都在网关）。本机版没有学习平台：
这里起一个只听 127.0.0.1 的小网关，**直接用网关自己的代码**（gateway/app 里的 eda_ai、bearing_ai、bearing_projects、cam_ai、cam_projects：
同一套提示词、同一套字段校验、同一种项目库），只是把“谁登录了”换成本机这一个人：

- 电子、轴承服务用环境变量 WQ_LOCAL_AUTH 里的口令当 Bearer 转过来；口令对上就是本机用户（user_id 1、单位“本机”）。
- 模型：环境变量 ANTHROPIC_API_KEY（Claude）或 DEEPSEEK_API_KEY（DeepSeek），和问渠 AI 工作台一样只从环境变量读；
  都没有时 AI 起草报“没有配置 AI 模型”，别的功能照常。WQ_LOCAL_AI=fake 给测试用（不联网的假模型）。
- 数据（项目库、AI 记录）放在 WQ_LOCAL_DATA 指的文件夹（问渠 CAD 里是 文档\\问渠轴承），不往服务器存。
"""

from __future__ import annotations

import getpass
import os
import sys
from pathlib import Path
from types import SimpleNamespace

HERE = Path(__file__).resolve().parent
GATEWAY_DIR = Path(os.environ.get("WQ_GATEWAY_SRC", HERE.parent / "gateway"))
if str(GATEWAY_DIR) not in sys.path:
    sys.path.insert(0, str(GATEWAY_DIR))

import httpx  # noqa: E402
from fastapi import FastAPI, Request  # noqa: E402
from fastapi.responses import JSONResponse  # noqa: E402

from app import bearing_ai, bearing_projects, cam_ai, cam_projects, eda_ai  # noqa: E402
from app.ai import ModelGateway  # noqa: E402
from app.moodle import EngineError  # noqa: E402
from app.session import Session  # noqa: E402

ORG = "本机"


def _user_name() -> str:
    try:
        return getpass.getuser()
    except Exception:  # noqa: BLE001
        return "本机用户"


class _Codec:
    """口令对上 WQ_LOCAL_AUTH 就是本机用户；别的一律不认。"""

    def __init__(self, token: str):
        self.token = token

    def read(self, tok: str):
        if self.token and tok == self.token:
            return Session(moodle_token="", user_id=1, lang="zh")
        return None


class _Moodle:
    async def site_info(self, _token):
        return {"fullname": _user_name()}


def model_gateway(http: httpx.AsyncClient) -> ModelGateway:
    if os.environ.get("WQ_LOCAL_AI") == "fake":
        return ModelGateway("fake", http)
    return ModelGateway("auto", http, anthropic_key=os.environ.get("ANTHROPIC_API_KEY", ""),
                        deepseek_key=os.environ.get("DEEPSEEK_API_KEY", ""))


def create_app(token: str | None = None, data_dir: str | None = None) -> FastAPI:
    token = token if token is not None else os.environ.get("WQ_LOCAL_AUTH", "")
    data = Path(data_dir or os.environ.get("WQ_LOCAL_DATA") or (Path.home() / "WenQuestLocal"))
    app = FastAPI(title="WenQuest local gateway", docs_url=None, redoc_url=None, openapi_url=None)
    codec = _Codec(token)
    state = SimpleNamespace(settings=SimpleNamespace(data_dir=str(data), eda_ai_daily=10_000, cam_ai_daily=10_000),
                            codec=codec, moodle=_Moodle(), ai=model_gateway(httpx.AsyncClient(timeout=200)))
    os.environ.setdefault("WQ_BEARING_AI_DAILY", "10000")  # 本机不限次

    def _sess(req: Request, authorization: str | None):
        tok = ""
        if authorization and authorization.lower().startswith("bearer "):
            tok = authorization.split(" ", 1)[1].strip()
        return codec.read(tok) if tok else None

    async def who_web(req: Request, authorization: str | None = None) -> dict:
        authorization = authorization or req.headers.get("authorization")
        if not _sess(req, authorization):
            raise EngineError("not_logged_in", "sign in first", 401)
        return {"user_id": 1, "org": ORG, "name": _user_name()}

    m = SimpleNamespace(state=state, sewing_who_web=who_web)

    @app.exception_handler(EngineError)
    async def _engine_error(_: Request, exc: EngineError):
        return JSONResponse({"error": exc.code, "detail": exc.message}, status_code=exc.status)

    @app.get("/api/health")
    def health():
        return {"ok": True, "model": state.ai.provider, "data": str(data)}

    @app.get("/api/v1/industry/me")
    async def industry_me(req: Request):
        if not _sess(req, req.headers.get("authorization")):
            return {"login": False, "licensed": False, "org": "", "user_id": None, "name": ""}
        return {"login": True, "licensed": True, "admin": False, "org": ORG, "user_id": 1, "name": _user_name()}

    eda_ai.register(app, m)
    bearing_ai.register(app, m)
    bearing_projects.register(app, m)
    cam_ai.register(app, m)
    cam_projects.register(app, m)
    return app


app = create_app() if os.environ.get("WQ_LOCALGW_AUTOSTART", "1") == "1" else None
