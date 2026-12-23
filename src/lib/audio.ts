"use client";

/**
 * KakiGatal Studio WebAudio Engine
 * Vibrant Nusantara adventure BGM (Rhodes chords + pentatonic marimba/angklung + soft groove)
 * and juicy, tactile Nintendo-inspired synthesized SFX with stereo hall reverb.
 */

export interface AudioSettings {
  bgmEnabled: boolean;
  sfxEnabled: boolean;
  bgmVolume: number; // 0..1
  sfxVolume: number; // 0..1
}

const STORAGE_KEY = "kakigatal_audio_v3";

const DEFAULT_SETTINGS: AudioSettings = {
  bgmEnabled: true,
  sfxEnabled: true,
  bgmVolume: 0.34,
  sfxVolume: 0.72,
};

// Warm tropical adventure progression (Fmaj7 -> Em7 -> Dm9 -> Cmaj7 -> Bbmaj7 -> Am7 -> Gm9 -> C13)
const PROGRESSION: number[][] = [
  [174.61, 220.0, 261.63, 329.63],
  [164.81, 196.0, 246.94, 293.66],
  [146.83, 220.0, 261.63, 329.63],
  [130.81, 196.0, 246.94, 329.63],
  [233.08, 293.66, 349.23, 440.0],
  [220.0, 261.63, 329.63, 392.0],
  [196.0, 233.08, 293.66, 349.23],
  [130.81, 196.0, 233.08, 329.63],
];

// Playful Indonesian Pelog/Major pentatonic marimba motif
const MARIMBA_SCALE = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];

class KakiGatalAudioEngine {
  private ctx: AudioContext | null = null;
  private bgmBus: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private reverbSend: GainNode | null = null;
  private bgmTimer: number | null = null;
  private stepIdx = 0;
  private settings: AudioSettings = { ...DEFAULT_SETTINGS };
  private listeners = new Set<(s: AudioSettings) => void>();
  private unlocked = false;

  constructor() {
    if (typeof window !== "undefined") {
      try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          this.settings = {
            bgmEnabled:
              typeof parsed.bgmEnabled === "boolean"
                ? parsed.bgmEnabled
                : DEFAULT_SETTINGS.bgmEnabled,
            sfxEnabled:
              typeof parsed.sfxEnabled === "boolean"
                ? parsed.sfxEnabled
                : DEFAULT_SETTINGS.sfxEnabled,
            bgmVolume:
              typeof parsed.bgmVolume === "number"
                ? Math.min(1, Math.max(0, parsed.bgmVolume))
                : DEFAULT_SETTINGS.bgmVolume,
            sfxVolume:
              typeof parsed.sfxVolume === "number"
                ? Math.min(1, Math.max(0, parsed.sfxVolume))
                : DEFAULT_SETTINGS.sfxVolume,
          };
        }
      } catch {
        // ignore storage errors
      }
    }
  }

  private buildImpulseResponse(ctx: AudioContext, durationSec = 1.6): AudioBuffer {
    const rate = ctx.sampleRate;
    const length = Math.floor(rate * durationSec);
    const impulse = ctx.createBuffer(2, length, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        const decay = Math.pow(1 - i / length, 2.7);
        data[i] = (Math.random() * 2 - 1) * decay * 0.4;
      }
    }
    return impulse;
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();

      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -16;
      comp.knee.value = 14;
      comp.ratio.value = 3;
      comp.attack.value = 0.008;
      comp.release.value = 0.2;
      comp.connect(this.ctx.destination);

      const convolver = this.ctx.createConvolver();
      convolver.buffer = this.buildImpulseResponse(this.ctx, 1.5);
      const wetGain = this.ctx.createGain();
      wetGain.gain.value = 0.24;
      convolver.connect(wetGain);
      wetGain.connect(comp);

      this.reverbSend = this.ctx.createGain();
      this.reverbSend.gain.value = 1.0;
      this.reverbSend.connect(convolver);

      this.bgmBus = this.ctx.createGain();
      const lp = this.ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 2800;
      this.bgmBus.connect(lp);
      lp.connect(comp);
      lp.connect(this.reverbSend);

      this.sfxBus = this.ctx.createGain();
      this.sfxBus.connect(comp);

      this.applyGains();
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private applyGains() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.bgmBus) {
      const v = this.settings.bgmEnabled ? this.settings.bgmVolume * 0.34 : 0.0001;
      this.bgmBus.gain.cancelScheduledValues(now);
      this.bgmBus.gain.setTargetAtTime(v, now, 0.14);
    }
    if (this.sfxBus) {
      const v = this.settings.sfxEnabled ? this.settings.sfxVolume * 0.85 : 0.0001;
      this.sfxBus.gain.cancelScheduledValues(now);
      this.sfxBus.gain.setTargetAtTime(v, now, 0.03);
    }
  }

  private persist() {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.settings));
    } catch {
      // ignore
    }
    this.listeners.forEach((cb) => cb({ ...this.settings }));
  }

  public getSettings(): AudioSettings {
    return { ...this.settings };
  }

  public subscribe(cb: (s: AudioSettings) => void): () => void {
    this.listeners.add(cb);
    cb({ ...this.settings });
    return () => this.listeners.delete(cb);
  }

  public unlock() {
    this.unlocked = true;
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (this.settings.bgmEnabled && this.bgmTimer === null) {
      this.startBgmLoop();
    }
  }

  public updateSettings(patch: Partial<AudioSettings>) {
    this.settings = { ...this.settings, ...patch };
    this.ensureContext();
    this.applyGains();
    if (this.settings.bgmEnabled && this.unlocked) {
      this.startBgmLoop();
    } else if (!this.settings.bgmEnabled) {
      this.stopBgmLoop();
    }
    this.persist();
  }

  public toggleMuteAll() {
    const anyOn = this.settings.bgmEnabled || this.settings.sfxEnabled;
    this.updateSettings({ bgmEnabled: !anyOn, sfxEnabled: !anyOn });
  }

  private playRhodesNote(freq: number, startTime: number, dur: number, peak: number) {
    if (!this.ctx || !this.bgmBus) return;
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc1.type = "sine";
    osc2.type = "triangle";
    osc1.frequency.setValueAtTime(freq, startTime);
    osc2.frequency.setValueAtTime(freq * 2, startTime);

    const g2 = this.ctx.createGain();
    g2.gain.setValueAtTime(0.16, startTime);
    g2.gain.exponentialRampToValueAtTime(0.008, startTime + 0.42);

    g.gain.setValueAtTime(0.0001, startTime);
    g.gain.linearRampToValueAtTime(peak, startTime + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);

    osc1.connect(g);
    osc2.connect(g2);
    g2.connect(g);
    g.connect(this.bgmBus);
    osc1.start(startTime);
    osc2.start(startTime);
    osc1.stop(startTime + dur + 0.05);
    osc2.stop(startTime + dur + 0.05);
  }

  private playMarimbaNote(freq: number, startTime: number, peak: number) {
    if (!this.ctx || !this.bgmBus) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, startTime);
    g.gain.setValueAtTime(0.0001, startTime);
    g.gain.linearRampToValueAtTime(peak, startTime + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.45);
    osc.connect(g);
    g.connect(this.bgmBus);
    osc.start(startTime);
    osc.stop(startTime + 0.5);
  }

  private playSoftShaker(startTime: number, gainPeak: number) {
    if (!this.ctx || !this.bgmBus) return;
    const buf = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * 0.045), this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) {
      d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (d.length * 0.35));
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const hp = this.ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 5200;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gainPeak, startTime);
    src.connect(hp);
    hp.connect(g);
    g.connect(this.bgmBus);
    src.start(startTime);
  }

  private startBgmLoop() {
    if (this.bgmTimer !== null || typeof window === "undefined") return;
    const scheduleBar = () => {
      if (!this.settings.bgmEnabled || !this.ctx || !this.bgmBus) return;
      const now = this.ctx.currentTime + 0.05;
      const chord = PROGRESSION[this.stepIdx % PROGRESSION.length];
      const barDur = 2.6;

      // Warm Rhodes chord pad
      chord.forEach((f, idx) => {
        this.playRhodesNote(f, now + idx * 0.032, barDur * 1.15, 0.075);
      });

      // Soft bass pulse
      this.playRhodesNote(chord[0] / 2, now, 1.4, 0.09);

      // Gentle rhythmic shaker & tropical marimba accents
      for (let b = 0; b < 4; b++) {
        this.playSoftShaker(now + b * (barDur / 4), b % 2 === 0 ? 0.026 : 0.014);
      }

      const m1 = MARIMBA_SCALE[(this.stepIdx * 2 + 1) % MARIMBA_SCALE.length];
      const m2 = MARIMBA_SCALE[(this.stepIdx * 3 + 2) % MARIMBA_SCALE.length];
      this.playMarimbaNote(m1, now + 0.65, 0.052);
      if (this.stepIdx % 2 === 0) {
        this.playMarimbaNote(m2, now + 1.62, 0.044);
      }

      this.stepIdx += 1;
    };

    scheduleBar();
    this.bgmTimer = window.setInterval(scheduleBar, 2600);
  }

  private stopBgmLoop() {
    if (this.bgmTimer !== null) {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  // ==================== JUICY GAME FOLEY SFX ====================

  private tone(
    freqStart: number,
    freqEnd: number,
    dur: number,
    type: OscillatorType,
    peak: number,
    delay = 0,
    withReverb = false
  ) {
    if (!this.settings.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus) return;
    const now = ctx.currentTime + delay;

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + dur);
    }

    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(peak, now + 0.007);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    osc.connect(g);
    g.connect(this.sfxBus);
    if (withReverb && this.reverbSend) g.connect(this.reverbSend);

    osc.start(now);
    osc.stop(now + dur + 0.03);
  }

  /** Crisp marimba wooden hover blip */
  public playHover() {
    this.tone(720, 880, 0.042, "sine", 0.065);
  }

  /** Tactile Nintendo-style menu pop-click */
  public playClick() {
    this.tone(540, 290, 0.055, "triangle", 0.16);
    this.tone(1180, 920, 0.03, "sine", 0.07, 0.005);
  }

  /** Satisfying bouncy rubber-pin plop when dropping guess marker */
  public playPinDrop() {
    this.tone(420, 155, 0.075, "sine", 0.22);
    this.tone(740, 1080, 0.095, "triangle", 0.14, 0.025, true);
  }

  /** Smooth road-glide whoosh when walking along Google Street View */
  public playStep() {
    if (!this.settings.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus) return;
    const now = ctx.currentTime;

    const len = Math.floor(ctx.sampleRate * 0.15);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      d[i] = (Math.random() * 2 - 1) * Math.sin((i / len) * Math.PI);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;

    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(460, now);
    bp.frequency.exponentialRampToValueAtTime(1650, now + 0.14);
    bp.Q.value = 1.6;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.14, now + 0.045);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

    src.connect(bp);
    bp.connect(g);
    g.connect(this.sfxBus);
    src.start(now);

    // Subtle crisp glide chime
    this.tone(330, 440, 0.09, "sine", 0.06, 0.02);
  }

  /** Kinetic round-intro broadcast stinger (whoosh + warm drum hit + bright chime) */
  public playRoundIntro() {
    if (!this.settings.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus) return;
    const now = ctx.currentTime;

    // Warm low punch drum
    this.tone(150, 52, 0.22, "sine", 0.34, 0);
    // Airy broadcast sweep
    const len = Math.floor(ctx.sampleRate * 0.24);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      d[i] = (Math.random() * 2 - 1) * Math.sin((i / len) * Math.PI);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(320, now);
    bp.frequency.exponentialRampToValueAtTime(2400, now + 0.22);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.sfxBus);
    src.start(now);

    // Bright tropical two-note call
    this.tone(523.25, 523.25, 0.16, "triangle", 0.15, 0.08, true);
    this.tone(783.99, 783.99, 0.28, "triangle", 0.18, 0.17, true);
  }

  /** Crisp odometer score roll-up tick */
  public playScoreTick(ratio = 0.5) {
    const f = 540 + Math.min(1, Math.max(0, ratio)) * 580;
    this.tone(f, f * 1.06, 0.028, "triangle", 0.065);
  }

  /** Dramatic reveal stamp stinger tiered by accuracy */
  public playReveal(score: number) {
    if (score >= 4800) {
      // Legendary 5K sparkle arpeggio
      [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
        this.tone(f, f, 0.42, "triangle", 0.2, i * 0.06, true);
      });
      this.tone(130.81, 65.4, 0.24, "sine", 0.26, 0);
    } else if (score >= 3800) {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
        this.tone(f, f, 0.34, "triangle", 0.17, i * 0.065, true);
      });
    } else if (score >= 2000) {
      [440, 554.37, 659.25].forEach((f, i) => {
        this.tone(f, f, 0.28, "sine", 0.15, i * 0.075, true);
      });
    } else if (score >= 800) {
      this.tone(392, 349.23, 0.22, "triangle", 0.13, 0, true);
      this.tone(329.63, 293.66, 0.26, "sine", 0.12, 0.11, true);
    } else {
      // Playful cartoon low marimba "womp"
      this.tone(246.94, 207.65, 0.22, "sawtooth", 0.08, 0);
      this.tone(196.0, 146.83, 0.36, "triangle", 0.14, 0.14, true);
    }
  }

  /** Duel HP damage punch impact */
  public playDuelHit(heavy = false) {
    this.tone(heavy ? 185 : 140, 42, heavy ? 0.32 : 0.22, "sawtooth", heavy ? 0.28 : 0.2);
    this.tone(heavy ? 110 : 95, 36, 0.28, "sine", 0.32, 0.02);
    if (heavy) {
      this.tone(880, 320, 0.16, "square", 0.09, 0.03);
    }
  }

  /** Countdown woodblock tick (sharper when urgent) */
  public playTimerTick(urgent = false) {
    this.tone(urgent ? 1046 : 740, urgent ? 880 : 660, 0.045, "triangle", urgent ? 0.17 : 0.09);
  }

  /** Celebratory summary / podium victory fanfare */
  public playSummaryFanfare(totalScore: number) {
    const notes =
      totalScore >= 18000
        ? [523.25, 659.25, 783.99, 1046.5, 987.77, 1046.5, 1318.5]
        : [392.0, 493.88, 587.33, 783.99, 1046.5];
    notes.forEach((f, i) => {
      this.tone(f, f, 0.45, "triangle", 0.17, i * 0.085, true);
    });
  }
}

export const audioEngine = new KakiGatalAudioEngine();
