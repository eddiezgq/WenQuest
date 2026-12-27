"""The robot controller behind the WQ-TP teach pendant (第 212 轮): its Node tests."""
import shutil
import subprocess
from pathlib import Path

import pytest

HERE = Path(__file__).parent


@pytest.mark.skipif(not shutil.which("node"), reason="needs Node.js")
def test_robot_engine():
    r = subprocess.run(["node", "--test", str(HERE / "robot" / "robot.test.mjs")], check=False, capture_output=True, text=True, timeout=120)
    assert r.returncode == 0, r.stdout[-4000:] + r.stderr[-2000:]
