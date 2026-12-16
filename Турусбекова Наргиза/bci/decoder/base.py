"""Общий интерфейс декодеров (PyTorch-нейросеть и лёгкий NumPy-классификатор)."""
from __future__ import annotations

from abc import ABC, abstractmethod

import numpy as np


class BaseDecoder(ABC):
    backend: str = "base"

    @abstractmethod
    def predict_proba(self, windows: np.ndarray) -> np.ndarray:
        """windows: (B, каналы, время), УЖЕ отфильтрованные → вероятности (B, классы)."""

    def predict(self, windows: np.ndarray) -> np.ndarray:
        return self.predict_proba(windows).argmax(axis=1)

    @property
    def description(self) -> str:
        return self.backend
