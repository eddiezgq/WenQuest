"""The electronics bench behind E1 / E2 (第 213、214 轮): its Node tests — the instruments, the circuit engine against
analytic results, and breadboard circuits with their consequences (burnt LED, bulged capacitor, blown fuse, CC, thermal
shutdown)."""
import shutil
import subprocess
from pathlib import Path

import pytest

HERE = Path(__file__).parent


@pytest.mark.skipif(not shutil.which("node"), reason="needs Node.js")
@pytest.mark.parametrize("name", ["bench", "sim", "circuits", "lab", "j5"])
def test_bench_engine(name):
    r = subprocess.run(["node", "--test", str(HERE / "bench" / f"{name}.test.mjs")], check=False, capture_output=True, text=True, timeout=300)
    assert r.returncode == 0, r.stdout[-4000:] + r.stderr[-2000:]
