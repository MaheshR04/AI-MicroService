import os
from pathlib import Path
from dotenv import load_dotenv

# Load environment variables from ai-service/.env (or fallback to process env)
_ENV_PATH = Path(__file__).resolve().parent.parent.parent / ".env"
if _ENV_PATH.exists():
    load_dotenv(dotenv_path=_ENV_PATH)
else:
    load_dotenv()


class VoiceSettings:
    """Configuration for the standalone Pipecat Voice Service."""

    SERVICE_NAME: str = "Enterprise CX Guardian Voice Service"
    VERSION: str = "1.0.0"
    ENVIRONMENT: str = os.getenv("ENVIRONMENT", "development")
    HOST: str = os.getenv("VOICE_HOST", "0.0.0.0")
    PORT: int = int(os.getenv("VOICE_PORT", 8001))
    LOG_LEVEL: str = os.getenv("LOG_LEVEL", "INFO")

    # Existing Groq credentials loaded from .env (never hardcoded)
    GROQ_API_KEY: str = os.getenv("GROQ_API_KEY", "")
    GROQ_MODEL: str = os.getenv("MODEL_NAME", "llama-3.3-70b-versatile")

    # Audio pipeline defaults (ready for Step 3 transport/STT/TTS)
    TRANSPORT: str = os.getenv("VOICE_TRANSPORT", "websocket")
    SAMPLE_RATE: int = int(os.getenv("VOICE_SAMPLE_RATE", 16000))
    CHANNELS: int = int(os.getenv("VOICE_CHANNELS", 1))

    # Local Whisper STT configuration (faster-whisper via Pipecat)
    WHISPER_MODEL: str = os.getenv("WHISPER_MODEL", "base")
    WHISPER_DEVICE: str = os.getenv("WHISPER_DEVICE", "cpu")
    WHISPER_COMPUTE_TYPE: str = os.getenv("WHISPER_COMPUTE_TYPE", "int8")
    WHISPER_LANGUAGE: str = os.getenv("WHISPER_LANGUAGE", "en")
    WHISPER_NO_SPEECH_PROB: float = float(os.getenv("WHISPER_NO_SPEECH_PROB", 0.6))

    # Local Kokoro TTS configuration (kokoro-onnx via Pipecat)
    KOKORO_VOICE: str = os.getenv("KOKORO_VOICE", "af_heart")
    KOKORO_LANGUAGE: str = os.getenv("KOKORO_LANGUAGE", "en-us")
    KOKORO_SPEED: float = float(os.getenv("KOKORO_SPEED", 1.0))
    KOKORO_CACHE_DIR: str = os.getenv(
        "KOKORO_CACHE_DIR",
        os.path.expanduser("~/.cache/pipecat/kokoro-onnx"),
    )

    # Upstream service URLs
    AI_SERVICE_URL: str = os.getenv("AI_SERVICE_URL", "http://localhost:8000")
    NODE_BACKEND_URL: str = os.getenv("NODE_BACKEND_URL", "http://localhost:5000")

    CORS_ORIGINS: list[str] = [
        "http://localhost:5173",
        "http://localhost:5174",
        "http://localhost:5175",
        "http://localhost:5176",
    ]


voice_settings = VoiceSettings()
