"""Словарь декодера: «тишина» + базовые слова для вспомогательной коммуникации.

Класс 0 — отсутствие намеренной речи (покой). Остальные 20 — слова/команды,
выбранные так, чтобы из них можно было собрать частые бытовые фразы
(«Я хочу пить», «У меня болит голова», «Позовите врача, пожалуйста»).
"""
from __future__ import annotations

IDLE_TOKEN = "<тишина>"
IDLE = 0

WORDS: list[str] = [
    "я", "хочу", "пить", "есть", "спать", "домой", "болит", "голова",
    "помощь", "врач", "позови", "мама", "да", "нет", "спасибо", "привет",
    "пожалуйста", "холодно", "жарко", "свет",
]

VOCAB: list[str] = [IDLE_TOKEN] + WORDS
N_CLASSES: int = len(VOCAB)
WORD2IDX: dict[str, int] = {w: i for i, w in enumerate(VOCAB)}


def to_indices(words: list) -> list[int]:
    """Слова (str) или уже индексы (int) → список индексов словаря."""
    out: list[int] = []
    for w in words:
        if isinstance(w, (int,)):
            out.append(int(w))
        else:
            key = str(w).strip().lower()
            if key not in WORD2IDX:
                raise KeyError(f"Слово «{w}» отсутствует в словаре: {WORDS}")
            out.append(WORD2IDX[key])
    return out
