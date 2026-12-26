"""Regression tests for the problems Eddie hit on his PC on 12-25 ("错一次，补一测", RULES v6 §5).

Each test names the problem and was checked to go red without the fix:
1. missing dependency at start-up  -> test_core.py import check (already there)
2. forced tool use rejected (400)   -> test_ai.py tool_choice "auto" test (already there)
3. "database is locked" while a harvest runs and the AI logs its usage -> test_usage_waits_for_a_running_harvest (here)
4. source answers with an anti-bot page -> test_app.py::test_blocked_download_is_reported_not_saved (already there)
"""
import threading
import time

from wqbooks import db
from wqbooks.ai import llm as L


def test_usage_waits_for_a_running_harvest(cfg):
    """12-25: a harvest held the write lock for a long batch; the AI call then failed with 'database is locked'
    when logging its usage. db.connect waits up to 120 s for the writer (busy_timeout), so the call must succeed.
    The lock is held 6 s, longer than SQLite's default 5 s wait: without the fix this test goes red."""
    harvest = db.connect(cfg.db_path)
    ai_con = db.connect(cfg.db_path)
    client = L.FakeClient(lambda tool, system, user: {"ok": True})
    ai = L.LLM(ai_con, client=client)
    held = threading.Event()

    def long_batch():
        harvest.execute("BEGIN IMMEDIATE")
        harvest.execute("INSERT INTO settings(key, value) VALUES('harvest_marker', 'x')")
        held.set()
        time.sleep(6)
        harvest.commit()

    t = threading.Thread(target=long_batch)
    t.start()
    held.wait(5)
    t0 = time.time()
    out = ai.structured("test", "sys", "user", {"name": "answer", "input_schema": {"type": "object"}})
    waited = time.time() - t0
    t.join()
    assert out == {"ok": True}
    assert waited > 4, "the AI call should have waited for the harvest to finish"
    assert ai_con.execute("SELECT COUNT(*) FROM ai_usage WHERE feature='test'").fetchone()[0] == 1
    harvest.close()
    ai_con.close()
