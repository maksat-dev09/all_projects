"""Метрики качества декодирования."""
from __future__ import annotations


def word_error_rate(ref: list[str], hyp: list[str]) -> float:
    """WER = (замены + вставки + удаления) / len(ref) — расстояние Левенштейна по словам."""
    if not ref:
        return 0.0 if not hyp else 1.0
    prev = list(range(len(hyp) + 1))
    for i, r in enumerate(ref, start=1):
        cur = [i] + [0] * len(hyp)
        for j, h in enumerate(hyp, start=1):
            cost = 0 if r == h else 1
            cur[j] = min(prev[j] + 1,        # удаление
                         cur[j - 1] + 1,     # вставка
                         prev[j - 1] + cost)  # замена / совпадение
        prev = cur
    return prev[-1] / len(ref)
