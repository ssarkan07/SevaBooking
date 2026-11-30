/**
 * App.jsx — SevaBooking 8-Screen Figma UI wired to Pipecat Real-Time Voice
 * Localized across all 11 Sarvam AI Indian languages.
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
import { t } from './data/translations'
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
    selectLanguage,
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
      <SevaHeader detectedLang={detectedLang} onSelectLang={selectLanguage} />

      {showStepBar && <StepProgressBar step={step} lang={detectedLang} />}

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
          <UserQuestionPill
            text={lastUserText || t(detectedLang, 'queueQuestion')}
          />
        )}

        {activeCard !== 'token' &&
          activeCard !== 'sms' &&
          activeCard !== 'my_appointments' && (
            <PromptBubble text={lastBotText} subtext={lastBotSubtext} />
          )}

        {activeCard === 'welcome' && (
          <WelcomeHero
            lang={detectedLang}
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
            lang={detectedLang}
            onSpeak={speakAppointment}
            onBack={closeMyAppointments}
          />
        )}

        {showWaveOnStep && (
          <WaveformCard audioLevel={audioLevel} muted={!isHoldingMic} />
        )}

        {activeCard === 'listening' && lastUserText && (
          <UserSpeechBubble text={lastUserText} lang={detectedLang} />
        )}

        {activeCard === 'dept_confirm' && (
          <DeptConfirmCard data={cardData} lang={detectedLang} />
        )}

        {activeCard === 'name_age_prompt' && (
          <NameAgeCard
            name={patientInfo.name}
            age={patientInfo.age}
            spokenText={patientInfo.spokenText}
            lang={detectedLang}
          />
        )}

        {activeCard === 'day_select' && (
          <DaySelectCard slotCounts={slotCounts} lang={detectedLang} />
        )}

        {activeCard === 'token' && (bookedTokenData || cardData) && (
          <SevaTokenCard
            data={bookedTokenData || cardData}
            lang={detectedLang}
            onRepeat={repeatLastBotSpeech}
            onSendSms={openSmsView}
          />
        )}

        {activeCard === 'sms' && (
          <SMSConfirmCard
            data={bookedTokenData || cardData}
            lang={detectedLang}
            onCheckQueue={requestQueueStatus}
            onRepeat={repeatLastBotSpeech}
          />
        )}

        {activeCard === 'queue' && (
          <QueueStatusCard
            data={cardData}
            lang={detectedLang}
            onRepeat={repeatLastBotSpeech}
          />
        )}
      </main>

      {showCenterMic && (
        <footer className="mic-footer">
          <CenterMicButton
            lang={detectedLang}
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
