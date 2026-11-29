"""
services/symptom_mapper.py
--------------------------
Maps patient voice transcripts (Hindi, Marathi, Hinglish, or English)
to hospital OPD departments using exact + fuzzy matching (rapidfuzz),
and detects emergency red-flag symptoms immediately.
"""

import re
from rapidfuzz import fuzz

# ------------------------------------------------------------------
# Emergency keywords — if ANY match, stop booking immediately
# ------------------------------------------------------------------
EMERGENCY_PHRASES = [
    "saans nahi",
    "sans nahi",
    "saans lene mein",
    "shwas",
    "behosh",
    "beshuddh",
    "unconscious",
    "chest pain",
    "seene mein dard",
    "chhati mein dard",
    "chhatit dukhat",
    "heart attack",
    "khoon",
    "bleeding",
    "rakt",
    "raktasrav",
    "dam lagat",
    "chakkar yeun padla",
    "haadsa",
    "accident",
    "mirgi",
    "daura",
    "fit",
    "poison",
    "zeher",
    "श्वास",
    "दम लागत",
    "बेशुद्ध",
    "छातीत दुखत",
    "सीने में दर्द",
    "सांस नहीं",
    "खून",
    "रक्तस्त्राव",
]

# ------------------------------------------------------------------
# Child indicators — used to boost Paediatrics when paired with
# general symptoms like fever/cough (e.g., "bachche ko bukhaar hai")
# ------------------------------------------------------------------
CHILD_KEYWORDS = [
    "bachcha", "bacha", "bachche", "bache", "bachchon",
    "child", "kid", "baby", "infant", "beta", "beti",
    "mulga", "mulgi", "porga", "porgi", "baal", "balak", "chhota", "chhoti",
    "बच्चा", "बच्चे", "बच्चों", "मुलगा", "मुलगी", "पोरगा", "पोरगी", "बाळ",
]

# ------------------------------------------------------------------
# Department symptom synonym table
# ------------------------------------------------------------------
DEPARTMENT_KEYWORDS: dict[str, list[str]] = {
    "Paediatrics": [
        "bachcha", "bachche", "child", "baby", "baal", "mulga", "mulgi",
        "teeka", "vaccination", "polio", "doodh", "बच्चे", "बाळ",
    ],
    "General Medicine": [
        "bukhaar", "bukhar", "jwar", "taap", "tap", "fever", "khansi", "khasi", "thasi", "khokla", "cough",
        "sardi", "surdi", "zukam", "padse", "cold", "pet dard", "pet", "potat dukhat", "pot dukhne", "stomach",
        "dast", "jhulab", "loose motion", "ulti", "vomit", "bp", "blood pressure", "sugar", "diabetes",
        "madhumeh", "weakness", "kamzori", "chakkar", "dizziness", "sir dard", "dokedukhi", "headache",
        "dard", "pain", "thakan", "body ache", "badan dard", "anga garam",
        "बुखार", "ताप", "खांसी", "खोकला", "पडसे", "सर्दी", "पेट दर्द", "दस्त", "जुलाब", "उल्टी",
        "चक्कर", "सिर दर्द", "कमजोरी", "पोट दुखणे", "पोटात दुखत", "डोकेदुखी",
    ],
    "Dental": [
        "daant", "dant", "tooth", "teeth", "masuda", "masude", "gum", "gums",
        "jabda", "jaw", "cavity", "keeda", "दांत", "दाँत", "मसूड़े", "दाताचे", "दात",
    ],
    "Eye": [
        "aankh", "ankh", "aankhein", "ankhen", "dole", "dola", "eye", "eyes",
        "vision", "nazar", "dhundla", "blur", "laal aankh", "paani",
        "आँख", "आंख", "नजर", "डोळे", "डोळा", "दृष्टी",
    ],
    "Gynaecology": [
        "garbhavastha", "garbh", "pregnant", "pregnancy", "mahila", "aurat",
        "period", "periods", "maasik", "mahavari", "delivery", "prasav",
        "pet mein bachcha", "stri", "baalantpan", "गर्भावस्था", "गर्भ",
        "महिला", "मासिक", "बाळंतपण",
    ],
    "Orthopaedics": [
        "haddi", "haad", "bone", "bones", "joint", "joints", "ghutna", "ghutne",
        "knee", "kamar", "back pain", "kandha", "shoulder", "pair", "haath",
        "fracture", "moch", "sprain", "soojan", "swelling", "sandhe",
        "हड्डी", "घुटना", "कमर", "मोच", "हाड", "सांधे", "गुडघा",
    ],
}


def _normalize(text: str) -> str:
    """Lowercase and strip punctuation while preserving Devanagari characters."""
    text = text.lower().strip()
    return re.sub(r"[^\w\s\u0900-\u097F]", " ", text)


def check_emergency(transcript: str) -> dict:
    """Return emergency status if any red-flag phrase matches."""
    norm = _normalize(transcript)
    for phrase in EMERGENCY_PHRASES:
        if phrase in norm:
            return {"is_emergency": True, "matched": phrase}
        if len(phrase) >= 5 and fuzz.partial_ratio(phrase, norm) >= 85:
            return {"is_emergency": True, "matched": phrase}
    return {"is_emergency": False, "matched": None}


def map_symptoms_to_department(transcript: str) -> dict:
    """
    Analyze transcript and return:
    {
        "emergency": bool,
        "emergency_keyword": str | None,
        "department": str | None,
        "matched_keywords": list[str],
        "fallback_to_general": bool
    }
    """
    if not transcript or not transcript.strip():
        return {
            "emergency": False,
            "emergency_keyword": None,
            "department": None,
            "matched_keywords": [],
            "fallback_to_general": False,
        }

    emg = check_emergency(transcript)
    if emg["is_emergency"]:
        return {
            "emergency": True,
            "emergency_keyword": emg["matched"],
            "department": None,
            "matched_keywords": [emg["matched"]],
            "fallback_to_general": False,
        }

    norm = _normalize(transcript)
    tokens = [t for t in norm.split() if len(t) >= 2]

    has_child = any(
        (kw in norm) or any(fuzz.ratio(kw, tok) >= 80 for tok in tokens)
        for kw in CHILD_KEYWORDS
    )

    scores: dict[str, int] = {dept: 0 for dept in DEPARTMENT_KEYWORDS}
    matched_by_dept: dict[str, list[str]] = {dept: [] for dept in DEPARTMENT_KEYWORDS}

    for dept, keywords in DEPARTMENT_KEYWORDS.items():
        for kw in keywords:
            if kw in norm:
                scores[dept] += 3
                matched_by_dept[dept].append(kw)
                continue

            if " " not in kw and len(kw) >= 3:
                for tok in tokens:
                    if fuzz.ratio(kw, tok) >= 78:
                        scores[dept] += 2
                        matched_by_dept[dept].append(f"{tok}~{kw}")
                        break

    # Rule: fever/cough/cold + child -> Paediatrics
    if has_child and scores["General Medicine"] > 0:
        scores["Paediatrics"] += scores["General Medicine"] + 2
        matched_by_dept["Paediatrics"].extend(matched_by_dept["General Medicine"])

    best_dept = max(scores, key=lambda d: scores[d])
    if scores[best_dept] > 0:
        seen = set()
        unique_matches = []
        for m in matched_by_dept[best_dept]:
            if m not in seen:
                seen.add(m)
                unique_matches.append(m)
        return {
            "emergency": False,
            "emergency_keyword": None,
            "department": best_dept,
            "matched_keywords": unique_matches,
            "fallback_to_general": False,
        }

    return {
        "emergency": False,
        "emergency_keyword": None,
        "department": "General Medicine",
        "matched_keywords": [],
        "fallback_to_general": True,
    }


MEDICINE_ADVICE_PHRASES = [
    "goli", "dawai", "dava", "medicine", "tablet", "capsule", "syrup",
    "antibiotic", "painkiller", "kaunsi dawa", "kya khau", "ilaj batao",
    "गोली", "दवाई", "दवा", "औषध", "गोळी",
]

HOSPITAL_INFO_PHRASES = [
    "timing", "timings", "samay", "kab khulta", "kab band", "kitne baje",
    "kab milenge", "doctor kaun", "kaun doctor", "kholi", "kamra",
    "opd time", "hospital time", "वेळ", "किती वाजता", "डॉक्टर कोण", "समय", "कितने बजे",
]

SMALL_TALK_PHRASES = [
    "dhanyawad", "dhanyavad", "thank you", "thanks", "shukriya", "aabhar",
    "namaste", "namaskar", "hello", "hi", "bye", "alvida", "achha", "theek hai",
    "धन्यवाद", "शुक्रिया", "आभार", "नमस्ते", "नमस्कार",
]


def classify_message(transcript: str) -> dict:
    """
    Classify general patient utterances into:
    'EMERGENCY' | 'MEDICINE_ADVICE' | 'HOSPITAL_INFO' | 'SMALL_TALK' | 'SYMPTOM'
    """
    norm = _normalize(transcript)

    emg = check_emergency(transcript)
    if emg["is_emergency"]:
        return {"intent": "EMERGENCY", **map_symptoms_to_department(transcript)}

    if any(p in norm for p in MEDICINE_ADVICE_PHRASES):
        return {
            "intent": "MEDICINE_ADVICE",
            "emergency": False,
            "department": None,
            "matched_keywords": [],
            "fallback_to_general": False,
        }

    if any(p in norm for p in HOSPITAL_INFO_PHRASES):
        return {
            "intent": "HOSPITAL_INFO",
            "emergency": False,
            "department": None,
            "matched_keywords": [],
            "fallback_to_general": False,
        }

    triage = map_symptoms_to_department(transcript)
    if not triage["fallback_to_general"]:
        return {"intent": "SYMPTOM", **triage}

    if any(p in norm for p in SMALL_TALK_PHRASES):
        return {
            "intent": "SMALL_TALK",
            "emergency": False,
            "department": None,
            "matched_keywords": [],
            "fallback_to_general": False,
        }

    return {"intent": "SYMPTOM", **triage}
