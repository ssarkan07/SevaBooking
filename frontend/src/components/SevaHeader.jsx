/**
 * components/SevaHeader.jsx
 * -------------------------
 * Top bar matching the Bolo OPD Figma design:
 *  - Teal '+' medical cross badge
 *  - बोलो OPD title + सिविल अस्पताल, मालेगांव subtitle
 *  - Auto-detected language pill (हिं / मर / EN / ऑटो)
 */

import React from 'react'
import { GlobeIcon } from './Icons'

const LANG_LABEL = {
  unknown: 'ऑटो',
  'hi-IN': 'हिं',
  'mr-IN': 'मर',
  'en-IN': 'EN',
}

export default function SevaHeader({ detectedLang = 'unknown' }) {
  return (
    <header className="seva-header">
      <div className="seva-header__brand">
        <div className="seva-header__logo" aria-hidden="true">
          +
        </div>
        <div>
          <div className="seva-header__title">SevaBooking</div>
          <div className="seva-header__sub">सिविल अस्पताल, नासिक</div>
        </div>
      </div>

      <div className="seva-header__lang" aria-label="Detected language">
        <GlobeIcon size={15} />
        <span>{LANG_LABEL[detectedLang] || 'हिं'}</span>
      </div>
    </header>
  )
}
