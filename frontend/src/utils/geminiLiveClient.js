import { buildGeminiLiveWsUrl, fetchAiSpeechBlob } from '../services/api.js';

const GEMINI_VOICE_STORAGE_KEY = 'devtracker_gemini_voice';

export const GEMINI_VOICES = [
  { id: 'Puck', label: 'Puck', style: 'Warm & Expressive' },
  { id: 'Kore', label: 'Kore', style: 'Clear & Calm' },
  { id: 'Aoede', label: 'Aoede', style: 'Friendly & Natural' },
  { id: 'Charon', label: 'Charon', style: 'Deep & Grounded' },
  { id: 'Fenrir', label: 'Fenrir', style: 'Energetic & Bold' },
  { id: 'Zephyr', label: 'Zephyr', style: 'Bright & Smooth' },
];

export function getSavedGeminiVoice() {
  try {
    const saved = window.localStorage.getItem(GEMINI_VOICE_STORAGE_KEY);
    if (saved && GEMINI_VOICES.some((v) => v.id === saved)) return saved;
  } catch {
    // ignore
  }
  return 'Puck';
}

export function setSavedGeminiVoice(voiceId) {
  try {
    window.localStorage.setItem(GEMINI_VOICE_STORAGE_KEY, voiceId);
  } catch {
    // ignore
  }
}

/* =========================================================================
   1. Gemini 2.5 Flash TTS Audio Player (for regular text chat bubbles)
   ========================================================================= */
let activeTtsAudio = null;
let activeTtsUrl = '';
let activeTtsAbort = null;

export function stopGeminiTts() {
  if (activeTtsAbort) {
    try {
      activeTtsAbort.abort();
    } catch {
      // ignore
    }
    activeTtsAbort = null;
  }
  if (activeTtsAudio) {
    try {
      activeTtsAudio.pause();
      activeTtsAudio.src = '';
    } catch {
      // ignore
    }
    activeTtsAudio = null;
  }
  if (activeTtsUrl) {
    try {
      URL.revokeObjectURL(activeTtsUrl);
    } catch {
      // ignore
    }
    activeTtsUrl = '';
  }
}

export async function playGeminiTts({ text, voiceName = 'Puck', tone = 'wisdom', language = 'mix', onEnd }) {
  stopGeminiTts();
  const controller = new AbortController();
  activeTtsAbort = controller;

  const blob = await fetchAiSpeechBlob({ text, voiceName, tone, language }, controller.signal);
  if (activeTtsAbort !== controller) return false;

  const url = URL.createObjectURL(blob);
  activeTtsUrl = url;
  const audio = new Audio(url);
  activeTtsAudio = audio;

  audio.onended = () => {
    if (activeTtsAudio === audio) {
      stopGeminiTts();
      if (onEnd) onEnd();
    }
  };
  audio.onerror = () => {
    if (activeTtsAudio === audio) {
      stopGeminiTts();
      if (onEnd) onEnd();
    }
  };

  await audio.play();
  return true;
}

/* =========================================================================
   2. Real-Time Bidirectional Gemini Live Native Audio Client
      - Captures mic -> 16 kHz Int16 PCM -> streams over WebSocket
      - Receives 24 kHz Int16 PCM -> schedules gapless Web Audio playback
      - Supports instant barge-in interruption (<10ms) & live transcripts
   ========================================================================= */
function downsampleFloat32ToInt16(floatBuffer, inputSampleRate, targetSampleRate = 16000) {
  if (inputSampleRate === targetSampleRate) {
    const out = new Int16Array(floatBuffer.length);
    for (let i = 0; i < floatBuffer.length; i += 1) {
      const clamped = Math.max(-1, Math.min(1, floatBuffer[i]));
      out[i] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
    }
    return out;
  }

  const ratio = inputSampleRate / targetSampleRate;
  const outLength = Math.max(1, Math.round(floatBuffer.length / ratio));
  const out = new Int16Array(outLength);

  for (let i = 0; i < outLength; i += 1) {
    const srcPos = i * ratio;
    const idx = Math.floor(srcPos);
    const frac = srcPos - idx;
    const s0 = floatBuffer[idx] ?? 0;
    const s1 = floatBuffer[Math.min(idx + 1, floatBuffer.length - 1)] ?? s0;
    const sample = s0 + (s1 - s0) * frac;
    const clamped = Math.max(-1, Math.min(1, sample));
    out[i] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
  }
  return out;
}

function int16ToBase64(int16Array) {
  const bytes = new Uint8Array(int16Array.buffer, int16Array.byteOffset, int16Array.byteLength);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
  }
  return window.btoa(binary);
}

function base64Pcm24kToFloat32(base64) {
  const binary = window.atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  const view = new DataView(bytes.buffer);
  const sampleCount = Math.floor(len / 2);
  const float32 = new Float32Array(sampleCount);
  let sumSq = 0;
  for (let i = 0; i < sampleCount; i += 1) {
    const s = view.getInt16(i * 2, true) / 32768;
    float32[i] = s;
    sumSq += s * s;
  }
  const rms = sampleCount > 0 ? Math.sqrt(sumSq / sampleCount) : 0;
  return { float32, rms };
}

export class GeminiLiveSession {
  constructor({
    voice = 'Puck',
    lockedLanguage = '',
    onReady,
    onPhaseChange,
    onLevel,
    onInputTranscript,
    onOutputTranscript,
    onTurnComplete,
    onError,
    onClose,
  }) {
    this.voice = voice;
    this.lockedLanguage = lockedLanguage || '';
    this.onReady = onReady;
    this.onPhaseChange = onPhaseChange;
    this.onLevel = onLevel;
    this.onInputTranscript = onInputTranscript;
    this.onOutputTranscript = onOutputTranscript;
    this.onTurnComplete = onTurnComplete;
    this.onError = onError;
    this.onClose = onClose;

    this.ws = null;
    this.mediaStream = null;
    this.captureCtx = null;
    this.processorNode = null;
    this.sourceNode = null;
    this.silentGain = null;

    this.playbackCtx = null;
    this.nextPlayTime = 0;
    this.activeSources = new Set();

    this.muted = false;
    this.closed = false;
    this.ready = false;
    this.isSpeaking = false;
  }

  async start() {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('Microphone access is not supported in this browser.');
    }

    // 1. Request microphone with hardware AEC so you can speak naturally while Gemini talks
    this.mediaStream = await navigator.mediaDevices.getUserMedia({
      audio: {
        channelCount: 1,
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });

    // 2. Initialize Web Audio contexts inside user gesture
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    this.captureCtx = new AudioCtx();
    this.playbackCtx = new AudioCtx({ sampleRate: 24000 });
    if (this.captureCtx.state === 'suspended') await this.captureCtx.resume();
    if (this.playbackCtx.state === 'suspended') await this.playbackCtx.resume();

    // 3. Connect authenticated WebSocket to Express Gemini Live bridge
    const wsUrl = buildGeminiLiveWsUrl({
      voice: this.voice,
      lang: this.lockedLanguage,
    });

    await new Promise((resolve, reject) => {
      const ws = new WebSocket(wsUrl);
      this.ws = ws;
      let settled = false;

      const fail = (message) => {
        if (!settled) {
          settled = true;
          reject(new Error(message));
        }
      };

      ws.onmessage = (event) => {
        let msg;
        try {
          msg = JSON.parse(event.data);
        } catch {
          return;
        }

        if (msg.type === 'ready') {
          this.ready = true;
          this.startMicStreaming();
          if (this.onPhaseChange) this.onPhaseChange('listening');
          if (this.onReady) this.onReady(msg);
          if (!settled) {
            settled = true;
            resolve();
          }
          return;
        }

        if (msg.type === 'audio' && msg.data) {
          this.enqueuePcm24k(msg.data);
          return;
        }

        if (msg.type === 'interrupted') {
          this.flushPlayback();
          if (this.onPhaseChange) this.onPhaseChange('listening');
          return;
        }

        if (msg.type === 'input_transcript' && msg.text) {
          if (this.onInputTranscript) this.onInputTranscript(msg.text);
          return;
        }

        if (msg.type === 'output_transcript' && msg.text) {
          if (this.onOutputTranscript) this.onOutputTranscript(msg.text);
          return;
        }

        if (msg.type === 'turn_complete') {
          if (this.onTurnComplete) this.onTurnComplete();
          if (this.activeSources.size === 0 && this.onPhaseChange) {
            this.onPhaseChange('listening');
          }
          return;
        }

        if (msg.type === 'error') {
          fail(msg.message || 'Gemini Live connection failed.');
          if (this.onError) this.onError(msg.message || 'Gemini Live error.');
        }
      };

      ws.onerror = () => {
        fail('Could not connect to Gemini Live Voice server.');
      };

      ws.onclose = () => {
        if (!settled) {
          fail('Gemini Live session closed before connecting.');
        }
        if (!this.closed) {
          this.stop();
          if (this.onClose) this.onClose();
        }
      };
    });
  }

  startMicStreaming() {
    if (!this.captureCtx || !this.mediaStream || this.closed) return;

    const source = this.captureCtx.createMediaStreamSource(this.mediaStream);
    const processor = this.captureCtx.createScriptProcessor(2048, 1, 1);
    const silentGain = this.captureCtx.createGain();
    silentGain.gain.value = 0;

    processor.onaudioprocess = (event) => {
      if (this.closed || !this.ready || this.muted) {
        if (this.onLevel) this.onLevel({ mic: 0 });
        return;
      }
      const input = event.inputBuffer.getChannelData(0);

      // Compute smooth mic amplitude for visual orb feedback
      let sumSq = 0;
      for (let i = 0; i < input.length; i += 4) {
        sumSq += input[i] * input[i];
      }
      const rms = Math.sqrt(sumSq / Math.max(1, input.length / 4));
      const micLevel = Math.min(1, rms * 5.5);
      if (this.onLevel) this.onLevel({ mic: micLevel });

      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        const pcm16 = downsampleFloat32ToInt16(input, this.captureCtx.sampleRate, 16000);
        const base64 = int16ToBase64(pcm16);
        this.ws.send(JSON.stringify({ type: 'audio', data: base64 }));
      }
    };

    source.connect(processor);
    processor.connect(silentGain);
    silentGain.connect(this.captureCtx.destination);

    this.sourceNode = source;
    this.processorNode = processor;
    this.silentGain = silentGain;
  }

  enqueuePcm24k(base64) {
    if (!this.playbackCtx || this.closed) return;
    if (this.playbackCtx.state === 'suspended') {
      void this.playbackCtx.resume();
    }

    const { float32, rms } = base64Pcm24kToFloat32(base64);
    if (float32.length === 0) return;

    const buffer = this.playbackCtx.createBuffer(1, float32.length, 24000);
    buffer.copyToChannel(float32, 0);

    const source = this.playbackCtx.createBufferSource();
    source.buffer = buffer;
    source.connect(this.playbackCtx.destination);

    const now = this.playbackCtx.currentTime;
    const startAt = Math.max(now + 0.02, this.nextPlayTime);
    this.nextPlayTime = startAt + buffer.duration;

    this.activeSources.add(source);
    if (!this.isSpeaking) {
      this.isSpeaking = true;
      if (this.onPhaseChange) this.onPhaseChange('speaking');
    }

    const aiLevel = Math.min(1, rms * 4.5);
    if (this.onLevel) this.onLevel({ ai: aiLevel });

    source.onended = () => {
      this.activeSources.delete(source);
      if (this.activeSources.size === 0 && !this.closed) {
        this.isSpeaking = false;
        if (this.onLevel) this.onLevel({ ai: 0 });
        if (this.onPhaseChange) this.onPhaseChange('listening');
      }
    };

    source.start(startAt);
  }

  flushPlayback() {
    for (const src of this.activeSources) {
      try {
        src.onended = null;
        src.stop();
      } catch {
        // ignore
      }
    }
    this.activeSources.clear();
    this.nextPlayTime = 0;
    this.isSpeaking = false;
    if (this.onLevel) this.onLevel({ ai: 0 });
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    if (this.muted && this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'audio_end' }));
    }
  }

  stop() {
    this.closed = true;
    this.ready = false;
    this.flushPlayback();

    if (this.processorNode) {
      try {
        this.processorNode.onaudioprocess = null;
        this.processorNode.disconnect();
      } catch {
        // ignore
      }
      this.processorNode = null;
    }
    if (this.sourceNode) {
      try {
        this.sourceNode.disconnect();
      } catch {
        // ignore
      }
      this.sourceNode = null;
    }
    if (this.silentGain) {
      try {
        this.silentGain.disconnect();
      } catch {
        // ignore
      }
      this.silentGain = null;
    }
    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach((t) => t.stop());
      this.mediaStream = null;
    }
    if (this.captureCtx) {
      try {
        void this.captureCtx.close();
      } catch {
        // ignore
      }
      this.captureCtx = null;
    }
    if (this.playbackCtx) {
      try {
        void this.playbackCtx.close();
      } catch {
        // ignore
      }
      this.playbackCtx = null;
    }
    if (this.ws) {
      try {
        this.ws.onclose = null;
        this.ws.onerror = null;
        this.ws.onmessage = null;
        if (this.ws.readyState <= WebSocket.OPEN) this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
  }
}
