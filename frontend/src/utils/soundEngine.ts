// Procedural Web Audio API synthesizer for reminder chimes and deep-work focus soundscapes.
// Zero external audio files required — works offline and never fails to load.

export type SoundscapeType = 'brown-noise' | 'rain' | 'lofi-drone' | 'binaural-focus';

class FocusAudioEngine {
  private ctx: AudioContext | null = null;
  private activeNodes: Map<SoundscapeType, { stop: () => void; gain: GainNode }> = new Map();

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  playReminderChime(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const freqs = [523.25, 659.25, 783.99, 1046.5];
    freqs.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.09);

      gain.gain.setValueAtTime(0.0001, now + idx * 0.09);
      gain.gain.exponentialRampToValueAtTime(0.11, now + idx * 0.09 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.09 + 0.55);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.09);
      osc.stop(now + idx * 0.09 + 0.6);
    });
  }

  playSuccessPop(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(440, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.14);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  toggleSoundscape(type: SoundscapeType, volume = 0.25): boolean {
    if (this.activeNodes.has(type)) {
      this.stopSoundscape(type);
      return false;
    }

    const ctx = this.ensureContext();
    if (!ctx) return false;

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.001, ctx.currentTime);
    masterGain.gain.linearRampToValueAtTime(Math.max(0.01, volume * 0.35), ctx.currentTime + 0.4);
    masterGain.connect(ctx.destination);

    if (type === 'brown-noise' || type === 'rain') {
      const bufferSize = ctx.sampleRate * 3;
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const output = buffer.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        if (type === 'brown-noise') {
          output[i] = (lastOut + 0.02 * white) / 1.02;
          lastOut = output[i];
          output[i] *= 3.0;
        } else {
          output[i] = white * 0.45;
        }
      }

      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = type === 'rain' ? 'bandpass' : 'lowpass';
      filter.frequency.value = type === 'rain' ? 1150 : 320;
      filter.Q.value = type === 'rain' ? 0.65 : 1;

      source.connect(filter);
      filter.connect(masterGain);
      source.start();

      this.activeNodes.set(type, {
        gain: masterGain,
        stop: () => {
          try {
            source.stop();
            source.disconnect();
            filter.disconnect();
            masterGain.disconnect();
          } catch {
            // ignore
          }
        },
      });
      return true;
    }

    if (type === 'lofi-drone') {
      const freqs = [110, 164.81, 220, 277.18];
      const oscs = freqs.map((f) => {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = f;
        const g = ctx.createGain();
        g.gain.value = 0.14;
        osc.connect(g);
        g.connect(masterGain);
        osc.start();
        return osc;
      });

      this.activeNodes.set(type, {
        gain: masterGain,
        stop: () => {
          oscs.forEach((o) => {
            try {
              o.stop();
              o.disconnect();
            } catch {
              // ignore
            }
          });
          masterGain.disconnect();
        },
      });
      return true;
    }

    const merger = ctx.createChannelMerger(2);
    const oscL = ctx.createOscillator();
    const oscR = ctx.createOscillator();
    oscL.type = 'sine';
    oscR.type = 'sine';
    oscL.frequency.value = 200;
    oscR.frequency.value = 240;

    oscL.connect(merger, 0, 0);
    oscR.connect(merger, 0, 1);
    merger.connect(masterGain);
    oscL.start();
    oscR.start();

    this.activeNodes.set(type, {
      gain: masterGain,
      stop: () => {
        try {
          oscL.stop();
          oscR.stop();
          merger.disconnect();
          masterGain.disconnect();
        } catch {
          // ignore
        }
      },
    });
    return true;
  }

  setVolume(type: SoundscapeType, volume: number): void {
    const node = this.activeNodes.get(type);
    if (!node || !this.ctx) return;
    node.gain.gain.linearRampToValueAtTime(
      Math.max(0.001, volume * 0.35),
      this.ctx.currentTime + 0.1
    );
  }

  stopSoundscape(type: SoundscapeType): void {
    const node = this.activeNodes.get(type);
    if (!node) return;
    node.stop();
    this.activeNodes.delete(type);
  }

  stopAll(): void {
    Array.from(this.activeNodes.keys()).forEach((k) => this.stopSoundscape(k));
  }
}

export const soundEngine = new FocusAudioEngine();
