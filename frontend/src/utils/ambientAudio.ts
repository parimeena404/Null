/**
 * Original Web Audio API procedural ambient soundscape for PROJECT NULL.
 * - Zero external audio assets required
 * - Strictly disabled by default (requires explicit user toggle)
 * - Provides subtle interaction chimes & low observatory drone
 */

class AmbientAudioEngine {
  private ctx: AudioContext | null = null;
  private droneGain: GainNode | null = null;
  private osc1: OscillatorNode | null = null;
  private osc2: OscillatorNode | null = null;
  private enabled = false;
  private volume = 0.18;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined' || !('AudioContext' in window)) return null;
    if (!this.ctx) {
      this.ctx = new window.AudioContext();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  setEnabled(next: boolean): void {
    this.enabled = next;
    if (next) {
      this.startDrone();
    } else {
      this.stopDrone();
    }
  }

  setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.droneGain && this.ctx) {
      this.droneGain.gain.setTargetAtTime(this.enabled ? this.volume * 0.08 : 0, this.ctx.currentTime, 0.08);
    }
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  getVolume(): number {
    return this.volume;
  }

  private startDrone(): void {
    const ctx = this.ensureContext();
    if (!ctx || this.osc1) return;
    const gain = ctx.createGain();
    gain.gain.value = this.volume * 0.08;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 260;

    const osc1 = ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.value = 65.41; // C2 soft observatory fundamental

    const osc2 = ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.value = 98.0; // G2 quiet fifth

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    osc1.start();
    osc2.start();
    this.droneGain = gain;
    this.osc1 = osc1;
    this.osc2 = osc2;
  }

  private stopDrone(): void {
    try {
      this.osc1?.stop();
      this.osc2?.stop();
    } catch {
      // ignore already stopped
    }
    this.osc1 = null;
    this.osc2 = null;
    this.droneGain = null;
  }

  playChime(freq = 528): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.005, this.volume * 0.09), now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.25);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.26);
  }
}

export const ambientAudio = new AmbientAudioEngine();
