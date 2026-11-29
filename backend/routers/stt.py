"""
routers/stt.py — Speech-to-Text proxy for Sarvam AI (saaras:v4)
----------------------------------------------------------------
Accepts an uploaded audio blob from the browser MediaRecorder,
forwards it to Sarvam AI with language auto-detection (hi-IN / mr-IN / en-IN),
and returns { transcript, language_code, confidence }.
"""

import os
import httpx
from fastapi import APIRouter, File, Form, HTTPException, UploadFile

router = APIRouter()

SARVAM_STT_URL = "https://api.sarvam.ai/speech-to-text"


@router.post("/stt")
async def transcribe_audio(
    file: UploadFile = File(...),
    lang_hint: str = Form("unknown"),
    mode: str = Form("codemix"),
):
    """
    Transcribe patient speech via Sarvam AI saaras:v4.
    - lang_hint='unknown' enables automatic language detection across Hindi, Marathi, English.
    - mode='codemix' preserves Hinglish / Marathi-English code-mixed words.
    """
    mock_mode = os.getenv("MOCK_MODE", "false").lower() == "true"
    if mock_mode:
        return {
            "transcript": "Mere bachche ko teen din se bukhaar aur khansi hai",
            "language_code": "hi-IN",
            "confidence": 0.95,
        }

    api_key = os.getenv("SARVAM_API_KEY", "").strip()
    if not api_key or api_key == "your_sarvam_api_key_here":
        raise HTTPException(
            status_code=500,
            detail="SARVAM_API_KEY is not configured in backend/.env",
        )

    audio_bytes = await file.read()
    if not audio_bytes:
        raise HTTPException(status_code=400, detail="Empty audio file received.")

    raw_ct = (file.content_type or "audio/webm").split(";")[0].strip().lower()
    content_type = raw_ct if raw_ct else "audio/webm"
    filename = file.filename or "recording.webm"

    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.post(
                SARVAM_STT_URL,
                headers={"api-subscription-key": api_key},
                files={"file": (filename, audio_bytes, content_type)},
                data={
                    "model": "saaras:v4",
                    "language_code": lang_hint,
                    "mode": mode,
                },
            )
    except httpx.RequestError as exc:
        raise HTTPException(status_code=502, detail=f"Sarvam STT network error: {exc}")

    if resp.status_code != 200:
        raise HTTPException(
            status_code=resp.status_code,
            detail=f"Sarvam STT error: {resp.text}",
        )

    payload = resp.json()
    transcript = (payload.get("transcript") or "").strip()
    detected_lang = payload.get("language_code") or (
        "hi-IN" if lang_hint == "unknown" else lang_hint
    )

    # Sarvam's language_probability is language-ID confidence, NOT ASR transcript confidence.
    # Only use explicit 'confidence' if provided; otherwise a non-empty transcript is valid.
    raw_conf = payload.get("confidence")
    if raw_conf is None:
        confidence = 0.0 if not transcript else 0.92
    else:
        confidence = float(raw_conf)

    return {
        "transcript": transcript,
        "language_code": detected_lang,
        "confidence": confidence,
        "language_probability": payload.get("language_probability"),
    }
