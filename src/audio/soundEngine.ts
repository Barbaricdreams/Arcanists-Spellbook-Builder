import type { DamageElement, EngineSoundEvent } from '../types/match';
import { DEFAULT_USER_SETTINGS, type UserSettings } from '../utils/settingsStorage';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private settings: UserSettings = { ...DEFAULT_USER_SETTINGS };
  private lastChargeToneAt = 0;

  applySettings(next: UserSettings): void {
    this.settings = next;
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    if (!this.ctx) {
      try {
        this.ctx = new Ctor();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  unlock(): void {
    this.ensureContext();
  }

  private getSfxGain(): number {
    if (this.settings.muted) return 0;
    return Math.max(0, Math.min(1, this.settings.sfxVolume));
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    durationSec: number,
    type: OscillatorType = 'sine',
    gainScale = 0.25
  ): void {
    const vol = this.getSfxGain() * gainScale;
    if (vol <= 0.001) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(40, freqStart), now);
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), now + durationSec);
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + durationSec + 0.01);
    } catch {
      // ignore Web Audio state issues
    }
  }

  private playNoise(durationSec: number, cutoffHz: number, gainScale = 0.28): void {
    const vol = this.getSfxGain() * gainScale;
    if (vol <= 0.001) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const sampleCount = Math.max(64, Math.floor(ctx.sampleRate * durationSec));
      const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < sampleCount; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / sampleCount);
      }
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = cutoffHz;
      const gain = ctx.createGain();
      const now = ctx.currentTime;
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start(now);
    } catch {
      // ignore Web Audio errors
    }
  }

  playClick(): void {
    this.playTone(540, 320, 0.05, 'triangle', 0.12);
  }

  playCharge(powerPct: number): void {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (now - this.lastChargeToneAt < 90) return;
    this.lastChargeToneAt = now;
    const pitch = 220 + Math.max(0, Math.min(100, powerPct)) * 4.8;
    this.playTone(pitch, pitch + 35, 0.08, 'sine', 0.09);
  }

  playLaunch(element: DamageElement = 'arcane'): void {
    const base =
      element === 'flame'
        ? 380
        : element === 'storm'
          ? 640
          : element === 'frost'
            ? 520
            : element === 'water'
              ? 430
              : element === 'nature'
                ? 560
                : element === 'light'
                  ? 720
                  : element === 'death' || element === 'blood'
                    ? 290
                    : element === 'stone'
                      ? 250
                      : 460;
    const wave: OscillatorType =
      element === 'storm' || element === 'death'
        ? 'sawtooth'
        : element === 'frost' || element === 'light'
          ? 'sine'
          : 'triangle';
    this.playTone(base, base * 0.45, 0.16, wave, 0.22);
  }

  playExplosion(element: DamageElement = 'normal', intensity = 1): void {
    const dur = Math.min(0.45, 0.2 + intensity * 0.12);
    const cutoff =
      element === 'frost'
        ? 1450
        : element === 'water'
          ? 900
          : element === 'light'
            ? 1250
            : element === 'stone'
              ? 320
              : 440;
    const endFreq = element === 'frost' ? 68 : element === 'light' ? 92 : 36;
    this.playNoise(dur, cutoff, 0.3);
    this.playTone(element === 'light' ? 190 : 135, endFreq, dur, 'sawtooth', 0.22);
  }

  playTurnStart(): void {
    this.playTone(440, 587, 0.14, 'triangle', 0.18);
    setTimeout(() => {
      this.playTone(660, 880, 0.16, 'sine', 0.16);
    }, 95);
  }

  playSplash(): void {
    this.playNoise(0.28, 950, 0.22);
    this.playTone(300, 140, 0.14, 'sine', 0.14);
  }

  playLightning(): void {
    this.playNoise(0.22, 2600, 0.26);
    this.playTone(880, 180, 0.18, 'sawtooth', 0.18);
  }

  playTeleport(): void {
    this.playTone(440, 920, 0.18, 'sine', 0.18);
    this.playTone(660, 1280, 0.2, 'triangle', 0.14);
  }

  playTick(urgent = false): void {
    this.playTone(urgent ? 980 : 680, urgent ? 880 : 620, 0.06, 'square', urgent ? 0.14 : 0.08);
  }

  playVictory(): void {
    this.playTone(523.25, 659.25, 0.18, 'triangle', 0.2);
    if (typeof window !== 'undefined') {
      window.setTimeout(() => this.playTone(659.25, 783.99, 0.22, 'triangle', 0.2), 140);
      window.setTimeout(() => this.playTone(783.99, 1046.5, 0.35, 'triangle', 0.24), 280);
    }
  }

  handleEngineEvent(ev: EngineSoundEvent): void {
    switch (ev.type) {
      case 'launch':
        this.playLaunch(ev.element);
        break;
      case 'explosion':
        this.playExplosion(ev.element, Math.max(0.6, Math.min(2, ev.radius / 38)));
        break;
      case 'splash':
        this.playSplash();
        break;
      case 'lightning':
        this.playLightning();
        break;
      case 'teleport':
        this.playTeleport();
        break;
      case 'victory':
        this.playVictory();
        break;
    }
  }
}

export const soundEngine = new SoundEngine();
