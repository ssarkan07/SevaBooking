# SevaBooking — Figma UI Implementation Plan

> **Design Source:** User-uploaded Figma export (`SevaBooking — सिविल अस्पताल, मालेगांव`, 11 screens)  
> **Architecture:** Keeps the **Pipecat real-time WebSocket voice pipeline** (`/ws/voice` + `usePipecatVoice.js`) intact while upgrading the frontend UI, color system, and structured UI cards to match the Figma design.

---

## 1. What Changes in the Current UI

| Area | Current UI | New `SevaBooking` Figma UI |
|---|---|---|
| **App Name & Header** | No header (removed in minimal UI) | Sticky top header (`SevaBookingHeader`): teal `+` medical badge, **`SevaBooking`**, subtitle **`सिविल अस्पताल, मालेगांव`**, and right-side **`🌐 ऑटो`** language pill |
| **Color System** | Deep Blue `#1A237E` + Amber `#FF6F00` | **Teal `#0B6E5B`** primary, **Soft Mint `#E1F2EE`** bubbles/chips, **#F4F7F6** canvas, **Amber `#EA8C1E`** speaking/ETA accents, **Warm Cream `#FDF1D6`** symptom tags, **Red `#B8201E`** emergency |
| **Main Screen** | Plain chat bubbles (`TranscriptLog`) | **Rich structured cards** driven by live Pipecat events (`welcome`, `listening` waveform, `dept_confirm` card with symptom tags, `name_age` card with ✓ checks, `day_select` card, teal `TokenCard`, green `SMSCard`, `QueueCard`, `Retry` card, numbered `DeptList` fallback, and full-red `108 EmergencyScreen`) |
| **Mic Area** | Single centered `MicButton` orb | **Persistent Bottom `VoiceDock`** card with state-aware icon (Teal Mic / Amber Speaker / Muted Retry), live equalizer bars, and **contextual `बोलिए:` / `जैसे:` suggestion chips** (also tappable!) |
| **Fonts & Titles** | `Bolo OPD` in `index.html` & `manifest` | Updated to **`SevaBooking — सिविल अस्पताल, मालेगांव`** across `index.html`, `vite.config.js` PWA manifest, and backend LLM system prompt |

---

## 2. Backend & WebSocket Protocol Additions (Minimal)

To render the rich Figma cards automatically during the Pipecat live voice conversation without breaking voice streaming, `backend/pipecat_agent/` will emit structured JSON UI events over the existing `/ws/voice` WebSocket:

1. **`tools.py` + `pipeline.py`:** When `triage_symptoms`, `book_opd_slot`, or `check_queue_status` runs, emit a JSON card event to `emit_ui_event`:
   - `{"type": "card", "card": "dept_confirm", "department": "...", "hi_name": "...", "symptoms": [...]}`
   - `{"type": "card", "card": "name_age", "name": "...", "age": "..."}`
   - `{"type": "card", "card": "token", "token": 17, "department": "...", "day": "...", "time": "...", "patient_name": "...", "patient_age": "..."}`
   - `{"type": "card", "card": "queue", "current_token": 12, "your_token": 17, "eta_minutes": 25}`
2. **`BoloSafetyProcessor` (`processors.py`):** Already emits `{"type": "emergency", ...}` — `App.jsx` will render the full-screen red **`108 बुलाओ`** emergency screen when received.
3. **Update `SYSTEM_PROMPT` (`pipeline.py`):** Greet as *"नमस्ते! मैं SevaBooking हूँ। आपको क्या तकलीफ है?"*.

---

## 3. Frontend Component & Style Changes

### New / Updated Files
- **`frontend/src/styles/global.css`:** Replace palette tokens with the `SevaBooking` teal/mint/amber/red design system, waveform bars, bottom `VoiceDock`, suggestion chips, and card styles.
- **`frontend/src/components/SevaHeader.jsx`:** Top bar (`+` badge, `SevaBooking`, `सिविल अस्पताल, मालेगांव`, `🌐 ऑटो`).
- **`frontend/src/components/VoiceDock.jsx`:** Bottom sheet dock showing `"सुन रहा हूँ..."` / `"मैं बोल रहा हूँ..."` / `"आवाज़ साफ़ नहीं आई"`, live equalizer, and contextual `बोलिए:` / `जैसे:` pills.
- **`frontend/src/components/LiveCards.jsx`:** Clean modular cards matching Figma Screens 1–10:
  - `WelcomeHero` (giant teal mic + `"कोई बटन नहीं — बस बोलिए"`)
  - `WaveformCard` (animated vertical teal bars)
  - `DeptConfirmCard` (`बाल रोग विभाग` + warm symptom chips)
  - `NameAgeCard` (`नाम` + `उम्र` with green ✓ icons)
  - `DaySelectCard` (`आज`, `कल`, `परसों` with dates)
  - `TokenCard` (solid teal card with huge token number + details)
  - `SMSConfirmCard` (green-bordered `SMS भेज दिया` + `याद दिलाना`)
  - `QueueStatusCard` (`अभी चल रहा` vs `आपका नंबर` + `करीब X मिनट लगेंगे`)
  - `DeptVoiceListCard` (numbered 1–4 department list for fallback)
- **`frontend/src/components/EmergencyScreen.jsx`:** Full-screen red `#B8201E` view with `"यह इमरजेंसी हो सकती है"` and `"108 बुलाओ"`.
- **`frontend/src/hooks/usePipecatVoice.js`:** Handle `msg.type === 'card'` and `msg.type === 'emergency'`, plus allow tapping suggestion chips (`"बुखार है"`, `"हाँ, सही है"`, `"आज"`, etc.) to send text/intent if needed.
- **`frontend/src/App.jsx`:** Assemble `SevaHeader` + scrollable `Conversation + Active Card` + `VoiceDock` + `EmergencyScreen` overlay.
- **`frontend/index.html` & `frontend/vite.config.js`:** Rename app title & PWA manifest to `SevaBooking`.

---

## 4. Implementation Order

1. **Step 1 — Design Tokens & Branding:** Update `global.css`, `index.html`, `vite.config.js` (`SevaBooking`).
2. **Step 2 — UI Components:** Build `SevaHeader.jsx`, `VoiceDock.jsx`, `LiveCards.jsx`, and update `EmergencyScreen.jsx`.
3. **Step 3 — Pipecat Card Events:** Emit structured `card` JSON events from `pipeline.py` / `tools.py` and handle them in `usePipecatVoice.js`.
4. **Step 4 — Wire `App.jsx` & Verify:** Assemble all screens, run `npm run build`, and verify backend pipeline tests.
