"""Claude client with a monthly spending cap, usage log and structured (tool) output. Tests use FakeLLM."""
from __future__ import annotations

import datetime as dt
import hashlib
import json
import os
import time

# USD per million tokens (input, output). Checked 2026-12-25 against public rate cards.
PRICES = {
    "claude-opus-5-5": (4.0, 20.0),
    "claude-sonnet-5-5": (2.0, 10.0),
    "claude-haiku-5-5": (0.10, 0.50),
}
DEFAULTS = {"model_daily": "claude-sonnet-5-5", "model_deep": "claude-opus-5-5", "monthly_cap_usd": "20"}

SCHEMA = """
CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE IF NOT EXISTS ai_usage(id INTEGER PRIMARY KEY, ts REAL, feature TEXT, model TEXT,
  in_tok INTEGER, out_tok INTEGER, cost REAL);
CREATE TABLE IF NOT EXISTS ai_cache(key TEXT PRIMARY KEY, feature TEXT, value TEXT, created REAL);
"""


class NoKey(RuntimeError):
    pass


class CapReached(RuntimeError):
    pass


def init(con) -> None:
    con.executescript(SCHEMA)


def setting(con, key: str) -> str:
    row = con.execute("SELECT value FROM settings WHERE key=?", (key,)).fetchone()
    return row[0] if row else DEFAULTS[key]


def set_setting(con, key: str, value: str) -> None:
    if key not in DEFAULTS:
        raise KeyError(key)
    if key.startswith("model_") and value not in PRICES:
        raise ValueError(f"unknown model {value}")
    if key == "monthly_cap_usd" and not (0 <= float(value) <= 1000):
        raise ValueError("cap must be between 0 and 1000 USD")
    con.execute("INSERT OR REPLACE INTO settings(key, value) VALUES(?,?)", (key, str(value)))
    con.commit()


def month_cost(con) -> float:
    start = dt.datetime.now().replace(day=1, hour=0, minute=0, second=0, microsecond=0).timestamp()
    return float(con.execute("SELECT COALESCE(SUM(cost),0) FROM ai_usage WHERE ts>=?", (start,)).fetchone()[0])


def cost_of(model: str, in_tok: int, out_tok: int) -> float:
    pi, po = PRICES.get(model, (4.0, 20.0))
    return (in_tok * pi + out_tok * po) / 1e6


def cache_get(con, feature: str, key_parts) -> dict | None:
    k = hashlib.sha256(json.dumps([feature, key_parts], ensure_ascii=False, sort_keys=True).encode()).hexdigest()
    row = con.execute("SELECT value FROM ai_cache WHERE key=?", (k,)).fetchone()
    return json.loads(row[0]) if row else None


def cache_put(con, feature: str, key_parts, value) -> None:
    k = hashlib.sha256(json.dumps([feature, key_parts], ensure_ascii=False, sort_keys=True).encode()).hexdigest()
    con.execute("INSERT OR REPLACE INTO ai_cache(key, feature, value, created) VALUES(?,?,?,?)",
                (k, feature, json.dumps(value, ensure_ascii=False), time.time()))
    con.commit()


class LLM:
    """One structured call = one forced tool call. Usage and cost are logged before the result is returned."""

    def __init__(self, con, client=None):
        self.con = con
        init(con)
        self._client = client

    @property
    def available(self) -> bool:
        return self._client is not None or bool(os.environ.get("ANTHROPIC_API_KEY"))

    def client(self):
        if self._client is None:
            if not os.environ.get("ANTHROPIC_API_KEY"):
                raise NoKey("ANTHROPIC_API_KEY is not set")
            import anthropic
            self._client = anthropic.Anthropic()
        return self._client

    def model(self, tier: str = "daily") -> str:
        return setting(self.con, "model_deep" if tier == "deep" else "model_daily")

    def structured(self, feature: str, system: str, user: str, tool: dict, tier: str = "daily",
                   max_tokens: int = 4000) -> dict:
        cap = float(setting(self.con, "monthly_cap_usd"))
        if month_cost(self.con) >= cap:
            raise CapReached(f"monthly AI cap of {cap:g} USD reached")
        model = self.model(tier)
        resp = self.client().messages.create(
            model=model, max_tokens=max_tokens, system=system,
            tools=[tool], tool_choice={"type": "tool", "name": tool["name"]},
            messages=[{"role": "user", "content": user}])
        u = resp.usage
        self.con.execute("INSERT INTO ai_usage(ts,feature,model,in_tok,out_tok,cost) VALUES(?,?,?,?,?,?)",
                         (time.time(), feature, model, u.input_tokens, u.output_tokens,
                          cost_of(model, u.input_tokens, u.output_tokens)))
        self.con.commit()
        for block in resp.content:
            if getattr(block, "type", "") == "tool_use":
                return dict(block.input)
        raise RuntimeError("model returned no structured answer")


class _Usage:
    def __init__(self, i, o):
        self.input_tokens, self.output_tokens = i, o


class _Block:
    def __init__(self, data):
        self.type, self.input = "tool_use", data


class _Resp:
    def __init__(self, data, i=1000, o=200):
        self.content, self.usage = [_Block(data)], _Usage(i, o)


class FakeClient:
    """Test double: `responder(tool_name, system, user) -> dict`. Records every call."""

    def __init__(self, responder):
        self.responder = responder
        self.calls: list[dict] = []
        self.messages = self

    def create(self, **kw):
        self.calls.append(kw)
        return _Resp(self.responder(kw["tool_choice"]["name"], kw["system"], kw["messages"][0]["content"]))
