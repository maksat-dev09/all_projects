import pytest

from bci.config import BCIConfig
from bci.decoder.dataset import build_dataset
from bci.decoder.lite import LiteDecoder


@pytest.fixture(scope="session")
def cfg():
    return BCIConfig()


@pytest.fixture(scope="session")
def lite_decoder(cfg):
    """Небольшой LDA, обученный «на лету» (несколько секунд) — независимо от models/."""
    Xtr, ytr = build_dataset(cfg, words_per_class=30, seed=11)
    Xva, yva = build_dataset(cfg, words_per_class=10, seed=12)
    return LiteDecoder(cfg).fit(Xtr, ytr, Xva, yva)
