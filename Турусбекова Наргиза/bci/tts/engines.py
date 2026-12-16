"""Синтез речи (Text-to-Speech) с минимальной задержкой.

Как достигается низкая задержка:
  • движок создаётся и «прогревается» один раз при старте, в отдельном потоке;
  • speak() ничего не ждёт — просто кладёт текст в очередь (конвейер декодирования
    не блокируется);
  • «последний побеждает»: если пока шла озвучка накопились новые фразы,
    устаревшие отбрасываются;
  • измеряется задержка «текст готов → звук пошёл» (last_latency_ms).

Движки: pyttsx3 (офлайн, по умолчанию), Silero (офлайн-нейросеть, лучшее качество),
Edge-TTS (онлайн), Null (без звука — для тестов и серверов без аудиокарты).
"""
from __future__ import annotations

import os
import queue
import shutil
import subprocess
import sys
import tempfile
import threading
import time
from abc import ABC, abstractmethod


class TTSEngine(ABC):
    name = "base"

    def __init__(self) -> None:
        self.last_latency_ms: float | None = None   # «текст готов → звук пошёл»
        self.error: str | None = None
        self.spoken: list[str] = []                  # что уже озвучено (история/тесты)

    @abstractmethod
    def speak(self, text: str, flush: bool = True) -> None:
        """Неблокирующая озвучка."""

    def wait_idle(self, timeout: float = 30.0) -> bool:  # noqa: ARG002
        return True

    def close(self) -> None:  # noqa: B027
        pass


class NullTTS(TTSEngine):
    """Без звука: только запоминает фразы."""
    name = "none"

    def speak(self, text: str, flush: bool = True) -> None:
        self.spoken.append(text)
        self.last_latency_ms = 0.0


class _ThreadedTTS(TTSEngine):
    """Базовый класс: очередь + рабочий поток, в котором живёт движок."""

    def __init__(self) -> None:
        super().__init__()
        self._q: queue.Queue = queue.Queue()
        self._t_enq = time.perf_counter()
        self._ready = threading.Event()
        self._busy = threading.Event()
        self._thread = threading.Thread(target=self._worker, daemon=True, name=f"tts-{self.name}")
        self._thread.start()

    # -- переопределяются в наследниках
    @abstractmethod
    def _init_engine(self) -> None: ...

    @abstractmethod
    def _say(self, text: str) -> None: ...

    def _worker(self) -> None:
        try:
            self._init_engine()
        except Exception as e:  # noqa: BLE001
            self.error = f"{type(e).__name__}: {e}"
            self._ready.set()
            return
        self._ready.set()
        while True:
            item = self._q.get()
            if item is None:
                break
            text, t_enq = item
            self._busy.set()
            self._t_enq = t_enq
            try:
                self._say(text)
                self.spoken.append(text)
            except Exception as e:  # noqa: BLE001
                self.error = f"{type(e).__name__}: {e}"
            finally:
                self._busy.clear()

    def wait_ready(self, timeout: float = 60.0) -> bool:
        self._ready.wait(timeout)
        return self.error is None and self._ready.is_set()

    def speak(self, text: str, flush: bool = True) -> None:
        if not text:
            return
        if flush:  # выбрасываем ещё не начатые устаревшие фразы
            try:
                while True:
                    self._q.get_nowait()
            except queue.Empty:
                pass
        self._q.put((text, time.perf_counter()))

    def _mark_started(self) -> None:
        self.last_latency_ms = (time.perf_counter() - self._t_enq) * 1000.0

    def wait_idle(self, timeout: float = 30.0) -> bool:
        end = time.time() + timeout
        while time.time() < end:
            if self._q.empty() and not self._busy.is_set():
                return True
            time.sleep(0.02)
        return False

    def close(self) -> None:
        self._q.put(None)


class Pyttsx3TTS(_ThreadedTTS):
    """Офлайн-озвучка через системные голоса (SAPI5 / NSSpeech / espeak-ng)."""
    name = "pyttsx3"

    def __init__(self, rate: int = 175, volume: float = 1.0) -> None:
        self._rate, self._volume = rate, volume
        super().__init__()

    def _init_engine(self) -> None:
        import pyttsx3
        self._eng = pyttsx3.init()
        self._eng.setProperty("rate", self._rate)
        self._eng.setProperty("volume", self._volume)
        for v in self._eng.getProperty("voices"):   # ищем русский голос
            meta = f"{v.id} {v.name} {getattr(v, 'languages', '')}".lower()
            if "ru" in meta or "russian" in meta or "рус" in meta:
                self._eng.setProperty("voice", v.id)
                break
        self._eng.connect("started-utterance", lambda _name: self._mark_started())

    def _say(self, text: str) -> None:
        self._eng.say(text)
        self._eng.runAndWait()


class SileroTTS(_ThreadedTTS):
    """Офлайн-нейросеть Silero (русский, 48 кГц). Нужны torch и sounddevice;
    модель скачивается через torch.hub при первом запуске."""
    name = "silero"

    def __init__(self, speaker: str = "xenia", sample_rate: int = 48000) -> None:
        self._speaker, self._sr = speaker, sample_rate
        super().__init__()

    def _init_engine(self) -> None:
        import sounddevice  # noqa: F401 — проверяем наличие заранее
        import torch
        torch.set_num_threads(max(1, (os.cpu_count() or 2) // 2))
        self._model, _ = torch.hub.load("snakers4/silero-models", "silero_tts",
                                        language="ru", speaker="v4_ru")
        self._model.apply_tts(text="проверка", speaker=self._speaker, sample_rate=self._sr)  # прогрев

    def _say(self, text: str) -> None:
        import sounddevice as sd
        audio = self._model.apply_tts(text=text, speaker=self._speaker, sample_rate=self._sr,
                                      put_accent=True, put_yo=True)
        self._mark_started()
        sd.play(audio.numpy(), self._sr)
        sd.wait()


def _play_file(path: str) -> None:
    """Проиграть аудиофайл системным плеером (ffplay / mpg123 / afplay / Windows)."""
    for cmd in (["ffplay", "-nodisp", "-autoexit", "-loglevel", "quiet", path],
                ["mpg123", "-q", path], ["afplay", path]):
        if shutil.which(cmd[0]):
            subprocess.run(cmd, check=False)
            return
    if sys.platform == "win32":
        os.startfile(path)  # type: ignore[attr-defined]  # noqa: S606
        time.sleep(3)
        return
    raise RuntimeError("Не найден аудиоплеер: установите ffmpeg (ffplay) или mpg123")


class EdgeTTS(_ThreadedTTS):
    """Онлайн-голоса Microsoft Edge (нужен интернет, пакет edge-tts и плеер)."""
    name = "edge"

    def __init__(self, voice: str = "ru-RU-SvetlanaNeural") -> None:
        self._voice = voice
        super().__init__()

    def _init_engine(self) -> None:
        import edge_tts  # noqa: F401

    def _say(self, text: str) -> None:
        import asyncio

        import edge_tts
        with tempfile.TemporaryDirectory() as d:
            path = os.path.join(d, "speech.mp3")
            asyncio.run(edge_tts.Communicate(text, self._voice).save(path))
            self._mark_started()
            _play_file(path)


def make_tts(kind: str = "auto", log=print) -> TTSEngine:
    """kind: 'auto' | 'pyttsx3' | 'silero' | 'edge' | 'none'.

    auto = pyttsx3, а если он не запускается (нет пакета/голосов/звука) — без звука.
    """
    kind = (kind or "auto").lower()
    if kind in ("none", "null", "off"):
        return NullTTS()
    classes = {"pyttsx3": Pyttsx3TTS, "silero": SileroTTS, "edge": EdgeTTS}
    if kind == "auto":
        eng = Pyttsx3TTS()
        if eng.wait_ready(10):
            return eng
        log(f"[tts] pyttsx3 недоступен ({eng.error}); озвучка отключена")
        return NullTTS()
    if kind not in classes:
        raise ValueError(f"Неизвестный TTS-движок: {kind}")
    eng = classes[kind]()
    if not eng.wait_ready(120):  # Silero может скачивать модель
        log(f"[tts] {kind} не запустился ({eng.error}); озвучка отключена")
        return NullTTS()
    return eng
