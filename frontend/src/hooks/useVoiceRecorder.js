/**
 * hooks/useVoiceRecorder.js
 * -------------------------
 * Captures microphone audio via MediaRecorder, monitors real-time RMS
 * audio level with Web Audio API AnalyserNode, and supports:
 *  - Auto-VAD (Voice Activity Detection) for Gemini Live / ChatGPT Live UX:
 *    Automatically stops & submits 1.5s after the patient finishes speaking.
 *  - 8-second initial silence timeout (calls onSilence callback)
 *  - Low audio level detection (flags tooQuiet if peak RMS < 0.01)
 */

import { useCallback, useEffect, useRef, useState } from 'react'

const SILENCE_TIMEOUT_MS = 8000
const VAD_END_SILENCE_MS = 1500
const SPEECH_START_RMS = 0.012
const SPEECH_HOLD_RMS = 0.007
const MIN_PEAK_RMS = 0.003

export function useVoiceRecorder() {
  const [isRecording, setIsRecording] = useState(false)
  const [audioLevel, setAudioLevel] = useState(0)

  const mediaRecorderRef = useRef(null)
  const streamRef = useRef(null)
  const audioCtxRef = useRef(null)
  const rafRef = useRef(null)
  const silenceTimerRef = useRef(null)
  const chunksRef = useRef([])
  const peakRmsRef = useRef(0)
  const hasSpokenRef = useRef(false)
  const lastSpeechAtRef = useRef(0)

  const cleanup = useCallback(() => {
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current)
      silenceTimerRef.current = null
    }
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current)
      rafRef.current = null
    }
    if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
      audioCtxRef.current.close().catch(() => {})
      audioCtxRef.current = null
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop())
      streamRef.current = null
    }
    hasSpokenRef.current = false
    setAudioLevel(0)
    setIsRecording(false)
  }, [])

  useEffect(() => cleanup, [cleanup])

  const startRecording = useCallback(
    async ({
      onSilence,
      onComplete,
      onError,
      langHint = 'unknown',
      autoStop = true,
    }) => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        })
        streamRef.current = stream
        chunksRef.current = []
        peakRmsRef.current = 0
        hasSpokenRef.current = false
        lastSpeechAtRef.current = performance.now()

        const AudioCtx = window.AudioContext || window.webkitAudioContext
        const ctx = new AudioCtx()
        audioCtxRef.current = ctx
        const source = ctx.createMediaStreamSource(stream)
        const analyser = ctx.createAnalyser()
        analyser.fftSize = 512
        source.connect(analyser)
        const dataArray = new Float32Array(analyser.fftSize)

        const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
          ? 'audio/webm;codecs=opus'
          : 'audio/webm'

        const recorder = new MediaRecorder(stream, { mimeType })
        mediaRecorderRef.current = recorder

        const sampleRms = () => {
          if (!audioCtxRef.current) return
          analyser.getFloatTimeDomainData(dataArray)
          let sum = 0
          for (let i = 0; i < dataArray.length; i++) {
            sum += dataArray[i] * dataArray[i]
          }
          const rms = Math.sqrt(sum / dataArray.length)
          if (rms > peakRmsRef.current) peakRmsRef.current = rms
          setAudioLevel(Math.min(1, rms * 12))

          const now = performance.now()
          if (rms >= SPEECH_START_RMS) {
            hasSpokenRef.current = true
            lastSpeechAtRef.current = now
          } else if (hasSpokenRef.current && rms >= SPEECH_HOLD_RMS) {
            lastSpeechAtRef.current = now
          }

          // Auto-VAD: stop 1.5s after patient finishes speaking
          if (
            autoStop &&
            hasSpokenRef.current &&
            now - lastSpeechAtRef.current >= VAD_END_SILENCE_MS &&
            recorder.state === 'recording'
          ) {
            recorder.stop()
            return
          }

          rafRef.current = requestAnimationFrame(sampleRms)
        }
        rafRef.current = requestAnimationFrame(sampleRms)

        recorder.ondataavailable = (e) => {
          if (e.data && e.data.size > 0) chunksRef.current.push(e.data)
        }

        recorder.onstop = async () => {
          const peakRms = peakRmsRef.current
          const blob = new Blob(chunksRef.current, { type: mimeType })
          cleanup()

          if (peakRms < MIN_PEAK_RMS || blob.size < 300) {
            onComplete?.({
              transcript: '',
              language_code: langHint,
              confidence: 0,
              tooQuiet: true,
            })
            return
          }

          try {
            const form = new FormData()
            form.append('file', blob, 'recording.webm')
            form.append('lang_hint', langHint)
            form.append('mode', 'codemix')

            const res = await fetch('/api/stt', { method: 'POST', body: form })
            if (!res.ok) {
              const errText = await res.text().catch(() => '')
              throw new Error(`STT HTTP ${res.status}: ${errText}`)
            }
            const data = await res.json()
            onComplete?.({ ...data, tooQuiet: false })
          } catch (err) {
            onError?.(err)
          }
        }

        recorder.start()
        setIsRecording(true)

        // 8-second initial silence timer (only if user hasn't spoken yet)
        silenceTimerRef.current = setTimeout(() => {
          if (
            mediaRecorderRef.current &&
            mediaRecorderRef.current.state === 'recording' &&
            !hasSpokenRef.current
          ) {
            mediaRecorderRef.current.onstop = () => {
              cleanup()
              onSilence?.()
            }
            mediaRecorderRef.current.stop()
          }
        }, SILENCE_TIMEOUT_MS)
      } catch (err) {
        cleanup()
        onError?.(err)
      }
    },
    [cleanup]
  )

  const stopRecording = useCallback(() => {
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current)
      silenceTimerRef.current = null
    }
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state === 'recording'
    ) {
      mediaRecorderRef.current.stop()
    }
  }, [])

  return { isRecording, audioLevel, startRecording, stopRecording }
}
