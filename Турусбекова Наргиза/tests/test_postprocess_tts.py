import pytest

from bci.metrics import word_error_rate
from bci.postprocess.base import BaseCorrector, CorrectionResult
from bci.postprocess.llm import HybridCorrector, validate_llm_output
from bci.postprocess.rules import RuleCorrector
from bci.tts.engines import NullTTS, make_tts


@pytest.mark.parametrize("words, expected", [
    (["я", "хочу", "пить"], "Я хочу пить."),
    (["хочу", "пить"], "Я хочу пить."),
    (["пить", "хочу", "я"], "Я хочу пить."),               # порядок не важен
    (["хочу", "хочу", "есть"], "Я хочу есть."),            # повтор декодера убран
    (["голова", "болит"], "У меня болит голова."),
    (["позови", "врач"], "Позовите врача, пожалуйста."),   # падеж: врач → врача
    (["позови", "мама", "пожалуйста"], "Позовите маму, пожалуйста."),
    (["помощь"], "Мне нужна помощь."),
    (["привет", "я", "хочу", "пить"], "Привет! Я хочу пить."),
    (["да"], "Да."),
    (["я"], "Я."),                                           # нет шаблона → запасной вариант
])
def test_rule_corrector(words, expected):
    assert RuleCorrector().correct(words).text == expected


class _Fake(BaseCorrector):
    name = "fake"

    def __init__(self, text=None, exc=None):
        self.text, self.exc = text, exc

    def correct(self, words, history=None):
        if self.exc:
            raise self.exc
        return CorrectionResult(self.text, "fake", 1.0, tuple(words))


def test_hybrid_uses_valid_llm_answer():
    res = HybridCorrector(_Fake("Я очень хочу пить.")).correct(["я", "хочу", "пить"])
    assert res.source == "fake" and res.text == "Я очень хочу пить."


def test_hybrid_rejects_hallucination_and_falls_back():
    res = HybridCorrector(_Fake("Сегодня прекрасная погода в Москве.")).correct(["хочу", "пить"])
    assert res.text == "Я хочу пить." and res.source.startswith("rules")


def test_hybrid_falls_back_on_network_error():
    res = HybridCorrector(_Fake(exc=TimeoutError())).correct(["позови", "врач"])
    assert res.text == "Позовите врача, пожалуйста." and "TimeoutError" in res.source


def test_validate_llm_output_cleans_quotes_and_extra_lines():
    assert validate_llm_output("«Я хочу пить.»\nПояснение: ...", ["хочу", "пить"]) == "Я хочу пить."
    assert validate_llm_output("", ["да"]) is None
    assert validate_llm_output("I want water", ["хочу", "пить"]) is None


def test_null_tts_records():
    tts = NullTTS()
    tts.speak("Привет")
    assert tts.spoken == ["Привет"] and tts.last_latency_ms == 0.0


def test_make_tts_never_crashes_without_audio_stack():
    eng = make_tts("auto", log=lambda *_: None)     # без pyttsx3/звука вернёт NullTTS
    eng.speak("проверка")
    assert eng.wait_idle(5)
    eng.close()


def test_wer():
    assert word_error_rate(["а", "б", "в"], ["а", "б", "в"]) == 0
    assert word_error_rate(["а", "б", "в"], ["а", "в"]) == pytest.approx(1 / 3)
    assert word_error_rate(["а"], ["б"]) == 1


def test_threaded_tts_queue_latest_wins_and_latency():
    """Проверяем механику очереди без реального звука: «движок» просто спит."""
    import time

    from bci.tts.engines import _ThreadedTTS

    class FakeTTS(_ThreadedTTS):
        name = "fake"

        def _init_engine(self):
            pass

        def _say(self, text):
            self._mark_started()
            time.sleep(0.2)

    tts = FakeTTS()
    assert tts.wait_ready(2)
    tts.speak("первая")
    time.sleep(0.05)              # первая уже озвучивается
    tts.speak("вторая")           # будет вытеснена третьей
    tts.speak("третья")
    assert tts.wait_idle(5)
    assert tts.spoken == ["первая", "третья"]
    assert tts.last_latency_ms is not None and tts.last_latency_ms < 500
    tts.close()


def test_missing_engine_falls_back_to_null():
    eng = make_tts("edge", log=lambda *_: None)
    eng.speak("проверка")          # без пакета edge-tts вернётся NullTTS и не упадёт
    assert eng.wait_idle(5)
