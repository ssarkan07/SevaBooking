# Bolo OPD — Internal Application & Sarvam AI Data Flow

This document explains the complete internal architecture of **Bolo OPD**, including the exact HTTP payloads, headers, model names, and response formats exchanged between the React frontend, the FastAPI backend, and the three Sarvam AI models (**STT**, **LLM**, **TTS**).

---

## 1. End-to-End Internal Flow

```mermaid
sequenceDiagram
    participant U as Patient (Browser)
    participant VAD as useVoiceRecorder.js
    participant SM as useConversation.js
    participant BE as FastAPI Backend
    participant STT as Sarvam STT (saaras:v4)
    participant LLM as Sarvam LLM (sarvam-105b-conversations)
    participant TTS as Sarvam TTS (bulbul:v3 · shubh)

    U->>VAD: Tap Mic Orb (or Auto-Listen)
    VAD->>VAD: Monitor RMS audioLevel (Auto-VAD stops 1.5s after speech ends)
    VAD->>BE: POST /api/stt (audio/webm blob)
    BE->>STT: POST /speech-to-text (multipart/form-data)
    STT-->>BE: { transcript, language_code }
    BE-->>SM: { transcript, language_code, confidence }

    SM->>SM: Lock sessionLang on first clear utterance
    SM->>BE: POST /api/triage (or /api/book, /api/queue)
    BE-->>SM: Intent + verified hospital facts (dept, room, doctor, token, ETA)

    SM->>BE: POST /api/respond (state, lang, user_transcript, context, fallback_text)
    BE->>LLM: POST /v1/chat/completions
    LLM-->>BE: choices[0].message.content
    BE-->>SM: { text, source: "llm" | "fallback" }

    SM->>BE: POST /api/tts ({ text, language_code, speaker: "shubh" })
    BE->>TTS: POST /text-to-speech
    TTS-->>BE: { audios: ["<base64_wav>"] }
    BE-->>SM: Raw audio/wav stream
    SM->>U: Play WAV via HTMLAudioElement + show bubble in TranscriptLog
    SM->>VAD: Auto-start listening for next turn
```

---

## 2. Step 1: Voice Capture & Speech-to-Text (`saaras:v4`)

### Frontend Capture (`frontend/src/hooks/useVoiceRecorder.js`)
1. `navigator.mediaDevices.getUserMedia()` captures mic audio with `echoCancellation`, `noiseSuppression`, and `autoGainControl`.
2. A Web Audio API `AnalyserNode` computes real-time RMS volume:
   - `SPEECH_START_RMS = 0.012`: Marks that the patient has started speaking.
   - `VAD_END_SILENCE_MS = 1500`: Automatically stops recording **1.5 seconds** after the patient finishes speaking (hands-free Gemini Live behavior).
   - `MIN_PEAK_RMS = 0.003`: If audio is quieter than this, it skips the API call and sets `tooQuiet: true`.
   - `SILENCE_TIMEOUT_MS = 8000`: If no speech is detected for 8 seconds, fires `onSilence` to re-prompt once.
3. Uploads the recorded `Blob` to `POST /api/stt` as `FormData`:
   - `file`: `recording.webm`
   - `lang_hint`: `'unknown'` on first turn (for auto-detection), then locked `sessionLang` (`'hi-IN'`, `'mr-IN'`, `'en-IN'`)
   - `mode`: `'codemix'`

### Backend Proxy (`backend/routers/stt.py`)
Strips any `;codecs=opus` suffix from `file.content_type` (because Sarvam rejects `audio/webm;codecs=opus` and requires `audio/webm`) and sends:

- **URL:** `POST https://api.sarvam.ai/speech-to-text`
- **Headers:** `api-subscription-key: <SARVAM_API_KEY>`
- **Form Data:**
  ```json
  {
    "model": "saaras:v4",
    "language_code": "unknown",
    "mode": "codemix"
  }
  ```
- **Sarvam Output:**
  ```json
  {
    "request_id": "...",
    "transcript": "Mere bachche ko teen din se bukhaar aur khansi hai",
    "language_code": "hi-IN",
    "language_probability": 0.94
  }
  ```
- **Returned to Frontend:** `{ "transcript": "...", "language_code": "hi-IN", "confidence": 0.92, "language_probability": 0.94 }`

---

## 3. Step 2: How STT Output Reaches the Sarvam LLM (`sarvam-105b-conversations`)

The raw STT `transcript` is **never sent blindly** to the LLM to hallucinate hospital facts. Instead, `processTranscript()` in `frontend/src/hooks/useConversation.js` runs deterministic checks first:

1. **Intent & Safety Triage (`POST /api/triage` → `backend/services/symptom_mapper.py`):**
   - `classify_message(transcript)` classifies the utterance into:
     - `EMERGENCY` (red-flag phrases like `"saans nahi"`, `"behosh"`, `"chest pain"` → stops booking)
     - `MEDICINE_ADVICE` (phrases like `"goli"`, `"dawai"`, `"tablet"` → triggers AI doctor disclaimer)
     - `HOSPITAL_INFO` (phrases like `"timing"`, `"doctor kaun"`, `"kitne baje"` → attaches `hospital_data.json` timings/doctors/rooms)
     - `SMALL_TALK` (phrases like `"dhanyawad"`, `"namaste"`, `"thank you"`)
     - `SYMPTOM` (fuzzy `rapidfuzz` matching against 6 departments; child + fever boosts `Paediatrics`)
2. **State Machine Actions:**
   - `CONFIRM_DEPT`: Uses `parseYesNo()` (`haan`/`hoy` vs `na`/`nahi`).
   - `ASK_NAME_AGE`: Uses `parseNameAndAge()` (extracts name + numeric/word age).
   - `ASK_DAY`: Uses `parseDay()` (`aaj`/`kal`/`parso`) and calls `POST /api/book` (`backend/services/slot_service.py`) to assign a real token, room, time, and doctor from `hospital_data.json`.
   - `isTokenNumberQuery()` / `isQueueQuery()`: Calls `GET /api/queue/{dept}` for live token and ETA.

### Exact Input Sent to Sarvam LLM (`backend/routers/llm.py`)
`saySmart()` in `useConversation.js` sends the verified facts + user transcript to `POST /api/respond` (with a 4.5s timeout). `llm.py` then calls:

- **URL:** `POST https://api.sarvam.ai/v1/chat/completions`
- **Headers:**
  ```http
  Authorization: Bearer <SARVAM_API_KEY>
  api-subscription-key: <SARVAM_API_KEY>
  Content-Type: application/json
  ```
- **Request Body (OpenAI-compatible JSON):**
  ```json
  {
    "model": "sarvam-105b-conversations",
    "temperature": 0.2,
    "max_tokens": 120,
    "messages": [
      {
        "role": "system",
        "content": "You are Bolo OPD, a warm, respectful outpatient appointment assistant at Malegaon District Government Hospital... Reply in simple, polite spoken Hindi using Devanagari script... Use ONLY the exact department, room, time, doctor, token, name, age, and ETA values given in Verified Context..."
      },
      {
        "role": "user",
        "content": "Current Step: SHOW_TOKEN\nPatient Just Said: kal\nVerified Context: {\"department\": \"Paediatrics\", \"day\": \"kal\", \"time\": \"10:00 AM\", \"room\": 5, \"doctor\": \"Doctor Sharma\", \"token\": 1}\nReference Phrasing: Paediatrics OPD, kal subah 10 baje...\n\nGenerate the natural spoken reply:"
      }
    ]
  }
  ```

### Exact Output from Sarvam LLM
- **Sarvam Response Format:**
  ```json
  {
    "id": "...",
    "choices": [
      {
        "message": {
          "role": "assistant",
          "content": "Paediatrics OPD में कल सुबह 10:00 AM पर कमरा नंबर 5 में Doctor Sharma से मिलें, आपका token number 1 है। समय पर आ जाइएगा।"
        }
      }
    ]
  }
  ```
- `llm.py` extracts `data["choices"][0]["message"]["content"].strip()` and returns `{ "text": "...", "source": "llm" }`.
- Because `sarvam-105b-conversations` natively understands and generates Hindi, Marathi, Hinglish, and English directly in `sessionLang`, no separate translation model (`mayura:v1`) is needed.
- If the API fails or times out, it returns `{ "text": body.fallback_text, "source": "fallback" }` so the conversation never stalls.

---

## 4. Step 3: How Sarvam Text-to-Speech (`bulbul:v3`) Works

Once `saySmart()` receives the final reply text, it calls `speak(finalText, activeLang)` in `frontend/src/hooks/useTTS.js`, which sends `POST /api/tts` to `backend/routers/tts.py`.

- **URL:** `POST https://api.sarvam.ai/text-to-speech`
- **Headers:**
  ```http
  api-subscription-key: <SARVAM_API_KEY>
  Content-Type: application/json
  ```
- **Request Body:**
  ```json
  {
    "text": "नमस्ते। आपको क्या तकलीफ है?",
    "target_language_code": "hi-IN",
    "language_code": "hi-IN",
    "model": "bulbul:v3",
    "speaker": "shubh",
    "pace": 0.92,
    "speech_sample_rate": 22050,
    "enable_preprocessing": true
  }
  ```
- **Sarvam Output:**
  Sarvam returns a JSON object containing base64-encoded WAV audio:
  ```json
  {
    "request_id": "...",
    "audios": ["UklGRiQAAABXQVZFZm10IBAAAAABAAEA..."]
  }
  ```
- **Backend Decoding (`tts.py`):**
  `base64.b64decode(data["audios"][0])` converts the base64 string into raw WAV bytes and returns `Response(content=wav_bytes, media_type="audio/wav")`.
- **Frontend Playback (`useTTS.js`):**
  Creates a Blob URL via `URL.createObjectURL(blob)` and plays it with `new Audio(url)`. When `audio.onended` fires, `maybeAutoListen()` in `useConversation.js` automatically re-opens the mic for the patient's next turn.
