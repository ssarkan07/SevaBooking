/**
 * components/StepProgressBar.jsx
 * ------------------------------
 * 5-step progress indicator localized across all 11 Indian languages.
 */

import React from 'react'
import { t } from '../data/translations'

export default function StepProgressBar({ step = 1, lang = 'hi-IN' }) {
  const clamped = Math.max(1, Math.min(5, step))
  return (
    <div className="step-progress" aria-label={`Step ${clamped} of 5`}>
      <div className="step-progress__bars">
        {[1, 2, 3, 4, 5].map((idx) => (
          <span
            key={idx}
            className={`step-progress__seg ${
              idx <= clamped ? 'step-progress__seg--active' : ''
            }`}
          />
        ))}
      </div>
      <div className="step-progress__label">
        {t(lang, 'stepPrefix', { step: clamped })} · {t(lang, `step${clamped}`)}
      </div>
    </div>
  )
}
