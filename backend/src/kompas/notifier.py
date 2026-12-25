"""Odesílání upozornění správci při zásahu Circuit Breakeru, finanční brzdy nebo selhání buildu."""

from __future__ import annotations

import logging
from dataclasses import dataclass
from typing import Literal

import httpx

from kompas.db import utc_now_iso

logger = logging.getLogger(__name__)
AlertSeverity = Literal["warning", "error", "critical"]


@dataclass(frozen=True, slots=True)
class AlertEvent:
    """Záznam jednoho odeslaného nebo zalogovaného upozornění."""

    timestamp: str
    severity: AlertSeverity
    title: str
    message: str
    delivered_via_webhook: bool


class AlertNotifier:
    """Bezpečný odesílatel upozornění do logu a na volitelný Discord/Slack/Telegram webhook."""

    def __init__(
        self,
        webhook_url: str = "",
        *,
        transport: httpx.BaseTransport | None = None,
        timeout_seconds: float = 10.0,
    ) -> None:
        self.webhook_url = webhook_url.strip()
        self._transport = transport
        self._timeout = timeout_seconds
        self.events: list[AlertEvent] = []

    def send_alert(
        self,
        *,
        severity: AlertSeverity,
        title: str,
        message: str,
    ) -> AlertEvent:
        """Zaloguje varování a pokud je nastaven `ALERT_WEBHOOK_URL`, odešle HTTP POST."""
        ts = utc_now_iso()
        logger.warning("[KOMPAS ALERT | %s] %s — %s", severity.upper(), title, message)

        delivered = False
        if self.webhook_url:
            text_line = f"**[Cenový Kompas – {severity.upper()}] {title}**\n{message}"
            payload = {
                "content": text_line,  # Discord webhook kompatibilní pole
                "text": text_line,     # Slack / obecný webhook kompatibilní pole
            }
            try:
                with httpx.Client(
                    transport=self._transport, timeout=self._timeout
                ) as client:
                    resp = client.post(self.webhook_url, json=payload)
                    delivered = resp.status_code < 400
            except httpx.HTTPError as exc:
                logger.warning("Nepodařilo se doručit webhook upozornění: %s", exc)

        event = AlertEvent(
            timestamp=ts,
            severity=severity,
            title=title,
            message=message,
            delivered_via_webhook=delivered,
        )
        self.events.append(event)
        return event
