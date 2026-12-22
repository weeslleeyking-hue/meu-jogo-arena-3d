// Procedural Web Audio sound engine for Arenas do Éter — zero external files, crisp mobile-ready SFX.

const AUDIO_SETTINGS_KEY = 'arenas_do_eter_audio_settings_v1';

interface AudioSettings {
  musicVolume: number; // 0..1
  sfxVolume: number; // 0..1
  vibrationEnabled: boolean;
}

function loadAudioSettings(): AudioSettings {
  try {
    const raw = window.localStorage.getItem(AUDIO_SETTINGS_KEY);
    if (!raw) return { musicVolume: 0.45, sfxVolume: 0.85, vibrationEnabled: true };
    const parsed = JSON.parse(raw) as Partial<AudioSettings>;
    return {
      musicVolume:
        typeof parsed.musicVolume === 'number'
          ? Math.max(0, Math.min(1, parsed.musicVolume))
          : 0.45,
      sfxVolume:
        typeof parsed.sfxVolume === 'number'
          ? Math.max(0, Math.min(1, parsed.sfxVolume))
          : 0.85,
      vibrationEnabled:
        typeof parsed.vibrationEnabled === 'boolean' ? parsed.vibrationEnabled : true,
    };
  } catch {
    return { musicVolume: 0.45, sfxVolume: 0.85, vibrationEnabled: true };
  }
}

class ArenaAudio {
  private ctx: AudioContext | null = null;
  private muted = false;
  private musicVolume = 0.45;
  private sfxVolume = 0.85;
  private vibrationEnabled = true;
  private musicTimer: number | null = null;
  private musicStep = 0;

  constructor() {
    if (typeof window !== 'undefined') {
      const s = loadAudioSettings();
      this.musicVolume = s.musicVolume;
      this.sfxVolume = s.sfxVolume;
      this.vibrationEnabled = s.vibrationEnabled;
    }
  }

  private persist(): void {
    try {
      window.localStorage.setItem(
        AUDIO_SETTINGS_KEY,
        JSON.stringify({
          musicVolume: this.musicVolume,
          sfxVolume: this.sfxVolume,
          vibrationEnabled: this.vibrationEnabled,
        }),
      );
    } catch {
      // ignore storage quota errors
    }
  }

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AC) {
        this.ctx = new AC();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private startMusicLoop(): void {
    if (typeof window === 'undefined' || this.musicTimer !== null) return;
    // Gentle warm western-fantasy pentatonic arpeggio loop (low CPU, respects musicVolume)
    const chords = [
      [196, 246.94, 293.66, 392], // G
      [174.61, 220, 261.63, 349.23], // F
      [164.81, 196, 246.94, 329.63], // Em
      [146.83, 185, 220, 293.66], // D
    ];
    this.musicTimer = window.setInterval(() => {
      if (this.muted || this.musicVolume <= 0.01) return;
      if (!this.ctx || this.ctx.state !== 'running') return;
      const chord = chords[Math.floor(this.musicStep / 4) % chords.length];
      const note = chord[this.musicStep % 4];
      this.musicStep += 1;

      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = this.musicStep % 4 === 1 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(note, now);
      const peak = 0.026 * this.musicVolume;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(peak, now + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.72);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.76);
    }, 560);
  }

  public unlock(): void {
    this.ensureContext();
    this.startMusicLoop();
  }

  public getSettings(): AudioSettings {
    return {
      musicVolume: this.musicVolume,
      sfxVolume: this.sfxVolume,
      vibrationEnabled: this.vibrationEnabled,
    };
  }

  public setMusicVolume(v: number): void {
    this.musicVolume = Math.max(0, Math.min(1, v));
    this.persist();
    if (this.musicVolume > 0.01) this.unlock();
  }

  public setSfxVolume(v: number): void {
    this.sfxVolume = Math.max(0, Math.min(1, v));
    this.persist();
  }

  public setVibrationEnabled(enabled: boolean): void {
    this.vibrationEnabled = enabled;
    this.persist();
    if (enabled) this.vibrate(22);
  }

  public vibrate(ms: number | number[] = 14): void {
    if (!this.vibrationEnabled) return;
    try {
      navigator.vibrate?.(ms);
    } catch {
      // ignore unsupported platforms
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  private playTone(
    freq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType = 'triangle',
    volume = 0.08,
    delay = 0,
  ): void {
    if (this.sfxVolume <= 0.005) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const scaledVol = Math.max(0.0002, volume * this.sfxVolume);
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(24, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(scaledVol, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private playNoise(duration: number, filterFreq: number, volume = 0.08, delay = 0): void {
    if (this.sfxVolume <= 0.005) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const scaledVol = Math.max(0.0002, volume * this.sfxVolume);
    const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / sampleCount);
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    filter.Q.value = 1.2;

    const gain = ctx.createGain();
    const now = ctx.currentTime + delay;
    gain.gain.setValueAtTime(scaledVol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
  }

  // --- Menu UI SFX ---
  public playClick(): void {
    this.playTone(540, 290, 0.055, 'triangle', 0.06);
  }

  public playOpenModal(): void {
    this.playTone(360, 560, 0.09, 'triangle', 0.055);
    this.playTone(540, 740, 0.09, 'sine', 0.04, 0.045);
  }

  public playCloseModal(): void {
    this.playTone(520, 280, 0.08, 'triangle', 0.048);
  }

  public playLockedClick(): void {
    this.playTone(190, 145, 0.08, 'square', 0.032);
    this.playTone(155, 110, 0.09, 'square', 0.028, 0.065);
  }

  public playBattleSpin(): void {
    // Sweeping canyon wind whoosh as the camera orbits 180° around the team
    this.playNoise(0.85, 620, 0.09, 0);
    this.playNoise(0.65, 1180, 0.065, 0.25);
    this.playTone(110, 220, 0.55, 'sawtooth', 0.04, 0.05);
    this.playTone(220, 330, 0.45, 'triangle', 0.045, 0.52);
  }

  public playCoinFlip(): void {
    this.playTone(1480, 2200, 0.14, 'sine', 0.07, 0);
    this.playTone(1760, 2637, 0.18, 'triangle', 0.055, 0.08);
    this.playTone(2093, 1975, 0.22, 'sine', 0.045, 0.95);
  }

  // --- Hero Signature Attack & Taunt SFX ---
  public playStonePunch(): void {
    this.playTone(125, 48, 0.16, 'sawtooth', 0.095);
    this.playNoise(0.14, 320, 0.11);
  }

  public playFistClang(): void {
    this.playTone(145, 58, 0.18, 'triangle', 0.09);
    this.playNoise(0.12, 460, 0.085);
    this.playTone(880, 1240, 0.16, 'sine', 0.035, 0.05);
  }

  public playCrystalEruption(): void {
    this.playTone(110, 42, 0.32, 'sawtooth', 0.11);
    this.playNoise(0.32, 360, 0.14);
    this.playTone(520, 980, 0.28, 'triangle', 0.06, 0.04);
    this.playTone(760, 1320, 0.25, 'sine', 0.05, 0.1);
  }

  public playGrasshopperHop(): void {
    this.playTone(280, 620, 0.1, 'sine', 0.055);
  }

  public playGrasshopperLeap(): void {
    this.playTone(220, 880, 0.24, 'triangle', 0.075);
    this.playTone(160, 44, 0.22, 'sawtooth', 0.11, 0.28);
    this.playNoise(0.18, 420, 0.11, 0.28);
  }

  public playBladeSlash(): void {
    this.playNoise(0.11, 2200, 0.085);
    this.playTone(980, 320, 0.09, 'sawtooth', 0.045);
    this.playNoise(0.1, 2600, 0.075, 0.07);
  }

  public playBladeDance(): void {
    for (let i = 0; i < 4; i++) {
      this.playNoise(0.09, 1900 + i * 320, 0.07, i * 0.075);
      this.playTone(880 + i * 90, 420, 0.08, 'triangle', 0.038, i * 0.075);
    }
  }

  public playTurtleBite(): void {
    this.playNoise(0.07, 740, 0.09);
    this.playTone(280, 110, 0.08, 'square', 0.045);
    this.playTone(523, 659, 0.14, 'sine', 0.04, 0.06);
  }

  public playShellSpin(): void {
    for (let i = 0; i < 3; i++) {
      this.playTone(240 + i * 65, 160, 0.12, 'triangle', 0.065, i * 0.1);
    }
    this.playNoise(0.28, 520, 0.09);
  }

  public playFireball(): void {
    this.playNoise(0.2, 680, 0.09);
    this.playTone(340, 130, 0.18, 'sawtooth', 0.055);
  }

  public playElderLaugh(): void {
    // Playful warm wizened chuckling cadence
    this.playTone(260, 310, 0.07, 'triangle', 0.045, 0);
    this.playTone(240, 290, 0.07, 'triangle', 0.045, 0.11);
    this.playTone(220, 265, 0.08, 'triangle', 0.042, 0.22);
    this.playNoise(0.14, 720, 0.05, 0.14);
  }

  public playMeteorRain(): void {
    this.playNoise(0.55, 290, 0.15);
    for (let i = 0; i < 3; i++) {
      this.playTone(420, 58, 0.28, 'sawtooth', 0.085, i * 0.14);
      this.playNoise(0.22, 480, 0.11, 0.1 + i * 0.14);
    }
  }

  // --- Shared Combat SFX ---
  public playHit(isCrit: boolean): void {
    if (isCrit) {
      this.playTone(190, 58, 0.22, 'sawtooth', 0.11);
      this.playTone(860, 1280, 0.14, 'triangle', 0.065);
      this.playNoise(0.14, 980, 0.09);
    } else {
      this.playTone(230, 95, 0.09, 'triangle', 0.065);
    }
  }

  public playFireExplosion(): void {
    this.playNoise(0.32, 340, 0.12);
    this.playTone(145, 42, 0.26, 'sawtooth', 0.085);
  }

  public playPoison(): void {
    this.playTone(410, 250, 0.18, 'sine', 0.055);
    this.playTone(540, 320, 0.18, 'sine', 0.045, 0.06);
  }

  public playHeal(): void {
    this.playTone(523.25, 659.25, 0.16, 'sine', 0.065);
    this.playTone(659.25, 783.99, 0.2, 'sine', 0.055, 0.09);
  }

  public playInstrument(): void {
    [440, 554.37, 659.25].forEach((f, idx) => {
      this.playTone(f, f * 1.02, 0.26, 'triangle', 0.05, idx * 0.05);
    });
  }

  public playCrowdCheer(): void {
    this.playNoise(0.36, 900, 0.06);
  }

  public playVictory(won: boolean): void {
    const notes = won ? [523.25, 659.25, 783.99, 1046.5] : [330, 293.66, 246.94, 196];
    notes.forEach((n, idx) => {
      this.playTone(n, n, 0.26, 'triangle', 0.075, idx * 0.1);
    });
  }
}

export const arenaAudio = new ArenaAudio();
