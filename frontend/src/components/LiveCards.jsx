/**
 * components/LiveCards.jsx
 * ------------------------
 * Rich visual cards matching all SevaBooking Figma screens,
 * localized across all 11 Indian languages via translations.js.
 */

import React, { useState } from 'react'
import { getDeptLabel, t } from '../data/translations'
import {
  ArrowRightIcon,
  BellIcon,
  CalendarIcon,
  CheckIcon,
  ClockIcon,
  HospitalIcon,
  MessageIcon,
  MicIcon,
  SpeakerIcon,
  StethoscopeIcon,
  UserIcon,
} from './Icons'

function getDayLabel(lang, dayKey, fallbackDate = '') {
  if (dayKey === 'today') return t(lang, 'today')
  if (dayKey === 'tomorrow') return t(lang, 'tomorrow')
  if (dayKey === 'day_after') return t(lang, 'dayAfter')
  return fallbackDate || t(lang, 'tomorrow')
}

export function PromptBubble({ text, subtext }) {
  if (!text) return null
  return (
    <div className="prompt-bubble">
      <div className="prompt-bubble__icon" aria-hidden="true">
        <SpeakerIcon size={17} />
      </div>
      <div className="prompt-bubble__body">
        <div className="prompt-bubble__text">{text}</div>
        {subtext && <div className="prompt-bubble__sub">{subtext}</div>}
      </div>
    </div>
  )
}

export function UserSpeechBubble({ text, lang = 'hi-IN' }) {
  if (!text) return null
  return (
    <div className="user-bubble">
      <div className="user-bubble__meta">
        <span>{t(lang, 'youSaid')}</span>
        <span className="user-bubble__badge">SevaBooking</span>
      </div>
      <div className="user-bubble__text">{text}</div>
      <div className="user-bubble__lang-tag">{t(lang, 'langTag')}</div>
    </div>
  )
}

export function UserQuestionPill({ text }) {
  if (!text) return null
  return (
    <div className="user-question-pill">
      <MicIcon size={15} />
      <span>"{text}"</span>
    </div>
  )
}

export function WelcomeHero({
  lang = 'hi-IN',
  isHolding = false,
  onHoldStart,
  onHoldEnd,
  bookingCount = 0,
  onOpenBookings,
}) {
  return (
    <div className="welcome-screen">
      <div className="welcome-hero">
        <button
          type="button"
          className={`welcome-hero__orb welcome-hero__orb--amber ${
            isHolding ? 'welcome-hero__orb--holding' : ''
          }`}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture?.(e.pointerId)
            onHoldStart?.(e)
          }}
          onPointerUp={onHoldEnd}
          onPointerCancel={onHoldEnd}
          onContextMenu={(e) => e.preventDefault()}
          aria-label={t(lang, 'holdSpeak')}
        >
          <MicIcon size={64} strokeWidth={2} />
        </button>
        <div className="welcome-hero__title">
          {isHolding ? t(lang, 'listening') : t(lang, 'holdSpeak')}
        </div>
        <div className="welcome-hero__sub">{t(lang, 'holdSub')}</div>
      </div>

      {bookingCount > 0 && (
        <button type="button" className="my-bookings-btn" onClick={onOpenBookings}>
          <CalendarIcon size={18} />
          <span>{t(lang, 'myBookings', { count: bookingCount })}</span>
        </button>
      )}
    </div>
  )
}

export function CenterMicButton({
  lang = 'hi-IN',
  isHolding = false,
  isRecording,
  isSpeaking,
  isProcessing,
  onHoldStart,
  onHoldEnd,
  onEndSession,
}) {
  let label = t(lang, 'holdSpeak')
  let btnMod = ''
  if (isProcessing) {
    label = t(lang, 'processing')
  } else if (isHolding) {
    label = t(lang, 'listening')
    btnMod = 'center-mic__btn--holding'
  } else if (isSpeaking) {
    label = t(lang, 'speakingHint')
    btnMod = 'center-mic__btn--speak'
  }

  return (
    <div className="center-mic">
      <button
        type="button"
        className={`center-mic__btn ${btnMod}`}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture?.(e.pointerId)
          onHoldStart?.(e)
        }}
        onPointerUp={onHoldEnd}
        onPointerCancel={onHoldEnd}
        onContextMenu={(e) => e.preventDefault()}
        disabled={isProcessing}
        aria-label={label}
      >
        {isSpeaking && !isHolding ? (
          <SpeakerIcon size={28} />
        ) : isProcessing ? (
          '...'
        ) : (
          <MicIcon size={28} />
        )}
      </button>
      <div className="center-mic__label">{label}</div>
      {isRecording && onEndSession && (
        <button type="button" className="center-mic__end" onClick={onEndSession}>
          {t(lang, 'endMic')}
        </button>
      )}
    </div>
  )
}

export function WaveformCard({ audioLevel = 0, muted = false }) {
  const bars = [14, 24, 38, 22, 46, 30, 52, 34, 48, 28, 42, 20, 34, 16]
  return (
    <div className="wave-card" aria-label={muted ? 'Mic paused' : 'Listening to your voice'}>
      <div className={`wave-card__mic ${muted ? 'wave-card__mic--muted' : ''}`} aria-hidden="true">
        <MicIcon size={20} strokeWidth={2.2} />
      </div>
      <div className="wave-card__bars" aria-hidden="true">
        {bars.map((h, i) => {
          const dyn = muted ? 0 : Math.round(audioLevel * 22 * ((i % 3) + 1) * 0.4)
          return (
            <span
              key={i}
              className={`wave-bar ${muted ? 'wave-bar--muted' : ''}`}
              style={{ height: `${Math.min(52, h + dyn)}px` }}
            />
          )
        })}
      </div>
    </div>
  )
}

export function DeptConfirmCard({ data, lang = 'hi-IN' }) {
  if (!data) return null
  const symptoms = data.matched_keywords || []
  return (
    <div className="seva-card">
      <div className="dept-card__row">
        <div className="dept-card__avatar" aria-hidden="true">
          <StethoscopeIcon size={26} />
        </div>
        <div>
          <div className="dept-card__title">
            {getDeptLabel(lang, data.department, data.hi_name)}
          </div>
          <div className="dept-card__sub">
            {data.department} · {t(lang, 'room')} {data.room || 5}
          </div>
        </div>
      </div>

      {symptoms.length > 0 && (
        <div className="symptom-tags">
          <span style={{ fontSize: '14px', color: '#5C6B67' }}>
            {t(lang, 'symptoms')}
          </span>
          {symptoms.map((kw) => (
            <span key={kw} className="symptom-tag">
              {kw}
            </span>
          ))}
        </div>
      )}
    </div>
  )
}

export function NameAgeCard({ name, age, spokenText, lang = 'hi-IN' }) {
  return (
    <div className="seva-card">
      <div className="info-row">
        <div className="info-row__left">
          <div className="info-row__icon" aria-hidden="true">
            <UserIcon size={20} />
          </div>
          <div>
            <div className="info-row__label">{t(lang, 'name')}</div>
            <div className="info-row__val">{name || t(lang, 'speakName')}</div>
          </div>
        </div>
        {name && (
          <span className="check-badge" aria-hidden="true">
            <CheckIcon size={15} />
          </span>
        )}
      </div>

      <div className="info-row">
        <div className="info-row__left">
          <div className="info-row__icon" aria-hidden="true">
            <CalendarIcon size={20} />
          </div>
          <div>
            <div className="info-row__label">{t(lang, 'age')}</div>
            <div className="info-row__val">
              {age ? `${age} ${t(lang, 'years')}` : t(lang, 'speakAge')}
            </div>
          </div>
        </div>
        {age && (
          <span className="check-badge" aria-hidden="true">
            <CheckIcon size={15} />
          </span>
        )}
      </div>

      {spokenText && (
        <div className="spoken-pill">
          <MicIcon size={14} />
          <span>
            {t(lang, 'youSaidInline')} "{spokenText}"
          </span>
        </div>
      )}
    </div>
  )
}

export function DaySelectCard({ slotCounts = {}, lang = 'hi-IN' }) {
  const days = [
    { key: 'today', label: t(lang, 'today'), fallbackCount: 4 },
    { key: 'tomorrow', label: t(lang, 'tomorrow'), fallbackCount: 38 },
    { key: 'day_after', label: t(lang, 'dayAfter'), fallbackCount: 40 },
  ]
  return (
    <div className="day-cards-stack">
      {days.map((d) => {
        const count =
          slotCounts[d.key] !== undefined ? slotCounts[d.key] : d.fallbackCount
        const isLow = count <= 10
        return (
          <div key={d.key} className="day-option-card">
            <div>
              <div className="day-option-card__title">{d.label}</div>
              <div className="day-option-card__sub">
                {t(lang, 'tokensLeft', { count })}
              </div>
            </div>
            {isLow && <span className="day-badge-low">{t(lang, 'low')}</span>}
          </div>
        )
      })}
      <div className="voice-hint-inline">
        <MicIcon size={14} />
        <span>{t(lang, 'dayHint')}</span>
      </div>
    </div>
  )
}

export function SevaTokenCard({ data, lang = 'hi-IN', onRepeat, onSendSms }) {
  if (!data) return null
  const dayLabel = getDayLabel(lang, data.day, data.day_label || data.date)
  return (
    <div className="token-screen">
      <div className="success-banner">
        <span className="success-banner__icon" aria-hidden="true">
          <CheckIcon size={16} />
        </span>
        <span>{t(lang, 'bookedSuccess')}</span>
      </div>

      <div className="token-split-card" aria-label="OPD Token Card">
        <div className="token-split-card__top">
          <div className="token-split-card__hosp">{t(lang, 'opdTokenHosp')}</div>
          <div className="token-split-card__number">{data.token}</div>
          <div className="token-split-card__sub">{t(lang, 'tokenNumber')}</div>
        </div>

        <div className="token-split-card__details">
          <div className="token-detail-row">
            <span className="token-detail-row__icon" aria-hidden="true">
              <ClockIcon size={18} />
            </span>
            <span>
              {dayLabel}, {t(lang, 'morning')} {data.time || '10:00 AM'}
            </span>
          </div>
          <div className="token-detail-row">
            <span className="token-detail-row__icon" aria-hidden="true">
              <HospitalIcon size={18} />
            </span>
            <span>
              {t(lang, 'roomNumber')} {data.room || 5}
            </span>
          </div>
          <div className="token-detail-row">
            <span className="token-detail-row__icon" aria-hidden="true">
              <StethoscopeIcon size={18} />
            </span>
            <span>{getDeptLabel(lang, data.department, data.hi_name)}</span>
          </div>
          {data.patient_name && (
            <div className="token-detail-row">
              <span className="token-detail-row__icon" aria-hidden="true">
                <UserIcon size={18} />
              </span>
              <span>
                {data.patient_name} · {data.patient_age} {t(lang, 'years')}
              </span>
            </div>
          )}
        </div>
      </div>

      <div className="action-row-2col">
        <button type="button" className="btn-outline-teal" onClick={onRepeat}>
          <SpeakerIcon size={18} />
          <span>{t(lang, 'listenAgain')}</span>
        </button>
        <button type="button" className="btn-solid-teal" onClick={onSendSms}>
          <MessageIcon size={18} />
          <span>{t(lang, 'sendSms')}</span>
        </button>
      </div>
    </div>
  )
}

export function SMSConfirmCard({ data, lang = 'hi-IN', onCheckQueue, onRepeat }) {
  const [reminderOn, setReminderOn] = useState(true)
  const dayLabel = getDayLabel(lang, data?.day, data?.day_label || data?.date)

  return (
    <div className="sms-screen">
      <div className="prompt-bubble">
        <div className="prompt-bubble__icon" aria-hidden="true">
          <CheckIcon size={17} />
        </div>
        <div className="prompt-bubble__body">
          <div className="prompt-bubble__text">{t(lang, 'smsSentTitle')}</div>
          <div className="prompt-bubble__sub">{t(lang, 'smsSentSub')}</div>
        </div>
      </div>

      <div className="sms-preview-box">
        <div className="sms-preview-box__head">
          <MessageIcon size={16} />
          <span>{t(lang, 'sevaNow')}</span>
        </div>
        <div className="sms-preview-box__line">{t(lang, 'hospitalFull')}</div>
        <div className="sms-preview-box__line">
          {getDeptLabel(lang, data?.department || 'Paediatrics', data?.hi_name)} ·{' '}
          {dayLabel} {data?.time || '10:00 AM'}
        </div>
        <div className="sms-preview-box__line">
          {t(lang, 'room')} {data?.room || 5} · #{data?.token || 42}
        </div>
        <div className="sms-preview-box__line">
          {t(lang, 'patientLabel')}: {data?.patient_name || 'Aarav'} (
          {data?.patient_age || 5} {t(lang, 'years')})
        </div>
      </div>

      <div className="reminder-card">
        <div className="info-row__left">
          <div className="reminder-card__bell" aria-hidden="true">
            <BellIcon size={18} />
          </div>
          <div>
            <div className="reminder-card__title">{t(lang, 'remindTitle')}</div>
            <div className="info-row__label">{t(lang, 'remindSub')}</div>
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={reminderOn}
          className={`toggle-switch ${reminderOn ? 'toggle-switch--on' : ''}`}
          onClick={() => setReminderOn((v) => !v)}
          aria-label="Toggle SMS reminder"
        >
          <span className="toggle-switch__knob" />
        </button>
      </div>

      <div className="action-stack">
        <button type="button" className="btn-solid-teal" onClick={onCheckQueue}>
          <ArrowRightIcon size={18} />
          <span>{t(lang, 'checkQueue')}</span>
        </button>
        <button type="button" className="btn-outline-teal" onClick={onRepeat}>
          <SpeakerIcon size={18} />
          <span>{t(lang, 'listenAgain')}</span>
        </button>
      </div>
    </div>
  )
}

export function QueueStatusCard({ data, lang = 'hi-IN', onRepeat }) {
  if (!data) return null
  const current = Number(data.current_token || 0)
  const yours = Number(data.your_token || current)
  const remaining = Math.max(0, yours - current)
  const pct =
    yours > 0 ? Math.min(100, Math.max(12, Math.round((current / yours) * 100))) : 50

  return (
    <div className="queue-screen">
      <div className="queue-unified-card">
        <div className="queue-unified-card__cols">
          <div className="queue-col">
            <div className="queue-col__label">{t(lang, 'nowServing')}</div>
            <div className="queue-col__num">{current}</div>
          </div>
          <div className="queue-col">
            <div className="queue-col__label">{t(lang, 'yourToken')}</div>
            <div className="queue-col__num queue-col__num--teal">{yours}</div>
          </div>
        </div>

        <div className="queue-progress-track" aria-hidden="true">
          <div className="queue-progress-fill" style={{ width: `${pct}%` }} />
        </div>

        <div className="queue-eta-box">
          <span className="queue-eta-box__icon" aria-hidden="true">
            <ClockIcon size={22} />
          </span>
          <div>
            <div className="queue-eta-box__title">
              {t(lang, 'approxMin', { min: data.eta_minutes })}
            </div>
            <div className="queue-eta-box__sub">
              {t(lang, 'tokensRemaining', { count: remaining })}
            </div>
          </div>
        </div>
      </div>

      <button type="button" className="btn-outline-teal" onClick={onRepeat}>
        <SpeakerIcon size={18} />
        <span>{t(lang, 'listenAgain')}</span>
      </button>
    </div>
  )
}

export function MyAppointmentsCard({ appointments, lang = 'hi-IN', onSpeak, onBack }) {
  const upcoming = appointments?.upcoming || []
  const recent = appointments?.recent || []

  const renderItem = (item, badgeLabel, isUpcoming) => {
    const dayLabel = getDayLabel(lang, item.day, item.date)
    return (
      <div
        key={item.appointment_id || `${item.date}-${item.token}`}
        className="appt-item"
      >
        <div className="appt-item__top">
          <span className="appt-item__token">#{item.token}</span>
          <span
            className={`appt-item__badge ${
              isUpcoming ? 'appt-item__badge--upcoming' : ''
            }`}
          >
            {badgeLabel}
          </span>
        </div>
        <div className="appt-item__dept">
          {getDeptLabel(lang, item.department, item.hi_name)}
        </div>
        <div className="appt-item__meta">
          {dayLabel} · {item.time} · {t(lang, 'room')} {item.room} · {item.doctor}
        </div>
        {item.patient_name && (
          <div className="appt-item__meta">
            {t(lang, 'patientLabel')}: {item.patient_name} ({item.patient_age}{' '}
            {t(lang, 'years')})
          </div>
        )}
        <button
          type="button"
          className="btn-speak-mini"
          onClick={() => onSpeak(item)}
        >
          <SpeakerIcon size={16} />
          <span>{t(lang, 'listen')}</span>
        </button>
      </div>
    )
  }

  return (
    <div className="appt-history">
      {upcoming.length > 0 && (
        <div className="appt-section">
          <div className="appt-section__title">{t(lang, 'upcomingTitle')}</div>
          {upcoming.map((item) =>
            renderItem(item, t(lang, 'upcomingBadge'), true)
          )}
        </div>
      )}

      {recent.length > 0 && (
        <div className="appt-section">
          <div className="appt-section__title">{t(lang, 'recentTitle')}</div>
          {recent.map((item) => renderItem(item, t(lang, 'recentBadge'), false))}
        </div>
      )}

      {upcoming.length === 0 && recent.length === 0 && (
        <div className="seva-card" style={{ textAlign: 'center', color: '#5C6B67' }}>
          {t(lang, 'noBookings')}
        </div>
      )}

      <button type="button" className="btn-outline-teal" onClick={onBack}>
        <span>{t(lang, 'goBack')}</span>
      </button>
    </div>
  )
}
