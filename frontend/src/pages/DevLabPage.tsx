import { useEffect, useRef, useState } from 'react';
import {
  Activity,
  Award,
  Bug,
  Code2,
  Coffee,
  Copy,
  Download,
  Headphones,
  Play,
  Plus,
  RotateCcw,
  Square,
  Terminal as TerminalIcon,
  Trash2,
  Volume2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTracker } from '../context/TrackerContext';
import { AUTHENTIC_QUOTES } from '../data/quotes';
import { generateStatRoast, speakText } from '../utils/roastEngine';
import { soundEngine, SoundscapeType } from '../utils/soundEngine';
import { CodeJournalEntry } from '../types';
import { formatMinutesHuman } from '../utils/consistency';

interface CliLine {
  id: string;
  kind: 'cmd' | 'out' | 'ok' | 'warn';
  text: string;
}

const SOUNDSCAPES: { id: SoundscapeType; label: string; desc: string }[] = [
  { id: 'brown-noise', label: 'Deep Brown Noise', desc: 'Smooths out background distractions' },
  { id: 'rain', label: 'Soft Rain', desc: 'Gentle rainfall texture' },
  { id: 'lofi-drone', label: 'Warm Synth Pad', desc: 'Subtle ambient focus drone' },
  { id: 'binaural-focus', label: '40Hz Gamma Focus', desc: 'Stereo focus wave (headphones)' },
];

const RUBBER_DUCK_PROMPTS = [
  'Walk me through the exact line where the data first differs from what you expected. Have you logged the value right before that branch?',
  'If you reproduced this issue in 10 lines with zero dependencies, which async step, state variable, or condition would break first?',
  'Check your assumptions: could the object be undefined, mutated in place, or stale inside an effect closure?',
  'What changed right before this broke—types, env config, API payload shape, or caching?',
];

export function DevLabPage() {
  const { currentUser } = useAuth();
  const {
    workspace,
    metrics,
    addTask,
    addRoastEntry,
    addCodeJournalEntry,
    deleteCodeJournalEntry,
    recordPomodoroCompletion,
    logBurnoutBreak,
    pushToast,
  } = useTracker();

  const [activeTab, setActiveTab] = useState<'cli' | 'focus' | 'duck' | 'burnout'>('cli');

  // CLI State
  const [cliLines, setCliLines] = useState<CliLine[]>([
    { id: 'init-1', kind: 'ok', text: 'DevTracker CLI v1.0 — Built in Pakistan by Hafiz Abdul Hannan' },
    { id: 'init-2', kind: 'out', text: 'Type "help", "neofetch", "status", "roast", or "quote --ur".' },
  ]);
  const [cliInput, setCliInput] = useState('');
  const [cmdHistory, setCmdHistory] = useState<string[]>([]);
  const [histCursor, setHistCursor] = useState(-1);
  const cliEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    cliEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [cliLines]);

  const appendCli = (entries: Omit<CliLine, 'id'>[]) => {
    setCliLines((prev) => [
      ...prev,
      ...entries.map((e, i) => ({ ...e, id: `${Date.now()}-${i}-${Math.random()}` })),
    ]);
  };

  const runCliCommand = (rawCmd: string) => {
    const trimmed = rawCmd.trim();
    if (!trimmed) return;
    setCmdHistory((prev) => [trimmed, ...prev.slice(0, 29)]);
    setHistCursor(-1);
    appendCli([{ kind: 'cmd', text: `$ ${trimmed}` }]);

    const parts = trimmed.split(/\s+/);
    const cmd = parts[0].toLowerCase();
    const rest = trimmed.slice(cmd.length).trim();

    if (cmd === 'clear') {
      setCliLines([]);
      return;
    }

    if (cmd === 'help') {
      appendCli([
        { kind: 'ok', text: 'DevTracker CLI Commands:' },
        { kind: 'out', text: '  status              -> Consistency grade & weakest task' },
        { kind: 'out', text: '  neofetch            -> Workspace system telemetry' },
        { kind: 'out', text: '  tasks               -> List daily tasks and time spent' },
        { kind: 'out', text: '  add <title>         -> Create a 45-min coding task' },
        { kind: 'out', text: '  habits              -> List Habit Maker & Remover streaks' },
        { kind: 'out', text: '  roast [--nuclear]   -> Speak a live AI roast from your stats' },
        { kind: 'out', text: '  quote [--ur | --en] -> Show an authentic Urdu or English quote' },
        { kind: 'out', text: '  whoami              -> Active profile details' },
        { kind: 'out', text: '  clear               -> Clear screen' },
      ]);
      return;
    }

    if (cmd === 'whoami') {
      appendCli([
        {
          kind: 'ok',
          text: `${currentUser?.name ?? 'Guest'} (@${currentUser?.username ?? 'guest'}) — ${
            currentUser?.title ?? 'Developer'
          }`,
        },
      ]);
      return;
    }

    if (cmd === 'status') {
      appendCli([
        {
          kind: 'ok',
          text: `Consistency: ${metrics.overallScore}% (Grade ${metrics.grade}) | Logged: ${metrics.totalMinutesSpent}m / ${metrics.totalMinutesTarget}m | Streak: ${metrics.currentStreakDays}d`,
        },
        {
          kind: metrics.underInvestedTasks.length > 0 ? 'warn' : 'ok',
          text:
            metrics.underInvestedTasks.length > 0
              ? `Low-time alert: "${metrics.underInvestedTasks[0].title}" (${metrics.underInvestedTasks[0].spentMinutes}m / ${metrics.underInvestedTasks[0].targetMinutes}m)`
              : 'All tasks are pacing cleanly.',
        },
      ]);
      return;
    }

    if (cmd === 'neofetch') {
      appendCli([
        { kind: 'ok', text: '   < / >  DEVTRACKER CONSISTENCY OS' },
        { kind: 'out', text: `   User:        ${currentUser?.name ?? 'Guest'} (@${currentUser?.username ?? 'guest'})` },
        { kind: 'out', text: `   Stack:       MERN Frontend (React 19 + TS + Tailwind v4)` },
        { kind: 'out', text: `   Consistency: ${metrics.overallScore}% [Grade ${metrics.grade}]` },
        { kind: 'out', text: `   Focus Time:  ${formatMinutesHuman(metrics.totalMinutesSpent)} today` },
        { kind: 'out', text: `   Origin:      Developed by Hafiz Abdul Hannan · Built in Pakistan` },
      ]);
      return;
    }

    if (cmd === 'tasks') {
      appendCli(
        workspace.tasks.map((t, i) => ({
          kind: t.completed ? 'ok' : t.spentMinutes < t.targetMinutes * 0.45 ? 'warn' : 'out',
          text: `[${i + 1}] ${t.completed ? '✔' : '○'} ${t.title} — ${t.spentMinutes}m / ${t.targetMinutes}m`,
        }))
      );
      return;
    }

    if (cmd === 'add') {
      if (!rest) {
        appendCli([{ kind: 'warn', text: 'Usage: add <task title>' }]);
        return;
      }
      addTask({
        title: rest,
        category: 'Coding',
        priority: 'high',
        targetMinutes: 45,
        isRoutine: false,
      });
      appendCli([{ kind: 'ok', text: `Added task "${rest}" (45m target).` }]);
      return;
    }

    if (cmd === 'habits') {
      appendCli(
        workspace.habits.map((h) => ({
          kind: h.type === 'make' ? 'ok' : 'warn',
          text: `[${h.type === 'make' ? 'MAKE' : 'CUT '}] ${h.name} — ${h.streakDays}d`,
        }))
      );
      return;
    }

    if (cmd === 'roast') {
      const intensity = rest.includes('nuclear') ? 'nuclear' : 'savage';
      const res = generateStatRoast({
        userName: currentUser?.name ?? 'Dev',
        metrics,
        tasks: workspace.tasks,
        habits: workspace.habits,
        persona: 'senior-dev',
        intensity,
        focusMode: metrics.underInvestedTasks.length > 0 ? 'lowest-task' : 'general',
      });
      addRoastEntry({
        text: res.text,
        persona: 'senior-dev',
        intensity,
        consistencyScoreAtTime: metrics.overallScore,
        lowestTaskName: res.lowestTaskName,
      });
      speakText(res.text);
      appendCli([{ kind: 'warn', text: `AI ROASTER: "${res.text}"` }]);
      return;
    }

    if (cmd === 'quote') {
      const wantUrdu = rest.includes('--ur');
      const pool = wantUrdu
        ? AUTHENTIC_QUOTES.filter((q) => q.urduText)
        : AUTHENTIC_QUOTES.filter((q) => q.language === 'en');
      const pick = pool[Math.floor(Math.random() * pool.length)];
      appendCli([
        { kind: 'ok', text: wantUrdu && pick.urduText ? pick.urduText : `"${pick.text}"` },
        { kind: 'out', text: `— ${pick.author}` },
      ]);
      return;
    }

    appendCli([{ kind: 'warn', text: `Unknown command "${cmd}". Type "help".` }]);
  };

  // Focus Soundscape + Pomodoro
  const [pomoDuration, setPomoDuration] = useState(25);
  const [pomoSecondsLeft, setPomoSecondsLeft] = useState(25 * 60);
  const [pomoRunning, setPomoRunning] = useState(false);
  const [linkedTaskId, setLinkedTaskId] = useState(workspace.tasks[0]?.id ?? '');
  const [activeSounds, setActiveSounds] = useState<Record<SoundscapeType, boolean>>({
    'brown-noise': false,
    rain: false,
    'lofi-drone': false,
    'binaural-focus': false,
  });
  const [soundVolumes, setSoundVolumes] = useState<Record<SoundscapeType, number>>({
    'brown-noise': 0.5,
    rain: 0.45,
    'lofi-drone': 0.35,
    'binaural-focus': 0.3,
  });

  useEffect(() => {
    if (!pomoRunning) return;
    const id = window.setInterval(() => {
      setPomoSecondsLeft((prev) => {
        if (prev <= 1) {
          setPomoRunning(false);
          recordPomodoroCompletion(linkedTaskId || undefined, pomoDuration);
          return pomoDuration * 60;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [pomoRunning, linkedTaskId, pomoDuration, recordPomodoroCompletion]);

  useEffect(() => () => soundEngine.stopAll(), []);

  const toggleSound = (id: SoundscapeType) => {
    const playing = soundEngine.toggleSoundscape(id, soundVolumes[id]);
    setActiveSounds((prev) => ({ ...prev, [id]: playing }));
  };

  const handleVolumeChange = (id: SoundscapeType, val: number) => {
    setSoundVolumes((prev) => ({ ...prev, [id]: val }));
    soundEngine.setVolume(id, val);
  };

  // Rubber Duck + Code Journal
  const [duckBugInput, setDuckBugInput] = useState('');
  const [duckMessages, setDuckMessages] = useState<{ role: 'user' | 'duck'; text: string }[]>([
    {
      role: 'duck',
      text: 'Explain your bug clearly in one or two sentences. I will challenge your hidden assumptions aloud.',
    },
  ]);
  const [jTitle, setJTitle] = useState('');
  const [jLang, setJLang] = useState('typescript');
  const [jTag, setJTag] = useState<CodeJournalEntry['tag']>('bug-fix');
  const [jCode, setJCode] = useState('');
  const [jRootCause, setJRootCause] = useState('');

  const askRubberDuck = (e: React.FormEvent) => {
    e.preventDefault();
    if (!duckBugInput.trim()) return;
    const userPrompt = duckBugInput.trim();
    const reply =
      userPrompt.toLowerCase().includes('undefined') || userPrompt.toLowerCase().includes('null')
        ? 'An undefined or null path! Where does that value get initialized, and could an async request settle after the component first renders?'
        : RUBBER_DUCK_PROMPTS[duckMessages.length % RUBBER_DUCK_PROMPTS.length];

    setDuckMessages((prev) => [
      ...prev,
      { role: 'user', text: userPrompt },
      { role: 'duck', text: reply },
    ]);
    speakText(reply, { rate: 1.02 });
    setDuckBugInput('');
  };

  const handleAddJournal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!jTitle.trim() || !jCode.trim()) return;
    addCodeJournalEntry({
      title: jTitle.trim(),
      language: jLang,
      tag: jTag,
      code: jCode.trim(),
      rootCause: jRootCause.trim() || 'Documented for future reference.',
    });
    setJTitle('');
    setJCode('');
    setJRootCause('');
  };

  // Burnout & Trophy Card
  const burnoutScore = Math.min(
    100,
    Math.max(
      12,
      workspace.burnoutSignals.lateNightSessions * 18 +
        workspace.burnoutSignals.contextSwitchesToday * 6 -
        workspace.burnoutSignals.breaksTakenToday * 11 +
        18
    )
  );
  const burnoutLevel =
    burnoutScore >= 70 ? 'High Load' : burnoutScore >= 45 ? 'Moderate Load' : 'Healthy Flow';

  const downloadTrophyCard = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = 630;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, 1200, 630);
    ctx.fillStyle = '#2563EB';
    ctx.fillRect(0, 0, 1200, 14);
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 2;
    ctx.strokeRect(36, 44, 1128, 548);

    ctx.fillStyle = '#2563EB';
    ctx.font = '700 20px "Space Grotesk", sans-serif';
    ctx.fillText('DEVTRACKER · DEVELOPER CONSISTENCY CARD', 80, 108);

    ctx.fillStyle = '#0F172A';
    ctx.font = '700 46px "Space Grotesk", sans-serif';
    ctx.fillText(currentUser?.name ?? 'DevTracker Builder', 80, 180);

    ctx.fillStyle = '#64748B';
    ctx.font = '500 20px "JetBrains Mono", monospace';
    ctx.fillText(
      `@${currentUser?.username ?? 'dev'} · ${currentUser?.title ?? 'Software Developer'}`,
      80,
      222
    );

    const stats = [
      { label: 'CONSISTENCY GRADE', value: `${metrics.grade} (${metrics.overallScore}%)` },
      { label: 'PEAK STREAK', value: `${metrics.currentStreakDays} DAYS` },
      { label: 'TODAY FOCUS', value: formatMinutesHuman(metrics.totalMinutesSpent) },
    ];
    stats.forEach((st, idx) => {
      const x = 80 + idx * 355;
      ctx.fillStyle = '#F8FAFC';
      ctx.fillRect(x, 285, 330, 165);
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 2;
      ctx.strokeRect(x, 285, 330, 165);
      ctx.fillStyle = '#64748B';
      ctx.font = '600 14px "JetBrains Mono", monospace';
      ctx.fillText(st.label, x + 26, 330);
      ctx.fillStyle = '#2563EB';
      ctx.font = '700 36px "Space Grotesk", sans-serif';
      ctx.fillText(st.value, x + 26, 398);
    });

    ctx.fillStyle = '#475569';
    ctx.font = '500 16px "JetBrains Mono", monospace';
    ctx.fillText('Developed by Hafiz Abdul Hannan · Built in Pakistan', 80, 550);

    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = `devtracker-trophy-${currentUser?.username ?? 'dev'}.png`;
    a.click();
    pushToast({ title: 'Trophy Card saved', description: 'Clean 1200×630 PNG ready to share.', tone: 'success' });
  };

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-10 space-y-8">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-ink">Developer Lab</h1>
          <p className="text-sm text-ink-secondary mt-1">
            Interactive CLI, procedural Web Audio focus synth, speaking Rubber Duck debugger, Code
            Journal, and Trophy Card exporter.
          </p>
        </div>

        <div className="flex flex-wrap gap-1 rounded-xl border border-subtle bg-surface p-1">
          {(
            [
              { id: 'cli', label: 'CLI Terminal', icon: TerminalIcon },
              { id: 'focus', label: 'Synth & Pomodoro', icon: Headphones },
              { id: 'duck', label: 'Duck & Journal', icon: Bug },
              { id: 'burnout', label: 'Burnout & Card', icon: Award },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer transition-colors ${
                  activeTab === t.id
                    ? 'bg-blue-600 text-white'
                    : 'text-ink-secondary hover:text-ink'
                }`}
              >
                <Icon className="h-3.5 w-3.5" /> {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: CLI (Always crisp dark slate terminal surface) */}
      {activeTab === 'cli' ? (
        <div
          data-theme="dark"
          className="rounded-2xl border border-slate-800 bg-slate-950 text-slate-100 overflow-hidden shadow-lg"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-slate-900 px-5 py-3">
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-slate-600" />
              <span className="h-2.5 w-2.5 rounded-full bg-slate-600" />
              <span className="h-2.5 w-2.5 rounded-full bg-blue-500" />
              <span className="ml-2 font-mono-code text-xs text-slate-400">
                {currentUser?.username ?? 'dev'}@devtracker:~
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {['neofetch', 'status', 'tasks', 'roast', 'quote --ur'].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => runCliCommand(preset)}
                  className="rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1 font-mono-code text-[11px] text-blue-300 hover:border-blue-500 cursor-pointer"
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          <div className="h-[400px] overflow-y-auto p-5 font-mono-code text-xs sm:text-sm space-y-1.5">
            {cliLines.map((line) => (
              <div
                key={line.id}
                className={`whitespace-pre-wrap leading-relaxed ${
                  line.kind === 'cmd'
                    ? 'text-blue-400 font-semibold pt-2'
                    : line.kind === 'ok'
                    ? 'text-emerald-400'
                    : line.kind === 'warn'
                    ? 'text-amber-300'
                    : 'text-slate-300'
                }`}
              >
                {line.text}
              </div>
            ))}
            <div ref={cliEndRef} />
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              runCliCommand(cliInput);
              setCliInput('');
            }}
            className="flex items-center gap-2 border-t border-slate-800 bg-slate-900 px-5 py-3.5 font-mono-code"
          >
            <span className="text-blue-400 font-bold">$</span>
            <input
              type="text"
              value={cliInput}
              onChange={(e) => setCliInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowUp' && cmdHistory.length > 0) {
                  e.preventDefault();
                  const next = Math.min(cmdHistory.length - 1, histCursor + 1);
                  setHistCursor(next);
                  setCliInput(cmdHistory[next]);
                } else if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  const next = histCursor - 1;
                  setHistCursor(next);
                  setCliInput(next >= 0 ? cmdHistory[next] : '');
                }
              }}
              placeholder="Type a command (help, add Ship auth, roast, quote --ur)..."
              className="flex-1 bg-transparent text-xs sm:text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none"
            />
            <button
              type="submit"
              className="rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-500 cursor-pointer"
            >
              Run
            </button>
          </form>
        </div>
      ) : null}

      {/* TAB 2: FOCUS SYNTH + POMODORO */}
      {activeTab === 'focus' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-6 rounded-2xl card-clean p-6 sm:p-8 flex flex-col justify-between gap-6">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-ink">Focus Pomodoro</h2>
              <span className="rounded-lg bg-brand-soft px-2.5 py-1 font-mono-code text-xs font-semibold text-brand">
                {workspace.pomodoroSessionsCompleted} sprints
              </span>
            </div>

            <div className="flex gap-2">
              {[25, 50, 90].map((mins) => (
                <button
                  key={mins}
                  type="button"
                  onClick={() => {
                    setPomoRunning(false);
                    setPomoDuration(mins);
                    setPomoSecondsLeft(mins * 60);
                  }}
                  className={`rounded-xl px-3.5 py-1.5 font-mono-code text-xs font-semibold border cursor-pointer ${
                    pomoDuration === mins
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-surface-raised border-subtle text-ink-secondary'
                  }`}
                >
                  {mins}m
                </button>
              ))}
            </div>

            <div className="py-4 text-center">
              <p className="font-mono-code text-6xl font-bold text-ink">
                {String(Math.floor(pomoSecondsLeft / 60)).padStart(2, '0')}:
                {String(pomoSecondsLeft % 60).padStart(2, '0')}
              </p>
            </div>

            <div className="space-y-4">
              <select
                value={linkedTaskId}
                onChange={(e) => setLinkedTaskId(e.target.value)}
                className="w-full rounded-xl border border-subtle bg-surface-raised px-3.5 py-2 text-xs text-ink"
              >
                <option value="">Standalone focus session</option>
                {workspace.tasks.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title} ({t.spentMinutes}m / {t.targetMinutes}m)
                  </option>
                ))}
              </select>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setPomoRunning((r) => !r)}
                  className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 py-3 text-sm font-semibold text-white hover:bg-blue-700 cursor-pointer"
                >
                  {pomoRunning ? (
                    <>
                      <Square className="h-4 w-4 fill-current" /> Pause
                    </>
                  ) : (
                    <>
                      <Play className="h-4 w-4 fill-current" /> Start Focus
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPomoRunning(false);
                    setPomoSecondsLeft(pomoDuration * 60);
                  }}
                  className="rounded-xl border border-subtle bg-surface-raised p-3 text-ink-secondary hover:text-ink cursor-pointer"
                  aria-label="Reset"
                >
                  <RotateCcw className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 rounded-2xl card-clean p-6 sm:p-8 space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-lg font-bold text-ink">Focus Soundscapes</h2>
                <p className="text-xs text-ink-muted">Procedural Web Audio — works offline</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  soundEngine.stopAll();
                  setActiveSounds({
                    'brown-noise': false,
                    rain: false,
                    'lofi-drone': false,
                    'binaural-focus': false,
                  });
                }}
                className="rounded-lg border border-subtle px-3 py-1.5 text-xs font-medium text-ink-secondary hover:text-ink cursor-pointer"
              >
                Mute All
              </button>
            </div>

            <div className="space-y-3">
              {SOUNDSCAPES.map((s) => {
                const playing = activeSounds[s.id];
                return (
                  <div
                    key={s.id}
                    className={`rounded-xl border p-4 space-y-2.5 ${
                      playing ? 'border-brand bg-brand-soft' : 'border-subtle bg-surface-raised/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-ink">{s.label}</p>
                        <p className="text-xs text-ink-muted">{s.desc}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleSound(s.id)}
                        className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
                          playing
                            ? 'bg-blue-600 text-white'
                            : 'border border-subtle bg-surface text-ink hover:bg-surface-raised'
                        }`}
                      >
                        {playing ? 'Playing' : 'Play'}
                      </button>
                    </div>
                    <div className="flex items-center gap-3">
                      <Volume2 className="h-3.5 w-3.5 text-ink-muted" />
                      <input
                        type="range"
                        min={0.05}
                        max={1}
                        step={0.05}
                        value={soundVolumes[s.id]}
                        onChange={(e) => handleVolumeChange(s.id, Number(e.target.value))}
                        className="flex-1 accent-blue-600"
                      />
                      <span className="font-mono-code text-[11px] text-ink-muted w-8 text-right">
                        {Math.round(soundVolumes[s.id] * 100)}%
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ) : null}

      {/* TAB 3: RUBBER DUCK + CODE JOURNAL */}
      {activeTab === 'duck' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-5 rounded-2xl card-clean p-6 space-y-4">
            <div>
              <h2 className="font-display text-base font-bold text-ink">Rubber Duck Voice Debugger</h2>
              <p className="text-xs text-ink-muted mt-0.5">Asks Socratic debugging questions aloud</p>
            </div>

            <div className="h-72 overflow-y-auto space-y-2.5 rounded-xl border border-subtle bg-surface-raised p-4">
              {duckMessages.map((m, idx) => (
                <div
                  key={idx}
                  className={`rounded-xl px-3.5 py-2.5 text-xs leading-relaxed ${
                    m.role === 'duck'
                      ? 'bg-surface border border-subtle text-ink mr-5'
                      : 'bg-blue-600 text-white ml-5'
                  }`}
                >
                  {m.text}
                </div>
              ))}
            </div>

            <form onSubmit={askRubberDuck} className="flex gap-2">
              <input
                type="text"
                value={duckBugInput}
                onChange={(e) => setDuckBugInput(e.target.value)}
                placeholder="Describe what's failing..."
                className="flex-1 rounded-xl border border-subtle bg-surface-raised px-3.5 py-2 text-xs text-ink"
              />
              <button
                type="submit"
                className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
              >
                Ask
              </button>
            </form>
          </div>

          <div className="lg:col-span-7 space-y-5">
            <form onSubmit={handleAddJournal} className="rounded-2xl card-clean p-6 space-y-3">
              <h2 className="font-display text-base font-bold text-ink flex items-center gap-2">
                <Code2 className="h-4 w-4 text-brand" /> Code &amp; Bug Journal
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <input
                  type="text"
                  required
                  value={jTitle}
                  onChange={(e) => setJTitle(e.target.value)}
                  placeholder="Snippet or bug fix title"
                  className="sm:col-span-6 rounded-xl border border-subtle bg-surface-raised px-3 py-2 text-xs text-ink"
                />
                <input
                  type="text"
                  value={jLang}
                  onChange={(e) => setJLang(e.target.value)}
                  placeholder="typescript"
                  className="sm:col-span-3 rounded-xl border border-subtle bg-surface-raised px-3 py-2 font-mono-code text-xs text-ink"
                />
                <select
                  value={jTag}
                  onChange={(e) => setJTag(e.target.value as CodeJournalEntry['tag'])}
                  className="sm:col-span-3 rounded-xl border border-subtle bg-surface-raised px-3 py-2 text-xs text-ink"
                >
                  <option value="bug-fix">Bug Fix</option>
                  <option value="snippet">Snippet</option>
                  <option value="architecture">Architecture</option>
                  <option value="til">TIL</option>
                </select>
              </div>
              <textarea
                required
                rows={3}
                value={jCode}
                onChange={(e) => setJCode(e.target.value)}
                placeholder="Paste snippet..."
                className="w-full rounded-xl border border-subtle bg-slate-950 px-3.5 py-2.5 font-mono-code text-xs text-blue-200"
              />
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={jRootCause}
                  onChange={(e) => setJRootCause(e.target.value)}
                  placeholder="Root cause or takeaway..."
                  className="flex-1 rounded-xl border border-subtle bg-surface-raised px-3.5 py-2 text-xs text-ink"
                />
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-1 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" /> Save
                </button>
              </div>
            </form>

            <div className="space-y-3">
              {workspace.codeJournal.map((entry) => (
                <div key={entry.id} className="rounded-2xl card-clean p-5 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <span className="rounded-md bg-brand-soft px-2 py-0.5 font-mono-code text-[10px] font-semibold text-brand uppercase">
                        {entry.tag} · {entry.language}
                      </span>
                      <h3 className="font-display text-base font-bold text-ink mt-1">
                        {entry.title}
                      </h3>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard.writeText(entry.code);
                          pushToast({ title: 'Copied snippet', tone: 'success' });
                        }}
                        className="rounded-lg p-1.5 text-ink-muted hover:text-brand cursor-pointer"
                      >
                        <Copy className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteCodeJournalEntry(entry.id)}
                        className="rounded-lg p-1.5 text-ink-muted hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                  <pre className="overflow-x-auto rounded-xl bg-slate-950 p-3.5 font-mono-code text-xs text-blue-200">
                    <code>{entry.code}</code>
                  </pre>
                  <p className="text-xs text-ink-secondary">{entry.rootCause}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : null}

      {/* TAB 4: BURNOUT RADAR & CLEAN TROPHY CARD */}
      {activeTab === 'burnout' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 rounded-2xl card-clean p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-ink flex items-center gap-2">
                <Activity className="h-4 w-4 text-brand" /> Burnout Radar
              </h2>
              <span className="rounded-lg bg-brand-soft px-2.5 py-1 text-xs font-semibold text-brand">
                {burnoutLevel} ({burnoutScore}%)
              </span>
            </div>

            <div className="h-2.5 w-full rounded-full bg-surface-raised overflow-hidden">
              <div
                className="h-full rounded-full bg-blue-600 transition-all"
                style={{ width: `${burnoutScore}%` }}
              />
            </div>

            <div className="grid grid-cols-3 gap-3 text-center text-xs">
              <div className="rounded-xl bg-surface-raised p-3">
                <p className="font-mono-code text-lg font-bold text-ink">
                  {workspace.burnoutSignals.lateNightSessions}
                </p>
                <p className="text-ink-muted mt-0.5">Late nights</p>
              </div>
              <div className="rounded-xl bg-surface-raised p-3">
                <p className="font-mono-code text-lg font-bold text-ink">
                  {workspace.burnoutSignals.contextSwitchesToday}
                </p>
                <p className="text-ink-muted mt-0.5">Switches</p>
              </div>
              <div className="rounded-xl bg-surface-raised p-3">
                <p className="font-mono-code text-lg font-bold text-brand">
                  {workspace.burnoutSignals.breaksTakenToday}
                </p>
                <p className="text-ink-muted mt-0.5">Breaks</p>
              </div>
            </div>

            <button
              type="button"
              onClick={logBurnoutBreak}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 py-2.5 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
            >
              <Coffee className="h-4 w-4" /> Log 5-Min Recovery Break
            </button>
          </div>

          <div className="lg:col-span-7 rounded-2xl card-clean p-6 sm:p-8 flex flex-col justify-between gap-6 border-t-4 border-t-blue-600">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="font-mono-code text-xs font-semibold text-brand">
                  DEVTRACKER TROPHY CARD
                </span>
                <span className="rounded-full bg-brand-soft px-3 py-0.5 text-[11px] font-semibold text-brand">
                  GitHub / LinkedIn Ready
                </span>
              </div>

              <div>
                <h3 className="font-display text-2xl font-bold text-ink">
                  {currentUser?.name ?? 'DevTracker Builder'}
                </h3>
                <p className="font-mono-code text-xs text-ink-muted mt-0.5">
                  @{currentUser?.username ?? 'developer'} · {currentUser?.title ?? 'MERN Developer'}
                </p>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-xl bg-surface-raised p-4">
                  <p className="text-[10px] font-mono-code text-ink-muted">GRADE</p>
                  <p className="font-display text-xl font-bold text-brand mt-1">
                    {metrics.grade} ({metrics.overallScore}%)
                  </p>
                </div>
                <div className="rounded-xl bg-surface-raised p-4">
                  <p className="text-[10px] font-mono-code text-ink-muted">STREAK</p>
                  <p className="font-display text-xl font-bold text-ink mt-1">
                    {metrics.currentStreakDays}d
                  </p>
                </div>
                <div className="rounded-xl bg-surface-raised p-4">
                  <p className="text-[10px] font-mono-code text-ink-muted">FOCUS</p>
                  <p className="font-display text-xl font-bold text-ink mt-1">
                    {formatMinutesHuman(metrics.totalMinutesSpent)}
                  </p>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-subtle">
              <span className="text-xs text-ink-muted">
                Developed by Hafiz Abdul Hannan · Built in Pakistan
              </span>
              <button
                type="button"
                onClick={downloadTrophyCard}
                className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
              >
                <Download className="h-4 w-4" /> Download PNG Card
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
