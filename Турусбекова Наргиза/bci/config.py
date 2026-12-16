"""Единая конфигурация проекта.

Все параметры сигнала, фильтров, окон декодирования и симулятора собраны в одном
неизменяемом dataclass. Чтобы изменить параметр, используйте dataclasses.replace:

    cfg = dataclasses.replace(BCIConfig(), signal_gain=0.3)

Важно: нейросеть/классификатор обучаются под конкретные fs, n_channels и
window_sec. Если меняете их — переобучите модель (python train.py).
"""
from __future__ import annotations

from dataclasses import asdict, dataclass, fields
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
MODELS_DIR = ROOT_DIR / "models"
LITE_MODEL_PATH = MODELS_DIR / "lite_decoder.npz"   # лёгкий декодер (NumPy)
TORCH_MODEL_PATH = MODELS_DIR / "torch_decoder.pt"  # нейросеть PyTorch


@dataclass(frozen=True)
class BCIConfig:
    # ------------------------------------------------------------------ сигнал
    fs: int = 250                 # частота дискретизации, Гц
    n_channels: int = 16          # число каналов ЭЭГ / ECoG

    # ----------------------------------------------------------------- фильтры
    band_low: float = 1.0         # нижняя граница полосового фильтра, Гц
    band_high: float = 40.0       # верхняя граница, Гц
    filter_order: int = 4         # порядок фильтра Баттерворта
    notch_hz: float = 50.0        # частота сетевой наводки (50 Гц; в США — 60)
    notch_q: float = 30.0         # добротность режекторного фильтра

    # ------------------------------------------------- окна потокового декодера
    window_sec: float = 0.8       # длина окна, которое «видит» нейросеть
    hop_sec: float = 0.2          # шаг между предсказаниями
    chunk_sec: float = 0.1        # размер порции данных от источника

    # ------------------------------------------- протокол «мысленного слова»
    word_sec: float = 1.0         # длительность пакета активности одного слова
    pause_sec: float = 1.2        # пауза между словами
    lead_in_sec: float = 0.6      # тишина перед первой фразой

    # --------------------------------------------------------------- симулятор
    signal_gain: float = 0.35     # амплитуда «нейронной подписи» слова (≈96% точности окон)
    mains_hz: float = 50.0        # частота наводки, которую добавляет симулятор
    mains_amp: float = 3.0        # амплитуда наводки (намного больше сигнала!)
    alpha_amp: float = 0.5        # амплитуда фонового альфа-ритма (10 Гц)
    sensor_noise: float = 0.15    # белый шум датчиков
    artifact_rate_hz: float = 0.03  # частота артефактов (моргание/движение)
    signature_seed: int = 1234    # «словарь мозга»: одинаков для обучения и демо

    # ------------------------------------------ логика выдачи слов декодером
    conf_threshold: float = 0.6   # минимальная уверенность для слова
    min_consecutive: int = 2      # сколько окон подряд должны совпасть
    sentence_gap_sec: float = 3.0  # пауза, после которой фраза считается готовой

    # ---------------------------------------------------------------- свойства
    @property
    def window_samples(self) -> int:
        return int(round(self.window_sec * self.fs))

    @property
    def hop_samples(self) -> int:
        return int(round(self.hop_sec * self.fs))

    @property
    def chunk_samples(self) -> int:
        return int(round(self.chunk_sec * self.fs))

    def __post_init__(self) -> None:
        if self.hop_samples % self.chunk_samples != 0:
            raise ValueError("hop_sec должен быть кратен chunk_sec")
        if self.band_high >= self.fs / 2:
            raise ValueError("band_high должен быть меньше частоты Найквиста")

    # ------------------------------------------------------- (де)сериализация
    def to_dict(self) -> dict:
        return asdict(self)

    @classmethod
    def from_dict(cls, data: dict) -> "BCIConfig":
        names = {f.name for f in fields(cls)}
        return cls(**{k: v for k, v in data.items() if k in names})
