# Přehled použitých open-source knihoven a licencí (ATTRIBUTION)

Projekt **Cenový Kompas** stojí na otevřeném softwaru a otevřených datech. Všem autorům níže uvedených nástrojů a databází děkujeme.

---

## 1. Licence samotného projektu

- **Cenový Kompas** (vlastní zdrojový kód backendu, frontendu, vlastní SVG ikony kategorií a dokumentace): šířeno pod licencí **[MIT](./LICENSE)**.

---

## 2. Backend a datová pipeline (Python)

| Knihovna | Účel v projektu | Licence |
| :--- | :--- | :--- |
| **Python 3.12+** (+ standardní knihovna `sqlite3`, `imaplib`, `urllib.robotparser`) | Běhové prostředí, SQLite databáze, IMAP klient, kontrola `robots.txt` | PSF License |
| **Pydantic v2** | Typová validace datových modelů a JSON schémat pro Vision AI | MIT |
| **HTTPX** | Šetrný HTTP klient s podporou `ETag` a časových limitů | BSD-3-Clause |
| **Pillow (PIL Fork)** | Zmenšení a komprese dočasných náhledů stránek pro úsporu AI tokenů | MIT-CMU |
| **PyYAML** | Načítání čitelné konfigurace zdrojů `chains_sources.yaml` | MIT |
| **PyMuPDF (`fitz`)** | Rychlý převod stránek PDF na dočasné obrázky v paměti bez externích binárek | AGPL-3.0-or-later *(pozn. 1)* |
| **Pytest** & **Ruff** | Automatizované testování a kontrola kvality kódu v CI | MIT |

> *Poznámka 1 k PyMuPDF:* Knihovna PyMuPDF je využívána jako volitelná open-source závislost v CLI/CI skriptu pro převod PDF stránek. Protože je celý projekt Cenový Kompas 100% open-source s plně zveřejněným zdrojovým kódem, je nekomerční open-source použití v souladu s podmínkami otevřené distribuce. Pokud by někdo chtěl části kódu převzít do uzavřeného (proprietárního) produktu, musí v modulu `pdf_renderer.py` nahradit PyMuPDF alternativou pod permisivní licencí (např. `pdfium` / `pypdfium2` pod Apache-2.0 / BSD-3-Clause) nebo si pořídit komerční licenci od společnosti Artifex.

---

## 3. Frontend a mobilní PWA (TypeScript / React)

| Knihovna | Účel v projektu | Licence |
| :--- | :--- | :--- |
| **React** & **React DOM** | Vykreslování uživatelského rozhraní | MIT |
| **Vite** & **vite-plugin-pwa** (Workbox) | Sestavení aplikace, offline režim a instalace PWA na plochu telefonu | MIT |
| **TypeScript** | Striktní typová kontrola frontendového kódu | Apache-2.0 |
| **Tailwind CSS** | Responzivní mobilní i desktopové stylování a tmavý režim | MIT |
| **Apache ECharts** | Interaktivní schůdkové grafy (`step: 'end'`) historie cen a linie mediánu | Apache-2.0 |
| **Fuse.js** | Rychlé lokální vyhledávání produktů s tolerancí překlepů a bez diakritiky | Apache-2.0 |
| **Lucide React** | Čisté vektorové ikony rozhraní a kategorií | ISC (MIT-kompatibilní) |

---

## 4. Volitelné externí datové zdroje (Opt-in)

### Open Food Facts
Pokud si uživatel v nastavení aplikace dobrovolně zapne zobrazování produktových fotografií podle čárového kódu (EAN):
- **Zdroj:** [Open Food Facts](https://world.openfoodfacts.org/) – otevřená komunitní databáze potravin.
- **Licence databáze:** [Open Database License (ODbL) v1.0](https://opendatacommons.org/licenses/odbl/1-0/).
- **Licence obsahu a fotografií:** [Creative Commons Attribution-ShareAlike 3.0 Unported (CC-BY-SA 3.0)](https://creativecommons.org/licenses/by-sa/3.0/).
- U každé takto zobrazené fotografie aplikace přímo v rozhraní zobrazuje povinné označení zdroje: *„Foto: Open Food Facts (CC-BY-SA 3.0 / ODbL)“*.
