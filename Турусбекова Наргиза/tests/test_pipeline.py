"""Сквозные тесты: симулятор → фильтры → декодер → правила → (немой) TTS."""
from bci.acquisition.simulator import SignalSimulator
from bci.pipeline import BCIPipeline
from bci.postprocess.llm import HybridCorrector
from bci.tts.engines import NullTTS


def _make(cfg, decoder, seed=21, **kw):
    return BCIPipeline(cfg, SignalSimulator(cfg, seed=seed), decoder,
                       HybridCorrector(None), NullTTS(), realtime=False, **kw)


def test_end_to_end_phrase(cfg, lite_decoder):
    pipe = _make(cfg, lite_decoder)
    pipe.say_phrase(["я", "хочу", "пить"])
    pipe.run_until_idle()
    ev = pipe.evaluate()
    assert ev["wer"] <= 1 / 3
    assert pipe.tts.spoken, "фраза должна быть озвучена"
    assert pipe.state.sentences[-1].text.endswith(".")


def test_no_false_words_on_silence(cfg, lite_decoder):
    pipe = _make(cfg, lite_decoder)
    pipe.source.queue_idle(20.0)
    pipe.run_until_idle()
    assert pipe.emitted == [] and pipe.tts.spoken == []


def test_two_sentences_split_by_long_pause(cfg, lite_decoder):
    pipe = _make(cfg, lite_decoder, seed=33)
    pipe.say_phrase(["привет"])
    pipe.source.queue_idle(cfg.sentence_gap_sec + 2)
    pipe.say_phrase(["спасибо"])
    pipe.run_until_idle()
    assert len(pipe.state.sentences) == 2


def test_manual_finalize_and_speak(cfg, lite_decoder):
    pipe = _make(cfg, lite_decoder, auto_speak=False)
    pipe.state.words.extend(["позови", "врач"])
    pipe.finalize_sentence()
    pipe.wait_idle()
    assert pipe.tts.spoken == []                       # авто-озвучка выключена
    assert pipe.speak_last() == "Позовите врача, пожалуйста."
    assert pipe.tts.spoken == ["Позовите врача, пожалуйста."]


def test_background_thread_mode(cfg, lite_decoder):
    import time
    pipe = _make(cfg, lite_decoder)
    pipe.realtime = False                              # без пауз, но в отдельном потоке
    pipe.say_phrase(["да"])
    pipe.start()
    time.sleep(1.0)
    pipe.stop()
    snap = pipe.state.snapshot(2.0)
    assert snap["filt"].shape[0] == cfg.n_channels and snap["t"] > 1.0 and snap["error"] is None
