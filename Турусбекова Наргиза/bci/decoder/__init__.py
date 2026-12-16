"""Модуль декодирования речи. PyTorch подключается лениво — только если он нужен."""
from .base import BaseDecoder
from .lite import LiteDecoder

__all__ = ["BaseDecoder", "LiteDecoder"]
