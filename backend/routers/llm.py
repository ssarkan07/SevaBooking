"""
routers/llm.py — Natural Regional Response Generator via Sarvam AI LLM
--------------------------------------------------------------------
Uses Sarvam AI's `sarvam-105b-conversations` (OpenAI-compatible endpoint)
to rephrase verified hospital facts into warm, natural, spoken Hindi,
Marathi, or English sentences suitable for elderly & low-literacy patients.

Falls back cleanly to `fallback_text` if MOCK_MODE=true or if the LLM
request times out/fails, so the voice flow never stalls.
"""

import json
import os
import httpx
from fastapi import APIRouter
from pydantic import BaseModel, Field

router = APIRouter()

SARVAM_CHAT_URL = "https://api.sarvam.ai/v1/chat/completions"

LANG_INSTRUCTIONS = {
    "hi-IN": (
        "Reply in simple, polite spoken Hindi using Devanagari script "
        "(you may keep common words like OPD, Token, Room in English/Devanagari so TTS reads them naturally)."
    ),
    "mr-IN": (
        "Reply in simple, polite spoken Marathi using Devanagari script "
        "(conversational rural Maharashtra style; keep OPD, Token, Room clear)."
    ),
    "en-IN": "Reply in simple, polite Indian English.",
}


class RespondRequest(BaseModel):
    state: str = Field(..., min_length=1)
    language_code: str = Field(default="hi-IN")
    user_transcript: str = Field(default="")
    context: dict = Field(default_factory=dict)
    fallback_text: str = Field(..., min_length=1)


@router.post("/respond")
async def generate_response(body: RespondRequest):
    """Generate a warm, natural spoken reply grounded strictly in `context`."""
    mock_mode = os.getenv("MOCK_MODE", "false").lower() == "true"
    api_key = os.getenv("SARVAM_API_KEY", "").strip()

    if mock_mode or not api_key or api_key == "your_sarvam_api_key_here":
        return {"text": body.fallback_text, "source": "fallback"}

    lang_rule = LANG_INSTRUCTIONS.get(body.language_code, LANG_INSTRUCTIONS["hi-IN"])

    system_prompt = (
        "You are Bolo OPD, a warm, respectful outpatient appointment assistant at "
        "Malegaon District Government Hospital in Maharashtra, India. "
        "Your users are elderly citizens, daily-wage workers, and rural patients. "
        f"{lang_rule} "
        "Rules:\n"
        "1. Keep your reply to 1 or 2 short, clear spoken sentences.\n"
        "2. Do NOT use markdown, emojis, bullet points, or asterisks.\n"
        "3. Use ONLY the exact department, room, time, doctor, token, name, age, and ETA "
        "values given in Verified Context. Never invent or alter any number or timing.\n"
        "4. If Current Step is MEDICINE_ADVICE, NEVER suggest or name any medicine/tablet; "
        "politely say you are an AI assistant, they should see a doctor, and offer to book an OPD appointment.\n"
        "5. If Current Step is HOSPITAL_INFO, answer the timing/doctor/room question using Verified Context.\n"
        "6. If Current Step is SMALL_TALK (e.g. dhanyawad / namaste), reply warmly and briefly."
    )

    user_prompt = (
        f"Current Step: {body.state}\n"
        f"Patient Just Said: {body.user_transcript or '(none)'}\n"
        f"Verified Context: {json.dumps(body.context, ensure_ascii=False)}\n"
        f"Reference Phrasing: {body.fallback_text}\n\n"
        "Generate the natural spoken reply:"
    )

    try:
        async with httpx.AsyncClient(timeout=8.0) as client:
            resp = await client.post(
                SARVAM_CHAT_URL,
                headers={
                    "Authorization": f"Bearer {api_key}",
                    "api-subscription-key": api_key,
                    "Content-Type": "application/json",
                },
                json={
                    "model": "sarvam-105b-conversations",
                    "messages": [
                        {"role": "system", "content": system_prompt},
                        {"role": "user", "content": user_prompt},
                    ],
                    "temperature": 0.2,
                    "max_tokens": 120,
                },
            )

        if resp.status_code != 200:
            return {"text": body.fallback_text, "source": "fallback"}

        data = resp.json()
        text = (
            data.get("choices", [{}])[0]
            .get("message", {})
            .get("content", "")
            .strip()
        )
        if not text:
            return {"text": body.fallback_text, "source": "fallback"}

        return {"text": text, "source": "llm"}
    except Exception:
        return {"text": body.fallback_text, "source": "fallback"}
