/**
 * components/VoiceDock.jsx
 * ------------------------
 * Persistent bottom voice dock matching the SevaBooking Figma design:
 *  - State-aware circular icon (Teal Mic / Amber Speaker / Muted Retry)
 *  - Status headline ("सुन रहा हूँ...", "मैं बोल रहा हूँ...", "आवाज़ साफ़ नहीं आई")
 *  - Live equalizer bars
 *  - Voice-only contextual suggestion chips ("जैसे:" / "बोलिए:")
 */

import React from 'react'

const EQ_HEIGHTS = [10, 20, 26, 16, 24, 12]

export default function VoiceDock({
  hasStarted,
  isRecording,
  isSpeaking,
  isProcessing,
  isRetry,
  audioLevel = 0,
  suggestions = ['"बुखार है"', '"पेट में दर्द"', '"आँख में दर्द"'],
  suggestionPrefix = 'जैसे:',
  onTap,
}) {
  let btnClass = 'voice-dock__btn voice-dock__btn--idle'
  let icon = '🎙️'
  let title = 'बोलने के लिए दबाएं'
  let sub = 'बटन नहीं, बस बोलिए'
  let eqColor = '#0B6E5B'

  if (isSpeaking) {
    btnClass = 'voice-dock__btn voice-dock__btn--speak'
    icon = '🔊'
    title = 'मैं बोल रहा हूँ...'
    sub = 'ध्यान से सुनिए'
    eqColor = '#EA8C1E'
  } else if (isRetry) {
    btnClass = 'voice-dock__btn voice-dock__btn--retry'
    icon = '🎙️'
    title = 'आवाज़ साफ़ नहीं आई'
    sub = 'फिर से बोलिए'
    eqColor = '#B0BEC5'
  } else if (isProcessing) {
    btnClass = 'voice-dock__btn voice-dock__btn--listen'
    icon = '⏳'
    title = 'समझ रहा हूँ...'
    sub = 'कृपया प्रतीक्षा करें'
    eqColor = '#0B6E5B'
  } else if (hasStarted && isRecording) {
    btnClass = 'voice-dock__btn voice-dock__btn--listen'
    icon = '🎙️'
    title = 'सुन रहा हूँ...'
    sub = 'बटन नहीं, बस बोलिए'
    eqColor = '#0B6E5B'
  }

  return (
    <footer className="voice-dock">
      <div className="voice-dock__row">
        <button
          type="button"
          className={btnClass}
          onClick={onTap}
          disabled={isProcessing}
          aria-label={isSpeaking ? 'Speaking' : 'Start or toggle voice'}
        >
          {icon}
        </button>

        <div className="voice-dock__status">
          <div className="voice-dock__title" aria-live="polite">
            {title}
          </div>
          <div className="voice-dock__sub">{sub}</div>
        </div>

        <div className="voice-dock__eq" aria-hidden="true">
          {EQ_HEIGHTS.map((base, idx) => {
            const boost =
              isRecording || isSpeaking
                ? Math.round(audioLevel * 14 * ((idx % 3) + 1) * 0.5)
                : 0
            return (
              <span
                key={idx}
                className="voice-dock__eq-bar"
                style={{
                  height: `${Math.min(28, base + boost)}px`,
                  background: eqColor,
                }}
              />
            )
          })}
        </div>
      </div>

      {suggestions.length > 0 && (
        <div className="voice-dock__chips" aria-label="Voice examples">
          <span className="voice-dock__chip-label">{suggestionPrefix}</span>
          {suggestions.map((chip) => (
            <span key={chip} className="voice-chip">
              <span aria-hidden="true">🎙️</span>
              <span>{chip}</span>
            </span>
          ))}
        </div>
      )}
    </footer>
  )
}
