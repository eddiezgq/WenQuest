"""The lab checker against the house example and deliberately broken labs (needs Playwright + Chromium)."""
import importlib.util
from pathlib import Path

import pytest

pytest.importorskip("playwright")
from fastapi.testclient import TestClient  # noqa: E402

import app as checker  # noqa: E402  (services/labcheck/app.py)

# The lab kit lives in the gateway (it builds the pages); load that one module by path.
_spec = importlib.util.spec_from_file_location(
    "gateway_labs", Path(__file__).resolve().parents[1] / "gateway" / "app" / "production" / "labs.py")
labs = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(labs)

COURSE, CHAPTER = ["大学物理", "Physics"], ["第2章", "Chapter 2"]
EXAMPLE = labs.physics_example()
TECHNIQUE = labs.example_code()


def check(code: str) -> dict:
    page = labs.page([("2.1", code)], course=COURSE, chapter=CHAPTER)
    with TestClient(checker.app) as c:
        return c.post("/check", json={"html": page, "lab": "2-1"}).json()


def test_the_example_passes_with_a_picture():
    r = check(EXAMPLE)
    assert r["ok"], r["problems"]
    assert r["tasks"] == {"slide": True, "safe": True, "strap": True}
    assert r["screenshot"] and r["seconds"] < 60


def test_script_errors_are_caught():
    r = check(EXAMPLE.replace("s.xa += s.va * dt;", "s.xa += s.va * dt; undefinedThing.go();"))
    assert not r["ok"] and any("undefinedThing" in p for p in r["problems"])


def test_a_blank_picture_is_caught():
    r = check(EXAMPLE.replace("  draw(api, s) {", "  draw(api, s) { return;"))
    assert not r["ok"] and any("blank" in p for p in r["problems"])


def test_a_task_that_cannot_be_done_is_caught():
    r = check(EXAMPLE.replace('api.done("strap")', 'api.done("strap-typo")'))
    assert not r["ok"] and r["tasks"]["strap"] is False
    assert any("'strap'" in p for p in r["problems"])


MINI = """WQ.lab({
  title: ["小实验", "Mini"], scenes: [{ id: "a", name: ["甲", "A"] }, { id: "b", name: ["乙", "B"], params: { x: { value: 7 } } }],
  params: [{ id: "x", name: ["速度（m/s）", "speed (m/s)"], min: 0, max: 10, step: 1, value: 5 },
           { id: "y", name: ["颜色", "colour"], min: 0, max: 10, step: 1, value: 1 }],
  tasks: [{ id: "default", text: ["速度取 **5**", "speed **5**"], demo: { scene: "a", set: { x: 5 }, wait: 1 } },
          { id: "seven", text: ["第二个场景，速度取 7", "speed 7 in scene 2"], demo: { scene: "b", set: { x: 7 }, wait: 1 } },
          { id: "move", text: ["速度取 9", "speed 9"], demo: { scene: "a", set: { x: 9 }, wait: 1 } }],
  readouts(api) { return [["v", api.p.x]]; },
  draw(api) {
    api.rect(0, 0, 200, 100, { fill: "#234" }); api.ctx.fillStyle = "#c33"; api.ctx.fillRect(20, 20, 60, 60); api.ctx.fillStyle = "#3c3"; api.ctx.fillRect(100 + api.p.x * 5, 20, 40, 60);
    if (api.scene === "a" && api.p.x === 5) api.done("default");
    if (api.scene === "b" && api.p.x === 7) api.done("seven");
    if (api.p.x === 9) api.done("move");
  },
});"""


def test_a_task_met_by_the_defaults_waits_for_the_student():
    """Round 204: nothing ticks before the student moves the control the task is about; an unrelated slider does not count."""
    from playwright.sync_api import sync_playwright

    html = labs.page([("2.1", MINI)], course=COURSE, chapter=CHAPTER)
    drag = """([p, v]) => { const i = document.querySelector(`#lab-2-1 [data-param="${p}"]`); i.value = v; i.dispatchEvent(new Event("input")); }"""
    with sync_playwright() as pw:
        b = pw.chromium.launch()
        page = b.new_page(locale="zh-CN")
        page.set_content(html)

        def ticked():
            page.wait_for_timeout(300)
            return {k for k, v in page.evaluate("() => WQ.status().labs['2-1'].tasks").items() if v}

        assert ticked() == set()
        assert page.locator(".tasks li .t b").all_inner_texts() == ["5"] and "**" not in page.inner_text("body")
        assert page.locator(".tasks .tip").all_inner_texts() == ["先拖一下“速度”，再调回来对比"]
        page.evaluate(drag, ["y", 3])
        assert ticked() == set()          # a slider the task is not about
        page.evaluate(drag, ["x", 4])
        assert ticked() == set()
        page.evaluate(drag, ["x", 5])
        assert ticked() == {"default"}    # moved it, set it back
        page.click('#lab-2-1 [data-scene="b"]')
        assert ticked() == {"default"}    # looking at another scene is not doing its task
        page.click("#lang")
        assert page.locator(".tasks .tip").all_inner_texts() == ["First move “speed”, then set it back and compare"]
        page.evaluate(drag, ["x", 9])
        assert ticked() == {"default", "move"}   # not met by the defaults: ticks as before
        page.evaluate(drag, ["x", 7])
        assert ticked() == {"default", "move", "seven"}
        b.close()
    r = check(MINI)
    assert r["tasks"] == {"default": True, "seven": True, "move": True}, r["problems"]


def test_a_task_that_ticks_by_itself_is_caught():
    """A lab that gets round the kit (here: it marks itself as touched) is reported by the checker."""
    r = check(EXAMPLE.replace("  draw(api, s) {", "  draw(api, s) { if (api.t === 0 && !s.k) { s.k = 1; document.querySelectorAll('#lab-2-1 input').forEach((i) => i.dispatchEvent(new Event('input'))); api.done('safe'); }"))
    assert not r["ok"] and any("by themselves" in p for p in r["problems"]), r["problems"]


def test_network_is_blocked():
    # The static check stops this before it runs; here the page itself must not reach anything either.
    code = EXAMPLE + "\nconst img = new Image(); img.src = 'ht' + 'tp://example.com/x.png';"
    r = check(code)
    assert not r["ok"]


def test_the_technique_example_passes_too():
    r = check(TECHNIQUE)
    assert r["ok"], r["problems"]
    assert r["tasks"] == {"reach": True, "slow": True, "life": True}


def _gateway_module(name, rel):
    spec = importlib.util.spec_from_file_location(name, Path(__file__).resolve().parents[1] / "gateway" / "app" / "production" / rel)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def test_a_3d_scene_renders_to_video(tmp_path):
    pytest.importorskip("trimesh")
    L = _gateway_module("gateway_library_sample", "library_sample.py")
    S = _gateway_module("gateway_scene3d", "scene3d.py")
    root = L.build(tmp_path)
    models = S.load_models(root / L.VERSION, ["B-ARM-6R-S"])
    script = S.joints("B-ARM-6R-S", models, [{"shoulder_pan": 1.0}], seg=0.6, captions=[[0, 2, ["转", "Turn"]]])
    with TestClient(checker.app) as c:
        r = c.post("/render3d", json={"html": S.page(script, models), "duration": 2.0, "fps": 10}).json()
    assert r["ok"], r.get("error")
    import base64
    video = base64.b64decode(r["video"])
    assert video[4:8] == b"ftyp" and len(r["frames"]) >= 2 and r["poster"]


def test_a_broken_scene_is_reported():
    with TestClient(checker.app) as c:
        r = c.post("/render3d", json={"html": "<html><script>window.FAIL='model missing'</script></html>", "duration": 1}).json()
    assert not r["ok"] and "model missing" in r["error"]


def test_the_3d_example_lab_passes(tmp_path):
    pytest.importorskip("trimesh")
    L = _gateway_module("gateway_library_sample2", "library_sample.py")
    S = _gateway_module("gateway_scene3d2", "scene3d.py")
    models = S.load_models(L.build(tmp_path) / L.VERSION, ["B-ARM-6R-S"])
    page = labs.page([("1.1", labs.example_code3d())], course=["机器人学", "Robotics"], chapter=["第1章", "Chapter 1"], models=models)
    with TestClient(checker.app) as c:
        r = c.post("/check", json={"html": page, "lab": "1-1"}).json()
    assert r["ok"], r["problems"]
    assert r["tasks"] == {"high": True, "far": True, "sweep": True} and r["screenshot"]
