import io
import os
import subprocess
import sys
import tempfile
import wave

import pytest
from fastapi.testclient import TestClient

from app.voice.main import app
from app.voice.stt import create_pipecat_whisper_service, local_whisper_stt

client = TestClient(app)


def _create_silence_wav(duration_sec: float = 1.0, sample_rate: int = 16000) -> bytes:
    buf = io.BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        wf.writeframes(b"\x00\x00" * int(sample_rate * duration_sec))
    return buf.getvalue()


def _create_spoken_english_wav(text: str = "Hello, I need help with my internet recharge plan.") -> bytes:
    """Generate a local spoken English WAV using Windows SAPI (no external API)."""
    if sys.platform != "win32":
        pytest.skip("Windows SAPI speech synthesis unavailable on non-Windows environment.")
    fd, path = tempfile.mkstemp(suffix=".wav")
    os.close(fd)
    try:
        ps_cmd = (
            "Add-Type -AssemblyName System.Speech; "
            "$s = New-Object System.Speech.Synthesis.SpeechSynthesizer; "
            "$s.Rate = -1; "
            f"$s.SetOutputToWaveFile('{path}'); "
            f"$s.Speak('{text}'); "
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


def test_voice_service_health():
    response = client.get("/health")
    assert response.status_code == 200
    payload = response.json()
    assert payload["success"] is True
    assert payload["pipecat"]["installed"] is True
    assert payload["pipecat"]["groq_llm_ready"] is True
    assert payload["whisper"]["engine"] == "faster-whisper"
    assert payload["whisper"]["model"] == "base"


def test_pipecat_whisper_service_class_instantiation():
    service = create_pipecat_whisper_service("en")
    assert service is not None
    assert service.__class__.__name__ == "WhisperSTTService"


def test_spoken_sentence_transcription():
    wav_bytes = _create_spoken_english_wav("Hello, I need help with my internet recharge plan.")
    result = local_whisper_stt.transcribe_bytes(
        wav_bytes,
        filename="sample.wav",
        language="en",
        conversation_id="conv_voice_test_01",
    )
    assert result.success is True
    assert result.status == "ok"
    transcript_lower = result.text.lower()
    assert "hello" in transcript_lower
    assert "internet" in transcript_lower or "recharge" in transcript_lower or "plan" in transcript_lower
    assert result.groq_payload is not None
    assert result.groq_payload["message"] == result.text
    assert result.groq_payload["conversationId"] == "conv_voice_test_01"


def test_silence_audio_handling():
    silence_bytes = _create_silence_wav(1.0)
    result = local_whisper_stt.transcribe_bytes(silence_bytes, filename="silence.wav", language="en")
    assert result.success is True
    assert result.status == "silence"
    assert result.text == ""


def test_empty_and_invalid_audio_handling():
    empty_result = local_whisper_stt.transcribe_bytes(b"", filename="empty.wav", language="en")
    assert empty_result.success is False
    assert empty_result.status == "empty_audio"

    invalid_result = local_whisper_stt.transcribe_bytes(
        b"not-valid-audio-data-" * 10,
        filename="corrupt.wav",
        language="en",
    )
    assert invalid_result.success is False
    assert invalid_result.status in ("invalid_audio", "error")


def test_stt_endpoint_with_spoken_and_empty_audio():
    wav_bytes = _create_spoken_english_wav("My network speed is very slow today.")
    res_ok = client.post(
        "/api/v1/voice/stt",
        files={"file": ("query.wav", wav_bytes, "audio/wav")},
        data={"language": "en", "conversation_id": "conv_ep_01"},
    )
    assert res_ok.status_code == 200
    body = res_ok.json()
    assert body["success"] is True
    assert body["data"]["status"] == "ok"
    assert "network" in body["data"]["text"].lower() or "slow" in body["data"]["text"].lower()
    assert body["data"]["groq_payload"]["conversationId"] == "conv_ep_01"

    res_empty = client.post(
        "/api/v1/voice/stt",
        files={"file": ("empty.wav", b"", "audio/wav")},
    )
    assert res_empty.status_code == 400
