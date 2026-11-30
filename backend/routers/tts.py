"""
routers/tts.py — Text-to-Speech proxy for Sarvam AI (bulbul:v4-flash)
--------------------------------------------------------------------
Accepts { text, language_code, speaker?, pace? }, calls Sarvam AI TTS,
decodes the base64 WAV audio returned by Sarvam, and streams audio/wav
back to the React frontend.
"""

import base64
import io
import os
import struct
import wave
import httpx
from fastapi import APIRouter, HTTPException
from fastapi.responses import Response
from pydantic import BaseModel, Field

router = APIRouter()

SARVAM_TTS_URL = "https://api.sarvam.ai/text-to-speech"
SUPPORTED_LANGS = {
    "hi-IN",
    "mr-IN",
    "bn-IN",
    "ta-IN",
    "te-IN",
    "kn-IN",
    "ml-IN",
    "gu-IN",
    "pa-IN",
    "od-IN",
    "en-IN",
}


class TTSRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=2500)
    language_code: str = Field(default="hi-IN")
    speaker: str = Field(default="shubh")
    pace: float = Field(default=0.92, ge=0.5, le=2.0)


def _generate_silent_wav(duration_sec: float = 0.3, sample_rate: int = 16000) -> bytes:
    """Create a short valid WAV buffer for MOCK_MODE."""
    buf = io.BytesIO()
    n_frames = int(duration_sec * sample_rate)
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        wf.writeframes(struct.pack("<" + "h" * n_frames, *([0] * n_frames)))
    return buf.getvalue()


@router.post("/tts")
async def synthesize_speech(body: TTSRequest):
    """Convert text into natural Indian-language speech (WAV) via Sarvam AI."""
    mock_mode = os.getenv("MOCK_MODE", "false").lower() == "true"
    if mock_mode:
        return Response(content=_generate_silent_wav(), media_type="audio/wav")

    api_key = os.getenv("SARVAM_API_KEY", "").strip()
    if not api_key or api_key == "your_sarvam_api_key_here":
        raise HTTPException(
            status_code=500,
            detail="SARVAM_API_KEY is not configured in backend/.env",
        )

    lang = body.language_code if body.language_code in SUPPORTED_LANGS else "hi-IN"

    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.post(
                SARVAM_TTS_URL,
                headers={
                    "api-subscription-key": api_key,
                    "Content-Type": "application/json",
                },
                json={
                    "text": body.text,
                    "target_language_code": lang,
                    "language_code": lang,
                    "model": "bulbul:v3",
                    "speaker": (body.speaker or "shubh").lower(),
                    "pace": body.pace,
                    "speech_sample_rate": 22050,
                    "enable_preprocessing": True,
                },
            )
    except httpx.RequestError as exc:
        raise HTTPException(status_code=502, detail=f"Sarvam TTS network error: {exc}")

    if resp.status_code != 200:
        raise HTTPException(
            status_code=resp.status_code,
            detail=f"Sarvam TTS error: {resp.text}",
        )

    # Sarvam TTS returns JSON {"request_id": "...", "audios": ["<base64_wav>"]}
    content_type = resp.headers.get("content-type", "")
    if "application/json" in content_type:
        data = resp.json()
        audios = data.get("audios") or []
        if not audios:
            raise HTTPException(status_code=502, detail="Sarvam TTS returned no audio.")
        wav_bytes = base64.b64decode(audios[0])
    else:
        wav_bytes = resp.content

    return Response(content=wav_bytes, media_type="audio/wav")
