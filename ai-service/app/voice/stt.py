import io
import os
import tempfile
import wave
from dataclasses import asdict, dataclass
from typing import Optional

import numpy as np
import soundfile as sf
from faster_whisper import WhisperModel
from pipecat.services.whisper.stt import Model as PipecatWhisperModel, WhisperSTTService
from pipecat.transcriptions.language import Language

from app.voice.config import voice_settings

# Extensible language map for Pipecat WhisperSTTService & faster-whisper
SUPPORTED_STT_LANGUAGES: dict[str, Language] = {
    "en": Language.EN,
    "hi": Language.HI,
    "kn": Language.KN,
    "ta": Language.TA,
    "te": Language.TE,
    "mr": Language.MR,
    "bn": Language.BN,
    "gu": Language.GU,
}


@dataclass
class TranscriptionResult:
    success: bool
    text: str
    status: str  # "ok" | "silence" | "unclear" | "empty_audio" | "invalid_audio" | "error"
    language: str
    duration_sec: float = 0.0
    confidence: Optional[float] = None
    error: Optional[str] = None
    groq_payload: Optional[dict] = None

    def to_dict(self) -> dict:
        return asdict(self)


def prepare_groq_input(
    transcript: str,
    conversation_id: Optional[str] = None,
    language: str = "en",
) -> dict:
    """Prepare transcribed text for the existing Groq AI customer-support endpoint."""
    return {
        "message": transcript.strip(),
        "conversationId": conversation_id,
        "language": language,
    }


def _with_hf_offline_fallback(factory):
    """Run model instantiation, retrying with HF_HUB_OFFLINE=1 if HF Hub is unreachable and model is cached."""
    prev_offline = os.environ.get("HF_HUB_OFFLINE")
    try:
        return factory()
    except Exception:
        os.environ["HF_HUB_OFFLINE"] = "1"
        return factory()
    finally:
        if prev_offline is None:
            os.environ.pop("HF_HUB_OFFLINE", None)
        else:
            os.environ["HF_HUB_OFFLINE"] = prev_offline


def create_pipecat_whisper_service(language: str = "en") -> WhisperSTTService:
    """Instantiate Pipecat's official WhisperSTTService for pipeline usage."""
    lang_code = (language or voice_settings.WHISPER_LANGUAGE).strip().lower()
    pipecat_lang = SUPPORTED_STT_LANGUAGES.get(lang_code, Language.EN)
    return _with_hf_offline_fallback(
        lambda: WhisperSTTService(
            settings=WhisperSTTService.Settings(
                model=voice_settings.WHISPER_MODEL or PipecatWhisperModel.BASE.value,
                language=pipecat_lang,
                no_speech_prob=voice_settings.WHISPER_NO_SPEECH_PROB,
            ),
            device=voice_settings.WHISPER_DEVICE,
            compute_type=voice_settings.WHISPER_COMPUTE_TYPE,
        )
    )


class LocalWhisperSTT:
    """Local faster-whisper Speech-to-Text engine with silence/error handling."""

    def __init__(
        self,
        model_size: Optional[str] = None,
        device: Optional[str] = None,
        compute_type: Optional[str] = None,
    ):
        self.model_size = model_size or voice_settings.WHISPER_MODEL
        self.device = device or voice_settings.WHISPER_DEVICE
        self.compute_type = compute_type or voice_settings.WHISPER_COMPUTE_TYPE
        self._model: Optional[WhisperModel] = None

    def get_model(self) -> WhisperModel:
        if self._model is None:
            self._model = _with_hf_offline_fallback(
                lambda: WhisperModel(
                    self.model_size,
                    device=self.device,
                    compute_type=self.compute_type,
                )
            )
        return self._model

    @staticmethod
    def _is_silent_wav(audio_bytes: bytes, rms_threshold: float = 15.0) -> Optional[bool]:
        """Return True if WAV PCM samples are effectively silent, None if not a plain WAV."""
        try:
            with wave.open(io.BytesIO(audio_bytes), "rb") as wf:
                frames = wf.readframes(wf.getnframes())
                if not frames:
                    return True
                sampwidth = wf.getsampwidth()
                if sampwidth == 2:
                    samples = np.frombuffer(frames, dtype=np.int16).astype(np.float32)
                elif sampwidth == 1:
                    samples = (np.frombuffer(frames, dtype=np.uint8).astype(np.float32) - 128.0) * 256.0
                else:
                    return False
                if samples.size == 0:
                    return True
                rms = float(np.sqrt(np.mean(np.square(samples))))
                return rms < rms_threshold
        except wave.Error:
            return None

    @staticmethod
    def _decode_audio_to_16k_float32(audio_bytes: bytes) -> Optional[np.ndarray]:
        """Decode WAV/FLAC/OGG bytes via soundfile into mono 16kHz float32 for faster-whisper."""
        try:
            samples, sample_rate = sf.read(io.BytesIO(audio_bytes), dtype="float32", always_2d=False)
            if samples.size == 0:
                return np.array([], dtype=np.float32)
            if samples.ndim > 1:
                samples = np.mean(samples, axis=1)
            if sample_rate != 16000 and samples.size > 1:
                target_len = int(round(samples.shape[0] * (16000.0 / float(sample_rate))))
                if target_len > 0:
                    x_old = np.linspace(0.0, 1.0, num=samples.shape[0], endpoint=False)
                    x_new = np.linspace(0.0, 1.0, num=target_len, endpoint=False)
                    samples = np.interp(x_new, x_old, samples).astype(np.float32)
            return np.ascontiguousarray(samples, dtype=np.float32)
        except Exception:
            return None

    def transcribe_bytes(
        self,
        audio_bytes: bytes,
        *,
        filename: str = "audio.wav",
        language: Optional[str] = None,
        conversation_id: Optional[str] = None,
    ) -> TranscriptionResult:
        target_lang = (language or voice_settings.WHISPER_LANGUAGE or "en").strip().lower()
        if target_lang == "auto":
            whisper_lang = None
        else:
            whisper_lang = target_lang if target_lang in SUPPORTED_STT_LANGUAGES else "en"

        if not audio_bytes or len(audio_bytes) < 44:
            return TranscriptionResult(
                success=False,
                text="",
                status="empty_audio",
                language=whisper_lang or "auto",
                error="Audio input is empty or too short to transcribe.",
            )

        # Quick silence check for WAV inputs
        if self._is_silent_wav(audio_bytes) is True:
            return TranscriptionResult(
                success=True,
                text="",
                status="silence",
                language=whisper_lang or "auto",
                duration_sec=0.0,
            )

        suffix = os.path.splitext(filename or "audio.wav")[1] or ".wav"
        tmp_path = None
        try:
            decoded_audio = self._decode_audio_to_16k_float32(audio_bytes)
            if decoded_audio is not None:
                if decoded_audio.size == 0:
                    return TranscriptionResult(
                        success=False,
                        text="",
                        status="empty_audio",
                        language=whisper_lang or "auto",
                        error="Audio input contains zero samples.",
                    )
                transcribe_input = decoded_audio
            else:
                with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
                    tmp.write(audio_bytes)
                    tmp_path = tmp.name
                transcribe_input = tmp_path

            model = self.get_model()
            segments_iter, info = model.transcribe(
                transcribe_input,
                language=whisper_lang,
                beam_size=1,
                condition_on_previous_text=False,
                vad_filter=True,
                vad_parameters={"min_silence_duration_ms": 250},
            )
            segments = list(segments_iter)
            duration_sec = round(float(getattr(info, "duration", 0.0) or 0.0), 3)
            detected_lang = getattr(info, "language", None) or whisper_lang or "en"

            if not segments:
                return TranscriptionResult(
                    success=True,
                    text="",
                    status="silence",
                    language=detected_lang,
                    duration_sec=duration_sec,
                )

            text_parts = []
            no_speech_probs = []
            for seg in segments:
                seg_text = (seg.text or "").strip()
                seg_no_speech = float(getattr(seg, "no_speech_prob", 0.0) or 0.0)
                no_speech_probs.append(seg_no_speech)
                if seg_text and seg_no_speech <= voice_settings.WHISPER_NO_SPEECH_PROB:
                    text_parts.append(seg_text)

            transcript = " ".join(text_parts).strip()
            avg_no_speech = sum(no_speech_probs) / len(no_speech_probs) if no_speech_probs else 1.0
            confidence = round(max(0.0, min(1.0, 1.0 - avg_no_speech)), 3)

            if not transcript:
                return TranscriptionResult(
                    success=True,
                    text="",
                    status="unclear",
                    language=detected_lang,
                    duration_sec=duration_sec,
                    confidence=confidence,
                )

            return TranscriptionResult(
                success=True,
                text=transcript,
                status="ok",
                language=detected_lang,
                duration_sec=duration_sec,
                confidence=confidence,
                groq_payload=prepare_groq_input(
                    transcript,
                    conversation_id=conversation_id,
                    language=detected_lang,
                ),
            )
        except Exception as exc:
            err_msg = str(exc)
            is_invalid = any(
                token in err_msg.lower()
                for token in ("invalid data", "could not", "eof", "decode", "format", "stream")
            )
            return TranscriptionResult(
                success=False,
                text="",
                status="invalid_audio" if is_invalid else "error",
                language=whisper_lang or "en",
                error=f"Transcription failed: {err_msg}",
            )
        finally:
            if tmp_path and os.path.exists(tmp_path):
                try:
                    os.remove(tmp_path)
                except OSError:
                    pass


local_whisper_stt = LocalWhisperSTT()
