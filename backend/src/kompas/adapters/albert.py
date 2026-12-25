"""Adaptér pro obchodní řetězec Albert (zóny Hypermarket a Supermarket + Můj Albert)."""

from __future__ import annotations

from datetime import date, timedelta

from kompas.adapters.base import BaseFlyerAdapter, DiscoveredFlyer
from kompas.db import KompasDB


class AlbertFlyerAdapter(BaseFlyerAdapter):
    """Získává letáky Albert odděleně pro Hypermarket a Supermarket (cyklus Středa–Úterý)."""

    chain_id = "albert"

    def discover_new_flyers(
        self,
        db: KompasDB,
        *,
        as_of: date | None = None,
        bypass_etag: bool = False,
    ) -> list[DiscoveredFlyer]:
        raw_flyers = super().discover_new_flyers(db, as_of=as_of, bypass_etag=bypass_etag)
        refined: list[DiscoveredFlyer] = []
        today = as_of or date.today()

        for flyer in raw_flyers:
            url_low = (flyer.source_url or "").lower()
            # Zabráníme prohození Supermarket PDF do Hypermarket zóny a naopak
            if flyer.price_zone_id == "albert_hypermarket" and "supermarket" in url_low:
                continue
            if flyer.price_zone_id == "albert_supermarket" and "hypermarket" in url_low:
                continue

            # Pokud URL značí víkendovou nabídku, zúžíme platnost na Pátek–Neděle
            if "vikend" in url_low:
                days_to_friday = (4 - today.weekday()) % 7
                fri = today if today.weekday() >= 4 else today + timedelta(days=days_to_friday)
                if today.weekday() in {5, 6}:
                    fri = today - timedelta(days=today.weekday() - 4)
                sun = fri + timedelta(days=2)
                refined.append(
                    DiscoveredFlyer(
                        chain_id=flyer.chain_id,
                        price_zone_id=flyer.price_zone_id,
                        source_channel=flyer.source_channel,
                        valid_from=fri.isoformat(),
                        valid_to=sun.isoformat(),
                        pdf_bytes=flyer.pdf_bytes,
                        flyer_sha256=flyer.flyer_sha256,
                        source_url=flyer.source_url,
                        etag=flyer.etag,
                        title="Albert Víkendová nabídka",
                    )
                )
            else:
                refined.append(flyer)
        return refined
