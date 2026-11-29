/**
 * hooks/useConversation.js
 * ------------------------
 * Gemini Live / ChatGPT Live-style continuous voice state machine:
 *
 * Tap orb once → speaks greeting → auto-listens (Auto-VAD stops 1.5s after
 * patient finishes speaking) → transcribes → LLM → speaks
 * via Shubh voice → auto-listens again!
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  DEPARTMENTS,
  getScripts,
  isQueueQuery,
  isTokenNumberQuery,
  parseDay,
  parseNameAndAge,
  parseYesNo,
} from '../data/symptomMap'
import { useTTS } from './useTTS'
import { useVoiceRecorder } from './useVoiceRecorder'

export const STATES = {
  GREETING: 'GREETING',
  LISTENING_SYMPTOM: 'LISTENING_SYMPTOM',
  PROCESSING: 'PROCESSING',
  CONFIRM_DEPT: 'CONFIRM_DEPT',
  ASK_NAME_AGE: 'ASK_NAME_AGE',
  ASK_DAY: 'ASK_DAY',
  SHOW_TOKEN: 'SHOW_TOKEN',
  QUEUE_STATUS: 'QUEUE_STATUS',
  FALLBACK_ICONS: 'FALLBACK_ICONS',
  EMERGENCY: 'EMERGENCY',
  NOISE_RETRY: 'NOISE_RETRY',
}

export function useConversation() {
  const [appState, setAppState] = useState(STATES.GREETING)
  const [sessionLang, setSessionLang] = useState('hi-IN')
  const [hasStarted, setHasStarted] = useState(false)
  const [isLiveMode, setIsLiveMode] = useState(false)
  const [promptText, setPromptText] = useState(getScripts('hi-IN').greeting)
  const [transcriptLog, setTranscriptLog] = useState([])
  const [department, setDepartment] = useState(null)
  const [patientName, setPatientName] = useState('')
  const [patientAge, setPatientAge] = useState('')
  const [booking, setBooking] = useState(null)
  const [queueInfo, setQueueInfo] = useState(null)
  const [emergencyKeyword, setEmergencyKeyword] = useState('')

  const failCountRef = useRef(0)
  const silencePromptedRef = useRef(false)
  const returnStateRef = useRef(STATES.LISTENING_SYMPTOM)
  const langLockedRef = useRef(false)
  const tokenAnnouncementRef = useRef({ text: '', lang: 'hi-IN' })
  const isLiveRef = useRef(false)
  const stateRef = useRef(STATES.GREETING)

  const setStateSync = useCallback((next) => {
    stateRef.current = next
    setAppState(next)
  }, [])

  const { isSpeaking, speak, stopSpeaking, replayLast } = useTTS()
  const { isRecording, audioLevel, startRecording, stopRecording } =
    useVoiceRecorder()

  const addLog = useCallback((role, text, meta = '') => {
    if (!text) return
    setTranscriptLog((prev) => [
      ...prev,
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        role,
        text,
        meta,
        time: new Date().toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        }),
      },
    ])
  }, [])

  const say = useCallback(
    async (text, langOverride) => {
      const lang = langOverride || sessionLang
      setPromptText(text)
      addLog('bot', text, lang)
      await speak(text, lang)
    },
    [addLog, sessionLang, speak]
  )

  const saySmart = useCallback(
    async (state, fallbackText, context = {}, userTranscript = '', langOverride) => {
      const lang = langOverride || sessionLang
      let finalText = fallbackText
      let source = 'template'

      try {
        const controller = new AbortController()
        const timer = setTimeout(() => controller.abort(), 4500)
        const res = await fetch('/api/respond', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            state,
            language_code: lang,
            user_transcript: userTranscript,
            context,
            fallback_text: fallbackText,
          }),
        })
        clearTimeout(timer)
        if (res.ok) {
          const data = await res.json()
          if (data?.text) {
            finalText = data.text
            source = data.source || 'llm'
          }
        }
      } catch {
        // Fallback seamlessly
      }

      setPromptText(finalText)
      addLog('bot', finalText, `${lang} · ${source}`)
      await speak(finalText, lang)
    },
    [addLog, sessionLang, speak]
  )

  const getDeptSpoken = useCallback((deptName, lang) => {
    const d = DEPARTMENTS.find((item) => item.id === deptName)
    if (!d) return deptName
    if (lang === 'mr-IN') return d.mr
    if (lang === 'en-IN') return d.en
    return `${d.id}, yaani ${d.hi}`
  }, [])

  const beginListeningRef = useRef(null)

  const maybeAutoListen = useCallback((nextState) => {
    if (
      isLiveRef.current &&
      nextState !== STATES.EMERGENCY &&
      nextState !== STATES.FALLBACK_ICONS
    ) {
      setTimeout(() => {
        if (isLiveRef.current) {
          beginListeningRef.current?.(nextState)
        }
      }, 250)
    }
  }, [])

  const triggerRetryOrFallback = useCallback(
    async (prevState, lang) => {
      failCountRef.current += 1
      const scripts = getScripts(lang)

      if (failCountRef.current >= 2) {
        setStateSync(STATES.FALLBACK_ICONS)
        isLiveRef.current = false
        setIsLiveMode(false)
        await say(scripts.fallbackIcons, lang)
        return
      }

      returnStateRef.current = prevState
      setStateSync(STATES.NOISE_RETRY)
      await say(scripts.noiseRetry, lang)
      maybeAutoListen(STATES.NOISE_RETRY)
    },
    [maybeAutoListen, say, setStateSync]
  )

  const processTranscript = useCallback(
    async (currentState, sttResult) => {
      const { transcript, language_code, confidence, tooQuiet } = sttResult
      let activeLang = sessionLang

      if (tooQuiet || !transcript || confidence < 0.6) {
        if (transcript) {
          addLog('user', `${transcript} [low confidence: ${(confidence * 100).toFixed(0)}%]`)
        } else if (tooQuiet) {
          addLog('bot', '[Mic level too low — please speak closer to mic]')
        }
        await triggerRetryOrFallback(currentState, activeLang)
        return
      }

      if (!langLockedRef.current && language_code) {
        activeLang = language_code
        setSessionLang(language_code)
        langLockedRef.current = true
      }

      const scripts = getScripts(activeLang)

      failCountRef.current = 0
      silencePromptedRef.current = false
      addLog(
        'user',
        transcript,
        `${activeLang} · ${(confidence * 100).toFixed(0)}%`
      )

      // 1. Specific query: "Mera token number kya hai?"
      if (isTokenNumberQuery(transcript)) {
        const tokenNum = booking?.token || queueInfo?.current_token || 22
        const msg = scripts.tokenNumber(tokenNum)
        await saySmart(
          'TOKEN_NUMBER_QUERY',
          msg,
          { token: tokenNum },
          transcript,
          activeLang
        )
        maybeAutoListen(stateRef.current)
        return
      }

      // 2. Queue ETA query: "Mera token kab aayega?"
      if (
        (currentState === STATES.SHOW_TOKEN ||
          currentState === STATES.QUEUE_STATUS ||
          currentState === STATES.GREETING ||
          currentState === STATES.LISTENING_SYMPTOM) &&
        isQueueQuery(transcript)
      ) {
        const targetDept = booking?.department || department || 'Paediatrics'
        const yourToken = booking?.token || 40
        const res = await fetch(
          `/api/queue/${encodeURIComponent(targetDept)}?your_token=${yourToken}`
        )
        const qData = await res.json()
        setQueueInfo(qData)
        setStateSync(STATES.QUEUE_STATUS)
        await saySmart(
          STATES.QUEUE_STATUS,
          scripts.queueStatus({
            current: qData.current_token,
            eta: qData.eta_minutes,
          }),
          {
            department: targetDept,
            current_token: qData.current_token,
            your_token: qData.your_token,
            eta_minutes: qData.eta_minutes,
          },
          transcript,
          activeLang
        )
        maybeAutoListen(STATES.QUEUE_STATUS)
        return
      }

      const activeStep =
        currentState === STATES.NOISE_RETRY
          ? returnStateRef.current
          : currentState

      if (
        activeStep === STATES.GREETING ||
        activeStep === STATES.LISTENING_SYMPTOM ||
        activeStep === STATES.SHOW_TOKEN ||
        activeStep === STATES.QUEUE_STATUS
      ) {
        setStateSync(STATES.PROCESSING)
        const res = await fetch('/api/triage', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ transcript }),
        })
        const triage = await res.json()

        if (triage.emergency) {
          setEmergencyKeyword(triage.emergency_keyword || '')
          setStateSync(STATES.EMERGENCY)
          isLiveRef.current = false
          setIsLiveMode(false)
          await say(scripts.emergency, activeLang)
          return
        }

        const returnTo =
          activeStep === STATES.SHOW_TOKEN || activeStep === STATES.QUEUE_STATUS
            ? activeStep
            : STATES.LISTENING_SYMPTOM

        if (triage.intent === 'MEDICINE_ADVICE') {
          const medFallback =
            'Kshama karein, main ek AI assistant hoon, aapko doctor se milna chahiye. Agar aapko appointment book karni hai to main sahayata kar sakta hoon.'
          setStateSync(returnTo)
          await saySmart(
            'MEDICINE_ADVICE',
            medFallback,
            {},
            transcript,
            activeLang
          )
          maybeAutoListen(returnTo)
          return
        }

        if (triage.intent === 'HOSPITAL_INFO') {
          setStateSync(returnTo)
          await saySmart(
            'HOSPITAL_INFO',
            'Malegaon Sarkar Hospital ki OPD subah 9 baje se dopahar 1 baje tak khuli rehti hai.',
            triage.hospital_info || {},
            transcript,
            activeLang
          )
          maybeAutoListen(returnTo)
          return
        }

        if (triage.intent === 'SMALL_TALK') {
          setStateSync(returnTo)
          await saySmart(
            'SMALL_TALK',
            'Aapka swagat hai! Main aapki aur kya sahayata kar sakta hoon?',
            {},
            transcript,
            activeLang
          )
          maybeAutoListen(returnTo)
          return
        }

        const matchedDept = triage.department || 'General Medicine'
        setDepartment(matchedDept)
        setStateSync(STATES.CONFIRM_DEPT)

        if (triage.fallback_to_general) {
          await saySmart(
            'FALLBACK_GENERAL',
            scripts.fallbackGeneral,
            { department: matchedDept },
            transcript,
            activeLang
          )
        } else {
          await saySmart(
            STATES.CONFIRM_DEPT,
            scripts.confirmDept(getDeptSpoken(matchedDept, activeLang)),
            {
              department: matchedDept,
              dept_spoken: getDeptSpoken(matchedDept, activeLang),
            },
            transcript,
            activeLang
          )
        }
        maybeAutoListen(STATES.CONFIRM_DEPT)
        return
      }

      if (activeStep === STATES.CONFIRM_DEPT) {
        const ans = parseYesNo(transcript)
        if (ans === 'yes') {
          setStateSync(STATES.ASK_NAME_AGE)
          await saySmart(
            STATES.ASK_NAME_AGE,
            scripts.askNameAge,
            { department },
            transcript,
            activeLang
          )
          maybeAutoListen(STATES.ASK_NAME_AGE)
        } else if (ans === 'no') {
          setDepartment(null)
          setStateSync(STATES.LISTENING_SYMPTOM)
          await saySmart(
            'DECLINE_HELP',
            scripts.declineHelp,
            {},
            transcript,
            activeLang
          )
          maybeAutoListen(STATES.LISTENING_SYMPTOM)
        } else {
          await saySmart(
            STATES.CONFIRM_DEPT,
            scripts.confirmDept(getDeptSpoken(department, activeLang)),
            { department },
            transcript,
            activeLang
          )
          maybeAutoListen(STATES.CONFIRM_DEPT)
        }
        return
      }

      if (activeStep === STATES.ASK_NAME_AGE) {
        const parsed = parseNameAndAge(transcript)
        setPatientName(parsed.name)
        setPatientAge(parsed.age)
        setStateSync(STATES.ASK_DAY)
        await saySmart(
          STATES.ASK_DAY,
          scripts.askDay,
          { patient_name: parsed.name, patient_age: parsed.age },
          transcript,
          activeLang
        )
        maybeAutoListen(STATES.ASK_DAY)
        return
      }

      if (activeStep === STATES.ASK_DAY) {
        const dayKey = parseDay(transcript) || 'tomorrow'
        setStateSync(STATES.PROCESSING)
        const res = await fetch('/api/book', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            dept: department || 'General Medicine',
            day: dayKey,
            name: patientName || 'Patient',
            age: patientAge || '30',
          }),
        })
        const booked = await res.json()
        setBooking(booked)
        setStateSync(STATES.SHOW_TOKEN)
        const dayLabel = scripts.dayLabels[dayKey] || dayKey
        const fallbackTokenText = scripts.bookingSuccess({
          deptSpoken: getDeptSpoken(booked.department, activeLang),
          dayLabel,
          time: booked.time,
          room: booked.room,
          doctor: booked.doctor || 'Doctor Sharma',
          token: booked.token,
        })
        tokenAnnouncementRef.current = {
          text: fallbackTokenText,
          lang: activeLang,
        }
        await saySmart(
          STATES.SHOW_TOKEN,
          fallbackTokenText,
          {
            department: booked.department,
            day: dayLabel,
            time: booked.time,
            room: booked.room,
            doctor: booked.doctor,
            token: booked.token,
          },
          transcript,
          activeLang
        )
        maybeAutoListen(STATES.SHOW_TOKEN)
      }
    },
    [
      addLog,
      booking,
      department,
      getDeptSpoken,
      maybeAutoListen,
      patientAge,
      patientName,
      queueInfo,
      say,
      saySmart,
      sessionLang,
      setStateSync,
      triggerRetryOrFallback,
    ]
  )

  const beginListening = useCallback(
    async (targetState) => {
      const activeState = targetState || stateRef.current
      await startRecording({
        langHint: langLockedRef.current ? sessionLang : 'unknown',
        autoStop: true,
        onSilence: async () => {
          if (!silencePromptedRef.current) {
            silencePromptedRef.current = true
            await say(getScripts(sessionLang).silenceReprompt, sessionLang)
            maybeAutoListen(activeState)
          }
        },
        onComplete: async (sttResult) => {
          await processTranscript(activeState, sttResult)
        },
        onError: async (err) => {
          addLog('bot', `[Voice Error: ${err?.message || 'STT failed'}]`)
          await triggerRetryOrFallback(activeState, sessionLang)
        },
      })
    },
    [
      maybeAutoListen,
      processTranscript,
      say,
      sessionLang,
      startRecording,
      triggerRetryOrFallback,
    ]
  )

  useEffect(() => {
    beginListeningRef.current = beginListening
  }, [beginListening])

  const startLiveSession = useCallback(async () => {
    setHasStarted(true)
    isLiveRef.current = true
    setIsLiveMode(true)
    setStateSync(STATES.LISTENING_SYMPTOM)
    await say(getScripts(sessionLang).greeting, sessionLang)
    maybeAutoListen(STATES.LISTENING_SYMPTOM)
  }, [maybeAutoListen, say, sessionLang, setStateSync])

  const handleMicTap = useCallback(async () => {
    if (!hasStarted) {
      await startLiveSession()
      return
    }

    // Barge-in: if assistant is speaking, interrupt and start listening immediately
    if (isSpeaking) {
      stopSpeaking()
      isLiveRef.current = true
      setIsLiveMode(true)
      await beginListening(stateRef.current)
      return
    }

    if (isRecording) {
      stopRecording()
      return
    }

    isLiveRef.current = true
    setIsLiveMode(true)
    await beginListening(stateRef.current)
  }, [
    beginListening,
    hasStarted,
    isRecording,
    isSpeaking,
    startLiveSession,
    stopRecording,
    stopSpeaking,
  ])

  const toggleLivePause = useCallback(() => {
    if (isLiveRef.current) {
      isLiveRef.current = false
      setIsLiveMode(false)
      if (isRecording) stopRecording()
      if (isSpeaking) stopSpeaking()
    } else {
      isLiveRef.current = true
      setIsLiveMode(true)
      beginListening(stateRef.current)
    }
  }, [beginListening, isRecording, isSpeaking, stopRecording, stopSpeaking])

  const selectDeptFallback = useCallback(
    async (deptId) => {
      failCountRef.current = 0
      setDepartment(deptId)
      addLog('user', `[Tapped] ${deptId}`)
      setStateSync(STATES.CONFIRM_DEPT)
      isLiveRef.current = true
      setIsLiveMode(true)
      const scripts = getScripts(sessionLang)
      await say(
        scripts.confirmDept(getDeptSpoken(deptId, sessionLang)),
        sessionLang
      )
      maybeAutoListen(STATES.CONFIRM_DEPT)
    },
    [addLog, getDeptSpoken, maybeAutoListen, say, sessionLang, setStateSync]
  )

  const repeatTokenAudio = useCallback(async () => {
    if (tokenAnnouncementRef.current.text) {
      await speak(
        tokenAnnouncementRef.current.text,
        tokenAnnouncementRef.current.lang
      )
      return
    }
    await replayLast()
  }, [replayLast, speak])

  const resetSession = useCallback(() => {
    stopSpeaking()
    if (isRecording) stopRecording()
    isLiveRef.current = false
    setIsLiveMode(false)
    failCountRef.current = 0
    silencePromptedRef.current = false
    langLockedRef.current = false
    tokenAnnouncementRef.current = { text: '', lang: 'hi-IN' }
    setSessionLang('hi-IN')
    setHasStarted(false)
    setStateSync(STATES.GREETING)
    setPromptText(getScripts('hi-IN').greeting)
    setTranscriptLog([])
    setDepartment(null)
    setPatientName('')
    setPatientAge('')
    setBooking(null)
    setQueueInfo(null)
    setEmergencyKeyword('')
  }, [isRecording, setStateSync, stopRecording, stopSpeaking])

  // Attempt initial greeting on open (if browser permits autoplay)
  useEffect(() => {
    let cancelled = false
    const timer = setTimeout(() => {
      if (!cancelled && !hasStarted) {
        say(getScripts('hi-IN').greeting, 'hi-IN').catch(() => {})
      }
    }, 400)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return {
    appState,
    sessionLang,
    hasStarted,
    isLiveMode,
    promptText,
    transcriptLog,
    department,
    patientName,
    patientAge,
    booking,
    queueInfo,
    emergencyKeyword,
    isRecording,
    isSpeaking,
    audioLevel,
    handleMicTap,
    toggleLivePause,
    selectDeptFallback,
    repeatTokenAudio,
    resetSession,
  }
}
