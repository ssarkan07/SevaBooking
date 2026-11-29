# Bolo OPD — Pipecat Upgrade & Pipecat vs. LiveKit Implementation Plan

> **Goal:** Upgrade Bolo OPD from turn-by-turn REST (`MediaRecorder` → `/api/stt` → `/api/respond` → `/api/tts`) to **true real-time, full-duplex streaming voice** (like Gemini Live / ChatGPT Live) with sub-second response latency and instant voice barge-in.

---

## 1. Pipecat vs. LiveKit Agents — Which Is Best for Bolo OPD?

Both frameworks are Python-first and have **official Sarvam AI integrations** (`saaras:v4` STT, `bulbul:v3` TTS, and `sarvam-105b-conversations` LLM). However, their architectures solve different problems:

| Dimension | **Pipecat (`pipecat-ai`)** | **LiveKit Agents (`livekit-agents`)** |
|---|---|---|
| **Core Model** | **Modular Frame Pipeline:** `Transport → VAD → STT → Context → LLM → TTS → Transport` | **WebRTC Room Participant:** Agent joins a centralized LiveKit SFU room |
| **Infrastructure** | **Zero extra servers** — runs directly inside your existing FastAPI app over WebSocket (`/ws/voice`) | Requires running a **LiveKit SFU Server** (self-hosted Go binary or LiveKit Cloud) + token auth server |
| **Sarvam AI Support** | Official `SarvamSTTService`, `SarvamTTSService`, + `OpenAILLMService` (pointing to `api.sarvam.ai/v1`) | Official `livekit-plugins-sarvam` (`sarvam.STT`, `sarvam.TTS`) with server-side turn detection |
| **Safety & Custom Logic** | **Frame Processors** let you intercept transcripts *before* the LLM (ideal for instant `EMERGENCY` short-circuit) | Handled via `Agent` instructions & Python `@function_tool` hooks |
| **Low-End Android PWA** | Lightweight WebSocket + `AudioWorklet` (works cleanly behind Vite proxy on port `5173` → `8000`) | Heavy WebRTC SDK (`livekit-client`), ICE/STUN/TURN negotiation overhead |
| **Telephony / SIP** | Needs Twilio/Plivo/Daily transport added | **Native SIP trunking** built in (best if calling a toll-free hospital phone number) |
| **Migration Effort** | **Low–Medium** (reuses FastAPI, `hospital_data.json`, `symptom_mapper.py`, `slot_service.py`) | **High** (requires LiveKit Server, JWT room tokens, rewriting client audio stack) |

### Verdict: **Pipecat (`pipecat-ai`) is the Best Fit for Bolo OPD**
1. **Fits your existing FastAPI + React PWA stack:** No separate LiveKit SFU server or room-token infrastructure needed.
2. **Deterministic Medical Guardrails:** Pipecat's frame-processor pipeline lets us run `check_emergency()` and `MEDICINE_ADVICE` checks **before** the LLM ever speaks.
3. **Sub-second Live Voice:** Streaming audio over WebSocket + Silero VAD eliminates the 2–4 second wait of uploading a full `.webm` file and downloading a full `.wav` file.
4. *(Future Note: Only switch to LiveKit if you later want patients to dial a **regular 10-digit / toll-free phone number** via SIP without a smartphone.)*

---

## 2. What Changes in the Current Project

### A. Keep As-Is (Reused 100%)
- [hospital_data.json](file:///e:/Antigravity/Bolo_OPD/backend/data/hospital_data.json) — Departments, doctors, rooms, slots, timings, and queue data.
- [slot_service.py](file:///e:/Antigravity/Bolo_OPD/backend/services/slot_service.py) — `get_next_available_slot()`, `book_slot()`, `get_queue_status()`.
- [symptom_mapper.py](file:///e:/Antigravity/Bolo_OPD/backend/services/symptom_mapper.py) — `check_emergency()`, `classify_message()`, `map_symptoms_to_department()`.
- [App.jsx](file:///e:/Antigravity/Bolo_OPD/frontend/src/App.jsx), [MicButton.jsx](file:///e:/Antigravity/Bolo_OPD/frontend/src/components/MicButton.jsx), [TranscriptLog.jsx](file:///e:/Antigravity/Bolo_OPD/frontend/src/components/TranscriptLog.jsx), [global.css](file:///e:/Antigravity/Bolo_OPD/frontend/src/styles/global.css) — Minimal conversation + mic orb UI stays identical!

### B. Refactor / Upgrade
- **Backend HTTP endpoints (`/api/stt`, `/api/tts`, `/api/respond`):**
  - Keep them temporarily as a fallback, or replace the main voice loop with a single **WebSocket endpoint `/ws/voice`** powered by Pipecat.
- **Backend `main.py`:**
  - Register `ws_voice.router` for `/ws/voice`.
- **Frontend Hooks (`useVoiceRecorder.js`, `useTTS.js`, `useConversation.js`):**
  - Replace turn-based REST recording/playback with a single streaming WebSocket hook **`usePipecatVoice.js`** that streams 16kHz PCM mic frames up and plays streamed 22.05kHz/24kHz audio chunks down in real time.

---

## 3. New Files & Dependencies to Add

### Backend (`backend/requirements.txt`)
Add:
```txt
pipecat-ai[sarvam,silero,openai,websocket]>=0.0.60
```

### New Backend Files
```
backend/
├── pipecat_agent/
│   ├── __init__.py
│   ├── processors.py   # Custom FrameProcessor: emergency check + transcript forwarding to UI
│   ├── tools.py        # LLM tools: triage_symptoms, book_opd_slot, check_queue_status, get_hospital_info
│   └── pipeline.py     # Builds Pipecat Pipeline (WS Input -> Silero VAD -> Sarvam STT -> LLM -> Sarvam TTS -> WS Output)
└── routers/
    └── ws_voice.py     # @router.websocket("/ws/voice") endpoint launching PipelineRunner
```

### New Frontend Files
```
frontend/
├── public/
│   └── pcm-processor.js          # AudioWorklet for low-latency 16kHz Int16 PCM capture
└── src/
    └── hooks/
        └── usePipecatVoice.js    # WebSocket client: streams mic PCM, plays TTS audio, updates TranscriptLog & orb state
```

---

## 4. Detailed Pipeline Architecture (Pipecat)

```mermaid
flowchart LR
    A["Browser Mic\n16kHz PCM"] -->|WebSocket /ws/voice| B["FastAPIWebsocketTransport\nInput"]
    B --> C["SileroVADAnalyzer\nReal-time Speech/Silence"]
    C --> D["SarvamSTTService\nsaaras:v4 · unknown/codemix"]
    D --> E["BoloSafetyProcessor\nEmergency Check + UI Transcript"]
    E --> F["LLMContextAggregator\nUser + Assistant History"]
    F --> G["OpenAILLMService\nsarvam-105b-conversations"]
    G -->|Tool Calls| H["tools.py\nbook_slot · get_queue · triage"]
    G --> I["SarvamTTSService\nbulbul:v3 · speaker=shubh"]
    I --> J["FastAPIWebsocketTransport\nOutput"]
    J -->|Streamed Audio + JSON Events| K["Browser Speaker\n+ Chat Bubbles"]
```

### Key Pipecat Components
1. **`SileroVADAnalyzer`:** Runs locally on the backend in milliseconds, enabling **true barge-in** — if the patient starts speaking while Shubh is talking, Pipecat immediately sends an `InterruptionFrame`, stops TTS audio playback, and listens to the patient.
2. **`BoloSafetyProcessor` (`processors.py`):**
   - Watches `TranscriptionFrame`s from `SarvamSTTService`.
   - Emits `{ "type": "transcript", "role": "user", "text": "..." }` over WebSocket to update `TranscriptLog.jsx` live.
   - Runs `check_emergency(text)` immediately — if triggered, injects a direct emergency TTS frame and halts booking.
3. **`tools.py` (LLM Function Calling):**
   - `triage_symptoms(symptoms_text)` → calls `classify_message()` from `symptom_mapper.py`.
   - `book_opd_slot(department, day, patient_name, patient_age)` → calls `book_slot()` from `slot_service.py` (using `hospital_data.json`).
   - `check_queue_status(department, your_token)` → calls `get_queue_status()`.
   - `get_hospital_timings()` → returns `hospital_data.json` timings, doctors, and room numbers.
4. **System Prompt Guardrails (`pipeline.py`):**
   - Auto-replies in the patient's language (Hindi Devanagari, Marathi Devanagari, or English).
   - Never prescribes medicine (*"Kshama karein, main ek AI assistant hoon..."*).
   - Follows the exact Malegaon OPD flow (symptom → confirm dept → name & age → aaj/kal/parso → announce doctor, room, time, token).

---

## 5. Phased Migration Plan

### Phase 1 — Backend Pipecat Setup & Tools
- [ ] Install `pipecat-ai[sarvam,silero,openai,websocket]` in `backend/.venv`.
- [ ] Create `backend/pipecat_agent/tools.py` wrapping `symptom_mapper.py` and `slot_service.py` as Pipecat/OpenAI function schemas.
- [ ] Create `backend/pipecat_agent/processors.py` for emergency interception and UI transcript JSON events.

### Phase 2 — Pipecat Pipeline & WebSocket Route
- [ ] Create `backend/pipecat_agent/pipeline.py` configuring `SarvamSTTService`, `OpenAILLMService` (`sarvam-105b-conversations`), `SarvamTTSService` (`bulbul:v3`, `shubh`), and `SileroVADAnalyzer`.
- [ ] Create `backend/routers/ws_voice.py` (`/ws/voice`) and register it in `backend/main.py`.
- [ ] Update `frontend/vite.config.js` proxy to enable `ws: true` on `/ws` → `ws://localhost:8000`.

### Phase 3 — Frontend Streaming Audio (`AudioWorklet` + WebSocket)
- [ ] Create `frontend/public/pcm-processor.js` (`AudioWorkletProcessor`) to downsample browser mic to 16kHz Int16 PCM.
- [ ] Create `frontend/src/hooks/usePipecatVoice.js` to connect `/ws/voice`, stream PCM frames, play incoming TTS audio buffers, handle barge-in interruptions, and expose `{ isRecording, isSpeaking, audioLevel, transcriptLog, handleMicTap }`.
- [ ] Swap `useConversation` in `App.jsx` for `usePipecatVoice`.

### Phase 4 — End-to-End Testing & Tuning
- [ ] Test barge-in (interrupting Shubh mid-sentence).
- [ ] Test Hindi, Marathi, and Hinglish auto-language switching.
- [ ] Test medicine-advice disclaimer, hospital timing query, emergency short-circuit, and full booking flow.
- [ ] Verify PWA build (`npm run build`).
