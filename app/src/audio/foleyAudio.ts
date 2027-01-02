/**
 * Tactile Web Audio API Foley synthesizer for FreedomHome (Phases 0–2).
 * Zero external audio files required; distinct material & cozy routine feedback with mute control.
 */
class FoleyEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  // Continuous sound loops (diesel pump & cozy roof rain)
  private pumpNodes: { src: AudioBufferSourceNode; osc: OscillatorNode; gain: GainNode } | null = null;
  private rainNodes: { src: AudioBufferSourceNode; gain: GainNode } | null = null;

  setMuted(nextMuted: boolean) {
    this.muted = nextMuted;
    if (nextMuted) {
      this.stopFuelPumpSound();
      this.stopRainLoop();
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === "undefined") return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private noiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
    const len = Math.floor(ctx.sampleRate * durationSec);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buf;
  }

  playCardboardOpen() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer(ctx, 0.16);
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(520, now);
    filter.frequency.exponentialRampToValueAtTime(1150, now + 0.12);
    filter.Q.value = 1.6;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.24, now + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start(now);
    src.stop(now + 0.16);
  }

  playMetalPlace() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [980, 1840, 2710].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx === 0 ? "triangle" : "sine";
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 0.94, now + 0.12);
      const gain = ctx.createGain();
      const peak = idx === 0 ? 0.11 : 0.055;
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(peak, now + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.14);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.15);
    });
  }

  playCeramicPlace() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const wood = ctx.createOscillator();
    wood.type = "sine";
    wood.frequency.setValueAtTime(210, now);
    wood.frequency.exponentialRampToValueAtTime(115, now + 0.07);
    const wGain = ctx.createGain();
    wGain.gain.setValueAtTime(0.18, now);
    wGain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    wood.connect(wGain).connect(ctx.destination);
    wood.start(now);
    wood.stop(now + 0.09);

    const clink = ctx.createOscillator();
    clink.type = "triangle";
    clink.frequency.setValueAtTime(1420, now);
    const cGain = ctx.createGain();
    cGain.gain.setValueAtTime(0.06, now);
    cGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.065);
    clink.connect(cGain).connect(ctx.destination);
    clink.start(now);
    clink.stop(now + 0.07);
  }

  playPaperPlace() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer(ctx, 0.11);
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(680, now);
    filter.frequency.exponentialRampToValueAtTime(240, now + 0.1);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.22, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start(now);
    src.stop(now + 0.12);
  }

  playPageFlip() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer(ctx, 0.14);
    const filter = ctx.createBiquadFilter();
    filter.type = "highpass";
    filter.frequency.setValueAtTime(1400, now);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.09, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start(now);
    src.stop(now + 0.14);
  }

  /** Cozy Italian Moka percolation bubble burst */
  playMokaBubble() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [0, 0.11, 0.24].forEach((offset, i) => {
      const osc = ctx.createOscillator();
      osc.type = "sine";
      const base = 310 + i * 65 + Math.random() * 40;
      osc.frequency.setValueAtTime(base, now + offset);
      osc.frequency.exponentialRampToValueAtTime(base * 1.65, now + offset + 0.07);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, now + offset);
      gain.gain.linearRampToValueAtTime(0.055, now + offset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.085);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.09);
    });
  }

  /** Warm coffee pour into ceramic mug */
  playCoffeePour() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer(ctx, 0.55);
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(620, now);
    filter.frequency.exponentialRampToValueAtTime(1450, now + 0.5);
    filter.Q.value = 3.2;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.52);
    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start(now);
    src.stop(now + 0.55);
  }

  /** Gentle skillet/pan sizzle for road recipes */
  playPanSizzle() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer(ctx, 0.42);
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(3200, now);
    filter.Q.value = 0.9;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.075, now + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start(now);
    src.stop(now + 0.42);
  }

  /** Continuous tactile diesel pump nozzle sound while holding the pump trigger */
  startFuelPumpSound() {
    const ctx = this.ensureContext();
    if (!ctx || this.pumpNodes) return;
    const now = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer(ctx, 1.5);
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 420;
    filter.Q.value = 1.8;

    const osc = ctx.createOscillator();
    osc.type = "triangle";
    osc.frequency.value = 112;

    const oscGain = ctx.createGain();
    oscGain.gain.value = 0.035;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.095, now + 0.08);

    src.connect(filter).connect(gain).connect(ctx.destination);
    osc.connect(oscGain).connect(gain);
    src.start(now);
    osc.start(now);

    this.pumpNodes = { src, osc, gain };
  }

  stopFuelPumpSound() {
    if (!this.pumpNodes || !this.ctx) {
      this.pumpNodes = null;
      return;
    }
    const { src, osc, gain } = this.pumpNodes;
    this.pumpNodes = null;
    const now = this.ctx.currentTime;
    try {
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(gain.gain.value, now);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.07);
      src.stop(now + 0.08);
      osc.stop(now + 0.08);
      // Soft nozzle latch click
      const click = this.ctx.createOscillator();
      click.type = "square";
      click.frequency.setValueAtTime(640, now + 0.02);
      const cg = this.ctx.createGain();
      cg.gain.setValueAtTime(0.04, now + 0.02);
      cg.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
      click.connect(cg).connect(this.ctx.destination);
      click.start(now + 0.02);
      click.stop(now + 0.06);
    } catch {}
  }

  /** Cozy soft rain pattering on the campervan metal roof during Storm Day / coastal rain */
  startRainLoop() {
    const ctx = this.ensureContext();
    if (!ctx || this.rainNodes) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer(ctx, 2.4);
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 920;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.045, now + 0.6);

    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start(now);
    this.rainNodes = { src, gain };
  }

  stopRainLoop() {
    if (!this.rainNodes || !this.ctx) {
      this.rainNodes = null;
      return;
    }
    const { src, gain } = this.rainNodes;
    this.rainNodes = null;
    const now = this.ctx.currentTime;
    try {
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(gain.gain.value, now);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.35);
      src.stop(now + 0.38);
    } catch {}
  }
}

export const foley = new FoleyEngine();
