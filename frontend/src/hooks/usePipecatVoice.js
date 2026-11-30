/**
 * hooks/usePipecatVoice.js
 * ------------------------
 * Real-time full-duplex WebSocket voice client for Bolo OPD (/ws/voice).
 * Drives all 8 Figma screen states + interactive post-booking actions.
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import { t } from '../data/translations'

const SAMPLE_RATE = 16000
const INITIAL_GREETING = t('hi-IN', 'greeting')
const INITIAL_SUBTEXT = t('hi-IN', 'greetingSub')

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
    (t.includes('పేరు') && (t.includes('వయస్సు') || t.includes('వయసు'))) ||
    (t.includes('பெயர்') && t.includes('வயது')) ||
    (t.includes('নাম') && t.includes('বয়স')) ||
    (t.includes('ಹೆಸರು') && t.includes('ವಯಸ್ಸು')) ||
    (t.includes('പേര്') && t.includes('പ്രായം')) ||
    (t.includes('નામ') && t.includes('ઉંમર')) ||
    (t.includes('ਨਾਮ') && t.includes('ਉਮਰ')) ||
    (t.includes('ନାମ') && t.includes('ବୟସ')) ||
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
    t.includes('ఏ రోజు') ||
    t.includes('ఈరోజు, రేపు') ||
    t.includes('எந்த நாள்') ||
    t.includes('কোন দিন') ||
    t.includes('ಯಾವ ದಿನ') ||
    t.includes('ഏത് ദിവസം') ||
    t.includes('કયા દિવસે') ||
    t.includes('ਕਿਸ ਦਿਨ') ||
    t.includes('କେଉଁ ଦିନ') ||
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

const WORD_NUMBERS = {
  ek: '1', एक: '1', one: '1',
  do: '2', दो: '2', two: '2',
  teen: '3', तीन: '3', three: '3',
  chaar: '4', char: '4', चार: '4', four: '4',
  paanch: '5', panch: '5', पाँच: '5', पांच: '5', five: '5',
  chhah: '6', chhe: '6', छह: '6', छे: '6', six: '6',
  saat: '7', sat: '7', सात: '7', seven: '7',
  aath: '8', ath: '8', आठ: '8', eight: '8',
  nau: '9', नौ: '9', nine: '9',
  das: '10', दस: '10', ten: '10',
  gyarah: '11', ग्यारह: '11', eleven: '11',
  barah: '12', बारह: '12', twelve: '12',
  pandrah: '15', पंद्रह: '15', fifteen: '15',
  bees: '20', बीस: '20', twenty: '20',
  pachees: '25', pachis: '25', पच्चीस: '25',
  tees: '30', तीस: '30', thirty: '30',
  paintees: '35', पैंतीस: '35',
  chalis: '40', चालीस: '40', forty: '40',
  pachas: '50', पचास: '50', fifty: '50',
  saath: '60', साठ: '60', sixty: '60',
  sattar: '70', सत्तर: '70', seventy: '70',
  assi: '80', अस्सी: '80', eighty: '80',
}

function extractAgeFromText(text) {
  const digitMatch = text.match(/(\d{1,3})\s*(साल|वर्ष|वर्षे|సంవత్సరాలు|వయస్సు|వయసు|வயது|വയസ്സ്|વર્ષ|ਸਾਲ|ବର୍ଷ|years?|yrs?|saal|varsh)?/i)
  if (digitMatch) return digitMatch[1]
  const tokens = text.toLowerCase().replace(/[,।.]+/g, ' ').split(/\s+/)
  for (const tok of tokens) {
    if (WORD_NUMBERS[tok]) return WORD_NUMBERS[tok]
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
    lower.includes('चूक') ||
    lower.includes('badlo')

  const extractedAge = extractAgeFromText(t)

  const wordNumPattern = Object.keys(WORD_NUMBERS).join('|')
  const fillerRegex = new RegExp(
    `\\b(mera|meri|mere|naam|name|hai|hain|hoon|hu|huu|majha|nav|aahe|naa|peru|umar|umr|saal|varsh|ka|ki|ke|aur|and|is|am|i|my|age|years?|yrs?|old|${wordNumPattern})\\b`,
    'gi'
  )

  const cleanedName = t
    .replace(/(\d{1,3})\s*(साल|वर्ष|वर्षे|సంవత్సరాలు|వయస్సు|వయసు|வயது|വയസ്സ്|વર્ષ|ਸਾਲ|ବର୍ଷ|years?|yrs?|saal|varsh)?/gi, '')
    .replace(/(मेरा नाम|मरीज़ का नाम|नाम|माझं नाव|नाव|నా పేరు|పేరు|என் பெயர்|பெயர்|আমার নাম|নাম|મારું નામ|નામ|ਮੇਰਾ ਨਾਮ|ਨਾਮ|ମୋର ନାମ|ନାମ|उम्र|वय|వయస్సు|వయసు|வயது|വയസ്സ്|ઉંમર|ਉਮਰ|ବୟସ|बदलो|बदलना है|है|आहे|हूँ)/gi, '')
    .replace(fillerRegex, '')
    .replace(/[,।.]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

  const nextName =
    cleanedName && (!prev.name || wantsChange || lower.includes('नाम') || lower.includes('name') || lower.includes('naam') || lower.includes('नाव'))
      ? cleanedName
      : prev.name
  const nextAge =
    extractedAge && (!prev.age || wantsChange || lower.includes('उम्र') || lower.includes('umar') || lower.includes('age') || lower.includes('वय') || !prev.age)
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
  const [lastBotText, setLastBotText] = useState(() => {
    try {
      const saved = localStorage.getItem('seva_lang') || 'hi-IN'
      return t(saved, 'greeting')
    } catch {
      return INITIAL_GREETING
    }
  })
  const [lastUserText, setLastUserText] = useState('')
  const [detectedLang, setDetectedLang] = useState(() => {
    try {
      return localStorage.getItem('seva_lang') || 'hi-IN'
    } catch {
      return 'hi-IN'
    }
  })
  const [voiceError, setVoiceError] = useState('')
  const [appointments, setAppointments] = useState({ upcoming: [], recent: [] })
  const deviceIdRef = useRef(getOrCreateDeviceId())
  const manualLangRef = useRef(false)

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
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setIsProcessing(false)
        setVoiceError(
          'Microphone requires HTTPS or localhost. Open via Chrome Port Forwarding (localhost:5173) or an https:// tunnel.'
        )
        return
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      })
      streamRef.current = stream

      const AudioCtx = window.AudioContext || window.webkitAudioContext
      let playCtx
      try {
        playCtx = new AudioCtx({ sampleRate: SAMPLE_RATE })
      } catch {
        playCtx = new AudioCtx()
      }
      await playCtx.resume()
      playCtxRef.current = playCtx
      nextPlayTimeRef.current = playCtx.currentTime

      const captureCtx = new AudioCtx()
      await captureCtx.resume()
      await captureCtx.audioWorklet.addModule('/pcm-processor.js')
      captureCtxRef.current = captureCtx

      const source = captureCtx.createMediaStreamSource(stream)
      const worklet = new AudioWorkletNode(captureCtx, 'pcm-processor')
      source.connect(worklet)

      const proto = window.location.protocol === 'https:' ? 'wss' : 'ws'
      const devId = deviceIdRef.current
      const params = new URLSearchParams()
      if (devId) params.set('device_id', devId)
      if (manualLangRef.current && detectedLang) params.set('lang', detectedLang)
      const qs = params.toString()
      const wsUrl = qs
        ? `${proto}://${window.location.host}/ws/voice?${qs}`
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
            if (msg.card === 'day_select' && msg.data?.slot_counts) {
              setSlotCounts(msg.data.slot_counts)
            }
            if (msg.card === 'name_age_prompt' && msg.data) {
              const updated = {
                name: msg.data.name || patientInfoRef.current.name,
                age: msg.data.age || patientInfoRef.current.age,
                spokenText: patientInfoRef.current.spokenText,
              }
              patientInfoRef.current = updated
              setPatientInfo(updated)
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
                const merged = mergeStickyNameAge(msg.text, patientInfoRef.current)
                patientInfoRef.current = merged
                setPatientInfo(merged)
              }
            } else {
              setLastBotText(msg.text)
              const cur = activeCardRef.current
              if (cur !== 'token' && cur !== 'sms' && cur !== 'queue') {
                const nextCard = detectBotStepCard(msg.text)
                if (nextCard === 'day_select') {
                  const info = patientInfoRef.current
                  if (info.name || info.age) {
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
        setVoiceError('Could not connect to voice server (/ws/voice). Check backend on port 8000.')
        stopSession()
      }
    } catch (err) {
      setVoiceError(
        err?.message
          ? `Mic error: ${err.message}`
          : 'Could not access microphone. Please allow mic permission in browser settings.'
      )
      isHoldingMicRef.current = false
      setIsHoldingMic(false)
      stopSession()
    }
  }, [playPcmChunk, stopPlayback, stopSession])

  const selectLanguage = useCallback((langCode) => {
    manualLangRef.current = true
    langLockedRef.current = true
    setDetectedLang(langCode)
    try {
      localStorage.setItem('seva_lang', langCode)
    } catch {
      // ignore storage errors
    }
    if (activeCardRef.current === 'welcome') {
      setLastBotText(t(langCode, 'greeting'))
    }
  }, [])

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
    selectLanguage,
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
