/**
 * components/MicButton.jsx
 * ------------------------
 * Clean interactive microphone orb (Gemini Live / ChatGPT Live style).
 */

import React from 'react'

export default function MicButton({
  hasStarted,
  isRecording,
  isProcessing,
  isSpeaking,
  isRetry,
  audioLevel = 0,
  onTap,
}) {
  const orbClass = isRecording
    ? 'mic-btn mic-btn--listening'
    : isSpeaking
      ? 'mic-btn mic-btn--speaking'
      : isProcessing
        ? 'mic-btn mic-btn--processing'
        : 'mic-btn mic-btn--idle'

  const dynamicStyle = isRecording
    ? { transform: `scale(${1 + Math.min(0.22, audioLevel * 0.28)})` }
    : undefined

  let hint = 'Mic dabaakar bolein'
  if (!hasStarted) {
    hint = 'Baat shuru karne ke liye mic dabaaein'
  } else if (isRecording) {
    hint = 'Sun raha hoon...'
  } else if (isSpeaking) {
    hint = 'Bol raha hoon...'
  } else if (isProcessing) {
    hint = 'Soch raha hoon...'
  } else if (isRetry) {
    hint = 'Dobara bolein'
  }

  return (
    <div className="mic-area">
      <div className="orb-wrapper">
        {(isRecording || isSpeaking) && (
          <span
            className={`orb-ring ${
              isRecording ? 'orb-ring--listen' : 'orb-ring--speak'
            }`}
            aria-hidden="true"
          />
        )}
        <button
          type="button"
          className={orbClass}
          style={dynamicStyle}
          onClick={onTap}
          disabled={isProcessing}
          aria-label={
            isRecording
              ? 'Listening'
              : isSpeaking
                ? 'Speaking, tap to interrupt'
                : 'Tap microphone to speak'
          }
        >
          {isProcessing ? '⏳' : isSpeaking ? '🔊' : isRetry ? '↩️' : '🎙️'}
        </button>
      </div>
      <p className="mic-hint" aria-live="polite">
        {hint}
      </p>
    </div>
  )
}
