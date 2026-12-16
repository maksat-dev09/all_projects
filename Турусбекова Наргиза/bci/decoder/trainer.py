"""Обучение декодеров на синтетических данных симулятора."""
from __future__ import annotations

import time
from pathlib import Path

import numpy as np

from ..config import LITE_MODEL_PATH, TORCH_MODEL_PATH
from ..vocabulary import N_CLASSES, VOCAB
from .dataset import build_dataset
from .features import preprocess_windows
from .lite import LiteDecoder


# ---------------------------------------------------------------------- NumPy / LDA
def train_lite(cfg, words_per_class: int = 60, out_path: str | Path = LITE_MODEL_PATH,
               log=print) -> LiteDecoder:
    t0 = time.time()
    Xtr, ytr = build_dataset(cfg, words_per_class, seed=1)
    Xva, yva = build_dataset(cfg, max(words_per_class // 3, 8), seed=2)
    Xte, yte = build_dataset(cfg, max(words_per_class // 3, 8), seed=3)
    dec = LiteDecoder(cfg).fit(Xtr, ytr, Xva, yva)
    acc = float((dec.predict(Xte) == yte).mean())
    log(f"[LDA] окон: train={len(ytr)}, val={len(yva)}, test={len(yte)} | "
        f"точность на тесте: {acc:.1%} | время: {time.time() - t0:.1f} с")
    dec.save(out_path)
    log(f"[LDA] сохранено: {out_path}")
    return dec


# ------------------------------------------------------------------------ PyTorch
def train_torch(cfg, arch: str = "cnn_bilstm", epochs: int = 30, words_per_class: int = 60,
                batch_size: int = 64, lr: float = 2e-3, device: str | None = None,
                out_path: str | Path = TORCH_MODEL_PATH, seed: int = 0, log=print):
    """Обучает нейросеть и сохраняет лучший (по val) чекпойнт."""
    import torch
    from torch import nn

    from .torch_decoder import TorchDecoder
    from .torch_models import build_model

    torch.manual_seed(seed)
    np.random.seed(seed)
    dev = torch.device(device or ("cuda" if torch.cuda.is_available() else "cpu"))

    log("Генерация данных симулятора...")
    Xtr, ytr = build_dataset(cfg, words_per_class, seed=1)
    Xva, yva = build_dataset(cfg, max(words_per_class // 3, 8), seed=2)
    Xte, yte = build_dataset(cfg, max(words_per_class // 3, 8), seed=3)
    Xtr, Xva, Xte = (preprocess_windows(a) for a in (Xtr, Xva, Xte))

    tr = torch.utils.data.TensorDataset(torch.from_numpy(Xtr), torch.from_numpy(ytr))
    loader = torch.utils.data.DataLoader(tr, batch_size=batch_size, shuffle=True, drop_last=True)
    Xva_t, yva_t = torch.from_numpy(Xva).to(dev), torch.from_numpy(yva).to(dev)

    model = build_model(arch, cfg.n_channels, N_CLASSES).to(dev)
    n_par = sum(p.numel() for p in model.parameters())
    log(f"Архитектура: {arch} | параметров: {n_par:,} | устройство: {dev}")

    opt = torch.optim.AdamW(model.parameters(), lr=lr, weight_decay=1e-2)
    sched = torch.optim.lr_scheduler.OneCycleLR(opt, max_lr=lr, total_steps=epochs * len(loader))
    loss_fn = nn.CrossEntropyLoss(label_smoothing=0.05)

    best_acc, best_state = -1.0, None
    for ep in range(1, epochs + 1):
        model.train()
        run_loss = 0.0
        for xb, yb in loader:
            xb, yb = xb.to(dev), yb.to(dev)
            # --- аугментации: сдвиг по времени, шум, «выпадение» каналов
            xb = torch.roll(xb, shifts=int(torch.randint(-10, 11, (1,))), dims=-1)
            xb = xb + 0.05 * torch.randn_like(xb)
            xb = xb * (torch.rand(xb.size(0), xb.size(1), 1, device=dev) > 0.05).float()
            opt.zero_grad()
            loss = loss_fn(model(xb), yb)
            loss.backward()
            nn.utils.clip_grad_norm_(model.parameters(), 1.0)
            opt.step()
            sched.step()
            run_loss += loss.item()
        model.eval()
        with torch.inference_mode():
            val_acc = (model(Xva_t).argmax(1) == yva_t).float().mean().item()
        if val_acc > best_acc:
            best_acc = val_acc
            best_state = {k: v.detach().cpu().clone() for k, v in model.state_dict().items()}
        log(f"эпоха {ep:02d}/{epochs} | loss {run_loss / len(loader):.3f} | val acc {val_acc:.1%}")

    model.load_state_dict(best_state)
    model.eval()
    with torch.inference_mode():
        test_acc = (model(torch.from_numpy(Xte).to(dev)).argmax(1).cpu().numpy() == yte).mean()
    log(f"Лучшая val acc: {best_acc:.1%} | точность на тесте: {test_acc:.1%}")

    Path(out_path).parent.mkdir(parents=True, exist_ok=True)
    torch.save({"state_dict": best_state, "arch": arch, "n_channels": cfg.n_channels,
                "n_classes": N_CLASSES, "cfg": cfg.to_dict(), "vocab": VOCAB}, out_path)
    log(f"Чекпойнт сохранён: {out_path}")
    return TorchDecoder(model.cpu(), arch)
