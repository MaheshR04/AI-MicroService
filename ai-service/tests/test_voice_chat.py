import asyncio
import io
import os
import subprocess
import sys
import tempfile
import uuid
import wave
from unittest.mock import AsyncMock, patch

import pytest
from fastapi.testclient import TestClient

from app.voice.main import app


def _create_silence_wav(duration_sec: float = 1.0, sample_rate: int = 16000) -> bytes:
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        wf.writeframes(b"\x00\x00" * int(sample_rate * duration_sec))
    return buf.getvalue()


def _create_spoken_english_wav(text: str) -> bytes:
    if sys.platform != "win32":
        pytest.skip("Windows SAPI speech synthesis unavailable on non-Windows environment.")
    fd, path = tempfile.mkstemp(suffix=".wav")
    os.close(fd)
    try:
        safe_text = text.replace("'", "''")
        ps_cmd = (
            "Add-Type -AssemblyName System.Speech; "
            "$s = New-Object System.Speech.Synthesis.SpeechSynthesizer; "
            "$s.Rate = -1; "
            f"$s.SetOutputToWaveFile('{path}'); "
            f"$s.Speak('{safe_text}'); "
            "$s.Dispose()"
        )
        completed = subprocess.run(
            ["powershell", "-NoProfile", "-Command", ps_cmd],
            capture_output=True,
            text=True,
            timeout=20,
        )
        if completed.returncode != 0:
            pytest.skip(f"Local SAPI speech synthesis unavailable: {completed.stderr}")
        with open(path, "rb") as f:
            return f.read()
    finally:
        if os.path.exists(path):
            os.remove(path)


def test_voice_chat_end_to_end_and_multi_turn_context():
    """Verify Whisper STT -> existing Groq AIServiceManager -> multi-turn MongoDB context."""
    groq_key = os.getenv("GROQ_API_KEY", "").strip()
    if not groq_key or groq_key == "test-key-placeholder":
        pytest.skip("Live Groq API key not configured in CI test environment.")
    session_id = f"conv_voice_e2e_{uuid.uuid4().hex[:10]}"
    wav_turn_1 = _create_spoken_english_wav(
        "Hello, my name is Mahesh and my JioFiber router is blinking red."
    )
    wav_turn_2 = _create_spoken_english_wav(
        "What is my name and which device issue did I just mention?"
    )

    with TestClient(app) as client:
        res1 = client.post(
            "/api/v1/voice/chat",
            files={"file": ("turn1.wav", wav_turn_1, "audio/wav")},
            data={"session_id": session_id, "language": "en"},
        )
        assert res1.status_code == 200
        body1 = res1.json()
        assert body1["success"] is True
        data1 = body1["data"]
        assert data1["sessionId"] == session_id
        assert "mahesh" in data1["transcript"].lower() or "router" in data1["transcript"].lower()
        assert len(data1["reply"]) > 10
        assert data1["ai"]["historyLength"] >= 2

        res2 = client.post(
            "/api/v1/voice/chat",
            files={"file": ("turn2.wav", wav_turn_2, "audio/wav")},
            data={"session_id": session_id, "language": "en"},
        )
        assert res2.status_code == 200
        data2 = res2.json()["data"]
        assert data2["sessionId"] == session_id
        assert data2["ai"]["historyLength"] >= 4
        reply2_lower = data2["reply"].lower()
        assert "mahesh" in reply2_lower or "jiofiber" in reply2_lower or "router" in reply2_lower


def test_voice_chat_silence_and_empty_audio():
    silence_bytes = _create_silence_wav(1.0)
    with TestClient(app) as client:
        res_silence = client.post(
            "/api/v1/voice/chat",
            files={"file": ("silence.wav", silence_bytes, "audio/wav")},
            data={"language": "en"},
        )
        assert res_silence.status_code == 200
        data = res_silence.json()["data"]
        assert data["stt"]["status"] == "silence"
        assert data["transcript"] == ""
        assert data["reply"] == ""
        assert data["ai"] is None

        res_empty = client.post(
            "/api/v1/voice/chat",
            files={"file": ("empty.wav", b"", "audio/wav")},
        )
        assert res_empty.status_code == 400


def test_voice_chat_groq_timeout_and_invalid_response():
    wav_bytes = _create_spoken_english_wav("Please check my recharge status.")
    with TestClient(app) as client:
        with patch(
            "app.voice.chat_bridge.ai_service.process_message",
            new=AsyncMock(side_effect=asyncio.TimeoutError()),
        ):
            res_timeout = client.post(
                "/api/v1/voice/chat",
                files={"file": ("q.wav", wav_bytes, "audio/wav")},
                data={"language": "en"},
            )
            assert res_timeout.status_code == 504

        with patch(
            "app.voice.chat_bridge.ai_service.process_message",
            new=AsyncMock(return_value={"reply": ""}),
        ):
            res_invalid = client.post(
                "/api/v1/voice/chat",
                files={"file": ("q.wav", wav_bytes, "audio/wav")},
                data={"language": "en"},
            )
            assert res_invalid.status_code == 502


def test_voice_chat_multi_turn_session_context_with_mocked_llm():
    """Verify Whisper STT + AIServiceManager history + unique session_id preservation."""
    from contextlib import nullcontext
    from app.database.connection import db_connection
    from app.services.ai_service import ai_service

    session_id = f"conv_voice_ctx_{uuid.uuid4().hex[:10]}"
    wav_turn_1 = _create_spoken_english_wav("My JioFiber router is blinking red.")
    wav_turn_2 = _create_spoken_english_wav("What device issue did I just mention?")
    captured_prompts = []

    class _InMemoryConvManager:
        def __init__(self):
            self.convs = {}

        async def conversation_exists(self, cid, user_id=None, is_admin=False):
            return cid in self.convs

        async def conversation_exists_any(self, cid):
            return cid in self.convs

        async def create_conversation(self, conversation_id, metadata=None, user_id=None):
            self.convs.setdefault(conversation_id, [])

        async def save_message(self, conversation_id, role, content, metadata=None):
            msg_id = f"msg_{uuid.uuid4().hex[:8]}"
            self.convs.setdefault(conversation_id, []).append(
                {"message_id": msg_id, "role": role, "content": content}
            )
            return {"message_id": msg_id}

        async def format_history_for_prompt(self, cid):
            msgs = self.convs.get(cid, [])[:-1]
            return "\n".join(f"{m['role']}: {m['content']}" for m in msgs)

        async def get_recent_messages(self, cid):
            return self.convs.get(cid, [])

    async def fake_generate(prompt, system_prompt=None, temperature=None, max_tokens=None):
        captured_prompts.append(prompt)
        if len(captured_prompts) == 1:
            return {
                "reply": "I can help with your JioFiber router blinking red. Please check the fiber cable.",
                "model": "llama-3.3-70b-versatile",
                "prompt_tokens": 50,
                "completion_tokens": 18,
                "latency_ms": 25.0,
                "fallback": False,
            }
        return {
            "reply": "You mentioned your JioFiber router is blinking red.",
            "model": "llama-3.3-70b-versatile",
            "prompt_tokens": 90,
            "completion_tokens": 12,
            "latency_ms": 22.0,
            "fallback": False,
        }

    with TestClient(app) as client:
        conv_patch = (
            patch.object(ai_service, "conv_mgr", _InMemoryConvManager())
            if db_connection.db is None
            else nullcontext()
        )
        with conv_patch, patch("app.services.ai_service.ai_service.client.generate", side_effect=fake_generate):
            res1 = client.post(
                "/api/v1/voice/chat",
                files={"file": ("turn1.wav", wav_turn_1, "audio/wav")},
                data={"session_id": session_id, "language": "en"},
            )
            assert res1.status_code == 200
            d1 = res1.json()["data"]
            assert d1["sessionId"] == session_id
            assert d1["ai"]["historyLength"] >= 2

            res2 = client.post(
                "/api/v1/voice/chat",
                files={"file": ("turn2.wav", wav_turn_2, "audio/wav")},
                data={"session_id": session_id, "language": "en"},
            )
            assert res2.status_code == 200
            d2 = res2.json()["data"]
            assert d2["sessionId"] == session_id
            assert d2["ai"]["historyLength"] >= 4
            assert len(captured_prompts) == 2
            assert "router" in captured_prompts[1].lower()
