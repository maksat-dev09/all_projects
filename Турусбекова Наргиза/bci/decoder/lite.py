"""Лёгкий декодер на чистом NumPy: линейный дискриминантный анализ (LDA).

Зачем он нужен, если есть нейросеть?
  • работает без PyTorch (запасной вариант и быстрые тесты);
  • обучается за секунды на CPU;
  • служит базовой линией, с которой удобно сравнивать CNN+BiLSTM / Transformer.

Признаки — лог-мощность по полосам частот в каждом канале (см. features.py).
"""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np

from ..vocabulary import N_CLASSES
from .base import BaseDecoder
from .features import band_power_features, preprocess_windows


def _softmax(z: np.ndarray) -> np.ndarray:
    z = z - z.max(axis=1, keepdims=True)
    e = np.exp(z)
    return e / e.sum(axis=1, keepdims=True)


class LiteDecoder(BaseDecoder):
    backend = "lite"

    def __init__(self, cfg) -> None:
        self.cfg = cfg
        self.W: np.ndarray | None = None
        self.b: np.ndarray | None = None
        self.mu: np.ndarray | None = None
        self.sd: np.ndarray | None = None
        self.temperature = 1.0

    @property
    def description(self) -> str:
        return "LDA (NumPy)"

    # ---------------------------------------------------------------- признаки
    def _features(self, windows: np.ndarray) -> np.ndarray:
        F = band_power_features(preprocess_windows(windows), self.cfg.fs)
        return (F - self.mu) / self.sd

    # ---------------------------------------------------------------- обучение
    def fit(self, X: np.ndarray, y: np.ndarray, X_val: np.ndarray | None = None,
            y_val: np.ndarray | None = None, shrinkage: float = 0.1) -> "LiteDecoder":
        F = band_power_features(preprocess_windows(X), self.cfg.fs)
        self.mu, self.sd = F.mean(0), F.std(0) + 1e-6
        Z = (F - self.mu) / self.sd
        K, D = N_CLASSES, Z.shape[1]

        means = np.stack([Z[y == k].mean(0) for k in range(K)])           # (K, D)
        resid = Z - means[y]
        cov = resid.T @ resid / max(len(Z) - K, 1)
        cov = (1 - shrinkage) * cov + shrinkage * np.trace(cov) / D * np.eye(D)  # регуляризация
        P = np.linalg.solve(cov, means.T)                                  # (D, K)
        priors = np.bincount(y, minlength=K) / len(y)
        self.W = P
        self.b = -0.5 * np.einsum("kd,dk->k", means, P) + np.log(priors + 1e-12)

        # Температурная калибровка: LDA слишком самоуверен → подбираем T по val-выборке.
        if X_val is not None:
            logits = self._features(X_val) @ self.W + self.b
            best, best_nll = 1.0, np.inf
            for T in np.geomspace(1.0, 2000.0, 40):
                p = _softmax(logits / T)
                nll = -np.log(p[np.arange(len(y_val)), y_val] + 1e-12).mean()
                if nll < best_nll:
                    best, best_nll = float(T), float(nll)
            self.temperature = best
        return self

    # ---------------------------------------------------------------- инференс
    def predict_proba(self, windows: np.ndarray) -> np.ndarray:
        logits = self._features(windows) @ self.W + self.b
        return _softmax(logits / self.temperature)

    # --------------------------------------------------------- сохранение/загрузка
    def save(self, path: str | Path) -> None:
        Path(path).parent.mkdir(parents=True, exist_ok=True)
        np.savez(path, W=self.W, b=self.b, mu=self.mu, sd=self.sd,
                 temperature=self.temperature, cfg=json.dumps(self.cfg.to_dict()))

    @classmethod
    def load(cls, path: str | Path, cfg=None) -> "LiteDecoder":
        from ..config import BCIConfig
        data = np.load(path, allow_pickle=False)
        saved = BCIConfig.from_dict(json.loads(str(data["cfg"])))
        cfg = cfg or saved
        if (saved.fs, saved.n_channels, saved.window_samples) != (cfg.fs, cfg.n_channels, cfg.window_samples):
            raise ValueError("Модель обучена под другие fs / число каналов / длину окна — переобучите её")
        dec = cls(cfg)
        dec.W, dec.b, dec.mu, dec.sd = data["W"], data["b"], data["mu"], data["sd"]
        dec.temperature = float(data["temperature"])
        return dec
