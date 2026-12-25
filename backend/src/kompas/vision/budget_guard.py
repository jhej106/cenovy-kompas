"""Měsíční a běhová finanční brzda pro volání Vision AI a AI Rozhodčího.

PROČ TENTO MODUL EXISTUJE:
Začátečník se nejvíc obává, aby automatický skript na pozadí omylem neutratil
stovky korun (např. kdyby obchodník nahrál 600stránkový katalog zahradního nábytku
nebo kdyby se skript zacyklil). `BudgetGuard` funguje jako jistič v bytě:
1. Před každým dotazem na AI zkontroluje dosavadní útratu v SQLite (`ai_budget_ledger`).
2. Pokud by součet za aktuální měsíc překročil `MAX_MONTHLY_ESTIMATED_CZK` (výchozí 80 Kč,
   tedy s bezpečnou rezervou pod 100 Kč), další volání AI okamžitě zastaví.
3. Stejně tak v jednom běhu nepustí víc než `MAX_PAGES_PER_RUN` (180) stránek.
"""

from __future__ import annotations

from dataclasses import dataclass

from kompas.db import KompasDB, utc_now_iso

# Konzervativní kurz USD -> CZK s rezervou pro výpočet odhadu nákladů
USD_TO_CZK_SAFETY_RATE: float = 24.5

# Orientační ceník (USD za 1 000 000 tokenů): (vstup_usd_1m, vystup_usd_1m)
# Používáme konzervativní ceníkové sazby (na Free Tieru Google AI Studia je cena 0 Kč).
MODEL_PRICING_USD_PER_1M: dict[str, tuple[float, float]] = {
    "gemini-3.5-flash-lite": (0.30, 2.50),
    "gemini-3.1-flash-lite": (0.25, 1.50),
    "gemini-3-flash-preview": (0.50, 3.00),
    "gemini-3.8-flash": (1.50, 7.50),
    "gemini-3.6-flash": (1.50, 7.50),
    "gemini-2.5-flash-lite": (0.10, 0.40),
    "gemini-2.5-flash": (0.30, 2.50),
    "gpt-4o-mini": (0.15, 0.60),
    "gpt-4.1-mini": (0.40, 1.60),
    "gpt-4.1-nano": (0.10, 0.40),
}
DEFAULT_FALLBACK_USD_PER_1M: tuple[float, float] = (0.50, 3.00)


class BudgetExceededError(RuntimeError):
    """Vyvoláno, když měsíční odhad nákladů AI dosáhne nastaveného stropu v Kč."""


class RunPageLimitExceededError(RuntimeError):
    """Vyvoláno, když počet stránek v jednom běhu překročí bezpečnostní limit."""


def estimate_ai_cost_czk(
    model_name: str,
    *,
    input_tokens: int,
    output_tokens: int,
) -> float:
    """Spočítá konzervativní odhad ceny jednoho AI volání v českých korunách."""
    normalized = model_name.strip().lower()
    in_rate, out_rate = DEFAULT_FALLBACK_USD_PER_1M
    for known_key, rates in MODEL_PRICING_USD_PER_1M.items():
        if known_key in normalized:
            in_rate, out_rate = rates
            break

    usd_cost = (max(0, input_tokens) / 1_000_000.0) * in_rate + (
        max(0, output_tokens) / 1_000_000.0
    ) * out_rate
    return round(usd_cost * USD_TO_CZK_SAFETY_RATE, 6)


@dataclass
class BudgetGuard:
    """Hlídač měsíčního rozpočtu v Kč a denního/běhového počtu stránek."""

    db: KompasDB
    max_monthly_czk: float = 80.0
    max_pages_per_run: int = 180
    pages_processed_in_run: int = 0

    def current_month_key(self, timestamp_iso: str | None = None) -> str:
        ts = timestamp_iso or utc_now_iso()
        return ts[:7]

    def get_spent_czk(self, month_key: str | None = None) -> float:
        key = month_key or self.current_month_key()
        return self.db.get_monthly_ai_cost_czk(key)

    def get_remaining_czk(self, month_key: str | None = None) -> float:
        return max(0.0, round(self.max_monthly_czk - self.get_spent_czk(month_key), 4))

    def assert_can_process_pages(
        self,
        page_count_to_add: int = 1,
        *,
        estimated_next_call_czk: float = 0.02,
        month_key: str | None = None,
    ) -> None:
        """Ověří jak měsíční limit v Kč, tak limit stránek na jeden běh."""
        key = month_key or self.current_month_key()
        spent = self.get_spent_czk(key)

        if spent >= self.max_monthly_czk or (
            spent + estimated_next_call_czk > self.max_monthly_czk
        ):
            raise BudgetExceededError(
                f"Finanční brzda AI aktivována pro měsíc {key}: "
                f"vyčerpáno {spent:.2f} Kč z limitu {self.max_monthly_czk:.2f} Kč."
            )

        if self.pages_processed_in_run + page_count_to_add > self.max_pages_per_run:
            raise RunPageLimitExceededError(
                f"Překročen bezpečnostní limit stránek na jeden běh: "
                f"{self.pages_processed_in_run + page_count_to_add} > {self.max_pages_per_run}."
            )

    def assert_can_call_referee(
        self,
        *,
        estimated_call_czk: float = 0.05,
        month_key: str | None = None,
    ) -> None:
        """Ověří měsíční limit v Kč před dávkovým dotazem na AI Rozhodčího."""
        key = month_key or self.current_month_key()
        spent = self.get_spent_czk(key)
        if spent >= self.max_monthly_czk or (
            spent + estimated_call_czk > self.max_monthly_czk
        ):
            raise BudgetExceededError(
                f"Finanční brzda AI Rozhodčího aktivována pro měsíc {key}: "
                f"vyčerpáno {spent:.2f} Kč z limitu {self.max_monthly_czk:.2f} Kč."
            )

    def record_vision_call(
        self,
        *,
        model_name: str,
        input_tokens: int,
        output_tokens: int,
        pages_count: int,
        run_timestamp: str | None = None,
    ) -> float:
        """Zapíše spotřebované tokeny Vision AI do SQLite a navýší počítadlo stránek."""
        cost_czk = estimate_ai_cost_czk(
            model_name, input_tokens=input_tokens, output_tokens=output_tokens
        )
        self.db.record_ai_usage(
            stage="vision_flyer",
            model_name=model_name,
            input_tokens=input_tokens,
            output_tokens=output_tokens,
            estimated_cost_czk=cost_czk,
            run_timestamp=run_timestamp,
        )
        self.pages_processed_in_run += max(0, pages_count)
        return cost_czk

    def record_referee_call(
        self,
        *,
        model_name: str,
        input_tokens: int,
        output_tokens: int,
        run_timestamp: str | None = None,
    ) -> float:
        """Zapíše spotřebu dávkového AI Rozhodčího do SQLite."""
        cost_czk = estimate_ai_cost_czk(
            model_name, input_tokens=input_tokens, output_tokens=output_tokens
        )
        self.db.record_ai_usage(
            stage="quality_referee",
            model_name=model_name,
            input_tokens=input_tokens,
            output_tokens=output_tokens,
            estimated_cost_czk=cost_czk,
            run_timestamp=run_timestamp,
        )
        return cost_czk
