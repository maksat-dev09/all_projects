"""Приём реального потока ЭЭГ/ECoG через Lab Streaming Layer (LSL).

LSL поддерживают OpenBCI, BrainFlow, g.tec, Emotiv, Muse, BioSemi и др.
Для проверки без железа запустите:  python tools/lsl_publish.py
"""
from __future__ import annotations

import numpy as np

from .base import SignalSource


class LSLSource(SignalSource):
    is_simulated = False

    def __init__(self, cfg, stream_type: str = "EEG", stream_name: str | None = None,
                 timeout: float = 10.0) -> None:
        try:
            import pylsl  # ленивый импорт: пакет нужен только для реального потока
        except ImportError as e:  # pragma: no cover
            raise RuntimeError("Для LSL установите пакет:  pip install pylsl") from e

        prop, value = ("name", stream_name) if stream_name else ("type", stream_type)
        if hasattr(pylsl, "resolve_byprop"):
            streams = pylsl.resolve_byprop(prop, value, timeout=timeout)
        else:  # более новые версии pylsl
            streams = pylsl.resolve_stream(prop, value, 1, timeout)
        if not streams:
            raise RuntimeError(f"LSL-поток ({prop}={value}) не найден за {timeout} с")

        self.inlet = pylsl.StreamInlet(streams[0], max_buflen=5)
        info = self.inlet.info()
        src_fs, src_ch = info.nominal_srate(), info.channel_count()

        # Модель обучена под конкретную частоту дискретизации — не «чиним» молча.
        if src_fs and abs(src_fs - cfg.fs) > 1e-6:
            raise RuntimeError(
                f"Частота потока {src_fs} Гц не равна cfg.fs={cfg.fs} Гц. "
                "Измените BCIConfig.fs и переобучите модель (python train.py).")
        if src_ch < cfg.n_channels:
            raise RuntimeError(f"В потоке {src_ch} каналов, а модели нужно {cfg.n_channels}")

        self.fs = cfg.fs
        self.n_channels = cfg.n_channels
        self.stream_name = info.name()

    def read(self, n: int) -> np.ndarray:
        # Блокируемся до 0.2 с: это же и задаёт темп конвейера.
        samples, _ts = self.inlet.pull_chunk(timeout=0.2, max_samples=n)
        if not samples:
            return np.zeros((self.n_channels, 0), dtype=np.float32)
        arr = np.asarray(samples, dtype=np.float32).T  # (каналы_потока, m)
        return arr[: self.n_channels]

    def close(self) -> None:
        try:
            self.inlet.close_stream()
        except Exception:  # noqa: BLE001
            pass
