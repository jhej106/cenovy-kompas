"""Adaptér pro Kaufland (4 regionální zóny + SHA-256 deduplikace proti pálení AI tokenů).

PROČ JE DEDUPLIKACE HASHEM U KAUFLANDU TAK DŮLEŽITÁ:
Kaufland publikuje leták podle vybrané prodejny/regionu (`kaufland_praha`,
`kaufland_stredni_cechy`, `kaufland_morava`, `kaufland_zapad`). Ve většině týdnů
je ale PDF soubor napříč regiony ze 100 % identický (nebo se liší jen 1 region).
Funkce `group_flyers_by_sha256` seskupí shodné PDF soubory podle jejich otisku
`SHA-256`, takže Vision AI přečte leták POUZE JEDNOU a hotový výsledek bezplatně
nakopíruje do všech shodných regionálních zón (úspora až 75 % AI tokenů!).
"""

from __future__ import annotations

from dataclasses import dataclass

from kompas.adapters.base import BaseFlyerAdapter, DiscoveredFlyer


@dataclass(frozen=True, slots=True)
class DeduplicatedFlyerGroup:
    """Skupina regionálních zón sdílejících bajtově 100% shodný PDF leták."""

    primary_flyer: DiscoveredFlyer
    target_zone_ids: list[str]


def group_flyers_by_sha256(
    flyers: list[DiscoveredFlyer],
) -> list[DeduplicatedFlyerGroup]:
    """Seskupí letáky se shodným `flyer_sha256` tak, aby se AI volala jen 1× za unikátní PDF."""
    groups_by_hash: dict[str, tuple[DiscoveredFlyer, list[str]]] = {}
    ordered_hashes: list[str] = []

    for flyer in flyers:
        h = flyer.flyer_sha256
        if h not in groups_by_hash:
            groups_by_hash[h] = (flyer, [flyer.price_zone_id])
            ordered_hashes.append(h)
        else:
            primary, zones = groups_by_hash[h]
            if flyer.price_zone_id not in zones:
                zones.append(flyer.price_zone_id)
            groups_by_hash[h] = (primary, zones)

    return [
        DeduplicatedFlyerGroup(
            primary_flyer=groups_by_hash[h][0],
            target_zone_ids=groups_by_hash[h][1],
        )
        for h in ordered_hashes
    ]


class KauflandFlyerAdapter(BaseFlyerAdapter):
    """Získává regionální letáky Kaufland (cyklus Středa–Úterý + Kaufland Card)."""

    chain_id = "kaufland"
