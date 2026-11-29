/**
 * hooks/useTTS.js
 * ---------------
 * Calls POST /api/tts to synthesize Indian-language speech via Sarvam AI
 * (bulbul:v4-flash), plays the returned WAV audio, and caches the last
 * spoken phrase so the "Repeat" button replays it instantly.
 */

import { useCallback, useEffect, useRef, useState } from 'react'

export function useTTS() {
  const [isSpeaking, setIsSpeaking] = useState(false)
  const audioRef = useRef(null)
  const lastAudioUrlRef = useRef(null)
  const lastTextRef = useRef({ text: '', lang: 'hi-IN' })

  const stopSpeaking = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause()
      audioRef.current.currentTime = 0
    }
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel()
    }
    setIsSpeaking(false)
  }, [])

  useEffect(() => {
    return () => {
      stopSpeaking()
      if (lastAudioUrlRef.current) {
        URL.revokeObjectURL(lastAudioUrlRef.current)
      }
    }
  }, [stopSpeaking])

  const speak = useCallback(
    async (text, languageCode = 'hi-IN') => {
      if (!text) return
      stopSpeaking()
      lastTextRef.current = { text, lang: languageCode }
      setIsSpeaking(true)

      try {
        const res = await fetch('/api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text,
            language_code: languageCode,
            speaker: 'shubh',
            pace: 0.92,
          }),
        })

        if (!res.ok) throw new Error(`TTS HTTP ${res.status}`)

        const blob = await res.blob()
        if (lastAudioUrlRef.current) {
          URL.revokeObjectURL(lastAudioUrlRef.current)
        }
        const url = URL.createObjectURL(blob)
        lastAudioUrlRef.current = url

        await new Promise((resolve) => {
          const audio = new Audio(url)
          audioRef.current = audio
          audio.onended = () => {
            setIsSpeaking(false)
            resolve()
          }
          audio.onerror = () => {
            setIsSpeaking(false)
            resolve()
          }
          audio.play().catch(() => {
            setIsSpeaking(false)
            resolve()
          })
        })
      } catch {
        // Fallback to browser Web Speech API if backend/Sarvam is unreachable
        await new Promise((resolve) => {
          if (!('speechSynthesis' in window)) {
            setIsSpeaking(false)
            resolve()
            return
          }
          const utter = new SpeechSynthesisUtterance(text)
          utter.lang = languageCode
          utter.rate = 0.9
          utter.onend = () => {
            setIsSpeaking(false)
            resolve()
          }
          utter.onerror = () => {
            setIsSpeaking(false)
            resolve()
          }
          window.speechSynthesis.speak(utter)
        })
      }
    },
    [stopSpeaking]
  )

  const replayLast = useCallback(async () => {
    if (lastAudioUrlRef.current) {
      stopSpeaking()
      setIsSpeaking(true)
      await new Promise((resolve) => {
        const audio = new Audio(lastAudioUrlRef.current)
        audioRef.current = audio
        audio.onended = () => {
          setIsSpeaking(false)
          resolve()
        }
        audio.onerror = () => {
          setIsSpeaking(false)
          resolve()
        }
        audio.play().catch(() => {
          setIsSpeaking(false)
          resolve()
        })
      })
      return
    }
    if (lastTextRef.current.text) {
      await speak(lastTextRef.current.text, lastTextRef.current.lang)
    }
  }, [speak, stopSpeaking])

  return { isSpeaking, speak, stopSpeaking, replayLast }
}
