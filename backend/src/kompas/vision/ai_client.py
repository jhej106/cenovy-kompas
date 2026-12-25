"""Abstraktní klient pro Google Gemini API i libovolné OpenAI-compatible API.

PROČ POSÍLÁME API KLÍČ V HTTP HLAVIČCE A NE V URL ADRESE:
U služby Gemini mnoho návodů dává klíč přímo do URL (`?key=AIza...`). Kdyby pak došlo
k chybě sítě, adresa v chybovém výpisu (logu GitHub Actions) by mohla prozradit váš
tajný klíč. Předání v hlavičce `x-goog-api-key` udrží URL v logu 100% čistou.
"""

from __future__ import annotations

import base64
import json
import re
from dataclasses import dataclass
from typing import Any

import httpx

from kompas.config import RuntimeSettings
from kompas.vision.budget_guard import estimate_ai_cost_czk

_FENCE_STRIP_RE = re.compile(r"^```(?:json)?\s*|\s*```$", flags=re.IGNORECASE)


class AIClientError(RuntimeError):
    """Chyba komunikace nebo parsování strukturované JSON odpovědi z AI API."""


@dataclass(frozen=True, slots=True)
class AIJSONResponse:
    """Strukturovaný výsledek jednoho volání AI včetně přesné spotřeby tokenů a Kč."""

    data: dict[str, Any]
    model_name: str
    input_tokens: int
    output_tokens: int
    estimated_cost_czk: float


def _parse_json_safely(raw_text: str) -> dict[str, Any]:
    cleaned = _FENCE_STRIP_RE.sub("", raw_text.strip()).strip()
    try:
        parsed = json.loads(cleaned)
    except json.JSONDecodeError as exc:
        raise AIClientError(f"AI nevrátila platný JSON objekt: {exc}") from exc

    if isinstance(parsed, dict):
        return parsed

    # Gemini občas u dávky více stránek nebo prázdné stránky vrátí kořenové pole `[...]`.
    # Bezpečně ho sjednocujeme do očekávaného slovníku, aby jedna stránka neshodila běh.
    if isinstance(parsed, list):
        if not parsed:
            return {"items": []}
        dict_elems = [el for el in parsed if isinstance(el, dict)]
        if dict_elems and any("items" in el for el in dict_elems):
            merged_items: list[Any] = []
            valid_from: str | None = None
            valid_to: str | None = None
            for page_obj in dict_elems:
                if not valid_from and isinstance(page_obj.get("page_validity_from"), str):
                    valid_from = page_obj["page_validity_from"]
                if not valid_to and isinstance(page_obj.get("page_validity_to"), str):
                    valid_to = page_obj["page_validity_to"]
                page_items = page_obj.get("items")
                if isinstance(page_items, list):
                    merged_items.extend(page_items)
            return {
                "page_validity_from": valid_from,
                "page_validity_to": valid_to,
                "items": merged_items,
            }
        if dict_elems and any("verdict" in el for el in dict_elems):
            return {"verdicts": dict_elems}
        return {"items": dict_elems}

    raise AIClientError("Kořenová struktura JSON odpovědi AI musí být objekt ({...}) nebo pole.")


class AIClient:
    """Sjednocený klient pro Vision extrakci letáků i textového AI Rozhodčího."""

    def __init__(
        self,
        settings: RuntimeSettings,
        *,
        transport: httpx.BaseTransport | None = None,
        timeout_seconds: float = 90.0,
    ) -> None:
        self.settings = settings
        self._transport = transport
        self._timeout = timeout_seconds

    def _ensure_api_key(self) -> str:
        key = self.settings.ai_api_key.strip()
        if not key:
            raise AIClientError(
                "Chybí AI_API_KEY. Nastavte klíč v .env / GitHub Secrets nebo použijte Demo režim."
            )
        return key

    def generate_vision_json(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        jpeg_images: list[bytes],
        model_override: str | None = None,
        response_schema: dict[str, Any] | None = None,
    ) -> AIJSONResponse:
        """Odešle 1–2 komprimované JPEG stránky letáku a vrátí strukturovaný JSON."""
        model = model_override or self.settings.ai_model_vision
        return self._dispatch(
            model=model,
            system_prompt=system_prompt,
            user_prompt=user_prompt,
            jpeg_images=jpeg_images,
            response_schema=response_schema,
        )

    def generate_text_json(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        model_override: str | None = None,
        response_schema: dict[str, Any] | None = None,
    ) -> AIJSONResponse:
        """Odešle čistě textový dávkový dotaz (pro Fázi 4 – AI Rozhodčí) a vrátí JSON."""
        model = model_override or self.settings.ai_model_referee
        return self._dispatch(
            model=model,
            system_prompt=system_prompt,
            user_prompt=user_prompt,
            jpeg_images=[],
            response_schema=response_schema,
        )

    def _dispatch(
        self,
        *,
        model: str,
        system_prompt: str,
        user_prompt: str,
        jpeg_images: list[bytes],
        response_schema: dict[str, Any] | None = None,
    ) -> AIJSONResponse:
        api_key = self._ensure_api_key()
        provider = self.settings.ai_provider.lower()

        with httpx.Client(transport=self._transport, timeout=self._timeout) as client:
            if provider == "gemini":
                return self._call_gemini(
                    client=client,
                    api_key=api_key,
                    model=model,
                    system_prompt=system_prompt,
                    user_prompt=user_prompt,
                    jpeg_images=jpeg_images,
                    response_schema=response_schema,
                )
            if provider in {"openai", "openai_compatible"}:
                return self._call_openai_compatible(
                    client=client,
                    api_key=api_key,
                    model=model,
                    system_prompt=system_prompt,
                    user_prompt=user_prompt,
                    jpeg_images=jpeg_images,
                )
            raise AIClientError(
                f"Nepodporovaný AI_PROVIDER '{self.settings.ai_provider}'. "
                "Použijte 'gemini' nebo 'openai_compatible'."
            )

    def _call_gemini(
        self,
        *,
        client: httpx.Client,
        api_key: str,
        model: str,
        system_prompt: str,
        user_prompt: str,
        jpeg_images: list[bytes],
        response_schema: dict[str, Any] | None = None,
    ) -> AIJSONResponse:
        base = (
            self.settings.ai_base_url.rstrip("/")
            if self.settings.ai_base_url
            else "https://generativelanguage.googleapis.com/v1beta"
        )
        url = f"{base}/models/{model}:generateContent"

        parts: list[dict[str, Any]] = [{"text": user_prompt}]
        for img_bytes in jpeg_images:
            parts.append(
                {
                    "inline_data": {
                        "mime_type": "image/jpeg",
                        "data": base64.b64encode(img_bytes).decode("ascii"),
                    }
                }
            )

        generation_config: dict[str, Any] = {
            "temperature": 0.1,
            "maxOutputTokens": 8192,
            "responseMimeType": "application/json",
        }
        if response_schema is not None:
            generation_config["responseSchema"] = response_schema

        payload: dict[str, Any] = {
            "system_instruction": {"parts": [{"text": system_prompt}]},
            "contents": [{"role": "user", "parts": parts}],
            "generationConfig": generation_config,
        }

        resp = client.post(
            url,
            headers={
                "x-goog-api-key": api_key,
                "Content-Type": "application/json",
            },
            json=payload,
        )
        if resp.status_code >= 400:
            raise AIClientError(
                f"Gemini API vrátilo HTTP {resp.status_code} pro model '{model}'."
            )

        body = resp.json()
        candidates = body.get("candidates") or []
        if not candidates:
            raise AIClientError("Gemini API nevrátilo žádného kandidáta odpovědi.")
        content_parts = (candidates[0].get("content") or {}).get("parts") or []
        raw_text = "".join(str(p.get("text", "")) for p in content_parts)

        usage = body.get("usageMetadata") or {}
        fallback_in = max(100, len(system_prompt + user_prompt) // 4 + 850 * len(jpeg_images))
        in_tokens = int(usage.get("promptTokenCount") or fallback_in)
        out_tokens = int(
            usage.get("candidatesTokenCount") or max(50, len(raw_text) // 4)
        )

        parsed = _parse_json_safely(raw_text)
        cost_czk = estimate_ai_cost_czk(
            model, input_tokens=in_tokens, output_tokens=out_tokens
        )
        return AIJSONResponse(
            data=parsed,
            model_name=model,
            input_tokens=in_tokens,
            output_tokens=out_tokens,
            estimated_cost_czk=cost_czk,
        )

    def _call_openai_compatible(
        self,
        *,
        client: httpx.Client,
        api_key: str,
        model: str,
        system_prompt: str,
        user_prompt: str,
        jpeg_images: list[bytes],
    ) -> AIJSONResponse:
        base = (
            self.settings.ai_base_url.rstrip("/")
            if self.settings.ai_base_url
            else "https://api.openai.com/v1"
        )
        url = f"{base}/chat/completions"

        user_content: list[dict[str, Any]] | str
        if jpeg_images:
            blocks: list[dict[str, Any]] = [{"type": "text", "text": user_prompt}]
            for img_bytes in jpeg_images:
                b64 = base64.b64encode(img_bytes).decode("ascii")
                blocks.append(
                    {
                        "type": "image_url",
                        "image_url": {
                            "url": f"data:image/jpeg;base64,{b64}",
                            "detail": "high",
                        },
                    }
                )
            user_content = blocks
        else:
            user_content = user_prompt

        payload: dict[str, Any] = {
            "model": model,
            "temperature": 0.1,
            "response_format": {"type": "json_object"},
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_content},
            ],
        }

        resp = client.post(
            url,
            headers={
                "Authorization": f"Bearer {api_key}",
                "Content-Type": "application/json",
            },
            json=payload,
        )
        if resp.status_code >= 400:
            raise AIClientError(
                f"OpenAI-compatible API vrátilo HTTP {resp.status_code} pro model '{model}'."
            )

        body = resp.json()
        choices = body.get("choices") or []
        if not choices:
            raise AIClientError("OpenAI-compatible API nevrátilo žádnou volbu v 'choices'.")
        raw_text = str((choices[0].get("message") or {}).get("content") or "")

        usage = body.get("usage") or {}
        fallback_in = max(100, len(system_prompt + user_prompt) // 4 + 850 * len(jpeg_images))
        in_tokens = int(usage.get("prompt_tokens") or fallback_in)
        out_tokens = int(
            usage.get("completion_tokens") or max(50, len(raw_text) // 4)
        )

        parsed = _parse_json_safely(raw_text)
        cost_czk = estimate_ai_cost_czk(
            model, input_tokens=in_tokens, output_tokens=out_tokens
        )
        return AIJSONResponse(
            data=parsed,
            model_name=model,
            input_tokens=in_tokens,
            output_tokens=out_tokens,
            estimated_cost_czk=cost_czk,
        )
