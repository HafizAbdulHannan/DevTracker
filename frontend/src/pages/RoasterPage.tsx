import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Copy,
  Flame,
  HeartHandshake,
  History,
  Mic,
  RefreshCw,
  Sliders,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTracker } from '../context/TrackerContext';
import { RoastIntensity, RoastPersona } from '../types';
import { generateStatRoast, speakText, stopSpeaking } from '../utils/roastEngine';

const PERSONAS: { id: RoastPersona; name: string; vibe: string }[] = [
  { id: 'senior-dev', name: 'Ruthless Senior Dev', vibe: 'Code-review sarcasm & compiler jokes' },
  { id: 'desi-uncle', name: 'Desi Urdu-English Uncle', vibe: 'Chai analogies & Sharma ji banter' },
  { id: 'tech-lead', name: 'Sarcastic Tech Lead', vibe: 'Standup reality & sprint burndown' },
  { id: 'tough-coach', name: 'Tough-Love Coach', vibe: 'Direct discipline & momentum' },
];

const INTENSITIES: { id: RoastIntensity; label: string }[] = [
  { id: 'mild', label: 'Mild' },
  { id: 'savage', label: 'Savage' },
  { id: 'nuclear', label: 'Nuclear' },
];

export function RoasterPage() {
  const { currentUser } = useAuth();
  const { workspace, metrics, addRoastEntry, pushToast } = useTracker();

  const [persona, setPersona] = useState<RoastPersona>('senior-dev');
  const [intensity, setIntensity] = useState<RoastIntensity>('savage');
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedVoiceURI, setSelectedVoiceURI] = useState('');
  const [rate, setRate] = useState(1.0);
  const [pitch, setPitch] = useState(1.0);
  const [speaking, setSpeaking] = useState(false);

  const [currentRoast, setCurrentRoast] = useState<string>(
    workspace.roastHistory[0]?.text ??
      'Pick a persona and fire a stats-aware voice roast. I am looking directly at your logged minutes.'
  );

  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const loadVoices = () => setVoices(window.speechSynthesis.getVoices());
    loadVoices();
    window.speechSynthesis.onvoiceschanged = loadVoices;
    return () => stopSpeaking();
  }, []);

  const triggerRoast = (focusMode: 'general' | 'lowest-task' | 'habits' | 'motivate') => {
    const generated = generateStatRoast({
      userName: currentUser?.name ?? 'Developer',
      metrics,
      tasks: workspace.tasks,
      habits: workspace.habits,
      persona,
      intensity,
      focusMode,
    });

    setCurrentRoast(generated.text);
    addRoastEntry({
      text: generated.text,
      persona,
      intensity,
      consistencyScoreAtTime: metrics.overallScore,
      lowestTaskName: generated.lowestTaskName,
    });

    const ok = speakText(generated.text, {
      rate,
      pitch,
      voiceURI: selectedVoiceURI || undefined,
      onStart: () => setSpeaking(true),
      onEnd: () => setSpeaking(false),
      onError: () => setSpeaking(false),
    });

    if (!ok) {
      pushToast({ title: 'Speech unavailable', description: 'Generated text roast below.', tone: 'info' });
    }
  };

  const replayCurrent = () => {
    if (speaking) {
      stopSpeaking();
      setSpeaking(false);
      return;
    }
    speakText(currentRoast, {
      rate,
      pitch,
      voiceURI: selectedVoiceURI || undefined,
      onStart: () => setSpeaking(true),
      onEnd: () => setSpeaking(false),
      onError: () => setSpeaking(false),
    });
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(currentRoast);
      pushToast({ title: 'Copied roast', tone: 'success' });
    } catch {
      pushToast({ title: 'Copy failed', tone: 'danger' });
    }
  };

  const lowestTask = metrics.underInvestedTasks[0] ?? metrics.lowestTask;

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-10 space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-ink">AI Speaking Stats Roaster</h1>
          <p className="text-sm text-ink-secondary mt-1">
            Reads your live consistency score and neglected tasks aloud across four distinct voices.
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs font-mono-code">
          <span className="rounded-xl card-clean px-3.5 py-2 text-brand font-semibold">
            Score {metrics.overallScore}% ({metrics.grade})
          </span>
          {lowestTask ? (
            <span className="rounded-xl card-clean px-3.5 py-2 text-ink-secondary">
              Lowest: {lowestTask.spentMinutes}m / {lowestTask.targetMinutes}m
            </span>
          ) : null}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-8 space-y-6">
          {/* Voice Stage */}
          <div className="rounded-3xl card-clean p-6 sm:p-8 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="inline-flex items-center gap-2 rounded-full bg-brand-soft border border-brand px-3 py-1 text-xs font-semibold text-brand">
                <Mic className={`h-3.5 w-3.5 ${speaking ? 'animate-pulse' : ''}`} />
                {speaking ? 'Speaking aloud...' : 'Ready to speak'}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={replayCurrent}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-subtle bg-surface-raised px-3.5 py-1.5 text-xs font-semibold text-ink hover:border-strong cursor-pointer"
                >
                  {speaking ? (
                    <>
                      <VolumeX className="h-3.5 w-3.5 text-brand" /> Stop
                    </>
                  ) : (
                    <>
                      <Volume2 className="h-3.5 w-3.5 text-brand" /> Replay
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-subtle bg-surface-raised px-3 py-1.5 text-xs font-medium text-ink-secondary hover:text-ink cursor-pointer"
                >
                  <Copy className="h-3.5 w-3.5" /> Copy
                </button>
              </div>
            </div>

            <blockquote className="font-display text-xl sm:text-2xl font-semibold text-ink leading-snug">
              “{currentRoast}”
            </blockquote>

            {/* Minimal Blue Waveform */}
            <div className="h-10 rounded-xl bg-surface-raised border border-subtle px-4 flex items-end justify-between gap-1.5 overflow-hidden">
              {Array.from({ length: 28 }).map((_, i) => (
                <span
                  key={i}
                  className={`flex-1 rounded-t-full transition-all ${
                    speaking ? 'bg-blue-600 animate-voice-bar' : 'bg-slate-300 dark:bg-slate-700'
                  }`}
                  style={{
                    height: speaking ? `${25 + ((i * 37) % 75)}%` : '20%',
                    animationDelay: `${(i % 10) * 0.07}s`,
                  }}
                />
              ))}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <button
                type="button"
                onClick={() => triggerRoast('general')}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-3 py-2.5 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
              >
                <Flame className="h-3.5 w-3.5" /> Roast Stats
              </button>
              <button
                type="button"
                onClick={() => triggerRoast('lowest-task')}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-brand-soft border border-brand px-3 py-2.5 text-xs font-semibold text-brand hover:opacity-90 cursor-pointer"
              >
                <AlertCircle className="h-3.5 w-3.5" /> Weakest Task
              </button>
              <button
                type="button"
                onClick={() => triggerRoast('habits')}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-subtle bg-surface-raised px-3 py-2.5 text-xs font-semibold text-ink hover:border-strong cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5 text-brand" /> Roast Habits
              </button>
              <button
                type="button"
                onClick={() => triggerRoast('motivate')}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-subtle bg-surface-raised px-3 py-2.5 text-xs font-semibold text-ink hover:border-strong cursor-pointer"
              >
                <HeartHandshake className="h-3.5 w-3.5 text-brand" /> Motivate Me
              </button>
            </div>
          </div>

          {/* Persona & Intensity */}
          <div className="rounded-2xl card-clean p-6 space-y-5">
            <h2 className="font-display text-base font-bold text-ink">Persona &amp; Tone</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {PERSONAS.map((p) => {
                const active = persona === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPersona(p.id)}
                    className={`rounded-xl border p-4 text-left transition-colors cursor-pointer ${
                      active
                        ? 'border-blue-600 bg-brand-soft'
                        : 'border-subtle bg-surface-raised/60 hover:border-strong'
                    }`}
                  >
                    <p className="font-display text-sm font-bold text-ink">{p.name}</p>
                    <p className="text-xs text-ink-muted mt-0.5">{p.vibe}</p>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="text-xs font-medium text-ink-muted mr-1">Intensity:</span>
              {INTENSITIES.map((lvl) => (
                <button
                  key={lvl.id}
                  type="button"
                  onClick={() => setIntensity(lvl.id)}
                  className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold cursor-pointer border ${
                    intensity === lvl.id
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'border-subtle bg-surface-raised text-ink-secondary'
                  }`}
                >
                  {lvl.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Side Rail: Speech Settings & Transcripts */}
        <div className="lg:col-span-4 space-y-6">
          <div className="rounded-2xl card-clean p-6 space-y-4">
            <h2 className="font-display text-base font-bold text-ink flex items-center gap-2">
              <Sliders className="h-4 w-4 text-brand" /> Voice Controls
            </h2>

            <div>
              <label className="block text-xs font-medium text-ink-secondary mb-1.5">
                Voice ({voices.length} available)
              </label>
              <select
                value={selectedVoiceURI}
                onChange={(e) => setSelectedVoiceURI(e.target.value)}
                className="w-full rounded-xl border border-subtle bg-surface-raised px-3 py-2 text-xs text-ink"
              >
                <option value="">Default system English voice</option>
                {voices.map((v) => (
                  <option key={v.voiceURI} value={v.voiceURI}>
                    {v.name} ({v.lang})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-ink-secondary">Speed</span>
                <span className="font-mono-code text-brand">{rate.toFixed(2)}x</span>
              </div>
              <input
                type="range"
                min={0.75}
                max={1.35}
                step={0.05}
                value={rate}
                onChange={(e) => setRate(Number(e.target.value))}
                className="w-full accent-blue-600"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-ink-secondary">Pitch</span>
                <span className="font-mono-code text-brand">{pitch.toFixed(2)}</span>
              </div>
              <input
                type="range"
                min={0.55}
                max={1.3}
                step={0.05}
                value={pitch}
                onChange={(e) => setPitch(Number(e.target.value))}
                className="w-full accent-blue-600"
              />
            </div>
          </div>

          <div className="rounded-2xl card-clean p-6 space-y-4">
            <h2 className="font-display text-base font-bold text-ink flex items-center gap-2">
              <History className="h-4 w-4 text-brand" /> Recent Transcripts
            </h2>
            {workspace.roastHistory.length === 0 ? (
              <p className="text-xs text-ink-muted">No roasts generated yet.</p>
            ) : (
              <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
                {workspace.roastHistory.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl border border-subtle bg-surface-raised p-3.5 space-y-2"
                  >
                    <div className="flex items-center justify-between text-[10px] font-mono-code text-ink-muted">
                      <span className="uppercase text-brand font-semibold">
                        {item.persona} · {item.intensity}
                      </span>
                      <span>{item.consistencyScoreAtTime}%</span>
                    </div>
                    <p className="text-xs text-ink-secondary leading-relaxed">“{item.text}”</p>
                    <button
                      type="button"
                      onClick={() =>
                        speakText(item.text, { rate, pitch, voiceURI: selectedVoiceURI || undefined })
                      }
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand hover:underline cursor-pointer"
                    >
                      <Volume2 className="h-3 w-3" /> Play
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
