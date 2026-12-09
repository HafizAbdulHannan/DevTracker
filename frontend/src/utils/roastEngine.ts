import {
  ConsistencyMetrics,
  DailyTask,
  HabitItem,
  RoastIntensity,
  RoastPersona,
} from '../types';

export interface RoastContextInput {
  userName: string;
  metrics: ConsistencyMetrics;
  tasks: DailyTask[];
  habits: HabitItem[];
  persona: RoastPersona;
  intensity: RoastIntensity;
  focusMode?: 'general' | 'lowest-task' | 'habits' | 'motivate';
}

export function generateStatRoast(input: RoastContextInput): {
  text: string;
  lowestTaskName?: string;
} {
  const { userName, metrics, tasks, habits, persona, intensity, focusMode = 'general' } = input;
  const firstName = userName.split(' ')[0] || 'Dev';
  const lowest = metrics.underInvestedTasks[0] ?? metrics.lowestTask;
  const top = metrics.topTask;
  const incompleteCount = tasks.filter((t) => !t.completed).length;
  const totalBadHabits = habits.filter((h) => h.type === 'remove').length;
  const brokenOrLowHabit = [...habits].sort((a, b) => a.streakDays - b.streakDays)[0];

  if (focusMode === 'motivate') {
    const motivationalLines = [
      `Alright ${firstName}, dropping the sarcasm for a second. You already logged ${metrics.totalMinutesSpent} minutes today and hold a ${metrics.currentStreakDays}-day peak streak. Pick "${lowest?.title ?? 'your next task'}", run one clean 25-minute block, and push that ${metrics.overallScore}% consistency straight into the S-tier.`,
      `Listen ${firstName}: "${top?.title ?? 'your top focus'}" proves you can lock in when it counts. Don't let ${incompleteCount} unfinished task${incompleteCount === 1 ? '' : 's'} define your day. Small honest commits beat grand plans every single time.`,
    ];
    return {
      text: motivationalLines[Math.floor(Math.random() * motivationalLines.length)],
      lowestTaskName: lowest?.title,
    };
  }

  if (focusMode === 'lowest-task' && lowest) {
    const gap = Math.max(0, lowest.targetMinutes - lowest.spentMinutes);
    const byPersona: Record<RoastPersona, Record<RoastIntensity, string>> = {
      'senior-dev': {
        mild: `${firstName}, you spent only ${lowest.spentMinutes} minutes on "${lowest.title}" out of your ${lowest.targetMinutes}-minute target. That is barely enough time for VS Code to finish indexing.`,
        savage: `Hold on ${firstName}. ${lowest.spentMinutes} minutes on "${lowest.title}"? You planned ${lowest.targetMinutes} minutes and dipped ${gap} minutes early. Even a console.log takes longer to debug than that effort.`,
        nuclear: `Emergency PR review for ${firstName}: "${lowest.title}" has ${lowest.spentMinutes} whole minutes logged against a ${lowest.targetMinutes}-minute budget. That is not a work session, that is an accidental mouse click. Close distractions and ship it right now.`,
      },
      'desi-uncle': {
        mild: `Beta ${firstName}, only ${lowest.spentMinutes} minutes on "${lowest.title}"? Chai takes longer to boil than this! Put in the remaining ${gap} minutes and make your future self proud.`,
        savage: `Wah ${firstName}, wah! ${lowest.spentMinutes} minutes on "${lowest.title}" and you want a senior developer package? Sit down, skip the scrolling, and finish those ${gap} minutes!`,
        nuclear: `Bas kar do ${firstName}! You planned ${lowest.targetMinutes} minutes for "${lowest.title}" and gave it ${lowest.spentMinutes} minutes?! Close every distraction and complete those ${gap} minutes right now!`,
      },
      'tech-lead': {
        mild: `Standup check-in, ${firstName}: "${lowest.title}" is sitting at ${lowest.spentMinutes} of ${lowest.targetMinutes} minutes. Let's unblock it before end of day.`,
        savage: `In today's sprint retro, ${firstName} allocated ${lowest.targetMinutes} minutes to "${lowest.title}" and delivered ${lowest.spentMinutes} minutes of pure vibes. Are we shipping software or collecting sticky notes?`,
        nuclear: `Red alert on the board, ${firstName}. "${lowest.title}" is 90% excuses and ${lowest.spentMinutes} minutes of actual execution. Start the timer right now.`,
      },
      'tough-coach': {
        mild: `${firstName}, "${lowest.title}" only got ${lowest.spentMinutes} minutes today. You promised yourself ${lowest.targetMinutes}. Keep your word to yourself.`,
        savage: `Look at the numbers, ${firstName}. ${lowest.spentMinutes} minutes on "${lowest.title}". You don't have a time problem, you have a starting problem. Give me 20 focused minutes, no negotiation.`,
        nuclear: `Zero sympathy today, ${firstName}! You put "${lowest.title}" on your own list for ${lowest.targetMinutes} minutes and walked away after ${lowest.spentMinutes}. Discipline is doing it when the hype is dead. Hit start!`,
      },
    };
    return { text: byPersona[persona][intensity], lowestTaskName: lowest.title };
  }

  if (focusMode === 'habits') {
    const habitName = brokenOrLowHabit?.name ?? 'your core habit';
    const streak = brokenOrLowHabit?.streakDays ?? 0;
    const text =
      persona === 'desi-uncle'
        ? `Aray ${firstName}, "${habitName}" is sitting on a ${streak}-day streak while you're tracking ${totalBadHabits} habits to remove. Protect your daily streak today!`
        : `${firstName}, your habit radar shows "${habitName}" at just ${streak} days, with habit consistency at ${metrics.habitMakerRate}%. You know the trigger and you wrote the plan—protect your streak today.`;
    return { text, lowestTaskName: habitName };
  }

  const score = metrics.overallScore;
  if (score >= 85) {
    const highLines: Record<RoastPersona, string> = {
      'senior-dev': `${firstName} sitting at ${score}% consistency (Grade ${metrics.grade}) with ${metrics.totalMinutesSpent} minutes logged. Suspiciously clean—did you actually write tests or just check boxes? Respect though.`,
      'desi-uncle': `Mashallah ${firstName}, ${score}% consistency and Grade ${metrics.grade}! Still, don't celebrate too early—"${lowest?.title ?? 'your lowest task'}" only has ${lowest?.spentMinutes ?? 0} minutes. Finish that too!`,
      'tech-lead': `Solid velocity ${firstName}: ${score}% consistency and ${metrics.totalMinutesSpent} focused minutes. Production looks stable, though "${lowest?.title ?? 'one ticket'}" is still lagging at ${lowest?.spentMinutes ?? 0} minutes.`,
      'tough-coach': `Grade ${metrics.grade} at ${score}%! That's real discipline, ${firstName}. Now defend the standard tomorrow.`,
    };
    return { text: highLines[persona], lowestTaskName: lowest?.title };
  }

  const generalRoasts: Record<RoastPersona, Record<RoastIntensity, string>> = {
    'senior-dev': {
      mild: `Hey ${firstName}, your consistency is ${score}% (Grade ${metrics.grade}) with ${incompleteCount} open tasks. "${lowest?.title ?? 'your weakest task'}" only got ${lowest?.spentMinutes ?? 0} minutes. Tighten up the loop.`,
      savage: `${firstName}, ${score}% consistency? Grade ${metrics.grade}? You logged ${metrics.totalMinutesSpent} minutes total, yet "${lowest?.title ?? 'your neglected task'}" received a majestic ${lowest?.spentMinutes ?? 0} minutes. Your backlog has more unmerged promises than an abandoned repo.`,
      nuclear: `Compiler warning for ${firstName}: Consistency crashed to ${score}% (Grade ${metrics.grade}). ${incompleteCount} tasks are still pending and "${lowest?.title ?? 'your priority task'}" got ${lowest?.spentMinutes ?? 0} minutes! Close distractions and execute for 30 straight minutes!`,
    },
    'desi-uncle': {
      mild: `Suno ${firstName}, consistency is ${score}% today. Not bad, not great—like lukewarm chai. Give "${lowest?.title ?? 'that pending task'}" real attention instead of ${lowest?.spentMinutes ?? 0} minutes.`,
      savage: `Haye ${firstName}! ${score}% consistency and Grade ${metrics.grade}?! You spent only ${lowest?.spentMinutes ?? 0} minutes on "${lowest?.title ?? 'your task'}" while ${incompleteCount} tasks are still waiting. Focus karo beta!`,
      nuclear: `Bas kar do ${firstName}! ${score}% consistency! You built a whole tracker to track yourself NOT doing "${lowest?.title ?? 'the hard task'}" (${lowest?.spentMinutes ?? 0} mins logged)! Lock in right now!`,
    },
    'tech-lead': {
      mild: `Status report ${firstName}: ${score}% consistency, ${metrics.timeHonestyRate}% of your time goal hit. Let's close the ${incompleteCount} remaining items before standup.`,
      savage: `Look at this burn-down chart, ${firstName}. ${score}% consistency and only ${lowest?.spentMinutes ?? 0} minutes on "${lowest?.title ?? 'a key deliverable'}". At this velocity, we'll ship in 2029.`,
      nuclear: `Critical incident opened against ${firstName}'s calendar: Grade ${metrics.grade} (${score}%). "${lowest?.title ?? 'Critical task'}" is starving at ${lowest?.spentMinutes ?? 0} minutes. Kill every distracting tab and ship one block right now.`,
    },
    'tough-coach': {
      mild: `${firstName}, you're at ${score}% consistency right now. Close the gap on "${lowest?.title ?? 'your hardest task'}"—${lowest?.spentMinutes ?? 0} minutes won't build the person you want to become.`,
      savage: `Grade ${metrics.grade} at ${score}%, ${firstName}. Feelings don't move the needle—minutes do. "${lowest?.title ?? 'That task'}" is sitting at ${lowest?.spentMinutes ?? 0} minutes because you avoided the hard part. Attack it now.`,
      nuclear: `Wake up ${firstName}! ${score}% consistency is NOT your ceiling! You've got ${incompleteCount} unfinished tasks staring at you and ${lowest?.spentMinutes ?? 0} minutes on "${lowest?.title ?? 'your key block'}". Lock in and take back your day!`,
    },
  };

  return { text: generalRoasts[persona][intensity], lowestTaskName: lowest?.title };
}

export function speakText(
  text: string,
  options: {
    rate?: number;
    pitch?: number;
    voiceURI?: string;
    onStart?: () => void;
    onEnd?: () => void;
    onError?: () => void;
  } = {}
): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    options.onError?.();
    return false;
  }

  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = options.rate ?? 1.0;
    utterance.pitch = options.pitch ?? 1.0;

    const voices = window.speechSynthesis.getVoices();
    if (options.voiceURI) {
      const match = voices.find((v) => v.voiceURI === options.voiceURI);
      if (match) utterance.voice = match;
    } else if (voices.length > 0) {
      const preferred =
        voices.find((v) => /^en/i.test(v.lang) && /(natural|online|google|aria|guy|david|zira)/i.test(v.name)) ||
        voices.find((v) => v.lang.startsWith('en'));
      if (preferred) utterance.voice = preferred;
    }

    utterance.onstart = () => options.onStart?.();
    utterance.onend = () => options.onEnd?.();
    utterance.onerror = () => options.onError?.();
    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    options.onError?.();
    return false;
  }
}

export function stopSpeaking(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}
