# Lokální vstupní složka pro letáky (`inbox_flyers/`)

Tato složka slouží pro **ruční (lokální) zpracování PDF letáků** na vašem počítači (Režim 3).

## Jak složku použít

1. Uložte sem stažený PDF leták pojmenovaný ve tvaru:
   `<kod_zony>_<platnost_od>_<platnost_do>.pdf`
   Například:
   - `albert_hypermarket_2026-12-24_2026-12-30.pdf`
   - `lidl_national_2026-12-24_2026-12-27.pdf`
   - `kaufland_praha_2026-12-24_2026-12-30.pdf`
   - `penny_national_2026-12-24_2026-12-30.pdf`
   - `billa_standard_2026-12-24_2026-12-30.pdf`
2. Spusťte v terminálu příkaz:
   ```bash
   python -m kompas ingest-inbox
   ```
3. **Pravidlo Zero-Retention:** Jakmile Vision AI vytáhne z letáku čistá číselná a textová fakta a uloží je po kontrole Quality Gatem do databáze, **vložený PDF soubor je z této složky automaticky a nenávratně smazán**.
4. Soubor `.gitignore` navíc garantuje, že se žádný `.pdf` soubor z této složky nikdy omylem nenahraje na GitHub.
