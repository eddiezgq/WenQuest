"""The electronics bench behind E1 / E2 (第 213、214 轮): its Node tests — the instruments, the circuit engine against
analytic results, and breadboard circuits with their consequences (burnt LED, bulged capacitor, blown fuse, CC, thermal
shutdown)."""
import shutil
import subprocess
from pathlib import Path

import pytest

HERE = Path(__file__).parent


# every suite in tests/bench runs (第 215 轮: power.test.mjs sat outside a hand-kept list and never ran in CI)
NAMES = sorted(p.name[:-len(".test.mjs")] for p in (HERE / "bench").glob("*.test.mjs"))


def test_all_bench_suites_listed():
    assert {"bench", "sim", "circuits", "lab", "j5", "power", "cabinet", "phys", "mech", "mechdyn", "youngs3d"} <= set(NAMES), NAMES


@pytest.mark.skipif(not shutil.which("node"), reason="needs Node.js")
@pytest.mark.parametrize("name", NAMES)
def test_bench_engine(name):
    r = subprocess.run(["node", "--test", str(HERE / "bench" / f"{name}.test.mjs")], check=False, capture_output=True, text=True, timeout=300)
    assert r.returncode == 0, r.stdout[-4000:] + r.stderr[-2000:]
