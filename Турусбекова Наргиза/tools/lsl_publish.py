"""Публикует поток симулятора в LSL — чтобы проверить приём «реального» потока без железа.

Терминал 1:   python tools/lsl_publish.py
Терминал 2:   python run_demo.py --source lsl --duration 60
              (или в дашборде выберите «LSL (реальный поток)»)
"""
from __future__ import annotations

import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import numpy as np  # noqa: E402

from bci.acquisition.simulator import SignalSimulator  # noqa: E402
from bci.config import BCIConfig  # noqa: E402
from bci.vocabulary import WORDS  # noqa: E402


def main() -> None:
    from pylsl import StreamInfo, StreamOutlet  # pip install pylsl

    cfg = BCIConfig()
    info = StreamInfo("BCI-Simulator", "EEG", cfg.n_channels, cfg.fs, "float32", "bci-sim-001")
    chans = info.desc().append_child("channels")
    for i in range(cfg.n_channels):
        chans.append_child("channel").append_child_value("label", f"Ch{i + 1}")
    outlet = StreamOutlet(info)

    sim = SignalSimulator(cfg, seed=None)
    rng = np.random.default_rng()
    print(f"Публикую LSL-поток «BCI-Simulator»: {cfg.n_channels} каналов, {cfg.fs} Гц. Ctrl+C — стоп.")
    next_t = time.perf_counter()
    try:
        while True:
            if not sim.is_busy:  # когда фраза закончилась, «думаем» новую случайную
                sim.queue_phrase(list(rng.choice(WORDS, size=int(rng.integers(2, 5)))))
                sim.queue_idle(4.0)
            chunk = sim.read(cfg.chunk_samples)
            outlet.push_chunk(chunk.T.tolist())     # LSL ждёт (отсчёты × каналы)
            next_t += cfg.chunk_sec
            time.sleep(max(0.0, next_t - time.perf_counter()))
    except KeyboardInterrupt:
        print("\nОстановлено.")


if __name__ == "__main__":
    main()
