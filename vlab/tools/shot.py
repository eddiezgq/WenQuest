"""Screenshot a built item page after running task demos.

    WQLAB_HOME=... python3 tools/shot.py ITEM PART TASKS out.png
PART is the lab's index on the page (0, 1, ...); TASKS is a comma list of task ids to demo first, or "-".
"""
import os
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

sys.path.insert(0, str(Path(__file__).parent))
import mjroute  # noqa: E402

HOME = Path(os.environ.get("WQLAB_HOME", Path.home() / "wenquest-vlab" / "data"))


def main():
    item, part, tasks, out = sys.argv[1:5]
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path="/usr/bin/google-chrome")
        pg = b.new_page(viewport={"width": 1280, "height": 1050})
        mjroute.attach(pg)
        pg.goto((HOME / "pages" / f"{item}.html").as_uri())
        pg.wait_for_timeout(4000)
        lab = list(pg.evaluate("WQ.status()")["labs"])[int(part)]
        pg.evaluate(f"WQ.show({lab!r})")
        pg.evaluate("WQ.speed = 20")
        for t in ([] if tasks == "-" else tasks.split(",")):
            pg.evaluate(f"WQ.demo({lab!r}, {t!r})")
            pg.wait_for_timeout(2500)
        pg.evaluate("WQ.speed = 1")
        pg.wait_for_timeout(400)
        pg.screenshot(path=out)
        b.close()


if __name__ == "__main__":
    main()
