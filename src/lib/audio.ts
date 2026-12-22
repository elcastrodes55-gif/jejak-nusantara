"use client";

/**
 * Procedural Nusantara Web Audio API Engine.
 * Synthesizes warm, relaxing Slendro-Pelog ambient BGM (bronze gender/saron chimes,
 * warm filtered pad drone, occasional bamboo suling whispers) and crisp tactile SFX.
 * Zero external audio dependencies, instant zero-latency response.
 */

export interface AudioSettings {
  bgmEnabled: boolean;
  sfxEnabled: boolean;
  bgmVolume: number; // 0..1
  sfxVolume: number; // 0..1
}

const STORAGE_KEY = "jejak_nusantara_audio_v1";

// Warm D-rooted Nusantara pentatonic frequencies (D, E, F#, A, B across octaves)
const SCALE_MID = [293.66, 329.63, 369.99, 440.0, 493.88, 587.33, 659.25, 739.99];
const SCALE_HIGH = [587.33, 659.25, 739.99, 880.0, 987.77, 1174.66];
const DRONE_FREQS = [146.83, 220.0]; // D3 + A3 soft fifth

class NusantaraAudioEngine {
  private ctx: AudioContext | null = null;
  private bgmGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private delayNode: DelayNode | null = null;
  private delayFeedback: GainNode | null = null;
  private droneNodes: Array<{ osc: OscillatorNode; gain: GainNode }> = [];
  private bgmTimer: number | null = null;
  private bgmRunning = false;
  private phraseStep = 0;

  private settings: AudioSettings = {
    bgmEnabled: true,
    sfxEnabled: true,
    bgmVolume: 0.42,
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
            bgmVolume: typeof parsed.bgmVolume === "number" ? parsed.bgmVolume : 0.42,
            sfxVolume: typeof parsed.sfxVolume === "number" ? parsed.sfxVolume : 0.65,
          };
        }
      } catch {
        // ignore storage restrictions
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

      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -16;
      compressor.knee.value = 18;
      compressor.ratio.value = 3;
      compressor.connect(ctx.destination);

      const bgmGain = ctx.createGain();
      bgmGain.gain.value = this.settings.bgmEnabled ? this.settings.bgmVolume * 0.55 : 0;
      bgmGain.connect(compressor);

      const sfxGain = ctx.createGain();
      sfxGain.gain.value = this.settings.sfxEnabled ? this.settings.sfxVolume * 0.7 : 0;
      sfxGain.connect(compressor);

      // Warm ambient hall delay bus for BGM chimes & flutes
      const delay = ctx.createDelay(1.2);
      delay.delayTime.value = 0.36;
      const feedback = ctx.createGain();
      feedback.gain.value = 0.34;
      const wetFilter = ctx.createBiquadFilter();
      wetFilter.type = "lowpass";
      wetFilter.frequency.value = 1350;

      delay.connect(wetFilter);
      wetFilter.connect(feedback);
      feedback.connect(delay);
      wetFilter.connect(bgmGain);

      this.ctx = ctx;
      this.bgmGain = bgmGain;
      this.sfxGain = sfxGain;
      this.delayNode = delay;
      this.delayFeedback = feedback;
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
        this.settings.bgmEnabled ? this.settings.bgmVolume * 0.55 : 0,
        now,
        0.18
      );
      this.sfxGain.gain.cancelScheduledValues(now);
      this.sfxGain.gain.setTargetAtTime(
        this.settings.sfxEnabled ? this.settings.sfxVolume * 0.7 : 0,
        now,
        0.05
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
    const now = ctx.currentTime;

    // Layer 1: Warm breathing low-pass analog pad drone (D3 + A3)
    const padFilter = ctx.createBiquadFilter();
    padFilter.type = "lowpass";
    padFilter.frequency.value = 340;
    padFilter.Q.value = 0.7;
    padFilter.connect(this.bgmGain);

    // Gentle breathing filter LFO
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = 0.09;
    lfoGain.gain.value = 95;
    lfo.connect(lfoGain);
    lfoGain.connect(padFilter.frequency);
    lfo.start(now);

    this.droneNodes = DRONE_FREQS.map((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx === 0 ? "triangle" : "sine";
      osc.frequency.value = freq;
      osc.detune.value = idx === 0 ? -3 : 4;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(idx === 0 ? 0.13 : 0.08, now + 2.4);
      osc.connect(g);
      g.connect(padFilter);
      osc.start(now);
      return { osc, gain: g };
    });

    // Attach LFO cleanup via dummy entry
    this.droneNodes.push({ osc: lfo, gain: lfoGain });

    // Layer 2 & 3: Generative non-repetitive Nusantara pentatonic chimes + occasional suling flute
    const scheduleNextNote = () => {
      if (!this.bgmRunning || !this.ctx || !this.bgmGain) return;
      if (this.ctx.state === "running") {
        this.playAmbientGamelanNote();
        if (this.phraseStep % 7 === 4) {
          this.playSulingWhisper();
        }
        this.phraseStep += 1;
      }
      const nextMs = 1500 + Math.random() * 1700;
      this.bgmTimer = window.setTimeout(scheduleNextNote, nextMs);
    };

    this.bgmTimer = window.setTimeout(scheduleNextNote, 900);
  }

  public stopBgm(): void {
    this.bgmRunning = false;
    if (this.bgmTimer !== null) {
      window.clearTimeout(this.bgmTimer);
      this.bgmTimer = null;
    }
    if (this.ctx && this.droneNodes.length > 0) {
      const now = this.ctx.currentTime;
      for (const node of this.droneNodes) {
        try {
          node.gain.gain.cancelScheduledValues(now);
          node.gain.gain.setTargetAtTime(0.0001, now, 0.25);
          node.osc.stop(now + 1.0);
        } catch {
          // ignore already stopped
        }
      }
      this.droneNodes = [];
    }
  }

  private playAmbientGamelanNote(): void {
    const ctx = this.ctx;
    if (!ctx || !this.bgmGain) return;
    const now = ctx.currentTime;

    // Pick harmonic pentatonic tone
    const useHigh = Math.random() < 0.35;
    const bank = useHigh ? SCALE_HIGH : SCALE_MID;
    const freq = bank[Math.floor(Math.random() * bank.length)];

    // Soft bronze mallet synthesis (fundamental + subtle 2.75x inharmonic shimmer)
    const carrier = ctx.createOscillator();
    const overtone = ctx.createOscillator();
    carrier.type = "sine";
    overtone.type = "sine";
    carrier.frequency.setValueAtTime(freq, now);
    overtone.frequency.setValueAtTime(freq * 2.76, now);

    const env = ctx.createGain();
    const overtoneGain = ctx.createGain();
    const amp = useHigh ? 0.085 : 0.125;

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(amp, now + 0.015);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 2.6);

    overtoneGain.gain.setValueAtTime(0.0001, now);
    overtoneGain.gain.linearRampToValueAtTime(amp * 0.22, now + 0.008);
    overtoneGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.65);

    const panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (panner) {
      panner.pan.value = (Math.random() - 0.5) * 0.7;
    }

    carrier.connect(env);
    overtone.connect(overtoneGain);
    overtoneGain.connect(env);

    const dest = panner || this.bgmGain;
    env.connect(dest);
    if (panner) {
      panner.connect(this.bgmGain);
      if (this.delayNode) panner.connect(this.delayNode);
    } else if (this.delayNode) {
      env.connect(this.delayNode);
    }

    carrier.start(now);
    overtone.start(now);
    carrier.stop(now + 2.8);
    overtone.stop(now + 0.9);
  }

  private playSulingWhisper(): void {
    const ctx = this.ctx;
    if (!ctx || !this.bgmGain) return;
    const now = ctx.currentTime + 0.2;

    const f1 = SCALE_HIGH[Math.floor(Math.random() * 4)];
    const f2 = SCALE_HIGH[Math.min(SCALE_HIGH.length - 1, Math.floor(Math.random() * 5) + 1)];

    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(f1, now);
    osc.frequency.exponentialRampToValueAtTime(f2, now + 1.4);

    // Subtle breath vibrato
    const vib = ctx.createOscillator();
    const vibGain = ctx.createGain();
    vib.frequency.value = 4.6;
    vibGain.gain.value = 3.2;
    vib.connect(vibGain);
    vibGain.connect(osc.frequency);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.055, now + 0.55);
    env.gain.linearRampToValueAtTime(0.04, now + 1.5);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 2.6);

    osc.connect(env);
    env.connect(this.bgmGain);
    if (this.delayNode) env.connect(this.delayNode);

    osc.start(now);
    vib.start(now);
    osc.stop(now + 2.8);
    vib.stop(now + 2.8);
  }

  // ==================== TACTILE SFX ====================

  public playClick(): void {
    if (!this.settings.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(290, now + 0.045);
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.16, now + 0.004);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);

    osc.connect(env);
    env.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  public playPinDrop(): void {
    if (!this.settings.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;

    // Grounded wooden tack thud
    const thud = ctx.createOscillator();
    const thudEnv = ctx.createGain();
    thud.type = "sine";
    thud.frequency.setValueAtTime(240, now);
    thud.frequency.exponentialRampToValueAtTime(92, now + 0.09);
    thudEnv.gain.setValueAtTime(0.28, now);
    thudEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
    thud.connect(thudEnv);
    thudEnv.connect(this.sfxGain);
    thud.start(now);
    thud.stop(now + 0.12);

    // Crisp brass pin ping
    const ping = ctx.createOscillator();
    const pingEnv = ctx.createGain();
    ping.type = "sine";
    ping.frequency.setValueAtTime(880, now + 0.015);
    pingEnv.gain.setValueAtTime(0.0001, now + 0.015);
    pingEnv.gain.linearRampToValueAtTime(0.13, now + 0.022);
    pingEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
    ping.connect(pingEnv);
    pingEnv.connect(this.sfxGain);
    ping.start(now + 0.015);
    ping.stop(now + 0.26);
  }

  public playStep(): void {
    if (!this.settings.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(195, now);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.11);
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.14, now + 0.02);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
    osc.connect(env);
    env.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  public playGuessLock(): void {
    if (!this.settings.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;

    [293.66, 440.0, 587.33].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = "triangle";
      const t = now + idx * 0.045;
      osc.frequency.setValueAtTime(freq, t);
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(0.15, t + 0.01);
      env.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
      osc.connect(env);
      env.connect(this.sfxGain!);
      osc.start(t);
      osc.stop(t + 0.45);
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
        : [329.63, 293.66];

    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const harmonic = ctx.createOscillator();
      const env = ctx.createGain();
      const t = now + i * 0.075;

      osc.type = "sine";
      harmonic.type = "triangle";
      osc.frequency.setValueAtTime(freq, t);
      harmonic.frequency.setValueAtTime(freq * 2, t);

      const hGain = ctx.createGain();
      hGain.gain.value = 0.18;

      const decay = tier === "perfect" ? 1.4 : 0.85;
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(0.18, t + 0.012);
      env.gain.exponentialRampToValueAtTime(0.0001, t + decay);

      osc.connect(env);
      harmonic.connect(hGain);
      hGain.connect(env);
      env.connect(this.sfxGain!);
      if (this.delayNode) env.connect(this.delayNode);

      osc.start(t);
      harmonic.start(t);
      osc.stop(t + decay + 0.05);
      harmonic.stop(t + decay + 0.05);
    });

    // Warm resonant low gong swell on great/perfect guesses
    if (tier === "perfect" || tier === "great") {
      const gong = ctx.createOscillator();
      const gEnv = ctx.createGain();
      gong.type = "sine";
      gong.frequency.setValueAtTime(146.83, now);
      gong.frequency.exponentialRampToValueAtTime(144.5, now + 1.8);
      gEnv.gain.setValueAtTime(0.0001, now);
      gEnv.gain.linearRampToValueAtTime(0.24, now + 0.05);
      gEnv.gain.exponentialRampToValueAtTime(0.0001, now + 1.9);
      gong.connect(gEnv);
      gEnv.connect(this.sfxGain);
      gong.start(now);
      gong.stop(now + 2.0);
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
    osc.frequency.setValueAtTime(360 + progress01 * 480, now);
    env.gain.setValueAtTime(0.055, now);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.035);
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
    osc.frequency.setValueAtTime(urgent ? 780 : 620, now);
    osc.frequency.exponentialRampToValueAtTime(urgent ? 520 : 440, now + 0.05);
    env.gain.setValueAtTime(urgent ? 0.16 : 0.1, now);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.07);
    osc.connect(env);
    env.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  public playSummaryFanfare(totalScore: number): void {
    if (!this.settings.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;

    const chord =
      totalScore >= 18000
        ? [293.66, 440.0, 587.33, 739.99, 880.0, 1174.66]
        : [293.66, 440.0, 587.33, 739.99];

    chord.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      const t = now + idx * 0.085;
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, t);
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(0.16, t + 0.02);
      env.gain.exponentialRampToValueAtTime(0.0001, t + 1.8);
      osc.connect(env);
      env.connect(this.sfxGain!);
      if (this.delayNode) env.connect(this.delayNode);
      osc.start(t);
      osc.stop(t + 1.9);
    });
  }
}

export const audioEngine = new NusantaraAudioEngine();
