"""
pipecat_agent/processors.py
---------------------------
Custom Pipecat FrameProcessors for Bolo OPD:
1. BoloSafetyProcessor:
   - Intercepts TranscriptionFrames from SarvamSTTService.
   - Emits live user transcript events to the WebSocket UI.
   - Runs deterministic emergency check (`check_emergency`) BEFORE the LLM;
     if red-flag symptoms are detected, short-circuits immediately with a
     direct Emergency wing warning.
2. BotTranscriptObserver:
   - Captures LLM TextFrames and forwards assistant reply bubbles to the UI.
"""

from typing import Awaitable, Callable
from pipecat.frames.frames import (
    Frame,
    InterruptionFrame,
    LLMFullResponseEndFrame,
    TextFrame,
    TranscriptionFrame,
    TTSSpeakFrame,
)
from pipecat.processors.frame_processor import FrameDirection, FrameProcessor
from services.symptom_mapper import check_emergency

UiEventCallback = Callable[[dict], Awaitable[None]]
LangLockCallback = Callable[[str], Awaitable[None]]

_MARATHI_MARKERS = (
    "माझ्या", "माझे", "माझं", "मला", "आहे", "नाही", "उद्या", "परवा",
    "पाहिजे", "दुखत", "ताप", "खोकला", "कधी", "नाव", "वय", "हो",
)


def _detect_session_lang(text: str, frame_lang: object = None) -> str:
    """Detect hi-IN, mr-IN, or en-IN from the patient's first spoken turn."""
    if frame_lang:
        s = str(frame_lang).lower()
        if "mr" in s:
            return "mr-IN"
        if "en" in s:
            return "en-IN"
        if "hi" in s:
            return "hi-IN"

    if any(marker in text for marker in _MARATHI_MARKERS):
        return "mr-IN"

    has_devanagari = any("\u0900" <= ch <= "\u097F" for ch in text)
    if has_devanagari:
        return "hi-IN"

    return "en-IN"


class BoloSafetyProcessor(FrameProcessor):
    """Intercepts user speech transcriptions for UI logging, language lock, and emergency safety."""

    def __init__(
        self,
        emit_ui_event: UiEventCallback | None = None,
        on_lang_locked: LangLockCallback | None = None,
    ):
        super().__init__()
        self._emit_ui_event = emit_ui_event
        self._on_lang_locked = on_lang_locked
        self.locked_lang: str | None = None

    async def process_frame(self, frame: Frame, direction: FrameDirection):
        await super().process_frame(frame, direction)

        if isinstance(frame, TranscriptionFrame) and frame.text.strip():
            text = frame.text.strip()

            if self.locked_lang is None:
                self.locked_lang = _detect_session_lang(
                    text, getattr(frame, "language", None)
                )
                if self._emit_ui_event:
                    await self._emit_ui_event(
                        {"type": "lang_locked", "lang": self.locked_lang}
                    )
                if self._on_lang_locked:
                    await self._on_lang_locked(self.locked_lang)

            if self._emit_ui_event:
                await self._emit_ui_event(
                    {
                        "type": "transcript",
                        "role": "user",
                        "text": text,
                        "lang": self.locked_lang,
                    }
                )

            emg = check_emergency(text)
            if emg["is_emergency"]:
                emergency_messages = {
                    "hi-IN": (
                        "कृपया अभी 108 पर कॉल करें और अकेले न रहें। किसी के साथ अस्पताल जाइए, "
                        "मैंने आपकी खबर इमरजेंसी विंग में कर दी है। आपके पहुँचने से पहले डॉक्टर वहाँ मौजूद होंगे।"
                    ),
                    "mr-IN": (
                        "कृपया आत्ताच १०८ वर कॉल करा आणि एकटे राहू नका. कोणासोबत तरी हॉस्पिटलमध्ये या, "
                        "मी इमर्जन्सी विंगमध्ये खबर दिली आहे. तुम्ही पोहोचण्याआधीच डॉक्टर तिथे हजर असतील."
                    ),
                    "en-IN": (
                        "Please call 108 right now and do not stay alone. Go to the hospital with someone—"
                        "I have informed the Emergency Wing, and a doctor will be ready before you arrive."
                    ),
                }
                alert_text = emergency_messages.get(
                    self.locked_lang or "hi-IN",
                    emergency_messages["hi-IN"],
                )
                if self._emit_ui_event:
                    await self._emit_ui_event(
                        {
                            "type": "emergency",
                            "keyword": emg["matched"],
                            "text": alert_text,
                            "lang": self.locked_lang or "hi-IN",
                        }
                    )
                    await self._emit_ui_event(
                        {"type": "transcript", "role": "bot", "text": alert_text}
                    )
                await self.push_frame(InterruptionFrame(), direction)
                await self.push_frame(TTSSpeakFrame(text=alert_text), direction)
                return

        await self.push_frame(frame, direction)


class BotTranscriptObserver(FrameProcessor):
    """Buffers streamed LLM TextFrames and sends complete bot bubbles to the UI."""

    def __init__(self, emit_ui_event: UiEventCallback | None = None):
        super().__init__()
        self._emit_ui_event = emit_ui_event
        self._buffer: list[str] = []

    async def process_frame(self, frame: Frame, direction: FrameDirection):
        await super().process_frame(frame, direction)

        if isinstance(frame, TextFrame) and frame.text:
            self._buffer.append(frame.text)
        elif isinstance(frame, LLMFullResponseEndFrame) and self._buffer:
            full_text = "".join(self._buffer).strip()
            self._buffer.clear()
            if full_text and self._emit_ui_event:
                await self._emit_ui_event(
                    {"type": "transcript", "role": "bot", "text": full_text}
                )

        await self.push_frame(frame, direction)
