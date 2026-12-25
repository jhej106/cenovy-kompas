"""Adaptér pro obchodní řetězec Lidl (celostátní zóna, Po–St a Čt–Ne vlny, Lidl Plus)."""

from __future__ import annotations

from datetime import date, timedelta

from kompas.adapters.base import BaseFlyerAdapter, DiscoveredFlyer
from kompas.db import KompasDB


class LidlFlyerAdapter(BaseFlyerAdapter):
    """Získává potravinové letáky Lidl a odfiltrovává čistě nepotravinové katalogy."""

    chain_id = "lidl"

    def compute_default_validity(self, as_of: date | None = None) -> tuple[str, str]:
        """Lidl v ČR střídá dvě hlavní vlny: Pondělí–Středa (3 dny) a Čtvrtek–Neděle (4 dny)."""
        today = as_of or date.today()
        wd = today.weekday()
        if wd in {0, 1, 2}:
            monday = today - timedelta(days=wd)
            wednesday = monday + timedelta(days=2)
            return monday.isoformat(), wednesday.isoformat()

        thursday = today - timedelta(days=wd - 3)
        sunday = thursday + timedelta(days=3)
        return thursday.isoformat(), sunday.isoformat()

    def discover_new_flyers(
        self,
        db: KompasDB,
        *,
        as_of: date | None = None,
        bypass_etag: bool = False,
    ) -> list[DiscoveredFlyer]:
        raw_flyers = super().discover_new_flyers(
            db, as_of=as_of, bypass_etag=bypass_etag
        )
        today = as_of or date.today()
        refined: list[DiscoveredFlyer] = []

        default_from, default_to = self.compute_default_validity(as_of=as_of)

        for flyer in raw_flyers:
            # Pokud už přesná data dodalo oficiální Schwarz API, nepřepisujeme je heuristikou
            if (flyer.valid_from, flyer.valid_to) != (default_from, default_to):
                refined.append(flyer)
                continue

            url_low = (flyer.source_url or "").lower()
            if "ctvrtek" in url_low or "čtvrtek" in url_low:
                days_since_thu = (today.weekday() - 3) % 7
                thu = today - timedelta(days=days_since_thu)
                sun = thu + timedelta(days=3)
                refined.append(
                    DiscoveredFlyer(
                        chain_id=flyer.chain_id,
                        price_zone_id=flyer.price_zone_id,
                        source_channel=flyer.source_channel,
                        valid_from=thu.isoformat(),
                        valid_to=sun.isoformat(),
                        pdf_bytes=flyer.pdf_bytes,
                        flyer_sha256=flyer.flyer_sha256,
                        source_url=flyer.source_url,
                        etag=flyer.etag,
                        title="Lidl Čtvrtek–Neděle",
                    )
                )
            elif "pondeli" in url_low or "pondělí" in url_low:
                mon = today - timedelta(days=today.weekday())
                wed = mon + timedelta(days=2)
                refined.append(
                    DiscoveredFlyer(
                        chain_id=flyer.chain_id,
                        price_zone_id=flyer.price_zone_id,
                        source_channel=flyer.source_channel,
                        valid_from=mon.isoformat(),
                        valid_to=wed.isoformat(),
                        pdf_bytes=flyer.pdf_bytes,
                        flyer_sha256=flyer.flyer_sha256,
                        source_url=flyer.source_url,
                        etag=flyer.etag,
                        title="Lidl Pondělí–Středa",
                    )
                )
            else:
                refined.append(flyer)

        return refined
