class RetroAudioEngine {
  private ctx: AudioContext | null = null;
  private enabled = true;
  private volume = 0.35;

  private ensureContext(): AudioContext | null {
    if (!this.enabled) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public setEnabled(enabled: boolean) {
    this.enabled = enabled;
  }

  public setVolume(vol: number) {
    this.volume = Math.max(0, Math.min(1, vol));
  }

  public getVolume(): number {
    return this.volume;
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public getContext(): AudioContext | null {
    return this.ensureContext();
  }

  public playTone(
    freq: number,
    durationSec = 0.08,
    type: OscillatorType = 'square',
    gainScale = 0.3,
    slideToFreq?: number
  ) {
    const ctx = this.ensureContext();
    if (!ctx || !this.enabled || this.volume <= 0) return;

    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (slideToFreq !== undefined) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideToFreq), now + durationSec);
      }

      const targetGain = Math.max(0.001, this.volume * gainScale);
      gain.gain.setValueAtTime(targetGain, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + durationSec + 0.01);
    } catch {
      // Ignore audio errors if blocked
    }
  }

  public playNoise(durationSec = 0.14, gainScale = 0.25) {
    const ctx = this.ensureContext();
    if (!ctx || !this.enabled || this.volume <= 0) return;
    try {
      const bufferSize = Math.floor(ctx.sampleRate * durationSec);
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      const noise = ctx.createBufferSource();
      noise.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 900;

      const gain = ctx.createGain();
      const now = ctx.currentTime;
      gain.gain.setValueAtTime(this.volume * gainScale, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      noise.start(now);
    } catch {
      // Ignore audio errors
    }
  }

  public playStart() {
    this.playTone(523.25, 0.08, 'square', 0.25);
    setTimeout(() => this.playTone(659.25, 0.08, 'square', 0.25), 75);
    setTimeout(() => this.playTone(783.99, 0.14, 'square', 0.28), 150);
  }

  public playShoot() {
    this.playTone(880, 0.09, 'square', 0.2, 220);
  }

  public playJump() {
    this.playTone(280, 0.11, 'square', 0.22, 620);
  }

  public playEat() {
    this.playTone(520, 0.05, 'triangle', 0.25, 760);
  }

  public playHit() {
    this.playTone(190, 0.07, 'sawtooth', 0.22, 95);
  }

  public playExplosion() {
    this.playNoise(0.22, 0.35);
    this.playTone(110, 0.2, 'sawtooth', 0.25, 42);
  }

  public playLineClear() {
    this.playTone(587.33, 0.07, 'square', 0.24);
    setTimeout(() => this.playTone(783.99, 0.07, 'square', 0.24), 60);
    setTimeout(() => this.playTone(1046.5, 0.15, 'square', 0.28), 120);
  }

  public playPowerUp() {
    this.playTone(440, 0.07, 'triangle', 0.25);
    setTimeout(() => this.playTone(554.37, 0.07, 'triangle', 0.25), 65);
    setTimeout(() => this.playTone(659.25, 0.07, 'triangle', 0.25), 130);
    setTimeout(() => this.playTone(880, 0.15, 'triangle', 0.28), 195);
  }

  public playGameOver() {
    this.playTone(392, 0.14, 'sawtooth', 0.25);
    setTimeout(() => this.playTone(349.23, 0.14, 'sawtooth', 0.25), 140);
    setTimeout(() => this.playTone(329.63, 0.14, 'sawtooth', 0.25), 280);
    setTimeout(() => this.playTone(261.63, 0.32, 'sawtooth', 0.28), 420);
  }
}

export const retroAudio = new RetroAudioEngine();
