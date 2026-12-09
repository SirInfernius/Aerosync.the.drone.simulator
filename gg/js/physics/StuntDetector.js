/**
 * Real-time Aerobatic Stunt Detection & Scoring Engine
 * Detects: Backflip, Frontflip, Barrel Rolls, Power Loops, Split-S, Inverted Flight, Gate Threading
 */

class StuntDetector {
  constructor(dronePhysics) {
    this.physics = dronePhysics;

    // Score & Multiplier state
    this.score = 0;
    this.combo = 1;
    this.comboTimer = 0;
    this.maxComboTime = 3.5; // seconds to chain next trick

    // Rotation accumulators
    this.accumulatedPitch = 0;
    this.accumulatedRoll = 0;
    this.accumulatedYaw = 0;

    // Timing & State tracking
    this.invertedTime = 0;
    this.proximityTime = 0;
    this.diveSpeedTime = 0;

    // Active stunt notification callback
    this.onStuntDetected = null; // function({ name, points, combo })
    
    // History queue
    this.recentStunts = [];
  }

  update(dt) {
    if (!this.physics.isArmed || this.physics.isCrashed) {
      this.resetTracking();
      return;
    }

    // Decay combo timer
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.combo = 1;
      }
    }

    const angVel = this.physics.angularVelocity;
    const dtDegrees = THREE.MathUtils.radToDeg(1) * dt;

    // Integrate rotations
    this.accumulatedPitch += THREE.MathUtils.radToDeg(angVel.x) * dt;
    this.accumulatedRoll += THREE.MathUtils.radToDeg(angVel.z) * dt;
    this.accumulatedYaw += THREE.MathUtils.radToDeg(angVel.y) * dt;

    // Decay accumulated rotation towards 0 if no fast spinning
    const decay = Math.pow(0.5, dt * 1.5);
    if (Math.abs(angVel.x) < 1.0) this.accumulatedPitch *= decay;
    if (Math.abs(angVel.z) < 1.0) this.accumulatedRoll *= decay;
    if (Math.abs(angVel.y) < 1.0) this.accumulatedYaw *= decay;

    // 1. Check Backflip
    if (this.accumulatedPitch >= 300) {
      this.triggerStunt('BACKFLIP', 250);
      this.accumulatedPitch = 0;
    } else if (this.accumulatedPitch <= -300) {
      this.triggerStunt('FRONTFLIP', 250);
      this.accumulatedPitch = 0;
    }

    // 2. Check Barrel Rolls
    if (this.accumulatedRoll >= 300) {
      this.triggerStunt('RIGHT BARREL ROLL', 200);
      this.accumulatedRoll = 0;
    } else if (this.accumulatedRoll <= -300) {
      this.triggerStunt('LEFT BARREL ROLL', 200);
      this.accumulatedRoll = 0;
    }

    // 3. Check Inverted Flight
    const upVector = new THREE.Vector3(0, 1, 0).applyQuaternion(this.physics.quaternion);
    const isInverted = upVector.y < -0.6; // Quadcopter is upside down

    if (isInverted && this.physics.position.y > 1.5) {
      this.invertedTime += dt;
      if (this.invertedTime >= 1.2) {
        this.triggerStunt('INVERTED HANGTIME', 350);
        this.invertedTime = 0;
      }
    } else {
      this.invertedTime = 0;
    }

    // 4. Inverted Yaw Spin
    if (isInverted && Math.abs(this.accumulatedYaw) >= 300) {
      this.triggerStunt('INVERTED YAW SPIN', 450);
      this.accumulatedYaw = 0;
    }

    // 5. Proximity High-Speed Skimming
    const speedKmh = this.physics.velocity.length() * 3.6;
    if (this.physics.position.y <= 1.0 && this.physics.position.y >= 0.3 && speedKmh > 50) {
      this.proximityTime += dt;
      if (this.proximityTime >= 1.5) {
        this.triggerStunt('PROXIMITY SKIMMER', 300);
        this.proximityTime = 0;
      }
    } else {
      this.proximityTime = 0;
    }

    // 6. High Altitude Skyscraper Dive
    if (this.physics.velocity.y < -15.0 && this.physics.position.y > 10.0) {
      this.diveSpeedTime += dt;
      if (this.diveSpeedTime >= 1.0) {
        this.triggerStunt('BUILDING DIVE', 400);
        this.diveSpeedTime = 0;
      }
    } else {
      this.diveSpeedTime = 0;
    }
  }

  triggerGatePass(gateName = 'NEON GATE') {
    this.triggerStunt(`GATE PASSED: ${gateName}`, 150);
  }

  triggerStunt(name, basePoints) {
    const earnedPoints = basePoints * this.combo;
    this.score += earnedPoints;
    this.combo = Math.min(10, this.combo + 1);
    this.comboTimer = this.maxComboTime;

    const stuntEvent = {
      name: name,
      points: earnedPoints,
      combo: this.combo,
      totalScore: this.score
    };

    this.recentStunts.unshift(stuntEvent);
    if (this.recentStunts.length > 5) this.recentStunts.pop();

    if (typeof this.onStuntDetected === 'function') {
      this.onStuntDetected(stuntEvent);
    }
  }

  resetTracking() {
    this.accumulatedPitch = 0;
    this.accumulatedRoll = 0;
    this.accumulatedYaw = 0;
    this.invertedTime = 0;
    this.proximityTime = 0;
    this.diveSpeedTime = 0;
    this.combo = 1;
    this.comboTimer = 0;
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = StuntDetector;
} else if (typeof window !== 'undefined') {
  window.StuntDetector = StuntDetector;
}
