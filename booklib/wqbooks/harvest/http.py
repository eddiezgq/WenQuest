"""Polite HTTP: our User-Agent, a minimum gap between requests per source, back-off on 429/5xx."""
from __future__ import annotations

import time

import httpx

from ..config import USER_AGENT


class Fetcher:
    def __init__(self, min_interval: float = 1.0, retries: int = 4, timeout: float = 60.0, sleep=time.sleep):
        self.min_interval = min_interval
        self.retries = retries
        self._last = 0.0
        self._sleep = sleep
        self.client = httpx.Client(headers={"User-Agent": USER_AGENT}, timeout=timeout, follow_redirects=True)

    def get(self, url: str, params: dict | None = None) -> bytes:
        delay = 5.0
        for attempt in range(self.retries + 1):
            wait = self.min_interval - (time.monotonic() - self._last)
            if wait > 0:
                self._sleep(wait)
            self._last = time.monotonic()
            r = self.client.get(url, params=params)
            if r.status_code == 200:
                return r.content
            if r.status_code in (429, 500, 502, 503, 504) and attempt < self.retries:
                ra = r.headers.get("Retry-After", "")
                self._sleep(float(ra) if ra.isdigit() else delay)
                delay = min(delay * 2, 300)
                continue
            r.raise_for_status()
        raise RuntimeError(f"gave up on {url}")

    def download(self, url: str, dest) -> None:
        with self.client.stream("GET", url) as r:
            r.raise_for_status()
            with open(dest, "wb") as f:
                f.writelines(r.iter_bytes(1 << 16))


class FakeFetcher:
    """For tests: maps a URL prefix (with params appended) to fixture bytes. Never touches the network."""

    def __init__(self, routes: dict[str, bytes]):
        self.routes = routes
        self.calls: list[str] = []

    def get(self, url: str, params: dict | None = None) -> bytes:
        full = url + ("?" + "&".join(f"{k}={v}" for k, v in sorted((params or {}).items())) if params else "")
        self.calls.append(full)
        for prefix in sorted(self.routes, key=len, reverse=True):
            if full.startswith(prefix):
                return self.routes[prefix]
        raise KeyError(f"no fixture for {full}")
