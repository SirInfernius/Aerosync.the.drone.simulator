/**
 * MissionManager.js - Competition Mission System (Photography, Ring Sprint, Cargo Delivery, Vehicle Pursuit)
 */
class MissionManager {
  constructor(scene, audioEngine) {
    this.scene = scene;
    this.audioEngine = audioEngine;
    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.activeMission = null;
    this.score = 0;
    this.timer = 0;
    this.isCompleted = false;

    // Mission 2: Race Gates
    this.raceGates = [];
    this.currentGateIndex = 0;

    // Mission 3: Cargo Delivery
    this.cargoMesh = null;
    this.cargoAttached = false;
    this.deliveryTarget = new THREE.Vector3(280, 135, 250); // Helipad

    // Mission 4: Vehicle Pursuit
    this.pursuitTimeLocked = 0;
    this.targetPursuitCar = null;

    // Spark Particle System for Gate Passes
    this.initSparkPool();
    this.initRaceGates();
    this.initCargoDelivery();
  }

  initSparkPool() {
    this.maxSparks = 80;
    this.sparkPool = [];
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(this.maxSparks * 3);
    const col = new Float32Array(this.maxSparks * 3);

    for (let i = 0; i < this.maxSparks; i++) {
      this.sparkPool.push({
        pos: new THREE.Vector3(0, -999, 0),
        vel: new THREE.Vector3(),
        life: 0,
        color: new THREE.Color()
      });
    }

    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));

    this.sparkPoints = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        size: 0.5,
        vertexColors: true,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending
      })
    );
    this.group.add(this.sparkPoints);
  }

  triggerSparkBurst(pos, hexColor = 0x00ffcc) {
    const col = new THREE.Color(hexColor);
    let count = 0;
    for (const sp of this.sparkPool) {
      if (sp.life <= 0 && count < 25) {
        sp.pos.copy(pos);
        sp.vel.set(
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.2) * 12 + 3,
          (Math.random() - 0.5) * 14
        );
        sp.life = 1.0;
        sp.color = col;
        count++;
      }
    }
  }

  initRaceGates() {
    const gateConfigs = [
      { x: 0, y: 8, z: -80, color: 0x00ffcc },
      { x: -50, y: 15, z: -180, color: 0xff0077 },
      { x: -140, y: 25, z: -320, color: 0x00e5ff },
      { x: -280, y: 35, z: -350, color: 0xffaa00 }, // Skybridge gap
      { x: -180, y: 20, z: -500, color: 0x00ff88 }, // Tunnel entrance
      { x: 100, y: 25, z: -300, color: 0xff0055 },
      { x: 380, y: 45, z: -350, color: 0x00e5ff },
      { x: 0, y: 8, z: 0, color: 0x00ffcc } // Finish line
    ];

    gateConfigs.forEach((cfg, idx) => {
      const gGroup = new THREE.Group();
      gGroup.position.set(cfg.x, cfg.y, cfg.z);

      const torusGeo = new THREE.TorusGeometry(4.2, 0.35, 16, 32);
      const torusMat = new THREE.MeshStandardMaterial({
        color: cfg.color,
        emissive: cfg.color,
        emissiveIntensity: 1.8,
        roughness: 0.2
      });
      const ring = new THREE.Mesh(torusGeo, torusMat);
      gGroup.add(ring);

      const shield = new THREE.Mesh(
        new THREE.CircleGeometry(3.9, 24),
        new THREE.MeshBasicMaterial({
          color: cfg.color,
          transparent: true,
          opacity: 0.18,
          side: THREE.DoubleSide
        })
      );
      gGroup.add(shield);

      this.group.add(gGroup);
      this.raceGates.push({
        group: gGroup,
        position: new THREE.Vector3(cfg.x, cfg.y, cfg.z),
        radius: 4.2,
        index: idx
      });
    });
  }

  initCargoDelivery() {
    // Medical Supply Crate (Airport Hangar)
    const crateGeo = new THREE.BoxGeometry(0.8, 0.8, 0.8);
    const crateMat = new THREE.MeshStandardMaterial({ color: 0xff2244, roughness: 0.4 });
    this.cargoMesh = new THREE.Mesh(crateGeo, crateMat);
    this.cargoMesh.position.set(-160, 0.5, 0); // Airport pickup
    this.group.add(this.cargoMesh);
  }

  startMission(missionId, targetCar = null) {
    this.activeMission = missionId;
    this.score = 0;
    this.timer = 0;
    this.isCompleted = false;
    this.currentGateIndex = 0;
    this.cargoAttached = false;
    this.pursuitTimeLocked = 0;
    this.targetPursuitCar = targetCar;

    if (this.audioEngine) {
      this.audioEngine.speak(`Mission started: ${this.getMissionTitle(missionId)}`);
    }
  }

  getMissionTitle(id) {
    if (id === 1) return 'Aerial Inspection';
    if (id === 2) return 'Ring Sprint Racing';
    if (id === 3) return 'Emergency Cargo Delivery';
    if (id === 4) return 'Vehicle Pursuit';
    return 'Free Flight';
  }

  getActiveWaypoint(inspectionTargets = []) {
    if (!this.activeMission) return null;

    if (this.activeMission === 1) {
      const remaining = inspectionTargets.find(t => !t.inspected);
      return remaining ? remaining.position : null;
    } else if (this.activeMission === 2) {
      return this.raceGates[this.currentGateIndex] ? this.raceGates[this.currentGateIndex].position : null;
    } else if (this.activeMission === 3) {
      return this.cargoAttached ? this.deliveryTarget : this.cargoMesh.position;
    } else if (this.activeMission === 4) {
      return this.targetPursuitCar ? this.targetPursuitCar.mesh.position : null;
    }
    return null;
  }

  update(dronePos, inspectionTargets = [], dt = 0.016) {
    // 1. Update Spark Particle Physics
    if (this.sparkPoints) {
      const pAttr = this.sparkPoints.geometry.attributes.position;
      const cAttr = this.sparkPoints.geometry.attributes.color;

      for (let i = 0; i < this.sparkPool.length; i++) {
        const s = this.sparkPool[i];
        if (s.life > 0) {
          s.life -= dt;
          s.vel.y -= 9.81 * dt * 0.8;
          s.pos.addScaledVector(s.vel, dt);
          pAttr.setXYZ(i, s.pos.x, s.pos.y, s.pos.z);
          if (s.color) {
            cAttr.setXYZ(i, s.color.r * s.life, s.color.g * s.life, s.color.b * s.life);
          }
        } else {
          pAttr.setXYZ(i, 0, -999, 0);
        }
      }
      pAttr.needsUpdate = true;
      cAttr.needsUpdate = true;
    }

    if (!this.activeMission || this.isCompleted) return;

    this.timer += dt;

    // Mission 1: Aerial Inspection (Checks if user took photo near target)
    if (this.activeMission === 1) {
      const uninspected = inspectionTargets.filter(t => !t.inspected);
      if (uninspected.length === 0 && !this.isCompleted) {
        this.completeMission();
      }
    }

    // Mission 2: Neon Ring Sprint
    else if (this.activeMission === 2) {
      const targetGate = this.raceGates[this.currentGateIndex];
      if (targetGate) {
        const dist = dronePos.distanceTo(targetGate.position);
        if (dist < targetGate.radius) {
          this.triggerSparkBurst(targetGate.position, 0x00ffcc);
          if (this.audioEngine) this.audioEngine.playCheckpointSound();
          this.score += 250;
          this.currentGateIndex++;

          if (this.currentGateIndex >= this.raceGates.length) {
            this.completeMission();
          }
        }
      }
    }

    // Mission 3: Emergency Cargo Delivery
    else if (this.activeMission === 3) {
      if (!this.cargoAttached) {
        // Check pickup near airport cargo
        if (dronePos.distanceTo(this.cargoMesh.position) < 2.0) {
          this.cargoAttached = true;
          if (this.audioEngine) this.audioEngine.speak('Cargo attached. Fly to rooftop helipad.');
        }
      } else {
        // Cargo follows drone below belly
        this.cargoMesh.position.copy(dronePos).sub(new THREE.Vector3(0, 0.45, 0));

        // Check drop-off at helipad
        if (dronePos.distanceTo(this.deliveryTarget) < 4.0 && dronePos.y < this.deliveryTarget.y + 1.5) {
          this.cargoAttached = false;
          this.cargoMesh.position.copy(this.deliveryTarget);
          this.completeMission();
        }
      }
    }

    // Mission 4: Vehicle Pursuit
    else if (this.activeMission === 4 && this.targetPursuitCar) {
      const distToCar = dronePos.distanceTo(this.targetPursuitCar.mesh.position);
      if (distToCar < 45.0) {
        this.pursuitTimeLocked += dt;
        this.score = Math.round(this.pursuitTimeLocked * 50);
        if (this.pursuitTimeLocked >= 20.0) {
          this.completeMission();
        }
      }
    }
  }

  // Handle Photo Snap check for Mission 1
  onPhotoTaken(dronePos, inspectionTargets) {
    if (this.activeMission !== 1) return;
    inspectionTargets.forEach(target => {
      if (!target.inspected) {
        const dist = dronePos.distanceTo(target.position);
        if (dist < 40.0) {
          target.inspected = true;
          this.score += 350;
          this.triggerSparkBurst(target.position, 0xff0077);
          if (this.audioEngine) this.audioEngine.speak(`${target.name} photo captured.`);
        }
      }
    });
  }

  completeMission() {
    this.isCompleted = true;
    if (this.audioEngine) {
      this.audioEngine.announceMissionComplete();
    }
  }
}

// Global Export
window.MissionManager = MissionManager;
