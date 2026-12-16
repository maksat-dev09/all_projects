"""Генератор синтетических многоканальных сигналов ЭЭГ/ECoG.

Модель сигнала в каждом канале:

    x(t) = розовый шум 1/f (фон мозга)  +  общий для всех каналов шум
         + альфа-ритм 10 Гц (медленно меняющаяся амплитуда)
         + дрейф электродов (< 1 Гц)  +  сетевая наводка 50 Гц
         + белый шум датчиков          +  редкие артефакты (моргание/движение)
         + «нейронная подпись» слова   (только когда пользователь «думает» слово)

«Нейронная подпись» слова k — это детерминированный (по signature_seed) набор из
трёх частотных компонент 6–36 Гц с индивидуальным пространственным профилем по
каналам, умноженный на плавную огибающую (окно Ханна). Фаза и амплитуда меняются
от попытки к попытке (индуцированная, а не фазово-связанная активность).

ЧЕСТНО: это упрощённая игрушечная модель. Она нужна, чтобы отладить весь
программный конвейер. Реальные сигналы речевой моторной коры устроены сложнее
и требуют обучения под конкретного человека.
"""
from __future__ import annotations

import threading
from collections import deque

import numpy as np
from scipy.signal import lfilter

from ..vocabulary import N_CLASSES, to_indices
from .base import SignalSource

# Коэффициенты фильтра, превращающего белый шум в «розовый» (спектр ~1/f).
_PINK_B = np.array([0.049922035, -0.095993537, 0.050612699, -0.004408786])
_PINK_A = np.array([1.0, -2.494956002, 2.017265875, -0.522189400])
_N_COMP = 3  # число частотных компонент в подписи слова


def build_signatures(cfg, n_classes: int = N_CLASSES) -> tuple[np.ndarray, np.ndarray]:
    """«Словарь мозга»: частоты (K, 3) и пространственные веса (K, 3, C) для каждого слова.

    Генерируется детерминированно из cfg.signature_seed, поэтому обучение и
    демонстрация используют один и тот же «мозг».
    """
    grid = np.arange(6.0, 37.0, 2.0)  # допустимые частоты, Гц (все внутри 1–40 Гц)
    freqs = np.zeros((n_classes, _N_COMP))
    weights = np.zeros((n_classes, _N_COMP, cfg.n_channels))
    for k in range(1, n_classes):  # класс 0 — тишина, подписи у него нет
        rng = np.random.default_rng(cfg.signature_seed * 1000 + k)
        freqs[k] = np.sort(rng.choice(grid, size=_N_COMP, replace=False))
        w = rng.standard_normal((_N_COMP, cfg.n_channels))
        weights[k] = w / np.sqrt((w ** 2).mean(axis=1, keepdims=True))  # RMS = 1
    return freqs, weights


class _Segment:
    """Запланированный отрезок: тишина или «мысленное слово»."""
    __slots__ = ("class_id", "wave", "length", "pos")

    def __init__(self, class_id: int, wave: np.ndarray | None, length: int) -> None:
        self.class_id, self.wave, self.length, self.pos = class_id, wave, length, 0


class SignalSimulator(SignalSource):
    is_simulated = True

    def __init__(self, cfg, seed: int | None = None, snr_scale: float = 1.0,
                 mains: bool = True, artifacts: bool = True) -> None:
        self.cfg = cfg
        self.fs = cfg.fs
        self.n_channels = cfg.n_channels
        self.snr_scale = snr_scale   # множитель амплитуды подписи (регулируется из UI)
        self.mains_on = mains        # включить сетевую наводку
        self.artifacts_on = artifacts

        self.rng = np.random.default_rng(seed)
        self.freqs, self.weights = build_signatures(cfg)

        C = cfg.n_channels
        # Пространственные профили фоновых компонент (фиксируются для «пациента»).
        self._alpha_w = self.rng.uniform(0.3, 1.5, C)
        self._mains_w = self.rng.uniform(0.5, 1.5, C)
        self._drift_w = self.rng.uniform(0.5, 1.5, C)

        # Состояние фильтра розового шума (+1 строка — общий для всех каналов источник).
        self._zi = np.zeros((C + 1, 3))
        warm = lfilter(_PINK_B, _PINK_A, self.rng.standard_normal(20000))
        self._pink_scale = float(warm.std())          # чтобы шум имел единичный СКО
        _, self._zi = lfilter(_PINK_B, _PINK_A, self.rng.standard_normal((C + 1, 4000)),
                              axis=-1, zi=self._zi)

        self._t0 = 0                                   # номер следующего отсчёта потока
        self._pend = np.zeros((C, 0))                  # «хвосты» артефактов
        self._plan: deque[_Segment] = deque()
        self._cur: _Segment | None = None
        self._lock = threading.Lock()
        self.segment_log: deque = deque(maxlen=4000)   # (начало, конец, класс) в отсчётах
        self.last_label = 0

    # ------------------------------------------------------- планирование слов
    def _make_burst(self, class_id: int, n: int) -> np.ndarray:
        """Волна «мысленного слова» длиной n отсчётов, форма (каналы, n)."""
        f = self.freqs[class_id] + self.rng.normal(0.0, 0.4, _N_COMP)   # джиттер частоты
        ph = self.rng.uniform(0.0, 2 * np.pi, _N_COMP)                   # случайная фаза
        amp = self.rng.uniform(0.75, 1.25, _N_COMP)                      # вариативность
        t = np.arange(n) / self.fs
        comps = amp[:, None] * np.sin(2 * np.pi * f[:, None] * t[None, :] + ph[:, None])
        env = np.hanning(n)                                              # плавное начало/конец
        wave = self.weights[class_id].T @ comps                          # (C,3)@(3,n)
        return (self.cfg.signal_gain * self.snr_scale * wave * env[None, :]).astype(np.float32)

    def queue_idle(self, sec: float) -> None:
        n = int(round(sec * self.fs))
        with self._lock:
            self._plan.append(_Segment(0, None, n))

    def queue_word(self, word, sec: float | None = None) -> None:
        k = to_indices([word])[0]
        n = int(round((sec or self.cfg.word_sec) * self.fs))
        with self._lock:
            self._plan.append(_Segment(k, self._make_burst(k, n), n))

    def queue_phrase(self, words: list, lead_in: bool = True) -> None:
        """Запланировать «мысленное проговаривание» последовательности слов."""
        if lead_in:
            self.queue_idle(self.cfg.lead_in_sec)
        for i, w in enumerate(words):
            self.queue_word(w)
            if i < len(words) - 1:
                self.queue_idle(self.cfg.pause_sec)

    def clear_plan(self) -> None:
        with self._lock:
            self._plan.clear()
            self._cur = None

    @property
    def is_busy(self) -> bool:
        with self._lock:
            return bool(self._plan) or (self._cur is not None and self._cur.pos < self._cur.length)

    @property
    def pending_samples(self) -> int:
        with self._lock:
            rest = sum(s.length for s in self._plan)
            if self._cur is not None:
                rest += self._cur.length - self._cur.pos
            return rest

    # --------------------------------------------------------------- генерация
    def _artifact_chunk(self, n: int) -> np.ndarray:
        """Редкие медленные «всплески» (моргание) в лобных каналах."""
        C = self.n_channels
        if self.artifacts_on and self.rng.random() < self.cfg.artifact_rate_hz * n / self.fs:
            L = int(0.3 * self.fs)
            start = int(self.rng.integers(0, n))
            bump = np.hanning(L) * 4.0 * self.rng.choice([-1.0, 1.0])
            prof = np.zeros(C)
            prof[: min(4, C)] = [1.0, 0.8, 0.5, 0.3][: min(4, C)]
            need = start + L
            if self._pend.shape[1] < need:
                self._pend = np.pad(self._pend, ((0, 0), (0, need - self._pend.shape[1])))
            self._pend[:, start:start + L] += prof[:, None] * bump[None, :]
        if self._pend.shape[1] < n:
            self._pend = np.pad(self._pend, ((0, 0), (0, n - self._pend.shape[1])))
        out = self._pend[:, :n]
        self._pend = self._pend[:, n:]
        return out

    def _background(self, n: int) -> np.ndarray:
        cfg, C = self.cfg, self.n_channels
        white = self.rng.standard_normal((C + 1, n))
        pink, self._zi = lfilter(_PINK_B, _PINK_A, white, axis=-1, zi=self._zi)
        pink = pink / self._pink_scale
        bg = pink[:C] + 0.6 * pink[C:C + 1]                       # индивидуальный + общий шум
        bg = bg + cfg.sensor_noise * self.rng.standard_normal((C, n))

        t = (self._t0 + np.arange(n)) / self.fs
        alpha_env = 1.0 + 0.4 * np.sin(2 * np.pi * 0.3 * t)
        alpha = cfg.alpha_amp * alpha_env * np.sin(2 * np.pi * 10.0 * t)
        bg = bg + self._alpha_w[:, None] * alpha[None, :]
        bg = bg + self._drift_w[:, None] * (5.0 * np.sin(2 * np.pi * 0.17 * t))[None, :]
        if self.mains_on:
            mains = cfg.mains_amp * np.sin(2 * np.pi * cfg.mains_hz * t + 0.7)
            bg = bg + self._mains_w[:, None] * mains[None, :]
        return bg + self._artifact_chunk(n)

    def read_with_labels(self, n: int) -> tuple[np.ndarray, np.ndarray]:
        """Сигнал (C, n) и разметка класса для каждого отсчёта (используется при обучении)."""
        with self._lock:
            bg = self._background(n)
            sig = np.zeros((self.n_channels, n), dtype=np.float32)
            labels = np.zeros(n, dtype=np.int16)
            i = 0
            while i < n:
                if self._cur is None or self._cur.pos >= self._cur.length:
                    self._cur = self._plan.popleft() if self._plan else None
                    if self._cur is not None:
                        start = self._t0 + i
                        self.segment_log.append((start, start + self._cur.length, self._cur.class_id))
                if self._cur is None:
                    break  # план пуст — остаток чанка это тишина
                take = min(n - i, self._cur.length - self._cur.pos)
                if self._cur.wave is not None:
                    sig[:, i:i + take] = self._cur.wave[:, self._cur.pos:self._cur.pos + take]
                labels[i:i + take] = self._cur.class_id
                self._cur.pos += take
                i += take
            self._t0 += n
            self.last_label = int(labels[-1]) if n else 0
            return (bg + sig).astype(np.float32), labels

    def read(self, n: int) -> np.ndarray:
        return self.read_with_labels(n)[0]

    # Для сравнения «намерение ↔ распознано» в демо.
    @property
    def current_label(self) -> int:
        return self.last_label
