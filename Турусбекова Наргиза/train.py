"""Обучение декодеров на синтетических данных симулятора.

Примеры:
    python train.py                              # быстрый LDA (NumPy), несколько секунд
    python train.py --backend torch              # нейросеть CNN+BiLSTM (нужен PyTorch)
    python train.py --backend torch --arch transformer --epochs 40
    python train.py --backend both
"""
from __future__ import annotations

import argparse

from bci.config import BCIConfig
from bci.decoder.factory import torch_available
from bci.decoder.trainer import train_lite, train_torch


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawTextHelpFormatter)
    ap.add_argument("--backend", choices=["lite", "torch", "both"], default="lite")
    ap.add_argument("--arch", choices=["cnn_bilstm", "transformer"], default="cnn_bilstm")
    ap.add_argument("--epochs", type=int, default=30)
    ap.add_argument("--words-per-class", type=int, default=60,
                    help="сколько «мысленных слов» каждого класса сгенерировать")
    args = ap.parse_args()
    cfg = BCIConfig()

    if args.backend in ("lite", "both"):
        train_lite(cfg, args.words_per_class)
    if args.backend in ("torch", "both"):
        if not torch_available():
            raise SystemExit("PyTorch не установлен:  pip install torch")
        train_torch(cfg, args.arch, args.epochs, args.words_per_class)


if __name__ == "__main__":
    main()
