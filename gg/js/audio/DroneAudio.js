/**
 * DroneAudio.js - Ultra-Pleasant High-Fidelity Audio Synthesizer for DJI Quadcopter
 * Author: Aerosync Pro Human-Crafted Game Systems
 * 
 * Features:
 * - Soothing, smooth low-noise motor harmonics (Pure Sine + Warm Triangle, Zero harsh sawtooth buzz)
 * - Aerodynamic carbon-fiber airflow whoosh (Gentle pink noise low-pass)
 * - Anti-fatigue gentle filtering (No piercing high frequencies, max cutoff ~950Hz)
 * - Melodic pleasant UI chimes (Soft sine chords)
 * - Real-Time Ambient Rain & Thunder Acoustic Generator
 */

class DroneAudio {
  constructor() {
    this.ctx = null;
    this.isInitialized = false;
    this.isMuted = false;
    
    // Master Gain (Pleasant, comfortable listening volume)
    this.masterGain = null;
    this.droneBus = null;
    this.motors = [];
    this.filter = null;
    
    // Soft aerodynamic prop wash & wind
    this.airWashGain = null;
    this.airWashFilter = null;
    this.windGain = null;
    this.windFilter = null;

    // Ambient Rain Synthesizer
    this.rainGain = null;
    this.rainFilter = null;
    this.isRaining = false;
    
    // State
    this.currentRpm = 0;
    this.targetRpm = 0;
    this.motorCount = 4;
  }

  init() {
    if (this.isInitialized) return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();

      // Master output with soft limiter/gain
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(0.18, this.ctx.currentTime); // Gentle, comfortable volume
      this.masterGain.connect(this.ctx.destination);

      // Drone Acoustic Bus
      this.droneBus = this.ctx.createGain();
      this.droneBus.gain.setValueAtTime(1.0, this.ctx.currentTime);

      // Warm Acoustic Body Filter (Gentle 24dB low-pass, eliminates all harshness)
      this.filter = this.ctx.createBiquadFilter();
      this.filter.type = 'lowpass';
      this.filter.frequency.setValueAtTime(680, this.ctx.currentTime);
      this.filter.Q.setValueAtTime(0.7, this.ctx.currentTime); // Low Q = silky smooth, no resonance ring

      this.droneBus.connect(this.filter);
      this.filter.connect(this.masterGain);

      // 4 Motors: Soft Sine Fundamentals + Warm Triangle 2nd Harmonics (Real low-noise DJI props)
      const baseFreqs = [112, 115, 113, 116]; // Low, soothing hum range
      for (let i = 0; i < this.motorCount; i++) {
        const osc = this.ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(baseFreqs[i], this.ctx.currentTime);

        const subOsc = this.ctx.createOscillator();
        subOsc.type = 'triangle';
        subOsc.frequency.setValueAtTime(baseFreqs[i] * 2, this.ctx.currentTime);

        const subGain = this.ctx.createGain();
        subGain.gain.setValueAtTime(0.25, this.ctx.currentTime);

        const motorGain = this.ctx.createGain();
        motorGain.gain.setValueAtTime(0.0, this.ctx.currentTime);

        osc.connect(motorGain);
        subOsc.connect(subGain);
        subGain.connect(motorGain);
        motorGain.connect(this.droneBus);

        osc.start();
        subOsc.start();

        this.motors.push({ osc, subOsc, gain: motorGain, baseFreq: baseFreqs[i] });
      }

      // Pleasant Aerodynamic Propeller Air Wash (Filtered Pink Noise)
      const bufferSize = this.ctx.sampleRate * 2;
      const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.05;
        b1 = 0.985 * b1 + white * 0.08;
        b2 = 0.950 * b2 + white * 0.12;
        output[i] = (b0 + b1 + b2) * 0.03;
      }

      const noiseNode = this.ctx.createBufferSource();
      noiseNode.buffer = noiseBuffer;
      noiseNode.loop = true;

      // Smooth Prop Wash Filter
      this.airWashFilter = this.ctx.createBiquadFilter();
      this.airWashFilter.type = 'lowpass';
      this.airWashFilter.frequency.setValueAtTime(450, this.ctx.currentTime);
      this.airWashFilter.Q.setValueAtTime(0.5, this.ctx.currentTime);

      this.airWashGain = this.ctx.createGain();
      this.airWashGain.gain.setValueAtTime(0.0, this.ctx.currentTime);

      noiseNode.connect(this.airWashFilter);
      this.airWashFilter.connect(this.airWashGain);
      this.airWashGain.connect(this.masterGain);

      // Gentle Wind Flow Filter
      this.windFilter = this.ctx.createBiquadFilter();
      this.windFilter.type = 'lowpass';
      this.windFilter.frequency.setValueAtTime(320, this.ctx.currentTime);

      this.windGain = this.ctx.createGain();
      this.windGain.gain.setValueAtTime(0.0, this.ctx.currentTime);

      noiseNode.connect(this.windFilter);
      this.windFilter.connect(this.windGain);
      this.windGain.connect(this.masterGain);

      // Ambient Rain Synthesizer Node
      this.rainFilter = this.ctx.createBiquadFilter();
      this.rainFilter.type = 'bandpass';
      this.rainFilter.frequency.setValueAtTime(1200, this.ctx.currentTime);
      this.rainFilter.Q.setValueAtTime(0.8, this.ctx.currentTime);

      this.rainGain = this.ctx.createGain();
      this.rainGain.gain.setValueAtTime(0.0, this.ctx.currentTime);

      noiseNode.connect(this.rainFilter);
      this.rainFilter.connect(this.rainGain);
      this.rainGain.connect(this.masterGain);

      noiseNode.start();
      this.isInitialized = true;
      console.log('✅ [DroneAudio] Pleasant Low-Noise DJI Acoustic Synthesizer Initialized');
    } catch (e) {
      console.warn('AudioContext initialization failed or blocked:', e);
    }
  }

  resume() {
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  startRainAudio() {
    this.init();
    this.resume();
    this.isRaining = true;
    if (this.rainGain && this.ctx) {
      this.rainGain.gain.setTargetAtTime(0.08, this.ctx.currentTime, 0.4);
    }
  }

  stopRainAudio() {
    this.isRaining = false;
    if (this.rainGain && this.ctx) {
      this.rainGain.gain.setTargetAtTime(0.0, this.ctx.currentTime, 0.3);
    }
  }

  playThunderRumble() {
    if (!this.isInitialized || this.isMuted) return;
    try {
      this.resume();
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(55, this.ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(22, this.ctx.currentTime + 1.8);

      gain.gain.setValueAtTime(0.02, this.ctx.currentTime);
      gain.gain.linearRampToValueAtTime(0.14, this.ctx.currentTime + 0.15);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 2.2);

      osc.connect(gain);
      gain.connect(this.masterGain);

      osc.start();
      osc.stop(this.ctx.currentTime + 2.2);
    } catch (_) {}
  }

  update(isArmed, throttle, speedKmh, dt = 0.016) {
    if (!this.isInitialized || this.isMuted) return;
    this.resume();

    const t = this.ctx.currentTime;

    if (!isArmed) {
      this.targetRpm = 0;
      this.currentRpm += (this.targetRpm - this.currentRpm) * 4 * dt;
      const vol = Math.max(0, this.currentRpm);
      this.motors.forEach(m => m.gain.gain.setTargetAtTime(vol * 0.04, t, 0.15));
      if (this.airWashGain) this.airWashGain.gain.setTargetAtTime(0, t, 0.15);
      if (this.windGain) this.windGain.gain.setTargetAtTime(0, t, 0.15);
      return;
    }

    // Armed: Idle RPM is 0.22, Smooth Power up to 1.0
    const loadFactor = Math.max(0, Math.min(1, throttle));
    this.targetRpm = 0.22 + loadFactor * 0.78;
    this.currentRpm += (this.targetRpm - this.currentRpm) * 8 * dt;

    // Modulate pitch: 115Hz base smoothly glides to ~280Hz max
    const freqMult = 1.0 + this.currentRpm * 1.45;
    this.motors.forEach((m, idx) => {
      const subtleWobble = 1.0 + Math.sin(t * 8 + idx) * 0.008;
      const targetFreq = m.baseFreq * freqMult * subtleWobble;
      m.osc.frequency.setTargetAtTime(targetFreq, t, 0.08);
      m.subOsc.frequency.setTargetAtTime(targetFreq * 2.0, t, 0.08);
      m.gain.gain.setTargetAtTime(0.04 + this.currentRpm * 0.07, t, 0.08);
    });

    // Body Filter: Opens smoothly from 580Hz to 950Hz
    if (this.filter) {
      const filterFreq = 580 + this.currentRpm * 370;
      this.filter.frequency.setTargetAtTime(filterFreq, t, 0.08);
    }

    // Smooth Prop Wash
    if (this.airWashGain && this.airWashFilter) {
      const washVol = 0.03 + this.currentRpm * 0.07;
      this.airWashGain.gain.setTargetAtTime(washVol, t, 0.08);
      this.airWashFilter.frequency.setTargetAtTime(380 + this.currentRpm * 280, t, 0.08);
    }

    // Gentle forward flight wind
    if (this.windGain && this.windFilter) {
      const windVol = Math.min(0.08, (speedKmh / 120) * 0.08);
      this.windGain.gain.setTargetAtTime(windVol, t, 0.1);
      this.windFilter.frequency.setTargetAtTime(280 + speedKmh * 3.5, t, 0.1);
    }
  }

  playBeep(freq = 523, duration = 0.14, type = 'sine') {
    if (!this.isInitialized || this.isMuted) return;
    try {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, this.ctx.currentTime);
      gain.gain.setValueAtTime(0.12, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + duration);

      osc.connect(gain);
      gain.connect(this.masterGain || this.ctx.destination);

      osc.start();
      osc.stop(this.ctx.currentTime + duration);
    } catch (e) {}
  }

  playTakeoffChime() {
    this.playBeep(523.25, 0.12); // C5
    setTimeout(() => this.playBeep(659.25, 0.12), 90);  // E5
    setTimeout(() => this.playBeep(783.99, 0.22), 180); // G5
  }

  playRthChime() {
    this.playBeep(783.99, 0.12); // G5
    setTimeout(() => this.playBeep(659.25, 0.12), 90);
    setTimeout(() => this.playBeep(523.25, 0.22), 180);
  }

  playBootChime() {
    this.playTakeoffChime();
  }

  playBootHum() {
    this.init();
    this.resume();
  }

  announceTakeoff() {
    this.playTakeoffChime();
  }

  announceLanding() {
    this.playRthChime();
  }

  playShutterSound() {
    if (!this.isInitialized || this.isMuted) return;
    this.playBeep(880, 0.04);
    setTimeout(() => this.playBeep(1320, 0.06), 40);
  }

  playImpactCrashSound() {
    if (!this.isInitialized || this.isMuted) return;
    try {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(90, this.ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(30, this.ctx.currentTime + 0.18);
      gain.gain.setValueAtTime(0.15, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.18);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start();
      osc.stop(this.ctx.currentTime + 0.18);
    } catch (_) {}
  }

  toggleMute() {
    this.isMuted = !this.isMuted;
    if (this.masterGain) {
      this.masterGain.gain.setValueAtTime(this.isMuted ? 0.0 : 0.18, this.ctx.currentTime);
    }
    return this.isMuted;
  }
}

// Global Export
if (typeof module !== 'undefined' && module.exports) {
  module.exports = DroneAudio;
} else {
  window.DroneAudio = DroneAudio;
}
