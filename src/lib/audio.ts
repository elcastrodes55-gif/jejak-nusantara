"use client";

/**
 * Studio-Grade Procedural Web Audio Engine for Jejak Nusantara.
 * Uses a synthesized true stereo Hall Reverb (ConvolverNode), warm Rhodes electric piano
 * chord progressions, gentle sub-bass, and delicate acoustic kalimba plucks for relaxing,
 * modern Steam-game BGM, plus tactile foley SFX. Zero external audio files, zero latency.
 */

export interface AudioSettings {
  bgmEnabled: boolean;
  sfxEnabled: boolean;
  bgmVolume: number; // 0..1
  sfxVolume: number; // 0..1
}

const STORAGE_KEY = "jejak_nusantara_audio_v2";

// Lush warm D-major / B-minor lo-fi ambient chord progressions (Hz)
const CHORD_PROGRESSIONS: Array<{ bass: number; notes: number[]; melody: number[] }> = [
  // Dmaj9 (D3, F#3, A3, C#4, E4)
  { bass: 73.42, notes: [146.83, 185.0, 220.0, 277.18, 329.63], melody: [587.33, 659.25, 739.99, 880.0] },
  // Bm9 (B2, D3, F#3, A3, C#4)
  { bass: 61.74, notes: [123.47, 146.83, 185.0, 220.0, 277.18], melody: [554.37, 587.33, 739.99, 987.77] },
  // Gmaj9 (G2, B2, D3, F#3, A3)
  { bass: 98.0, notes: [196.0, 246.94, 293.66, 369.99, 440.0], melody: [587.33, 739.99, 880.0, 987.77] },
  // A6add9 (A2, C#3, E3, F#3, B3)
  { bass: 110.0, notes: [220.0, 277.18, 329.63, 369.99, 493.88], melody: [659.25, 739.99, 880.0, 1108.73] },
  // F#m7 (F#2, A2, C#3, E3, A3)
  { bass: 92.5, notes: [185.0, 220.0, 277.18, 329.63, 440.0], melody: [554.37, 659.25, 739.99, 880.0] },
  // Em9 (E2, G2, B2, D3, F#3)
  { bass: 82.41, notes: [164.81, 196.0, 246.94, 293.66, 369.99], melody: [493.88, 587.33, 659.25, 739.99] },
  // Gmaj7 (G2, B2, D3, F#3, B3)
  { bass: 98.0, notes: [196.0, 246.94, 293.66, 369.99, 493.88], melody: [587.33, 659.25, 739.99, 987.77] },
  // A9sus4 (A2, D3, E3, G3, B3)
  { bass: 110.0, notes: [220.0, 293.66, 329.63, 392.0, 493.88], melody: [587.33, 659.25, 880.0, 987.77] },
];

function createStereoHallImpulse(ctx: AudioContext, durationSec = 2.2, decay = 2.6): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.floor(sampleRate * durationSec);
  const impulse = ctx.createBuffer(2, length, sampleRate);

  for (let ch = 0; ch < 2; ch++) {
    const channelData = impulse.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < length; i++) {
      const t = i / length;
      const white = Math.random() * 2 - 1;
      // Smooth warm low-pass filtering inside the impulse tail
      lp = lp * 0.72 + white * 0.28;
      const env = Math.pow(1 - t, decay);
      // Gentle pre-delay fade-in over first 18ms
      const fadeIn = Math.min(1, i / (sampleRate * 0.018));
      channelData[i] = lp * env * fadeIn * 0.45;
    }
  }
  return impulse;
}

class StudioAudioEngine {
  private ctx: AudioContext | null = null;
  private bgmGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private bgmReverb: ConvolverNode | null = null;
  private sfxReverb: ConvolverNode | null = null;
  private bgmTimer: number | null = null;
  private bgmRunning = false;
  private chordIndex = 0;
  private lastHoverAt = 0;

  private settings: AudioSettings = {
    bgmEnabled: true,
    sfxEnabled: true,
    bgmVolume: 0.45,
    sfxVolume: 0.65,
  };

  constructor() {
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved) as Partial<AudioSettings>;
          this.settings = {
            bgmEnabled: parsed.bgmEnabled ?? true,
            sfxEnabled: parsed.sfxEnabled ?? true,
            bgmVolume: typeof parsed.bgmVolume === "number" ? parsed.bgmVolume : 0.45,
            sfxVolume: typeof parsed.sfxVolume === "number" ? parsed.sfxVolume : 0.65,
          };
        }
      } catch {
        // ignore
      }
    }
  }

  public getSettings(): AudioSettings {
    return { ...this.settings };
  }

  private persist(): void {
    if (typeof window === "undefined") return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.settings));
    } catch {
      // ignore
    }
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      const ctx = new AudioCtx();

      const masterComp = ctx.createDynamicsCompressor();
      masterComp.threshold.value = -14;
      masterComp.knee.value = 18;
      masterComp.ratio.value = 3.2;
      masterComp.connect(ctx.destination);

      const bgmGain = ctx.createGain();
      bgmGain.gain.value = this.settings.bgmEnabled ? this.settings.bgmVolume * 0.58 : 0;
      bgmGain.connect(masterComp);

      const sfxGain = ctx.createGain();
      sfxGain.gain.value = this.settings.sfxEnabled ? this.settings.sfxVolume * 0.72 : 0;
      sfxGain.connect(masterComp);

      // True stereo hall reverb buses
      const impulse = createStereoHallImpulse(ctx, 2.3, 2.5);

      const bgmReverb = ctx.createConvolver();
      bgmReverb.buffer = impulse;
      const bgmWet = ctx.createGain();
      bgmWet.gain.value = 0.48;
      bgmReverb.connect(bgmWet);
      bgmWet.connect(bgmGain);

      const sfxReverb = ctx.createConvolver();
      sfxReverb.buffer = impulse;
      const sfxWet = ctx.createGain();
      sfxWet.gain.value = 0.22;
      sfxReverb.connect(sfxWet);
      sfxWet.connect(sfxGain);

      this.ctx = ctx;
      this.bgmGain = bgmGain;
      this.sfxGain = sfxGain;
      this.bgmReverb = bgmReverb;
      this.sfxReverb = sfxReverb;
    }

    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public unlock(): void {
    const ctx = this.ensureContext();
    if (ctx && this.settings.bgmEnabled && !this.bgmRunning) {
      this.startBgm();
    }
  }

  public updateSettings(partial: Partial<AudioSettings>): AudioSettings {
    this.settings = { ...this.settings, ...partial };
    this.persist();

    const ctx = this.ctx;
    if (ctx && this.bgmGain && this.sfxGain) {
      const now = ctx.currentTime;
      this.bgmGain.gain.cancelScheduledValues(now);
      this.bgmGain.gain.setTargetAtTime(
        this.settings.bgmEnabled ? this.settings.bgmVolume * 0.58 : 0,
        now,
        0.16
      );
      this.sfxGain.gain.cancelScheduledValues(now);
      this.sfxGain.gain.setTargetAtTime(
        this.settings.sfxEnabled ? this.settings.sfxVolume * 0.72 : 0,
        now,
        0.04
      );
    }

    if (this.settings.bgmEnabled) {
      this.ensureContext();
      if (!this.bgmRunning) this.startBgm();
    } else {
      this.stopBgm();
    }

    return this.getSettings();
  }

  public startBgm(): void {
    if (this.bgmRunning || !this.settings.bgmEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.bgmGain) return;

    this.bgmRunning = true;

    const playNextBar = () => {
      if (!this.bgmRunning || !this.ctx || !this.bgmGain) return;
      if (this.ctx.state === "running") {
        const chord = CHORD_PROGRESSIONS[this.chordIndex % CHORD_PROGRESSIONS.length];
        this.playRhodesBar(chord);
        this.chordIndex = (this.chordIndex + 1) % CHORD_PROGRESSIONS.length;
      }
      // 4.4s per serene bar (~55 BPM spacious chill lounge feel)
      this.bgmTimer = window.setTimeout(playNextBar, 4400);
    };

    this.bgmTimer = window.setTimeout(playNextBar, 250);
  }

  public stopBgm(): void {
    this.bgmRunning = false;
    if (this.bgmTimer !== null) {
      window.clearTimeout(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  private playRhodesBar(chord: { bass: number; notes: number[]; melody: number[] }): void {
    const ctx = this.ctx;
    if (!ctx || !this.bgmGain) return;
    const now = ctx.currentTime;

    // 1. Warm sub-bass root pulse
    const bassOsc = ctx.createOscillator();
    const bassFilter = ctx.createBiquadFilter();
    const bassEnv = ctx.createGain();
    bassOsc.type = "triangle";
    bassOsc.frequency.setValueAtTime(chord.bass, now);
    bassFilter.type = "lowpass";
    bassFilter.frequency.value = 180;
    bassEnv.gain.setValueAtTime(0.0001, now);
    bassEnv.gain.linearRampToValueAtTime(0.19, now + 0.14);
    bassEnv.gain.exponentialRampToValueAtTime(0.0001, now + 4.1);
    bassOsc.connect(bassFilter);
    bassFilter.connect(bassEnv);
    bassEnv.connect(this.bgmGain);
    bassOsc.start(now);
    bassOsc.stop(now + 4.25);

    // 2. Warm staggered Fender Rhodes chord voicing (fundamental + gentle bell tine)
    chord.notes.forEach((freq, idx) => {
      const t = now + idx * 0.055;
      const fundamental = ctx.createOscillator();
      const tine = ctx.createOscillator();
      const toneFilter = ctx.createBiquadFilter();
      const env = ctx.createGain();
      const tineGain = ctx.createGain();

      fundamental.type = "sine";
      tine.type = "triangle";
      fundamental.frequency.setValueAtTime(freq, t);
      // Slight lush stereo detune
      fundamental.detune.value = (idx % 2 === 0 ? -2.5 : 2.5);
      tine.frequency.setValueAtTime(freq * 2, t);

      toneFilter.type = "lowpass";
      toneFilter.frequency.setValueAtTime(1400, t);
      toneFilter.frequency.exponentialRampToValueAtTime(520, t + 3.2);

      const amp = 0.085 - idx * 0.007;
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(amp, t + 0.025);
      env.gain.exponentialRampToValueAtTime(0.0001, t + 4.15);

      tineGain.gain.setValueAtTime(0.0001, t);
      tineGain.gain.linearRampToValueAtTime(amp * 0.28, t + 0.01);
      tineGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);

      const panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      if (panner) panner.pan.value = -0.35 + (idx / Math.max(1, chord.notes.length - 1)) * 0.7;

      fundamental.connect(toneFilter);
      tine.connect(tineGain);
      tineGain.connect(toneFilter);
      toneFilter.connect(env);

      if (panner) {
        env.connect(panner);
        panner.connect(this.bgmGain!);
        if (this.bgmReverb) panner.connect(this.bgmReverb);
      } else {
        env.connect(this.bgmGain!);
        if (this.bgmReverb) env.connect(this.bgmReverb);
      }

      fundamental.start(t);
      tine.start(t);
      fundamental.stop(t + 4.25);
      tine.stop(t + 0.65);
    });

    // 3. Delicate sparse acoustic kalimba/harp melody notes drifting across the bar
    const noteCount = Math.random() < 0.7 ? 2 : 1;
    for (let m = 0; m < noteCount; m++) {
      const offset = 1.15 + m * 1.45 + Math.random() * 0.35;
      const t = now + offset;
      const freq = chord.melody[Math.floor(Math.random() * chord.melody.length)];

      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, t);

      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(0.055, t + 0.012);
      env.gain.exponentialRampToValueAtTime(0.0001, t + 1.85);

      const panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      if (panner) panner.pan.value = (Math.random() - 0.5) * 0.75;

      osc.connect(env);
      if (panner) {
        env.connect(panner);
        panner.connect(this.bgmGain);
        if (this.bgmReverb) panner.connect(this.bgmReverb);
      } else {
        env.connect(this.bgmGain);
        if (this.bgmReverb) env.connect(this.bgmReverb);
      }
      osc.start(t);
      osc.stop(t + 1.95);
    }
  }

  // ==================== TACTILE STEAM-GAME SFX ====================

  public playHover(): void {
    if (!this.settings.sfxEnabled) return;
    const perfNow = performance.now();
    if (perfNow - this.lastHoverAt < 55) return;
    this.lastHoverAt = perfNow;

    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(640, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.025);
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.045, now + 0.003);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.032);
    osc.connect(env);
    env.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.04);
  }

  public playClick(): void {
    if (!this.settings.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(240, now + 0.048);
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.14, now + 0.004);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);
    osc.connect(env);
    env.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  public playPinDrop(): void {
    if (!this.settings.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;

    // Tactile weighty thock
    const body = ctx.createOscillator();
    const bodyEnv = ctx.createGain();
    body.type = "sine";
    body.frequency.setValueAtTime(210, now);
    body.frequency.exponentialRampToValueAtTime(76, now + 0.085);
    bodyEnv.gain.setValueAtTime(0.28, now);
    bodyEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
    body.connect(bodyEnv);
    bodyEnv.connect(this.sfxGain);
    body.start(now);
    body.stop(now + 0.12);

    // Subtle crystalline pin resonance
    const ping = ctx.createOscillator();
    const pingEnv = ctx.createGain();
    ping.type = "sine";
    ping.frequency.setValueAtTime(1174.66, now + 0.01);
    pingEnv.gain.setValueAtTime(0.0001, now + 0.01);
    pingEnv.gain.linearRampToValueAtTime(0.11, now + 0.018);
    pingEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
    ping.connect(pingEnv);
    pingEnv.connect(this.sfxGain);
    if (this.sfxReverb) pingEnv.connect(this.sfxReverb);
    ping.start(now + 0.01);
    ping.stop(now + 0.26);
  }

  public playStep(): void {
    if (!this.settings.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;

    // Airy forward movement swoosh (filtered noise burst)
    const bufferSize = Math.floor(ctx.sampleRate * 0.16);
    const noiseBuf = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.sin((i / bufferSize) * Math.PI);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuf;

    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(420, now);
    filter.frequency.exponentialRampToValueAtTime(1150, now + 0.14);
    filter.Q.value = 1.6;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.16, now);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

    noise.connect(filter);
    filter.connect(env);
    env.connect(this.sfxGain);
    noise.start(now);
  }

  public playGuessLock(): void {
    if (!this.settings.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;

    [293.66, 440.0, 587.33].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      const t = now + idx * 0.038;
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, t);
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(0.12, t + 0.01);
      env.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
      osc.connect(env);
      env.connect(this.sfxGain!);
      if (this.sfxReverb) env.connect(this.sfxReverb);
      osc.start(t);
      osc.stop(t + 0.38);
    });
  }

  public playReveal(tier: "perfect" | "great" | "good" | "fair" | "far"): void {
    if (!this.settings.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;

    const notes =
      tier === "perfect"
        ? [587.33, 739.99, 880.0, 1174.66, 1479.98]
        : tier === "great"
        ? [440.0, 587.33, 739.99, 880.0]
        : tier === "good"
        ? [440.0, 587.33, 659.25]
        : tier === "fair"
        ? [369.99, 440.0]
        : [293.66, 246.94];

    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      const t = now + i * 0.068;
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, t);

      const decay = tier === "perfect" ? 1.55 : 0.9;
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(0.16, t + 0.012);
      env.gain.exponentialRampToValueAtTime(0.0001, t + decay);

      osc.connect(env);
      env.connect(this.sfxGain!);
      if (this.sfxReverb) env.connect(this.sfxReverb);
      osc.start(t);
      osc.stop(t + decay + 0.05);
    });

    if (tier === "perfect" || tier === "great") {
      const sub = ctx.createOscillator();
      const subEnv = ctx.createGain();
      sub.type = "sine";
      sub.frequency.setValueAtTime(146.83, now);
      subEnv.gain.setValueAtTime(0.0001, now);
      subEnv.gain.linearRampToValueAtTime(0.22, now + 0.04);
      subEnv.gain.exponentialRampToValueAtTime(0.0001, now + 1.5);
      sub.connect(subEnv);
      subEnv.connect(this.sfxGain);
      sub.start(now);
      sub.stop(now + 1.6);
    }
  }

  public playScoreTick(progress01: number): void {
    if (!this.settings.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(380 + progress01 * 520, now);
    env.gain.setValueAtTime(0.045, now);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.032);
    osc.connect(env);
    env.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.04);
  }

  public playCountdownTick(urgent: boolean): void {
    if (!this.settings.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(urgent ? 880 : 660, now);
    osc.frequency.exponentialRampToValueAtTime(urgent ? 580 : 480, now + 0.045);
    env.gain.setValueAtTime(urgent ? 0.16 : 0.09, now);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);
    osc.connect(env);
    env.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.075);
  }

  public playSummaryFanfare(totalScore: number): void {
    if (!this.settings.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;

    const chord =
      totalScore >= 18000
        ? [293.66, 369.99, 440.0, 587.33, 739.99, 880.0, 1174.66]
        : [293.66, 440.0, 587.33, 739.99];

    chord.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      const t = now + idx * 0.075;
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, t);
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(0.14, t + 0.02);
      env.gain.exponentialRampToValueAtTime(0.0001, t + 1.9);
      osc.connect(env);
      env.connect(this.sfxGain!);
      if (this.sfxReverb) env.connect(this.sfxReverb);
      osc.start(t);
      osc.stop(t + 2.0);
    });
  }
}

export const audioEngine = new StudioAudioEngine();
