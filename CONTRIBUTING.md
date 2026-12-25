# Jak přispět do projektu Cenový Kompas (CONTRIBUTING)

Děkujeme za váš zájem vylepšit **Cenový Kompas**! Projekt je otevřený jak zkušeným vývojářům, tak úplným začátečníkům (například doplněním nové pobočky do seznamu nebo vylepšením přepočtu českých gramáží).

Aby projekt zůstal technicky spolehlivý a 100% právně čistý, platí pro každý příspěvek (Pull Request) následující závazná pravidla.

---

## 1. Právní a datová hygiena (Neporušitelná pravidla)

1. **Žádné PDF letáky ani cizí obrázky v repozitáři (Zero-Retention):**
   - Nikdy nepřidávejte do Gitu stažené `.pdf` letáky, výstřižky stránek letáků ani produktové fotografie z webů obchodníků.
   - Testovací data pro automatické testy musí být výhradně syntetická (uměle vytvořená) nebo tvořená čistými fakty.
2. **Žádná cizí loga a ochranné známky:**
   - Do projektu nevkládejte loga, ikony ani proprietární fonty obchodních řetězců. Řetězce označujeme výhradně prostým textovým názvem a naším neutrálním dvouznakým štítkem (`AL`, `LI`, `KA`, `PE`, `BI`).
3. **Výhradně neutrální a faktický jazyk:**
   - Veškeré texty v uživatelském rozhraní, komentářích i dokumentaci musí popisovat pouze ověřitelnou matematiku a historická fakta (např. *„O 15 % pod půlročním mediánem“*).
   - Hodnotící, obviňující či pejorativní výrazy vůči obchodníkům jsou striktně zakázány a automatický test `test_legal_compliance.py` takový Pull Request okamžitě zamítne.
4. **Šetrnost k cizím serverům:**
   - Jakýkoliv síťový adaptér musí dědit z `BaseFlyerAdapter`, respektovat `robots.txt` (`RobotsGuard`), dodržovat minimální pauzy mezi dotazy (`PoliteRateLimiter`) a využívat podmíněné hlavičky `ETag` / `If-Modified-Since`. Obcházení ochranných prvků webů nebo přihlašovacích bran není povoleno.
5. **Žádné tajné klíče v kódu:**
   - API klíče a hesla patří výhradně do lokálního souboru `.env` (který Git ignoruje) nebo do **GitHub Secrets**.

---

## 2. Jak přidat novou pobočku obchodu (vhodné i pro začátečníky)

1. Otevřete soubor `backend/src/kompas/adapters/chains_registry.py` (nebo volitelný rozšiřující soubor `data/extra_branches.json`).
2. Přidejte záznam pobočky se správným `chain_id` (`albert`, `lidl`, `kaufland`, `penny`, `billa`) a existujícím `price_zone_id`.
3. Spusťte testy a ověřte, že vše prochází bez chyby.

---

## 3. Kontrolní seznam před odesláním Pull Requestu

Před vytvořením Pull Requestu si prosím ověřte:

- [ ] Všechny testy backendu procházejí (`pytest -v`).
- [ ] Linter nehlásí chyby (`ruff check backend/`).
- [ ] Právní kontrola (`test_legal_compliance.py`) prošla se 100% úspěchem.
- [ ] Pokud jste upravovali frontend, prochází typová kontrola i sestavení (`npm run build`).
- [ ] Commit neobsahuje žádný `.pdf` soubor, obrázek letáku, logo ani API klíč.

Odesláním příspěvku souhlasíte s jeho zveřejněním pod licencí [MIT](./LICENSE).
