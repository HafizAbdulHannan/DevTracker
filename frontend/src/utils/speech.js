const VOICE_PREF_KEY = 'devtracker_preferred_voice';

let activePlaybackId = 0;
let activePauseTimer = null;
let activeUtterance = null;
let cachedVoices = [];
const voiceListeners = new Set();

function readVoices() {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
  const list = window.speechSynthesis.getVoices() || [];
  if (list.length > 0) {
    cachedVoices = list;
  }
  return cachedVoices;
}

if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  readVoices();
  window.speechSynthesis.onvoiceschanged = () => {
    const next = readVoices();
    voiceListeners.forEach((cb) => cb(next));
  };
}

export function subscribeVoices(cb) {
  voiceListeners.add(cb);
  return () => voiceListeners.delete(cb);
}

export function getAvailableVoices() {
  return readVoices();
}

export function getSavedVoiceName() {
  try {
    return window.localStorage.getItem(VOICE_PREF_KEY) || 'auto';
  } catch {
    return 'auto';
  }
}

export function setSavedVoiceName(name) {
  try {
    if (!name || name === 'auto') window.localStorage.removeItem(VOICE_PREF_KEY);
    else window.localStorage.setItem(VOICE_PREF_KEY, name);
  } catch {
    // ignore storage errors
  }
}

export function isSpeechSynthesisSupported() {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function isSpeechRecognitionSupported() {
  return (
    typeof window !== 'undefined' &&
    Boolean(window.SpeechRecognition || window.webkitSpeechRecognition)
  );
}

export function stopSpeaking() {
  activePlaybackId += 1;
  activeUtterance = null;
  if (activePauseTimer !== null) {
    window.clearTimeout(activePauseTimer);
    activePauseTimer = null;
  }
  if (!isSpeechSynthesisSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // ignore cancel errors
  }
}

function isLegacyRoboticVoice(name = '') {
  return /Microsoft (David|Zira|Mark|George|Hazel|Susan)|eSpeak/i.test(name);
}

function scoreVoice(voice, language) {
  const name = String(voice.name || '');
  const lang = String(voice.lang || '');
  let score = 0;

  // Strongly prefer modern Neural / Natural / Google voices over old robotic SAPI voices
  if (/Natural|Neural|Online/i.test(name)) score += 90;
  else if (/Google/i.test(name)) score += 75;
  else if (isLegacyRoboticVoice(name)) score -= 40;
  else score += 10;

  // Multilingual Neural voices excel at BOTH Urdu/Hindi AND English seamlessly
  if (/Multilingual/i.test(name)) score += 45;

  if (language === 'ur') {
    if (/^ur/i.test(lang)) score += 100;
    else if (/^hi/i.test(lang)) score += 80;
    else if (/en-(IN|PK)/i.test(lang)) score += 40;
  } else if (language === 'mix') {
    // Best bilingual voices for Urdu + English in Chrome & Edge:
    // 1) Native Urdu Neural (Edge: Uzma / Asad) -> speaks Urdu script + English cleanly
    // 2) Google हिन्दी / Swara / Madhur (Chrome & Edge) -> speaks Hindustani + English cleanly in ONE voice!
    // 3) South Asian English Neural (Neerja / Prabhat)
    if (/^ur/i.test(lang)) score += 110;
    else if (/^hi/i.test(lang)) score += 95;
    else if (/en-(IN|PK)/i.test(lang)) score += 55;
    else if (/^en-GB/i.test(lang)) score += 25;
    else if (/^en-US/i.test(lang)) score += 20;
    else score -= 60;
  } else {
    // Pure English mode: clear Neural/Google English voices (or bilingual Google हिन्दी / en-IN if preferred)
    if (/^en-US/i.test(lang)) score += 70;
    else if (/^en-GB/i.test(lang)) score += 68;
    else if (/en-(IN|PK|AU)/i.test(lang)) score += 55;
    else if (/^en/i.test(lang)) score += 40;
    else score -= 80;

    if (/Andrew|Ava|Aria|Jenny|Guy|Sonia|Ryan|Google UK English Male|Google US English/i.test(name)) {
      score += 25;
    }
  }

  return score;
}

export function getRecommendedBilingualVoices() {
  const voices = readVoices();
  return voices
    .filter((v) => /^(ur|hi|en)/i.test(v.lang || '') || /Multilingual/i.test(v.name || ''))
    .slice()
    .sort((a, b) => scoreVoice(b, 'mix') - scoreVoice(a, 'mix'));
}

export function getVoiceShortName(voice) {
  if (!voice?.name) return 'System Voice';
  return voice.name
    .replace(/^Microsoft\s+/i, '')
    .replace(/\s+Online\s+\(Natural\)/i, ' Neural')
    .replace(/\s+-\s+.*$/, '')
    .trim();
}

export function resolveVoice(language = 'mix', preferredName = '') {
  const voices = readVoices();
  if (voices.length === 0) return null;

  const chosenPref = preferredName || getSavedVoiceName();
  if (chosenPref && chosenPref !== 'auto') {
    const manual = voices.find((v) => v.name === chosenPref);
    if (manual) return manual;
  }

  let best = voices[0];
  let bestScore = -999;
  for (const v of voices) {
    const s = scoreVoice(v, language);
    if (s > bestScore) {
      bestScore = s;
      best = v;
    }
  }
  return best;
}

/**
 * Selects the exact script matching the chosen voice so pronunciation is native:
 * - Urdu voice (ur-*) -> authentic Urdu script + English words
 * - Hindi/Hindustani voice (hi-*) -> Devanagari Hindustani + English words
 * - English / Multilingual voice -> clean English / Roman text
 */
function pickScriptForVoice(textOrSpeech, voice, language) {
  if (typeof textOrSpeech === 'string') return textOrSpeech;
  if (!textOrSpeech || typeof textOrSpeech !== 'object') return '';

  const vLang = String(voice?.lang || '').toLowerCase();
  const vName = String(voice?.name || '');
  if (language !== 'en') {
    if (vLang.startsWith('ur') && textOrSpeech.ur) return textOrSpeech.ur;
    if (vLang.startsWith('hi') && textOrSpeech.hi) return textOrSpeech.hi;
    if (/Multilingual/i.test(vName)) {
      if (textOrSpeech.hi) return textOrSpeech.hi;
      if (textOrSpeech.ur) return textOrSpeech.ur;
    }
  }
  return textOrSpeech.text || textOrSpeech.en || textOrSpeech.hi || textOrSpeech.ur || '';
}

/**
 * Splits ONLY on complete sentence boundaries so the voice flows naturally
 * with zero mid-sentence stutter, adding clean human breath pauses between sentences.
 */
function splitIntoSentences(rawText, mode) {
  const cleaned = String(rawText || '')
    .replace(/\*\*/g, '')
    .replace(/[`#_•]/g, '')
    .replace(/\r\n/g, '\n')
    .replace(/[—–]+/g, ', ')
    .trim();

  if (!cleaned) return [];

  const basePause =
    mode === 'support' || mode === 'wisdom' ? 380 : mode === 'guide' ? 320 : 270;

  const paragraphs = cleaned
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);

  const sentences = [];

  paragraphs.forEach((para, pIdx) => {
    // Split on English (. ! ?), Hindi danda (।), and Urdu full stop (۔) / question mark (؟)
    const regex = /[^.!?।۔؟]+[.!?।۔؟]*/g;
    const parts = para.match(regex) || [para];

    parts.forEach((raw, sIdx) => {
      const s = raw.trim();
      if (!s) return;
      const isEndPara = sIdx === parts.length - 1 && pIdx < paragraphs.length - 1;
      const isQuestion = /[?؟]$/.test(s);
      const isExclaim = /!$/.test(s);
      const pauseAfterMs = isEndPara
        ? basePause + 180
        : isQuestion
        ? basePause + 90
        : isExclaim
        ? basePause + 40
        : basePause;

      sentences.push({ text: s, pauseAfterMs });
    });
  });

  if (sentences.length > 0) {
    sentences[sentences.length - 1].pauseAfterMs = 0;
  }

  return sentences;
}

function getCleanRateForMode(mode) {
  // Keep rate subtle and pitch strictly 1.0 so audio stays warm, natural, and distortion-free
  switch (mode) {
    case 'support':
    case 'wisdom':
      return 0.93;
    case 'guide':
      return 0.97;
    case 'roast':
      return 1.02;
    case 'motivate':
      return 1.01;
    case 'tareef':
      return 0.99;
    default:
      return 0.98;
  }
}

export function speakText(
  textOrSpeech,
  { mode = 'auto', language = 'mix', voiceName = '', onEnd, onError } = {}
) {
  if (!isSpeechSynthesisSupported() || !textOrSpeech) {
    if (onEnd) onEnd();
    return false;
  }

  const wasBusy =
    window.speechSynthesis.speaking ||
    window.speechSynthesis.pending ||
    window.speechSynthesis.paused;

  stopSpeaking();
  const playbackId = activePlaybackId;

  const voice = resolveVoice(language, voiceName);
  const script = pickScriptForVoice(textOrSpeech, voice, language);
  const sentences = splitIntoSentences(script, mode);

  if (sentences.length === 0) {
    if (onEnd) onEnd();
    return false;
  }

  const rate = getCleanRateForMode(mode);

  const speakAt = (idx) => {
    if (playbackId !== activePlaybackId) return;
    if (idx >= sentences.length) {
      activeUtterance = null;
      if (onEnd) onEnd();
      return;
    }

    const item = sentences[idx];
    const utterance = new SpeechSynthesisUtterance(item.text);
    activeUtterance = utterance;

    if (voice) {
      utterance.voice = voice;
      utterance.lang = voice.lang;
    } else {
      utterance.lang = language === 'en' ? 'en-US' : 'hi-IN';
    }

    // Keep pitch cleanly at 1.0 to avoid robotic Web Speech pitch-shifter distortion
    utterance.rate = rate;
    utterance.pitch = 1.0;
    utterance.volume = 1.0;

    utterance.onend = () => {
      if (playbackId !== activePlaybackId) return;
      activeUtterance = null;
      if (item.pauseAfterMs > 0 && idx < sentences.length - 1) {
        activePauseTimer = window.setTimeout(() => {
          activePauseTimer = null;
          speakAt(idx + 1);
        }, item.pauseAfterMs);
      } else {
        speakAt(idx + 1);
      }
    };

    utterance.onerror = () => {
      if (playbackId !== activePlaybackId) return;
      activeUtterance = null;
      if (onError) onError();
      else if (onEnd) onEnd();
    };

    try {
      window.speechSynthesis.resume();
    } catch {
      // ignore resume errors
    }
    window.speechSynthesis.speak(utterance);
  };

  // Small settle delay when cancelling an active Chrome utterance prevents dropped audio
  if (wasBusy) {
    activePauseTimer = window.setTimeout(() => {
      activePauseTimer = null;
      speakAt(0);
    }, 45);
  } else {
    speakAt(0);
  }
  return true;
}
