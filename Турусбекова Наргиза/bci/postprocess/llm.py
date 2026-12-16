"""Коррекция контекста с помощью языковой модели (LLM) + страховка правилами.

Бэкенды:
  • OllamaCorrector    — локальная модель через Ollama (данные не покидают компьютер);
  • AnthropicCorrector — облачный Claude (нужны пакет anthropic и ANTHROPIC_API_KEY;
                         распознанный текст уходит в облако — учитывайте приватность);
  • HybridCorrector    — пробует LLM, проверяет ответ и при любой проблеме
                         (нет сети, таймаут, «галлюцинация») откатывается на RuleCorrector.

Для вспомогательной коммуникации критично, чтобы модель НЕ придумывала смысл.
Поэтому (1) промпт запрещает добавлять новое содержание, (2) ответ проверяется
функцией validate_llm_output, (3) в интерфейсе пользователь видит и сырые слова,
и итоговую фразу и может не озвучивать её, если она неверна.
"""
from __future__ import annotations

import json
import os
import re
import time
import urllib.request

from .base import BaseCorrector, CorrectionResult
from .rules import RuleCorrector

SYSTEM_PROMPT = (
    "Ты — модуль постобработки нейрокомпьютерного интерфейса для человека, который не может говорить. "
    "Тебе дают список слов, распознанных декодером мозговой активности; в нём возможны ошибки, "
    "повторы, пропуски служебных слов и неверный порядок. "
    "Построй ОДНО короткое грамматически правильное предложение на русском языке. "
    "Правила: используй только переданные слова, можно менять их форму и добавлять "
    "только необходимые служебные слова (местоимения, предлоги, частицы). "
    "Не добавляй нового смысла, не отвечай на вопросы, не поясняй. "
    "Верни ТОЛЬКО само предложение, без кавычек и markdown."
)


def build_user_prompt(words: list[str], history: list[str] | None) -> str:
    ctx = ""
    if history:
        ctx = "Предыдущие фразы пользователя (контекст): " + " | ".join(history[-2:]) + "\n"
    return f"{ctx}Распознанные слова: {', '.join(words)}\nПредложение:"


def validate_llm_output(text: str, words: list[str]) -> str | None:
    """Очищает ответ LLM и возвращает его, если он правдоподобен; иначе None."""
    if not text:
        return None
    text = text.strip().splitlines()[0].strip().strip("\"'«»`").strip()
    if not text or len(text) > 200 or not re.search(r"[а-яё]", text.lower()):
        return None
    # Защита от «галлюцинаций»: хотя бы половина значимых слов должна встретиться
    # в ответе (сравниваем основы — первые len-2 букв, т.к. слова склоняются).
    low = text.lower()
    significant = [w for w in words if len(w) >= 3]
    if significant:
        hits = sum(1 for w in significant if w[: max(3, len(w) - 2)] in low)
        if hits < (len(significant) + 1) // 2:
            return None
    return text


# ------------------------------------------------------------------------ бэкенды
class OllamaCorrector(BaseCorrector):
    name = "ollama"

    def __init__(self, model: str | None = None, url: str | None = None, timeout: float = 8.0) -> None:
        self.model = model or os.environ.get("BCI_OLLAMA_MODEL", "qwen2.5:3b")
        self.url = (url or os.environ.get("BCI_OLLAMA_URL", "http://localhost:11434")).rstrip("/")
        self.timeout = timeout

    def is_available(self) -> bool:
        try:
            with urllib.request.urlopen(self.url + "/api/tags", timeout=0.5):
                return True
        except Exception:  # noqa: BLE001
            return False

    def correct(self, words, history=None) -> CorrectionResult:
        t0 = time.perf_counter()
        payload = {
            "model": self.model, "system": SYSTEM_PROMPT, "stream": False,
            "prompt": build_user_prompt(words, history),
            "options": {"temperature": 0.1, "num_predict": 60},
        }
        req = urllib.request.Request(self.url + "/api/generate", data=json.dumps(payload).encode(),
                                     headers={"Content-Type": "application/json"})
        with urllib.request.urlopen(req, timeout=self.timeout) as r:
            text = json.loads(r.read().decode())["response"]
        return CorrectionResult(text, "ollama", (time.perf_counter() - t0) * 1000.0, tuple(words))


class AnthropicCorrector(BaseCorrector):
    name = "anthropic"

    def __init__(self, model: str | None = None, timeout: float = 8.0) -> None:
        self.model = model or os.environ.get("BCI_CLAUDE_MODEL", "claude-haiku-5-5")
        self.timeout = timeout
        self._client = None

    @staticmethod
    def is_available() -> bool:
        if not os.environ.get("ANTHROPIC_API_KEY"):
            return False
        try:
            import anthropic  # noqa: F401
            return True
        except ImportError:
            return False

    def correct(self, words, history=None) -> CorrectionResult:
        t0 = time.perf_counter()
        if self._client is None:
            import anthropic
            self._client = anthropic.Anthropic(timeout=self.timeout)
        msg = self._client.messages.create(
            model=self.model, max_tokens=100, system=SYSTEM_PROMPT,
            messages=[{"role": "user", "content": build_user_prompt(words, history)}])
        text = "".join(b.text for b in msg.content if getattr(b, "type", "") == "text")
        return CorrectionResult(text, "anthropic", (time.perf_counter() - t0) * 1000.0, tuple(words))


class HybridCorrector(BaseCorrector):
    """LLM с проверкой ответа и откатом на правила."""

    def __init__(self, primary: BaseCorrector | None = None, fallback: BaseCorrector | None = None) -> None:
        self.primary = primary
        self.fallback = fallback or RuleCorrector()
        self.name = primary.name if primary else "rules"

    def correct(self, words, history=None) -> CorrectionResult:
        words = [w for w in words if w]
        if not words:
            return CorrectionResult("", "empty", 0.0, ())
        if self.primary is None:
            return self.fallback.correct(words, history)
        t0 = time.perf_counter()
        try:
            res = self.primary.correct(words, history)
            clean = validate_llm_output(res.text, words)
            if clean:
                res.text = clean
                return res
            reason = "ответ LLM не прошёл проверку"
        except Exception as e:  # noqa: BLE001 — сеть, таймаут, ключ и т. п.
            reason = f"{type(e).__name__}"
        res = self.fallback.correct(words, history)
        res.source = f"rules (откат: {reason})"
        res.latency_ms = (time.perf_counter() - t0) * 1000.0
        return res


def make_corrector(kind: str = "auto") -> BaseCorrector:
    """kind: 'rules' | 'ollama' | 'anthropic' | 'auto' (локальный Ollama → Claude → правила)."""
    if kind == "rules":
        return HybridCorrector(None)
    if kind == "ollama":
        return HybridCorrector(OllamaCorrector())
    if kind == "anthropic":
        return HybridCorrector(AnthropicCorrector())
    ollama = OllamaCorrector()
    if ollama.is_available():
        return HybridCorrector(ollama)
    if AnthropicCorrector.is_available():
        return HybridCorrector(AnthropicCorrector())
    return HybridCorrector(None)
