# -*- coding: utf-8 -*-
"""第 187 轮：没人用时仿真暂停，有人来接着跑，不补跑停着的这段。"""
import types

import wqbus
from sim.engine import Clock


class Wall:
    def __init__(self):
        self.t = 1000.0

    def __call__(self):
        return self.t


def test_clock_pause_resume_skips_paused_time():
    w = Wall()
    c = Clock(speed=20, wall=w)
    w.t += 10
    assert c.now() == 200
    c.pause()
    w.t += 3600                      # 停了一小时
    assert c.now() == 200
    c.resume()
    assert c.now() == 200            # 不补跑
    w.t += 1
    assert c.now() == 220


def test_set_speed_while_paused_keeps_time():
    w = Wall()
    c = Clock(speed=20, wall=w)
    w.t += 5
    c.pause()
    c.set_speed(10)
    w.t += 100
    assert c.now() == 100
    c.resume()
    w.t += 2
    assert c.now() == 120


def _service(idle_min, last_seen_ago, now):
    from sim import main as M
    s = M.Service.__new__(M.Service)
    s.idle_s = idle_min * 60
    s.last_seen = now - last_seen_ago
    s.eng = types.SimpleNamespace(clock=Clock(speed=20))
    return s, M


def test_service_idles_after_quiet_period_and_wakes(monkeypatch):
    import time as _t
    now = _t.time()
    s, M = _service(30, 31 * 60, now)
    assert s.idle() is True and s.eng.clock.paused
    s.seen()
    assert not s.eng.clock.paused and s.idle() is False


def test_idle_off_by_default(monkeypatch):
    import time as _t
    s, M = _service(0, 10 ** 6, _t.time())
    assert s.idle() is False and not s.eng.clock.paused


def test_presence_message_is_valid():
    assert wqbus.make("hub.presence", "hub", {})["type"] == "hub.presence"
