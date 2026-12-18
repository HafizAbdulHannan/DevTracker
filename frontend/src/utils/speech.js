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
  if (!isSpeechSynthesisSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // ignore cancel errors
  }
}

function pickPreferredVoice(language = 'mix') {
  if (!isSpeechSynthesisSupported()) return null;
  const voices = window.speechSynthesis.getVoices() || [];
  if (voices.length === 0) return null;

  if (language === 'ur') {
    return (
      voices.find((v) => /^ur/i.test(v.lang)) ||
      voices.find((v) => /^hi/i.test(v.lang)) ||
      voices.find((v) => /en-IN|en-PK/i.test(v.lang)) ||
      voices[0]
    );
  }

  if (language === 'mix') {
    return (
      voices.find((v) => /en-IN|en-PK/i.test(v.lang)) ||
      voices.find((v) => /^ur|^hi/i.test(v.lang)) ||
      voices.find((v) => /Google UK English Male|Google US English|Microsoft Ravi|Microsoft Heera|Microsoft David/i.test(v.name)) ||
      voices.find((v) => /^en/i.test(v.lang)) ||
      voices[0]
    );
  }

  return (
    voices.find((v) => /Google US English|Google UK English|Microsoft Aria|Microsoft Guy|Microsoft David/i.test(v.name)) ||
    voices.find((v) => /^en/i.test(v.lang)) ||
    voices[0]
  );
}

export function speakText(text, { mode = 'motivate', language = 'mix', onEnd, onError } = {}) {
  if (!isSpeechSynthesisSupported() || !text) {
    if (onEnd) onEnd();
    return false;
  }

  stopSpeaking();

  const cleanText = String(text)
    .replace(/\*\*/g, '')
    .replace(/[`#_•]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleanText) {
    if (onEnd) onEnd();
    return false;
  }

  const utterance = new SpeechSynthesisUtterance(cleanText);
  const voice = pickPreferredVoice(language);
  if (voice) {
    utterance.voice = voice;
    utterance.lang = voice.lang;
  } else {
    utterance.lang = language === 'ur' ? 'ur-PK' : language === 'mix' ? 'en-IN' : 'en-US';
  }

  // Subtle expressive pacing per AI mood
  switch (mode) {
    case 'roast':
      utterance.rate = 1.08;
      utterance.pitch = 0.96;
      break;
    case 'motivate':
      utterance.rate = 1.04;
      utterance.pitch = 1.02;
      break;
    case 'support':
    case 'wisdom':
      utterance.rate = 0.92;
      utterance.pitch = 0.98;
      break;
    case 'tareef':
      utterance.rate = 1.0;
      utterance.pitch = 1.06;
      break;
    default:
      utterance.rate = 0.98;
      utterance.pitch = 1.0;
      break;
  }

  utterance.onend = () => {
    if (onEnd) onEnd();
  };
  utterance.onerror = () => {
    if (onError) onError();
    else if (onEnd) onEnd();
  };

  window.speechSynthesis.speak(utterance);
  return true;
}
