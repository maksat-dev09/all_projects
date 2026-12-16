"""Общий интерфейс источника сигнала (симулятор, LSL, файл, реальный имплант...)."""
from __future__ import annotations

from abc import ABC, abstractmethod

import numpy as np


class SignalSource(ABC):
    """Источник многоканальных данных.

    Контракт: read(n) возвращает массив формы (n_channels, m), где m <= n
    (m может быть 0, если данных пока нет), dtype=float32.
    """

    fs: int
    n_channels: int
    is_simulated: bool = False

    @abstractmethod
    def read(self, n: int) -> np.ndarray:
        ...

    def close(self) -> None:  # noqa: B027 — необязательный метод
        """Освободить ресурсы (сокеты, потоки)."""

    # Следующие методы осмысленны только для симулятора.
    def queue_phrase(self, words: list) -> None:
        raise NotImplementedError("Этот источник не умеет «думать» фразы")

    @property
    def is_busy(self) -> bool:
        return False
