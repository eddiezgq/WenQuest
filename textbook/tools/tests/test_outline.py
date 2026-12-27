"""提纲 → book.yaml：数学篇章号的连续性检查（第 214 轮加 chM0 时放宽过，这条盯着它）。"""
import sys
from pathlib import Path

import pytest

TOOLS = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(TOOLS))
import outline  # noqa: E402


def mk(chs: str) -> str:
    return "## 三、提纲\n\n### 数学篇 数学基础\n\n" + chs + "\n## 四、别的\n"


def test_math_chapters_may_start_at_M0():
    """第 214 轮：数学篇加了 M0（放宽之前这里报“要从 M1 起连续”）。"""
    got = outline.parse(mk("**第 M0 章 甲**【基础】\n- M0.1 一\n\n**第 M1 章 乙**【基础】\n- M1.1 一\n"))
    assert [c["no"] for c in got["chapters"]] == ["M0", "M1"]


def test_math_chapters_must_stay_consecutive():
    """中间缺一号仍要报错——放宽不等于不查。"""
    with pytest.raises(ValueError, match="连续"):
        outline.parse(mk("**第 M1 章 甲**【基础】\n- M1.1 一\n\n**第 M3 章 乙**【基础】\n- M3.1 一\n"))
