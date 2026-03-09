/**
 * AudioManager — Procedural sound effects using the Web Audio API.
 * No external audio files required — all sounds are synthesized in real-time.
 *
 * Sound categories:
 *  - UI: spin click, auto-spin toggle, bet change
 *  - Reel: reel stop (per reel)
 *  - Win: win line, small win, big win, mega win, ultra win
 *  - Bonus: bonus trigger, bonus complete
 *  - Effects: coin, tumble
 */

type SoundKey =
  | 'spin_click'
  | 'spin_stop'
  | 'auto_toggle'
  | 'bet_change'
  | 'reel_stop'
  | 'win_small'
  | 'win_line'
  | 'win_big'
  | 'win_mega'
  | 'win_ultra'
  | 'bonus_trigger'
  | 'bonus_complete'
  | 'tumble_remove'
  | 'tumble_land'
  | 'coin'
  | 'no_win';

export class AudioManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private bgmMaster: GainNode | null = null;
  private muted = false;
  private volume = 0.35;
  private bgmVolume = 0.28;
  private bgmNodes: OscillatorNode[] = [];
  private bgmGains: GainNode[] = [];
  private bgmPlaying = false;

  constructor() {
    // AudioContext created lazily on first user interaction
  }

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.volume;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
    return this.ctx;
  }

  private getMaster(): AudioNode {
    this.ensureContext();
    return this._spatialTarget ?? this.masterGain!;
  }

  /**
   * Play a sound by key.
   */
  play(key: SoundKey): void {
    if (this.muted) return;
    try {
      switch (key) {
        case 'spin_click':
          this.playSynthClick(600, 0.08, 0.3);
          break;
        case 'spin_stop':
          this.playSynthClick(400, 0.06, 0.2);
          break;
        case 'auto_toggle':
          this.playSynthToggle();
          break;
        case 'bet_change':
          this.playSynthClick(800, 0.05, 0.15);
          break;
        case 'reel_stop':
          this.playReelStop();
          break;
        case 'win_small':
          this.playWinSmall();
          break;
        case 'win_line':
          this.playWinLine();
          break;
        case 'win_big':
          this.playWinBig();
          break;
        case 'win_mega':
          this.playWinMega();
          break;
        case 'win_ultra':
          this.playWinUltra();
          break;
        case 'bonus_trigger':
          this.playBonusTrigger();
          break;
        case 'bonus_complete':
          this.playBonusComplete();
          break;
        case 'tumble_remove':
          this.playTumbleRemove();
          break;
        case 'tumble_land':
          this.playTumbleLand();
          break;
        case 'coin':
          this.playCoin();
          break;
        case 'no_win':
          this.playNoWin();
          break;
      }
    } catch {
      // Silently swallow audio errors
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.applyMuteState();
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    this.applyMuteState();
    return this.muted;
  }

  isMuted(): boolean {
    return this.muted;
  }

  private applyMuteState(): void {
    if (this.bgmMaster) {
      this.bgmMaster.gain.value = this.muted ? 0 : this.bgmVolume;
    }
    if (this.masterGain) {
      this.masterGain.gain.value = this.muted ? 0 : this.volume;
    }
  }

  /**
   * Play a sound with optional stereo panning (-1 = left, 0 = center, 1 = right).
   */
  playSpatial(key: SoundKey, pan: number): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    const panner = ctx.createStereoPanner();
    panner.pan.value = Math.max(-1, Math.min(1, pan));
    panner.connect(this.getMaster());
    this._spatialTarget = panner;
    this.play(key);
    this._spatialTarget = null;
  }

  private _spatialTarget: StereoPannerNode | null = null;

  /**
   * Trigger haptic feedback on supported devices.
   */
  static vibrate(pattern: number | number[]): void {
    try { navigator?.vibrate?.(pattern); } catch { /* unsupported */ }
  }

  /** Start ambient space background music */
  startBGM(): void {
    if (this.bgmPlaying) return;
    this.bgmPlaying = true;
    const ctx = this.ensureContext();
    const t = ctx.currentTime;
    const bgmMaster = ctx.createGain();
    bgmMaster.gain.value = this.muted ? 0 : this.bgmVolume;
    bgmMaster.connect(this.getMaster());
    this.bgmMaster = bgmMaster;

    // Deep bass drone (C2)
    const bass = ctx.createOscillator();
    const bassGain = ctx.createGain();
    bass.type = 'sine';
    bass.frequency.setValueAtTime(65.41, t);
    // Slow LFO modulation on bass
    const bassLfo = ctx.createOscillator();
    const bassLfoGain = ctx.createGain();
    bassLfo.type = 'sine';
    bassLfo.frequency.value = 0.08;
    bassLfoGain.gain.value = 3;
    bassLfo.connect(bassLfoGain);
    bassLfoGain.connect(bass.frequency);
    bassLfo.start(t);

    bassGain.gain.value = 0.4;
    bass.connect(bassGain);
    bassGain.connect(bgmMaster);
    bass.start(t);
    this.bgmNodes.push(bass, bassLfo);
    this.bgmGains.push(bassGain, bgmMaster);

    // Mid ethereal pad (E3 + G3)
    const padFreqs = [164.81, 196.00];
    for (const freq of padFreqs) {
      const pad = ctx.createOscillator();
      const padGain = ctx.createGain();
      pad.type = 'sine';
      pad.frequency.setValueAtTime(freq, t);
      // Slow vibrato
      const vib = ctx.createOscillator();
      const vibGain = ctx.createGain();
      vib.type = 'sine';
      vib.frequency.value = 0.15 + Math.random() * 0.1;
      vibGain.gain.value = 2;
      vib.connect(vibGain);
      vibGain.connect(pad.frequency);
      vib.start(t);

      padGain.gain.value = 0.15;
      pad.connect(padGain);
      padGain.connect(bgmMaster);
      pad.start(t);
      this.bgmNodes.push(pad, vib);
      this.bgmGains.push(padGain);
    }

    // High shimmer layer (B4)
    const shimmer = ctx.createOscillator();
    const shimGain = ctx.createGain();
    shimmer.type = 'sine';
    shimmer.frequency.setValueAtTime(493.88, t);
    const shimLfo = ctx.createOscillator();
    const shimLfoGain = ctx.createGain();
    shimLfo.type = 'sine';
    shimLfo.frequency.value = 0.05;
    shimLfoGain.gain.value = 8;
    shimLfo.connect(shimLfoGain);
    shimLfoGain.connect(shimmer.frequency);
    shimLfo.start(t);

    // Volume LFO for shimmer (breathing)
    const volLfo = ctx.createOscillator();
    const volLfoGain = ctx.createGain();
    volLfo.type = 'sine';
    volLfo.frequency.value = 0.12;
    volLfoGain.gain.value = 0.05;
    volLfo.connect(volLfoGain);
    volLfoGain.connect(shimGain.gain);
    volLfo.start(t);

    shimGain.gain.value = 0.08;
    shimmer.connect(shimGain);
    shimGain.connect(bgmMaster);
    shimmer.start(t);
    this.bgmNodes.push(shimmer, shimLfo, volLfo);
    this.bgmGains.push(shimGain);
  }

  /** Stop background music */
  stopBGM(): void {
    this.bgmPlaying = false;
    for (const node of this.bgmNodes) {
      try { node.stop(); } catch { /* already stopped */ }
    }
    this.bgmNodes = [];
    this.bgmGains = [];
    this.bgmMaster = null;
  }

  // ─── Procedural Sound Generators ───

  /** Short percussive click */
  private playSynthClick(freq: number, duration: number, vol: number): void {
    const ctx = this.ensureContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.5, ctx.currentTime + duration);

    gain.gain.setValueAtTime(vol, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);

    osc.connect(gain);
    gain.connect(this.getMaster());
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + duration);
  }

  /** Toggle on/off chirp */
  private playSynthToggle(): void {
    const ctx = this.ensureContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(500, ctx.currentTime);
    osc.frequency.linearRampToValueAtTime(900, ctx.currentTime + 0.08);
    osc.frequency.linearRampToValueAtTime(700, ctx.currentTime + 0.12);

    gain.gain.setValueAtTime(0.2, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.15);

    osc.connect(gain);
    gain.connect(this.getMaster());
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.15);
  }

  /** Reel stop thud */
  private playReelStop(): void {
    const ctx = this.ensureContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(200, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(80, ctx.currentTime + 0.1);

    gain.gain.setValueAtTime(0.25, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.12);

    osc.connect(gain);
    gain.connect(this.getMaster());
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.12);
  }

  /** Small win — ascending three-note arpeggio */
  private playWinSmall(): void {
    const notes = [523, 659, 784]; // C5, E5, G5
    notes.forEach((freq, i) => {
      this.playNote(freq, 0.12, 0.2, i * 0.08);
    });
  }

  /** Win line highlight — sparkle */
  private playWinLine(): void {
    const ctx = this.ensureContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(1200, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(2400, ctx.currentTime + 0.1);
    osc.frequency.exponentialRampToValueAtTime(1800, ctx.currentTime + 0.2);

    gain.gain.setValueAtTime(0.15, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0.1, ctx.currentTime + 0.1);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);

    osc.connect(gain);
    gain.connect(this.getMaster());
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.25);
  }

  /** Big Win — triumphant ascending fanfare */
  private playWinBig(): void {
    const notes = [523, 659, 784, 1047]; // C5, E5, G5, C6
    notes.forEach((freq, i) => {
      this.playNote(freq, 0.2, 0.25, i * 0.12);
    });
    // Add a sustained chord
    setTimeout(() => {
      this.playChord([523, 659, 784, 1047], 0.8, 0.15);
    }, 500);
  }

  /** Mega Win — grander fanfare with bass */
  private playWinMega(): void {
    const fanfare = [392, 523, 659, 784, 1047, 1319]; // G4→E6
    fanfare.forEach((freq, i) => {
      this.playNote(freq, 0.18, 0.22, i * 0.1);
    });
    setTimeout(() => {
      this.playChord([392, 523, 659, 784, 1047], 1.0, 0.18);
    }, 650);
  }

  /** Ultra Win — epic ascending scale with shimmer */
  private playWinUltra(): void {
    const scale = [262, 330, 392, 523, 659, 784, 1047, 1319, 1568]; // C4→G6
    scale.forEach((freq, i) => {
      this.playNote(freq, 0.15, 0.2, i * 0.08);
    });
    setTimeout(() => {
      this.playChord([523, 659, 784, 1047, 1319, 1568], 1.2, 0.15);
      this.playShimmer(2000, 1.0);
    }, 750);
  }

  /** Bonus trigger — magical ascending tones with shimmer */
  private playBonusTrigger(): void {
    const ctx = this.ensureContext();

    // Ascending magical tones
    const tones = [440, 554, 659, 880, 1109, 1319];
    tones.forEach((freq, i) => {
      this.playNote(freq, 0.25, 0.2, i * 0.12);
    });

    // Shimmer effect
    setTimeout(() => {
      this.playShimmer(3000, 0.8);
    }, 700);

    // Final chord
    setTimeout(() => {
      this.playChord([440, 554, 659, 880], 1.0, 0.2);
    }, 900);
  }

  /** Bonus complete — celebratory descending resolution */
  private playBonusComplete(): void {
    const fanfare = [1047, 988, 880, 784, 659, 523];
    fanfare.forEach((freq, i) => {
      this.playNote(freq, 0.2, 0.2, i * 0.15);
    });
    setTimeout(() => {
      this.playChord([262, 330, 392, 523], 1.5, 0.2);
    }, 900);
  }

  /** Tumble remove — short descending woosh */
  private playTumbleRemove(): void {
    const ctx = this.ensureContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(800, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(200, ctx.currentTime + 0.15);

    gain.gain.setValueAtTime(0.1, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.15);

    osc.connect(gain);
    gain.connect(this.getMaster());
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.15);
  }

  /** Tumble land — thud with bounce */
  private playTumbleLand(): void {
    const ctx = this.ensureContext();
    // Main thud
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(150, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(60, ctx.currentTime + 0.15);
    gain.gain.setValueAtTime(0.2, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.18);
    osc.connect(gain);
    gain.connect(this.getMaster());
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.18);

    // Bounce
    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(120, ctx.currentTime + 0.1);
    osc2.frequency.exponentialRampToValueAtTime(50, ctx.currentTime + 0.2);
    gain2.gain.setValueAtTime(0, ctx.currentTime);
    gain2.gain.setValueAtTime(0.1, ctx.currentTime + 0.1);
    gain2.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.22);
    osc2.connect(gain2);
    gain2.connect(this.getMaster());
    osc2.start(ctx.currentTime + 0.1);
    osc2.stop(ctx.currentTime + 0.22);
  }

  /** Coin — metallic ping */
  private playCoin(): void {
    const ctx = this.ensureContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    const baseFreq = 2000 + Math.random() * 500;
    osc.frequency.setValueAtTime(baseFreq, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.5, ctx.currentTime + 0.02);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.8, ctx.currentTime + 0.15);

    gain.gain.setValueAtTime(0.12, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.2);

    osc.connect(gain);
    gain.connect(this.getMaster());
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.2);
  }

  /** No win — soft low tone */
  private playNoWin(): void {
    const ctx = this.ensureContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(250, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(180, ctx.currentTime + 0.2);

    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);

    osc.connect(gain);
    gain.connect(this.getMaster());
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.25);
  }

  // ─── Helper Methods ───

  /** Play a single note at a given time offset */
  private playNote(freq: number, duration: number, vol: number, delay: number = 0): void {
    const ctx = this.ensureContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const t = ctx.currentTime + delay;

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, t);

    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(vol, t + 0.01);
    gain.gain.setValueAtTime(vol, t + duration * 0.7);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);

    osc.connect(gain);
    gain.connect(this.getMaster());
    osc.start(t);
    osc.stop(t + duration);
  }

  /** Play a chord (multiple simultaneous notes) */
  private playChord(freqs: number[], duration: number, vol: number): void {
    const ctx = this.ensureContext();
    const t = ctx.currentTime;
    const perVol = vol / Math.sqrt(freqs.length);

    for (const freq of freqs) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);

      gain.gain.setValueAtTime(perVol, t);
      gain.gain.setValueAtTime(perVol, t + duration * 0.5);
      gain.gain.exponentialRampToValueAtTime(0.001, t + duration);

      osc.connect(gain);
      gain.connect(this.getMaster());
      osc.start(t);
      osc.stop(t + duration);
    }
  }

  /** High-frequency shimmer/sparkle effect */
  private playShimmer(baseFreq: number, duration: number): void {
    const ctx = this.ensureContext();
    const t = ctx.currentTime;

    for (let i = 0; i < 5; i++) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const freq = baseFreq + Math.random() * 1000;

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.linearRampToValueAtTime(freq * 1.1, t + duration);

      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(0.04, t + 0.05);
      gain.gain.linearRampToValueAtTime(0.03, t + duration * 0.5);
      gain.gain.exponentialRampToValueAtTime(0.001, t + duration);

      osc.connect(gain);
      gain.connect(this.getMaster());
      osc.start(t);
      osc.stop(t + duration);
    }
  }

  destroy(): void {
    this.stopBGM();
    this.ctx?.close();
    this.ctx = null;
  }
}
