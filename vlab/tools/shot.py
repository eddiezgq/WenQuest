"""Screenshot one lab of a built item page: python vlab/tools/shot.py ITEM LABID SCENE out.png"""
import os, sys
from pathlib import Path
from playwright.sync_api import sync_playwright
HOME = Path(os.environ.get("WQLAB_HOME", Path.home() / "wenquest-vlab" / "data"))
item, lab, scene, out = sys.argv[1:5]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome")
    pg = b.new_page(viewport={"width": 1280, "height": 1000})
    pg.goto((HOME / "pages" / f"{item}.html").as_uri()); pg.wait_for_timeout(1500)
    pg.evaluate(f"WQ.show('{lab}')")
    if scene != "-":
        pg.evaluate(f"document.querySelectorAll('#lab-{lab} [data-scene]').forEach(b=>{{if(b.dataset.scene==='{scene}')b.click()}})")
    pg.wait_for_timeout(800); pg.screenshot(path=out, full_page=False); b.close()
