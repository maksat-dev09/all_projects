"""Обёртка над обученной нейросетью для онлайн-инференса."""
from __future__ import annotations

from pathlib import Path

import numpy as np
import torch

from .base import BaseDecoder
from .features import preprocess_windows
from .torch_models import build_model


class TorchDecoder(BaseDecoder):
    backend = "torch"

    def __init__(self, model: torch.nn.Module, arch: str, device: str = "cpu") -> None:
        self.arch = arch
        self.device = torch.device(device)
        self.model = model.to(self.device).eval()

    @property
    def description(self) -> str:
        return f"PyTorch {self.arch}"

    def predict_proba(self, windows: np.ndarray) -> np.ndarray:
        x = torch.from_numpy(preprocess_windows(windows)).to(self.device)
        with torch.inference_mode():
            return torch.softmax(self.model(x), dim=1).cpu().numpy()

    @classmethod
    def load(cls, path: str | Path, cfg=None, device: str = "cpu") -> "TorchDecoder":
        from ..config import BCIConfig
        ckpt = torch.load(path, map_location=device)
        saved = BCIConfig.from_dict(ckpt["cfg"])
        cfg = cfg or saved
        if (saved.fs, saved.n_channels, saved.window_samples) != (cfg.fs, cfg.n_channels, cfg.window_samples):
            raise ValueError("Чекпойнт обучен под другие fs / число каналов / длину окна — переобучите")
        model = build_model(ckpt["arch"], ckpt["n_channels"], ckpt["n_classes"])
        model.load_state_dict(ckpt["state_dict"])
        return cls(model, ckpt["arch"], device)
