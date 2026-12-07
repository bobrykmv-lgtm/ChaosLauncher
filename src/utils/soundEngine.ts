export type UiSoundType = 'click' | 'tab' | 'confirm' | 'success' | 'error';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private enabled = true;
  private volume = 0.35;

  public configure(enabled: boolean, volume: number) {
    this.enabled = enabled;
    this.volume = Math.max(0, Math.min(1, volume));
  }

  private getContext(): AudioContext | null {
    if (!this.enabled || this.volume <= 0 || typeof window === 'undefined') {
      return null;
    }
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public play(type: UiSoundType) {
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    const presets: Record<
      UiSoundType,
      { freq: number; endFreq: number; duration: number; wave: OscillatorType }
    > = {
      click: { freq: 520, endFreq: 420, duration: 0.045, wave: 'triangle' },
      tab: { freq: 440, endFreq: 580, duration: 0.06, wave: 'sine' },
      confirm: { freq: 587, endFreq: 784, duration: 0.09, wave: 'triangle' },
      success: { freq: 659, endFreq: 987, duration: 0.14, wave: 'sine' },
      error: { freq: 240, endFreq: 165, duration: 0.16, wave: 'sawtooth' },
    };

    const p = presets[type];
    osc.type = p.wave;
    osc.frequency.setValueAtTime(p.freq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(80, p.endFreq), now + p.duration);

    const peak = Math.max(0.001, this.volume * 0.18);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + p.duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + p.duration + 0.01);
  }
}

export const soundEngine = new SoundEngine();
