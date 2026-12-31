// Procedural Web Audio API sound design + chill lo-fi Rhodes retail checkout soundtrack

const PENTATONIC_SCALE = [
  523.25, // C5
  587.33, // D5
  659.25, // E5
  783.99, // G5
  880.0,  // A5
  1046.5, // C6
  1174.66, // D6
  1318.51, // E6
  1567.98, // G6
];

// Warm chill lo-fi jazz-pop progression (Fmaj7 -> Em7 -> Dm9 -> Cmaj7)
const CHILL_CHORDS: readonly number[][] = [
  [174.61, 220.0, 261.63, 329.63, 392.0], // Fmaj9
  [164.81, 196.0, 246.94, 293.66, 392.0], // Em7
  [146.83, 174.61, 220.0, 261.63, 329.63], // Dm9
  [130.81, 164.81, 196.0, 246.94, 293.66], // Cmaj9
];

const CHILL_BASS: readonly number[] = [87.31, 82.41, 73.42, 65.41];
const CHILL_MELODY: ReadonlyArray<{ step: number; freq: number; dur: number }> = [
  { step: 0, freq: 523.25, dur: 0.9 },
  { step: 3, freq: 659.25, dur: 0.6 },
  { step: 6, freq: 587.33, dur: 0.7 },
  { step: 8, freq: 493.88, dur: 1.0 },
  { step: 11, freq: 587.33, dur: 0.6 },
  { step: 14, freq: 659.25, dur: 0.65 },
  { step: 16, freq: 523.25, dur: 0.95 },
  { step: 20, freq: 440.0, dur: 0.8 },
  { step: 24, freq: 392.0, dur: 1.1 },
  { step: 28, freq: 493.88, dur: 0.7 },
  { step: 30, freq: 587.33, dur: 0.6 },
];

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private musicFilter: BiquadFilterNode | null = null;
  private muted = false;
  private musicMuted = false;
  private musicTimer: number | null = null;
  private musicStep = 0;
  private lastPickupMs = 0;
  private lastStepMs = 0;
  private lastPushMs = 0;
  private noiseBuffer: AudioBuffer | null = null;

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.42;
      this.masterGain.connect(this.ctx.destination);

      this.musicFilter = this.ctx.createBiquadFilter();
      this.musicFilter.type = 'lowpass';
      this.musicFilter.frequency.value = 1350;
      this.musicFilter.Q.value = 0.7;

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = this.musicMuted ? 0 : 0.24;
      this.musicFilter.connect(this.musicGain);
      this.musicGain.connect(this.masterGain);

      // Shared soft noise buffer for paper foley, footsteps, and lo-fi brushes
      const len = Math.floor(this.ctx.sampleRate * 0.5);
      this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const ch = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) {
        ch[i] = Math.random() * 2 - 1;
      }

      this.startChillMusicLoop();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public isMusicMuted(): boolean {
    return this.musicMuted;
  }

  public setMuted(mute: boolean): void {
    this.muted = mute;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(mute ? 0 : 0.42, this.ctx.currentTime, 0.03);
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  public setMusicMuted(mute: boolean): void {
    this.musicMuted = mute;
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setTargetAtTime(mute ? 0 : 0.24, this.ctx.currentTime, 0.08);
    }
  }

  public toggleMusic(): boolean {
    this.setMusicMuted(!this.musicMuted);
    return this.musicMuted;
  }

  private startChillMusicLoop(): void {
    if (this.musicTimer !== null || !this.ctx) return;
    const stepMs = 415; // ~72 BPM relaxed lo-fi groove
    this.musicTimer = window.setInterval(() => {
      if (!this.ctx || !this.musicFilter || this.muted || this.musicMuted || this.ctx.state !== 'running') {
        return;
      }
      const now = this.ctx.currentTime;
      const stepInBar = this.musicStep % 8;
      const chordIdx = Math.floor(this.musicStep / 8) % CHILL_CHORDS.length;

      // Warm Rhodes chord swell at the start of every bar
      if (stepInBar === 0) {
        const chord = CHILL_CHORDS[chordIdx];
        chord.forEach((freq, i) => {
          this.playMusicPad(freq, 3.15, 0.085 - i * 0.008, now + i * 0.018);
        });
        // Deep gentle sub-bass root
        this.playMusicBass(CHILL_BASS[chordIdx], 2.8, now);
      }

      // Soft syncopated Rhodes pluck on beat 5
      if (stepInBar === 5) {
        const chord = CHILL_CHORDS[chordIdx];
        this.playMusicPad(chord[2], 0.9, 0.048, now);
        this.playMusicPad(chord[3], 0.9, 0.042, now + 0.03);
      }

      // Delicate bell-like melody note
      const melStep = this.musicStep % 32;
      for (const n of CHILL_MELODY) {
        if (n.step === melStep) {
          this.playMusicBell(n.freq, n.dur, 0.052, now);
        }
      }

      // Brushed lo-fi shaker & warm soft kick
      if (stepInBar % 2 === 1) {
        this.playBrushHat(stepInBar === 3 || stepInBar === 7 ? 0.035 : 0.02, now);
      }
      if (stepInBar === 0 || stepInBar === 3) {
        this.playSoftKick(now);
      }

      this.musicStep = (this.musicStep + 1) % 32;
    }, stepMs);
  }

  private playMusicPad(freq: number, dur: number, vol: number, startTime: number): void {
    if (!this.ctx || !this.musicFilter) return;
    const osc = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc2.type = 'triangle';
    osc.frequency.setValueAtTime(freq, startTime);
    osc2.frequency.setValueAtTime(freq * 1.003, startTime);
    const over = this.ctx.createGain();
    over.gain.value = 0.25;

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(vol, startTime + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);

    osc.connect(gain);
    osc2.connect(over);
    over.connect(gain);
    gain.connect(this.musicFilter);
    osc.start(startTime);
    osc2.start(startTime);
    osc.stop(startTime + dur + 0.05);
    osc2.stop(startTime + dur + 0.05);
  }

  private playMusicBass(freq: number, dur: number, startTime: number): void {
    if (!this.ctx || !this.musicFilter) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, startTime);
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(0.16, startTime + 0.06);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);
    osc.connect(gain);
    gain.connect(this.musicFilter);
    osc.start(startTime);
    osc.stop(startTime + dur + 0.05);
  }

  private playMusicBell(freq: number, dur: number, vol: number, startTime: number): void {
    if (!this.ctx || !this.musicFilter) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, startTime);
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(vol, startTime + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);
    osc.connect(gain);
    gain.connect(this.musicFilter);
    osc.start(startTime);
    osc.stop(startTime + dur + 0.04);
  }

  private playSoftKick(startTime: number): void {
    if (!this.ctx || !this.musicFilter) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(102, startTime);
    osc.frequency.exponentialRampToValueAtTime(42, startTime + 0.14);
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(0.14, startTime + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.18);
    osc.connect(gain);
    gain.connect(this.musicFilter);
    osc.start(startTime);
    osc.stop(startTime + 0.2);
  }

  private playBrushHat(vol: number, startTime: number): void {
    if (!this.ctx || !this.musicGain || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 5200;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(vol, startTime + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.09);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicGain);
    src.start(startTime, Math.random() * 0.2, 0.11);
  }

  private playTone(
    freq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    delay = 0,
  ): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playFootstep(onPile: boolean): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const nowMs = performance.now();
    if (nowMs - this.lastStepMs < 260) return;
    this.lastStepMs = nowMs;

    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = onPile ? 1900 + Math.random() * 800 : 380 + Math.random() * 140;
    filter.Q.value = onPile ? 1.4 : 2.1;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(onPile ? 0.14 : 0.085, now + 0.014);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + (onPile ? 0.09 : 0.065));

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now, Math.random() * 0.25, 0.11);
  }

  public playPushRustle(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const nowMs = performance.now();
    if (nowMs - this.lastPushMs < 130) return;
    this.lastPushMs = nowMs;

    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 3200 + Math.random() * 1100;
    filter.Q.value = 1.9;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.075, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now, Math.random() * 0.25, 0.09);
  }

  public playPickup(tierIndex: number): void {
    const nowMs = performance.now();
    if (nowMs - this.lastPickupMs < 38) return;
    this.lastPickupMs = nowMs;
    const base = 360 + Math.min(4, tierIndex) * 95 + (Math.random() - 0.5) * 40;
    this.playTone(base, base * 1.48, 0.085, 'sine', 0.22);
  }

  public playSellChime(combo: number): void {
    const idx = Math.min(PENTATONIC_SCALE.length - 1, Math.max(0, combo % PENTATONIC_SCALE.length));
    const freq = PENTATONIC_SCALE[idx];
    this.playTone(freq, freq * 1.02, 0.14, 'triangle', 0.2);
    this.playTone(freq * 1.5, freq * 1.5, 0.09, 'sine', 0.1, 0.025);
  }

  public playBagFull(): void {
    this.playTone(440, 390, 0.09, 'triangle', 0.18);
    this.playTone(390, 320, 0.12, 'triangle', 0.18, 0.09);
  }

  public playUpgrade(): void {
    this.playTone(523.25, 523.25, 0.14, 'triangle', 0.22, 0);
    this.playTone(659.25, 659.25, 0.16, 'triangle', 0.22, 0.055);
    this.playTone(783.99, 1046.5, 0.24, 'sine', 0.24, 0.11);
  }

  public playPaperRustle(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const nowMs = performance.now();
    if (nowMs - this.lastPickupMs < 46) return;
    this.lastPickupMs = nowMs;

    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(2900 + Math.random() * 1100, now);
    filter.Q.value = 1.6;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.24, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now, Math.random() * 0.2, 0.095);
    // Crisp tactile finger-snap transient
    this.playTone(880, 1280, 0.045, 'sine', 0.09, 0.005);
  }

  public playBarcodeBeep(combo: number): void {
    const pitchBoost = Math.min(260, combo * 16);
    // Authentic smooth supermarket optical scanner chime
    this.playTone(2180 + pitchBoost, 2180 + pitchBoost, 0.075, 'sine', 0.18, 0);
    this.playTone(1090 + pitchBoost * 0.5, 1090 + pitchBoost * 0.5, 0.072, 'triangle', 0.12, 0);
  }

  public playRegisterBell(): void {
    this.playTone(1318.51, 1318.51, 0.34, 'sine', 0.22, 0);
    this.playTone(1975.53, 1975.53, 0.48, 'sine', 0.15, 0.045);
    this.playTone(2637.02, 2637.02, 0.38, 'triangle', 0.09, 0.09);
  }

  public playPerfectBeep(): void {
    this.playTone(1567.98, 1567.98, 0.075, 'triangle', 0.2, 0);
    this.playTone(2093.0, 2093.0, 0.18, 'sine', 0.22, 0.055);
  }

  public playBotClick(): void {
    this.playTone(480, 760, 0.075, 'triangle', 0.14, 0);
    this.playTone(960, 1120, 0.05, 'sine', 0.08, 0.04);
  }

  public dispose(): void {
    if (this.musicTimer !== null) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
