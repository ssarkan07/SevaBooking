/**
 * App.jsx — Bolo OPD 8-Screen Figma UI wired to Pipecat Real-Time Voice
 */

import React from 'react'
import EmergencyScreen from './components/EmergencyScreen'
import {
  CenterMicButton,
  DaySelectCard,
  DeptConfirmCard,
  MyAppointmentsCard,
  NameAgeCard,
  PromptBubble,
  QueueStatusCard,
  SevaTokenCard,
  SMSConfirmCard,
  UserQuestionPill,
  UserSpeechBubble,
  WaveformCard,
  WelcomeHero,
} from './components/LiveCards'
import SevaHeader from './components/SevaHeader'
import StepProgressBar from './components/StepProgressBar'
import { usePipecatVoice } from './hooks/usePipecatVoice'
import './styles/global.css'

export default function App() {
  const {
    step,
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
  } = usePipecatVoice()

  const showStepBar =
    activeCard !== 'sms' &&
    activeCard !== 'queue' &&
    activeCard !== 'my_appointments'
  const showWaveOnStep =
    activeCard === 'listening' ||
    activeCard === 'dept_confirm' ||
    activeCard === 'name_age_prompt' ||
    activeCard === 'day_select'
  const showCenterMic =
    activeCard !== 'welcome' &&
    activeCard !== 'my_appointments' &&
    !isEmergency
  const totalBookings =
    (appointments?.upcoming?.length || 0) + (appointments?.recent?.length || 0)

  return (
    <div className="app-shell">
      <SevaHeader detectedLang={detectedLang} />

      {showStepBar && <StepProgressBar step={step} />}

      {isEmergency && (
        <EmergencyScreen
          onReset={resetEmergency}
          lang={detectedLang}
          message={lastBotText}
        />
      )}

      <main className="seva-stage">
        {voiceError && (
          <div className="key-notice" role="status">
            {voiceError}
          </div>
        )}

        {activeCard === 'queue' && (
          <UserQuestionPill text={lastUserText || 'मेरा टोकन कब आएगा?'} />
        )}

        {activeCard !== 'token' &&
          activeCard !== 'sms' &&
          activeCard !== 'my_appointments' && (
            <PromptBubble text={lastBotText} subtext={lastBotSubtext} />
          )}

        {activeCard === 'welcome' && (
          <WelcomeHero
            isHolding={isHoldingMic}
            onHoldStart={startHoldingMic}
            onHoldEnd={stopHoldingMic}
            bookingCount={totalBookings}
            onOpenBookings={openMyAppointments}
          />
        )}

        {activeCard === 'my_appointments' && (
          <MyAppointmentsCard
            appointments={appointments}
            onSpeak={speakAppointment}
            onBack={closeMyAppointments}
          />
        )}

        {showWaveOnStep && (
          <WaveformCard audioLevel={audioLevel} muted={!isHoldingMic} />
        )}

        {activeCard === 'listening' && lastUserText && (
          <UserSpeechBubble text={lastUserText} />
        )}

        {activeCard === 'dept_confirm' && <DeptConfirmCard data={cardData} />}

        {activeCard === 'name_age_prompt' && (
          <NameAgeCard
            name={patientInfo.name}
            age={patientInfo.age}
            spokenText={patientInfo.spokenText}
          />
        )}

        {activeCard === 'day_select' && <DaySelectCard slotCounts={slotCounts} />}

        {activeCard === 'token' && (bookedTokenData || cardData) && (
          <SevaTokenCard
            data={bookedTokenData || cardData}
            onRepeat={repeatLastBotSpeech}
            onSendSms={openSmsView}
          />
        )}

        {activeCard === 'sms' && (
          <SMSConfirmCard
            data={bookedTokenData || cardData}
            onCheckQueue={requestQueueStatus}
            onRepeat={repeatLastBotSpeech}
          />
        )}

        {activeCard === 'queue' && (
          <QueueStatusCard data={cardData} onRepeat={repeatLastBotSpeech} />
        )}
      </main>

      {showCenterMic && (
        <footer className="mic-footer">
          <CenterMicButton
            isHolding={isHoldingMic}
            isRecording={isRecording}
            isSpeaking={isSpeaking}
            isProcessing={isProcessing}
            onHoldStart={startHoldingMic}
            onHoldEnd={stopHoldingMic}
            onEndSession={endSession}
          />
        </footer>
      )}
    </div>
  )
}
