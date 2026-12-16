"""Нейросетевые архитектуры PyTorch для классификации окна ЭЭГ/ECoG в слово.

Вход:  тензор (batch, каналы, время) — окно после preprocess_windows.
Выход: логиты (batch, число_классов).

Две архитектуры на выбор:
  • cnn_bilstm   — пространственная свёртка по каналам → временные свёртки →
                   двунаправленная LSTM → объединённый пулинг → классификатор;
  • transformer  — патчи через strided-свёртку → позиционные эмбеддинги →
                   TransformerEncoder → усреднение → классификатор.
"""
from __future__ import annotations

import torch
from torch import nn


class CnnBiLstm(nn.Module):
    def __init__(self, n_channels: int, n_classes: int, hidden: int = 64, dropout: float = 0.3) -> None:
        super().__init__()
        # 1) «Пространственный фильтр»: смешивает электроды в 64 виртуальных канала.
        self.spatial = nn.Sequential(
            nn.Conv1d(n_channels, 64, kernel_size=1, bias=False),
            nn.BatchNorm1d(64), nn.GELU())

        # 2) Временные свёртки с прореживанием (каждая блок уменьшает длину вдвое).
        def block(cin: int, cout: int, k: int) -> nn.Sequential:
            return nn.Sequential(
                nn.Conv1d(cin, cout, k, padding=k // 2, bias=False),
                nn.BatchNorm1d(cout), nn.GELU(),
                nn.MaxPool1d(2), nn.Dropout(dropout * 0.5))

        self.temporal = nn.Sequential(block(64, 64, 7), block(64, 96, 5), block(96, 128, 3))

        # 3) BiLSTM учитывает порядок во времени в обоих направлениях.
        self.lstm = nn.LSTM(128, hidden, batch_first=True, bidirectional=True)

        # 4) Классификатор по среднему и максимуму выходов LSTM (4 * hidden признаков).
        self.head = nn.Sequential(
            nn.LayerNorm(4 * hidden), nn.Dropout(dropout), nn.Linear(4 * hidden, n_classes))

    def forward(self, x: torch.Tensor) -> torch.Tensor:  # x: (B, C, T)
        h = self.temporal(self.spatial(x))        # (B, 128, T')
        h = h.transpose(1, 2)                     # (B, T', 128)
        out, _ = self.lstm(h)                     # (B, T', 2*hidden)
        feat = torch.cat([out.mean(dim=1), out.amax(dim=1)], dim=1)
        return self.head(feat)


class EEGTransformer(nn.Module):
    def __init__(self, n_channels: int, n_classes: int, d_model: int = 96, n_heads: int = 4,
                 n_layers: int = 3, dropout: float = 0.2, max_len: int = 512) -> None:
        super().__init__()
        # Патч-эмбеддинг: окно 8 отсчётов с шагом 4 → последовательность токенов.
        self.embed = nn.Sequential(
            nn.Conv1d(n_channels, d_model, kernel_size=8, stride=4, padding=2),
            nn.BatchNorm1d(d_model), nn.GELU())
        self.pos = nn.Parameter(torch.zeros(1, max_len, d_model))
        nn.init.trunc_normal_(self.pos, std=0.02)
        layer = nn.TransformerEncoderLayer(
            d_model, n_heads, dim_feedforward=4 * d_model, dropout=dropout,
            activation="gelu", batch_first=True, norm_first=True)
        self.encoder = nn.TransformerEncoder(layer, n_layers, enable_nested_tensor=False)
        self.head = nn.Sequential(nn.LayerNorm(d_model), nn.Linear(d_model, n_classes))

    def forward(self, x: torch.Tensor) -> torch.Tensor:  # x: (B, C, T)
        h = self.embed(x).transpose(1, 2)         # (B, L, d_model)
        h = h + self.pos[:, : h.size(1)]
        h = self.encoder(h)
        return self.head(h.mean(dim=1))


ARCHS = {"cnn_bilstm": CnnBiLstm, "transformer": EEGTransformer}


def build_model(arch: str, n_channels: int, n_classes: int) -> nn.Module:
    if arch not in ARCHS:
        raise ValueError(f"Неизвестная архитектура «{arch}». Доступно: {list(ARCHS)}")
    return ARCHS[arch](n_channels, n_classes)
