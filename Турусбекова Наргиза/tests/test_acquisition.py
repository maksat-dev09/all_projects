import numpy as np
import pytest

from bci.acquisition.filters import StreamingFilter
from bci.acquisition.ringbuffer import RingBuffer
from bci.acquisition.simulator import SignalSimulator
from bci.vocabulary import WORD2IDX


def _tone_power(x, fs, f):
    spec = np.abs(np.fft.rfft(x * np.hanning(len(x)))) ** 2
    freqs = np.fft.rfftfreq(len(x), 1 / fs)
    return spec[np.argmin(np.abs(freqs - f))]


def test_filter_kills_mains_and_keeps_signal(cfg):
    fs = cfg.fs
    t = np.arange(10 * fs) / fs
    x = (np.sin(2 * np.pi * 10 * t) + 5 * np.sin(2 * np.pi * 50 * t) + 20.0)[None, :]
    flt = StreamingFilter.from_config(cfg)
    y = np.concatenate([flt.process(x[:, i:i + 25]) for i in range(0, x.shape[1], 25)], axis=1)[0, 2 * fs:]
    x = x[0, 2 * fs:]
    atten_50 = 10 * np.log10(_tone_power(x, fs, 50) / _tone_power(y, fs, 50))
    keep_10 = 10 * np.log10(_tone_power(y, fs, 10) / _tone_power(x, fs, 10))
    assert atten_50 > 30                  # наводка подавлена > 30 дБ
    assert abs(keep_10) < 1.0             # полезная частота почти не искажена
    assert abs(y.mean()) < 0.05           # постоянная составляющая убрана


def test_chunked_equals_whole(cfg):
    x = np.random.default_rng(0).standard_normal((cfg.n_channels, 1000))
    a = StreamingFilter.from_config(cfg).process(x)
    f = StreamingFilter.from_config(cfg)
    b = np.concatenate([f.process(x[:, i:i + 25]) for i in range(0, 1000, 25)], axis=1)
    np.testing.assert_allclose(a, b, atol=1e-4)   # потоковая обработка = целиком


def test_simulator_shapes_labels_and_reproducibility(cfg):
    a, b = SignalSimulator(cfg, seed=3), SignalSimulator(cfg, seed=3)
    a.queue_phrase(["да", "нет"]); b.queue_phrase(["да", "нет"])
    xa, la = a.read_with_labels(1500)
    xb, _ = b.read_with_labels(1500)
    assert xa.shape == (cfg.n_channels, 1500) and xa.dtype == np.float32
    np.testing.assert_array_equal(xa, xb)                       # детерминизм при одинаковом seed
    assert set(np.unique(la)) == {0, WORD2IDX["да"], WORD2IDX["нет"]} or WORD2IDX["нет"] not in la
    assert WORD2IDX["да"] in la


def test_simulator_busy_flag_and_pending(cfg):
    sim = SignalSimulator(cfg, seed=1)
    assert not sim.is_busy
    sim.queue_phrase(["привет"])
    assert sim.is_busy and sim.pending_samples == int((cfg.lead_in_sec + cfg.word_sec) * cfg.fs)
    sim.read(sim.pending_samples)
    assert not sim.is_busy


def test_unknown_word_rejected(cfg):
    with pytest.raises(KeyError):
        SignalSimulator(cfg, seed=1).queue_word("абракадабра")


def test_mains_present_in_raw_signal(cfg):
    sim = SignalSimulator(cfg, seed=2, mains=True)
    x = sim.read(2000)[0]
    assert _tone_power(x, cfg.fs, 50) > 100 * _tone_power(SignalSimulator(cfg, seed=2, mains=False).read(2000)[0], cfg.fs, 50)


def test_ringbuffer():
    rb = RingBuffer(2, 10)
    rb.append(np.arange(6, dtype=np.float32).reshape(1, 6).repeat(2, axis=0))
    assert rb.get().shape == (2, 6)
    rb.append(np.arange(6, 16, dtype=np.float32).reshape(1, 10).repeat(2, axis=0))
    np.testing.assert_array_equal(rb.get()[0], np.arange(6, 16))
