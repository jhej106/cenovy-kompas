"""Umožňuje spuštění balíčku příkazem `python -m kompas ...`."""

from __future__ import annotations

from kompas.cli import main

if __name__ == "__main__":
    raise SystemExit(main())
