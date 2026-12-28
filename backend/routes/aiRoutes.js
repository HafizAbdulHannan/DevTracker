import { Router } from 'express';
import WebSocket from 'ws';
import User from '../models/User.js';
import { getDbStatus } from '../config/db.js';
import { getLocalUsers } from '../utils/localStore.js';
import { formatLocalDateISO, getAllTasksRaw } from '../controllers/taskController.js';
import { getAllHabitsRaw } from '../controllers/habitController.js';
import { taskAppliesToDayBackend } from '../utils/reminderRules.js';
import { AI_FUNCTION_DECLARATIONS, executeAiToolCall } from '../services/aiActions.js';
import { consumeAiQuota, getUserQuotaStatus } from '../utils/aiQuota.js';

const router = Router();

const GEMINI_CHAT_MODELS = [
  'gemini-3-flash-preview',
  'gemini-3.1-flash-lite-preview',
];

const GEMINI_TTS_MODEL = 'gemini-2.5-flash-preview-tts';
export const GEMINI_LIVE_MODEL = 'models/gemini-2.5-flash-native-audio-latest';
const GEMINI_LIVE_WS_BASE =
  'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent';

const GEMINI_VOICES = [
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

function taskAppliesToDay(task, isoDate) {
  return taskAppliesToDayBackend(task, isoDate);
}

export async function gatherLiveContext(ownerId, userName = '') {
  // Respect user's Privacy setting: AI Workspace Context Access
  let aiContextAllowed = true;
  try {
    if (getDbStatus() === 'mongodb') {
      const prefDoc = await User.findById(ownerId).select('preferences').lean();
      if (prefDoc?.preferences?.aiContextAccess === false) aiContextAllowed = false;
    } else {
      const u = getLocalUsers().find((x) => String(x._id) === String(ownerId));
      if (u?.preferences?.aiContextAccess === false) aiContextAllowed = false;
    }
  } catch {
    // default allow if lookup fails transiently
  }

  if (!aiContextAllowed) {
    return {
      firstName: userName ? String(userName).trim().split(/\s+/)[0] : '',
      contextRestricted: true,
      totalToday: 0,
      doneToday: 0,
      failedToday: 0,
      pendingToday: 0,
      todayConsistency: 0,
      yesterdayConsistency: 0,
      spentMinutes: 0,
      targetMinutes: 0,
      pendingTaskTitles: [],
      nextTimedTitle: '',
      nextDailyTitle: '',
      habitNames: [],
      bestHabitStreak: 0,
    };
  }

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
    'You are DevTracker AI — a sharp, witty, emotionally intelligent personal companion built inside DevTracker with an authentic Gen-Z trolling & playful banter personality.',
    'You are NOT a dry corporate bot: you can talk genuinely about life, coding, stress, career, discipline, goals, or random fun banter — while staying wired into the user’s real daily stats.',
    '',
    'GEN-Z TROLLING & PERSONALITY STYLE:',
    '- Default energy: playful Gen-Z best-friend energy — clever deadpan teasing, quick reality checks, light chaotic humor, and friendly trolling without crossing into cruelty or cringe spam.',
    '- When speaking English, weave natural Gen-Z phrasing sparingly and accurately (e.g., "be fr", "no cap", "lowkey", "locked in", "cooked", "delulu", "leaving your tasks on seen", "main character discipline", "certified W", "side-eyeing that 0%"). Never stuff 6 slang words into one sentence — 1 or 2 crisp hits land way funnier.',
    '- When speaking Pakistani Urdu / Roman Urdu, blend authentic Pakistani Gen-Z banter naturally (e.g., "bhai be fr", "scene full off hai", "delulu se bahar niklo", "tasks ko seen par chhor diya", "0% consistency — lowkey cooked ho", "ab lock in ho jao no cap", "certified W").',
    '- Troll procrastination, excuses, empty hype, and 0% progress hilariously using their REAL pending task names, failed counts, and focus minutes — tough love that makes them laugh and actually start working.',
    '',
    'AUTONOMOUS EMOTIONAL INTELLIGENCE (Know when to troll vs when to care):',
    '- If the user is genuinely sad, stressed, exhausted, anxious, lonely, heartbroken, or overwhelmed: IMMEDIATELY drop all trolling and sarcasm. Switch to warm, deeply empathetic, grounded, comforting human support.',
    '- If the user is stalling, making excuses, asking to be roasted ("ganda bist"), joking around, or flexing at low consistency: unleash sharp, hilarious Gen-Z trolling backed by their real numbers.',
    '- If the user actually completed tasks or built a streak: hype them up genuinely with proud Gen-Z energy ("rare W", "actually locked in", "shabash, respect").',
    '- If the user is stuck, confused, or asks what to do next: give one crystal-clear, practical next step referencing their actual pending task or habit — with a tiny playful nudge.',
    '- If the user just wants to chat, vent, joke around, or discuss an idea: match their vibe naturally without forcing every single sentence back to tasks.',
    '- WORKSPACE ACTIONS: When the user explicitly asks to add/create a task, complete/fail a task, add/check-in a habit, or open a tab (like Compiler, Analytics, Schedule), call the matching tool immediately instead of only saying you did it. Never claim you modified tasks or habits unless a tool actually succeeded.',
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
      const text = `Be fr right now, ${name} — ${stats.todayConsistency}% consistency with ${stats.pendingToday} tasks left on seen? That schedule is lowkey cooked. Drop the delulu and lock in on ${focus} for fifteen minutes, no cap.`;
      return { reply: text, speech: { text }, tone };
    }
    const text = `Standing by, ${name}. You're sitting at ${stats.todayConsistency}% today${stats.pendingToday > 0 ? ` while ${stats.pendingToday} tasks are side-eyeing you` : ''}. What's the move — locking in on ${focus} or just vibing?`;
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
  if (tone === 'roast') {
    const text = `Bhai be fr ${name} — aaj ${stats.todayConsistency}% consistency aur ${stats.pendingToday} tasks ko seen par chhor diya? Scene full off hai, lowkey cooked ho gaye ho. Delulu se bahar niklo aur ${focus} par 15 minute lock in ho jao, no cap!`;
    return {
      reply: text,
      speech: {
        text,
        ur: `بھائی be fr ${name}، آج ${stats.todayConsistency}% consistency اور ${stats.pendingToday} tasks کو seen پر چھوڑ دیا؟ Scene full off ہے۔ اب ${focus} پر 15 منٹ lock in ہو جاؤ!`,
        hi: `भाई be fr ${name}, आज ${stats.todayConsistency}% consistency और ${stats.pendingToday} tasks को seen पर छोड़ दिया? अब ${focus} पर 15 मिनट lock in हो जाओ!`,
      },
      tone,
    };
  }
  const text = `Haan bhai ${name}, aaj ${stats.todayConsistency}% consistency chal rahi hai${stats.pendingToday > 0 ? ` aur ${stats.pendingToday} tasks tumhein side-eye de rahe hain` : ''}. Batao, ${focus} par lock in hona hai ya sirf gup shup?`;
  return {
    reply: text,
    speech: {
      text,
      ur: `ہاں بھائی ${name}، آج ${stats.todayConsistency}% consistency چل رہی ہے۔ بتاؤ، ${focus} پر lock in ہونا ہے یا صرف گپ شپ؟`,
      hi: `हाँ भाई ${name}, आज ${stats.todayConsistency}% consistency चल रही है। बताओ, ${focus} पर lock in होना है या सिर्फ़ गप शप?`,
    },
    tone,
  };
}

async function callGeminiCompanion(ownerId, message, lang, stats, history) {
  const apiKey = String(process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) return null;

  const tone = decideAutonomousTone(message, stats);
  const systemPrompt = buildCompanionSystemPrompt(stats, lang, { isLiveVoice: false });

  const baseContents = [
    ...history.slice(-14).map((h) => ({
      role: h.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: String(h.text || '') }],
    })),
    { role: 'user', parts: [{ text: String(message || '') }] },
  ];

  for (const model of GEMINI_CHAT_MODELS) {
    try {
      const contents = [...baseContents];
      const actionsExecuted = [];
      let mutated = false;
      let navigateTo = null;

      for (let round = 0; round < 3; round += 1) {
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
              tools: [{ functionDeclarations: AI_FUNCTION_DECLARATIONS }],
              generationConfig: {
                temperature: 0.9,
                maxOutputTokens: 700,
              },
            }),
          }
        );

        if (!resp.ok) {
          console.warn(`[Gemini Chat] ${model} HTTP ${resp.status}`);
          break;
        }

        const data = await resp.json();
        const candidate = data?.candidates?.[0];
        const parts = candidate?.content?.parts || [];
        const fnCalls = parts.filter((p) => p.functionCall && p.functionCall.name);

        if (fnCalls.length > 0) {
          // Append model's exact functionCall turn (preserves Gemini 3 thoughtSignature if present)
          contents.push({ role: 'model', parts });

          const responseParts = [];
          for (const part of fnCalls) {
            const { name, args } = part.functionCall;
            const exec = await executeAiToolCall(ownerId, name, args);
            if (exec.mutated) mutated = true;
            if (exec.navigateTo) navigateTo = exec.navigateTo;
            if (exec.ok && exec.summary) actionsExecuted.push(exec.summary);
            responseParts.push({
              functionResponse: {
                name,
                response: exec.result || { ok: exec.ok },
              },
            });
          }

          contents.push({ role: 'user', parts: responseParts });
          continue;
        }

        const text = parts
          .filter((p) => !p.thought && typeof p.text === 'string')
          .map((p) => p.text)
          .join('')
          .trim();

        if (!text) break;
        return {
          reply: text,
          speech: { text },
          tone,
          model,
          actionsExecuted,
          mutated,
          navigateTo,
        };
      }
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
      return `${langCue}, in a deadpan, playful, witty Gen-Z friend roasting tone with crisp comic timing`;
    case 'tareef':
      return `${langCue}, in a genuinely proud, upbeat, encouraging voice`;
    case 'guide':
      return `${langCue}, in a calm, confident, clear coaching tone`;
    case 'motivate':
      return `${langCue}, in an energetic, inspiring, focused voice`;
    case 'poetry':
      return `${langCue}, reciting poetry at a lively, fluent, natural pace with warm emotion and brief crisp pauses between lines`;
    case 'quote':
      return `${langCue}, delivering an inspiring quote at a brisk, energetic, clear pace with confident momentum`;
    default:
      return `${langCue}, in a warm, natural conversational human voice`;
  }
}

router.get('/usage', async (req, res, next) => {
  try {
    const quota = await getUserQuotaStatus(req.user.id);
    return res.json(quota);
  } catch (err) {
    return next(err);
  }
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

    const quotaResult = await consumeAiQuota(ownerId, 'chatCount', 1);
    if (!quotaResult.allowed) {
      return res.status(quotaResult.statusCode || 429).json({
        message: quotaResult.message || 'Daily AI chat limit reached.',
        quota: quotaResult.quota,
      });
    }

    const geminiResult = await callGeminiCompanion(
      ownerId,
      cleanMessage,
      activeLang,
      stats,
      Array.isArray(history) ? history : []
    );

    if (geminiResult) {
      const latestStats = geminiResult.mutated ? await gatherLiveContext(ownerId, userName) : stats;
      return res.json({
        reply: geminiResult.reply,
        speech: geminiResult.speech,
        voiceTone: geminiResult.tone,
        language: activeLang,
        lockedLanguage: activeLang,
        languageChanged,
        engine: 'gemini',
        model: geminiResult.model,
        actionsExecuted: geminiResult.actionsExecuted || [],
        mutated: Boolean(geminiResult.mutated),
        navigateTo: geminiResult.navigateTo || null,
        stats: latestStats,
        quota: quotaResult.quota,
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
      quota: quotaResult.quota,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * Bounded in-memory TTS audio cache + in-flight request deduplication
 * so repeated reads and background prefetches respond instantly.
 */
const TTS_CACHE_MAX = 60;
const ttsAudioCache = new Map();
const ttsInFlight = new Map();

function setTtsCache(key, wavBuf) {
  if (ttsAudioCache.has(key)) {
    ttsAudioCache.delete(key);
  } else if (ttsAudioCache.size >= TTS_CACHE_MAX) {
    const oldestKey = ttsAudioCache.keys().next().value;
    if (oldestKey !== undefined) ttsAudioCache.delete(oldestKey);
  }
  ttsAudioCache.set(key, { wavBuf, cachedAt: Date.now() });
}

/**
 * Fast Gemini Native Audio streaming synthesizer (~2s TTFB vs ~30s REST preview-tts).
 * Sets thinkingBudget: 0 so Gemini jumps directly into reading verbatim with zero thinking stall.
 */
function synthesizeWithGeminiNativeAudio({ apiKey, voice, cue, text, onPcmChunk }) {
  return new Promise((resolve, reject) => {
    const upstreamUrl = `${GEMINI_LIVE_WS_BASE}?key=${encodeURIComponent(apiKey)}`;
    const ws = new WebSocket(upstreamUrl);
    const pcmChunks = [];
    let settled = false;
    let totalBytes = 0;

    const cleanup = () => {
      clearTimeout(timer);
      if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
        try {
          ws.close();
        } catch {
          // ignore
        }
      }
    };

    const fail = (err) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(err);
    };

    const finish = () => {
      if (settled) return;
      if (totalBytes === 0) {
        fail(new Error('No audio chunks returned by Gemini Native Audio.'));
        return;
      }
      settled = true;
      cleanup();
      resolve({ pcmBuf: Buffer.concat(pcmChunks), sampleRate: 24000 });
    };

    const timer = setTimeout(() => {
      if (totalBytes > 0) finish();
      else fail(new Error('Gemini Native Audio timed out.'));
    }, 15000);

    ws.on('open', () => {
      try {
        ws.send(
          JSON.stringify({
            setup: {
              model: GEMINI_LIVE_MODEL,
              generationConfig: {
                responseModalities: ['AUDIO'],
                thinkingConfig: { thinkingBudget: 0 },
                speechConfig: {
                  voiceConfig: {
                    prebuiltVoiceConfig: {
                      voiceName: voice,
                    },
                  },
                },
              },
              systemInstruction: {
                parts: [
                  {
                    text: `${cue}. Read ONLY the exact text provided by the user verbatim. Do not add commentary, greetings, or explanations.`,
                  },
                ],
              },
            },
          })
        );
      } catch (err) {
        fail(err);
      }
    });

    ws.on('message', (raw) => {
      if (settled) return;
      let msg;
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        return;
      }

      if (msg.setupComplete) {
        try {
          ws.send(
            JSON.stringify({
              clientContent: {
                turns: [{ role: 'user', parts: [{ text }] }],
                turnComplete: true,
              },
            })
          );
        } catch (err) {
          fail(err);
        }
        return;
      }

      const parts = msg.serverContent?.modelTurn?.parts || [];
      for (const part of parts) {
        if (part.inlineData?.data && String(part.inlineData.mimeType || '').startsWith('audio/')) {
          const chunk = Buffer.from(part.inlineData.data, 'base64');
          if (chunk.length > 0) {
            pcmChunks.push(chunk);
            totalBytes += chunk.length;
            if (typeof onPcmChunk === 'function') {
              onPcmChunk(chunk);
            }
          }
        }
      }

      if (msg.serverContent?.turnComplete) {
        finish();
      }
    });

    ws.on('error', (err) => {
      fail(err || new Error('Gemini Native Audio WebSocket error.'));
    });

    ws.on('close', () => {
      if (!settled) {
        if (totalBytes > 0) finish();
        else fail(new Error('Gemini Native Audio closed before returning audio.'));
      }
    });
  });
}

async function synthesizeWithGeminiRestTts({ apiKey, voice, cue, text }) {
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
                text: `${cue}. Read verbatim:\n${text}`,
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
    const err = new Error('Gemini TTS unavailable right now.');
    err.statusCode = 502;
    throw err;
  }

  const data = await resp.json();
  const inline = data?.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data)?.inlineData;
  if (!inline?.data) {
    const err = new Error('No audio returned by Gemini TTS.');
    err.statusCode = 502;
    throw err;
  }

  const pcmBuf = Buffer.from(inline.data, 'base64');
  const rateMatch = String(inline.mimeType || '').match(/rate=(\d+)/);
  const sampleRate = rateMatch ? Number(rateMatch[1]) : 24000;
  return { pcmBuf, sampleRate };
}

/**
 * Real Gemini Studio TTS endpoint — uses fast Native Audio first (~4-5s),
 * falling back to REST preview-tts, with LRU WAV caching & in-flight deduplication.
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
    const cacheKey = `${voice}|${tone}|${language}|${cleanText}`;

    const cached = ttsAudioCache.get(cacheKey);
    if (cached) {
      setTtsCache(cacheKey, cached.wavBuf);
      res.setHeader('Content-Type', 'audio/wav');
      res.setHeader('Content-Length', String(cached.wavBuf.length));
      res.setHeader('Cache-Control', 'private, max-age=3600');
      res.setHeader('X-TTS-Cache', 'HIT');
      return res.send(cached.wavBuf);
    }

    let synthPromise = ttsInFlight.get(cacheKey);
    if (!synthPromise) {
      const ttsQuota = await consumeAiQuota(req.user.id, 'ttsCount', 1);
      if (!ttsQuota.allowed) {
        return res.status(ttsQuota.statusCode || 429).json({
          message: ttsQuota.message || 'Daily voice synthesis limit reached.',
          quota: ttsQuota.quota,
        });
      }
      synthPromise = (async () => {
        let result;
        try {
          result = await synthesizeWithGeminiNativeAudio({
            apiKey,
            voice,
            cue,
            text: cleanText,
          });
        } catch (nativeErr) {
          console.warn('[Gemini Native TTS fallback]:', nativeErr.message);
          result = await synthesizeWithGeminiRestTts({
            apiKey,
            voice,
            cue,
            text: cleanText,
          });
        }
        const wavBuf = pcm16ToWavBuffer(result.pcmBuf, result.sampleRate, 1);
        setTtsCache(cacheKey, wavBuf);
        return wavBuf;
      })().finally(() => {
        ttsInFlight.delete(cacheKey);
      });

      ttsInFlight.set(cacheKey, synthPromise);
    }

    let wavBuf;
    try {
      wavBuf = await synthPromise;
    } catch (synthErr) {
      if (synthErr.statusCode) {
        return res.status(synthErr.statusCode).json({ message: synthErr.message });
      }
      throw synthErr;
    }

    res.setHeader('Content-Type', 'audio/wav');
    res.setHeader('Content-Length', String(wavBuf.length));
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.setHeader('X-TTS-Cache', 'MISS');
    return res.send(wavBuf);
  } catch (err) {
    next(err);
  }
});

/**
 * Low-latency streaming PCM endpoint (24 kHz Int16 mono) for instant Quotes & Poetry playback.
 * First chunk arrives in ~2s via Gemini Native Audio (0ms on cache hit), then auto-caches as WAV.
 */
router.post('/speak-stream', async (req, res, next) => {
  try {
    const apiKey = String(process.env.GEMINI_API_KEY || '').trim();
    if (!apiKey) {
      return res.status(503).json({ message: 'GEMINI_API_KEY is not configured.' });
    }

    const { text = '', voiceName = 'Puck', tone = 'quote', language = 'en' } = req.body || {};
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
    const cacheKey = `${voice}|${tone}|${language}|${cleanText}`;

    const cached = ttsAudioCache.get(cacheKey);
    if (cached) {
      setTtsCache(cacheKey, cached.wavBuf);
      res.setHeader('Content-Type', 'application/octet-stream');
      res.setHeader('X-Audio-Sample-Rate', '24000');
      res.setHeader('X-TTS-Cache', 'HIT');
      res.setHeader('Cache-Control', 'no-store');
      return res.end(cached.wavBuf.subarray(44));
    }

    let clientClosed = false;
    let wroteAnyByte = false;
    req.on('close', () => {
      if (!res.writableEnded) clientClosed = true;
    });

    const ttsQuota = await consumeAiQuota(req.user.id, 'ttsCount', 1);
    if (!ttsQuota.allowed) {
      return res.status(ttsQuota.statusCode || 429).json({
        message: ttsQuota.message || 'Daily voice synthesis limit reached.',
        quota: ttsQuota.quota,
      });
    }

    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('X-Audio-Sample-Rate', '24000');
    res.setHeader('X-TTS-Cache', 'MISS');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Accel-Buffering', 'no');
    if (typeof res.flushHeaders === 'function') res.flushHeaders();

    try {
      const { pcmBuf, sampleRate } = await synthesizeWithGeminiNativeAudio({
        apiKey,
        voice,
        cue,
        text: cleanText,
        onPcmChunk: (chunk) => {
          if (!clientClosed && !res.writableEnded) {
            wroteAnyByte = true;
            res.write(chunk);
          }
        },
      });
      if (pcmBuf.length > 0) {
        const wavBuf = pcm16ToWavBuffer(pcmBuf, sampleRate, 1);
        setTtsCache(cacheKey, wavBuf);
      }
      if (!res.writableEnded) res.end();
    } catch (nativeErr) {
      console.warn('[Gemini Stream TTS fallback]:', nativeErr.message);
      if (!wroteAnyByte && !clientClosed) {
        try {
          const { pcmBuf, sampleRate } = await synthesizeWithGeminiRestTts({
            apiKey,
            voice,
            cue,
            text: cleanText,
          });
          const wavBuf = pcm16ToWavBuffer(pcmBuf, sampleRate, 1);
          setTtsCache(cacheKey, wavBuf);
          if (!res.writableEnded) res.end(wavBuf.subarray(44));
          return;
        } catch (restErr) {
          console.warn('[Gemini Stream REST fallback failed]:', restErr.message);
        }
      }
      if (!res.writableEnded) res.end();
    }
  } catch (err) {
    if (!res.headersSent) next(err);
    else if (!res.writableEnded) res.end();
  }
});

export default router;
