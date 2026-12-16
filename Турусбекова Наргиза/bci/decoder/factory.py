"""Выбор и загрузка декодера: PyTorch-нейросеть → лёгкий LDA → обучение «на лету»."""
from __future__ import annotations

import importlib.util

from ..config import LITE_MODEL_PATH, TORCH_MODEL_PATH, BCIConfig
from .base import BaseDecoder
from .lite import LiteDecoder


def torch_available() -> bool:
    return importlib.util.find_spec("torch") is not None


def load_decoder(backend: str = "auto", cfg: BCIConfig | None = None,
                 train_if_missing: bool = True, log=print) -> BaseDecoder:
    """backend: 'auto' | 'torch' | 'lite'.

    auto: если установлен PyTorch и есть чекпойнт — нейросеть, иначе LDA;
          если нет и LDA-модели — быстро обучаем её (несколько секунд).
    """
    cfg = cfg or BCIConfig()

    if backend in ("auto", "torch") and torch_available() and TORCH_MODEL_PATH.exists():
        from .torch_decoder import TorchDecoder
        return TorchDecoder.load(TORCH_MODEL_PATH, cfg)

    if backend == "torch":
        raise RuntimeError(
            "Нейросеть недоступна: установите PyTorch (pip install torch) и обучите модель "
            "командой  python train.py --backend torch")

    if LITE_MODEL_PATH.exists():
        try:
            return LiteDecoder.load(LITE_MODEL_PATH, cfg)
        except ValueError as e:
            log(f"[decoder] {e}")

    if not train_if_missing:
        raise FileNotFoundError("Нет обученной модели. Запустите  python train.py")
    from .trainer import train_lite
    log("[decoder] Обученной модели нет — быстро обучаю лёгкий декодер на симуляторе...")
    return train_lite(cfg, log=log)
