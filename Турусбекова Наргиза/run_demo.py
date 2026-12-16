"""Консольная демонстрация: «мысленная» фраза → слова → предложение → озвучка.

Примеры:
    python run_demo.py                                   # фраза «я хочу пить», без звука
    python run_demo.py --phrase "позови врач пожалуйста" --tts pyttsx3
    python run_demo.py --phrase "привет я хочу есть" --realtime --llm auto
    python run_demo.py --source lsl                      # реальный поток ЭЭГ по LSL
    python run_demo.py --no-notch                        # посмотреть, как наводка 50 Гц портит декодирование
"""
from __future__ import annotations

import argparse
import dataclasses
import time

from bci.builder import build_pipeline
from bci.config import BCIConfig
from bci.vocabulary import VOCAB, WORDS


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawTextHelpFormatter)
    ap.add_argument("--phrase", default="я хочу пить", help=f"слова из словаря: {', '.join(WORDS)}")
    ap.add_argument("--source", choices=["sim", "lsl"], default="sim")
    ap.add_argument("--decoder", choices=["auto", "torch", "lite"], default="auto")
    ap.add_argument("--llm", choices=["auto", "rules", "ollama", "anthropic"], default="rules")
    ap.add_argument("--tts", choices=["auto", "pyttsx3", "silero", "edge", "none"], default="none")
    ap.add_argument("--snr", type=float, default=1.0, help="множитель амплитуды нейронной подписи")
    ap.add_argument("--realtime", action="store_true", help="темп реального времени (иначе — максимально быстро)")
    ap.add_argument("--no-bandpass", action="store_true", help="отключить полосовой фильтр 1–40 Гц")
    ap.add_argument("--no-notch", action="store_true", help="отключить режекцию 50 Гц")
    ap.add_argument("--seed", type=int, default=None)
    ap.add_argument("--duration", type=float, default=60.0, help="для --source lsl: сколько секунд слушать")
    args = ap.parse_args()

    cfg = BCIConfig()
    pipe = build_pipeline(
        cfg, source=args.source, decoder=args.decoder, llm=args.llm, tts=args.tts,
        snr_scale=args.snr, bandpass=not args.no_bandpass, notch=not args.no_notch,
        realtime=args.realtime, seed=args.seed)
    print(f"Декодер: {pipe.decoder.description} | LLM: {pipe.corrector.name} | TTS: {pipe.tts.name}")

    pipe.on_word = lambda w: print(f"  [{w.t:5.1f} с] слово: {w.word:<12} уверенность {w.conf:.0%}")
    pipe.on_sentence = lambda r: print(f"  [{r.t:5.1f} с] ФРАЗА: «{r.text}»  (сырые слова: {r.words}; "
                                       f"источник: {r.source}, {r.llm_ms:.0f} мс)")

    if args.source == "lsl":
        print(f"Слушаю LSL-поток {args.duration:.0f} с (Ctrl+C — выход)...")
        end = time.time() + args.duration
        try:
            while time.time() < end:
                pipe.step()
        except KeyboardInterrupt:
            pass
        pipe.finalize_sentence()
        pipe.wait_idle()
    else:
        words = args.phrase.split()
        print(f"«Мысленно произносим»: {words}")
        pipe.say_phrase(words)
        if args.realtime:
            pipe.start()
            while pipe.source.is_busy:
                time.sleep(0.1)
            time.sleep(cfg.sentence_gap_sec + 1.0)
            pipe.stop()
            pipe.finalize_sentence()
            pipe.wait_idle()
        else:
            pipe.run_until_idle()
        ev = pipe.evaluate()
        print(f"\nЗадумано:     {ev['intended']}\nРаспознано:   {ev['decoded']}\nWER: {ev['wer']:.0%}")
        lat = pipe.tts.last_latency_ms
        if lat is not None and pipe.tts.name != "none":
            print(f"Задержка «текст готов → звук пошёл»: {lat:.0f} мс")
    pipe.close()


if __name__ == "__main__":
    main()
