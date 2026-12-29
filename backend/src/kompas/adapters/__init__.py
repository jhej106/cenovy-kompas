"""Adaptéry pro získávání letáků a registr 5 českých potravinových řetězců."""

from __future__ import annotations

from typing import Any

import httpx

from kompas.adapters.albert import AlbertFlyerAdapter
from kompas.adapters.base import (
    BaseFlyerAdapter,
    DiscoveredFlyer,
    PoliteRateLimiter,
    RobotsGuard,
    load_chains_sources_config,
)
from kompas.adapters.billa import BillaFlyerAdapter
from kompas.adapters.globus import GlobusFlyerAdapter
from kompas.adapters.kaufland import (
    DeduplicatedFlyerGroup,
    KauflandFlyerAdapter,
    group_flyers_by_sha256,
)
from kompas.adapters.lidl import LidlFlyerAdapter
from kompas.adapters.penny import PennyFlyerAdapter
from kompas.config import DEFAULT_USER_AGENT


def build_all_web_adapters(
    *,
    sources_config: dict[str, Any] | None = None,
    user_agent: str = DEFAULT_USER_AGENT,
    rate_limiter: PoliteRateLimiter | None = None,
    robots_guard: RobotsGuard | None = None,
    transport: httpx.BaseTransport | None = None,
) -> list[BaseFlyerAdapter]:
    """Sestaví šestici webových adaptérů sdílejících RobotsGuard a PoliteRateLimiter."""
    cfg = sources_config or load_chains_sources_config()
    shared_limiter = rate_limiter or PoliteRateLimiter()
    shared_robots = robots_guard or RobotsGuard(
        user_agent=user_agent, transport=transport
    )
    adapter_classes: tuple[type[BaseFlyerAdapter], ...] = (
        AlbertFlyerAdapter,
        LidlFlyerAdapter,
        KauflandFlyerAdapter,
        PennyFlyerAdapter,
        BillaFlyerAdapter,
        GlobusFlyerAdapter,
    )
    return [
        cls(
            sources_config=cfg,
            user_agent=user_agent,
            rate_limiter=shared_limiter,
            robots_guard=shared_robots,
            transport=transport,
        )
        for cls in adapter_classes
    ]


__all__ = [
    "AlbertFlyerAdapter",
    "BaseFlyerAdapter",
    "BillaFlyerAdapter",
    "DeduplicatedFlyerGroup",
    "DiscoveredFlyer",
    "GlobusFlyerAdapter",
    "KauflandFlyerAdapter",
    "LidlFlyerAdapter",
    "PennyFlyerAdapter",
    "PoliteRateLimiter",
    "RobotsGuard",
    "build_all_web_adapters",
    "group_flyers_by_sha256",
    "load_chains_sources_config",
]
