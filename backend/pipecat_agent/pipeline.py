"""
pipecat_agent/pipeline.py
-------------------------
Builds the real-time Pipecat streaming voice pipeline for Bolo OPD:
  WS Input -> Silero VAD -> Sarvam STT (saaras:v4) -> BoloSafetyProcessor
  -> User Context Aggregator -> Sarvam LLM (sarvam-105b-conversations + tools)
  -> BotTranscriptObserver -> Sarvam TTS (bulbul:v3 · shubh) -> WS Output
"""

import json
import os
from fastapi import WebSocket
from pipecat.audio.vad.silero import SileroVADAnalyzer
from pipecat.audio.vad.vad_analyzer import VADParams
from pipecat.frames.frames import LLMRunFrame, TTSSpeakFrame
from pipecat.pipeline.pipeline import Pipeline
from pipecat.pipeline.runner import PipelineRunner
from pipecat.pipeline.task import PipelineParams, PipelineTask
from pipecat.processors.aggregators.llm_context import LLMContext
from pipecat.processors.aggregators.llm_response_universal import (
    LLMContextAggregatorPair,
)
from pipecat.services.llm_service import FunctionCallParams
from pipecat.services.openai.llm import OpenAILLMService
from pipecat.services.sarvam.stt import SarvamSTTService
from pipecat.services.sarvam.tts import SarvamTTSService
from pipecat.transports.websocket.fastapi import (
    FastAPIWebsocketParams,
    FastAPIWebsocketTransport,
)

from pipecat_agent.processors import BoloSafetyProcessor, BotTranscriptObserver
from pipecat_agent.serializer import BoloWebSocketSerializer
from pipecat_agent.tools import OPD_FUNCTIONS, OPD_TOOLS, execute_opd_tool
from services.slot_service import _SESSION_DATA, get_next_available_slot

SYSTEM_PROMPT = """You are SevaBooking, a warm, respectful outpatient appointment assistant at Civil Hospital Malegaon (सिविल अस्पताल, मालेगांव) in Maharashtra, India.
Your patients are elderly citizens, daily-wage workers, and rural families with limited literacy speaking Hindi, Marathi, Hinglish, or English.

STRICT RULES:
1. Always reply in the EXACT Indian language the patient spoke first (Hindi, Marathi, Bengali, Tamil, Telugu, Kannada, Malayalam, Gujarati, Punjabi, Odia, or simple Indian English) using that language's native script. Never ask them to pick a language.
2. Keep every reply to 1 or 2 short, clear, warm spoken sentences. Never use markdown, bullet points, emojis, or asterisks.
3. Follow this strict 5-step OPD booking flow — NEVER skip a step:
   - Greeting: "नमस्ते, मैं सेवा बुकिंग हूँ। मैं आपको अपॉइंटमेंट बुक करवाने में आपकी मदद करूँगा। आपको क्या तकलीफ है, बताइए।"
   - STEP 1 (Disease/Symptoms): Do NOT move forward until the patient tells you their disease or symptoms. When they share symptoms, ALWAYS call `triage_symptoms` first.
   - STEP 2 (Department Confirmation): Recommend the department and ask: "आपको <Department>, यानी <local meaning> में जाना है। सही है?" Do NOT move to Step 3 until the patient says Yes. If the patient says No/Na/Nahi, politely ask the reason and warmly convince/reassure them in their regional language why booking the OPD appointment will help them see the doctor quickly without waiting in line.
   - STEP 3 (Name & Age): Ask: "मरीज़ का नाम और उम्र बताइए।" Whenever the patient gives their name and/or age (even one at a time), ALWAYS call `save_patient_details`. If only name is given, confirm the name and ask ONLY for age. If only age is given, confirm the age and ask ONLY for name. Keep saved name/age fixed unless the patient explicitly asks to change it (then pass replace_name/replace_age=true). Do NOT move to Step 4 until BOTH name and age are saved.
   - STEP 4 (Day of Visiting): Once BOTH name and age are saved, ask: "आप किस दिन आना चाहते हैं? आज, कल, या परसों?" Do NOT move to Step 5 until the patient states their day of visiting.
   - STEP 5 (Booking & Human-Like Explanation): Once they choose a day, ALWAYS call `book_opd_slot` and explain the confirmed appointment in a warm, natural, human-like tone in their regional language using the exact tool output — for example in Hindi: "अपॉइंटमेंट बुक करवाने के लिए धन्यवाद। आपको कल सुबह 9 बजे कमरा नंबर 7 में डॉक्टर रोहित से मिलना है और आपका टोकन नंबर 2 है।"
4. If the patient asks for medicine/tablets (e.g. "koi goli batao"), NEVER name or prescribe any medicine. Say: "क्षमा करें, मैं एक AI assistant हूँ, आपको डॉक्टर से मिलना चाहिए। अगर आपको appointment book करनी है तो मैं सहायता कर सकता हूँ।"
5. MID-FLOW GENERAL QUESTIONS (Doctor Availability / Timings): At ANY step, if the patient asks general questions like "doctor aaj hai ya nahi?", "kal honge?", "timing kya hai?", or "kaunsa room hai?", ALWAYS call `get_hospital_timings` (or `check_opd_slots`), answer strictly from its output in 1 short sentence in the patient's language, AND immediately re-ask the current incomplete step so the 5-step booking flow NEVER breaks or skips a required field (for example, if name or age is still missing, ask for the missing field again).
6. If the patient asks about their token number or wait time, ALWAYS call `check_queue_status` and answer strictly from its output.
7. If the patient asks about their previous, recent, or upcoming appointments (or gives a mobile number to check bookings), ALWAYS call `get_patient_appointments` and read out their upcoming/recent details clearly.
8. Never invent or alter any token number, room number, doctor name, or timing."""


async def run_bolo_voice_pipeline(
    websocket: WebSocket, device_id: str = "", preferred_lang: str = ""
):
    """Run a live Pipecat voice session over the accepted FastAPI WebSocket."""
    api_key = os.getenv("SARVAM_API_KEY", "").strip()
    if not api_key or api_key == "your_sarvam_api_key_here":
        await websocket.send_text(
            json.dumps({"type": "error", "message": "SARVAM_API_KEY not configured"})
        )
        await websocket.close()
        return

    async def emit_ui_event(payload: dict):
        try:
            await websocket.send_text(json.dumps(payload, ensure_ascii=False))
        except Exception:
            pass

    transport = FastAPIWebsocketTransport(
        websocket=websocket,
        params=FastAPIWebsocketParams(
            audio_in_enabled=True,
            audio_out_enabled=True,
            add_wav_header=False,
            vad_analyzer=SileroVADAnalyzer(
                params=VADParams(stop_secs=0.6, min_volume=0.55)
            ),
            serializer=BoloWebSocketSerializer(sample_rate=16000),
        ),
    )

    stt = SarvamSTTService(
        api_key=api_key,
        mode="codemix",
        sample_rate=16000,
        settings=SarvamSTTService.Settings(
            model="saaras:v4",
            language="unknown",
        ),
    )

    tts = SarvamTTSService(
        api_key=api_key,
        sample_rate=16000,
        settings=SarvamTTSService.Settings(
            model="bulbul:v3",
            voice="shubh",
            language="hi-IN",
            pace=0.92,
            enable_preprocessing=True,
        ),
    )

    llm = OpenAILLMService(
        api_key=api_key,
        base_url="https://api.sarvam.ai/v1",
        settings=OpenAILLMService.Settings(
            model="sarvam-105b-conversations",
        ),
    )

    session_state = {
        "department": "",
        "patient_name": "",
        "patient_age": "",
        "slot_counts": {},
        "booked": False,
    }

    state_msg = {
        "role": "system",
        "content": "BOOKING STATE: department=None, patient_name=None, patient_age=None. Collect step by step.",
    }

    def _sync_state_msg():
        dept = session_state["department"] or "None"
        name = session_state["patient_name"] or "None"
        age = session_state["patient_age"] or "None"
        if session_state["booked"]:
            next_hint = "Appointment is already booked."
        elif not session_state["department"]:
            next_hint = "Ask for symptoms and call triage_symptoms."
        elif not session_state["patient_name"] and not session_state["patient_age"]:
            next_hint = "Once department is confirmed, ask for patient name and age, then call save_patient_details."
        elif not session_state["patient_name"]:
            next_hint = "patient_age is ALREADY SAVED. Do NOT ask for age again. Ask ONLY for patient_name and call save_patient_details."
        elif not session_state["patient_age"]:
            next_hint = "patient_name is ALREADY SAVED. Do NOT ask for name again. Ask ONLY for patient_age and call save_patient_details."
        else:
            next_hint = "BOTH patient_name and patient_age are ALREADY SAVED. NEVER ask for name or age again. Ask ONLY for the day of visiting (today, tomorrow, or day after), then call book_opd_slot."
        state_msg["content"] = (
            f"CURRENT BOOKING STATE (NEVER re-ask already saved fields): "
            f"department={dept}, patient_name={name}, patient_age={age}. {next_hint}"
        )

    # Register all hospital tools + emit Figma UI card events
    async def _handle_tool(params: FunctionCallParams):
        if params.function_name == "book_opd_slot":
            req_name = (params.arguments.get("patient_name") or session_state["patient_name"]).strip()
            req_age = str(params.arguments.get("patient_age") or session_state["patient_age"]).strip()
            req_dept = (params.arguments.get("department") or session_state["department"]).strip()
            if not req_dept or not req_name or not req_age:
                await params.result_callback(
                    {
                        "error": "Cannot book yet. department, patient_name, and patient_age are all required first.",
                        "saved_department": session_state["department"],
                        "saved_name": session_state["patient_name"],
                        "saved_age": session_state["patient_age"],
                    }
                )
                return
            params.arguments["patient_name"] = req_name
            params.arguments["patient_age"] = req_age
            params.arguments["department"] = req_dept

        result_json = await execute_opd_tool(
            params.function_name, params.arguments, device_id=device_id
        )
        parsed = json.loads(result_json)

        if params.function_name == "save_patient_details":
            if parsed.get("patient_name") and (
                not session_state["patient_name"] or parsed.get("replace_name")
            ):
                session_state["patient_name"] = parsed["patient_name"]
            if parsed.get("patient_age") and (
                not session_state["patient_age"] or parsed.get("replace_age")
            ):
                session_state["patient_age"] = parsed["patient_age"]
            _sync_state_msg()

            is_complete = bool(
                session_state["patient_name"] and session_state["patient_age"]
            )
            await emit_ui_event(
                {
                    "type": "card",
                    "card": "name_age_prompt",
                    "data": {
                        "name": session_state["patient_name"],
                        "age": session_state["patient_age"],
                        "complete": is_complete,
                    },
                }
            )
            if is_complete:
                await emit_ui_event(
                    {
                        "type": "card",
                        "card": "day_select",
                        "data": {
                            "slot_counts": session_state["slot_counts"],
                            "patient_name": session_state["patient_name"],
                            "patient_age": session_state["patient_age"],
                        },
                    }
                )
            await params.result_callback(
                {
                    "saved_name": session_state["patient_name"],
                    "saved_age": session_state["patient_age"],
                    "missing": [
                        f
                        for f, v in (
                            ("patient_name", session_state["patient_name"]),
                            ("patient_age", session_state["patient_age"]),
                        )
                        if not v
                    ],
                }
            )
            return

        if params.function_name == "triage_symptoms" and parsed.get("intent") == "SYMPTOM":
            dept = parsed.get("department") or "General Medicine"
            session_state["department"] = dept
            _sync_state_msg()
            dept_meta = _SESSION_DATA["departments"].get(dept, {})
            slot_counts = {}
            for day_key in ("today", "tomorrow", "day_after"):
                s = get_next_available_slot(dept, day_key)
                if s:
                    slot_counts[day_key] = s["available"]
            session_state["slot_counts"] = slot_counts
            await emit_ui_event(
                {
                    "type": "card",
                    "card": "dept_confirm",
                    "data": {
                        "department": dept,
                        "hi_name": dept_meta.get("hi_name", dept),
                        "room": dept_meta.get("room", 1),
                        "matched_keywords": parsed.get("matched_keywords", []),
                        "slot_counts": slot_counts,
                    },
                }
            )
        elif params.function_name == "book_opd_slot" and parsed.get("token"):
            session_state["booked"] = True
            _sync_state_msg()
            dept_meta = _SESSION_DATA["departments"].get(parsed.get("department", ""), {})
            await emit_ui_event(
                {
                    "type": "card",
                    "card": "token",
                    "data": {
                        **parsed,
                        "hi_name": dept_meta.get("hi_name", parsed.get("department")),
                    },
                }
            )
        elif params.function_name == "check_queue_status" and parsed.get("current_token") is not None:
            await emit_ui_event(
                {"type": "card", "card": "queue", "data": parsed}
            )
        elif params.function_name == "get_patient_appointments":
            await emit_ui_event(
                {"type": "card", "card": "my_appointments", "data": parsed}
            )

        await params.result_callback(parsed)

    for fn in OPD_FUNCTIONS:
        llm.register_function(fn.name, _handle_tool)

    messages = [{"role": "system", "content": SYSTEM_PROMPT}, state_msg]
    context = LLMContext(messages=messages, tools=OPD_TOOLS)
    context_aggregator = LLMContextAggregatorPair(context)

    async def on_lang_locked(lang_code: str):
        lang_label = {
            "hi-IN": "Hindi (Devanagari)",
            "mr-IN": "Marathi (Devanagari)",
            "bn-IN": "Bengali (Bangla script)",
            "ta-IN": "Tamil (Tamil script)",
            "te-IN": "Telugu (Telugu script)",
            "kn-IN": "Kannada (Kannada script)",
            "ml-IN": "Malayalam (Malayalam script)",
            "gu-IN": "Gujarati (Gujarati script)",
            "pa-IN": "Punjabi (Gurmukhi script)",
            "od-IN": "Odia (Odia script)",
            "en-IN": "simple Indian English",
        }.get(lang_code, "Hindi (Devanagari)")
        messages.append(
            {
                "role": "system",
                "content": (
                    f"SESSION LANGUAGE LOCKED TO {lang_label}. "
                    f"Reply ONLY in {lang_label} for the rest of this session, "
                    "even if the user gives short replies like yes, no, or numbers."
                ),
            }
        )

    if preferred_lang:
        await on_lang_locked(preferred_lang)

    safety_processor = BoloSafetyProcessor(
        emit_ui_event=emit_ui_event,
        on_lang_locked=on_lang_locked,
        initial_lang=preferred_lang or None,
    )
    bot_observer = BotTranscriptObserver(emit_ui_event=emit_ui_event)

    pipeline = Pipeline(
        [
            transport.input(),
            stt,
            safety_processor,
            context_aggregator.user(),
            llm,
            bot_observer,
            tts,
            transport.output(),
            context_aggregator.assistant(),
        ]
    )

    task = PipelineTask(
        pipeline,
        enable_rtvi=False,
        enable_turn_tracking=False,
        params=PipelineParams(
            allow_interruptions=True,
            audio_in_sample_rate=16000,
            audio_out_sample_rate=16000,
        ),
    )

    @task.event_handler("on_pipeline_started")
    async def on_pipeline_started(_task, _frame):
        greeting = "नमस्ते, मैं सेवा बुकिंग हूँ। मैं आपको अपॉइंटमेंट बुक करवाने में आपकी मदद करूँगा। आपको क्या तकलीफ है, बताइए।"
        messages.append({"role": "assistant", "content": greeting})
        await emit_ui_event({"type": "transcript", "role": "bot", "text": greeting})
        await task.queue_frames([TTSSpeakFrame(text=greeting)])

    @transport.event_handler("on_client_disconnected")
    async def on_client_disconnected(_transport, _client):
        await task.cancel()

    runner = PipelineRunner(handle_sigint=False)
    await runner.run(task)
