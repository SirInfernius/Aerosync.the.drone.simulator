/**
 * DronePhysics.js - High-Performance 6-DoF DJI Quadcopter Physics Engine
 * Delivers ultra-responsive, thrilling flight speed and agility while preserving
 * authentic real-life DJI scale readings on the telemetry HUD meter.
 */
class DronePhysics {
  constructor() {
    // Spatial Vectors (World Space)
    this.homePosition = new THREE.Vector3(0, 0.2, 0);
    this.position = new THREE.Vector3(0, 0.2, 0);
    this.velocity = new THREE.Vector3(0, 0, 0);
    this.acceleration = new THREE.Vector3(0, 0, 0);

    // Orientation & Angular Rates (Pure Quaternions)
    this.quaternion = new THREE.Quaternion(0, 0, 0, 1);
    this.angularVelocity = new THREE.Vector3(0, 0, 0);
    this.rotation = new THREE.Euler(0, 0, 0, 'YXZ');

    // Physical Specs
    this.mass = 0.895; // kg
    this.gravity = 9.80665; // m/s^2
    this.groundY = 0.2;
    this.airDensity = 1.225;
    this.dragCoeff = 0.22;
    this.crossSectionArea = 0.06;

    // Deterministic 120Hz Solver
    this.fixedTimeStep = 1.0 / 120.0;
    this.timeAccumulator = 0.0;
    this.maxSubSteps = 10;

    // Flight States
    this.isArmed = false;
    this.isCrashed = false;
    this.flightMode = 'normal'; // 'normal', 'sport', 'cinematic', 'manual'
    this.autoTakeoff = false;
    this.autoLanding = false;

    // Intelligent Multi-Stage Smart Retrace RTH
    this.rthActive = false;
    this.rthState = 'idle'; // 'idle', 'retrace', 'climb', 'cruise', 'hover_brake', 'descend'
    this.rthSafeAltitude = 35.0;
    this.rthHoverTimer = 0.0;
    this.targetAltitude = 0.2;
    this.lightsOn = true;

    // Smart Retrace Breadcrumb Flight History
    this.flightBreadcrumbs = [];
    this.breadcrumbTimer = 0.0;
    this.rthRetraceIndex = -1;
    this.rthTotalRetracePoints = 0;

    // Autonomous AI Mission Planner System
    this.aiMissionActive = false;
    this.aiMission = null;
    this.aiMissionWaypoints = [];
    this.aiMissionIndex = 0;
    this.aiMissionStatus = 'IDLE';
    this.onAiMissionEvent = null; // callback for photo triggers, waypoint completion

    // Motor Dynamics
    this.motorRpms = [0, 0, 0, 0];
    this.targetMotorRpms = [0, 0, 0, 0];
    this.motorAngles = [0, 0, 0, 0];

    // Telemetry
    this.battery = 100.0;
    this.flightTime = 0.0;
    this.speedKmh = 0.0;
    this.verticalSpeed = 0.0;
    this.distanceFromHome = 0.0;

    // Stunt State
    this.isFlipping = false;
    this.flipProgress = 0;
    this.flipAxis = 'pitch';
    this.flipDir = 1;
  }

  setSpawnLocation(x, y, z) {
    this.homePosition.set(x, y, z);
    this.groundY = y;
    this.position.set(x, y, z);
    this.velocity.set(0, 0, 0);
    this.acceleration.set(0, 0, 0);
    this.angularVelocity.set(0, 0, 0);
    this.quaternion.set(0, 0, 0, 1);
    this.rotation.set(0, 0, 0);
    this.flightBreadcrumbs = [{ x, y, z, yaw: 0 }];
    this.disarm();
  }

  arm() {
    this.isArmed = true;
    this.isCrashed = false;
    this.targetAltitude = Math.max(this.groundY, this.position.y);
    if (this.flightBreadcrumbs.length === 0) {
      this.flightBreadcrumbs.push({
        x: this.position.x,
        y: this.position.y,
        z: this.position.z,
        yaw: this.rotation.y
      });
    }
  }

  disarm() {
    this.isArmed = false;
    this.autoTakeoff = false;
    this.autoLanding = false;
    this.rthActive = false;
    this.rthState = 'idle';
    this.aiMissionActive = false;
  }

  setArmed(state) {
    if (state) this.arm();
    else this.disarm();
  }

  setFlightMode(mode) {
    if (['normal', 'sport', 'cinematic', 'manual'].includes(mode)) {
      this.flightMode = mode;
    }
  }

  toggleLights() {
    this.lightsOn = !this.lightsOn;
    return this.lightsOn;
  }

  triggerTakeoff() {
    this.arm();
    this.autoTakeoff = true;
    this.autoLanding = false;
    this.rthActive = false;
    this.aiMissionActive = false;
    this.targetAltitude = this.groundY + 2.0;
    return true;
  }

  triggerLanding() {
    if (this.position.y > this.groundY + 0.1) {
      this.autoLanding = true;
      this.autoTakeoff = false;
      this.rthActive = false;
      this.aiMissionActive = false;
      return true;
    }
    return false;
  }

  /**
   * Return-To-Home (Direct Intelligent Safe Climb -> Transit Cruise -> Hover Brake -> Gentle Touchdown)
   * With manual pilot stick override cancellation.
   */
  triggerRTH() {
    if (!this.isArmed && this.position.y <= this.groundY + 0.1) return false;

    if (this.rthActive) {
      return this.cancelRTH('USER_TOGGLE');
    }

    this.rthActive = true;
    this.autoTakeoff = false;
    this.autoLanding = false;
    this.aiMissionActive = false;

    const horizDist = Math.hypot(this.homePosition.x - this.position.x, this.homePosition.z - this.position.z);
    this.rthSafeAltitude = Math.max(this.position.y + 3.0, this.homePosition.y + 24.0, 32.0);

    if (horizDist <= 3.0) {
      this.rthState = 'hover_brake';
    } else if (this.position.y < this.rthSafeAltitude - 1.0) {
      this.rthState = 'climb';
    } else {
      this.rthState = 'cruise';
    }
    this.rthHoverTimer = 0.0;

    if (this.onRthEvent) this.onRthEvent('activated', { state: this.rthState, dist: horizDist, safeAlt: this.rthSafeAltitude });
    return this.rthActive;
  }

  cancelRTH(reason = 'USER_CANCEL') {
    if (!this.rthActive) return false;
    this.rthActive = false;
    this.rthState = 'idle';
    if (this.onRthEvent) this.onRthEvent('cancelled', { reason });
    return false;
  }

  /**
   * Autonomous AI Mission Planner Engine
   * Executes multi-waypoint AI flight paths with speed and altitude profiling.
   */
  startAiMission(missionData) {
    if (!missionData || !missionData.waypoints || missionData.waypoints.length === 0) return false;
    this.arm();
    this.aiMission = missionData;
    this.aiMissionWaypoints = missionData.waypoints;
    this.aiMissionIndex = 0;
    this.aiMissionActive = true;
    this.aiMissionStatus = `FLYING WAYPOINT 1/${this.aiMissionWaypoints.length}`;
    this.autoTakeoff = false;
    this.autoLanding = false;
    this.rthActive = false;
    return true;
  }

  stopAiMission() {
    this.aiMissionActive = false;
    this.aiMission = null;
    this.aiMissionStatus = 'IDLE';
  }

  triggerFlip(axis = 'pitch', dir = 1) {
    if (!this.isArmed || this.isFlipping) return false;
    this.isFlipping = true;
    this.flipProgress = 0;
    this.flipAxis = axis; // 'pitch' or 'roll'
    this.flipDir = dir;
    this.autoTakeoff = false;
    this.autoLanding = false;
    // Provide initial vertical lift boost so the drone stays elevated through the flip
    this.velocity.y = Math.max(this.velocity.y + 3.5, 4.0);
    return true;
  }

  triggerStunt(type = 'flip', dir = 1) {
    if (type === 'roll' || type === 'barrel_roll') {
      return this.triggerFlip('roll', dir);
    }
    return this.triggerFlip('pitch', dir);
  }

  triggerTurtleMode() {
    this.quaternion.set(0, 0, 0, 1);
    this.rotation.set(0, 0, 0);
    this.angularVelocity.set(0, 0, 0);
    this.position.y = this.groundY;
    this.velocity.set(0, 3.2, 0);
    this.isCrashed = false;
    this.arm();
  }

  snapTurn90(dir = 1) {
    if (!this.isArmed || this.isCrashed) {
      this.arm();
    }
    const curEuler = new THREE.Euler().setFromQuaternion(this.quaternion, 'YXZ');
    // Rotate target yaw by exactly 90 degrees (+PI/2 for right, -PI/2 for left)
    const targetYaw = curEuler.y - (Math.PI / 2) * dir;
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(curEuler.x, targetYaw, curEuler.z, 'YXZ'));
    this.quaternion.copy(q);
    this.quaternion.normalize();
    this.rotation.setFromQuaternion(this.quaternion, 'YXZ');
    this.angularVelocity.y = 0;
    return true;
  }

  reset() {
    this.position.copy(this.homePosition);
    this.velocity.set(0, 0, 0);
    this.acceleration.set(0, 0, 0);
    this.angularVelocity.set(0, 0, 0);
    this.quaternion.set(0, 0, 0, 1);
    this.rotation.set(0, 0, 0);
    this.disarm();
    this.isCrashed = false;
    this.battery = 100.0;
    this.flightTime = 0.0;
    this.isFlipping = false;
    this.targetAltitude = this.groundY;
  }

  update(rawInputs, dt = 0.016, terrainHeight) {
    if (terrainHeight !== undefined && Number.isFinite(terrainHeight)) {
      this.groundY = terrainHeight + 0.2;
    }
    const frameDt = Math.min(0.1, Math.max(0.001, dt));
    this.timeAccumulator += frameDt;

    let subSteps = 0;
    while (this.timeAccumulator >= this.fixedTimeStep && subSteps < this.maxSubSteps) {
      this.stepPhysics(rawInputs, this.fixedTimeStep);
      this.timeAccumulator -= this.fixedTimeStep;
      subSteps++;
    }

    // Record flight breadcrumbs for Smart Retrace RTH (every 0.2s or 2.0m movement while armed)
    if (this.isArmed && !this.rthActive && !this.isCrashed) {
      this.breadcrumbTimer = (this.breadcrumbTimer || 0) + frameDt;
      if (this.breadcrumbTimer >= 0.2) {
        this.breadcrumbTimer = 0.0;
        const lastBc = this.flightBreadcrumbs[this.flightBreadcrumbs.length - 1];
        const distFromLast = lastBc ? Math.hypot(this.position.x - lastBc.x, this.position.z - lastBc.z, this.position.y - lastBc.y) : 999;
        if (distFromLast >= 2.0) {
          this.flightBreadcrumbs.push({
            x: this.position.x,
            y: this.position.y,
            z: this.position.z,
            yaw: this.rotation.y,
            t: this.flightTime
          });
          if (this.flightBreadcrumbs.length > 800) {
            this.flightBreadcrumbs.shift();
          }
        }
      }
    }

    // SPEEDOMETER CALIBRATION:
    // Physical speed is scaled up ~2.6x for thrilling high-speed flight,
    // while the HUD speedometer displays the standard realistic DJI km/h scale!
    const rawSpeed = this.velocity.length();
    const speedScaleFactor = 2.6;
    this.speedKmh = Number.isFinite(rawSpeed) ? (rawSpeed / speedScaleFactor) * 3.6 : 0.0;
    this.verticalSpeed = Number.isFinite(this.velocity.y) ? (this.velocity.y / speedScaleFactor) : 0.0;

    const dx = this.position.x - this.homePosition.x;
    const dz = this.position.z - this.homePosition.z;
    this.distanceFromHome = Number.isFinite(dx) && Number.isFinite(dz) ? Math.hypot(dx, dz) : 0.0;

    this.rotation.setFromQuaternion(this.quaternion, 'YXZ');
  }

  stepPhysics(rawInputs, dt) {
    let inThrottle = Number.isFinite(rawInputs.throttle) ? rawInputs.throttle : 0.5;
    let inPitch = Number.isFinite(rawInputs.pitch) ? rawInputs.pitch : 0.0;
    let inRoll = Number.isFinite(rawInputs.roll) ? rawInputs.roll : 0.0;
    let inYaw = Number.isFinite(rawInputs.yaw) ? rawInputs.yaw : 0.0;

    // Auto-Arm on stick input
    if (!this.isArmed && !this.isCrashed) {
      if (Math.abs(inPitch) > 0.06 || Math.abs(inRoll) > 0.06 || inThrottle > 0.54 || Math.abs(inYaw) > 0.06) {
        this.arm();
      }
    }

    // Safety Stick Override: Moving flight sticks while RTH is active immediately disengages RTH
    if (this.rthActive) {
      const stickMoved = (Math.abs(inPitch) > 0.22 || Math.abs(inRoll) > 0.22 || Math.abs(inYaw) > 0.35 || Math.abs(inThrottle - 0.5) > 0.30);
      if (stickMoved) {
        this.cancelRTH('STICK_OVERRIDE');
      }
    }

    // 360° Stunt Flip Execution
    if (this.isFlipping) {
      const flipSpeed = 18.0; // rad/s
      const deltaAngle = flipSpeed * dt;
      this.flipProgress += deltaAngle;

      let rotAxis = new THREE.Vector3(1, 0, 0);
      if (this.flipAxis === 'roll') rotAxis.set(0, 0, 1);

      const dQuat = new THREE.Quaternion().setFromAxisAngle(rotAxis, deltaAngle * this.flipDir);
      this.quaternion.multiply(dQuat);
      this.quaternion.normalize();

      inThrottle = 0.72;

      if (this.flipProgress >= Math.PI * 2) {
        this.isFlipping = false;
        this.angularVelocity.set(0, 0, 0);
      }
    }

    // 1. Autonomous Takeoff (Smooth ascend to 2.0m)
    if (this.autoTakeoff) {
      const stickMoved = (Math.abs(inPitch) > 0.12 || Math.abs(inRoll) > 0.12 || Math.abs(inYaw) > 0.20 || Math.abs(inThrottle - 0.5) > 0.15);
      if (stickMoved) {
        this.autoTakeoff = false;
      } else {
        const targetY = this.groundY + 2.0;
        const altErr = targetY - this.position.y;
        if (altErr > 0.4) {
          inThrottle = 0.62;
          inPitch = 0; inRoll = 0; inYaw = 0;
        } else if (altErr > 0.05) {
          inThrottle = 0.53;
          inPitch = 0; inRoll = 0; inYaw = 0;
        } else {
          this.autoTakeoff = false;
          this.targetAltitude = targetY;
          this.velocity.y *= 0.15;
          inThrottle = 0.5;
        }
      }
    }

    // 2. Autonomous Gentle Landing
    else if (this.autoLanding) {
      const stickMoved = (Math.abs(inPitch) > 0.12 || Math.abs(inRoll) > 0.12 || Math.abs(inYaw) > 0.20 || inThrottle > 0.58);
      if (stickMoved) {
        this.autoLanding = false;
      } else {
        inThrottle = 0.42;
        inPitch = 0; inRoll = 0; inYaw = 0;
        if (this.position.y <= this.groundY + 0.08) {
          this.position.y = this.groundY;
          this.velocity.set(0, 0, 0);
          this.autoLanding = false;
          this.disarm();
        }
      }
    }

    // 3. Autonomous AI Mission Waypoint Autopilot
    else if (this.aiMissionActive && this.aiMissionWaypoints && this.aiMissionWaypoints.length > 0) {
      const wp = this.aiMissionWaypoints[this.aiMissionIndex];
      if (wp) {
        const toWp = new THREE.Vector3(wp.x - this.position.x, (wp.y !== undefined ? wp.y : this.groundY + 18.0) - this.position.y, wp.z - this.position.z);
        const horizDist = Math.hypot(toWp.x, toWp.z);
        const targetYaw = Math.atan2(-toWp.x, -toWp.z);

        const curEuler = new THREE.Euler().setFromQuaternion(this.quaternion, 'YXZ');
        let yawDiff = targetYaw - curEuler.y;
        while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
        while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;

        inYaw = Math.max(-1.0, Math.min(1.0, yawDiff * 3.2));

        // Smooth Altitude Climbing & Holding
        const altErr = toWp.y;
        inThrottle = Math.max(0.42, Math.min(0.78, 0.50 + (altErr * 0.16)));

        // Pitch forward towards waypoint with speed profiling
        const targetSpd = wp.speed || 35.0;
        const spdFactor = Math.min(1.0, targetSpd / 45.0);
        if (Math.abs(yawDiff) < 0.55) {
          inPitch = Math.min(0.95 * spdFactor, Math.max(0.25, horizDist / 14.0));
          inRoll = -Math.max(-0.25, Math.min(0.25, inYaw * 0.22)); // Banked turning
        } else {
          inPitch = 0.15;
          inRoll = 0.0;
        }

        this.aiMissionStatus = `WP ${this.aiMissionIndex + 1}/${this.aiMissionWaypoints.length}: ${wp.name || 'CRUISING'} (${Math.round(horizDist)}m)`;

        // Waypoint Acceptance Check (~3.8m horizontal distance)
        if (horizDist <= 3.8 && Math.abs(toWp.y) <= 4.0) {
          if (wp.action === 'photo' && this.onAiMissionEvent) {
            this.onAiMissionEvent('photo', wp);
          }
          this.aiMissionIndex++;

          if (this.aiMissionIndex >= this.aiMissionWaypoints.length) {
            // Mission Completed!
            this.aiMissionActive = false;
            this.aiMissionStatus = 'MISSION COMPLETED';
            if (this.onAiMissionEvent) this.onAiMissionEvent('complete', this.aiMission);

            if (this.aiMission && this.aiMission.autoRth) {
              this.triggerRTH();
            }
          }
        }
      }
    }

    // 4. Return-To-Home (Intelligent Safe Climb -> Transit Cruise -> Hover Brake -> Gentle Touchdown)
    else if (this.rthActive) {
      const curEuler = new THREE.Euler().setFromQuaternion(this.quaternion, 'YXZ');
      const toHome = new THREE.Vector3().subVectors(this.homePosition, this.position);
      const horizDist = Math.hypot(toHome.x, toHome.z);
      const targetYaw = Math.atan2(-toHome.x, -toHome.z);
      let yawDiff = targetYaw - curEuler.y;
      while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
      while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;

      // 4A. Direct Safe Altitude Vertical Climb
      if (this.rthState === 'climb') {
        inYaw = Math.max(-1.0, Math.min(1.0, yawDiff * 2.8));
        inPitch = 0.0;
        inRoll = 0.0;
        inThrottle = 0.74; // brisk, steady climb

        if (this.position.y >= this.rthSafeAltitude - 0.6) {
          this.rthState = 'cruise';
          if (this.onRthEvent) this.onRthEvent('cruising', { dist: horizDist, alt: this.position.y });
        }
      }

      // 4B. High-Efficiency Direct Cruise to Home Helipad
      else if (this.rthState === 'cruise') {
        inYaw = Math.max(-1.0, Math.min(1.0, yawDiff * 3.5));
        const altErr = this.rthSafeAltitude - this.position.y;
        inThrottle = Math.max(0.44, Math.min(0.68, 0.50 + altErr * 0.18));

        if (Math.abs(yawDiff) < 0.45) {
          inPitch = Math.min(0.95, Math.max(0.35, horizDist / 16.0));
        } else {
          inPitch = 0.22;
        }
        inRoll = 0.0;

        if (horizDist <= 3.5) {
          this.rthState = 'hover_brake';
          this.rthHoverTimer = 0.0;
          if (this.onRthEvent) this.onRthEvent('braking', { dist: horizDist, alt: this.position.y });
        }
      }

      // 4C. Hover & Dissipate Speed Over Home Helipad
      else if (this.rthState === 'hover_brake') {
        this.rthHoverTimer += dt;
        inPitch = 0.0;
        inRoll = 0.0;
        inYaw = 0.0;
        inThrottle = 0.50;
        this.velocity.x *= 0.82;
        this.velocity.z *= 0.82;

        if (this.rthHoverTimer >= 0.8 || (horizDist <= 1.8 && Math.hypot(this.velocity.x, this.velocity.z) < 1.0)) {
          this.rthState = 'descend';
          if (this.onRthEvent) this.onRthEvent('descending', { dist: horizDist, alt: this.position.y });
        }
      }

      // 4D. Gentle Precision Touchdown on Helipad
      else if (this.rthState === 'descend') {
        inYaw = 0.0;
        inThrottle = 0.42;

        const localX = (toHome.x * Math.cos(curEuler.y) - toHome.z * Math.sin(curEuler.y));
        const localZ = (toHome.x * Math.sin(curEuler.y) + toHome.z * Math.cos(curEuler.y));
        inRoll = Math.max(-0.18, Math.min(0.18, localX * 0.35));
        inPitch = Math.max(-0.18, Math.min(0.18, localZ * 0.35));

        if (this.position.y <= this.groundY + 0.10) {
          this.position.y = this.groundY;
          this.velocity.set(0, 0, 0);
          this.rthActive = false;
          this.rthState = 'idle';
          this.flightBreadcrumbs = [{ x: this.homePosition.x, y: this.homePosition.y, z: this.homePosition.z, yaw: 0 }];
          this.disarm();
          if (this.onRthEvent) this.onRthEvent('touchdown');
        }
      }
    }

    // =========================================================================
    // HIGH-PERFORMANCE PHYSICAL FLIGHT DYNAMICS (LEVEL HORIZONTAL FLIGHT)
    // =========================================================================
    let maxTilt = 0.35; // ~20° authentic horizontal flight attitude (drone stays level and horizontal)
    let maxSpeed = 46.0; // m/s physical travel speed (thrilling & fast through city!)
    let maxClimbRate = 12.0; // m/s rapid vertical climb
    let accelRate = 44.0; // m/s^2 punchy acceleration
    let maxTorqueRate = 24.0;
    let yawRate = 4.8; // rad/s quick responsive heading rotation
    let brakingRate = 3.6; // Smooth aerodynamic glide deceleration

    if (this.flightMode === 'sport') {
      maxTilt = 0.48; // ~27° in Sport Mode (fast horizontal flight)
      maxSpeed = 82.0; // m/s physical speed (rocket velocity!)
      maxClimbRate = 19.0; // m/s
      accelRate = 72.0;
      maxTorqueRate = 34.0;
      yawRate = 6.4;
      brakingRate = 26.0;
    } else if (this.flightMode === 'cinematic') {
      maxTilt = 0.20; // ~11° ultra-smooth horizontal cinematic
      maxSpeed = 22.0;
      maxClimbRate = 5.5;
      accelRate = 16.0;
      maxTorqueRate = 12.0;
      yawRate = 2.4;
      brakingRate = 14.0;
    } else if (this.flightMode === 'manual') {
      maxTilt = 0.65; // ~37° agile manual flight
      maxSpeed = 105.0;
      maxClimbRate = 28.0;
      accelRate = 90.0;
      maxTorqueRate = 45.0;
      yawRate = 8.0;
      brakingRate = 3.0;
    }

    if (this.isArmed && !this.isCrashed && this.battery > 0) {
      this.flightTime += dt;

      // Extract Current Heading (Yaw)
      const curEuler = new THREE.Euler().setFromQuaternion(this.quaternion, 'YXZ');
      const yaw = curEuler.y;

      const forwardVec = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
      const rightVec = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));

      // 1. Angular Attitude & Auto-Leveling
      if (!this.isFlipping) {
        const targetPitch = -inPitch * maxTilt;
        const targetRoll = -inRoll * maxTilt;

        const pitchErr = targetPitch - curEuler.x;
        const rollErr = targetRoll - curEuler.z;

        this.angularVelocity.x += (pitchErr * maxTorqueRate - this.angularVelocity.x * 10.0) * dt;
        this.angularVelocity.z += (rollErr * maxTorqueRate - this.angularVelocity.z * 10.0) * dt;
        this.angularVelocity.y += (-inYaw * yawRate - this.angularVelocity.y * 7.0) * dt;

        const angLen = this.angularVelocity.length();
        if (angLen > 1e-6) {
          const deltaAngle = angLen * dt;
          const axis = this.angularVelocity.clone().multiplyScalar(1.0 / angLen);
          const deltaQuat = new THREE.Quaternion().setFromAxisAngle(axis, deltaAngle);
          this.quaternion.multiply(deltaQuat);
          this.quaternion.normalize();
        }
      }

      // 2. Horizontal Velocity Flight Controller
      const hasHorizontalInput = (Math.abs(inPitch) > 0.02 || Math.abs(inRoll) > 0.02);

      if (hasHorizontalInput && !this.isFlipping) {
        const targetVelX = (forwardVec.x * inPitch + rightVec.x * inRoll) * maxSpeed;
        const targetVelZ = (forwardVec.z * inPitch + rightVec.z * inRoll) * maxSpeed;

        const dvX = targetVelX - this.velocity.x;
        const dvZ = targetVelZ - this.velocity.z;

        this.velocity.x += dvX * Math.min(1.0, accelRate * dt);
        this.velocity.z += dvZ * Math.min(1.0, accelRate * dt);
      } else if (!this.isFlipping && this.position.y > this.groundY + 0.05) {
        // Active Positional GPS Braking
        const brakeFactor = Math.min(1.0, brakingRate * dt);
        this.velocity.x += (0 - this.velocity.x) * brakeFactor;
        this.velocity.z += (0 - this.velocity.z) * brakeFactor;
      }

      // 3. True Barometric Altitude Hold & Vertical Flight Dynamics
      const bodyUp = new THREE.Vector3(0, 1, 0).applyQuaternion(this.quaternion);

      const throttleOffset = (inThrottle - 0.5) * 2.0; // -1 to +1
      const targetVy = throttleOffset * maxClimbRate;

      // Dynamic tilt compensation prevents forward/backward pitch from inducing vertical drift
      const cosTilt = Math.max(0.65, bodyUp.y);
      const vyErr = targetVy - this.velocity.y;
      const verticalThrustAcc = (this.gravity / cosTilt) + vyErr * 5.5;
      const commandedThrust = Math.max(0.0, Math.min(3.2 * this.gravity, verticalThrustAcc));

      const thrustVector = bodyUp.clone().multiplyScalar(this.mass * commandedThrust);
      const gravityVector = new THREE.Vector3(0, -this.mass * this.gravity, 0);

      // Quadratic Aerodynamic Drag
      const airSpeed = this.velocity.length();
      const dragVector = new THREE.Vector3(0, 0, 0);
      if (airSpeed > 1e-5) {
        const dragMagnitude = 0.5 * this.airDensity * this.dragCoeff * this.crossSectionArea * airSpeed * airSpeed;
        dragVector.copy(this.velocity).multiplyScalar(-dragMagnitude / airSpeed);
      }

      // Ground Effect Cushion
      const groundEffect = new THREE.Vector3(0, 0, 0);
      if (this.position.y < this.groundY + 1.2 && this.position.y >= this.groundY) {
        const factor = Math.max(0, (this.groundY + 1.2) - this.position.y) / 1.2;
        groundEffect.y = this.mass * this.gravity * factor * 0.45;
      }

      this.acceleration.set(0, 0, 0)
        .add(thrustVector)
        .add(gravityVector)
        .add(dragVector)
        .add(groundEffect)
        .multiplyScalar(1.0 / this.mass);

      this.velocity.y += this.acceleration.y * dt;

      // Clamp Horizontal Velocity to Mode Limit
      const horizSpeed = Math.hypot(this.velocity.x, this.velocity.z);
      if (horizSpeed > maxSpeed) {
        const ratio = maxSpeed / Math.max(1e-6, horizSpeed);
        this.velocity.x *= ratio;
        this.velocity.z *= ratio;
      }

      this.position.addScaledVector(this.velocity, dt);

      // Ground Landing / Touchdown
      if (this.position.y <= this.groundY) {
        this.position.y = this.groundY;
        if (this.velocity.y < -14.0) {
          this.isCrashed = true;
          this.disarm();
        } else {
          this.velocity.y = 0;
          // Smooth glide over rising terrain contours without stopping dead
          if (inThrottle > 0.48 || this.autoTakeoff) {
            this.velocity.x *= 0.98;
            this.velocity.z *= 0.98;
          } else {
            this.velocity.x *= 0.85;
            this.velocity.z *= 0.85;
            if (inThrottle <= 0.35 && Math.hypot(this.velocity.x, this.velocity.z) < 0.15) {
              this.velocity.set(0, 0, 0);
            }
          }
        }
      }

      // Propeller Motor Spin Dynamics
      const baseRpm = 25.0 + inThrottle * 80.0;
      this.targetMotorRpms[0] = baseRpm + inPitch * 12 - inRoll * 12;
      this.targetMotorRpms[1] = baseRpm + inPitch * 12 + inRoll * 12;
      this.targetMotorRpms[2] = baseRpm - inPitch * 12 + inRoll * 12;
      this.targetMotorRpms[3] = baseRpm - inPitch * 12 - inRoll * 12;

      const motorInertia = Math.min(1.0, 24.0 * dt);
      const dirs = [1, -1, 1, -1];
      for (let i = 0; i < 4; i++) {
        this.motorRpms[i] += (this.targetMotorRpms[i] - this.motorRpms[i]) * motorInertia;
        this.motorAngles[i] += this.motorRpms[i] * dt * dirs[i];
      }

      // Battery Consumption
      const drain = 0.02 + inThrottle * 0.05 + (this.speedKmh / 140) * 0.025;
      this.battery = Math.max(0, this.battery - drain * dt);
      if (this.battery <= 0) this.disarm();

    } else {
      // Disarmed State: Rest on surface
      if (this.position.y > this.groundY) {
        this.velocity.y -= this.gravity * dt;
        this.position.addScaledVector(this.velocity, dt);
        if (this.position.y <= this.groundY) {
          this.position.y = this.groundY;
          this.velocity.set(0, 0, 0);
        }
      } else {
        this.position.y = this.groundY;
        this.velocity.set(0, 0, 0);
      }

      for (let i = 0; i < 4; i++) {
        this.motorRpms[i] = Math.max(0, this.motorRpms[i] - 40 * dt);
        this.motorAngles[i] += this.motorRpms[i] * dt;
      }
      this.angularVelocity.multiplyScalar(0.90);
    }
  }

  checkBuildingCollisions(buildingBoxes) {
    if (!this.isArmed || this.isCrashed) return null;
    const droneRadius = 0.50;
    const px = this.position.x;
    const py = this.position.y;
    const pz = this.position.z;

    for (let i = 0; i < buildingBoxes.length; i++) {
      const b = buildingBoxes[i];
      const baseY = (b.baseY !== undefined && Number.isFinite(b.baseY)) ? b.baseY : 0;
      const minX = b.x - b.w / 2 - droneRadius;
      const maxX = b.x + b.w / 2 + droneRadius;
      const minZ = b.z - b.d / 2 - droneRadius;
      const maxZ = b.z + b.d / 2 + droneRadius;
      const minY = baseY - droneRadius;
      const maxY = baseY + b.h + droneRadius;

      if (px >= minX && px <= maxX && pz >= minZ && pz <= maxZ && py <= maxY && py >= minY) {
        const roofY = baseY + b.h;
        // Check if landing or resting on building roof / helipad platform
        if (py >= roofY - 0.40 && this.velocity.y <= 0.8) {
          this.position.y = Math.max(this.position.y, roofY + 0.2);
          this.velocity.y = Math.max(0, this.velocity.y);
          this.groundY = roofY + 0.2;
          return { type: 'roof', name: b.name };
        }

        // Impenetrable Tough Collision: Find minimum penetration face to push drone outside
        const dMinX = px - minX;
        const dMaxX = maxX - px;
        const dMinZ = pz - minZ;
        const dMaxZ = maxZ - pz;

        const minPen = Math.min(dMinX, dMaxX, dMinZ, dMaxZ);
        let normal = new THREE.Vector3(0, 0, 0);

        if (minPen === dMinX) {
          normal.set(-1, 0, 0);
          this.position.x = minX - 0.45;
        } else if (minPen === dMaxX) {
          normal.set(1, 0, 0);
          this.position.x = maxX + 0.45;
        } else if (minPen === dMinZ) {
          normal.set(0, 0, -1);
          this.position.z = minZ - 0.45;
        } else {
          normal.set(0, 0, 1);
          this.position.z = maxZ + 0.45;
        }

        // Reflect velocity with solid restitution (0.55) + outward rebound kick
        const dot = this.velocity.dot(normal);
        if (dot < 0) {
          this.velocity.sub(normal.clone().multiplyScalar(1.55 * dot));
        } else {
          this.velocity.add(normal.clone().multiplyScalar(3.5));
        }

        // Angular impact deflection for realistic tough physical reaction
        this.angularVelocity.x += (Math.random() - 0.5) * 4.0;
        this.angularVelocity.y += (Math.random() - 0.5) * 4.0;
        this.angularVelocity.z += (Math.random() - 0.5) * 4.0;

        const currentSpeed = this.speedKmh;
        const gForce = ((currentSpeed / 3.6) * 1.8).toFixed(1);

        // Collision Matrix Closed: Soft physical deflection without disarming
        this.velocity.multiplyScalar(0.75); // Cushion impact velocity
        return { type: 'bump', speed: currentSpeed, gForce: gForce, name: b.name };
      }
    }
    return null;
  }

  calculateProximitySensors(buildingBoxes = [], maxRange = 60.0) {
    const px = this.position.x;
    const py = this.position.y;
    const pz = this.position.z;
    const yaw = this.rotation.y;

    // Direction vectors in X-Z plane (relative to drone heading)
    const dirs = {
      fwd: { x: -Math.sin(yaw), z: -Math.cos(yaw) },
      aft: { x: Math.sin(yaw), z: Math.cos(yaw) },
      port: { x: -Math.cos(yaw), z: Math.sin(yaw) },
      stbd: { x: Math.cos(yaw), z: -Math.sin(yaw) }
    };

    const result = {
      front: maxRange,
      back: maxRange,
      left: maxRange,
      right: maxRange,
      down: Math.max(0, py - this.groundY)
    };

    if (!buildingBoxes || buildingBoxes.length === 0) {
      return result;
    }

    for (let i = 0; i < buildingBoxes.length; i++) {
      const b = buildingBoxes[i];
      const baseY = (b.baseY !== undefined && Number.isFinite(b.baseY)) ? b.baseY : 0;
      const topY = baseY + b.h;

      // Vertical clearance check: only consider obstacles near the drone's elevation
      if (py < baseY - 1.5 || py > topY + 1.5) continue;

      const minX = b.x - b.w / 2;
      const maxX = b.x + b.w / 2;
      const minZ = b.z - b.d / 2;
      const maxZ = b.z + b.d / 2;

      ['fwd', 'aft', 'port', 'stbd'].forEach(dirKey => {
        const d = dirs[dirKey];
        let tmin = 0;
        let tmax = maxRange;

        if (Math.abs(d.x) > 1e-6) {
          let t1 = (minX - px) / d.x;
          let t2 = (maxX - px) / d.x;
          if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
          tmin = Math.max(tmin, t1);
          tmax = Math.min(tmax, t2);
        } else if (px < minX || px > maxX) {
          return;
        }

        if (Math.abs(d.z) > 1e-6) {
          let t1 = (minZ - pz) / d.z;
          let t2 = (maxZ - pz) / d.z;
          if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
          tmin = Math.max(tmin, t1);
          tmax = Math.min(tmax, t2);
        } else if (pz < minZ || pz > maxZ) {
          return;
        }

        if (tmax >= tmin && tmin >= 0 && tmin < maxRange) {
          const mappedKey = dirKey === 'fwd' ? 'front' : (dirKey === 'aft' ? 'back' : (dirKey === 'port' ? 'left' : 'right'));
          if (tmin < result[mappedKey]) {
            result[mappedKey] = tmin;
          }
        }
      });
    }

    return result;
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = DronePhysics;
} else if (typeof window !== 'undefined') {
  window.DronePhysics = DronePhysics;
}
