/**
 * components/EmergencyScreen.jsx
 * ------------------------------
 * Full-screen red emergency screen with regionalized 108 + Emergency Wing alert.
 */

import React from 'react'

const EMERGENCY_COPY = {
  'hi-IN': {
    title: 'यह इमरजेंसी हो सकती है',
    call: '108 बुलाओ',
    body: 'कृपया अकेले न रहें। किसी के साथ अस्पताल जाइए — इमरजेंसी विंग में खबर कर दी गई है, डॉक्टर वहाँ मौजूद होंगे।',
    back: 'वापस जाएं',
  },
  'mr-IN': {
    title: 'ही इमर्जन्सी असू शकते',
    call: '108 ला कॉल करा',
    body: 'कृपया एकटे राहू नका. कोणासोबत तरी हॉस्पिटलमध्ये या — इमर्जन्सी विंगमध्ये खबर दिली आहे, डॉक्टर तिथे हजर असतील.',
    back: 'मागे जा',
  },
  'bn-IN': {
    title: 'এটি জরুরি অবস্থা হতে পারে',
    call: '১০৮ নম্বরে কল করুন',
    body: 'একা থাকবেন না। কারো সাথে হাসপাতালে যান — ইমার্জেন্সি উইংয়ে খবর দেওয়া হয়েছে, ডাক্তার প্রস্তুত থাকবেন।',
    back: 'ফিরে যান',
  },
  'ta-IN': {
    title: 'இது அவசர நிலையாக இருக்கலாம்',
    call: '108-க்கு அழைக்கவும்',
    body: 'தனியாக இருக்க வேண்டாம். யாருடனாவது மருத்துவமனைக்குச் செல்லுங்கள் — அவசர சிகிச்சைப் பிரிவுக்குத் தெரிவிக்கப்பட்டுள்ளது.',
    back: 'பின் செல்லவும்',
  },
  'te-IN': {
    title: 'ఇది అత్యవసర పరిస్థితి కావచ్చు',
    call: '108కి కాల్ చేయండి',
    body: 'ఒంటరిగా ఉండకండి. ఎవరితోనైనా ఆసుపత్రికి వెళ్ళండి — ఎమర్జెన్సీ వింగ్‌కు సమాచారం అందించబడింది.',
    back: 'వెనక్కి వెళ్ళండి',
  },
  'kn-IN': {
    title: 'ಇದು ತುರ್ತು ಪರಿಸ್ಥಿತಿಯಾಗಿರಬಹುದು',
    call: '108ಕ್ಕೆ ಕರೆ ಮಾಡಿ',
    body: 'ಒಬ್ಬರೇ ಇರಬೇಡಿ. ಯಾರೊಂದಿಗಾದರೂ ಆಸ್ಪತ್ರೆಗೆ ಹೋಗಿ — ಎಮರ್ಜೆನ್ಸಿ ವಿಂಗ್‌ಗೆ ಮಾಹಿತಿ ನೀಡಲಾಗಿದೆ.',
    back: 'ಹಿಂದೆ ಹೋಗಿ',
  },
  'ml-IN': {
    title: 'ഇതൊരു അടിയന്തരാവസ്ഥയാകാം',
    call: '108-ൽ വിളിക്കുക',
    body: 'ഒറ്റയ്ക്ക് ഇരിക്കരുത്. ആരുടെയെങ്കിലും കൂടെ ആശുപത്രിയിൽ പോകൂ — എമർജൻസി വിംഗിൽ അറിയിച്ചിട്ടുണ്ട്.',
    back: 'തിരികെ പോവുക',
  },
  'gu-IN': {
    title: 'આ ઇમરજન્સી હોઈ શકે છે',
    call: '108 પર કૉલ કરો',
    body: 'એકલા ન રહો. કોઈની સાથે હોસ્પિટલ જાઓ — ઇમરજન્સી વિંગમાં જાણ કરી દેવામાં આવી છે.',
    back: 'પાછા જાઓ',
  },
  'pa-IN': {
    title: 'ਇਹ ਐਮਰਜੈਂਸੀ ਹੋ ਸਕਦੀ ਹੈ',
    call: '108 ਤੇ ਕਾਲ ਕਰੋ',
    body: 'ਇਕੱਲੇ ਨਾ ਰਹੋ। ਕਿਸੇ ਦੇ ਨਾਲ ਹਸਪਤਾਲ ਜਾਓ — ਐਮਰਜੈਂਸੀ ਵਿੰਗ ਨੂੰ ਸੂਚਿਤ ਕਰ ਦਿੱਤਾ ਗਿਆ ਹੈ।',
    back: 'ਵਾਪਸ ਜਾਓ',
  },
  'od-IN': {
    title: 'ଏହା ଜରୁରୀକାଳୀନ ପରିସ୍ଥିତି ହୋଇପାରେ',
    call: '108 କୁ କଲ୍ କରନ୍ତୁ',
    body: 'ଏକା ରୁହନ୍ତୁ ନାହିଁ। କାହା ସହିତ ହସ୍ପିଟାଲକୁ ଯାଆନ୍ତୁ — ଇମର୍ଜେନ୍ସି ୱିଙ୍ଗକୁ ଖବର ଦିଆଯାଇଛି।',
    back: 'ପଛକୁ ଯାଆନ୍ତୁ',
  },
  'en-IN': {
    title: 'This may be an emergency',
    call: 'Call 108',
    body: 'Do not stay alone. Go to the hospital with someone—the Emergency Wing has been informed and a doctor will be ready.',
    back: 'Go Back',
  },
}

export default function EmergencyScreen({ onReset, lang = 'hi-IN', message = '' }) {
  const copy = EMERGENCY_COPY[lang] || EMERGENCY_COPY['hi-IN']

  return (
    <div
      className="emergency-screen"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="emergency-title"
    >
      <div className="emergency-screen__stop" aria-hidden="true">
        <div className="emergency-screen__stop-sq" />
      </div>

      <h1 id="emergency-title" className="emergency-screen__title">
        {copy.title}
      </h1>

      <a
        href="tel:108"
        style={{
          color: '#FFFFFF',
          textDecoration: 'none',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
        }}
      >
        <div className="emergency-screen__108">108</div>
        <div className="emergency-screen__call">{copy.call}</div>
      </a>

      <p
        style={{
          fontSize: '18px',
          lineHeight: 1.5,
          maxWidth: '340px',
          opacity: 0.95,
          marginBottom: '28px',
        }}
      >
        {message || copy.body}
      </p>

      {onReset && (
        <button
          type="button"
          onClick={onReset}
          style={{
            background: '#FFFFFF',
            color: '#B8201E',
            border: 'none',
            borderRadius: '9999px',
            padding: '12px 26px',
            fontSize: '18px',
            fontWeight: 800,
            cursor: 'pointer',
          }}
        >
          {copy.back}
        </button>
      )}
    </div>
  )
}
