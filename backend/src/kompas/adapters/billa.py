"""Adaptér pro obchodní řetězec Billa (zóny Standard a Express/City + BILLA Klub)."""

from __future__ import annotations

from datetime import date

from kompas.adapters.base import BaseFlyerAdapter, DiscoveredFlyer
from kompas.db import KompasDB


class BillaFlyerAdapter(BaseFlyerAdapter):
    """Získává letáky Billa pro standardní supermarkety i menší městský formát."""

    chain_id = "billa"

    def discover_new_flyers(
        self,
        db: KompasDB,
        *,
        as_of: date | None = None,
        bypass_etag: bool = False,
    ) -> list[DiscoveredFlyer]:
        raw_flyers = super().discover_new_flyers(db, as_of=as_of, bypass_etag=bypass_etag)
        refined: list[DiscoveredFlyer] = []
        express_markers = ("express", "city", "mestske", "stop-and-shop")

        for flyer in raw_flyers:
            url_low = (flyer.source_url or "").lower()
            is_express_link = any(marker in url_low for marker in express_markers)
            if flyer.price_zone_id == "billa_standard" and is_express_link:
                continue
            if flyer.price_zone_id == "billa_express_city" and not is_express_link:
                continue
            refined.append(flyer)

        return refined
