"""Генерация обучающей выборки из потока симулятора.

Данные получаются тем же путём, что и в реальном времени: симулятор →
потоковый фильтр → нарезка окон. Поэтому между обучением и онлайн-работой
нет расхождения в предобработке.

Правила разметки окна (длина W = window_sec):
  • класс слова k — если центр окна лежит в «ядре» слова
    [начало + 0.2 с, конец − 0.2 с];
  • «тишина» — если окно целиком в паузе;
  • всё остальное (окно на стыке) — неоднозначно и в обучение не берётся.
"""
from __future__ import annotations

import numpy as np

from ..acquisition.filters import StreamingFilter
from ..acquisition.simulator import SignalSimulator
from ..vocabulary import N_CLASSES


def build_dataset(cfg, words_per_class: int = 60, windows_per_word: int = 6, seed: int = 0,
                  snr_scale: float = 1.0) -> tuple[np.ndarray, np.ndarray]:
    """Возвращает X: (N, каналы, окно) — ОТФИЛЬТРОВАННЫЕ окна, y: (N,) — классы."""
    rng = np.random.default_rng(seed + 10_000)
    sim = SignalSimulator(cfg, seed=seed, snr_scale=snr_scale)
    fs, W = cfg.fs, cfg.window_samples

    # Длинный «сеанс»: слова всех классов в случайном порядке с паузами.
    order = np.repeat(np.arange(1, N_CLASSES), words_per_class)
    rng.shuffle(order)
    sim.queue_idle(1.5)  # запас на стартовый переходный процесс фильтра
    for k in order:
        sim.queue_word(int(k))
        sim.queue_idle(cfg.pause_sec * rng.uniform(0.9, 1.3))

    total = sim.pending_samples
    parts = []
    done = 0
    while done < total:
        n = min(20_000, total - done)
        parts.append(sim.read(n))
        done += n
    raw = np.concatenate(parts, axis=1)
    filt = StreamingFilter.from_config(cfg).process(raw)

    # --- нарезка окон по журналу сегментов
    core = int(0.2 * fs)
    X, y = [], []
    idle_cands = []
    for start, end, k in sim.segment_log:
        if start < fs:  # пропускаем начало потока
            continue
        if k != 0:
            # центр окна c = s + W/2 ∈ [start+core, end−core]  ⇒  s ∈ [lo, hi]
            lo, hi = start + core - W // 2, end - core - W // 2
            lo = max(lo, 0)
            hi = min(hi, filt.shape[1] - W)
            if hi < lo:
                continue
            for s in rng.integers(lo, hi + 1, size=windows_per_word):
                X.append(filt[:, s:s + W]); y.append(k)
        elif end - start >= W:
            idle_cands.append((start, end))

    # Окон «тишины» берём примерно вдвое больше, чем окон одного слова.
    n_idle = 2 * windows_per_word * words_per_class
    for i in rng.integers(0, len(idle_cands), size=n_idle):
        a, b = idle_cands[i]
        s = int(rng.integers(a, b - W + 1))
        X.append(filt[:, s:s + W]); y.append(0)

    X = np.stack(X).astype(np.float32)
    y = np.asarray(y, dtype=np.int64)
    perm = rng.permutation(len(y))
    return X[perm], y[perm]
