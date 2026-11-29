/**
 * components/MockSMS.jsx
 * ----------------------
 * Displays a mock SMS / WhatsApp confirmation card with the booked
 * appointment details and a mock reminder scheduled for 6:00 PM
 * the evening before.
 */

import React from 'react'

export default function MockSMS({ booking }) {
  if (!booking) return null

  return (
    <section className="mock-sms w-full" aria-label="SMS and WhatsApp Confirmation">
      <div className="mock-sms__header">
        <span>💬</span>
        <span>WhatsApp / SMS Confirmation</span>
      </div>
      <p>
        <strong>Malegaon Govt Hospital:</strong> {booking.patient_name} (
        {booking.patient_age} yrs), aapka <strong>{booking.department}</strong>{' '}
        OPD token <strong>#{booking.token}</strong> confirm hai.
        <br />
        📅 {booking.date} | ⏰ {booking.time} | 🚪 Room {booking.room}
        {booking.doctor ? ` | 🩺 ${booking.doctor}` : ''}
      </p>
      <p className="mock-sms__reminder">
        🔔 Reminder scheduled: 6:00 PM evening before ({booking.date})
      </p>
    </section>
  )
}
