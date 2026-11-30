/**
 * components/SevaHeader.jsx
 * -------------------------
 * Top bar matching the SevaBooking Figma design with tap-to-switch 11-language picker.
 */

import React, { useState } from 'react'
import { LANG_OPTIONS, t } from '../data/translations'
import { GlobeIcon } from './Icons'

export default function SevaHeader({ detectedLang = 'hi-IN', onSelectLang }) {
  const [open, setOpen] = useState(false)
  const current = LANG_OPTIONS.find((l) => l.code === detectedLang)

  return (
    <header className="seva-header">
      <div className="seva-header__brand">
        <div className="seva-header__logo" aria-hidden="true">
          +
        </div>
        <div>
          <div className="seva-header__title">SevaBooking</div>
          <div className="seva-header__sub">{t(detectedLang, 'hospitalSub')}</div>
        </div>
      </div>

      <div className="lang-picker-wrap">
        <button
          type="button"
          className="seva-header__lang"
          aria-label="Select language"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
        >
          <GlobeIcon size={15} />
          <span>{current?.short || 'ऑटो'}</span>
        </button>

        {open && (
          <div className="lang-menu" role="listbox" aria-label="Supported Indian languages">
            {LANG_OPTIONS.map((opt) => (
              <button
                key={opt.code}
                type="button"
                role="option"
                aria-selected={opt.code === detectedLang}
                className={`lang-menu__item ${
                  opt.code === detectedLang ? 'lang-menu__item--active' : ''
                }`}
                onClick={() => {
                  onSelectLang?.(opt.code)
                  setOpen(false)
                }}
              >
                {opt.name}
              </button>
            ))}
          </div>
        )}
      </div>
    </header>
  )
}
