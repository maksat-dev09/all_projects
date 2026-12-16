"""Кольцевой буфер «последние N секунд» для графика и анализа."""
from __future__ import annotations

import numpy as np


class RingBuffer:
    def __init__(self, n_channels: int, capacity: int) -> None:
        self.capacity = capacity
        self.buf = np.zeros((n_channels, capacity), dtype=np.float32)
        self.count = 0  # сколько отсчётов записано всего

    def append(self, x: np.ndarray) -> None:
        n = x.shape[1]
        if n == 0:
            return
        if n >= self.capacity:
            self.buf[:] = x[:, -self.capacity:]
        else:
            self.buf[:, :-n] = self.buf[:, n:]
            self.buf[:, -n:] = x
        self.count += n

    def get(self, n: int | None = None) -> np.ndarray:
        """Копия последних n (по умолчанию — всех накопленных) отсчётов."""
        valid = min(self.count, self.capacity)
        if n is not None:
            valid = min(valid, n)
        return self.buf[:, self.capacity - valid:].copy()
