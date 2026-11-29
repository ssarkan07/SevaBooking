/**
 * data/symptomMap.js
 * ------------------
 * Client-side language templates (Hindi, Marathi, English),
 * department display metadata, and lightweight parsers for
 * yes/no confirmation, day selection, name+age extraction,
 * and queue-status intent detection.
 */

export const DEPARTMENTS = [
  {
    id: 'Paediatrics',
    icon: '🧒',
    hi: 'बच्चों के डॉक्टर',
    mr: 'बालरोग विभाग',
    en: 'Paediatrics',
    room: 5,
  },
  {
    id: 'General Medicine',
    icon: '💊',
    hi: 'सामान्य दवाई',
    mr: 'सर्वसाधारण विभाग',
    en: 'General Medicine',
    room: 1,
  },
  {
    id: 'Dental',
    icon: '🦷',
    hi: 'दाँत के डॉक्टर',
    mr: 'दंत विभाग',
    en: 'Dental',
    room: 3,
  },
  {
    id: 'Eye',
    icon: '👁️',
    hi: 'आँख के डॉक्टर',
    mr: 'नेत्र विभाग',
    en: 'Eye',
    room: 7,
  },
  {
    id: 'Gynaecology',
    icon: '🤱',
    hi: 'महिला डॉक्टर',
    mr: 'स्त्रीरोग विभाग',
    en: 'Gynaecology',
    room: 9,
  },
  {
    id: 'Orthopaedics',
    icon: '🦴',
    hi: 'हड्डी के डॉक्टर',
    mr: 'अस्थिरोग विभाग',
    en: 'Orthopaedics',
    room: 11,
  },
]

export const SCRIPTS = {
  'hi-IN': {
    greeting: 'Namaste. Aapko kya takleef hai? Mic dabaakar bolein.',
    confirmDept: (deptSpoken) =>
      `Aapko ${deptSpoken} ke paas jaana hai. Agar aapko appointment book karni hai to Haan bolein.`,
    fallbackGeneral:
      'Main poori tarah samajh nahi paaya. Kya aapko General Medicine ki appointment book karni hai? Haan ya nahi bolein.',
    declineHelp: 'Theek hai, main aapki aur kya sahayata kar sakta hoon?',
    askNameAge: 'Aapka naam aur umar bataiye.',
    confirmNameAge: (name, age) =>
      `Aapka naam ${name} aur umar ${age} saal hai. Sahi hai? Haan ya nahi bolein.`,
    askDay:
      'Theek hai, niyukti yaani appointment kab book karvani hai? Aaj, kal, ya parso?',
    bookingSuccess: ({ deptSpoken, dayLabel, time, room, doctor, token }) =>
      `${deptSpoken} OPD, ${dayLabel} subah ${time}, kamra number ${room} mein ${doctor} se milenge, aur aapka token number ${token} hai. Yaad rakhein aur time par aa jayein.`,
    tokenNumber: (token) => `Aapka token number ${token} hai.`,
    queueStatus: ({ current, eta }) =>
      `Abhi token ${current} chal raha hai. Aapka number lagbhag ${eta} minute mein aayega.`,
    noiseRetry: 'Awaaz saaf nahi aayi, kripya dobara bolein.',
    silenceReprompt: 'Kya aap sun rahe hain? Mic dabaakar apni baat bolein.',
    fallbackIcons: 'Kripya neeche diye gaye button se apna vibhag chunein.',
    emergency:
      'Yeh emergency ho sakti hai. Seedha Emergency wing mein jaiye!',
    dayLabels: { today: 'aaj', tomorrow: 'kal', day_after: 'parso' },
  },
  'mr-IN': {
    greeting: 'Namaskaar. Tumhala kaay tras ahe? Mic dabun sanga.',
    confirmDept: (deptSpoken) =>
      `Tumhala ${deptSpoken} madhe jaave lagel. Appointment book karaychi asel tar Hoy mhna.`,
    fallbackGeneral:
      'Mala neeta samajle nahi. Sarvasadharan vibhaagat appointment book karaychi ka? Hoy ki nahi sanga.',
    declineHelp: 'Theek ahe, mi tumchi ajun kaay madat karu shakto?',
    askNameAge: 'Tumche naav ani vay sanga.',
    confirmNameAge: (name, age) =>
      `Tumche naav ${name} ani vay ${age} varsha ahe. Barobar ahe ka? Hoy ki nahi sanga.`,
    askDay: 'Theek ahe, appointment kadhi book karaychi? Aaj, udya, ki parva?',
    bookingSuccess: ({ deptSpoken, dayLabel, time, room, doctor, token }) =>
      `${deptSpoken} OPD, ${dayLabel} sakali ${time}, kholi number ${room} madhe ${doctor} bhetatil, ani tumcha token number ${token} ahe. Veler ya.`,
    tokenNumber: (token) => `Tumcha token number ${token} ahe.`,
    queueStatus: ({ current, eta }) =>
      `Aata token ${current} chalu ahe. Tumcha number sumare ${eta} minitant yeil.`,
    noiseRetry: 'Awaaz spasht aala nahi, krupaya punha sanga.',
    silenceReprompt: 'Tumhi aikat aahat ka? Mic dabun bola.',
    fallbackIcons: 'Krupaya khalil chitra dabun vibhaag nivda.',
    emergency:
      'Hi emergency asu shakte. Thhet Emergency wing madhe ja!',
    dayLabels: { today: 'aaj', tomorrow: 'udya', day_after: 'parva' },
  },
  'en-IN': {
    greeting: 'Hello. What problem are you facing? Tap the mic and speak.',
    confirmDept: (deptSpoken) =>
      `You need to visit ${deptSpoken}. If you want to book an appointment, say Yes.`,
    fallbackGeneral:
      'I could not match a specific department. Should I book General Medicine? Say yes or no.',
    declineHelp: 'Okay, how else can I help you?',
    askNameAge: 'Please tell me your name and age.',
    confirmNameAge: (name, age) =>
      `Your name is ${name} and age is ${age} years. Is that correct? Say yes or no.`,
    askDay: 'Okay, when would you like the appointment? Today, tomorrow, or day after?',
    bookingSuccess: ({ deptSpoken, dayLabel, time, room, doctor, token }) =>
      `${deptSpoken} OPD, ${dayLabel} at ${time}, in room number ${room} you will meet ${doctor}, and your token number is ${token}. Please arrive on time.`,
    tokenNumber: (token) => `Your token number is ${token}.`,
    queueStatus: ({ current, eta }) =>
      `Currently token ${current} is running. Your turn will come in about ${eta} minutes.`,
    noiseRetry: 'Audio was not clear. Please speak again.',
    silenceReprompt: 'Are you there? Please tap the mic and speak.',
    fallbackIcons: 'Please tap a department icon below to continue.',
    emergency:
      'This could be an emergency. Please go straight to the Emergency wing!',
    dayLabels: { today: 'today', tomorrow: 'tomorrow', day_after: 'day after tomorrow' },
  },
}

export function getScripts(langCode) {
  return SCRIPTS[langCode] || SCRIPTS['hi-IN']
}

/** Parse yes / no in Hindi, Marathi, Hinglish, or English */
export function parseYesNo(transcript) {
  const t = (transcript || '').toLowerCase()
  const yesWords = [
    'haan', 'han', 'ha', 'haanjee', 'hoy', 'ho', 'hoji', 'yes', 'yeah', 'yep',
    'barobar', 'sahi', 'theek', 'thik', 'chalega', 'chalta', 'ok',
    'हाँ', 'हा', 'होय', 'हो', 'बरोबर', 'सही', 'ठीक',
  ]
  const noWords = [
    'nahi', 'nahin', 'na', 'naa', 'nako', 'no', 'nope', 'galat', 'chook',
    'नहीं', 'नाही', 'ना', 'नको', 'गलत',
  ]

  if (noWords.some((w) => new RegExp(`(^|\\s)${w}(\\s|$)`, 'i').test(t) || t.includes(w))) {
    return 'no'
  }
  if (yesWords.some((w) => new RegExp(`(^|\\s)${w}(\\s|$)`, 'i').test(t) || t.includes(w))) {
    return 'yes'
  }
  return null
}

/** Parse day choice: 'today' | 'tomorrow' | 'day_after' */
export function parseDay(transcript) {
  const t = (transcript || '').toLowerCase()
  if (/(parso|parva|day after|परसों|परवा)/.test(t)) return 'day_after'
  if (/(kal|udya|tomorrow|कल|उद्या)/.test(t)) return 'tomorrow'
  if (/(aaj|today|आज)/.test(t)) return 'today'
  return null
}

/** Detect if user is asking for their token number specifically */
export function isTokenNumberQuery(transcript) {
  const t = (transcript || '').toLowerCase()
  return /(token number kya|mera token number|mere token number|my token number|token number batao|टोकन नंबर क्या|माझा टोकन नंबर)/.test(
    t
  )
}

/** Detect if user is asking for live queue status */
export function isQueueQuery(transcript) {
  const t = (transcript || '').toLowerCase()
  return /(token|number|kab|kitna|time|wait|der|queue|line|aayega|yeil|कब|कितना|टोकन)/.test(t)
}

const NUMBER_WORDS = {
  ek: 1, one: 1, एक: 1,
  do: 2, don: 2, two: 2, दो: 2, दोन: 2,
  teen: 3, tin: 3, three: 3, तीन: 3,
  chaar: 4, char: 4, four: 4, चार: 4,
  paanch: 5, panch: 5, five: 5, पांच: 5, पाच: 5,
  chhah: 6, che: 6, saha: 6, six: 6, छह: 6, सहा: 6,
  saat: 7, sat: 7, seven: 7, सात: 7,
  aath: 8, ath: 8, eight: 8, आठ: 8,
  nau: 9, nav: 9, nine: 9, नौ: 9, नऊ: 9,
  das: 10, daha: 10, ten: 10, दस: 10, दहा: 10,
  gyarah: 11, akra: 11, eleven: 11,
  barah: 12, bara: 12, twelve: 12,
  pandrah: 15, pandhra: 15, fifteen: 15,
  bees: 20, vis: 20, twenty: 20, बीस: 20, वीस: 20,
  pachis: 25, panchvis: 25,
  tees: 30, tis: 30, thirty: 30, तीस: 30,
  chaalis: 40, chalis: 40, forty: 40, चालीस: 40, चाळीस: 40,
  pachaas: 50, pannas: 50, fifty: 50, पचास: 50, पन्नास: 50,
  saath: 60, sath: 60, sixty: 60, साठ: 60,
  sattar: 70, seventy: 70, सत्तर: 70,
  assi: 80, aishi: 80, eighty: 80, अस्सी: 80,
}

/** Extract { name, age } from e.g. "Aarav, paanch saal" or "Ramesh 55" */
export function parseNameAndAge(transcript) {
  const clean = (transcript || '').trim()
  if (!clean) return { name: '', age: '' }

  let age = ''
  const digitMatch = clean.match(/\b(\d{1,3})\b/)
  if (digitMatch) {
    age = digitMatch[1]
  } else {
    const tokens = clean.toLowerCase().split(/[\s,।]+/)
    for (const tok of tokens) {
      if (NUMBER_WORDS[tok] !== undefined) {
        age = String(NUMBER_WORDS[tok])
        break
      }
    }
  }

  // Strip age words, numbers, and filler words to isolate the name
  let namePart = clean
    .replace(/\b\d{1,3}\b/g, ' ')
    .replace(/\b(saal|sal|varsh|varsha|years|year|yrs|umar|age|mera|naam|name|hai|ahe|my|is|ka|ki)\b/gi, ' ')
    .replace(/(साल|वर्ष|उम्र|मेरा|नाम|है|आहे|माझे|नाव)/g, ' ')

  for (const word of Object.keys(NUMBER_WORDS)) {
    namePart = namePart.replace(new RegExp(`(^|\\s)${word}(\\s|$)`, 'gi'), ' ')
  }

  const name = namePart.replace(/[,।.]+/g, ' ').replace(/\s+/g, ' ').trim()
  return {
    name: name || clean.split(/[\s,]+/)[0] || 'Patient',
    age: age || '30',
  }
}
