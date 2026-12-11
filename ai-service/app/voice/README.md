# Pipecat Voice Service (`app.voice`)

Standalone real-time voice microservice built with FastAPI, Pipecat (`1.18.0`), and local `faster-whisper` STT, isolated from the existing Groq REST chatbot (`app.main` on port `8000`).

## Prerequisites

Activate the workspace Python virtual environment from the repository root:

```powershell
.\.venv\Scripts\Activate.ps1
```

Ensure `ai-service/.env` contains your existing `GROQ_API_KEY` (never hardcode keys in source files). Optional voice/STT variables:

- `VOICE_HOST=0.0.0.0`
- `VOICE_PORT=8001`
- `VOICE_TRANSPORT=websocket`
- `VOICE_SAMPLE_RATE=16000`
- `VOICE_CHANNELS=1`
- `WHISPER_MODEL=base`
- `WHISPER_DEVICE=cpu`
- `WHISPER_COMPUTE_TYPE=int8`
- `WHISPER_LANGUAGE=en`

## Run Independently

From the `ai-service` directory:

```powershell
cd ai-service
..\.venv\Scripts\python.exe -m uvicorn app.voice.main:app --host 0.0.0.0 --port 8001 --reload
```

## Endpoints

- `GET http://localhost:8001/health`
- `GET http://localhost:8001/api/v1/voice/health`
- `POST http://localhost:8001/api/v1/voice/stt` (`multipart/form-data`: `file`, optional `language`, optional `conversation_id`)
- `POST http://localhost:8001/api/v1/voice/chat` (`multipart/form-data`: `file`, optional `session_id`, optional `language`, optional `user_id`, optional `temperature`)

## Test Local Whisper STT & Voice Chat

```powershell
cd ai-service
..\.venv\Scripts\python.exe -m pytest tests/test_voice_stt.py tests/test_voice_chat.py -v
```
