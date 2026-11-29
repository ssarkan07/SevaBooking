/**
 * components/DeptFallback.jsx
 * ---------------------------
 * 2x3 tappable icon card grid shown automatically after 2 noisy /
 * low-confidence voice attempts so low-literacy users can tap an
 * icon (child, medicine, tooth, eye, maternity, bone) to continue.
 */

import React from 'react'
import { DEPARTMENTS } from '../data/symptomMap'

export default function DeptFallback({ sessionLang = 'hi-IN', onSelect }) {
  return (
    <div className="dept-fallback" role="group" aria-label="Select hospital department">
      {DEPARTMENTS.map((dept) => {
        const localLabel =
          sessionLang === 'mr-IN'
            ? dept.mr
            : sessionLang === 'en-IN'
              ? dept.en
              : dept.hi

        return (
          <button
            key={dept.id}
            type="button"
            className="dept-fallback__card"
            onClick={() => onSelect(dept.id)}
            aria-label={`${dept.en} (${localLabel}), Room ${dept.room}`}
          >
            <span className="dept-fallback__icon" aria-hidden="true">
              {dept.icon}
            </span>
            <span>{dept.en}</span>
            <span style={{ fontSize: '16px', fontWeight: 400, color: '#616161' }}>
              {localLabel} · Room {dept.room}
            </span>
          </button>
        )
      })}
    </div>
  )
}
