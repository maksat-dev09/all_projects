"""Фильтрация сигнала в реальном времени.

Каскад (SOS-секции — численно устойчивее, чем полиномы b/a):
  1. Полосовой фильтр Баттерворта 1–40 Гц
     • убирает медленный дрейф электродов (< 1 Гц) и высокочастотные помехи (> 40 Гц);
  2. Режекторный (notch) фильтр 50 Гц — подавляет сетевую наводку.

Фильтр потоковый (причинный): состояние (zi) хранится между вызовами, поэтому
порции данных можно подавать по 25 отсчётов без разрывов на стыках. Это те же
самые фильтры и при обучении, и при онлайн-работе — расхождения train/serve нет.
"""
from __future__ import annotations

import threading

import numpy as np
from scipy import signal


class StreamingFilter:
    def __init__(self, fs: int, n_channels: int, low: float = 1.0, high: float = 40.0,
                 order: int = 4, notch_hz: float = 50.0, notch_q: float = 30.0,
                 bandpass: bool = True, notch: bool = True) -> None:
        self.fs = fs
        self.n_channels = n_channels
        self.low, self.high, self.order = low, high, order
        self.notch_hz, self.notch_q = notch_hz, notch_q
        self.use_bandpass = bandpass
        self.use_notch = notch
        self._lock = threading.Lock()   # configure() вызывается из UI, process() — из потока конвейера
        self._build()

    @classmethod
    def from_config(cls, cfg, bandpass: bool = True, notch: bool = True) -> "StreamingFilter":
        return cls(cfg.fs, cfg.n_channels, cfg.band_low, cfg.band_high,
                   cfg.filter_order, cfg.notch_hz, cfg.notch_q, bandpass, notch)

    # ------------------------------------------------------------------ сборка
    def _build(self) -> None:
        sections = []
        if self.use_bandpass:
            sections.append(signal.butter(self.order, [self.low, self.high],
                                          btype="bandpass", fs=self.fs, output="sos"))
        if self.use_notch:
            b, a = signal.iirnotch(self.notch_hz, self.notch_q, fs=self.fs)
            sections.append(signal.tf2sos(b, a))
        self.sos = np.vstack(sections) if sections else None
        self._zi = None  # состояние инициализируется по первому отсчёту

    def configure(self, bandpass: bool | None = None, notch: bool | None = None) -> None:
        """Включить/выключить звенья фильтра на лету (состояние сбрасывается)."""
        with self._lock:
            if bandpass is not None:
                self.use_bandpass = bandpass
            if notch is not None:
                self.use_notch = notch
            self._build()

    def reset(self) -> None:
        with self._lock:
            self._zi = None

    # ----------------------------------------------------------------- обработка
    def process(self, x: np.ndarray) -> np.ndarray:
        """x: (n_channels, n) → отфильтрованный массив той же формы."""
        with self._lock:
            if self.sos is None or x.shape[1] == 0:
                return x.astype(np.float32, copy=False)
            x = np.asarray(x, dtype=np.float64)
            if self._zi is None:
                # Начальное состояние «как будто сигнал всегда был равен первому
                # отсчёту» — убирает большой стартовый переходный процесс.
                zi0 = signal.sosfilt_zi(self.sos)               # (секции, 2)
                self._zi = zi0[:, None, :] * x[None, :, :1]     # (секции, каналы, 2)
            y, self._zi = signal.sosfilt(self.sos, x, axis=-1, zi=self._zi)
            return y.astype(np.float32)


def welch_psd(x: np.ndarray, fs: int) -> tuple[np.ndarray, np.ndarray]:
    """Спектральная плотность мощности (метод Уэлча) для одного канала."""
    nper = min(256, x.shape[-1])
    return signal.welch(x, fs=fs, nperseg=nper)
