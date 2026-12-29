// Minimalist modern Web Audio UI feedback tones for One GPT (subtle & non-intrusive)

class UiSoundEngine {
  private ctx: AudioContext | null = null;
  private enabled = false;

  private ensureContext(): AudioContext | null {
    if (!this.enabled || typeof window === "undefined") return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public setEnabled(val: boolean) {
    this.enabled = val;
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public unlock() {
    this.ensureContext();
  }

  private playTone(freq: number, endFreq: number, duration: number, peak = 0.04) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(80, endFreq), t + duration);
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(peak, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + duration + 0.01);
  }

  public playBello() {
    this.playTone(520, 620, 0.09, 0.035);
  }

  public playBanana() {
    this.playTone(580, 780, 0.11, 0.04);
  }

  public playGiggle() {
    this.playTone(660, 880, 0.12, 0.035);
  }

  public playSendPop() {
    this.playTone(440, 620, 0.07, 0.03);
  }

  public playThinking() {
    // Silent by default for clean modern UX
  }

  public playBeedo() {
    this.playTone(300, 210, 0.12, 0.04);
  }

  public playPoopaye() {
    this.playTone(360, 240, 0.09, 0.03);
  }

  public playClick() {
    this.playTone(540, 420, 0.035, 0.02);
  }
}

export const minionSound = new UiSoundEngine();
