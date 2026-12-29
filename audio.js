/**
 * Procedural Web Audio API synthesizer for NH-24 Drive: Anand Nagar.
 * Zero external audio files: synthesizes vehicle engines (SUV diesel / V8 sports),
 * tire screech, off-road gravel rumble, dual-tone car horn, and switch clicks.
 */

export class CarAudioEngine {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.started = false;
    this.profile = 'suv'; // 'suv' | 'sports'

    this.masterGain = null;
    this.engineGain = null;
    this.engineOsc1 = null;
    this.engineOsc2 = null;
    this.engineSub = null;
    this.engineFilter = null;

    this.tireGain = null;
    this.tireFilter = null;

    this.gravelGain = null;
    this.gravelFilter = null;

    this.hornGain = null;
    this.hornOsc1 = null;
    this.hornOsc2 = null;
    this.hornActive = false;
  }

  unlock() {
    if (this.started) {
      if (this.ctx && this.ctx.state === 'suspended' && this.enabled) {
        this.ctx.resume().catch(() => {});
      }
      return;
    }

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.enabled ? 0.55 : 0;
    this.masterGain.connect(this.ctx.destination);

    // Subtle soft-clipper for warmer automotive exhaust timbre
    const shaper = this.ctx.createWaveShaper();
    shaper.curve = this._makeSoftClipCurve(2.2);
    shaper.oversample = '2x';

    // Engine oscillators
    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 320;
    this.engineFilter.Q.value = 2.6;

    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0.0;

    this.engineOsc1 = this.ctx.createOscillator();
    this.engineOsc1.type = 'sawtooth';
    this.engineOsc1.frequency.value = 52;

    this.engineOsc2 = this.ctx.createOscillator();
    this.engineOsc2.type = 'triangle';
    this.engineOsc2.frequency.value = 104;

    this.engineSub = this.ctx.createOscillator();
    this.engineSub.type = 'sine';
    this.engineSub.frequency.value = 26;

    const osc2Gain = this.ctx.createGain();
    osc2Gain.gain.value = 0.42;
    const subGain = this.ctx.createGain();
    subGain.gain.value = 0.65;

    this.engineOsc1.connect(shaper);
    this.engineOsc2.connect(osc2Gain);
    osc2Gain.connect(shaper);
    this.engineSub.connect(subGain);
    subGain.connect(this.engineFilter);
    shaper.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.masterGain);

    this.engineOsc1.start();
    this.engineOsc2.start();
    this.engineSub.start();

    // Shared looped white noise buffer for tire screech & gravel rumble
    const noiseBuffer = this._createNoiseBuffer(2.0);

    // Tire screech layer
    const tireSrc = this.ctx.createBufferSource();
    tireSrc.buffer = noiseBuffer;
    tireSrc.loop = true;

    this.tireFilter = this.ctx.createBiquadFilter();
    this.tireFilter.type = 'bandpass';
    this.tireFilter.frequency.value = 1350;
    this.tireFilter.Q.value = 5.5;

    this.tireGain = this.ctx.createGain();
    this.tireGain.gain.value = 0;

    tireSrc.connect(this.tireFilter);
    this.tireFilter.connect(this.tireGain);
    this.tireGain.connect(this.masterGain);
    tireSrc.start();

    // Off-road soil / gravel rumble layer
    const gravelSrc = this.ctx.createBufferSource();
    gravelSrc.buffer = noiseBuffer;
    gravelSrc.loop = true;

    this.gravelFilter = this.ctx.createBiquadFilter();
    this.gravelFilter.type = 'lowpass';
    this.gravelFilter.frequency.value = 260;

    this.gravelGain = this.ctx.createGain();
    this.gravelGain.gain.value = 0;

    gravelSrc.connect(this.gravelFilter);
    this.gravelFilter.connect(this.gravelGain);
    this.gravelGain.connect(this.masterGain);
    gravelSrc.start();

    // Dual-tone Indian highway horn (classic F4 / A4-ish harmonic chord)
    this.hornGain = this.ctx.createGain();
    this.hornGain.gain.value = 0;

    const hornFilter = this.ctx.createBiquadFilter();
    hornFilter.type = 'lowpass';
    hornFilter.frequency.value = 1900;

    this.hornOsc1 = this.ctx.createOscillator();
    this.hornOsc1.type = 'sawtooth';
    this.hornOsc1.frequency.value = 392;

    this.hornOsc2 = this.ctx.createOscillator();
    this.hornOsc2.type = 'sawtooth';
    this.hornOsc2.frequency.value = 493.88;

    this.hornOsc1.connect(hornFilter);
    this.hornOsc2.connect(hornFilter);
    hornFilter.connect(this.hornGain);
    this.hornGain.connect(this.masterGain);

    this.hornOsc1.start();
    this.hornOsc2.start();

    this.started = true;
    this.setProfile(this.profile);
  }

  _makeSoftClipCurve(amount) {
    const samples = 256;
    const curve = new Float32Array(samples);
    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / samples - 1;
      curve[i] = ((3 + amount) * x * 20 * (Math.PI / 180)) / (Math.PI + amount * Math.abs(x));
    }
    return curve;
  }

  _createNoiseBuffer(seconds) {
    const sampleRate = this.ctx.sampleRate;
    const length = Math.floor(sampleRate * seconds);
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  setEnabled(flag) {
    this.enabled = Boolean(flag);
    if (!this.started || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.enabled ? 0.55 : 0, now, 0.05);
    if (this.enabled && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  setProfile(profile) {
    this.profile = profile === 'sports' ? 'sports' : 'suv';
    if (!this.started) return;
    if (this.profile === 'sports') {
      this.engineOsc1.type = 'sawtooth';
      this.engineOsc2.type = 'sawtooth';
      this.hornOsc1.frequency.value = 415;
      this.hornOsc2.frequency.value = 523.25;
    } else {
      this.engineOsc1.type = 'sawtooth';
      this.engineOsc2.type = 'triangle';
      this.hornOsc1.frequency.value = 349.23;
      this.hornOsc2.frequency.value = 440;
    }
  }

  update({ speedKmh = 0, rpmNorm = 0, throttle = 0, slip = 0, braking = false, offroad = false, active = true }) {
    if (!this.started || !this.enabled || !active) {
      if (this.started && this.engineGain) {
        const now = this.ctx.currentTime;
        this.engineGain.gain.setTargetAtTime(0, now, 0.08);
        this.tireGain.gain.setTargetAtTime(0, now, 0.05);
        this.gravelGain.gain.setTargetAtTime(0, now, 0.05);
      }
      return;
    }

    const now = this.ctx.currentTime;
    const isSports = this.profile === 'sports';
    const clampedRpm = Math.max(0, Math.min(1.15, rpmNorm));

    // Engine pitch & harmonic filter
    const baseFreq = isSports ? 68 : 44;
    const topFreq = isSports ? 265 : 148;
    const freq = baseFreq + clampedRpm * (topFreq - baseFreq);
    this.engineOsc1.frequency.setTargetAtTime(freq, now, 0.04);
    this.engineOsc2.frequency.setTargetAtTime(freq * (isSports ? 1.5 : 2.0), now, 0.04);
    this.engineSub.frequency.setTargetAtTime(freq * 0.5, now, 0.05);

    const filterCutoff = (isSports ? 340 : 210) + clampedRpm * (isSports ? 1550 : 720) + Math.abs(throttle) * 320;
    this.engineFilter.frequency.setTargetAtTime(filterCutoff, now, 0.05);

    const engineVol = 0.085 + clampedRpm * (isSports ? 0.145 : 0.125) + Math.abs(throttle) * 0.055;
    this.engineGain.gain.setTargetAtTime(engineVol, now, 0.06);

    // Tire screech on lateral drift or hard braking on pavement
    const absSpeed = Math.abs(speedKmh);
    const brakeSkid = braking && absSpeed > 28 && !offroad ? 0.45 : 0;
    const slipAmount = Math.max(0, Math.min(1, slip * (absSpeed / 70) + brakeSkid));
    const screechTarget = offroad ? 0 : slipAmount * 0.2;
    this.tireGain.gain.setTargetAtTime(screechTarget, now, 0.04);
    this.tireFilter.frequency.setTargetAtTime(1150 + slipAmount * 520, now, 0.06);

    // Off-road soil / grass rumble
    const offroadVol = offroad ? Math.min(0.24, (absSpeed / 85) * 0.22) : 0;
    this.gravelGain.gain.setTargetAtTime(offroadVol, now, 0.06);
    this.gravelFilter.frequency.setTargetAtTime(180 + Math.min(360, absSpeed * 3.5), now, 0.08);
  }

  setHorn(on) {
    this.hornActive = Boolean(on);
    if (!this.started || !this.hornGain) return;
    const now = this.ctx.currentTime;
    const target = on && this.enabled ? 0.22 : 0;
    this.hornGain.gain.setTargetAtTime(target, now, on ? 0.015 : 0.04);
  }

  playClick(pitch = 520) {
    if (!this.started || !this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(pitch, now);
    osc.frequency.exponentialRampToValueAtTime(pitch * 1.35, now + 0.065);
    g.gain.setValueAtTime(0.08, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.095);
  }
}
