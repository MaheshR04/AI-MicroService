import base64
import io
import os
import uuid
import wave

import pytest
from fastapi.testclient import TestClient

from app.voice.main import app
from app.voice.tts import create_pipecat_kokoro_service, local_kokoro_tts
from tests.test_voice_chat import _create_spoken_english_wav


def test_kokoro_tts_health_check():
    with TestClient(app) as client:
        res = client.get("/health")
        assert res.status_code == 200
        body = res.json()
        assert body["success"] is True
        assert body["pipecat"]["kokoro_tts_ready"] is True
        assert body["tts"]["engine"] == "kokoro-onnx"
        assert body["tts"]["pipecatClass"] == "KokoroTTSService"


def test_pipecat_kokoro_service_class_instantiation():
    service = create_pipecat_kokoro_service(voice="af_heart", language="en")
    assert service is not None
    assert service.__class__.__name__ == "KokoroTTSService"


def test_local_kokoro_tts_synthesis_and_empty_text():
    res_ok = local_kokoro_tts.synthesize_to_wav_bytes(
        "Hello, I can help you troubleshoot your JioFiber router.",
        voice="af_heart",
        language="en",
    )
    assert res_ok.success is True
    assert res_ok.status == "ok"
    assert res_ok.sample_rate == 24000
    assert res_ok.duration_sec > 0.5
    assert res_ok.wav_bytes[:4] == b"RIFF"

    with wave.open(io.BytesIO(res_ok.wav_bytes), "rb") as wf:
        assert wf.getnchannels() == 1
        assert wf.getsampwidth() == 2
        assert wf.getframerate() == 24000
        assert wf.getnframes() > 0

    res_empty = local_kokoro_tts.synthesize_to_wav_bytes("   ")
    assert res_empty.success is False
    assert res_empty.status == "empty_text"


def test_tts_endpoint_wav_and_json_responses():
    with TestClient(app) as client:
        res_wav = client.post(
            "/api/v1/voice/tts",
            json={
                "text": "Your recharge plan is active.",
                "voice": "af_heart",
                "language": "en",
                "format": "wav",
            },
        )
        assert res_wav.status_code == 200
        assert res_wav.headers["content-type"].startswith("audio/wav")
        assert res_wav.content[:4] == b"RIFF"

        res_json = client.post(
            "/api/v1/voice/tts",
            json={
                "text": "Please restart your router and wait two minutes.",
                "format": "json",
            },
        )
        assert res_json.status_code == 200
        payload = res_json.json()["data"]
        assert payload["status"] == "ok"
        assert payload["mimeType"] == "audio/wav"
        decoded = base64.b64decode(payload["base64"])
        assert decoded[:4] == b"RIFF"

        res_empty = client.post(
            "/api/v1/voice/tts",
            json={"text": ""},
        )
        assert res_empty.status_code == 400


def test_voice_chat_with_kokoro_tts_audio():
    groq_key = os.getenv("GROQ_API_KEY", "").strip()
    if not groq_key or groq_key == "test-key-placeholder":
        pytest.skip("Live Groq API key not configured in CI test environment.")
    session_id = f"conv_voice_tts_{uuid.uuid4().hex[:10]}"
    wav_in = _create_spoken_english_wav("My JioFiber internet speed is very slow.")

    with TestClient(app) as client:
        res = client.post(
            "/api/v1/voice/chat",
            files={"file": ("query.wav", wav_in, "audio/wav")},
            data={
                "session_id": session_id,
                "language": "en",
                "include_audio": "true",
            },
        )
        assert res.status_code == 200
        data = res.json()["data"]
        assert data["sessionId"] == session_id
        assert len(data["reply"]) > 10
        assert "audio" in data
        assert data["audio"]["status"] == "ok"
        assert data["audio"]["mimeType"] == "audio/wav"
        assert data["audio"]["durationSec"] > 0.5
        wav_out = base64.b64decode(data["audio"]["base64"])
        assert wav_out[:4] == b"RIFF"
