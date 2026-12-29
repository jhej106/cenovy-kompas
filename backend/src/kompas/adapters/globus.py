"""Adaptér pro obchodní řetězec Globus (hypermarkety ČR + věrnostní program Můj Globus)."""

from __future__ import annotations

from kompas.adapters.base import BaseFlyerAdapter


class GlobusFlyerAdapter(BaseFlyerAdapter):
    """Získává hlavní týdenní akční leták Globus přes Nuxt SSR payload a `gapi.globus.cz`.

    PROČ ČTEME POUZE HLAVNÍ KOMPLETNÍ LETÁK (`MainFlyer` + `isComplete=true`):
    Globus na stránce `/letaky` zároveň zveřejňuje krátké jídelní lístky restaurací
    a sezónní tématické katalogy. Zpracováním výhradně hlavního potravinového letáku
    držíme dodatečné náklady Vision AI kolem +5 až +8 Kč měsíčně při plném pokrytí akcí.
    """

    chain_id = "globus"
