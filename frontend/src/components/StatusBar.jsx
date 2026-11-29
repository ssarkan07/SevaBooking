/**
 * components/StatusBar.jsx
 * ------------------------
 * Sticky top header showing hospital icon, app title,
 * auto-detected session language pill, and current step label.
 */

import React from 'react'
import { STATES } from '../hooks/useConversation'

const STATE_LABELS = {
  [STATES.GREETING]: 'Namaste',
  [STATES.LISTENING_SYMPTOM]: 'Bolein',
  [STATES.PROCESSING]: 'Rukiye...',
  [STATES.CONFIRM_DEPT]: 'Confirm',
  [STATES.ASK_NAME_AGE]: 'Naam / Umar',
  [STATES.CONFIRM_NAME_AGE]: 'Confirm',
  [STATES.ASK_DAY]: 'Din Chunein',
  [STATES.SHOW_TOKEN]: 'Token Ready',
  [STATES.QUEUE_STATUS]: 'Queue Status',
  [STATES.FALLBACK_ICONS]: 'Vibhag Chunein',
  [STATES.EMERGENCY]: 'EMERGENCY',
  [STATES.NOISE_RETRY]: 'Dobara Bolein',
}

const LANG_BADGE = {
  'hi-IN': 'हिंदी',
  'mr-IN': 'मराठी',
  'en-IN': 'EN',
}

export default function StatusBar({ appState, sessionLang }) {
  return (
    <header className="status-bar">
      <span className="status-bar__icon" aria-hidden="true">
        🏥
      </span>
      <span className="status-bar__title">SevaBooking</span>
      <span className="status-bar__label" aria-label="Detected language">
        {LANG_BADGE[sessionLang] || 'हिंदी'}
      </span>
      <span className="status-bar__label" aria-live="polite">
        {STATE_LABELS[appState] || appState}
      </span>
    </header>
  )
}
