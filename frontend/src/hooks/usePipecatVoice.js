/**
 * hooks/usePipecatVoice.js
 * ------------------------
 * Real-time full-duplex WebSocket voice client for Bolo OPD (/ws/voice).
 * Drives all 8 Figma screen states + interactive post-booking actions.
 */

import { useCallback, useEffect, useRef, useState } from 'react'

const SAMPLE_RATE = 16000
const INITIAL_GREETING =
  'नमस्ते, मैं सेवा बुकिंग हूँ। मैं आपको अपॉइंटमेंट बुक करवाने में आपकी मदद करूँगा। आपको क्या तकलीफ है, बताइए।'
const INITIAL_SUBTEXT = 'Namaste, main SevaBooking hoon. Aapko kya takleef hai, bataiye.'

function getOrCreateDeviceId() {
  try {
    const existing = localStorage.getItem('seva_device_id')
    if (existing) return existing
    const generated =
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `seva-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
    localStorage.setItem('seva_device_id', generated)
    return generated
  } catch {
    return ''
  }
}

function detectBotStepCard(text) {
  if (!text) return null
  const t = text.toLowerCase()

  const asksNameAge =
    (t.includes('नाम') && (t.includes('उम्र') || t.includes('आयु'))) ||
    (t.includes('नाव') && t.includes('वय')) ||
    (t.includes('naam') && (t.includes('umar') || t.includes('umr') || t.includes('age'))) ||
    (t.includes('name') && t.includes('age'))
  if (asksNameAge) return 'name_age_prompt'

  const asksDay =
    t.includes('किस दिन') ||
    t.includes('कौन सा दिन') ||
    t.includes('कौन-सा दिन') ||
    t.includes('कोणत्या दिवशी') ||
    t.includes('आज, कल') ||
    t.includes('आज कल') ||
    t.includes('आज, उद्या') ||
    t.includes('aaj, kal') ||
    t.includes('aaj kal') ||
    t.includes('which day') ||
    (t.includes('today') && t.includes('tomorrow'))
  if (asksDay) return 'day_select'

  return null
}

function getSubtextForPrompt(text, card) {
  if (!text) return ''
  const t = text.toLowerCase()
  if (card === 'welcome' || t.includes('क्या तकलीफ')) {
    return INITIAL_SUBTEXT
  }
  if (card === 'listening' && t.includes('सुन रहा')) {
    return 'Sun raha hoon, bolte rahiye.'
  }
  if (card === 'dept_confirm' || t.includes('सही है')) {
    return 'Haan ya nahi bolein.'
  }
  if (card === 'name_age_prompt' || t.includes('नाम और उम्र')) {
    return 'Marij ka naam aur umar bataiye.'
  }
  if (card === 'day_select' || t.includes('आज, कल')) {
    return 'Kaun sa din? Aaj, kal, ya parso?'
  }
  if (card === 'queue' && t.includes('टोकन')) {
    return 'Abhi token chal raha hai.'
  }
  return ''
}

function mergeStickyNameAge(text, prev) {
  if (!text) return prev
  const t = text.trim()
  const lower = t.toLowerCase()
  const wantsChange =
    lower.includes('बदल') ||
    lower.includes('change') ||
    lower.includes('गलत') ||
    lower.includes('wrong') ||
    lower.includes('चूक')

  const ageMatch = t.match(/(\d{1,3})\s*(साल|वर्ष|years?|yrs?|saal)?/i)
  const extractedAge = ageMatch ? ageMatch[1] : ''

  const cleanedName = t
    .replace(/(\d{1,3})\s*(साल|वर्ष|years?|yrs?|saal)?/gi, '')
    .replace(/(मेरा नाम|मरीज़ का नाम|नाम|माझं नाव|नाव|my name is|name is|patient name|उम्र|वय|age|बदलो|बदलना है|change|hai|है|आहे)/gi, '')
    .replace(/[,।.]+/g, ' ')
    .trim()

  const nextName =
    cleanedName && (!prev.name || wantsChange || lower.includes('नाम') || lower.includes('name') || lower.includes('नाव'))
      ? cleanedName
      : prev.name
  const nextAge =
    extractedAge && (!prev.age || wantsChange || lower.includes('उम्र') || lower.includes('age') || lower.includes('वय') || !prev.age)
      ? extractedAge
      : prev.age

  return {
    name: nextName,
    age: nextAge,
    spokenText: t,
  }
}

export function usePipecatVoice() {
  const [hasStarted, setHasStarted] = useState(false)
  const [isRecording, setIsRecording] = useState(false)
  const [isHoldingMic, setIsHoldingMic] = useState(false)
  const [isSpeaking, setIsSpeaking] = useState(false)
  const [isProcessing, setIsProcessing] = useState(false)
  const [audioLevel, setAudioLevel] = useState(0)
  const [isEmergency, setIsEmergency] = useState(false)
  const [activeCard, setActiveCard] = useState('welcome')
  const [cardData, setCardData] = useState(null)
  const [bookedTokenData, setBookedTokenData] = useState(null)
  const [slotCounts, setSlotCounts] = useState({})
  const [patientInfo, setPatientInfo] = useState({ name: '', age: '', spokenText: '' })
  const [lastBotText, setLastBotText] = useState(INITIAL_GREETING)
  const [lastUserText, setLastUserText] = useState('')
  const [detectedLang, setDetectedLang] = useState('hi-IN')
  const [voiceError, setVoiceError] = useState('')
  const [appointments, setAppointments] = useState({ upcoming: [], recent: [] })
  const deviceIdRef = useRef(getOrCreateDeviceId())

  const fetchMyAppointments = useCallback(async () => {
    const devId = deviceIdRef.current
    if (!devId) return
    try {
      const res = await fetch(
        `/api/appointments/my?device_id=${encodeURIComponent(devId)}`
      )
      if (!res.ok) return
      const data = await res.json()
      setAppointments({
        upcoming: data.upcoming || [],
        recent: data.recent || [],
      })
    } catch {
      // ignore network error
    }
  }, [])

  useEffect(() => {
    fetchMyAppointments()
  }, [fetchMyAppointments])

  const wsRef = useRef(null)
  const streamRef = useRef(null)
  const captureCtxRef = useRef(null)
  const playCtxRef = useRef(null)
  const nextPlayTimeRef = useRef(0)
  const activeSourcesRef = useRef([])
  const activeCardRef = useRef('welcome')
  const patientInfoRef = useRef({ name: '', age: '', spokenText: '' })
  const isHoldingMicRef = useRef(false)
  const langLockedRef = useRef(false)

  useEffect(() => {
    activeCardRef.current = activeCard
  }, [activeCard])

  useEffect(() => {
    patientInfoRef.current = patientInfo
  }, [patientInfo])

  const stopPlayback = useCallback(() => {
    activeSourcesRef.current.forEach((src) => {
      try {
        src.stop()
      } catch {
        // already stopped
      }
    })
    activeSourcesRef.current = []
    if (playCtxRef.current) {
      nextPlayTimeRef.current = playCtxRef.current.currentTime
    }
    setIsSpeaking(false)
  }, [])

  const playPcmChunk = useCallback((arrayBuffer) => {
    const ctx = playCtxRef.current
    if (!ctx || arrayBuffer.byteLength < 2) return

    const int16 = new Int16Array(arrayBuffer)
    const float32 = new Float32Array(int16.length)
    for (let i = 0; i < int16.length; i++) {
      float32[i] = int16[i] / 0x8000
    }

    const audioBuffer = ctx.createBuffer(1, float32.length, SAMPLE_RATE)
    audioBuffer.copyToChannel(float32, 0)

    const source = ctx.createBufferSource()
    source.buffer = audioBuffer
    source.connect(ctx.destination)

    const now = ctx.currentTime
    if (nextPlayTimeRef.current < now) {
      nextPlayTimeRef.current = now + 0.02
    }
    source.start(nextPlayTimeRef.current)
    nextPlayTimeRef.current += audioBuffer.duration

    activeSourcesRef.current.push(source)
    setIsSpeaking(true)

    source.onended = () => {
      activeSourcesRef.current = activeSourcesRef.current.filter((s) => s !== source)
      if (activeSourcesRef.current.length === 0) {
        setIsSpeaking(false)
      }
    }
  }, [])

  const stopSession = useCallback(() => {
    stopPlayback()
    if (wsRef.current) {
      wsRef.current.close()
      wsRef.current = null
    }
    if (captureCtxRef.current && captureCtxRef.current.state !== 'closed') {
      captureCtxRef.current.close().catch(() => {})
      captureCtxRef.current = null
    }
    if (playCtxRef.current && playCtxRef.current.state !== 'closed') {
      playCtxRef.current.close().catch(() => {})
      playCtxRef.current = null
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop())
      streamRef.current = null
    }
    setIsRecording(false)
    setIsProcessing(false)
    setAudioLevel(0)
  }, [stopPlayback])

  useEffect(() => stopSession, [stopSession])

  const startSession = useCallback(async () => {
    try {
      setVoiceError('')
      setIsProcessing(true)
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      })
      streamRef.current = stream

      const AudioCtx = window.AudioContext || window.webkitAudioContext
      const playCtx = new AudioCtx({ sampleRate: SAMPLE_RATE })
      await playCtx.resume()
      playCtxRef.current = playCtx
      nextPlayTimeRef.current = playCtx.currentTime

      const captureCtx = new AudioCtx()
      await captureCtx.audioWorklet.addModule('/pcm-processor.js')
      captureCtxRef.current = captureCtx

      const source = captureCtx.createMediaStreamSource(stream)
      const worklet = new AudioWorkletNode(captureCtx, 'pcm-processor')
      source.connect(worklet)

      const proto = window.location.protocol === 'https:' ? 'wss' : 'ws'
      const devId = deviceIdRef.current
      const wsUrl = devId
        ? `${proto}://${window.location.host}/ws/voice?device_id=${encodeURIComponent(devId)}`
        : `${proto}://${window.location.host}/ws/voice`
      const ws = new WebSocket(wsUrl)
      ws.binaryType = 'arraybuffer'
      wsRef.current = ws

      ws.onopen = () => {
        setHasStarted(true)
        setIsRecording(true)
        setIsProcessing(false)
        setActiveCard('listening')
        setLastBotText('मैं सुन रहा हूँ...')
      }

      worklet.port.onmessage = (e) => {
        const { pcm, rms } = e.data
        if (!isHoldingMicRef.current) {
          setAudioLevel(0)
          return
        }
        setAudioLevel(Math.min(1, rms * 12))
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(pcm)
        }
      }

      ws.onmessage = (event) => {
        if (event.data instanceof ArrayBuffer) {
          playPcmChunk(event.data)
          return
        }
        try {
          const msg = JSON.parse(event.data)
          if (msg.type === 'interrupt') {
            stopPlayback()
          } else if (msg.type === 'error') {
            isHoldingMicRef.current = false
            setIsHoldingMic(false)
            setVoiceError(
              msg.message || 'Voice API key not set. Add SARVAM_API_KEY in .env to enable live voice.'
            )
          } else if (msg.type === 'lang_locked' && msg.lang) {
            langLockedRef.current = true
            setDetectedLang(msg.lang)
          } else if (msg.type === 'emergency') {
            setIsEmergency(true)
            activeCardRef.current = 'emergency'
            setActiveCard('emergency')
            if (msg.text) setLastBotText(msg.text)
            if (msg.lang) setDetectedLang(msg.lang)
          } else if (msg.type === 'card') {
            activeCardRef.current = msg.card
            setActiveCard(msg.card)
            setCardData(msg.data)
            if (msg.card === 'dept_confirm' && msg.data?.slot_counts) {
              setSlotCounts(msg.data.slot_counts)
            }
            if (msg.card === 'name_age_prompt' && msg.data) {
              setPatientInfo((prev) => ({
                name: msg.data.name || prev.name,
                age: msg.data.age || prev.age,
                spokenText: prev.spokenText,
              }))
            }
            if (msg.card === 'token' && msg.data) {
              setBookedTokenData(msg.data)
              fetchMyAppointments()
            }
            if (msg.card === 'my_appointments' && msg.data) {
              setAppointments({
                upcoming: msg.data.upcoming || [],
                recent: msg.data.recent || [],
              })
            }
          } else if (msg.type === 'transcript') {
            if (msg.role === 'user') {
              setLastUserText(msg.text)
              if (msg.lang && !langLockedRef.current) {
                langLockedRef.current = true
                setDetectedLang(msg.lang)
              }
              if (activeCardRef.current === 'name_age_prompt') {
                setPatientInfo((prev) => mergeStickyNameAge(msg.text, prev))
              }
            } else {
              setLastBotText(msg.text)
              const cur = activeCardRef.current
              if (cur !== 'token' && cur !== 'sms' && cur !== 'queue') {
                const nextCard = detectBotStepCard(msg.text)
                if (nextCard === 'day_select') {
                  const info = patientInfoRef.current
                  if (info.name && info.age) {
                    setActiveCard('day_select')
                  }
                } else if (nextCard) {
                  setActiveCard(nextCard)
                }
              }
            }
          } else if (msg.type === 'state') {
            setIsSpeaking(msg.state === 'speaking')
          }
        } catch {
          // ignore non-JSON text
        }
      }

      ws.onclose = () => {
        stopSession()
      }
      ws.onerror = () => {
        stopSession()
      }
    } catch {
      stopSession()
    }
  }, [playPcmChunk, stopPlayback, stopSession])

  const startHoldingMic = useCallback(async () => {
    isHoldingMicRef.current = true
    setIsHoldingMic(true)
    if (isSpeaking) {
      stopPlayback()
    }
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      await startSession()
    }
  }, [isSpeaking, startSession, stopPlayback])

  const stopHoldingMic = useCallback(() => {
    if (!isHoldingMicRef.current) return
    isHoldingMicRef.current = false
    setIsHoldingMic(false)
    setAudioLevel(0)
    // Send a short 400ms silence tail so Silero VAD finalizes immediately
    const ws = wsRef.current
    if (ws && ws.readyState === WebSocket.OPEN) {
      const silenceSamples = Math.floor(SAMPLE_RATE * 0.4)
      const silence = new Int16Array(silenceSamples)
      ws.send(silence.buffer)
    }
  }, [])

  const endSession = useCallback(() => {
    isHoldingMicRef.current = false
    setIsHoldingMic(false)
    langLockedRef.current = false
    stopSession()
    setHasStarted(false)
    const isPostBooking =
      activeCardRef.current === 'token' ||
      activeCardRef.current === 'sms' ||
      activeCardRef.current === 'queue'
    if (!isPostBooking) {
      setActiveCard('welcome')
      setLastBotText(INITIAL_GREETING)
    }
  }, [stopSession])

  const handleMicTap = startHoldingMic

  const repeatLastBotSpeech = useCallback(async () => {
    if (!lastBotText) return
    try {
      setIsSpeaking(true)
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: lastBotText,
          language_code: detectedLang === 'unknown' ? 'hi-IN' : detectedLang,
        }),
      })
      if (!res.ok) {
        setIsSpeaking(false)
        return
      }
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const audio = new Audio(url)
      audio.onended = () => {
        URL.revokeObjectURL(url)
        setIsSpeaking(false)
      }
      audio.onerror = () => {
        URL.revokeObjectURL(url)
        setIsSpeaking(false)
      }
      await audio.play()
    } catch {
      setIsSpeaking(false)
    }
  }, [detectedLang, lastBotText])

  const openSmsView = useCallback(() => {
    setActiveCard('sms')
    setLastBotText('SMS भेज दिया गया है।')
  }, [])

  const openMyAppointments = useCallback(() => {
    fetchMyAppointments()
    setActiveCard('my_appointments')
  }, [fetchMyAppointments])

  const closeMyAppointments = useCallback(() => {
    setActiveCard('welcome')
  }, [])

  const speakText = useCallback(
    async (text) => {
      if (!text) return
      try {
        setIsSpeaking(true)
        const res = await fetch('/api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text,
            language_code: detectedLang === 'unknown' ? 'hi-IN' : detectedLang,
          }),
        })
        if (!res.ok) {
          setIsSpeaking(false)
          return
        }
        const blob = await res.blob()
        const url = URL.createObjectURL(blob)
        const audio = new Audio(url)
        audio.onended = () => {
          URL.revokeObjectURL(url)
          setIsSpeaking(false)
        }
        audio.onerror = () => {
          URL.revokeObjectURL(url)
          setIsSpeaking(false)
        }
        await audio.play()
      } catch {
        setIsSpeaking(false)
      }
    },
    [detectedLang]
  )

  const speakAppointment = useCallback(
    (appt) => {
      if (!appt) return
      const dayMap = { today: 'आज', tomorrow: 'कल', day_after: 'परसों' }
      const dayLabel = dayMap[appt.day] || appt.date || 'कल'
      const text = `${appt.patient_name || ''} जी, आपका ${
        appt.hi_name || appt.department
      } का टोकन नंबर ${appt.token} है। ${dayLabel} सुबह ${
        appt.time
      }, कमरा नंबर ${appt.room} में ${appt.doctor} से मिलना है।`
      speakText(text)
    },
    [speakText]
  )

  const requestQueueStatus = useCallback(async () => {
    const dept = bookedTokenData?.department || cardData?.department || 'Paediatrics'
    const token = bookedTokenData?.token || cardData?.token || 42
    try {
      const res = await fetch(
        `/api/queue/${encodeURIComponent(dept)}?your_token=${encodeURIComponent(token)}`
      )
      if (!res.ok) return
      const data = await res.json()
      setCardData(data)
      setActiveCard('queue')
      setLastUserText('मेरा टोकन कब आएगा?')
      setLastBotText(
        `अभी टोकन ${data.current_token} चल रहा है। आपका नंबर लगभग ${data.eta_minutes} मिनट में आएगा।`
      )
    } catch {
      // ignore network error
    }
  }, [bookedTokenData, cardData])

  const resetEmergency = useCallback(() => {
    setIsEmergency(false)
    stopSession()
    setHasStarted(false)
    setActiveCard('welcome')
    setLastBotText(INITIAL_GREETING)
    setLastUserText('')
    setCardData(null)
    setBookedTokenData(null)
    setPatientInfo({ name: '', age: '', spokenText: '' })
  }, [stopSession])

  let step = 1
  if (activeCard === 'dept_confirm') step = 2
  else if (activeCard === 'name_age_prompt') step = 3
  else if (activeCard === 'day_select') step = 4
  else if (activeCard === 'token' || activeCard === 'sms' || activeCard === 'queue') step = 5

  const lastBotSubtext = getSubtextForPrompt(lastBotText, activeCard)

  return {
    step,
    hasStarted,
    isRecording,
    isHoldingMic,
    isSpeaking,
    isProcessing,
    audioLevel,
    isEmergency,
    activeCard,
    cardData,
    bookedTokenData,
    slotCounts,
    patientInfo,
    lastBotText,
    lastBotSubtext,
    lastUserText,
    detectedLang,
    voiceError,
    appointments,
    handleMicTap,
    startHoldingMic,
    stopHoldingMic,
    endSession,
    repeatLastBotSpeech,
    openSmsView,
    openMyAppointments,
    closeMyAppointments,
    speakAppointment,
    requestQueueStatus,
    resetEmergency,
  }
}
