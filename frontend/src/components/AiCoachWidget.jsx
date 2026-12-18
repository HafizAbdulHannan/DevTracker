import { useEffect, useRef, useState } from 'react';
import {
  Award,
  Bot,
  Compass,
  Flame,
  Heart,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  Volume2,
  VolumeX,
  Wand2,
  Zap,
} from 'lucide-react';
import { sendAiChat } from '../services/api.js';
import {
  isSpeechRecognitionSupported,
  isSpeechSynthesisSupported,
  speakText,
  stopSpeaking,
} from '../utils/speech.js';

const AI_MODES = [
  { id: 'auto', label: 'Auto', icon: Wand2, activeCls: 'bg-blue-600 text-white' },
  { id: 'roast', label: 'Ganda Bist', icon: Flame, activeCls: 'bg-rose-600 text-white' },
  { id: 'motivate', label: 'Motivate', icon: Zap, activeCls: 'bg-blue-600 text-white' },
  { id: 'guide', label: 'Guide', icon: Compass, activeCls: 'bg-blue-600 text-white' },
  { id: 'support', label: 'Support', icon: Heart, activeCls: 'bg-indigo-600 text-white' },
  { id: 'tareef', label: 'Tareef', icon: Award, activeCls: 'bg-emerald-600 text-white' },
  { id: 'wisdom', label: 'Achi Batain', icon: Sparkles, activeCls: 'bg-slate-800 text-white' },
];

const MODE_BADGE_MAP = {
  auto: { label: 'Smart AI', cls: 'bg-blue-50 text-blue-700 border-blue-200' },
  roast: { label: 'Ganda Bist', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
  motivate: { label: 'Motivate', cls: 'bg-blue-50 text-blue-700 border-blue-200' },
  guide: { label: 'Guide', cls: 'bg-sky-50 text-sky-700 border-sky-200' },
  support: { label: 'Support', cls: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  tareef: { label: 'Tareef', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  wisdom: { label: 'Achi Batain', cls: 'bg-slate-100 text-slate-700 border-slate-200' },
};

const QUICK_PROMPTS = {
  mix: [
    { label: 'Ganda bist karo', text: 'Meri achi tarah bist karo mere stats dekh kar', mode: 'roast' },
    { label: 'Ab kya karun?', text: 'Mujhe guide karo abhi sab se pehle kya karun?', mode: 'guide' },
    { label: 'Mood off hai', text: 'Yar aaj mood off hai, thora thak gaya hoon', mode: 'support' },
    { label: 'Tareef karo', text: 'Thori meri tareef karo meri mehnat par', mode: 'tareef' },
    { label: 'Motivate karo', text: 'Mujhe full motivate karo kaam karne ke liye', mode: 'motivate' },
    { label: 'Achi baat', text: 'Koi achi aur sukoon dene wali baat sunao', mode: 'wisdom' },
  ],
  en: [
    { label: 'Roast me', text: 'Roast me hard based on my live stats today', mode: 'roast' },
    { label: "What's next?", text: 'Guide me on what exact task I should start right now', mode: 'guide' },
    { label: 'Feeling low', text: 'I am feeling low and overwhelmed today', mode: 'support' },
    { label: 'Praise me', text: 'Appreciate my effort and consistency today', mode: 'tareef' },
    { label: 'Motivate me', text: 'Motivate me to lock in and crush my goals', mode: 'motivate' },
    { label: 'Wisdom', text: 'Share a calm, thoughtful piece of wisdom for today', mode: 'wisdom' },
  ],
};

function renderFormattedText(text) {
  const parts = String(text || '').split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={idx} className="font-semibold text-slate-900">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

function buildWelcomeMessage(lang, user) {
  const first = user?.name ? ` ${user.name.split(' ')[0]}` : '';
  return {
    id: `welcome-${Date.now()}`,
    role: 'assistant',
    mode: 'auto',
    text:
      lang === 'en'
        ? `Hey${first}! I'm DevTracker AI — connected to your live tasks & consistency. Chat or tap the mic: I can roast you, motivate you, guide your next task, support you when you're down, praise your wins, or share calm wisdom.`
        : `Assalam o Alaikum${first}! Main DevTracker AI hoon — tumhare live tasks aur consistency se connected. Likh kar baat karo ya mic dabao: ganda bist, motivation, guidance, emotional support, tareef, ya achi batain — sab milega!`,
  };
}

export function AiCoachWidget({ user }) {
  const [mode, setMode] = useState('auto');
  const [language, setLanguage] = useState('mix'); // 'mix' | 'en'
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [messages, setMessages] = useState(() => [buildWelcomeMessage('mix', user)]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [speakingId, setSpeakingId] = useState(null);
  const [listening, setListening] = useState(false);
  const [voiceError, setVoiceError] = useState('');
  const [engineLabel, setEngineLabel] = useState('Smart AI');

  const scrollRef = useRef(null);
  const recognitionRef = useRef(null);

  const ttsSupported = isSpeechSynthesisSupported();
  const sttSupported = isSpeechRecognitionSupported();

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, sending]);

  useEffect(() => {
    return () => {
      stopSpeaking();
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  const speakBubble = (msgId, text, msgMode) => {
    if (!ttsSupported) return;
    if (speakingId === msgId) {
      stopSpeaking();
      setSpeakingId(null);
      return;
    }
    setSpeakingId(msgId);
    speakText(text, {
      mode: msgMode || mode,
      language,
      onEnd: () => setSpeakingId((cur) => (cur === msgId ? null : cur)),
    });
  };

  const handleStopVoice = () => {
    stopSpeaking();
    setSpeakingId(null);
  };

  const submitMessage = async (rawText, overrideMode = null, forceSpeak = false) => {
    const clean = String(rawText || '').trim();
    if (!clean || sending) return;

    const chosenMode = overrideMode || mode;
    if (overrideMode) setMode(overrideMode);

    setVoiceError('');
    setInput('');
    handleStopVoice();

    const userMsg = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: clean,
    };

    const nextHistory = [...messages, userMsg].slice(-8).map((m) => ({
      role: m.role,
      text: m.text,
    }));
    setMessages((prev) => [...prev, userMsg]);
    setSending(true);

    try {
      const res = await sendAiChat({
        message: clean,
        mode: chosenMode,
        language,
        history: nextHistory,
      });

      if (res.engine === 'gemini') setEngineLabel('Gemini AI');

      const botMsg = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        mode: res.detectedMode || chosenMode,
        text: res.reply,
      };
      setMessages((prev) => [...prev, botMsg]);

      if ((autoSpeak || forceSpeak) && ttsSupported && res.reply) {
        setSpeakingId(botMsg.id);
        speakText(res.reply, {
          mode: botMsg.mode,
          language,
          onEnd: () => setSpeakingId((cur) => (cur === botMsg.id ? null : cur)),
        });
      }
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          mode: 'support',
          text: err.message || 'Could not reach AI coach right now. Please try again.',
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const toggleVoiceInput = () => {
    setVoiceError('');
    if (!sttSupported) {
      setVoiceError('Voice mic is supported in Chrome & Edge browsers.');
      return;
    }

    if (listening && recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      setListening(false);
      return;
    }

    handleStopVoice();
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    const recognition = new SpeechRec();
    recognition.lang = language === 'en' ? 'en-US' : 'ur-PK';
    recognition.interimResults = true;
    recognition.continuous = false;

    let finalTranscript = '';

    recognition.onstart = () => {
      setListening(true);
    };

    recognition.onresult = (event) => {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const piece = event.results[i][0].transcript;
        if (event.results[i].isFinal) finalTranscript += piece;
        else interim += piece;
      }
      setInput((finalTranscript + interim).trim());
    };

    recognition.onerror = (event) => {
      setListening(false);
      if (event.error === 'not-allowed') {
        setVoiceError('Microphone permission denied. Allow mic access in browser settings.');
      } else if (event.error !== 'no-speech' && event.error !== 'aborted') {
        setVoiceError('Could not capture voice. Please try again.');
      }
    };

    recognition.onend = () => {
      setListening(false);
      if (finalTranscript.trim()) {
        void submitMessage(finalTranscript.trim(), null, true);
      }
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
    } catch {
      setListening(false);
    }
  };

  const handleToggleLanguage = () => {
    const nextLang = language === 'mix' ? 'en' : 'mix';
    setLanguage(nextLang);
    handleStopVoice();
    setMessages((prev) =>
      prev.length === 1 && prev[0].id.startsWith('welcome-')
        ? [buildWelcomeMessage(nextLang, user)]
        : prev
    );
  };

  const handleReset = () => {
    handleStopVoice();
    setVoiceError('');
    setMessages([buildWelcomeMessage(language, user)]);
  };

  const prompts = QUICK_PROMPTS[language] || QUICK_PROMPTS.mix;

  return (
    <div className="rounded-2xl card-clean overflow-hidden flex flex-col">
      {/* Header */}
      <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-600 text-white shrink-0 shadow-xs shadow-blue-600/20">
            <Bot className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h2 className="font-display text-sm font-bold text-slate-900 leading-tight truncate">
                DevTracker AI
              </h2>
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 shrink-0" />
            </div>
            <p className="text-[10px] text-slate-500 leading-tight truncate">
              {engineLabel} · Chat &amp; Voice Companion
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={handleToggleLanguage}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[10px] font-semibold text-slate-700 hover:border-blue-300 hover:text-blue-600 cursor-pointer transition-colors"
            title="Switch AI language between Roman Urdu/English Mix and English"
          >
            {language === 'mix' ? 'Urdu / EN' : 'English'}
          </button>

          {ttsSupported ? (
            <button
              type="button"
              onClick={() => {
                if (autoSpeak) handleStopVoice();
                setAutoSpeak((v) => !v);
              }}
              title={autoSpeak ? 'Auto-speak ON (click to mute)' : 'Auto-speak OFF (click to enable)'}
              aria-label="Toggle auto-speak voice"
              className={`rounded-lg border p-1.5 cursor-pointer transition-colors ${
                autoSpeak
                  ? 'border-blue-200 bg-blue-50 text-blue-600'
                  : 'border-slate-200 bg-white text-slate-400 hover:text-slate-600'
              }`}
            >
              {autoSpeak ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
            </button>
          ) : null}

          <button
            type="button"
            onClick={handleReset}
            title="Reset conversation"
            aria-label="Reset conversation"
            className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-400 hover:border-blue-300 hover:text-blue-600 cursor-pointer transition-colors"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Mode Selector Strip: Auto, Ganda Bist, Motivate, Guide, Support, Tareef, Achi Batain */}
      <div className="px-3.5 py-2 border-b border-slate-100 bg-slate-50/70 flex items-center gap-1 overflow-x-auto no-scrollbar">
        {AI_MODES.map((m) => {
          const Icon = m.icon;
          const active = mode === m.id;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => setMode(m.id)}
              className={`shrink-0 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-semibold cursor-pointer transition-colors ${
                active
                  ? `${m.activeCls} shadow-2xs`
                  : 'bg-white border border-slate-200 text-slate-600 hover:border-blue-300 hover:text-blue-600'
              }`}
            >
              <Icon className="h-3 w-3" />
              <span>{m.label}</span>
            </button>
          );
        })}
      </div>

      {/* Chat Messages Thread */}
      <div
        ref={scrollRef}
        className="h-[260px] overflow-y-auto px-3.5 py-3 space-y-2.5 bg-slate-50/40"
      >
        {messages.map((msg) => {
          const isUser = msg.role === 'user';
          const badge = MODE_BADGE_MAP[msg.mode] || MODE_BADGE_MAP.auto;
          const isSpeakingThis = speakingId === msg.id;

          if (isUser) {
            return (
              <div key={msg.id} className="flex justify-end">
                <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-blue-600 px-3 py-2 text-xs text-white leading-relaxed shadow-2xs">
                  {msg.text}
                </div>
              </div>
            );
          }

          return (
            <div key={msg.id} className="flex justify-start">
              <div className="max-w-[90%] rounded-2xl rounded-bl-sm border border-slate-200 bg-white px-3 py-2.5 space-y-1.5 shadow-2xs">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`inline-block rounded-md border px-1.5 py-0.2 text-[9px] font-bold uppercase tracking-wide ${badge.cls}`}
                  >
                    {badge.label}
                  </span>

                  {ttsSupported ? (
                    <button
                      type="button"
                      onClick={() => speakBubble(msg.id, msg.text, msg.mode)}
                      title={isSpeakingThis ? 'Stop speaking' : 'Listen to this reply'}
                      aria-label={isSpeakingThis ? 'Stop speaking reply' : 'Listen to reply'}
                      className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-medium cursor-pointer transition-colors ${
                        isSpeakingThis
                          ? 'bg-blue-600 text-white'
                          : 'text-slate-400 hover:bg-blue-50 hover:text-blue-600'
                      }`}
                    >
                      {isSpeakingThis ? (
                        <>
                          <Square className="h-2.5 w-2.5 fill-current" /> Stop
                        </>
                      ) : (
                        <>
                          <Volume2 className="h-3 w-3" /> Play
                        </>
                      )}
                    </button>
                  ) : null}
                </div>

                <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line">
                  {renderFormattedText(msg.text)}
                </p>
              </div>
            </div>
          );
        })}

        {sending ? (
          <div className="flex justify-start">
            <div className="rounded-2xl rounded-bl-sm border border-slate-200 bg-white px-3.5 py-2.5 flex items-center gap-1">
              <span className="h-1.5 w-1.5 rounded-full bg-blue-500 animate-bounce [animation-delay:-0.2s]" />
              <span className="h-1.5 w-1.5 rounded-full bg-blue-500 animate-bounce [animation-delay:-0.1s]" />
              <span className="h-1.5 w-1.5 rounded-full bg-blue-500 animate-bounce" />
            </div>
          </div>
        ) : null}
      </div>

      {/* Quick Action Chips */}
      <div className="px-3 py-2 border-t border-slate-100 bg-white flex items-center gap-1 overflow-x-auto no-scrollbar">
        {prompts.map((p) => (
          <button
            key={p.label}
            type="button"
            disabled={sending}
            onClick={() => submitMessage(p.text, p.mode)}
            className="shrink-0 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[10px] font-semibold text-slate-600 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 disabled:opacity-50 cursor-pointer transition-colors"
          >
            {p.label}
          </button>
        ))}
      </div>

      {/* Listening / Speaking / Voice Error Status Bar */}
      {listening || speakingId || voiceError ? (
        <div className="px-3.5 py-1.5 border-t border-slate-100 bg-blue-50/50 flex items-center justify-between gap-2 text-[11px]">
          {voiceError ? (
            <span className="text-rose-600">{voiceError}</span>
          ) : listening ? (
            <span className="inline-flex items-center gap-1.5 font-semibold text-rose-600">
              <span className="h-2 w-2 rounded-full bg-rose-500 animate-pulse" />
              Listening... speak now
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 font-semibold text-blue-700">
              <Volume2 className="h-3.5 w-3.5 animate-pulse" />
              Speaking reply...
            </span>
          )}

          {speakingId ? (
            <button
              type="button"
              onClick={handleStopVoice}
              className="rounded-md bg-white border border-blue-200 px-2 py-0.5 text-[10px] font-semibold text-blue-700 hover:bg-blue-100 cursor-pointer"
            >
              Stop
            </button>
          ) : null}
        </div>
      ) : null}

      {/* Input Form + Voice Mic Button */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submitMessage(input);
        }}
        className="p-3 border-t border-slate-100 bg-white flex items-center gap-1.5"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={
            language === 'mix'
              ? 'Baat karo ya mic dabao...'
              : 'Type a message or tap the mic...'
          }
          className="flex-1 rounded-xl input-clean px-3 py-2 text-xs placeholder:text-slate-400"
        />

        <button
          type="button"
          onClick={toggleVoiceInput}
          title={listening ? 'Stop listening' : 'Speak with microphone'}
          aria-label={listening ? 'Stop voice input' : 'Start voice input'}
          className={`flex h-8 w-8 items-center justify-center rounded-xl border shrink-0 cursor-pointer transition-colors ${
            listening
              ? 'border-rose-500 bg-rose-500 text-white animate-pulse'
              : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-600'
          }`}
        >
          {listening ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
        </button>

        <button
          type="submit"
          disabled={sending || !input.trim()}
          aria-label="Send message"
          className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 shrink-0 cursor-pointer transition-colors shadow-2xs"
        >
          <Send className="h-3.5 w-3.5" />
        </button>
      </form>
    </div>
  );
}
