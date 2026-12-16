"""Предобработка окон и признаки.

preprocess_windows используется ОДИНАКОВО и для нейросети, и для лёгкого
декодера, и при обучении, и в реальном времени.
"""
from __future__ import annotations

import numpy as np

# Полосы 5–37 Гц с шагом 2 Гц (16 полос) — логарифм мощности в каждой полосе.
BAND_EDGES = np.arange(5.0, 38.0, 2.0)


def preprocess_windows(x: np.ndarray) -> np.ndarray:
    """(B, C, T) → (B, C, T): центрирование, общий средний референс (CAR), масштаб.

    • убираем среднее по времени (остаточное смещение);
    • CAR: вычитаем среднее по каналам — гасит общую для всех электродов помеху;
    • делим на общее СКО окна, чтобы модель не зависела от абсолютной амплитуды
      (она у реальных устройств произвольна: мкВ, нВ, усиление и т. д.).
    """
    x = np.asarray(x, dtype=np.float32)
    x = x - x.mean(axis=-1, keepdims=True)
    x = x - x.mean(axis=1, keepdims=True)
    scale = x.std(axis=(1, 2), keepdims=True) + 1e-6
    return (x / scale).astype(np.float32)


def band_power_features(x_pre: np.ndarray, fs: int) -> np.ndarray:
    """(B, C, T) предобработанные окна → (B, C * n_полос) лог-мощности по полосам."""
    B, C, T = x_pre.shape
    spec = np.fft.rfft(x_pre * np.hanning(T)[None, None, :], axis=-1)
    power = (spec.real ** 2 + spec.imag ** 2)                       # (B, C, F)
    freqs = np.fft.rfftfreq(T, 1.0 / fs)
    lo, hi = BAND_EDGES[:-1], BAND_EDGES[1:]
    mask = ((freqs[None, :] >= lo[:, None]) & (freqs[None, :] < hi[:, None])).astype(np.float32)
    band = power @ mask.T                                            # (B, C, полосы)
    return np.log10(band + 1e-8).reshape(B, -1).astype(np.float32)
