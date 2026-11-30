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


_SCRIPT_RANGES = (
    ("\u0980", "\u09FF", "bn-IN"),  # Bengali
    ("\u0A00", "\u0A7F", "pa-IN"),  # Gurmukhi (Punjabi)
    ("\u0A80", "\u0AFF", "gu-IN"),  # Gujarati
    ("\u0B00", "\u0B7F", "od-IN"),  # Odia
    ("\u0B80", "\u0BFF", "ta-IN"),  # Tamil
    ("\u0C00", "\u0C7F", "te-IN"),  # Telugu
    ("\u0C80", "\u0CFF", "kn-IN"),  # Kannada
    ("\u0D00", "\u0D7F", "ml-IN"),  # Malayalam
)

_LANG_PREFIX_MAP = {
    "hi": "hi-IN",
    "mr": "mr-IN",
    "bn": "bn-IN",
    "ta": "ta-IN",
    "te": "te-IN",
    "kn": "kn-IN",
    "ml": "ml-IN",
    "gu": "gu-IN",
    "pa": "pa-IN",
    "od": "od-IN",
    "or": "od-IN",
    "en": "en-IN",
}


def _detect_session_lang(text: str, frame_lang: object = None) -> str:
    """Detect any of the 11 Sarvam-supported languages from the first spoken turn."""
    if frame_lang:
        s = str(frame_lang).lower()
        for prefix, bcp47 in _LANG_PREFIX_MAP.items():
            if s.startswith(prefix):
                return bcp47

    for ch in text:
        for start, end, bcp47 in _SCRIPT_RANGES:
            if start <= ch <= end:
                return bcp47

    if any(marker in text for marker in _MARATHI_MARKERS):
        return "mr-IN"

    if any("\u0900" <= ch <= "\u097F" for ch in text):
        return "hi-IN"

    return "en-IN"


class BoloSafetyProcessor(FrameProcessor):
    """Intercepts user speech transcriptions for UI logging, language lock, and emergency safety."""

    def __init__(
        self,
        emit_ui_event: UiEventCallback | None = None,
        on_lang_locked: LangLockCallback | None = None,
        initial_lang: str | None = None,
    ):
        super().__init__()
        self._emit_ui_event = emit_ui_event
        self._on_lang_locked = on_lang_locked
        self.locked_lang: str | None = initial_lang or None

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
                    "bn-IN": (
                        "দয়া করে এখনই ১০৮ নম্বরে কল করুন এবং একা থাকবেন না। কারো সাথে হাসপাতালে যান, "
                        "আমি ইমার্জেন্সি উইংয়ে খবর দিয়েছি। আপনি পৌঁছানোর আগেই ডাক্তার সেখানে থাকবেন।"
                    ),
                    "ta-IN": (
                        "தயவுசெய்து உடனே 108-க்கு அழைக்கவும், தனியாக இருக்க வேண்டாம். யாருடனாவது மருத்துவமனைக்குச் செல்லுங்கள், "
                        "நான் அவசர சிகிச்சைப் பிரிவுக்குத் தெரிவித்துவிட்டேன். நீங்கள் செல்வதற்கு முன்பே மருத்துவர் தயாராக இருப்பார்."
                    ),
                    "te-IN": (
                        "దయచేసి వెంటనే 108కి కాల్ చేయండి మరియు ఒంటరిగా ఉండకండి. ఎవరితోనైనా ఆసుపత్రికి వెళ్ళండి, "
                        "నేను ఎమర్జెన్సీ వింగ్‌కు సమాచారం ఇచ్చాను. మీరు చేరుకునేలోపే డాక్టర్ అక్కడ సిద్ధంగా ఉంటారు."
                    ),
                    "kn-IN": (
                        "ದಯವಿಟ್ಟು ತಕ್ಷಣ 108ಕ್ಕೆ ಕರೆ ಮಾಡಿ ಮತ್ತು ಒಬ್ಬರೇ ಇರಬೇಡಿ. ಯಾರೊಂದಿಗಾದರೂ ಆಸ್ಪತ್ರೆಗೆ ಹೋಗಿ, "
                        "ನಾನು ಎಮರ್ಜೆನ್ಸಿ ವಿಂಗ್‌ಗೆ ಮಾಹಿತಿ ನೀಡಿದ್ದೇನೆ. ನೀವು ತಲುಪುವ ಮೊದಲೇ ವೈದ್ಯರು ಅಲ್ಲಿ ಇರುತ್ತಾರೆ."
                    ),
                    "ml-IN": (
                        "ദയവായി ഉടൻ 108-ൽ വിളിക്കുക, ഒറ്റയ്ക്ക് ഇരിക്കരുത്. ആരുടെയെങ്കിലും കൂടെ ആശുപത്രിയിൽ പോകൂ, "
                        "ഞാൻ എമർജൻസി വിംഗിൽ വിവരം അറിയിച്ചിട്ടുണ്ട്. നിങ്ങൾ എത്തുന്നതിന് മുമ്പ് ഡോക്ടർ അവിടെ ഉണ്ടാകും."
                    ),
                    "gu-IN": (
                        "કૃપા કરીને અત્યારે જ 108 પર કૉલ કરો અને એકલા ન રહો. કોઈની સાથે હોસ્પિટલ જાઓ, "
                        "મેં ઇમરજન્સી વિંગમાં જાણ કરી દીધી છે. તમારા પહોંચતા પહેલા ડૉક્ટર ત્યાં હાજર હશે."
                    ),
                    "pa-IN": (
                        "ਕਿਰਪਾ ਕਰਕੇ ਹੁਣੇ 108 ਤੇ ਕਾਲ ਕਰੋ ਅਤੇ ਇਕੱਲੇ ਨਾ ਰਹੋ। ਕਿਸੇ ਦੇ ਨਾਲ ਹਸਪਤਾਲ ਜਾਓ, "
                        "ਮੈਂ ਐਮਰਜੈਂਸੀ ਵਿੰਗ ਨੂੰ ਸੂਚਿਤ ਕਰ ਦਿੱਤਾ ਹੈ। ਤੁਹਾਡੇ ਪਹੁੰਚਣ ਤੋਂ ਪਹਿਲਾਂ ਡਾਕਟਰ ਉੱਥੇ ਮੌਜੂਦ ਹੋਣਗੇ।"
                    ),
                    "od-IN": (
                        "ଦୟାକରି ଏବେ 108 କୁ କଲ୍ କରନ୍ତୁ ଏବଂ ଏକା ରୁହନ୍ତୁ ନାହିଁ। କାହା ସହିତ ହସ୍ପିଟାଲକୁ ଯାଆନ୍ତୁ, "
                        "ମୁଁ ଇମର୍ଜେନ୍ସି ୱିଙ୍ଗକୁ ଖବର ଦେଇସାରିଛି। ଆପଣ ପହଞ୍ଚିବା ପୂର୍ବରୁ ଡାକ୍ତର ସେଠାରେ ଉପସ୍ଥିତ ରହିବେ।"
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
