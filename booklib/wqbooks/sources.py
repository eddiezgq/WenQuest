"""Reads library/sources.yaml (the B0 terms check). A source that is not registered there is never harvested."""
from __future__ import annotations

from functools import lru_cache

import yaml

from .config import REPO_SOURCES

TIER_CODE = {"A": "A", "B": "B", "C": "C"}


@lru_cache(maxsize=1)
def registry() -> dict[str, dict]:
    with open(REPO_SOURCES, encoding="utf-8") as f:
        data = yaml.safe_load(f)
    return {s["id"]: s for s in data["sources"]}


def tier(source_id: str, edition: str = "personal") -> str:
    """Tier for the personal edition. Unregistered sources raise: we do not touch them."""
    reg = registry()
    if source_id == "mine":
        return "A"
    if source_id not in reg:
        raise KeyError(f"source {source_id!r} is not registered in sources.yaml")
    t = reg[source_id]["tier"][edition]
    t = str(t).strip()
    return t[0] if t[:1] in TIER_CODE else "B"  # anything descriptive falls back to bibliographic only


def name(source_id: str) -> str:
    if source_id == "mine":
        return "我的文库 / My files"
    return registry().get(source_id, {}).get("name", source_id)
