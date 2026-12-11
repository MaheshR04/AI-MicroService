import asyncio
import importlib
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from typing import Optional
from fastapi import FastAPI, File, Form, HTTPException, Response, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import uvicorn

from app.core.logger import logger
from app.database.connection import db_connection
from app.repositories.factory import RepositoryFactory
from app.voice.chat_bridge import VoiceChatError, process_voice_chat_turn
from app.voice.config import voice_settings
from app.voice.stt import SUPPORTED_STT_LANGUAGES, local_whisper_stt
from app.voice.tts import SUPPORTED_TTS_LANGUAGES, local_kokoro_tts


class TTSRequest(BaseModel):
    text: str
    voice: Optional[str] = None
    language: Optional[str] = None
    speed: Optional[float] = None
    format: str = "wav"


def _get_pipecat_status() -> dict:
    """Verify Pipecat package, Groq LLM, and Kokoro TTS service importability."""
    try:
        pipecat_mod = importlib.import_module("pipecat")
        importlib.import_module("pipecat.services.groq.llm")
        kokoro_ready = False
        try:
            importlib.import_module("pipecat.services.kokoro.tts")
            kokoro_ready = True
        except Exception:
            kokoro_ready = False
        return {
            "installed": True,
            "version": getattr(pipecat_mod, "__version__", "installed"),
            "groq_llm_ready": True,
            "kokoro_tts_ready": kokoro_ready,
        }
    except Exception as exc:
        return {
            "installed": False,
            "version": None,
            "groq_llm_ready": False,
            "kokoro_tts_ready": False,
            "error": str(exc),
        }


@asynccontextmanager
async def lifespan(app: FastAPI):
    try:
        await db_connection.connect_to_mongo()
        RepositoryFactory.initialize()
        logger.info("[VoiceService] MongoDB connected and repositories initialized.")
    except Exception as exc:
        logger.warning(f"[VoiceService] MongoDB startup warning: {exc}")

    # Preload Whisper STT and Kokoro TTS in background so first voice call is fast
    async def _preload_models():
        try:
            await asyncio.to_thread(local_whisper_stt.get_model)
            await asyncio.to_thread(local_kokoro_tts.get_model)
            logger.info("[VoiceService] Preloaded Whisper STT and Kokoro TTS models.")
        except Exception as exc:
            logger.warning(f"[VoiceService] Model preload warning: {exc}")

    preload_task = asyncio.create_task(_preload_models())
    yield
    preload_task.cancel()
    try:
        await db_connection.close_connection()
    except Exception:
        pass


app = FastAPI(
    title=voice_settings.SERVICE_NAME,
    version=voice_settings.VERSION,
    description="Standalone Pipecat real-time voice microservice (connected to existing Groq AIServiceManager).",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=voice_settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health", tags=["Health"])
@app.get("/api/v1/voice/health", tags=["Health"])
async def voice_health_check():
    """Health check endpoint for the standalone Pipecat voice service."""
    pipecat_info = _get_pipecat_status()
    return {
        "success": True,
        "service": voice_settings.SERVICE_NAME,
        "version": voice_settings.VERSION,
        "environment": voice_settings.ENVIRONMENT,
        "port": voice_settings.PORT,
        "transport": voice_settings.TRANSPORT,
        "sampleRate": voice_settings.SAMPLE_RATE,
        "groqConfigured": bool(voice_settings.GROQ_API_KEY.strip()),
        "groqModel": voice_settings.GROQ_MODEL,
        "whisper": {
            "engine": "faster-whisper",
            "model": voice_settings.WHISPER_MODEL,
            "device": voice_settings.WHISPER_DEVICE,
            "computeType": voice_settings.WHISPER_COMPUTE_TYPE,
            "defaultLanguage": voice_settings.WHISPER_LANGUAGE,
            "supportedLanguages": sorted(SUPPORTED_STT_LANGUAGES.keys()),
            "pipecatClass": "WhisperSTTService",
        },
        "tts": {
            "engine": "kokoro-onnx",
            "voice": voice_settings.KOKORO_VOICE,
            "defaultLanguage": voice_settings.KOKORO_LANGUAGE,
            "speed": voice_settings.KOKORO_SPEED,
            "supportedLanguages": sorted(SUPPORTED_TTS_LANGUAGES.keys()),
            "pipecatClass": "KokoroTTSService",
        },
        "pipecat": pipecat_info,
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


@app.post("/api/v1/voice/stt", tags=["Speech-to-Text"])
async def transcribe_audio(
    file: UploadFile = File(...),
    language: Optional[str] = Form(default=None),
    conversation_id: Optional[str] = Form(default=None),
):
    """Transcribe uploaded audio locally using faster-whisper and prepare Groq-ready text."""
    audio_bytes = await file.read()
    if not audio_bytes:
        raise HTTPException(status_code=400, detail="Uploaded audio file is empty.")

    result = local_whisper_stt.transcribe_bytes(
        audio_bytes,
        filename=file.filename or "audio.wav",
        language=language or voice_settings.WHISPER_LANGUAGE,
        conversation_id=conversation_id,
    )

    if not result.success and result.status in ("empty_audio", "invalid_audio"):
        raise HTTPException(status_code=400, detail=result.error or "Invalid audio input.")
    if not result.success:
        raise HTTPException(status_code=500, detail=result.error or "Transcription error.")

    return {
        "success": True,
        "message": "Transcription processed",
        "data": result.to_dict(),
    }


@app.post("/api/v1/voice/tts", tags=["Text-to-Speech"])
async def synthesize_speech(payload: TTSRequest):
    """Synthesize text locally using kokoro-onnx and return WAV audio or base64 JSON."""
    result = local_kokoro_tts.synthesize_to_wav_bytes(
        payload.text,
        voice=payload.voice,
        language=payload.language,
        speed=payload.speed,
    )
    if not result.success and result.status == "empty_text":
        raise HTTPException(status_code=400, detail=result.error or "Text input is empty.")
    if not result.success:
        raise HTTPException(status_code=500, detail=result.error or "TTS synthesis failed.")

    if (payload.format or "wav").strip().lower() == "json":
        return {
            "success": True,
            "message": "Speech synthesized successfully",
            "data": result.to_metadata_dict(include_base64=True),
        }

    return Response(
        content=result.wav_bytes,
        media_type="audio/wav",
        headers={
            "Content-Disposition": 'inline; filename="response.wav"',
            "X-Voice-Id": result.voice,
            "X-Sample-Rate": str(result.sample_rate),
        },
    )


@app.post("/api/v1/voice/chat", tags=["Voice Chat"])
@app.post("/api/v1/voice/converse", tags=["Voice Chat"])
async def voice_chat(
    file: UploadFile = File(...),
    session_id: Optional[str] = Form(default=None),
    language: Optional[str] = Form(default=None),
    user_id: Optional[str] = Form(default=None),
    temperature: Optional[float] = Form(default=None),
    include_audio: bool = Form(default=False),
    tts_voice: Optional[str] = Form(default=None),
):
    """Transcribe spoken customer audio with Whisper, generate a reply via Groq, and optionally synthesize TTS."""
    audio_bytes = await file.read()
    if not audio_bytes:
        raise HTTPException(status_code=400, detail="Uploaded audio file is empty.")

    try:
        data = await process_voice_chat_turn(
            audio_bytes,
            filename=file.filename or "audio.wav",
            language=language or voice_settings.WHISPER_LANGUAGE,
            session_id=session_id,
            user_id=user_id,
            temperature=temperature,
            include_audio=include_audio,
            tts_voice=tts_voice,
        )
    except VoiceChatError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message)

    return {
        "success": True,
        "message": "Voice query processed successfully",
        "data": data,
    }


if __name__ == "__main__":
    uvicorn.run(
        "app.voice.main:app",
        host=voice_settings.HOST,
        port=voice_settings.PORT,
        reload=voice_settings.ENVIRONMENT == "development",
    )
