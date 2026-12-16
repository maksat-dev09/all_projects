import numpy as np
import pytest

from bci.decoder.dataset import build_dataset
from bci.decoder.lite import LiteDecoder
from bci.decoder.streaming import Prediction, StreamingDecoder, WordEmitter
from bci.vocabulary import N_CLASSES, VOCAB


def test_lite_decoder_accuracy_and_probabilities(cfg, lite_decoder):
    X, y = build_dataset(cfg, words_per_class=8, seed=99)
    proba = lite_decoder.predict_proba(X)
    assert proba.shape == (len(y), N_CLASSES)
    np.testing.assert_allclose(proba.sum(axis=1), 1.0, atol=1e-5)
    assert (proba.argmax(1) == y).mean() > 0.85


def test_lite_save_load_roundtrip(tmp_path, cfg, lite_decoder):
    p = tmp_path / "m.npz"
    lite_decoder.save(p)
    loaded = LiteDecoder.load(p, cfg)
    X, _ = build_dataset(cfg, words_per_class=2, seed=5)
    np.testing.assert_allclose(loaded.predict_proba(X), lite_decoder.predict_proba(X), atol=1e-6)


def _pred(idx, conf, t=0.0):
    p = np.full(N_CLASSES, (1 - conf) / (N_CLASSES - 1))
    p[idx] = conf
    return Prediction(t, p, idx, conf, 0.0)


def test_emitter_requires_consecutive_and_blocks_repeats():
    em = WordEmitter(conf_threshold=0.6, min_consecutive=2)
    seq = [(0, .99), (3, .9), (3, .9), (3, .9), (3, .9), (0, .99), (3, .9), (3, .9), (5, .9), (7, .5), (5, .9)]
    out = [em.update(_pred(i, c)) for i, c in seq]
    words = [e.word for e in out if e]
    # слово 3 выдаётся один раз, после тишины — снова; слово 5 не набрало 2 подряд из-за неуверенного 7
    assert words == [VOCAB[3], VOCAB[3]]


def test_emitter_ignores_low_confidence():
    em = WordEmitter(conf_threshold=0.6, min_consecutive=2)
    assert all(em.update(_pred(4, 0.4)) is None for _ in range(5))


def test_streaming_decoder_handles_arbitrary_chunk_sizes(cfg, lite_decoder):
    x = np.random.default_rng(0).standard_normal((cfg.n_channels, 1000)).astype(np.float32)
    counts = []
    for chunk in (7, 25, 50, 333):
        sd = StreamingDecoder(cfg, lite_decoder)
        n = sum(len(sd.push(x[:, i:i + chunk])[0]) for i in range(0, 1000, chunk))
        counts.append(n)
    assert len(set(counts)) == 1                       # число предсказаний не зависит от нарезки
    assert counts[0] == (1000 - cfg.window_samples) // cfg.hop_samples + 1


def test_torch_models_forward_and_smoke_train(cfg, tmp_path):
    torch = pytest.importorskip("torch")
    from bci.decoder.torch_models import build_model
    for arch in ("cnn_bilstm", "transformer"):
        m = build_model(arch, cfg.n_channels, N_CLASSES)
        out = m(torch.randn(4, cfg.n_channels, cfg.window_samples))
        assert out.shape == (4, N_CLASSES)

    from bci.decoder.torch_decoder import TorchDecoder
    from bci.decoder.trainer import train_torch
    path = tmp_path / "net.pt"
    dec = train_torch(cfg, "cnn_bilstm", epochs=1, words_per_class=6, out_path=path, log=lambda *_: None)
    loaded = TorchDecoder.load(path, cfg)
    X, _ = build_dataset(cfg, words_per_class=2, seed=7)
    assert loaded.predict_proba(X).shape == (len(X), N_CLASSES)
    assert dec.predict_proba(X).shape == (len(X), N_CLASSES)
