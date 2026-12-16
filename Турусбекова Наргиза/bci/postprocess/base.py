"""Общие типы модуля коррекции контекста."""
from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass


@dataclass
class CorrectionResult:
    text: str                 # итоговое предложение
    source: str               # откуда оно: 'rules' | 'ollama' | 'anthropic' | 'rules (fallback: ...)'
    latency_ms: float = 0.0
    raw_words: tuple = ()     # то, что подавалось на вход


class BaseCorrector(ABC):
    name = "base"

    @abstractmethod
    def correct(self, words: list[str], history: list[str] | None = None) -> CorrectionResult:
        """words — распознанные слова; history — предыдущие озвученные фразы (контекст)."""
