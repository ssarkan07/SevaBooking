# Bolo OPD — Voice-First Hospital Appointment Assistant

A mobile-first, zero-typing, voice-first PWA prototype for booking outpatient (OPD) tokens at **Malegaon District Government Hospital**, designed for elderly citizens, daily-wage workers, and low-literacy patients speaking **Marathi, Hindi, Hinglish, and English**.

---

## Architecture

- **Frontend (`frontend/`, React + Vite + PWA, port `5173`):**
  - Single-screen layout with a `140px` pulsing mic button (`MicButton.jsx`), `22px+` high-contrast Devanagari typography (`Noto Sans Devanagari`), visible `TranscriptLog.jsx`, `TokenCard.jsx` with **Repeat** audio button, `MockSMS.jsx`, `DeptFallback.jsx` (2×3 icon grid after 2 voice failures), and `EmergencyScreen.jsx`.
  - Real-time RMS audio-level & 8-second silence detection (`useVoiceRecorder.js`).
  - Finite state machine (`useConversation.js`) locking onto the patient's first spoken language (`hi-IN`, `mr-IN`, or `en-IN`).
- **Backend (`backend/`, FastAPI, port `8000`):**
  - **STT (`POST /api/stt`):** Proxies audio to Sarvam AI `saaras:v4` (`mode="codemix"`, auto language detection).
  - **Triage (`POST /api/triage`):** Deterministic emergency red-flag detection + `rapidfuzz` department matching (`symptom_mapper.py`).
  - **LLM Response (`POST /api/respond`):** Uses Sarvam AI `sarvam-105b-conversations` grounded strictly in verified slot/token context to generate natural regional replies in Devanagari Hindi/Marathi or English (with instant template fallback).
  - **TTS (`POST /api/tts`):** Proxies text to Sarvam AI `bulbul:v4-flash` (`speaker="meera"`, `pace=0.92`) and streams `audio/wav`.
  - **Booking & Queue (`GET /api/slots/{dept}/{day}`, `POST /api/book`, `GET /api/queue/{dept}`):** Reads `backend/data/hospital_data.json` into memory (nothing persisted after session).

---

## Quick Start

### 1. Backend (FastAPI — Port 8000)
```powershell
cd backend
.\.venv\Scripts\activate
# Ensure backend/.env contains your SARVAM_API_KEY=...
uvicorn main:app --reload --port 8000
```

### 2. Frontend (React + Vite PWA — Port 5173)
```powershell
cd frontend
npm run dev
```
Open **http://localhost:5173** in Chrome (or on your phone via local network / port forward) and allow microphone access.

---

## Demo Scenarios to Try

1. **Hindi + Child Fever (Paediatrics):**
   - Say: *"Mere bachche ko teen din se bukhaar aur khansi hai"* → Confirms **Paediatrics** → Say *"Haan"* → Say *"Aarav, paanch saal"* → Confirm *"Haan"* → Say *"Kal"* → Shows Token Card + Mock SMS.
2. **Marathi Dialect:**
   - Say: *"Mazya mulala taap ahe ani khokla"* → Auto-detects Marathi (`mr-IN`) and replies in Marathi.
3. **Queue Status Check:**
   - Say: *"Mera token kab aayega?"* → Answers live running token & estimated wait time.
4. **Emergency Red-Flag:**
   - Say: *"Mujhe saans nahi aa rahi hai"* or *"chest pain"* → Immediately stops booking and shows the red **Emergency** screen.
5. **Noisy / Unclear Audio Fallback:**
   - Tap mic without speaking (or low audio) twice → Shows the **2×3 tappable Department Icon Grid**.
