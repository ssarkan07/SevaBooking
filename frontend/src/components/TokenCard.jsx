/**
 * components/TokenCard.jsx
 * ------------------------
 * High-contrast amber token card displaying the confirmed OPD
 * appointment details and a large "Repeat" button to replay the audio.
 */

import React from 'react'
import { getScripts } from '../data/symptomMap'

export default function TokenCard({
  booking,
  sessionLang = 'hi-IN',
  isSpeaking,
  onRepeat,
}) {
  if (!booking) return null

  const scripts = getScripts(sessionLang)
  const dayLabel = scripts.dayLabels?.[booking.day] || booking.day

  return (
    <section className="token-card" aria-label="OPD Token Card">
      <div className="token-card__label">OPD TOKEN NUMBER</div>
      <div className="token-card__number">#{booking.token}</div>

      <div className="token-card__dept">{booking.department}</div>

      <div className="token-card__meta">
        📅 {dayLabel.toUpperCase()} ({booking.date})
      </div>
      <div className="token-card__meta">
        ⏰ {booking.time} · 🚪 Kamra / Room {booking.room}
      </div>
      {booking.doctor ? (
        <div className="token-card__meta">🩺 {booking.doctor}</div>
      ) : null}
      <div className="token-card__meta">
        👤 {booking.patient_name} ({booking.patient_age} saal)
      </div>

      <div className="mt-md">
        <button
          type="button"
          className="btn btn--repeat w-full"
          onClick={onRepeat}
          disabled={isSpeaking}
          aria-label="Repeat token announcement audio"
        >
          🔊 {isSpeaking ? 'Bol raha hoon...' : 'Repeat / Dobara Sunein'}
        </button>
      </div>
    </section>
  )
}
