"""AI functions with a fake model: the code checks (citations, quotes, formats, cap) are what is tested."""
import pytest
from conftest import make_files

from wqbooks import mine
from wqbooks.ai import catalog, evidence, librarian, reading
from wqbooks.ai import llm as L
from wqbooks.ai.understand import clean


def fake_llm(con, answers):
    """answers: tool name -> dict or callable(system, user) -> dict"""
    def respond(name, system, user):
        a = answers[name]
        return a(system, user) if callable(a) else a
    client = L.FakeClient(respond)
    return L.LLM(con, client=client), client


def n_of(user: str, phrase: str) -> int:
    """Which evidence number in the prompt holds the phrase (the fake model cites correctly)."""
    import re
    for block in user.split("\n\n["):
        m = re.match(r"\[?(\d+)\]", block)
        if m and phrase in block:
            return int(m.group(1))
    raise AssertionError(f"{phrase} not in evidence")


@pytest.fixture
def lib(con, cfg, tmp_path):
    files = make_files(tmp_path / "f")
    ids = {k: mine.import_file(con, cfg, p)["work_id"] for k, p in files.items()}
    return con, ids


PLAN = {"intent": "找柔轮疲劳的资料", "terms": ["柔轮", "flexspline", "fatigue"], "kind": "", "lang": "", "year_from": 0,
        "year_to": 0}


def test_plan_is_cleaned():
    p = clean({"intent": "x", "terms": ["a", "A", " b ", ""], "kind": "weird", "lang": "zh", "year_from": 3000, "year_to": 2020})
    assert p["terms"] == ["a", "b"] and p["filters"] == {"lang": "zh", "year_to": 2020}


def test_answer_keeps_only_sourced_verbatim_sentences(lib):
    con, ids = lib

    def answer(system, user):
        n = n_of(user, "疲劳是主要失效形式")
        return {"found": True, "suggest": "", "sentences": [
            {"text": "柔轮的主要失效形式是疲劳。", "cites": [n], "quotes": ["疲劳是主要失效形式"]},
            {"text": "柔轮寿命是 10 万小时。", "cites": [n], "quotes": ["寿命 10 万小时"]},     # not in the text
            {"text": "这是常识。", "cites": [], "quotes": []},                               # no source
            {"text": "见第 9 条。", "cites": [9], "quotes": []},                              # no such evidence
        ]}
    llm, client = fake_llm(con, {"search_plan": PLAN, "answer": answer})
    r = librarian.ask(con, llm, "柔轮为什么会坏？")
    assert [s["text"] for s in r["sentences"]] == ["柔轮的主要失效形式是疲劳。"]
    assert {x["reason"].split(":")[0] for x in r["removed"]} == {"quote not found verbatim", "no source",
                                                                 "cites missing evidence [9]"}
    assert r["found"] and r["evidence"][0]["work_id"] == ids["md"]
    assert "Evidence:" in client.calls[-1]["messages"][0]["content"]
    assert librarian.get(con, r["id"])["question"] == "柔轮为什么会坏？"
    assert librarian.history(con)[0]["id"] == r["id"]


def test_nothing_found_does_not_call_model_for_answer(lib):
    con, _ = lib
    llm, client = fake_llm(con, {"search_plan": {**PLAN, "terms": ["不存在的书名xyz"]}, "answer": {}})
    r = librarian.ask(con, llm, "《不存在的书名xyz》第三章讲什么？")
    assert r["found"] is False and r["sentences"] == [] and r["evidence"] == []
    assert [c["tools"][0]["name"] for c in client.calls] == ["search_plan"]
    assert all(c["tool_choice"] == {"type": "auto"} for c in client.calls)  # Sonnet/Opus 5.5 reject forced tool use
    assert r["entries"]  # tier-C places to try instead


def test_model_says_found_but_all_sentences_removed_means_not_found(lib):
    con, _ = lib
    llm, _ = fake_llm(con, {"search_plan": PLAN, "answer": {"found": True, "suggest": "", "sentences": [
        {"text": "编的。", "cites": [1], "quotes": ["根本没有这句话"]}]}})
    assert librarian.ask(con, llm, "柔轮")["found"] is False


def test_ask_one_book_stays_in_that_book(lib):
    con, ids = lib
    seen = {}

    def answer(system, user):
        seen["user"] = user
        return {"found": True, "suggest": "", "sentences": [{"text": "四元数表示旋转。",
                                                              "cites": [n_of(user, "unit quaternion represents")],
                                                              "quotes": ["unit quaternion represents a rotation"]}]}
    llm, _ = fake_llm(con, {"search_plan": {**PLAN, "terms": ["quaternion", "rotation"]}, "answer": answer})
    r = librarian.ask(con, llm, "What does a unit quaternion represent?", work_ids=[ids["epub"]])
    assert r["mode"] == "book" and r["sentences"]
    assert all(e["work_id"] == ids["epub"] for e in r["evidence"])


def test_compare_sentence_may_only_cite_its_own_book(lib):
    con, ids = lib
    a, b = ids["md"], ids["pdf"]

    def cmp(system, user):
        return {"books": [{"work_id": a, "sentences": [{"text": "A 讲疲劳。", "cites": [1], "quotes": []}]},
                          {"work_id": b, "sentences": [{"text": "B 也讲疲劳。", "cites": [1], "quotes": []}]}],
                "summary": []}
    llm, client = fake_llm(con, {"search_plan": {**PLAN, "terms": ["fatigue", "stiffness", "疲劳"]}, "compare": cmp})
    r = librarian.compare(con, llm, "疲劳", [a, b])
    by = {x["work_id"]: x["sentences"] for x in r["books"]}
    first_ev_work = r["evidence"][0]["work_id"]
    other = b if first_ev_work == a else a
    assert by[first_ev_work] and by[other] == []
    assert client.calls[-1]["model"] == "claude-opus-5-5"


def test_cap_stops_ai(lib):
    con, _ = lib
    llm, _ = fake_llm(con, {"search_plan": PLAN})
    L.set_setting(con, "monthly_cap_usd", "0.001")
    con.execute("INSERT INTO ai_usage(ts,feature,model,in_tok,out_tok,cost) VALUES(strftime('%s','now'),'x','m',0,0,0.01)")
    with pytest.raises(L.CapReached):
        llm.structured("understand", "s", "u", {"name": "search_plan", "input_schema": {}})


def test_usage_is_logged_with_cost(lib):
    con, _ = lib
    llm, _ = fake_llm(con, {"search_plan": PLAN})
    llm.structured("understand", "s", "u", {"name": "search_plan", "input_schema": {}})
    row = con.execute("SELECT model, in_tok, out_tok, cost FROM ai_usage").fetchone()
    assert row[0] == "claude-sonnet-5-5" and abs(row[3] - (1000 * 2 + 200 * 10) / 1e6) < 1e-12


def test_no_key_raises(con, monkeypatch):
    monkeypatch.delenv("ANTHROPIC_API_KEY", raising=False)
    llm = L.LLM(con)
    assert not llm.available
    with pytest.raises(L.NoKey):
        llm.structured("x", "s", "u", {"name": "t", "input_schema": {}})


def test_catalog_checks_formats_and_needs_confirmation(lib):
    con, ids = lib
    wid = ids["pdf"]
    llm, _ = fake_llm(con, {"catalogue_record": {
        "title": "有限元入门", "authors": ["A. Tester"], "year": 3020, "isbn": "978-0-306-40615-7",
        "language": "en", "abstract": "Stiffness matrices.", "keywords": ["finite element", "有限元"],
        "clc": "O241.82", "lcc": "not a class"}})
    d = catalog.draft(con, llm, wid, "fem.pdf")
    assert d["draft"]["year"] == 0 and d["draft"]["isbn"] == "" and d["draft"]["lcc"] == ""
    assert any("not printed" in p for p in d["problems"]) and any("out of range" in p for p in d["problems"])
    assert con.execute("SELECT title FROM works WHERE id=?", (wid,)).fetchone()[0] == "FEM primer (test)"  # unchanged
    assert catalog.pending(con)[0]["work_id"] == wid
    res = catalog.confirm(con, wid, {"year": 2026, "isbn": "978-0-306-40615-7"})
    w = con.execute("SELECT title, year, isbn, subjects FROM works WHERE id=?", (wid,)).fetchone()
    assert w[0] == "有限元入门" and w[1] == 2026 and "9780306406157" in w[2] and "CLC O241.82" in w[3]
    assert res["applied"]["isbn"] == "978-0-306-40615-7"
    assert catalog.pending(con) == []


def test_guide_drops_glossary_terms_not_in_text_and_caches(lib):
    con, ids = lib
    llm, client = fake_llm(con, {"chapter_guide": {"summary": "讲刚度矩阵。", "points": ["组装"], "prereq": ["线性代数"],
                                                   "glossary": [{"en": "stiffness matrix", "zh": "刚度矩阵", "note": ""},
                                                                {"en": "Navier-Stokes", "zh": "纳维-斯托克斯", "note": ""}]}})
    g = reading.guide(con, llm, ids["pdf"], page=1)
    assert [x["en"] for x in g["glossary"]] == ["stiffness matrix"] and "AI" in g["label"]
    reading.guide(con, llm, ids["pdf"], page=1)
    assert len(client.calls) == 1


def test_translate_direction_and_cache(lib):
    con, ids = lib
    llm, client = fake_llm(con, {"translation": lambda s, u: {"text": "TR"}})
    t = reading.translate(con, llm, ids["epub"], 0)
    assert t["to"].startswith("Chinese") and t["text"] == "TR"
    reading.translate(con, llm, ids["epub"], 0)
    assert len(client.calls) == 1


def test_explain_verifies(lib):
    con, ids = lib
    llm, _ = fake_llm(con, {"explanation": {"sentences": [
        {"text": "单位四元数用来表示三维旋转。", "cites": [1], "quotes": ["represents a rotation in three dimensions"]},
        {"text": "它是哈密顿 1843 年发明的。", "cites": [1], "quotes": ["Hamilton 1843"]}]}})
    r = reading.explain(con, llm, ids["epub"], "unit quaternion", seq=0)
    assert len(r["sentences"]) == 1 and r["removed"]


def test_verify_normalises_whitespace_and_quotes():
    ev = [{"n": 1, "text": "The \u201cstiffness\nmatrix\u201d is   assembled."}]
    kept, removed = evidence.verify([{"text": "x", "cites": [1], "quotes": ['"stiffness matrix" is assembled']}], ev)
    assert kept and not removed


def test_fallback_terms():
    from wqbooks.ai.librarian import fallback_terms
    assert fallback_terms("What are the seven process categories?") == ["seven", "process", "categories"]
    assert fallback_terms("柔轮为什么会坏？") == ["柔轮"]
    assert fallback_terms("这本书里关于刚度矩阵怎么组装") == ["刚度矩阵", "组装"]


def test_structured_asks_again_when_model_answers_in_text(tmp_path):
    """tool_choice is auto, so the model may reply in text; we ask once more, then give up clearly."""
    import sqlite3

    from wqbooks.ai import llm as L

    class Text:
        type, text = "text", "Here is my answer in prose."

    class R:
        def __init__(self, content):
            self.content, self.usage = content, L._Usage(10, 5)

    replies = [R([Text()]), R([L._Block({"ok": True})])]

    class C:
        def __init__(self):
            self.messages, self.calls = self, []

        def create(self, **kw):
            self.calls.append(kw)
            return replies[len(self.calls) - 1]

    con = sqlite3.connect(tmp_path / "a.db")
    c = C()
    ai = L.LLM(con, client=c)
    assert ai.structured("t", "sys", "q", {"name": "answer", "input_schema": {"type": "object"}}) == {"ok": True}
    assert len(c.calls) == 2 and c.calls[1]["messages"][1]["role"] == "assistant"
