import { Router } from 'express';
import { formatLocalDateISO, getAllTasksRaw } from '../controllers/taskController.js';
import { getAllHabitsRaw } from '../controllers/habitController.js';

const router = Router();

const VALID_MODES = ['auto', 'roast', 'motivate', 'guide', 'support', 'tareef', 'wisdom'];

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

async function gatherLiveContext(ownerId, userName = '') {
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

  const spentMinutes = todayTimed.reduce((s, t) => s + (Number(t.spentMinutes) || 0), 0);
  const targetMinutes = todayTimed.reduce((s, t) => s + (Number(t.targetMinutes) || 0), 0);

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

  const priorityRank = { high: 0, medium: 1, low: 2 };
  const nextTimed = timedActive
    .slice()
    .sort((a, b) => (priorityRank[a.priority] ?? 1) - (priorityRank[b.priority] ?? 1))[0];
  const nextDaily = dailyPending[0];

  const bestHabitStreak = habits.reduce(
    (max, h) => Math.max(max, Number(h.streakDays) || 0),
    0
  );

  return {
    firstName: userName ? String(userName).trim().split(/\s+/)[0] : '',
    totalToday,
    doneToday,
    failedToday,
    pendingToday,
    spentMinutes,
    targetMinutes,
    todayConsistency,
    yesterdayConsistency,
    nextTimedTitle: nextTimed?.title || '',
    nextTimedRemaining: nextTimed
      ? Math.max(0, (Number(nextTimed.targetMinutes) || 30) - (Number(nextTimed.spentMinutes) || 0))
      : 0,
    nextDailyTitle: nextDaily?.title || '',
    bestHabitStreak,
    habitsCount: habits.length,
  };
}

function detectIntentMode(message, stats) {
  const m = String(message || '').toLowerCase();

  if (
    /(roast|bist|beizzat|insult|zalil|savage|troll|jalao|jhaad|daant|shame|lazy|sust|aalsi|kal se)/.test(
      m
    )
  ) {
    return 'roast';
  }
  if (
    /(sad|low|depress|anxious|stress|cry|tired|thak|broken|lonely|akela|burnout|overwhelm|har gaya|haar|upset|mood off|dukhi|dil nahi|demotivat|hopeless|scared|dar)/.test(
      m
    )
  ) {
    return 'support';
  }
  if (
    /(guide|help|how|kaise|kesy|plan|next|kya karu|kya kro|start|stuck|focus|roadmap|schedule|strategy|tips|advice|mashwara|batao)/.test(
      m
    )
  ) {
    return 'guide';
  }
  if (
    /(tareef|praise|compliment|appreciate|proud|good job|done|completed|finish|crushed|jeet|kr lia|kar liya|shabash)/.test(
      m
    )
  ) {
    return 'tareef';
  }
  if (
    /(achi baat|wisdom|peace|quote|life|zindagi|lesson|sabr|shukr|calm|advice|philosoph)/.test(m)
  ) {
    return 'wisdom';
  }
  if (
    /(motivat|hype|push|fire|discipline|sigma|grind|hard work|mehnat|josh|himmat|utho|success)/.test(
      m
    )
  ) {
    return 'motivate';
  }

  // Smart fallback based on live user stats
  if (stats.todayConsistency >= 75 || (stats.doneToday >= 3 && stats.failedToday === 0)) {
    return 'tareef';
  }
  if (stats.failedToday >= 2 || (stats.todayConsistency === 0 && stats.pendingToday > 0)) {
    return 'roast';
  }
  return 'motivate';
}

function pickNonRepeating(options, recentAssistantTexts = []) {
  const recentSet = new Set(recentAssistantTexts.map((t) => String(t).trim()));
  const fresh = options.filter((o) => !recentSet.has(o.trim()));
  const pool = fresh.length > 0 ? fresh : options;
  return pool[Math.floor(Math.random() * pool.length)];
}

function generateLocalSmartReply(message, mode, lang, stats, history = []) {
  const recentBot = history.filter((h) => h.role === 'assistant').slice(-5).map((h) => h.text);
  const name = stats.firstName ? `${stats.firstName}` : lang === 'en' ? 'champ' : 'bhai';
  const focusTask =
    stats.nextTimedTitle || stats.nextDailyTitle || (lang === 'en' ? 'your top task' : 'apna pehla task');
  const remHint =
    stats.nextTimedRemaining > 0
      ? lang === 'en'
        ? `${stats.nextTimedRemaining} mins left`
        : `${stats.nextTimedRemaining} min baqi hain`
      : '';

  const isGreeting = /^(hi|hello|hey|salam|assalam|aoa|yo|sup|kaise ho|kya haal|what's up)\b/i.test(
    String(message || '').trim()
  );

  if (isGreeting && mode === 'auto') {
    const reply =
      lang === 'en'
        ? `Hey ${name}! Quick reality check: you're at ${stats.todayConsistency}% consistency today (${stats.doneToday}/${stats.totalToday} done, ${stats.spentMinutes}m logged). Yesterday you hit ${stats.yesterdayConsistency}%. Want me to roast you into action, guide your next step, or hype you up?`
        : `Assalam o Alaikum ${name}! Live report suno: aaj ${stats.todayConsistency}% consistency hai (${stats.doneToday}/${stats.totalToday} done, ${stats.spentMinutes}m logged) aur kal ${stats.yesterdayConsistency}% thi. Batao — abhi ganda bist chahiye, guidance, emotional support, ya tareef?`;
    return { reply, resolvedMode: 'auto' };
  }

  const resolvedMode = mode === 'auto' ? detectIntentMode(message, stats) : mode;
  const isEn = lang === 'en';

  if (resolvedMode === 'roast') {
    const enPool = [
      `Look at that screen, ${name}. ${stats.todayConsistency}% consistency today and ${stats.spentMinutes} minutes logged out of ${stats.targetMinutes}m. Even a loading spinner works harder than your current pace. Yesterday was ${stats.yesterdayConsistency}% — did that disciplined version of you go on vacation? Hit Start on "${focusTask}" right now.`,
      `${stats.pendingToday} tasks still staring at you, ${stats.failedToday} failed, and here you are chatting instead of executing. Your dreams are asking for a transfer to someone who actually clicks Start. Drop the excuses and give "${focusTask}" 15 honest minutes.`,
      `Be honest, ${name} — if "I'll do it in 5 minutes" were a programming language, you'd be a senior architect by now. ${stats.doneToday}/${stats.totalToday} done isn't a sigma grind, it's a warm-up for regret. Open "${focusTask}" ${remHint ? `(${remHint})` : ''} and prove me wrong.`,
      `Your target was ${stats.targetMinutes} minutes and you've logged ${stats.spentMinutes}m. Even Internet Explorer finishes things faster. Stop watching the clock, lock in, and finish "${focusTask}" before talking to me again!`,
    ];
    const mixPool = [
      `Oye ${name}, zara apna dashboard to dekho! Aaj ${stats.todayConsistency}% consistency aur sirf ${stats.spentMinutes} minute kaam (${stats.targetMinutes}m target mein se). Kal ${stats.yesterdayConsistency}% mar kar aaj bilkul "kal se pakka" wale uncle ban gaye ho. Chup chaap "${focusTask}" par Start dabao!`,
      `${stats.pendingToday} tasks tumhara munh dekh rahe hain, ${stats.failedToday} fail ho chuke, aur tum yahan chai-shai ki gupshup karne aa gaye ho. Agar "bas 5 minute baad" koi degree hoti to tum gold medalist hote! Utho, phone side pe rakho aur "${focusTask}" shuru karo.`,
      `Sachi baat bolun ${name}? ${stats.doneToday}/${stats.totalToday} done ke sath sigma edits dekhna band karo! Dream life LinkedIn scroll karne se nahi milti — roz mehnat karne se milti hai. Abhi 15 minute ke liye "${focusTask}" ${remHint ? `(${remHint})` : ''} pakro aur mujhe ghalat sabit karo.`,
      `Bhai ${stats.spentMinutes}m logged?! Itni der mein to VS Code bhi extensions update nahi karta jitni der tum shuru karne mein laga rahe ho! Chalo shabash, apna ego side pe rakho aur "${focusTask}" khatam karke wapas aao.`,
      `Zara sharam karo ${name} — ${stats.yesterdayConsistency}% se seedha ${stats.todayConsistency}% pe land kiya hai, koi crash-landing thi kya? Koi baat nahi, izzat abhi bhi bach sakti hai: "${focusTask}" par abhi timer on karo aur 1 task tick maro!`,
    ];
    return { reply: pickNonRepeating(isEn ? enPool : mixPool, recentBot), resolvedMode };
  }

  if (resolvedMode === 'support') {
    const enPool = [
      `Take a deep breath, ${name}. I hear you, and it's completely okay to feel heavy or exhausted right now. One slow day (${stats.todayConsistency}%) does not erase how far you've come — remember you hit ${stats.yesterdayConsistency}% yesterday. Drink a glass of water, drop the guilt, and let's just pick ONE tiny 5-minute step together whenever you're ready.`,
      `You don't have to carry the whole mountain today, ${name}. Even the strongest builders hit days where motivation disappears and everything feels loud. You're not broken, and you're not behind — you're human. Rest for 10 guilt-free minutes, then check off just one small win like "${focusTask}". I'm right here with you.`,
      `It's hard working alone and fighting silent pressure every day. I'm genuinely glad you said how you feel instead of bottling it up. Forget the ${stats.failedToday} failed or missed items — forgive yourself for today and tell me what's weighing on you most right now.`,
    ];
    const mixPool = [
      `Aik gehri saans lo ${name}, aur thora relax karo. Agar aaj dil bhari hai ya thakawat ho rahi hai, to ye bilkul normal hai — insaan ho, machine nahi. Aik slow din (${stats.todayConsistency}%) tumhari sari pichli mehnat mita nahi sakta; kal tumne khud ${stats.yesterdayConsistency}% kiya tha. Paani piyo, apne aap par sakhti kam karo, aur main yahin hoon — jo baat pareshan kar rahi hai khul kar batao.`,
      `Koi baat nahi yar ${name}. Har roz 100% energy nahi hoti, aur akele struggle karna waqai thaka deta hai. Jo miss ho gaya ya fail ho gaya (${stats.failedToday}), usko yahin chhor do. 10 minute ka break lo bina kisi guilt ke — uske baad agar himmat ho to sirf "${focusTask}" ke 5 minute try kar lena. Tum akelay nahi ho.`,
      `Suno ${name}, haarne ka ehsaas aarzi hota hai, lekin tumhara hosla permanent hai. Aaj ka din agar mushkil guzar raha hai to khud ko judge mat karo. Thora rukna quit karna nahi hota. Chaho to sirf apna mood share karo, kaam thori der baad bhi dekh lenge.`,
    ];
    return { reply: pickNonRepeating(isEn ? enPool : mixPool, recentBot), resolvedMode };
  }

  if (resolvedMode === 'guide') {
    const stepTwo = stats.nextDailyTitle
      ? isEn
        ? `2. Right after, grab a quick dopamine win by ticking off "${stats.nextDailyTitle}" in Daily Tasks.`
        : `2. Uske foran baad quick win ke liye Daily Tasks mein "${stats.nextDailyTitle}" tick mar lo.`
      : isEn
      ? `2. Take a strict 5-minute walk without your phone after the sprint.`
      : `2. Uske baad 5 minute ka phone-free break lo.`;

    const enPool = [
      `Here is your exact next move, ${name} (based on your live stats — ${stats.pendingToday} pending):\n1. Start a single focused 20–25 min sprint on "${focusTask}" ${remHint ? `(${remHint})` : ''}. Close every unrelated tab.\n${stepTwo}\n3. Don't plan all ${stats.totalToday} tasks at once — momentum comes AFTER starting the first one. Hit Start now!`,
      `Practical plan to beat overwhelm right now:\n• Pick ONE anchor task: "${focusTask}".\n• Shrink it: commit to just the first 10 minutes (or first 1 function/page).\n• Use the Start button so the live remaining-time bar keeps you anchored.\n• If a task genuinely can't happen today, mark it Failed honestly instead of letting it drain your mental energy.`,
    ];
    const mixPool = [
      `Simple aur practical game-plan dekho ${name} (${stats.pendingToday} tasks abhi baqi hain):\n1. Sab kuch bhool kar sirf "${focusTask}" ${remHint ? `(${remHint})` : ''} par 20–25 minute ka single timer lagao. Extra tabs aur phone mute kar do.\n${stepTwo}\n3. Saare ${stats.totalToday} tasks ek sath soch kar confuse mat ho — pehla task complete hote hi khud momentum ban jayega. Chalo Start dabao!`,
      `Agar focus nahi ban raha to ye 3-step formula try karo:\n• **2-Minute Rule**: "${focusTask}" ko sirf 5 minute ke liye kholo — brain ki resistance toot jayegi.\n• **Break it down**: poora task nahi, sirf uska pehla chota part solve karo.\n• **Honest tracking**: jo aaj waqai possible nahi, use Cross/Failed mark kar do taake dimagh clear rahe aur baqi pe full focus ho.`,
    ];
    return { reply: pickNonRepeating(isEn ? enPool : mixPool, recentBot), resolvedMode };
  }

  if (resolvedMode === 'tareef') {
    const enPool = [
      `Seriously proud of you, ${name}! ${stats.doneToday > 0 ? `Already ${stats.doneToday} tasks knocked out today (${stats.todayConsistency}% consistency)` : `You showed up, opened DevTracker, and took ownership of your day`}${stats.yesterdayConsistency >= 60 ? ` — plus ${stats.yesterdayConsistency}% yesterday!` : '.'}${stats.bestHabitStreak > 0 ? ` And that ${stats.bestHabitStreak}-day habit streak proves real discipline.` : ''} Keep respecting your own potential — you're built differently!`,
      `Hats off to your mindset, ${name}. Most people only talk about fixing their routine; you're actually tracking every minute and building real consistency. ${stats.doneToday}/${stats.totalToday} done today and still pushing — that's genuinely inspiring!`,
      `MashAllah, look at that dedication, ${name}! Quiet, focused, consistent — whether it's ${stats.spentMinutes}m logged or keeping your ${stats.yesterdayConsistency}% standard alive, your future self is going to thank you deeply for the work you're putting in today.`,
    ];
    const mixPool = [
      `MashAllah ${name}, dil khush kar diya tumne! ${stats.doneToday > 0 ? `Aaj already ${stats.doneToday} tasks complete kar chuke ho (${stats.todayConsistency}% consistency)` : `Tumne susti ke bajaye apna tracker khola aur aaj ke din ki zimmedari li — yahi sab se bara step hai`}${stats.yesterdayConsistency >= 60 ? ` aur kal bhi zabardast ${stats.yesterdayConsistency}% mara tha!` : '.'}${stats.bestHabitStreak > 0 ? ` Aur ${stats.bestHabitStreak} din ki habit streak kamal hai!` : ''} Shabash — isi tarah quietly level up karte raho!`,
      `Waqai tareef banti hai tumhari ${name}! Boht kam log hote hain jo roz apna hisab rakhte hain aur khud ko behtar banane ki koshish karte hain. Tumhari ye discipline aur mehnat aik din sab ko nazar aayegi. Proud of you!`,
      `Kamaal hai yar ${name}! ${stats.doneToday}/${stats.totalToday} done aur ${stats.spentMinutes}m focused effort — choti choti jeet hi bare logon ki pehchan hoti hai. Apni peeth thapthapao, tum bilkul sahi track par ho!`,
    ];
    return { reply: pickNonRepeating(isEn ? enPool : mixPool, recentBot), resolvedMode };
  }

  if (resolvedMode === 'wisdom') {
    const enPool = [
      `Remember this quiet truth, ${name}: you don't need applause while building in silence. Roots grow underground in complete darkness long before anyone sees the fruit. Stay patient, stay honest with your effort, and keep showing up.`,
      `Good reminder for today: discipline is actually the highest form of self-respect. Every small promise you keep to yourself — even ticking one tiny daily box — builds unshakable confidence.`,
      `Compare yourself only to who you were yesterday. Yesterday was ${stats.yesterdayConsistency}%. Whether today ends higher or teaches you a lesson, every honest day adds strength to your character.`,
    ];
    const mixPool = [
      `Aik khoobsurat baat yaad rakhna ${name}: darakht ki jarein andhere mein mazboot hoti hain, phal baad mein duniya ko nazar aata hai. Agar aaj tumhari mehnat kisi ko dikh nahi rahi to ghabrana mat — Allah aur waqt dono khamosh mehnat ka behtareen silaa dete hain.`,
      `Zindagi ka aik simple usool hai: jo insan khud se kiye hue chote chote waade pooray karta hai — chahe aik daily task hi tick karna ho — uska apne upar aetemaad itna mazboot ho jata hai ke phir bari se bari mushkil bhi choti lagti hai.`,
      `Apna muqabla kisi doosre se mat karo ${name}, sirf apne kal se karo (kal ${stats.yesterdayConsistency}% tha). Sabr, shukr aur musalsal koshish — ye teen cheezein insan ko har manzil tak pohancha deti hain.`,
    ];
    return { reply: pickNonRepeating(isEn ? enPool : mixPool, recentBot), resolvedMode };
  }

  // Default: motivate
  const enPool = [
    `Lock in, ${name}! Right now ${stats.pendingToday} tasks are standing between today and a victory you'll sleep proud of. Nobody is coming to save your schedule — YOU are the builder. Start "${focusTask}" right now and turn ${stats.todayConsistency}% into something unstoppable!`,
    `Yesterday you posted ${stats.yesterdayConsistency}%. Today is your chance to prove that wasn't luck — it's who you are. One focused sprint on "${focusTask}", one checkbox ticked, one distraction ignored. Let's go!`,
    `Hard days create high-level people, ${name}. When you work even though you don't feel like it, that's where real sigma discipline is forged. Claim "${focusTask}" right now!`,
  ];
  const mixPool = [
    `Lock in ho jao ${name}! Sirf ${stats.pendingToday} tasks tumhare aur aik proud, sukoon bhari neend ke darmiyan khare hain. Koi aur tumhara future banane nahi aayega — tum hi apne hero ho. Abhi "${focusTask}" par Start dabao aur ${stats.todayConsistency}% ko ooper le jao!`,
    `Kal tumne ${stats.yesterdayConsistency}% dikhaya tha — aaj sabit karo ke wo tukka nahi, tumhara standard hai! Duniya ko baaton se nahi, apni consistency se jawab do. Pehla war "${focusTask}" par — chalo shuru karo!`,
    `Jab dil na kare aur phir bhi banda kaam kare — asli champion wahan banta hai ${name}! Akelay kaam karna mushkil zaroor hai, lekin manzil par sab se zyada maza bhi usi ko aata hai. Utho aur "${focusTask}" finish karo!`,
  ];
  return { reply: pickNonRepeating(isEn ? enPool : mixPool, recentBot), resolvedMode };
}

async function callGeminiIfConfigured(message, mode, lang, stats, history) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !String(apiKey).trim()) return null;

  const resolvedMode = mode === 'auto' ? detectIntentMode(message, stats) : mode;
  const modeGuidance = {
    roast:
      'Give a hilarious, brutally honest, witty roast ("ganda bist") about procrastination and their live stats — keep it sharp and motivating, zero slurs, hate speech, or self-harm.',
    motivate: 'Deliver fierce, disciplined, grounded motivation pushing them to lock in immediately.',
    guide: 'Give crisp, actionable, step-by-step developer & productivity guidance naming their exact next task.',
    support: 'Be deeply warm, empathetic, calming, and emotionally supportive without lecturing.',
    tareef: 'Give heartfelt, energizing praise and appreciation ("tareef") grounded in their actual progress.',
    wisdom: 'Share calm, thoughtful, timeless good words ("achi batain") about patience, focus, and growth.',
  };

  const langRule =
    lang === 'en'
      ? 'Respond in crisp, natural English.'
      : 'Respond in natural, expressive Roman Urdu mixed lightly with English (Pakistani developer tone).';

  const systemPrompt = [
    'You are DevTracker AI Coach, a personal accountability companion inside a productivity app.',
    langRule,
    `Current mode: ${resolvedMode}. ${modeGuidance[resolvedMode] || modeGuidance.motivate}`,
    `User live stats: name=${stats.firstName || 'User'}, todayConsistency=${stats.todayConsistency}%, yesterdayConsistency=${stats.yesterdayConsistency}%, doneToday=${stats.doneToday}/${stats.totalToday}, failedToday=${stats.failedToday}, pendingToday=${stats.pendingToday}, timeLogged=${stats.spentMinutes}m/${stats.targetMinutes}m, nextTimedTask="${stats.nextTimedTitle || 'None'}", nextDailyTask="${stats.nextDailyTitle || 'None'}", bestHabitStreak=${stats.bestHabitStreak}d.`,
    'Keep replies concise (2 to 4 punchy sentences or 3 crisp bullets) so they also sound great when spoken aloud via text-to-speech. Never use markdown tables or excessive emojis.',
  ].join(' ');

  const contents = [
    ...history.slice(-6).map((h) => ({
      role: h.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: String(h.text || '') }],
    })),
    { role: 'user', parts: [{ text: String(message || '') }] },
  ];

  try {
    const resp = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(
        apiKey.trim()
      )}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents,
          generationConfig: { temperature: 0.9, maxOutputTokens: 260 },
        }),
      }
    );

    if (!resp.ok) return null;
    const data = await resp.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text || !String(text).trim()) return null;
    return { reply: String(text).trim(), resolvedMode };
  } catch {
    return null;
  }
}

router.get('/status', (_req, res) => {
  res.json({
    engine: process.env.GEMINI_API_KEY ? 'gemini' : 'local-smart',
    modes: VALID_MODES,
  });
});

router.post('/chat', async (req, res, next) => {
  try {
    const ownerId = req.user?.id || 'guest';
    const userName = req.user?.name || '';
    const {
      message = '',
      mode = 'auto',
      language = 'mix', // 'mix' (Roman Urdu + English) | 'en'
      history = [],
    } = req.body || {};

    const cleanMessage = String(message || '').trim();
    if (!cleanMessage) {
      return res.status(400).json({ message: 'Message is required.' });
    }

    const cleanMode = VALID_MODES.includes(mode) ? mode : 'auto';
    const cleanLang = language === 'en' ? 'en' : 'mix';
    const stats = await gatherLiveContext(ownerId, userName);

    const geminiResult = await callGeminiIfConfigured(
      cleanMessage,
      cleanMode,
      cleanLang,
      stats,
      Array.isArray(history) ? history : []
    );

    if (geminiResult) {
      return res.json({
        reply: geminiResult.reply,
        detectedMode: geminiResult.resolvedMode,
        language: cleanLang,
        engine: 'gemini',
        stats,
      });
    }

    const localResult = generateLocalSmartReply(
      cleanMessage,
      cleanMode,
      cleanLang,
      stats,
      Array.isArray(history) ? history : []
    );

    return res.json({
      reply: localResult.reply,
      detectedMode: localResult.resolvedMode,
      language: cleanLang,
      engine: 'local-smart',
      stats,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
