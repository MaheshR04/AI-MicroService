import asyncio
import uuid
from typing import Optional

from app.core.logger import logger
from app.services.ai_service import ai_service
from app.voice.config import voice_settings
from app.voice.stt import local_whisper_stt
from app.voice.tts import local_kokoro_tts


class VoiceChatError(Exception):
    """Structured error raised during voice-to-Groq processing."""

    def __init__(self, status_code: int, message: str, error_code: str = "VOICE_CHAT_ERROR"):
        super().__init__(message)
        self.status_code = status_code
        self.message = message
        self.error_code = error_code


async def process_voice_chat_turn(
    audio_bytes: bytes,
    *,
    filename: str = "audio.wav",
    language: Optional[str] = None,
    session_id: Optional[str] = None,
    user_id: Optional[str] = None,
    temperature: Optional[float] = None,
    timeout_sec: float = 35.0,
    include_audio: bool = False,
    tts_voice: Optional[str] = None,
) -> dict:
    """
    Transcribe spoken audio via local Whisper STT and route the recognized text
    through the existing Groq AIServiceManager (preserving system prompt,
    MongoDB conversation history, and token logging).
    """
    active_session_id = (session_id or "").strip() or f"voice_{uuid.uuid4()}"
    target_lang = (language or voice_settings.WHISPER_LANGUAGE or "en").strip().lower()

    # 1. Local Whisper STT (run in threadpool so event loop stays responsive)
    stt_result = await asyncio.to_thread(
        local_whisper_stt.transcribe_bytes,
        audio_bytes,
        filename=filename,
        language=target_lang,
        conversation_id=active_session_id,
    )

    if not stt_result.success:
        status_code = 400 if stt_result.status in ("empty_audio", "invalid_audio") else 500
        raise VoiceChatError(
            status_code=status_code,
            message=stt_result.error or "Failed to transcribe audio.",
            error_code=stt_result.status.upper(),
        )

    # 2. Handle silence / unclear speech gracefully without calling Groq
    if stt_result.status in ("silence", "unclear") or not stt_result.text.strip():
        return {
            "sessionId": active_session_id,
            "transcript": "",
            "reply": "",
            "stt": {
                "status": stt_result.status,
                "language": stt_result.language,
                "durationSec": stt_result.duration_sec,
                "confidence": stt_result.confidence,
            },
            "ai": None,
        }

    # 3. Pass recognized text to existing Groq AIServiceManager (concise voice mode)
    try:
        ai_result = await asyncio.wait_for(
            ai_service.process_message(
                message=stt_result.text.strip(),
                conversation_id=active_session_id,
                temperature=temperature,
                user_id=user_id,
                max_tokens=220,
                voice_mode=True,
            ),
            timeout=timeout_sec,
        )
    except asyncio.TimeoutError as exc:
        logger.error(f"[VoiceChat] Groq AI request timed out for session '{active_session_id}'")
        raise VoiceChatError(
            status_code=504,
            message="Groq AI response timed out. Please try again.",
            error_code="GROQ_TIMEOUT",
        ) from exc
    except Exception as exc:
        logger.error(f"[VoiceChat] Groq AI processing failed for session '{active_session_id}': {exc}")
        raise VoiceChatError(
            status_code=502,
            message=f"Groq AI service error: {exc}",
            error_code="GROQ_ERROR",
        ) from exc

    if not isinstance(ai_result, dict) or not str(ai_result.get("reply", "")).strip():
        raise VoiceChatError(
            status_code=502,
            message="Invalid or empty response received from Groq AI service.",
            error_code="INVALID_AI_RESPONSE",
        )

    reply_text = str(ai_result["reply"]).strip()
    if ai_result.get("fallback") and reply_text.startswith("Error:"):
        raise VoiceChatError(
            status_code=502,
            message=reply_text,
            error_code="GROQ_API_ERROR",
        )

    response_payload = {
        "sessionId": ai_result.get("conversation_id", active_session_id),
        "transcript": stt_result.text.strip(),
        "reply": reply_text,
        "stt": {
            "status": stt_result.status,
            "language": stt_result.language,
            "durationSec": stt_result.duration_sec,
            "confidence": stt_result.confidence,
        },
        "ai": {
            "messageId": ai_result.get("message_id"),
            "model": ai_result.get("model"),
            "historyLength": ai_result.get("historyLength", 0),
            "processingTime": ai_result.get("processingTime"),
            "usage": ai_result.get("usage"),
            "fallback": bool(ai_result.get("fallback", False)),
        },
    }

    if include_audio:
        tts_result = await asyncio.to_thread(
            local_kokoro_tts.synthesize_to_wav_bytes,
            reply_text,
            voice=tts_voice,
            language=target_lang,
        )
        if not tts_result.success:
            raise VoiceChatError(
                status_code=500,
                message=tts_result.error or "Failed to synthesize voice response.",
                error_code="TTS_ERROR",
            )
        response_payload["audio"] = tts_result.to_metadata_dict(include_base64=True)

    return response_payload
