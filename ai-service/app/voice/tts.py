import base64
import io
import wave
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Optional

import numpy as np
from kokoro_onnx import Kokoro
from pipecat.services.kokoro.tts import (
    KokoroTTSService,
    _ensure_model_files,
)
from pipecat.transcriptions.language import Language

from app.voice.config import voice_settings

SUPPORTED_TTS_LANGUAGES: dict[str, tuple[Language, str]] = {
    "en": (Language.EN, "en-us"),
    "en-us": (Language.EN_US, "en-us"),
    "en-gb": (Language.EN_GB, "en-gb"),
    "hi": (Language.HI, "hi"),
    "es": (Language.ES, "es"),
    "fr": (Language.FR_FR, "fr-fr"),
    "it": (Language.IT, "it"),
    "ja": (Language.JA, "ja"),
    "pt": (Language.PT_BR, "pt-br"),
}


@dataclass
class TTSResult:
    success: bool
    status: str  # "ok" | "empty_text" | "error"
    voice: str
    language: str
    sample_rate: int = 24000
    duration_sec: float = 0.0
    wav_bytes: bytes = b""
    error: Optional[str] = None

    def to_metadata_dict(self, include_base64: bool = False) -> dict:
        data = {
            "success": self.success,
            "status": self.status,
            "voice": self.voice,
            "language": self.language,
            "sampleRate": self.sample_rate,
            "durationSec": self.duration_sec,
            "mimeType": "audio/wav",
            "byteLength": len(self.wav_bytes),
            "error": self.error,
        }
        if include_base64 and self.wav_bytes:
            data["base64"] = base64.b64encode(self.wav_bytes).decode("ascii")
        return data

    def to_dict(self) -> dict:
        d = asdict(self)
        d.pop("wav_bytes", None)
        return d


def _get_kokoro_paths() -> tuple[Path, Path]:
    cache_dir = Path(voice_settings.KOKORO_CACHE_DIR)
    return cache_dir / "kokoro-v1.0.onnx", cache_dir / "voices-v1.0.bin"


def create_pipecat_kokoro_service(
    voice: Optional[str] = None,
    language: str = "en",
    speed: Optional[float] = None,
) -> KokoroTTSService:
    """Instantiate Pipecat's official KokoroTTSService for real-time pipelines."""
    lang_key = (language or "en").strip().lower()
    pipecat_lang, _ = SUPPORTED_TTS_LANGUAGES.get(lang_key, (Language.EN, "en-us"))
    model_path, voices_path = _get_kokoro_paths()
    return KokoroTTSService(
        model_path=str(model_path),
        voices_path=str(voices_path),
        settings=KokoroTTSService.Settings(
            voice=voice or voice_settings.KOKORO_VOICE,
            language=pipecat_lang,
            speed=float(speed if speed is not None else voice_settings.KOKORO_SPEED),
        ),
    )


class LocalKokoroTTS:
    """Local kokoro-onnx Text-to-Speech engine for voice responses."""

    def __init__(
        self,
        default_voice: Optional[str] = None,
        default_language: Optional[str] = None,
        default_speed: Optional[float] = None,
    ):
        self.default_voice = default_voice or voice_settings.KOKORO_VOICE
        self.default_language = default_language or voice_settings.KOKORO_LANGUAGE
        self.default_speed = float(
            default_speed if default_speed is not None else voice_settings.KOKORO_SPEED
        )
        self._kokoro: Optional[Kokoro] = None

    def get_model(self) -> Kokoro:
        if self._kokoro is None:
            model_path, voices_path = _get_kokoro_paths()
            _ensure_model_files(model_path, voices_path)
            self._kokoro = Kokoro(str(model_path), str(voices_path))
        return self._kokoro

    @staticmethod
    def _encode_wav_pcm16(samples: np.ndarray, sample_rate: int) -> bytes:
        clipped = np.clip(samples, -1.0, 1.0)
        pcm16 = (clipped * 32767.0).astype(np.int16)
        buf = io.BytesIO()
        with wave.open(buf, "wb") as wf:
            wf.setnchannels(1)
            wf.setsampwidth(2)
            wf.setframerate(int(sample_rate))
            wf.writeframes(pcm16.tobytes())
        return buf.getvalue()

    def synthesize_to_wav_bytes(
        self,
        text: str,
        *,
        voice: Optional[str] = None,
        language: Optional[str] = None,
        speed: Optional[float] = None,
    ) -> TTSResult:
        clean_text = (text or "").strip()
        target_voice = (voice or self.default_voice).strip()
        lang_key = (language or self.default_language or "en-us").strip().lower()
        _, kokoro_lang = SUPPORTED_TTS_LANGUAGES.get(lang_key, (Language.EN, "en-us"))
        target_speed = max(0.5, min(2.0, float(speed if speed is not None else self.default_speed)))

        if not clean_text:
            return TTSResult(
                success=False,
                status="empty_text",
                voice=target_voice,
                language=kokoro_lang,
                error="Text input is empty; cannot synthesize speech.",
            )

        try:
            model = self.get_model()
            if target_voice not in model.voices:
                target_voice = "af_heart" if "af_heart" in model.voices else next(iter(model.voices))

            samples, sample_rate = model.create(
                clean_text,
                voice=target_voice,
                speed=target_speed,
                lang=kokoro_lang,
            )
            wav_bytes = self._encode_wav_pcm16(samples, int(sample_rate))
            duration_sec = round(float(len(samples)) / float(sample_rate), 3) if sample_rate else 0.0

            return TTSResult(
                success=True,
                status="ok",
                voice=target_voice,
                language=kokoro_lang,
                sample_rate=int(sample_rate),
                duration_sec=duration_sec,
                wav_bytes=wav_bytes,
            )
        except Exception as exc:
            return TTSResult(
                success=False,
                status="error",
                voice=target_voice,
                language=kokoro_lang,
                error=f"Kokoro TTS synthesis failed: {exc}",
            )


local_kokoro_tts = LocalKokoroTTS()
