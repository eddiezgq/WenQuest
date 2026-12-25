"""Paths and settings. Data lives outside the repo (default ~/wenquest-library/data)."""
from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO_SOURCES = HERE.parent.parent / "library" / "sources.yaml"
USER_AGENT = "WenQuestLibrary/0.1 (personal, non-commercial; contact via github.com/eddiezgq)"


@dataclass
class Config:
    home: Path

    @property
    def data(self) -> Path:
        return self.home / "data"

    @property
    def db_path(self) -> Path:
        return self.data / "library.db"

    @property
    def fulltext(self) -> Path:
        return self.data / "fulltext"

    @property
    def mine(self) -> Path:
        return self.data / "mine"

    @property
    def raw(self) -> Path:
        return self.data / "raw"

    @property
    def models(self) -> Path:
        return self.home / "models"

    def ensure(self) -> Config:
        for p in (self.data, self.fulltext, self.mine, self.raw, self.models, self.home / "logs"):
            p.mkdir(parents=True, exist_ok=True)
        return self


def load(home: str | os.PathLike | None = None) -> Config:
    h = home or os.environ.get("WQBOOKS_HOME") or (Path.home() / "wenquest-library")
    return Config(Path(h)).ensure()
