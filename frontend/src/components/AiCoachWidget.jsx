import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AudioLines,
  Bot,
  Check,
  Mic,
  MicOff,
  PhoneOff,
  Play,
  Radio,
  RotateCcw,
  Send,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { fetchAiUsage, sendAiChat } from '../services/api.js';
import {
  GEMINI_VOICES,
  GeminiLiveSession,
  getSavedGeminiVoice,
  playGeminiTts,
  setSavedGeminiVoice,
  stopGeminiTts,
} from '../utils/geminiLiveClient.js';
import {
  isSpeechRecognitionSupported,
  isSpeechSynthesisSupported,
  speakText,
  stopSpeaking,
} from '../utils/speech.js';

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

function buildWelcomeMessage(user) {
  const first = user?.name ? user.name.trim().split(/\s+/)[0] : '';
  const greeting = first ? `Welcome back, ${first}.` : 'Welcome to DevTracker.';
  const text = `${greeting} I am DevTracker AI — your personal workspace companion for daily focus, progress insights, and real-time voice sessions. Type a message below or select Live to begin; I will stay in your chosen language unless you ask me to switch.`;
  return {
    id: `welcome-${Date.now()}`,
    role: 'assistant',
    voiceTone: 'wisdom',
    lang: 'en',
    text,
    speech: { text },
  };
}

const VOICE_TEST_SAMPLE = {
  en: 'Hey! I am your DevTracker AI companion. Ready to talk anytime with clear voice and natural conversation.',
  mix: 'Assalam o Alaikum! Main tumhara DevTracker AI companion hoon. Chalo aaj mil kar focus aur consistency banate hain!',
};

export function AiCoachWidget({ user, onWorkspaceMutated, onNavigate }) {
  // null until first message -> locks to 'en' or 'mix' until user explicitly asks to switch
  const [lockedLanguage, setLockedLanguage] = useState(null);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [messages, setMessages] = useState(() => [buildWelcomeMessage(user)]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [speakingId, setSpeakingId] = useState(null);
  const [listening, setListening] = useState(false);
  const [voiceError, setVoiceError] = useState('');
  const [quota, setQuota] = useState(null);

  const refreshQuota = useCallback(() => {
    if (!user) return;
    fetchAiUsage()
      .then((res) => {
        if (res?.limits) setQuota(res);
      })
      .catch(() => {});
  }, [user]);

  useEffect(() => {
    refreshQuota();
  }, [refreshQuota]);

  // Selected real Gemini Studio Voice (Puck, Kore, Aoede, Charon, Fenrir, Zephyr)
  const [geminiVoice, setGeminiVoice] = useState(() => getSavedGeminiVoice());
  const [voiceMenuOpen, setVoiceMenuOpen] = useState(false);

  // Real-time Google Gemini Live Voice state
  const [liveActive, setLiveActive] = useState(false);
  const [livePhase, setLivePhase] = useState('idle'); // 'idle' | 'connecting' | 'listening' | 'speaking'
  const [liveMuted, setLiveMuted] = useState(false);
  const [liveUserCaption, setLiveUserCaption] = useState('');
  const [liveAiCaption, setLiveAiCaption] = useState('');
  const [audioLevel, setAudioLevel] = useState(0);

  const scrollRef = useRef(null);
  const recognitionRef = useRef(null);
  const voiceMenuRef = useRef(null);
  const liveSessionRef = useRef(null);
  const lockedLangRef = useRef(null);
  const geminiVoiceRef = useRef(geminiVoice);
  const messagesRef = useRef(messages);
  const liveInputBufRef = useRef('');
  const liveOutputBufRef = useRef('');

  const ttsSupported = isSpeechSynthesisSupported();
  const sttSupported = isSpeechRecognitionSupported();
  const effectiveLang = lockedLanguage || 'mix';

  useEffect(() => {
    lockedLangRef.current = lockedLanguage;
  }, [lockedLanguage]);

  useEffect(() => {
    geminiVoiceRef.current = geminiVoice;
  }, [geminiVoice]);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  useEffect(() => {
    if (!voiceMenuOpen) return undefined;
    const handleOutside = (event) => {
      if (voiceMenuRef.current && !voiceMenuRef.current.contains(event.target)) {
        setVoiceMenuOpen(false);
      }
    };
    const handleKey = (event) => {
      if (event.key === 'Escape') setVoiceMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [voiceMenuOpen]);

  useEffect(() => {
    if (scrollRef.current && !liveActive) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, sending, liveActive]);

  const stopAllAudio = useCallback(() => {
    stopGeminiTts();
    stopSpeaking();
    setSpeakingId(null);
  }, []);

  const stopSingleMic = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.onresult = null;
        recognitionRef.current.abort();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
    setListening(false);
  }, []);

  const commitLiveTurnToHistory = useCallback(() => {
    const userText = liveInputBufRef.current.trim();
    const aiText = liveOutputBufRef.current.trim();
    liveInputBufRef.current = '';
    liveOutputBufRef.current = '';

    if (!userText && !aiText) return;
    const additions = [];
    if (userText) {
      additions.push({
        id: `lu-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        role: 'user',
        text: userText,
      });
    }
    if (aiText) {
      additions.push({
        id: `la-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        role: 'assistant',
        voiceTone: 'wisdom',
        lang: lockedLangRef.current || 'mix',
        text: aiText,
        speech: { text: aiText },
      });
    }
    if (additions.length > 0) {
      setMessages((prev) => [...prev, ...additions]);
    }
  }, []);

  const endLiveSession = useCallback(() => {
    commitLiveTurnToHistory();
    if (liveSessionRef.current) {
      liveSessionRef.current.stop();
      liveSessionRef.current = null;
    }
    setLiveActive(false);
    setLivePhase('idle');
    setLiveMuted(false);
    setLiveUserCaption('');
    setLiveAiCaption('');
    setAudioLevel(0);
    window.setTimeout(refreshQuota, 500);
  }, [commitLiveTurnToHistory, refreshQuota]);

  useEffect(() => {
    return () => {
      if (liveSessionRef.current) {
        liveSessionRef.current.stop();
        liveSessionRef.current = null;
      }
      stopSingleMic();
      stopAllAudio();
    };
  }, [stopAllAudio, stopSingleMic]);

  /**
   * Speaks any text reply using real Gemini 2.5 Flash Studio TTS first,
   * seamlessly falling back to browser Web Speech if offline/rate-limited.
   */
  const playReplyVoice = useCallback(
    async ({ msgId, text, speech, tone = 'wisdom', lang = 'mix', voiceOverride }) => {
      stopAllAudio();
      const targetVoice = voiceOverride || geminiVoiceRef.current || 'Puck';
      setSpeakingId(msgId);

      try {
        await playGeminiTts({
          text: String(text || speech?.text || ''),
          voiceName: targetVoice,
          tone,
          language: lang,
          onEnd: () => setSpeakingId((cur) => (cur === msgId ? null : cur)),
        });
        return;
      } catch {
        // Graceful fallback to clean browser Web Speech if Gemini TTS hits rate limit
        if (ttsSupported) {
          speakText(speech || text, {
            mode: tone,
            language: lang,
            onEnd: () => setSpeakingId((cur) => (cur === msgId ? null : cur)),
          });
        } else {
          setSpeakingId((cur) => (cur === msgId ? null : cur));
        }
      }
    },
    [stopAllAudio, ttsSupported]
  );

  const speakBubble = (msg) => {
    if (!msg) return;
    if (speakingId === msg.id) {
      stopAllAudio();
      return;
    }
    void playReplyVoice({
      msgId: msg.id,
      text: msg.text,
      speech: msg.speech,
      tone: msg.voiceTone || 'wisdom',
      lang: msg.lang || effectiveLang,
    });
  };

  const handleTestVoice = (voiceOverride = geminiVoice) => {
    const sampleText = effectiveLang === 'en' ? VOICE_TEST_SAMPLE.en : VOICE_TEST_SAMPLE.mix;
    void playReplyVoice({
      msgId: 'voice-test',
      text: sampleText,
      tone: 'tareef',
      lang: effectiveLang,
      voiceOverride,
    });
  };

  const startLiveSession = useCallback(
    async (voiceOverride) => {
      setVoiceError('');
      stopAllAudio();
      stopSingleMic();
      setVoiceMenuOpen(false);

      if (liveSessionRef.current) {
        liveSessionRef.current.stop();
        liveSessionRef.current = null;
      }

      liveInputBufRef.current = '';
      liveOutputBufRef.current = '';
      setLiveActive(true);
      setLivePhase('connecting');
      setLiveMuted(false);
      setLiveUserCaption('');
      setLiveAiCaption('');
      setAudioLevel(0);

      const session = new GeminiLiveSession({
        voice: voiceOverride || geminiVoiceRef.current || 'Puck',
        lockedLanguage: lockedLangRef.current || '',
        onReady: () => {
          setLivePhase('listening');
        },
        onPhaseChange: (phase) => {
          setLivePhase(phase);
        },
        onLevel: ({ mic, ai }) => {
          if (typeof ai === 'number' && ai > 0) setAudioLevel(ai);
          else if (typeof mic === 'number') setAudioLevel(mic);
        },
        onInputTranscript: (chunk) => {
          // If AI had spoken a previous turn, archive it cleanly before starting new user caption
          if (liveOutputBufRef.current.trim()) {
            commitLiveTurnToHistory();
            setLiveAiCaption('');
          }
          liveInputBufRef.current += chunk;
          setLiveUserCaption(liveInputBufRef.current.trim());
        },
        onOutputTranscript: (chunk) => {
          liveOutputBufRef.current += chunk;
          setLiveAiCaption(liveOutputBufRef.current.trim());
        },
        onTurnComplete: () => {
          commitLiveTurnToHistory();
        },
        onError: (msg) => {
          setVoiceError(msg || 'Gemini Live Voice disconnected.');
        },
        onClose: () => {
          commitLiveTurnToHistory();
          liveSessionRef.current = null;
          setLiveActive(false);
          setLivePhase('idle');
          setAudioLevel(0);
        },
      });

      liveSessionRef.current = session;
      try {
        await session.start();
      } catch (err) {
        session.stop();
        liveSessionRef.current = null;
        setLiveActive(false);
        setLivePhase('idle');
        setVoiceError(
          err?.name === 'NotAllowedError'
            ? 'Microphone permission denied. Please allow mic access in your browser.'
            : err?.message || 'Could not start Gemini Live Voice.'
        );
      }
    },
    [commitLiveTurnToHistory, stopAllAudio, stopSingleMic]
  );

  const handleSelectVoice = (voiceId) => {
    setGeminiVoice(voiceId);
    setSavedGeminiVoice(voiceId);
    if (liveActive) {
      void startLiveSession(voiceId);
    } else {
      handleTestVoice(voiceId);
    }
  };

  const toggleLiveSession = () => {
    if (liveActive) {
      endLiveSession();
    } else {
      void startLiveSession();
    }
  };

  const handleToggleLiveMute = () => {
    if (!liveSessionRef.current) return;
    const next = !liveMuted;
    setLiveMuted(next);
    liveSessionRef.current.setMuted(next);
    if (next) setAudioLevel(0);
  };

  const handleInterruptOrb = () => {
    if (!liveSessionRef.current) return;
    if (livePhase === 'speaking') {
      liveSessionRef.current.flushPlayback();
      setLivePhase('listening');
    }
  };

  const submitMessage = useCallback(
    async (rawText, { forceSpeak = false } = {}) => {
      const clean = String(rawText || '').trim();
      if (!clean || sending) return;

      setVoiceError('');
      setInput('');
      stopAllAudio();

      const userMsg = {
        id: `u-${Date.now()}`,
        role: 'user',
        text: clean,
      };

      const nextHistory = [...messagesRef.current, userMsg].slice(-14).map((m) => ({
        role: m.role,
        mode: m.voiceTone,
        text: m.text,
      }));

      setMessages((prev) => [...prev, userMsg]);
      setSending(true);

      try {
        const res = await sendAiChat({
          message: clean,
          lockedLanguage: lockedLangRef.current,
          history: nextHistory,
        });

        const resolvedLang = res.lockedLanguage || res.language || lockedLangRef.current || 'mix';
        lockedLangRef.current = resolvedLang;
        setLockedLanguage(resolvedLang);
        if (res.quota) setQuota(res.quota);

        const botMsg = {
          id: `a-${Date.now()}`,
          role: 'assistant',
          voiceTone: res.voiceTone || 'wisdom',
          lang: resolvedLang,
          text: res.reply,
          speech: res.speech || { text: res.reply },
          actions: Array.isArray(res.actionsExecuted) ? res.actionsExecuted : [],
        };
        setMessages((prev) => [...prev, botMsg]);

        if (res.mutated && typeof onWorkspaceMutated === 'function') {
          void onWorkspaceMutated();
        }
        if (res.navigateTo && typeof onNavigate === 'function') {
          onNavigate(res.navigateTo);
        }

        if ((autoSpeak || forceSpeak) && res.reply) {
          void playReplyVoice({
            msgId: botMsg.id,
            text: botMsg.text,
            speech: botMsg.speech,
            tone: botMsg.voiceTone,
            lang: resolvedLang,
          });
        }
      } catch (err) {
        setMessages((prev) => [
          ...prev,
          {
            id: `err-${Date.now()}`,
            role: 'assistant',
            voiceTone: 'support',
            lang: lockedLangRef.current || 'en',
            text: err.message || 'Could not reach DevTracker AI right now. Please try again.',
          },
        ]);
      } finally {
        setSending(false);
      }
    },
    [autoSpeak, playReplyVoice, sending, stopAllAudio]
  );

  const toggleVoiceInput = () => {
    setVoiceError('');
    if (!sttSupported) {
      setVoiceError('Press Live for real-time voice conversation.');
      return;
    }

    if (listening && recognitionRef.current) {
      stopSingleMic();
      return;
    }

    stopAllAudio();
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    const recognition = new SpeechRec();
    recognition.lang = lockedLangRef.current === 'en' ? 'en-US' : 'ur-PK';
    recognition.interimResults = true;
    recognition.continuous = false;

    let finalTranscript = '';

    recognition.onstart = () => setListening(true);
    recognition.onresult = (event) => {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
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
      }
    };
    recognition.onend = () => {
      setListening(false);
      if (finalTranscript.trim()) {
        void submitMessage(finalTranscript.trim(), { forceSpeak: true });
      }
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
    } catch {
      setListening(false);
    }
  };

  const handleReset = () => {
    endLiveSession();
    stopSingleMic();
    stopAllAudio();
    setVoiceError('');
    lockedLangRef.current = null;
    setLockedLanguage(null);
    setMessages([buildWelcomeMessage(user)]);
  };

  const activeVoiceInfo =
    GEMINI_VOICES.find((v) => v.id === geminiVoice) || GEMINI_VOICES[0];

  // Dynamic smooth scale for the Gemini Live reactive orb
  const orbScale = 1 + Math.min(0.28, audioLevel * 0.34);

  return (
    <div className="rounded-2xl card-clean flex flex-col">
      {/* Clean Minimal Header — Clear Live CTA, zero filler badges */}
      <div className="rounded-t-2xl px-3.5 sm:px-5 py-3 sm:py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 bg-white">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-600 text-white shrink-0">
            <Bot className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h2 className="font-display text-base font-bold text-slate-900 leading-tight truncate">
                DevTracker AI
              </h2>
              {liveActive ? (
                <span className="h-2 w-2 rounded-full bg-rose-500 animate-pulse shrink-0" />
              ) : null}
            </div>
            <p className="text-xs text-slate-500 leading-tight truncate">
              {liveActive ? `Live Voice · ${activeVoiceInfo.label}` : 'Chat & Gemini Live Voice'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {/* Primary Clear CTA: Real-time Gemini Live Voice */}
          <button
            type="button"
            onClick={toggleLiveSession}
            title={
              liveActive
                ? 'End Gemini Live Voice conversation'
                : 'Start real-time Gemini Live Voice conversation'
            }
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold cursor-pointer transition-all ${
              liveActive
                ? 'bg-rose-600 text-white hover:bg-rose-700'
                : 'bg-blue-600 text-white hover:bg-blue-700 shadow-xs shadow-blue-600/20'
            }`}
          >
            {liveActive ? (
              <>
                <PhoneOff className="h-3.5 w-3.5" />
                <span>End</span>
              </>
            ) : (
              <>
                <Radio className="h-3.5 w-3.5" />
                <span>Live</span>
              </>
            )}
          </button>

          {/* Gemini Studio Voice Picker */}
          <div className="relative" ref={voiceMenuRef}>
            <button
              type="button"
              onClick={() => setVoiceMenuOpen((v) => !v)}
              title={`Gemini Voice: ${activeVoiceInfo.label} (${activeVoiceInfo.style})`}
              aria-label="Choose Gemini voice"
              className={`rounded-lg border p-1.5 cursor-pointer transition-colors ${
                voiceMenuOpen
                  ? 'border-blue-200 bg-blue-50 text-blue-600'
                  : 'border-slate-200 bg-white text-slate-500 hover:border-blue-300 hover:text-blue-600'
              }`}
            >
              <AudioLines className="h-3.5 w-3.5" />
            </button>

            {voiceMenuOpen ? (
              <div className="dt-modal-in absolute right-0 top-9 z-40 w-[min(15rem,calc(100vw-2rem))] rounded-xl border border-slate-200 bg-white shadow-xl shadow-slate-900/10 overflow-hidden">
                <div className="px-3 py-2 border-b border-slate-100 flex items-center justify-between gap-2 bg-slate-50/70">
                  <div>
                    <p className="text-[11px] font-bold text-slate-900 leading-tight">
                      Gemini Voice
                    </p>
                    <p className="text-[10px] text-slate-500 leading-tight">
                      {activeVoiceInfo.label} · {activeVoiceInfo.style}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleTestVoice(geminiVoice)}
                    className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-2 py-1 text-[10px] font-semibold text-white hover:bg-blue-700 cursor-pointer"
                  >
                    <Play className="h-2.5 w-2.5 fill-current" />
                    Test
                  </button>
                </div>

                <div className="p-1.5 space-y-0.5">
                  {GEMINI_VOICES.map((v) => {
                    const isChosen = geminiVoice === v.id;
                    return (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => handleSelectVoice(v.id)}
                        className={`w-full rounded-lg px-2.5 py-1.5 text-left flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                          isChosen
                            ? 'bg-blue-50 text-blue-700'
                            : 'text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="text-[11px] font-semibold truncate">{v.label}</p>
                          <p className="text-[10px] text-slate-400 truncate">{v.style}</p>
                        </div>
                        {isChosen ? (
                          <Check className="h-3.5 w-3.5 text-blue-600 shrink-0" />
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}
          </div>

          <button
            type="button"
            onClick={() => {
              if (autoSpeak) stopAllAudio();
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

          <button
            type="button"
            onClick={handleReset}
            title="New conversation (resets language lock)"
            aria-label="New conversation"
            className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-400 hover:border-blue-300 hover:text-blue-600 cursor-pointer transition-colors"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Real-Time Google Gemini Live Stage OR Clean Chat Thread */}
      {liveActive ? (
        <div className="h-[clamp(260px,48dvh,420px)] px-4 sm:px-5 py-4 sm:py-6 bg-slate-50/40 flex flex-col items-center justify-between text-center rounded-b-2xl dt-reveal overflow-y-auto">
          <p className="text-xs font-semibold text-blue-600">
            {livePhase === 'connecting' ? 'Connecting...' : `Voice: ${activeVoiceInfo.label}`}
          </p>

          {/* Reactive Audio Orb — Single Royal Blue Accent */}
          <div className="flex flex-col items-center gap-3 sm:gap-4 my-2">
            <button
              type="button"
              onClick={handleInterruptOrb}
              aria-label={
                livePhase === 'speaking' ? 'Tap to interrupt Gemini' : 'Gemini Live listening'
              }
              className="relative flex h-24 w-24 sm:h-32 sm:w-32 items-center justify-center rounded-full cursor-pointer focus:outline-none"
            >
              <span
                style={{ transform: `scale(${orbScale * 1.18})` }}
                className={`absolute inset-2 rounded-full transition-transform duration-100 ${
                  liveMuted
                    ? 'bg-slate-400/15'
                    : livePhase === 'speaking'
                    ? 'bg-blue-600/25'
                    : livePhase === 'listening'
                    ? 'bg-blue-500/20'
                    : 'bg-blue-500/10 animate-pulse'
                }`}
              />
              <span
                style={{ transform: `scale(${orbScale})` }}
                className={`relative flex h-16 w-16 sm:h-20 sm:w-20 items-center justify-center rounded-full text-white shadow-xl transition-transform duration-75 ${
                  liveMuted
                    ? 'bg-slate-600 shadow-slate-600/25'
                    : livePhase === 'speaking'
                    ? 'bg-blue-700 shadow-blue-600/35'
                    : livePhase === 'listening'
                    ? 'bg-blue-600 shadow-blue-600/35'
                    : 'bg-slate-700 shadow-slate-700/25'
                }`}
              >
                {liveMuted ? (
                  <MicOff className="h-7 w-7 sm:h-8 sm:w-8" />
                ) : livePhase === 'speaking' ? (
                  <AudioLines className="h-7 w-7 sm:h-8 sm:w-8" />
                ) : livePhase === 'connecting' ? (
                  <Radio className="h-7 w-7 sm:h-8 sm:w-8 animate-spin" />
                ) : (
                  <Mic className="h-7 w-7 sm:h-8 sm:w-8" />
                )}
              </span>
            </button>

            <div className="space-y-1.5 max-w-xs min-h-[52px] sm:min-h-[64px]">
              <p className="font-display text-sm font-bold text-slate-900">
                {livePhase === 'connecting'
                  ? 'Connecting to Gemini Live...'
                  : liveMuted
                  ? 'Microphone muted'
                  : livePhase === 'speaking'
                  ? 'Speaking...'
                  : 'Listening — speak naturally'}
              </p>

              {livePhase === 'speaking' && liveAiCaption ? (
                <p className="text-xs text-slate-600 line-clamp-3 leading-relaxed">
                  {liveAiCaption}
                </p>
              ) : liveUserCaption ? (
                <p className="text-xs text-blue-700 font-medium line-clamp-2">
                  &ldquo;{liveUserCaption}&rdquo;
                </p>
              ) : (
                <p className="text-xs text-slate-500">
                  Speak in Urdu or English. Tap the orb anytime to interrupt.
                </p>
              )}
            </div>
          </div>

          {/* Live Controls: Mute Mic + End Live */}
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={handleToggleLiveMute}
              disabled={livePhase === 'connecting'}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-4 py-2 text-xs font-semibold cursor-pointer transition-colors disabled:opacity-50 ${
                liveMuted
                  ? 'border-blue-300 bg-blue-50 text-blue-700'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
              }`}
            >
              {liveMuted ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
              <span>{liveMuted ? 'Unmute' : 'Mute'}</span>
            </button>

            <button
              type="button"
              onClick={endLiveSession}
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 cursor-pointer transition-colors"
            >
              <PhoneOff className="h-3.5 w-3.5" />
              <span>End Live</span>
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Clean Companion Chat Thread */}
          <div
            ref={scrollRef}
            className="h-[clamp(220px,42dvh,380px)] overflow-y-auto px-3 sm:px-3.5 py-3 sm:py-3.5 space-y-2.5 bg-slate-50/40"
          >
            {messages.map((msg) => {
              const isUser = msg.role === 'user';
              const isSpeakingThis = speakingId === msg.id;

              if (isUser) {
                return (
                  <div key={msg.id} className="flex justify-end dt-msg-in">
                    <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-blue-600 px-3.5 py-2 text-xs text-white leading-relaxed shadow-2xs break-words">
                      {msg.text}
                    </div>
                  </div>
                );
              }

              return (
                <div key={msg.id} className="flex justify-start dt-msg-in">
                  <div className="max-w-[90%] rounded-2xl rounded-bl-sm border border-slate-200 bg-white px-3.5 py-2.5 shadow-2xs space-y-1.5 break-words">
                    <p className="text-xs text-slate-800 leading-relaxed whitespace-pre-line">
                      {renderFormattedText(msg.text)}
                    </p>

                    {Array.isArray(msg.actions) && msg.actions.length > 0 ? (
                      <div className="pt-1.5 border-t border-slate-100 space-y-1">
                        {msg.actions.map((act, idx) => (
                          <p
                            key={idx}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700"
                          >
                            <Check className="h-3 w-3 shrink-0" />
                            <span>{act}</span>
                          </p>
                        ))}
                      </div>
                    ) : null}

                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => speakBubble(msg)}
                        title={isSpeakingThis ? 'Stop speaking' : `Listen (${activeVoiceInfo.label})`}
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
                    </div>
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

          {/* Listening / Speaking / Error Status Bar */}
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
                  <span className="dt-eq-bars text-blue-600" aria-hidden="true">
                    <span />
                    <span />
                    <span />
                  </span>
                  Speaking ({activeVoiceInfo.label})...
                </span>
              )}

              {speakingId ? (
                <button
                  type="button"
                  onClick={stopAllAudio}
                  className="rounded-md bg-white border border-blue-200 px-2 py-0.5 text-[10px] font-semibold text-blue-700 hover:bg-blue-100 cursor-pointer"
                >
                  Stop
                </button>
              ) : null}
            </div>
          ) : null}

          {/* Input Form + Voice Mic Button */}
          {quota ? (
            <div className="px-3.5 py-1.5 border-t border-slate-100 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono-code text-slate-500">
              <span>
                Chats {quota.usage?.chatCount ?? 0}/{quota.limits?.chatCount ?? 30}
              </span>
              <span>
                Live {Math.round((quota.usage?.liveSeconds ?? 0) / 60)}m/{Math.round((quota.limits?.liveSeconds ?? 600) / 60)}m
              </span>
              <span className="uppercase font-semibold text-blue-600">
                {quota.lifetimePro ? 'Pro · Lifetime' : quota.plan}
              </span>
            </div>
          ) : null}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void submitMessage(input);
            }}
            className="rounded-b-2xl p-3 border-t border-slate-100 bg-white flex items-center gap-1.5"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                lockedLanguage === 'en'
                  ? 'Talk to your AI companion...'
                  : 'Baat karo ya Live dabao...'
              }
              className="flex-1 rounded-xl input-clean px-3 py-2 text-xs placeholder:text-slate-400"
            />

            <button
              type="button"
              onClick={toggleVoiceInput}
              title={listening ? 'Stop listening' : 'Speak one message'}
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
        </>
      )}
    </div>
  );
}
