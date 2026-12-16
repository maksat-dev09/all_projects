"""Сквозной конвейер:  источник → фильтры → декодер → слова → фраза → LLM → TTS.

BCIPipeline можно использовать двумя способами:
  • step() / run_until_idle() — синхронно и без пауз (CLI, тесты, быстрая симуляция);
  • start() / stop()          — в фоновом потоке с темпом реального времени
                                 (так работает дашборд Streamlit).

Тяжёлая постобработка (LLM + озвучка) выполняется в отдельном рабочем потоке,
поэтому чтение сигнала и декодирование никогда не ждут сеть или звуковую карту.
"""
from __future__ import annotations

import threading
import time
from collections import deque
from concurrent.futures import Future, ThreadPoolExecutor
from dataclasses import dataclass, field

import numpy as np

from .acquisition.base import SignalSource
from .acquisition.filters import StreamingFilter
from .acquisition.ringbuffer import RingBuffer
from .decoder.base import BaseDecoder
from .decoder.streaming import StreamingDecoder, WordEvent
from .metrics import word_error_rate
from .postprocess.base import BaseCorrector, CorrectionResult
from .tts.engines import TTSEngine
from .vocabulary import N_CLASSES, VOCAB, to_indices


@dataclass
class SentenceRecord:
    t: float                  # время потока, когда фраза завершена
    words: list[str]          # сырые слова декодера
    text: str                 # итоговое предложение
    source: str               # кто его построил (rules / ollama / anthropic ...)
    llm_ms: float
    spoken: bool = False


@dataclass
class SharedState:
    """Данные, которые пишет конвейер и читает интерфейс (под блокировкой)."""
    cfg: object
    history_sec: float = 8.0
    lock: threading.RLock = field(default_factory=threading.RLock)

    def __post_init__(self) -> None:
        cap = int(self.history_sec * self.cfg.fs)
        self.raw = RingBuffer(self.cfg.n_channels, cap)
        self.filt = RingBuffer(self.cfg.n_channels, cap)
        self.probs = np.zeros(N_CLASSES, dtype=np.float32)
        self.probs[0] = 1.0
        self.top_idx, self.top_conf = 0, 1.0
        self.truth = 0                       # что «задумано» (только у симулятора)
        self.t = 0.0                         # время потока, с
        self.words: list[str] = []           # слова текущей (ещё не завершённой) фразы
        self.last_word_t: float | None = None
        self.word_log: list[WordEvent] = []
        self.sentences: list[SentenceRecord] = []
        self.decode_ms: deque = deque(maxlen=50)
        self.llm_ms: float | None = None
        self.error: str | None = None

    def snapshot(self, seconds: float = 5.0) -> dict:
        with self.lock:
            n = int(seconds * self.cfg.fs)
            return {
                "t": self.t, "raw": self.raw.get(n), "filt": self.filt.get(n),
                "probs": self.probs.copy(), "top_idx": self.top_idx, "top_conf": self.top_conf,
                "truth": self.truth, "words": list(self.words),
                "sentences": list(self.sentences[-6:]), "n_sentences": len(self.sentences),
                "decode_ms": float(np.mean(self.decode_ms)) if self.decode_ms else 0.0,
                "llm_ms": self.llm_ms, "error": self.error,
            }


class BCIPipeline:
    def __init__(self, cfg, source: SignalSource, decoder: BaseDecoder, corrector: BaseCorrector,
                 tts: TTSEngine, *, auto_speak: bool = True, bandpass: bool = True,
                 notch: bool = True, realtime: bool = True, on_word=None, on_sentence=None) -> None:
        self.cfg, self.source, self.decoder = cfg, source, decoder
        self.corrector, self.tts = corrector, tts
        self.auto_speak = auto_speak
        self.realtime = realtime
        self.on_word, self.on_sentence = on_word, on_sentence

        self.filter = StreamingFilter.from_config(cfg, bandpass, notch)
        self.stream = StreamingDecoder(cfg, decoder)
        self.state = SharedState(cfg)

        self.intended: list[int] = []            # «намерение» (для оценки качества в симуляции)
        self.emitted: list[WordEvent] = []       # всё, что распознано
        self._pool = ThreadPoolExecutor(max_workers=1, thread_name_prefix="postproc")
        self._futures: list[Future] = []
        self._thread: threading.Thread | None = None
        self._stop = threading.Event()

    # ------------------------------------------------------------ один шаг цикла
    def step(self) -> int:
        """Прочитать порцию сигнала и обработать её. Возвращает число отсчётов."""
        x = self.source.read(self.cfg.chunk_samples)
        n = x.shape[1]
        if n == 0:
            return 0
        f = self.filter.process(x)
        preds, words = self.stream.push(f)

        st = self.state
        with st.lock:
            st.raw.append(x)
            st.filt.append(f)
            st.t = self.stream.t
            if self.source.is_simulated:
                st.truth = getattr(self.source, "current_label", 0)
            for p in preds:
                st.probs, st.top_idx, st.top_conf = p.probs, p.idx, p.conf
                st.decode_ms.append(p.compute_ms)
            for w in words:
                st.words.append(w.word)
                st.last_word_t = w.t
                st.word_log.append(w)
        for w in words:
            self.emitted.append(w)
            if self.on_word:
                self.on_word(w)
        self._check_sentence_end()
        return n

    # ------------------------------------------------------- фраза → LLM → речь
    def _check_sentence_end(self) -> None:
        st = self.state
        with st.lock:
            done = (bool(st.words) and st.last_word_t is not None
                    and st.t - st.last_word_t >= self.cfg.sentence_gap_sec)
        if done:
            self.finalize_sentence()

    def finalize_sentence(self, speak: bool | None = None) -> Future | None:
        """Завершить текущую фразу сейчас (по паузе или по кнопке)."""
        st = self.state
        with st.lock:
            words, t = list(st.words), st.t
            st.words.clear()
            st.last_word_t = None
        if not words:
            return None
        speak = self.auto_speak if speak is None else speak
        fut = self._pool.submit(self._postprocess, words, t, speak)
        self._futures.append(fut)
        return fut

    def _postprocess(self, words: list[str], t: float, speak: bool) -> SentenceRecord:
        with self.state.lock:
            history = [s.text for s in self.state.sentences[-2:]]
        try:
            res = self.corrector.correct(words, history)
        except Exception as e:  # noqa: BLE001 — не теряем фразу из-за сбоя коррекции
            res = CorrectionResult(" ".join(words), f"raw ({type(e).__name__})", 0.0, tuple(words))
        rec = SentenceRecord(t, words, res.text, res.source, res.latency_ms)
        if speak and rec.text:
            self.tts.speak(rec.text)
            rec.spoken = True
        with self.state.lock:
            self.state.sentences.append(rec)
            self.state.llm_ms = res.latency_ms
        if self.on_sentence:
            self.on_sentence(rec)
        return rec

    def speak_text(self, text: str) -> None:
        """Озвучить произвольный текст (кнопка «Озвучить»)."""
        if text:
            self.tts.speak(text)

    def speak_last(self) -> str | None:
        with self.state.lock:
            last = self.state.sentences[-1] if self.state.sentences else None
        if last:
            self.tts.speak(last.text)
            last.spoken = True
            return last.text
        return None

    # ------------------------------------------------------------- симулятор
    def say_phrase(self, words: list) -> None:
        """Попросить симулятор «мысленно произнести» фразу (только в режиме симуляции)."""
        self.source.queue_phrase(words)
        self.intended.extend(to_indices(words))

    # ---------------------------------------------------- синхронный запуск
    def run_until_idle(self, tail_sec: float | None = None, max_sec: float = 300.0) -> None:
        """Прогнать симуляцию без пауз: пока идёт запланированная фраза + «хвост» тишины,
        за который успевает сработать конец предложения."""
        tail_sec = self.cfg.sentence_gap_sec + 1.0 if tail_sec is None else tail_sec
        tail = 0
        while self.stream.n_total < max_sec * self.cfg.fs:
            n = self.step()
            if self.source.is_busy:
                tail = 0
            else:
                tail += n
                if tail >= tail_sec * self.cfg.fs:
                    break
        self.finalize_sentence()
        self.wait_idle()

    def wait_idle(self, timeout: float = 30.0) -> None:
        for fut in list(self._futures):
            try:
                fut.result(timeout=timeout)
            except Exception:  # noqa: BLE001
                pass
        self._futures.clear()
        self.tts.wait_idle(timeout)

    # -------------------------------------------------- фоновый режим (дашборд)
    def start(self) -> None:
        if self._thread and self._thread.is_alive():
            return
        self._stop.clear()
        self._thread = threading.Thread(target=self._loop, daemon=True, name="bci-loop")
        self._thread.start()

    def _loop(self) -> None:
        next_t = time.perf_counter()
        while not self._stop.is_set():
            try:
                self.step()
            except Exception as e:  # noqa: BLE001
                with self.state.lock:
                    self.state.error = f"{type(e).__name__}: {e}"
                break
            if self.realtime and self.source.is_simulated:
                next_t += self.cfg.chunk_sec               # держим темп «как у железа»
                delay = next_t - time.perf_counter()
                if delay > 0:
                    time.sleep(delay)
                else:
                    next_t = time.perf_counter()           # отстали — не копим долг
            # реальный источник (LSL) сам блокируется в read()

    def stop(self) -> None:
        self._stop.set()
        if self._thread:
            self._thread.join(timeout=2.0)

    def close(self) -> None:
        self.stop()
        self._pool.shutdown(wait=False)
        self.source.close()
        self.tts.close()

    # ---------------------------------------------------------------- оценка
    def evaluate(self) -> dict:
        """Сравнение «задуманных» и распознанных слов (имеет смысл только в симуляции)."""
        ref = [VOCAB[i] for i in self.intended]
        hyp = [w.word for w in self.emitted]
        return {"intended": ref, "decoded": hyp, "wer": word_error_rate(ref, hyp)}
