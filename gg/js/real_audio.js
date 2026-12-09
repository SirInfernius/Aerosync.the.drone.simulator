/**
 * audio.js - Web Audio API Synthesizer for Solid City Simulator
 * Synthesizes dynamic sounds without requiring external audio asset files:
 * - Footsteps on solid ground/sidewalks
 * - Jump / Landing impacts
 * - Drone takeoff and flight rotor synthesis
 * - Solid building wall collision impacts
 */

class CityAudio {
  constructor() {
    this.ctx = null;
    this.isReady = false;
    this.muted = false;

    // Drone audio nodes
    this.droneGain = null;
    this.droneOsc = null;
    this.droneSubOsc = null;
    this.droneNoise = null;
    this.droneNoiseGain = null;
    this.droneActive = false;

    // Footstep timer
    this.lastStepTime = 0;
  }

  init() {
    if (this.isReady) return;
    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioContextClass();
      this.isReady = true;
      this.setupDroneSynthesizer();
    } catch (e) {
      console.warn('Web Audio API not supported or blocked:', e);
    }
  }

  ensureContext() {
    if (!this.isReady) this.init();
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  setupDroneSynthesizer() {
    if (!this.ctx) return;

    this.droneGain = this.ctx.createGain();
    this.droneGain.gain.setValueAtTime(0.0, this.ctx.currentTime);
    this.droneGain.connect(this.ctx.destination);

    // Motor fundamental tone
    this.droneOsc = this.ctx.createOscillator();
    this.droneOsc.type = 'sawtooth';
    this.droneOsc.frequency.setValueAtTime(110, this.ctx.currentTime);
    this.droneOsc.connect(this.droneGain);
    this.droneOsc.start();

    // Motor secondary harmonic
    this.droneSubOsc = this.ctx.createOscillator();
    this.droneSubOsc.type = 'triangle';
    this.droneSubOsc.frequency.setValueAtTime(220, this.ctx.currentTime);
    this.droneSubOsc.connect(this.droneGain);
    this.droneSubOsc.start();

    // Wind / Propeller air slice noise
    const bufferSize = this.ctx.sampleRate * 1.5;
    const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const output = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      output[i] = Math.random() * 2 - 1;
    }

    const whiteNoise = this.ctx.createBufferSource();
    whiteNoise.buffer = noiseBuffer;
    whiteNoise.loop = true;

    const noiseFilter = this.ctx.createBiquadFilter();
    noiseFilter.type = 'bandpass';
    noiseFilter.frequency.setValueAtTime(800, this.ctx.currentTime);
    noiseFilter.Q.setValueAtTime(3.0, this.ctx.currentTime);

    this.droneNoiseGain = this.ctx.createGain();
    this.droneNoiseGain.gain.setValueAtTime(0.0, this.ctx.currentTime);

    whiteNoise.connect(noiseFilter);
    noiseFilter.connect(this.droneNoiseGain);
    this.droneNoiseGain.connect(this.ctx.destination);
    whiteNoise.start();
  }

  setDroneThrottle(throttle01) {
    if (!this.isReady || !this.ctx || this.muted) return;
    const clamped = Math.max(0, Math.min(1, throttle01));
    const now = this.ctx.currentTime;

    if (clamped > 0.02) {
      const targetFreq = 120 + clamped * 180;
      this.droneOsc.frequency.setTargetAtTime(targetFreq, now, 0.08);
      this.droneSubOsc.frequency.setTargetAtTime(targetFreq * 2, now, 0.08);
      this.droneGain.gain.setTargetAtTime(0.18 + clamped * 0.15, now, 0.08);
      this.droneNoiseGain.gain.setTargetAtTime(0.08 + clamped * 0.12, now, 0.08);
    } else {
      this.droneGain.gain.setTargetAtTime(0.0, now, 0.1);
      this.droneNoiseGain.gain.setTargetAtTime(0.0, now, 0.1);
    }
  }

  stopDroneSound() {
    if (!this.isReady || !this.ctx) return;
    const now = this.ctx.currentTime;
    this.droneGain.gain.setTargetAtTime(0.0, now, 0.05);
    this.droneNoiseGain.gain.setTargetAtTime(0.0, now, 0.05);
  }

  playFootstep(isSprint = false) {
    if (!this.isReady || !this.ctx || this.muted) return;
    const now = performance.now();
    const interval = isSprint ? 260 : 380;
    if (now - this.lastStepTime < interval) return;
    this.lastStepTime = now;

    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(80 + Math.random() * 40, t);
    osc.frequency.exponentialRampToValueAtTime(30, t + 0.08);

    gain.gain.setValueAtTime(0.12, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.08);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(t);
    osc.stop(t + 0.09);
  }

  playJump() {
    if (!this.isReady || !this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, t);
    osc.frequency.exponentialRampToValueAtTime(320, t + 0.15);

    gain.gain.setValueAtTime(0.2, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.15);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(t);
    osc.stop(t + 0.16);
  }

  playLandImpact() {
    if (!this.isReady || !this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(90, t);
    osc.frequency.exponentialRampToValueAtTime(25, t + 0.14);

    gain.gain.setValueAtTime(0.3, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(t);
    osc.stop(t + 0.15);
  }

  playSolidCollision(intensity = 1.0) {
    if (!this.isReady || !this.ctx || this.muted) return;
    const t = this.ctx.currentTime;

    // Heavy bass thump
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(110, t);
    osc.frequency.exponentialRampToValueAtTime(20, t + 0.25);

    const vol = Math.min(0.6, 0.2 + intensity * 0.15);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.25);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(t);
    osc.stop(t + 0.26);

    // High metal/concrete clank
    const clankOsc = this.ctx.createOscillator();
    const clankGain = this.ctx.createGain();
    clankOsc.type = 'sawtooth';
    clankOsc.frequency.setValueAtTime(450, t);
    clankOsc.frequency.exponentialRampToValueAtTime(120, t + 0.1);

    clankGain.gain.setValueAtTime(vol * 0.4, t);
    clankGain.gain.exponentialRampToValueAtTime(0.001, t + 0.1);

    clankOsc.connect(clankGain);
    clankGain.connect(this.ctx.destination);

    clankOsc.start(t);
    clankOsc.stop(t + 0.11);
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = CityAudio;
} else if (typeof window !== 'undefined') {
  window.CityAudio = CityAudio;
}
