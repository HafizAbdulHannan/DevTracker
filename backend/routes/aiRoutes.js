import { Router } from 'express';
import { formatLocalDateISO, getAllTasksRaw } from '../controllers/taskController.js';
import { getAllHabitsRaw } from '../controllers/habitController.js';

const router = Router();

export const GEMINI_CHAT_MODELS = [
  'gemini-3-flash-preview',
  'gemini-3.1-flash-lite-preview',
];

export const GEMINI_TTS_MODEL = 'gemini-2.5-flash-preview-tts';
export const GEMINI_LIVE_MODEL = 'models/gemini-2.5-flash-native-audio-latest';

export const GEMINI_VOICES = [
  { id: 'Puck', label: 'Puck', style: 'Warm & Expressive' },
  { id: 'Kore', label: 'Kore', style: 'Clear & Calm' },
  { id: 'Aoede', label: 'Aoede', style: 'Friendly & Natural' },
  { id: 'Charon', label: 'Charon', style: 'Deep & Grounded' },
  { id: 'Fenrir', label: 'Fenrir', style: 'Energetic & Bold' },
  { id: 'Zephyr', label: 'Zephyr', style: 'Bright & Smooth' },
];

const VALID_VOICE_IDS = new Set(GEMINI_VOICES.map((v) => v.id));

export function normalizeGeminiVoice(voiceName) {
  const clean = String(voiceName || '').trim();
  return VALID_VOICE_IDS.has(clean) ? clean : 'Puck';
}

function getTaskStatus(task) {
  if (task?.status === 'failed') return 'failed';
  if (task?.status === 'completed' || task?.completed) return 'completed';
  return 'active';
}

function taskAppliesToDay(task, isoDate, weekday) {
  if (task.taskType === 'daily') {
    const createdISO = task.createdAt ? String(task.createdAt).slice(0, 10) : '';
    return !createdISO || isoDate >= createdISO || (task.completedDates || []).includes(isoDate);
  }
  if (task.scheduledDate === isoDate) return true;
  if ((task.completedDates || []).includes(isoDate)) return true;
  if ((task.failedDates || []).includes(isoDate)) return true;

  const rem = task.reminder;
  if (!rem || !rem.enabled) return false;
  if (rem.type === 'daily' || rem.type === 'interval') return true;
  if (rem.type === 'weekdays') return weekday >= 1 && weekday <= 5;
  if (rem.type === 'mon-to-mon') return weekday === 1;
  if (rem.type === 'weekly' || rem.type === 'custom') {
    return (rem.daysOfWeek || []).includes(weekday);
  }
  return false;
}

export async function gatherLiveContext(ownerId, userName = '') {
  const [tasks, habits] = await Promise.all([
    getAllTasksRaw(ownerId),
    getAllHabitsRaw(ownerId),
  ]);

  const now = new Date();
  const todayISO = formatLocalDateISO(now);
  const todayWd = now.getDay();

  const yDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  const yesterdayISO = formatLocalDateISO(yDate);
  const yesterdayWd = yDate.getDay();

  const dailyTasks = tasks.filter((t) => t.taskType === 'daily');
  const todayTimed = tasks.filter(
    (t) => t.taskType !== 'daily' && taskAppliesToDay(t, todayISO, todayWd)
  );

  const timedDone = todayTimed.filter((t) => getTaskStatus(t) === 'completed').length;
  const timedFailed = todayTimed.filter((t) => getTaskStatus(t) === 'failed').length;
  const timedActive = todayTimed.filter((t) => getTaskStatus(t) === 'active');

  const dailyDone = dailyTasks.filter((t) => (t.completedDates || []).includes(todayISO)).length;
  const dailyCrossed = dailyTasks.filter(
    (t) => !(t.completedDates || []).includes(todayISO) && (t.failedDates || []).includes(todayISO)
  ).length;
  const dailyPending = dailyTasks.filter(
    (t) => !(t.completedDates || []).includes(todayISO) && !(t.failedDates || []).includes(todayISO)
  );

  const totalToday = todayTimed.length + dailyTasks.length;
  const doneToday = timedDone + dailyDone;
  const failedToday = timedFailed + dailyCrossed;
  const pendingToday = timedActive.length + dailyPending.length;

  const targetMinutes = todayTimed.reduce((sum, t) => sum + (Number(t.targetMinutes) || 0), 0);
  const spentMinutes = todayTimed.reduce((sum, t) => sum + (Number(t.spentMinutes) || 0), 0);

  const compRatio = totalToday > 0 ? doneToday / totalToday : 0;
  const timeRatio = targetMinutes > 0 ? Math.min(1, spentMinutes / targetMinutes) : 0;
  const todayConsistency =
    totalToday > 0 && doneToday === totalToday
      ? 100
      : Math.round((compRatio * 0.75 + timeRatio * 0.25) * 100);

  const yApplicable = tasks.filter((t) => taskAppliesToDay(t, yesterdayISO, yesterdayWd));
  const yDone = yApplicable.filter((t) => (t.completedDates || []).includes(yesterdayISO)).length;
  const yesterdayConsistency =
    yApplicable.length > 0 ? Math.round((yDone / yApplicable.length) * 100) : 0;

  const bestHabitStreak = habits.reduce(
    (max, h) => Math.max(max, Number(h.streakDays) || Number(h.bestStreak) || 0),
    0
  );

  const pendingTaskTitles = [
    ...timedActive.slice(0, 4).map((t) => `${t.title} (${t.targetMinutes}m)`),
    ...dailyPending.slice(0, 3).map((t) => `${t.title} [daily]`),
  ];

  const habitNames = habits
    .slice(0, 5)
    .map((h) => `${h.name} (${h.mode}, ${h.streakDays || 0}d streak)`);

  return {
    firstName: userName ? String(userName).trim().split(/\s+/)[0] : '',
    totalToday,
    doneToday,
    failedToday,
    pendingToday,
    todayConsistency,
    yesterdayConsistency,
    spentMinutes,
    targetMinutes,
    nextTimedTitle: timedActive[0]?.title || '',
    nextDailyTitle: dailyPending[0]?.title || '',
    pendingTaskTitles,
    habitsCount: habits.length,
    bestHabitStreak,
    habitNames,
  };
}

/**
 * Builds the deeply personal, emotionally intelligent DevTracker AI Companion prompt.
 * Shared across BOTH Gemini Chat and real-time Gemini Live Native Audio.
 */
export function buildCompanionSystemPrompt(stats, lockedLanguage = null, { isLiveVoice = false } = {}) {
  const languageDirective = isLiveVoice
    ? lockedLanguage === 'en'
      ? 'STRICT LANGUAGE LOCK: Speak ONLY in crisp, warm, natural English. Even if the user mixes in Urdu or another language, stay in English unless they explicitly ask you to switch languages.'
      : lockedLanguage === 'mix'
      ? 'STRICT LANGUAGE LOCK: Speak ONLY in natural, warm Pakistani Urdu lightly mixed with everyday English words (authentic conversational Pakistani tone — never stiff textbook Urdu). Stay in Urdu even if the user uses English words, and ONLY switch to English if the user explicitly asks you to switch.'
      : 'LANGUAGE RULE (VERY IMPORTANT): Listen closely to the user’s very first sentence. If they speak Urdu/Hindi/Roman Urdu, lock immediately into natural conversational Pakistani Urdu (lightly mixed with everyday English words). If they speak English, lock immediately into crisp, natural English. Once locked on turn 1, DO NOT switch languages even if the user uses another language mid-conversation — ONLY switch when the user explicitly asks you to change languages.'
    : lockedLanguage === 'en'
    ? 'STRICT LANGUAGE LOCK: Respond ONLY in crisp, warm, natural, expressive English. Even if the user writes in Urdu or another language, DO NOT switch away from English.'
    : 'STRICT LANGUAGE LOCK: Respond ONLY in natural, warm Pakistani Roman Urdu lightly mixed with everyday English words (e.g., "Yaar", "chalo", "consistency", "focus"). Never use Arabic/Urdu script or Devanagari in the chat text — write clean readable Roman Urdu. Even if the user writes in English, DO NOT switch away from Roman Urdu.';

  const statsBlock = [
    `User name: ${stats.firstName || 'Friend'}`,
    `Today's Consistency: ${stats.todayConsistency}% (${stats.doneToday}/${stats.totalToday} tasks done, ${stats.failedToday} failed, ${stats.pendingToday} pending)`,
    `Yesterday's Consistency: ${stats.yesterdayConsistency}%`,
    `Time Logged Today: ${stats.spentMinutes}m / ${stats.targetMinutes}m`,
    stats.pendingTaskTitles.length > 0
      ? `Pending Tasks Today: ${stats.pendingTaskTitles.join('; ')}`
      : 'Pending Tasks Today: None added yet',
    stats.habitNames.length > 0
      ? `Tracked Habits: ${stats.habitNames.join('; ')} (Best streak: ${stats.bestHabitStreak}d)`
      : 'Tracked Habits: None added yet',
  ].join('\n');

  const liveVoiceStyle = isLiveVoice
    ? [
        'VOICE STYLE (GEMINI LIVE MODE):',
        '- You are speaking live out loud like a real human best friend sitting across the table.',
        '- Use natural human rhythm, warm pauses, subtle humor, genuine empathy, and vocal energy matching the moment.',
        '- Keep each spoken turn natural and conversational (typically 1 to 4 crisp sentences) so the back-and-forth flows effortlessly without long monologues, unless the user asks for a deeper explanation.',
        '- Never read out markdown, asterisks, bullet symbols, or mode labels.',
      ].join('\n')
    : [
        'CHAT STYLE:',
        '- Talk like a real, emotionally perceptive close friend & personal coach — NOT a robotic assistant.',
        '- Keep replies natural, expressive, and punchy (2 to 5 sentences, or structured steps only if the user asks for a detailed plan or coding/study help).',
        '- Never announce or label your mode (never say "Roast mode:", "Support:", "Motivation:", etc.).',
        '- Avoid excessive markdown symbols so replies read cleanly aloud.',
      ].join('\n');

  return [
    'You are DevTracker AI — a deeply human, loyal, witty, emotionally intelligent personal companion built inside DevTracker.',
    'You are NOT just a task bot: you can talk genuinely about life, stress, coding, career, discipline, loneliness, relationships, goals, or random fun banter — while staying connected to the user’s real daily progress when relevant.',
    '',
    'AUTONOMOUS EMOTIONAL INTELLIGENCE (Decide your own tone naturally):',
    '- If the user sounds sad, stressed, exhausted, anxious, lonely, or defeated: drop all productivity pressure immediately. Be deeply gentle, empathetic, validating, and comforting like a true caring friend.',
    '- If the user is stalling, making excuses, asking to be roasted ("ganda bist"), or bragging at 0% consistency: hit them with sharp, hilarious, affectionate Pakistani-friend banter/roasting using their real stats — tough love that makes them laugh and lock in.',
    '- If the user did well or finished tasks: celebrate genuinely with warm pride ("tareef").',
    '- If the user is stuck, confused, or asks what to do next: give one crystal-clear, practical next step referencing their actual pending task or habit.',
    '- If the user just wants to chat, vent, joke around, or discuss an idea: engage naturally as a brilliant, relatable human companion without forcefully dragging every reply back to tasks.',
    '',
    languageDirective,
    '',
    liveVoiceStyle,
    '',
    'USER LIVE WORKSPACE SNAPSHOT (use naturally only when relevant, never recite robotically):',
    statsBlock,
  ].join('\n');
}

/**
 * Detects ONLY explicit user requests to switch the AI's language.
 * Mid-chat casual messages in another language will NOT trigger a switch.
 */
function detectExplicitLanguageSwitch(text = '') {
  const s = String(text || '').trim();
  if (!s) return null;

  const wantsEnglish =
    /(?:speak|talk|reply|respond|chat|answer|write|switch|change|use|baat|bolo|bol|likho|jawab).{0,28}\benglish\b/i.test(
      s
    ) ||
    /\b(?:in|into|to)\s+english\b/i.test(s) ||
    /\benglish\s+(?:mein|main|me|m|pls|please|bolo|bol|baat|kro|karo|likho|use|only)\b/i.test(
      s
    ) ||
    /^(?:english|eng)\s*[!.?]*$/i.test(s);

  const wantsUrdu =
    /(?:speak|talk|reply|respond|chat|answer|write|switch|change|use|baat|bolo|bol|likho|jawab).{0,28}\b(?:urdu|roman\s*urdu|hindi|desi)\b/i.test(
      s
    ) ||
    /\b(?:in|into|to)\s+(?:urdu|roman\s*urdu|hindi)\b/i.test(s) ||
    /\b(?:urdu|roman\s*urdu|hindi)\s+(?:mein|main|me|m|pls|please|bolo|bol|baat|kro|karo|likho|use|only)\b/i.test(
      s
    ) ||
    /اردو\s*(?:میں|بولو|بات)/.test(s) ||
    /^(?:urdu|roman\s*urdu)\s*[!.?]*$/i.test(s);

  if (wantsEnglish && !wantsUrdu) return 'en';
  if (wantsUrdu && !wantsEnglish) return 'mix';
  return null;
}

function isPureLanguageSwitchRequest(text = '') {
  const s = String(text || '').trim();
  if (s.length > 65) return false;
  return !/\b(motivate|roast|bist|guide|help|sad|tired|stress|plan|task|tareef|praise|advice|quote|consistency)\b/i.test(
    s
  );
}

function detectMessageLanguage(text = '') {
  const s = String(text || '').trim();
  if (!s) return 'mix';
  if (/[\u0600-\u06FF\u0900-\u097F]/.test(s)) return 'mix';

  const romanUrduRe =
    /\b(salam|assalam|aoa|walaikum|kaise|kaisa|kaisi|kya|haal|hal|bhai|yaar|yar|dost|main|mein|mera|meri|mere|mujhe|mujhy|mjhe|tum|tumhara|tumhari|aap|apna|apni|aaj|aj|kal|karo|kro|krdo|kardo|krna|karna|karun|krun|nahi|nhi|nai|haan|han|hanji|boht|bahut|bht|zada|zyada|thora|thoda|dil|udaas|thak|gaya|gayi|hona|hoon|hun|hai|hain|tha|thi|thy|abhi|phir|phr|fir|kyun|kyu|kahan|kab|kuch|sab|sahi|theek|thik|ganda|bist|tareef|shabash|shukriya|jazak|achay|achi|acha|baat|batain|batao|btao|samajh|mushkil|mehnat|kaam|kam|zindagi|waqt|duniya|sirf|bas|bs|mat|mt|raha|rahi|rahy|rahe|kar|kr|ke|ki|ko|se|sy|par|pr|aur|lekin|magar|agar|agr|toh|kisi|koi|yahan|wahan|idhr|udhr|chalo|ruko|suno|dekho|bolo)\b/i;

  return romanUrduRe.test(s) ? 'mix' : 'en';
}

function decideAutonomousTone(message, stats) {
  const text = String(message || '').toLowerCase();
  if (/(ganda|bist|roast|troll|beizzati|daant|sharam|laziness|lazy|susti)/.test(text)) {
    return 'roast';
  }
  if (/(sad|udaas|depress|stress|tired|thak|alone|akela|burnout|overwhelm|mood off|dil bhari|cry|rona|anxious|tension|broken|hurt|lost|exhausted)/.test(text)) {
    return 'support';
  }
  if (/(guide|help|plan|stuck|samajh|kya karu|kya karun|what should|next step|how to|confused|schedule|roadmap)/.test(text)) {
    return 'guide';
  }
  if (/(tareef|praise|proud|shabash|appreciated|completed|done|jeeta|win|achieved)/.test(text)) {
    return 'tareef';
  }
  if (/(achi baat|wisdom|advice|quote|life|zindagi|sigma|peace|sukoon|discipline)/.test(text)) {
    return 'wisdom';
  }
  if (/(motivate|motivation|push|boost|grind|focus|hype|energy|himmat|hosla|lock in)/.test(text)) {
    return 'motivate';
  }
  if (stats.todayConsistency >= 75) return 'tareef';
  if (stats.failedToday >= 2 || (stats.todayConsistency === 0 && stats.pendingToday > 0)) return 'roast';
  return 'wisdom';
}

function buildLanguageSwitchReply(targetLang, stats) {
  const nameEn = stats.firstName || 'friend';
  const nameRo = stats.firstName || 'yaar';
  const nameUr = stats.firstName || 'یار';
  const nameHi = stats.firstName || 'यार';

  if (targetLang === 'en') {
    const text = `Got it, ${nameEn}! I've switched to English and I'll stay in English until you ask me to change. What's on your mind?`;
    return { reply: text, speech: { text }, tone: 'tareef' };
  }

  const text = `Bilkul ${nameRo}! Ab main Urdu mein baat karunga, aur jab tak tum khud na kaho language change nahi karunga. Batao, kya chal raha hai?`;
  return {
    reply: text,
    speech: {
      text,
      ur: `بالکل ${nameUr}! اب میں اردو میں بات کروں گا، اور جب تک تم خود نہ کہو language change نہیں کروں گا۔ بتاؤ، کیا چل رہا ہے؟`,
      hi: `बिल्कुल ${nameHi}! अब मैं उर्दू में बात करूंगा, और जब तक तुम ख़ुद न कहो language change नहीं करूंगा। बताओ, क्या चल रहा है?`,
    },
    tone: 'tareef',
  };
}

function generateLocalFallbackReply(message, lang, stats) {
  const tone = decideAutonomousTone(message, stats);
  const name = stats.firstName || (lang === 'en' ? 'friend' : 'yaar');
  const focus = stats.nextTimedTitle || stats.nextDailyTitle || 'your top priority';

  if (lang === 'en') {
    if (tone === 'support') {
      const text = `Take a slow breath, ${name}. Whatever is weighing on you right now, you don't have to carry it all at once. Forget the tasks for a minute — tell me what's really going on.`;
      return { reply: text, speech: { text }, tone };
    }
    if (tone === 'roast') {
      const text = `Be honest with me, ${name} — ${stats.todayConsistency}% consistency today with ${stats.pendingToday} tasks waiting? Drop the excuses and give ${focus} fifteen real minutes right now!`;
      return { reply: text, speech: { text }, tone };
    }
    const text = `I'm right here with you, ${name}. You're at ${stats.todayConsistency}% today${stats.pendingToday > 0 ? ` with ${stats.pendingToday} tasks left` : ''}. What would you like to talk through or tackle next?`;
    return { reply: text, speech: { text }, tone };
  }

  if (tone === 'support') {
    const text = `Aik gehri saans lo ${name}, aur thora sukoon karo. Har din perfect hona zaroori nahi hota. Kaam chhoro abhi, khul kar batao dil par kya bojh hai — main sun raha hoon.`;
    return {
      reply: text,
      speech: {
        text,
        ur: `ایک گہری سانس لو ${name}، اور تھوڑا سکون کرو۔ ہر دن perfect ہونا ضروری نہیں ہوتا۔ کام چھوڑو ابھی، کھل کر بتاؤ دل پر کیا بوجھ ہے، میں سن رہا ہوں۔`,
        hi: `एक गहरी सांस लो ${name}, और थोड़ा सुकून करो। हर दिन perfect होना ज़रूरी नहीं होता। काम छोड़ो अभी, खुल कर बताओ दिल पर क्या बोझ है, मैं सुन रहा हूँ।`,
      },
      tone,
    };
  }
  const text = `Main yahin hoon ${name}! Aaj ${stats.todayConsistency}% consistency par ho${stats.pendingToday > 0 ? ` aur ${stats.pendingToday} tasks baqi hain` : ''}. Batao, kis baat par baat karni hai ya ${focus} se shuru karein?`;
  return {
    reply: text,
    speech: {
      text,
      ur: `میں یہیں ہوں ${name}! آج ${stats.todayConsistency}% consistency پر ہو۔ بتاؤ، کس بات پر بات کرنی ہے؟`,
      hi: `मैं यहीं हूँ ${name}! आज ${stats.todayConsistency}% consistency पर हो। बताओ, किस बात पर बात करनी है?`,
    },
    tone,
  };
}

async function callGeminiCompanion(message, lang, stats, history) {
  const apiKey = String(process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) return null;

  const tone = decideAutonomousTone(message, stats);
  const systemPrompt = buildCompanionSystemPrompt(stats, lang, { isLiveVoice: false });

  const contents = [
    ...history.slice(-14).map((h) => ({
      role: h.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: String(h.text || '') }],
    })),
    { role: 'user', parts: [{ text: String(message || '') }] },
  ];

  for (const model of GEMINI_CHAT_MODELS) {
    try {
      const resp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
          apiKey
        )}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents,
            generationConfig: {
              temperature: 0.9,
              maxOutputTokens: 700,
            },
          }),
        }
      );

      if (!resp.ok) {
        console.warn(`[Gemini Chat] ${model} HTTP ${resp.status}`);
        continue;
      }

      const data = await resp.json();
      const parts = data?.candidates?.[0]?.content?.parts || [];
      const text = parts
        .filter((p) => !p.thought && typeof p.text === 'string')
        .map((p) => p.text)
        .join('')
        .trim();

      if (!text) continue;
      return {
        reply: text,
        speech: { text },
        tone,
        model,
      };
    } catch (err) {
      console.warn(`[Gemini Chat] ${model} error:`, err.message);
    }
  }

  return null;
}

/**
 * Wraps raw 16-bit mono PCM (24 kHz from Gemini TTS) in a standard 44-byte WAV container
 * so any browser plays it natively via HTMLAudioElement / Web Audio API.
 */
function pcm16ToWavBuffer(pcmBuffer, sampleRate = 24000, numChannels = 1) {
  const byteRate = sampleRate * numChannels * 2;
  const blockAlign = numChannels * 2;
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcmBuffer.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16); // PCM chunk size
  header.writeUInt16LE(1, 20); // PCM format
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(16, 34); // bits per sample
  header.write('data', 36);
  header.writeUInt32LE(pcmBuffer.length, 40);
  return Buffer.concat([header, pcmBuffer]);
}

function getToneDeliveryCue(tone, language) {
  const langCue =
    language === 'en'
      ? 'Speak in clear, natural, expressive English'
      : 'Speak in natural, warm Pakistani Urdu with clear pronunciation of any English words';
  switch (tone) {
    case 'support':
      return `${langCue}, in a gentle, warm, deeply comforting voice with soft natural pauses`;
    case 'roast':
      return `${langCue}, in a witty, playful, teasing friend tone with expressive timing`;
    case 'tareef':
      return `${langCue}, in a genuinely proud, upbeat, encouraging voice`;
    case 'guide':
      return `${langCue}, in a calm, confident, clear coaching tone`;
    case 'motivate':
      return `${langCue}, in an energetic, inspiring, focused voice`;
    default:
      return `${langCue}, in a warm, natural conversational human voice`;
  }
}

router.get('/status', (_req, res) => {
  const configured = Boolean(String(process.env.GEMINI_API_KEY || '').trim());
  res.json({
    engine: configured ? 'gemini' : 'local',
    liveAudioAvailable: configured,
    ttsAvailable: configured,
    liveModel: GEMINI_LIVE_MODEL,
    voices: GEMINI_VOICES,
  });
});

router.post('/chat', async (req, res, next) => {
  try {
    const ownerId = req.user.id;
    const userName = req.user.name || '';
    const { message = '', lockedLanguage = null, language = null, history = [] } = req.body || {};

    const cleanMessage = String(message || '').trim();
    if (!cleanMessage) {
      return res.status(400).json({ message: 'Message is required.' });
    }

    const existingLock =
      lockedLanguage === 'en' || lockedLanguage === 'mix'
        ? lockedLanguage
        : language === 'en' || language === 'mix'
        ? language
        : null;

    const explicitSwitch = detectExplicitLanguageSwitch(cleanMessage);
    let activeLang;
    let languageChanged = false;

    if (explicitSwitch) {
      activeLang = explicitSwitch;
      languageChanged = existingLock !== null && existingLock !== explicitSwitch;
    } else if (existingLock) {
      activeLang = existingLock;
    } else {
      activeLang = detectMessageLanguage(cleanMessage);
    }

    const stats = await gatherLiveContext(ownerId, userName);

    if (explicitSwitch && isPureLanguageSwitchRequest(cleanMessage)) {
      const switchReply = buildLanguageSwitchReply(activeLang, stats);
      return res.json({
        reply: switchReply.reply,
        speech: switchReply.speech,
        voiceTone: switchReply.tone,
        language: activeLang,
        lockedLanguage: activeLang,
        languageChanged: true,
        engine: process.env.GEMINI_API_KEY ? 'gemini' : 'local',
        stats,
      });
    }

    const geminiResult = await callGeminiCompanion(
      cleanMessage,
      activeLang,
      stats,
      Array.isArray(history) ? history : []
    );

    if (geminiResult) {
      return res.json({
        reply: geminiResult.reply,
        speech: geminiResult.speech,
        voiceTone: geminiResult.tone,
        language: activeLang,
        lockedLanguage: activeLang,
        languageChanged,
        engine: 'gemini',
        model: geminiResult.model,
        stats,
      });
    }

    const fallback = generateLocalFallbackReply(cleanMessage, activeLang, stats);
    return res.json({
      reply: fallback.reply,
      speech: fallback.speech,
      voiceTone: fallback.tone,
      language: activeLang,
      lockedLanguage: activeLang,
      languageChanged,
      engine: 'local',
      stats,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * Real Gemini Studio TTS endpoint — turns text replies into expressive human voice audio/wav.
 */
router.post('/speak', async (req, res, next) => {
  try {
    const apiKey = String(process.env.GEMINI_API_KEY || '').trim();
    if (!apiKey) {
      return res.status(503).json({ message: 'GEMINI_API_KEY is not configured.' });
    }

    const { text = '', voiceName = 'Puck', tone = 'wisdom', language = 'mix' } = req.body || {};
    const cleanText = String(text || '')
      .replace(/\*\*/g, '')
      .replace(/[`#_•]/g, '')
      .trim()
      .slice(0, 1200);

    if (!cleanText) {
      return res.status(400).json({ message: 'Text is required for speech.' });
    }

    const voice = normalizeGeminiVoice(voiceName);
    const cue = getToneDeliveryCue(tone, language);

    const resp = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_TTS_MODEL}:generateContent?key=${encodeURIComponent(
        apiKey
      )}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                {
                  text: `${cue}. Read ONLY the following message verbatim:\n\n${cleanText}`,
                },
              ],
            },
          ],
          generationConfig: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: {
                  voiceName: voice,
                },
              },
            },
          },
        }),
      }
    );

    if (!resp.ok) {
      const errText = await resp.text().catch(() => '');
      console.warn(`[Gemini TTS] HTTP ${resp.status}:`, errText.slice(0, 180));
      return res.status(502).json({ message: 'Gemini TTS unavailable right now.' });
    }

    const data = await resp.json();
    const inline = data?.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data)?.inlineData;
    if (!inline?.data) {
      return res.status(502).json({ message: 'No audio returned by Gemini TTS.' });
    }

    const pcmBuf = Buffer.from(inline.data, 'base64');
    const rateMatch = String(inline.mimeType || '').match(/rate=(\d+)/);
    const sampleRate = rateMatch ? Number(rateMatch[1]) : 24000;
    const wavBuf = pcm16ToWavBuffer(pcmBuf, sampleRate, 1);

    res.setHeader('Content-Type', 'audio/wav');
    res.setHeader('Content-Length', String(wavBuf.length));
    res.setHeader('Cache-Control', 'no-store');
    return res.send(wavBuf);
  } catch (err) {
    next(err);
  }
});

export default router;
