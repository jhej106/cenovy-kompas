"""Příkazová řádka (CLI) projektu Cenový Kompas s přehlednými českými výpisy."""

from __future__ import annotations

import argparse
import sys
from datetime import date

from kompas.adapters.community_receipts import ingest_single_receipt_price
from kompas.adapters.local_inbox import LocalInboxAdapter
from kompas.config import FRONTEND_API_V1_DIR, get_settings
from kompas.db import KompasDB
from kompas.exporter import export_static_api
from kompas.notifier import AlertNotifier
from kompas.pipeline import ingest_discovered_flyers, run_pipeline
from kompas.reconciler import reconcile_database_with_matcher_v3
from kompas.vision.ai_client import AIClient
from kompas.vision.budget_guard import BudgetGuard


def _parse_optional_date(raw: str | None) -> date | None:
    return date.fromisoformat(raw[:10]) if raw else None


def build_cli_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="kompas",
        description="Cenový Kompas – open-source AI čtečka českých letáků a analytika cen.",
    )
    sub = parser.add_subparsers(dest="command", required=True)

    # 1. run-pipeline
    p_run = sub.add_parser(
        "run-pipeline",
        help="Spustí kompletní běh (kontrola letáků -> Quality Gate -> export JSON API).",
    )
    p_run.add_argument(
        "--demo",
        action="store_true",
        help="Vynutí bezplatný 210denní Demo režim pro všech 5 řetězců (0 Kč, 0 tokenů).",
    )
    p_run.add_argument(
        "--force-export",
        action="store_true",
        help="Vynutí přegenerování statických JSON souborů i bez nového letáku.",
    )
    p_run.add_argument("--as-of", help="Volitelné referenční datum YYYY-MM-DD.")

    # 2. check-flyers
    p_chk = sub.add_parser(
        "check-flyers",
        help="Zkontroluje veřejné weby 5 řetězců a Newsletter Bridge na nové letáky.",
    )
    p_chk.add_argument("--as-of", help="Volitelné referenční datum YYYY-MM-DD.")

    # 3. ingest-inbox
    p_inb = sub.add_parser(
        "ingest-inbox",
        help="Zpracuje ručně vložená PDF ze složky inbox_flyers/ a ihned je smaže.",
    )
    p_inb.add_argument("--as-of", help="Volitelné referenční datum YYYY-MM-DD.")

    # 4. add-receipt
    p_rec = sub.add_parser(
        "add-receipt",
        help="Přidá běžnou (neakční regálovou) cenu z vlastní papírové účtenky.",
    )
    p_rec.add_argument("--zone", required=True, help="ID cenové zóny (např. albert_hypermarket)")
    p_rec.add_argument("--name", required=True, help="Název produktu z účtenky")
    p_rec.add_argument("--package", required=True, help="Velikost balení (např. '250 g', '1 l')")
    p_rec.add_argument("--price", required=True, type=float, help="Běžná cena v Kč (např. 69.90)")
    p_rec.add_argument("--date", default=None, help="Datum nákupu YYYY-MM-DD (výchozí dnes)")
    p_rec.add_argument(
        "--category",
        default="other",
        choices=[
            "dairy",
            "bakery",
            "beverages",
            "meat",
            "produce",
            "pantry",
            "drugstore",
            "frozen",
            "other",
        ],
    )
    p_rec.add_argument("--brand", default=None, help="Značka výrobce (volitelné)")
    p_rec.add_argument("--ean", default=None, help="Čárový kód EAN (volitelné)")
    p_rec.add_argument(
        "--per-100g", action="store_true", help="Cena platí za 100 g pultového zboží"
    )

    # 5. stats
    sub.add_parser(
        "stats",
        help="Vypíše přehled stavu SQLite databáze, karantény a měsíčního rozpočtu AI.",
    )

    # 6. reconcile-products (Matcher v3 – 0 Kč)
    p_rec_prod = sub.add_parser(
        "reconcile-products",
        help="Vyčistí a sjednotí produkty v SQLite pravidly Matcheru v3 (0 Kč, 0 AI volání).",
    )
    p_rec_prod.add_argument(
        "--apply",
        action="store_true",
        help="Skutečně zapíše změny do databáze (bez tohoto přepínače běží jen dry-run).",
    )

    return parser


def main(argv: list[str] | None = None) -> int:
    parser = build_cli_parser()
    args = parser.parse_args(argv)
    settings = get_settings()

    if args.command == "run-pipeline":
        summary = run_pipeline(
            settings,
            force_demo=bool(args.demo),
            force_export=bool(args.force_export),
            as_of=_parse_optional_date(args.as_of),
        )
        print(
            f"[Cenový Kompas] Režim: {summary.data_mode.upper()} | "
            f"Nové letáky: {summary.new_flyers_processed} | "
            f"Exportováno aktivních nabídek: {summary.exported_active_offers} | "
            f"Měsíční AI útrata: {summary.monthly_spent_czk:.2f} Kč"
        )
        return 0

    if args.command == "check-flyers":
        summary = run_pipeline(
            settings,
            force_demo=False,
            force_export=False,
            check_web=True,
            as_of=_parse_optional_date(args.as_of),
        )
        print(
            f"[Cenový Kompas] Kontrola dokončena ({summary.data_mode}): "
            f"nové letáky={summary.new_flyers_processed}, "
            f"schváleno={summary.offers_approved}, karanténa={summary.offers_quarantined}."
        )
        return 0

    if args.command == "ingest-inbox":
        as_of_date = _parse_optional_date(args.as_of) or date.today()
        if not settings.has_ai_key:
            print(
                "Pro čtení reálných PDF v inbox_flyers/ nastavte AI_API_KEY v souboru .env.",
                file=sys.stderr,
            )
            return 1
        notifier = AlertNotifier(settings.alert_webhook_url)
        with KompasDB(settings.sqlite_path) as db:
            db.initialize()
            flyers = LocalInboxAdapter().consume_inbox_flyers(db, as_of=as_of_date)
            if not flyers:
                print("[Cenový Kompas] Složka inbox_flyers/ neobsahuje žádné nové PDF.")
                return 0
            guard = BudgetGuard(
                db=db,
                max_monthly_czk=settings.max_monthly_estimated_czk,
                max_pages_per_run=settings.max_pages_per_run,
            )
            f_cnt, app_cnt, q_cnt = ingest_discovered_flyers(
                db,
                flyers,
                settings=settings,
                ai_client=AIClient(settings),
                budget_guard=guard,
                notifier=notifier,
                as_of=as_of_date,
            )
            if f_cnt > 0:
                export_static_api(
                    db,
                    live_dir=FRONTEND_API_V1_DIR,
                    as_of=as_of_date,
                    data_mode="live",
                    budget_limit_czk=settings.max_monthly_estimated_czk,
                    notifier=notifier,
                )
            print(
                f"[Cenový Kompas] Zpracováno letáků z inboxu: {f_cnt} "
                f"(schváleno {app_cnt}, v karanténě {q_cnt})."
            )
        return 0

    if args.command == "add-receipt":
        obs_date = args.date or date.today().isoformat()
        with KompasDB(settings.sqlite_path) as db:
            db.initialize()
            prod_id, ev_id = ingest_single_receipt_price(
                db,
                price_zone_id=args.zone,
                raw_name=args.name,
                package_text=args.package,
                price_czk=float(args.price),
                observed_date=obs_date,
                category_slug=args.category,
                brand=args.brand,
                ean=args.ean,
                is_per_100g=bool(args.per_100g),
            )
            export_static_api(
                db,
                live_dir=FRONTEND_API_V1_DIR,
                data_mode="live" if settings.has_ai_key else "demo",
                budget_limit_czk=settings.max_monthly_estimated_czk,
            )
            print(
                f"[Cenový Kompas] Běžná cena uložena (produkt={prod_id}, záznam=#{ev_id}) "
                "a JSON API bylo aktualizováno."
            )
        return 0

    if args.command == "stats":
        today_iso = date.today().isoformat()
        month_key = today_iso[:7]
        with KompasDB(settings.sqlite_path) as db:
            db.initialize()
            prod_cnt = len(db.list_all_products())
            ev_cnt = db.connection.execute(
                "SELECT COUNT(*) FROM price_events"
            ).fetchone()[0]
            flyers_cnt = db.connection.execute(
                "SELECT COUNT(*) FROM ingested_flyers"
            ).fetchone()[0]
            quar_cnt = len(db.list_quarantine(unresolved_only=True))
            spent = db.get_monthly_ai_cost_czk(month_key)

        print("=== CENOVÝ KOMPAS – PŘEHLED DATABÁZE ===")
        print(f"Databáze SQLite:        {settings.sqlite_path}")
        print(f"Zpracované letáky:      {flyers_cnt}")
        print(f"Unikátní produkty:      {prod_cnt}")
        print(f"Cenové intervaly celkem:{ev_cnt}")
        print(f"Položky v karanténě:    {quar_cnt}")
        print(
            f"AI rozpočet ({month_key}):  {spent:.2f} Kč / "
            f"{settings.max_monthly_estimated_czk:.2f} Kč"
        )
        return 0

    if args.command == "reconcile-products":
        dry_run = not bool(args.apply)
        with KompasDB(settings.sqlite_path) as db:
            db.initialize()
            report = reconcile_database_with_matcher_v3(db, dry_run=dry_run)
        mode_label = "DRY-RUN (bez zápisu)" if dry_run else "APLIKOVÁNO"
        print(f"=== MATCHER V3 RECONCILE – {mode_label} ===")
        print(f"Produktů před / po:         {report.products_before} -> {report.products_after}")
        print(
            f"Účtenkových událostí:       {report.receipt_events_before} "
            f"-> {report.receipt_events_after}"
        )
        print(f"Opravených rolí (NxY m):    {report.roll_events_fixed}")
        print(f"Odpojených řetězců (split): {report.chains_split}")
        print(f"Rozdělených událostí (vel.):{report.same_chain_events_split}")
        print(f"Odstraněných konflikt. al.: {report.stale_aliases_removed}")
        print(f"Sjednocených značek:        {report.brands_canonicalized}")
        print(f"Opravených názvů:           {report.names_repaired}")
        print(f"Sloučených duplicit:        {report.duplicates_merged}")
        print(f"Odstraněných prázdných pr.: {report.orphans_deleted}")
        if report.details:
            print("\n--- Detaily změn ---")
            for line in report.details:
                print(f"  {line}")
        return 0

    return 1


if __name__ == "__main__":
    raise SystemExit(main())
