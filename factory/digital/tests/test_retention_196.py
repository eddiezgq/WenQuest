"""第 196 轮（Eddie 12-16“数据存一天”）：服务器上明细只留 1 天、每小时清一次；部署配置写死 1 天并有数据库兜底清理。"""

import os
import types

import yaml

from hub import app as A

FACTORY = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


class DB:
    def __init__(self):
        self.sql = []

    def x(self, sql, args=()):
        self.sql.append((sql, args))
        return 0


def _hub():
    h = types.SimpleNamespace(db=DB(), _pruned_at=0.0, _ont_pruned_at=0.0)
    h._prune = types.MethodType(A.Hub._prune, h)
    h._prune_ont_events = types.MethodType(A.Hub._prune_ont_events, h)
    return h


def test_history_pruned_hourly_by_the_day(monkeypatch):
    monkeypatch.setenv("WQ_HISTORY_DAYS", "1")
    h = _hub()
    h._prune()
    h._prune()                                   # 一小时内第二次不再删
    tables = [s.split()[2] for s, _ in h.db.sql]
    assert tables == ["bus_message", "machine_state_log"]
    assert all(a == (86400.0,) for _, a in h.db.sql)
    h._pruned_at -= 3601                          # 过了一小时再删
    h._prune()
    assert len(h.db.sql) == 4


def test_history_kept_when_days_zero(monkeypatch):
    monkeypatch.setenv("WQ_HISTORY_DAYS", "0")
    h = _hub()
    h._prune()
    assert h.db.sql == []


def test_ont_events_hourly_when_one_day(monkeypatch):
    monkeypatch.setenv("WQ_ONT_EVENT_DAYS", "1")
    started = []
    monkeypatch.setattr(A.threading, "Thread", lambda **kw: types.SimpleNamespace(start=lambda: started.append(kw["args"][1])))
    h = _hub()
    h._prune_ont_events()
    h._prune_ont_events()
    assert started == [1.0]                       # 一小时一次，不限时段
    h._ont_pruned_at -= 3601
    h._prune_ont_events()
    assert started == [1.0, 1.0]


def test_server_config_keeps_one_day_and_has_backstop():
    d = yaml.safe_load(open(os.path.join(FACTORY, "deploy", "docker-compose.server.yml"), encoding="utf-8"))
    for svc in ("hub", "hub-demo"):
        env = d["services"][svc]["environment"]
        assert env["WQ_HISTORY_DAYS"] == env["WQ_ONT_EVENT_DAYS"] == env["WQ_SNAPSHOT_DAYS"] == env["WQ_AI_RUN_DAYS"] == "1"
    cmd = d["services"]["db-prune"]["command"][0]
    for t in ("bus_message", "machine_state_log", "ont_event", "sim_snapshot", "ai_run"):
        assert t in cmd
    assert "interval '1 day'" in cmd and "sleep 3600" in cmd
    src = open(os.path.join(FACTORY, "deploy", "classes.py"), encoding="utf-8").read()
    assert 'WQ_HISTORY_DAYS="1", WQ_ONT_EVENT_DAYS="1", WQ_SNAPSHOT_DAYS="1", WQ_AI_RUN_DAYS="1"' in src
