/**
 * components/TranscriptLog.jsx
 * ----------------------------
 * Full-height conversation feed between the patient and Bolo OPD.
 */

import React, { useEffect, useRef } from 'react'

export default function TranscriptLog({ entries = [], initialGreeting = '' }) {
  const endRef = useRef(null)

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [entries])

  return (
    <main className="chat-feed" aria-label="Conversation">
      {entries.length === 0 ? (
        <div className="chat-bubble chat-bubble--bot">
          <span className="chat-bubble__sender">SevaBooking</span>
          <p>{initialGreeting}</p>
        </div>
      ) : (
        entries.map((item) => (
          <div
            key={item.id}
            className={`chat-bubble ${
              item.role === 'user' ? 'chat-bubble--user' : 'chat-bubble--bot'
            }`}
          >
            <span className="chat-bubble__sender">
              {item.role === 'user' ? 'Aap' : 'SevaBooking'}
            </span>
            <p>{item.text}</p>
          </div>
        ))
      )}
      <div ref={endRef} />
    </main>
  )
}
