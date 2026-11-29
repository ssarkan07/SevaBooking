/**
 * components/LiveCards.jsx
 * ------------------------
 * Rich visual cards matching all 8 Bolo OPD Figma screens using crisp SVG icons.
 */

import React, { useState } from 'react'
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

const DAY_HI = {
  today: 'आज',
  tomorrow: 'कल',
  day_after: 'परसों',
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

export function UserSpeechBubble({ text, langLabel = 'हिंदी / Hinglish पहचानी' }) {
  if (!text) return null
  return (
    <div className="user-bubble">
      <div className="user-bubble__meta">
        <span>आपने कहा</span>
        <span className="user-bubble__badge">SevaBooking</span>
      </div>
      <div className="user-bubble__text">{text}</div>
      <div className="user-bubble__lang-tag">भाषा: {langLabel}</div>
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
          onPointerDown={onHoldStart}
          onPointerUp={onHoldEnd}
          onPointerCancel={onHoldEnd}
          onPointerLeave={onHoldEnd}
          onContextMenu={(e) => e.preventDefault()}
          aria-label="दबाए रखें और बोलिए"
        >
          <MicIcon size={64} strokeWidth={2} />
        </button>
        <div className="welcome-hero__title">
          {isHolding ? 'बोलिए... सुन रहा हूँ' : 'दबाए रखें और बोलिए'}
        </div>
        <div className="welcome-hero__sub">Dabaaye rakhein aur bolein</div>
      </div>

      {bookingCount > 0 && (
        <button type="button" className="my-bookings-btn" onClick={onOpenBookings}>
          <CalendarIcon size={18} />
          <span>मेरी बुकिंग देखें ({bookingCount})</span>
        </button>
      )}
    </div>
  )
}

export function CenterMicButton({
  isHolding = false,
  isRecording,
  isSpeaking,
  isProcessing,
  onHoldStart,
  onHoldEnd,
  onEndSession,
}) {
  let label = 'दबाए रखें और बोलिए'
  let btnMod = ''
  if (isProcessing) {
    label = 'समझ रहा हूँ...'
  } else if (isHolding) {
    label = 'बोलिए... सुन रहा हूँ'
    btnMod = 'center-mic__btn--holding'
  } else if (isSpeaking) {
    label = 'सुनिए... (बोलने के लिए दबाए रखें)'
    btnMod = 'center-mic__btn--speak'
  }

  return (
    <div className="center-mic">
      <button
        type="button"
        className={`center-mic__btn ${btnMod}`}
        onPointerDown={onHoldStart}
        onPointerUp={onHoldEnd}
        onPointerCancel={onHoldEnd}
        onPointerLeave={onHoldEnd}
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
        <button
          type="button"
          className="center-mic__end"
          onClick={onEndSession}
        >
          माइक बंद करें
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

export function DeptConfirmCard({ data }) {
  if (!data) return null
  const symptoms = data.matched_keywords || []
  return (
    <div className="seva-card">
      <div className="dept-card__row">
        <div className="dept-card__avatar" aria-hidden="true">
          <StethoscopeIcon size={26} />
        </div>
        <div>
          <div className="dept-card__title">{data.hi_name || data.department}</div>
          <div className="dept-card__sub">
            {data.department} · कमरा {data.room || 5}
          </div>
        </div>
      </div>

      {symptoms.length > 0 && (
        <div className="symptom-tags">
          <span style={{ fontSize: '14px', color: '#5C6B67' }}>लक्षण:</span>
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

export function NameAgeCard({ name, age, spokenText }) {
  return (
    <div className="seva-card">
      <div className="info-row">
        <div className="info-row__left">
          <div className="info-row__icon" aria-hidden="true">
            <UserIcon size={20} />
          </div>
          <div>
            <div className="info-row__label">नाम</div>
            <div className="info-row__val">{name || 'नाम बोलिए...'}</div>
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
            <div className="info-row__label">उम्र</div>
            <div className="info-row__val">{age ? `${age} साल` : 'उम्र बोलिए...'}</div>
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
          <span>आपने कहा: "{spokenText}"</span>
        </div>
      )}
    </div>
  )
}

export function DaySelectCard({ slotCounts = {} }) {
  const days = [
    { key: 'today', label: 'आज', fallbackCount: 4 },
    { key: 'tomorrow', label: 'कल', fallbackCount: 38 },
    { key: 'day_after', label: 'परसों', fallbackCount: 40 },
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
              <div className="day-option-card__sub">{count} टोकन बचे</div>
            </div>
            {isLow && <span className="day-badge-low">कम</span>}
          </div>
        )
      })}
      <div className="voice-hint-inline">
        <MicIcon size={14} />
        <span>या बोलिए: "आज", "कल", "परसों"</span>
      </div>
    </div>
  )
}

export function SevaTokenCard({ data, onRepeat, onSendSms }) {
  if (!data) return null
  const dayLabel = DAY_HI[data.day] || data.day_label || data.day || 'कल'
  return (
    <div className="token-screen">
      <div className="success-banner">
        <span className="success-banner__icon" aria-hidden="true">
          <CheckIcon size={16} />
        </span>
        <span>आपका टोकन बुक हो गया!</span>
      </div>

      <div className="token-split-card" aria-label="OPD Token Card">
        <div className="token-split-card__top">
          <div className="token-split-card__hosp">OPD टोकन · सिविल अस्पताल</div>
          <div className="token-split-card__number">{data.token}</div>
          <div className="token-split-card__sub">टोकन नंबर · Token number</div>
        </div>

        <div className="token-split-card__details">
          <div className="token-detail-row">
            <span className="token-detail-row__icon" aria-hidden="true">
              <ClockIcon size={18} />
            </span>
            <span>
              {dayLabel}, सुबह {data.time || '10:00 बजे'}
            </span>
          </div>
          <div className="token-detail-row">
            <span className="token-detail-row__icon" aria-hidden="true">
              <HospitalIcon size={18} />
            </span>
            <span>कमरा नंबर {data.room || 5}</span>
          </div>
          <div className="token-detail-row">
            <span className="token-detail-row__icon" aria-hidden="true">
              <StethoscopeIcon size={18} />
            </span>
            <span>{data.hi_name || data.department}</span>
          </div>
          {data.patient_name && (
            <div className="token-detail-row">
              <span className="token-detail-row__icon" aria-hidden="true">
                <UserIcon size={18} />
              </span>
              <span>
                {data.patient_name} · {data.patient_age} साल
              </span>
            </div>
          )}
        </div>
      </div>

      <div className="action-row-2col">
        <button type="button" className="btn-outline-teal" onClick={onRepeat}>
          <SpeakerIcon size={18} />
          <span>फिर से सुनें</span>
        </button>
        <button type="button" className="btn-solid-teal" onClick={onSendSms}>
          <MessageIcon size={18} />
          <span>SMS भेजें</span>
        </button>
      </div>
    </div>
  )
}

export function SMSConfirmCard({ data, onCheckQueue, onRepeat }) {
  const [reminderOn, setReminderOn] = useState(true)
  const dayLabel = DAY_HI[data?.day] || data?.day_label || 'कल'

  return (
    <div className="sms-screen">
      <div className="prompt-bubble">
        <div className="prompt-bubble__icon" aria-hidden="true">
          <CheckIcon size={17} />
        </div>
        <div className="prompt-bubble__body">
          <div className="prompt-bubble__text">SMS भेज दिया गया है।</div>
          <div className="prompt-bubble__sub">
            SMS bhej diya gaya hai. Yaad bhi dilayenge.
          </div>
        </div>
      </div>

      <div className="sms-preview-box">
        <div className="sms-preview-box__head">
          <MessageIcon size={16} />
          <span>SevaBooking · अभी</span>
        </div>
        <div className="sms-preview-box__line">सिविल अस्पताल, मालेगांव</div>
        <div className="sms-preview-box__line">
          {data?.hi_name || data?.department || 'बाल रोग OPD'} · {dayLabel} सुबह{' '}
          {data?.time || '10:00'}
        </div>
        <div className="sms-preview-box__line">
          कमरा {data?.room || 5} · टोकन {data?.token || 42}
        </div>
        <div className="sms-preview-box__line">
          मरीज़: {data?.patient_name || 'आरव'} ({data?.patient_age || 5} वर्ष)
        </div>
      </div>

      <div className="reminder-card">
        <div className="info-row__left">
          <div className="reminder-card__bell" aria-hidden="true">
            <BellIcon size={18} />
          </div>
          <div>
            <div className="reminder-card__title">याद दिलाएँगे</div>
            <div className="info-row__label">आज शाम 6:00 बजे SMS आएगा</div>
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
          <span>टोकन की स्थिति देखें</span>
        </button>
        <button type="button" className="btn-outline-teal" onClick={onRepeat}>
          <SpeakerIcon size={18} />
          <span>फिर से सुनें</span>
        </button>
      </div>
    </div>
  )
}

export function QueueStatusCard({ data, onRepeat }) {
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
            <div className="queue-col__label">अभी चल रहा</div>
            <div className="queue-col__num">{current}</div>
          </div>
          <div className="queue-col">
            <div className="queue-col__label">आपका टोकन</div>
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
              लगभग {data.eta_minutes} मिनट
            </div>
            <div className="queue-eta-box__sub">{remaining} टोकन बाक़ी</div>
          </div>
        </div>
      </div>

      <button type="button" className="btn-outline-teal" onClick={onRepeat}>
        <SpeakerIcon size={18} />
        <span>फिर से सुनें</span>
      </button>
    </div>
  )
}

export function RetryCard({ attempt = 1 }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
      <div className="retry-pill">
        <span>फिर से बोलने की कोशिश</span>
        <span className="retry-pill__badge">कोशिश {attempt}/2</span>
      </div>
    </div>
  )
}

export function DeptVoiceListCard({ selectedDept }) {
  const depts = [
    'सामान्य चिकित्सा · General Medicine',
    'बाल रोग · Paediatrics',
    'दंत रोग · Dental',
    'नेत्र रोग · Eye',
  ]
  return (
    <div className="seva-card">
      {depts.map((d, i) => (
        <div
          key={d}
          className={`dept-list-item ${selectedDept && d.includes(selectedDept) ? 'dept-list-item--active' : ''
            }`}
        >
          <span className="dept-list-item__num">{i + 1}</span>
          <span>{d}</span>
        </div>
      ))}
    </div>
  )
}

export function MyAppointmentsCard({ appointments, onSpeak, onBack }) {
  const upcoming = appointments?.upcoming || []
  const recent = appointments?.recent || []

  const renderItem = (item, badgeLabel, isUpcoming) => {
    const dayLabel = DAY_HI[item.day] || item.date
    return (
      <div
        key={item.appointment_id || `${item.date}-${item.token}`}
        className="appt-item"
      >
        <div className="appt-item__top">
          <span className="appt-item__token">टोकन #{item.token}</span>
          <span
            className={`appt-item__badge ${
              isUpcoming ? 'appt-item__badge--upcoming' : ''
            }`}
          >
            {badgeLabel}
          </span>
        </div>
        <div className="appt-item__dept">{item.hi_name || item.department}</div>
        <div className="appt-item__meta">
          {dayLabel} · {item.time} · कमरा {item.room} · {item.doctor}
        </div>
        {item.patient_name && (
          <div className="appt-item__meta">
            मरीज़: {item.patient_name} ({item.patient_age} साल)
          </div>
        )}
        <button
          type="button"
          className="btn-speak-mini"
          onClick={() => onSpeak(item)}
        >
          <SpeakerIcon size={16} />
          <span>सुनें</span>
        </button>
      </div>
    )
  }

  return (
    <div className="appt-history">
      {upcoming.length > 0 && (
        <div className="appt-section">
          <div className="appt-section__title">आने वाली बुकिंग</div>
          {upcoming.map((item) => renderItem(item, 'आने वाली', true))}
        </div>
      )}

      {recent.length > 0 && (
        <div className="appt-section">
          <div className="appt-section__title">पिछली बुकिंग</div>
          {recent.map((item) => renderItem(item, 'पिछली', false))}
        </div>
      )}

      {upcoming.length === 0 && recent.length === 0 && (
        <div className="seva-card" style={{ textAlign: 'center', color: '#5C6B67' }}>
          अभी कोई बुकिंग नहीं मिली।
        </div>
      )}

      <button type="button" className="btn-outline-teal" onClick={onBack}>
        <span>वापस जाएं</span>
      </button>
    </div>
  )
}
