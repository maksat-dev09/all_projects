"""Офлайн-коррекция без нейросетей: собирает связные предложения из слов словаря.

Работает всегда (без интернета и ключей) и служит страховкой для LLM:
если языковая модель недоступна или «сочинила» лишнее, берётся результат отсюда.

Что делает:
  1. убирает подряд идущие повторы («хочу хочу пить» → «хочу пить»);
  2. ищет в таблице шаблонов самые длинные наборы слов (порядок не важен —
     декодер мог выдать слова вперемешку), подставляет готовую грамматически
     верную фразу с нужным падежом/спряжением;
  3. оставшиеся слова собирает в простое предложение с заглавной буквы.
"""
from __future__ import annotations

import time

from .base import BaseCorrector, CorrectionResult

# Таблица «набор слов → предложение». Ключ — множество слов (порядок не важен).
_TEMPLATES: dict[frozenset, str] = {}


def _add(words: str, sentence: str) -> None:
    _TEMPLATES[frozenset(words.split())] = sentence


# --- желания и потребности
for _w in ("пить", "есть", "спать", "домой"):
    _add(f"я хочу {_w}", f"Я хочу {_w}.")
    _add(f"хочу {_w}", f"Я хочу {_w}.")
    _add(_w, f"Я хочу {_w}.")
# --- самочувствие
_add("болит голова", "У меня болит голова.")
_add("я болит голова", "У меня болит голова.")
_add("голова", "У меня болит голова.")
_add("болит", "Мне больно.")
_add("я холодно", "Мне холодно.")
_add("холодно", "Мне холодно.")
_add("я жарко", "Мне жарко.")
_add("жарко", "Мне жарко.")
# --- просьбы (с винительным падежом: врач → врача, мама → маму)
_add("позови врач", "Позовите врача, пожалуйста.")
_add("позови врач пожалуйста", "Позовите врача, пожалуйста.")
_add("врач пожалуйста", "Позовите врача, пожалуйста.")
_add("врач", "Мне нужен врач.")
_add("позови мама", "Позовите маму, пожалуйста.")
_add("позови мама пожалуйста", "Позовите маму, пожалуйста.")
_add("мама пожалуйста", "Позовите маму, пожалуйста.")
_add("мама", "Позовите маму, пожалуйста.")
_add("позови", "Позовите кого-нибудь, пожалуйста.")
_add("помощь", "Мне нужна помощь.")
_add("помощь пожалуйста", "Помогите, пожалуйста.")
_add("свет", "Включите свет, пожалуйста.")
_add("свет пожалуйста", "Включите свет, пожалуйста.")
# --- социальные реплики
_add("да", "Да.")
_add("нет", "Нет.")
_add("спасибо", "Спасибо.")
_add("привет", "Привет!")
_add("пожалуйста", "Пожалуйста.")

_MAX_SPAN = 3


def _dedupe(words: list[str]) -> list[str]:
    out: list[str] = []
    for w in words:
        if not out or out[-1] != w:
            out.append(w)
    return out


def _fallback(tokens: list[str]) -> str:
    """Слова, для которых нет шаблона: просто собираем в предложение."""
    s = " ".join(tokens)
    return s[:1].upper() + s[1:] + "."


class RuleCorrector(BaseCorrector):
    name = "rules"

    def correct(self, words: list[str], history: list[str] | None = None) -> CorrectionResult:
        t0 = time.perf_counter()
        tokens = _dedupe([w.strip().lower() for w in words if w and w.strip()])
        sentences: list[str] = []
        leftover: list[str] = []
        i = 0
        while i < len(tokens):
            matched = False
            for span in range(min(_MAX_SPAN, len(tokens) - i), 0, -1):
                chunk = tokens[i:i + span]
                if len(set(chunk)) == span and frozenset(chunk) in _TEMPLATES:
                    if leftover:
                        sentences.append(_fallback(leftover))
                        leftover = []
                    sentences.append(_TEMPLATES[frozenset(chunk)])
                    i += span
                    matched = True
                    break
            if not matched:
                leftover.append(tokens[i])
                i += 1
        if leftover:
            sentences.append(_fallback(leftover))
        text = " ".join(sentences)
        return CorrectionResult(text, "rules", (time.perf_counter() - t0) * 1000.0, tuple(words))
