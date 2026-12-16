"""Потоковое декодирование: скользящее окно → вероятности → слова.

StreamingDecoder принимает порции УЖЕ отфильтрованного сигнала любого размера,
каждые hop_sec секунд берёт последние window_sec секунд и вызывает модель.
WordEmitter превращает поток вероятностей в события «распознано слово»:
  • слово принимается, только если оно уверенно (≥ conf_threshold) держится
    min_consecutive окон подряд — это отсекает случайные срабатывания;
  • после выдачи слово «блокируется», пока декодер не увидит тишину или другое
    слово — иначе одно слово, длящееся 1 с, было бы выдано несколько раз.
"""
from __future__ import annotations

import time
from dataclasses import dataclass

import numpy as np

from ..vocabulary import IDLE, VOCAB
from .base import BaseDecoder


@dataclass
class Prediction:
    t: float                # время потока (с) на конце окна
    probs: np.ndarray       # вероятности по классам
    idx: int                # argmax
    conf: float             # вероятность argmax
    compute_ms: float       # время работы модели


@dataclass
class WordEvent:
    t: float
    idx: int
    word: str
    conf: float


class WordEmitter:
    def __init__(self, conf_threshold: float = 0.6, min_consecutive: int = 2) -> None:
        self.thr = conf_threshold
        self.min_consecutive = min_consecutive
        self.reset()

    def reset(self) -> None:
        self._cand: int | None = None
        self._count = 0
        self._locked: int | None = None

    def update(self, pred: Prediction) -> WordEvent | None:
        k, p = pred.idx, pred.conf
        if k == IDLE:                      # тишина: снимаем блокировку, сбрасываем кандидата
            self._locked, self._cand, self._count = None, None, 0
            return None
        if k == self._locked:              # это всё то же, уже выданное слово
            return None
        if p < self.thr:                   # слишком неуверенно
            self._cand, self._count = None, 0
            return None
        if k == self._cand:
            self._count += 1
        else:
            self._cand, self._count = k, 1
        if self._count >= self.min_consecutive:
            self._locked, self._cand, self._count = k, None, 0
            return WordEvent(pred.t, k, VOCAB[k], p)
        return None


class StreamingDecoder:
    def __init__(self, cfg, model: BaseDecoder, emitter: WordEmitter | None = None) -> None:
        self.cfg = cfg
        self.model = model
        self.emitter = emitter or WordEmitter(cfg.conf_threshold, cfg.min_consecutive)
        self._buf = np.zeros((cfg.n_channels, cfg.window_samples), dtype=np.float32)
        self._since_hop = 0
        self.n_total = 0   # сколько отсчётов обработано

    @property
    def t(self) -> float:
        return self.n_total / self.cfg.fs

    def push(self, x: np.ndarray) -> tuple[list[Prediction], list[WordEvent]]:
        """x: (каналы, n) отфильтрованные отсчёты → новые предсказания и слова."""
        preds: list[Prediction] = []
        words: list[WordEvent] = []
        W, hop = self.cfg.window_samples, self.cfg.hop_samples
        pos, n = 0, x.shape[1]
        while pos < n:
            take = min(hop - self._since_hop, n - pos)
            piece = x[:, pos:pos + take]
            self._buf = np.concatenate([self._buf[:, take:], piece], axis=1)
            self._since_hop += take
            self.n_total += take
            pos += take
            if self._since_hop == hop:
                self._since_hop = 0
                if self.n_total >= W:  # буфер уже полностью заполнен реальными данными
                    t0 = time.perf_counter()
                    probs = self.model.predict_proba(self._buf[None])[0]
                    ms = (time.perf_counter() - t0) * 1000.0
                    idx = int(probs.argmax())
                    pred = Prediction(self.t, probs, idx, float(probs[idx]), ms)
                    preds.append(pred)
                    ev = self.emitter.update(pred)
                    if ev is not None:
                        words.append(ev)
        return preds, words
