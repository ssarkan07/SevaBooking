/**
 * components/StepProgressBar.jsx
 * ------------------------------
 * 5-step progress indicator matching the Bolo OPD Figma design:
 *  चरण 1/5 · लक्षण बताइए
 *  चरण 2/5 · विभाग पक्का कीजिए
 *  चरण 3/5 · नाम और उम्र
 *  चरण 4/5 · दिन चुनिए
 *  चरण 5/5 · बुकिंग पूरी
 */

import React from 'react'

const STEP_LABELS = {
  1: 'लक्षण बताइए',
  2: 'विभाग पक्का कीजिए',
  3: 'नाम और उम्र',
  4: 'दिन चुनिए',
  5: 'बुकिंग पूरी',
}

export default function StepProgressBar({ step = 1 }) {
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
        चरण {clamped}/5 · {STEP_LABELS[clamped]}
      </div>
    </div>
  )
}
