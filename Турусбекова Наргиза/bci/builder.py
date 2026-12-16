"""Фабрика: собирает готовый конвейер из простых текстовых настроек (CLI и дашборд)."""
from __future__ import annotations

from .acquisition.lsl_source import LSLSource
from .acquisition.simulator import SignalSimulator
from .config import BCIConfig
from .decoder.factory import load_decoder
from .pipeline import BCIPipeline
from .postprocess.llm import make_corrector
from .tts.engines import make_tts


def build_pipeline(cfg: BCIConfig | None = None, *, source: str = "sim", decoder: str = "auto",
                   llm: str = "auto", tts: str = "auto", snr_scale: float = 1.0,
                   mains: bool = True, bandpass: bool = True, notch: bool = True,
                   auto_speak: bool = True, realtime: bool = True, seed: int | None = None,
                   lsl_name: str | None = None, lsl_type: str = "EEG", log=print) -> BCIPipeline:
    cfg = cfg or BCIConfig()
    if source == "lsl":
        src = LSLSource(cfg, stream_type=lsl_type, stream_name=lsl_name)
    else:
        src = SignalSimulator(cfg, seed=seed, snr_scale=snr_scale, mains=mains)
    model = load_decoder(decoder, cfg, log=log)
    return BCIPipeline(cfg, src, model, make_corrector(llm), make_tts(tts, log=log),
                       auto_speak=auto_speak, bandpass=bandpass, notch=notch, realtime=realtime)
