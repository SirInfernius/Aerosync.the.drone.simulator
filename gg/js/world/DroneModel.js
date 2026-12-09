/**
 * DroneModel.js - High-Fidelity 3D DJI Quadcopter Mesh
 * Correct Orientation: Front/Nose is in -Z, Rear/Battery is in +Z.
 */
class DroneModel {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.props = [];
    this.gimbalMesh = null;
    this.dustParticles = null;
    this.dustPool = [];

    this.buildDrone();
    this.initGroundDust();
  }

  buildDrone() {
    // Carbon fiber procedural texture
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#12151b';
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = '#222834';
    for (let i = 0; i < 128; i += 16) {
      for (let j = 0; j < 128; j += 16) {
        if ((i / 16 + j / 16) % 2 === 0) {
          ctx.fillRect(i, j, 16, 8);
          ctx.fillRect(i + 8, j + 8, 8, 8);
        }
      }
    }
    const carbonTex = new THREE.CanvasTexture(canvas);
    carbonTex.wrapS = carbonTex.wrapT = THREE.RepeatWrapping;
    carbonTex.repeat.set(4, 4);

    const matCarbon = new THREE.MeshPhysicalMaterial({
      map: carbonTex,
      color: 0x48525f,
      roughness: 0.4,
      metalness: 0.35,
      clearcoat: 0.8
    });
    const matStandoff = new THREE.MeshStandardMaterial({ color: 0xd91438, metalness: 0.8, roughness: 0.2 });
    const matMotorBase = new THREE.MeshStandardMaterial({ color: 0x222222, metalness: 0.9, roughness: 0.3 });
    const matMotorBell = new THREE.MeshPhysicalMaterial({ color: 0x0088ff, metalness: 0.95, roughness: 0.1 });
    const matProp = new THREE.MeshPhysicalMaterial({ color: 0x00f2fe, transparent: true, opacity: 0.85, roughness: 0.15 });
    const matBattery = new THREE.MeshStandardMaterial({ color: 0x1f242d, roughness: 0.6 });
    const matLedGreen = new THREE.MeshBasicMaterial({ color: 0x00ff88 }); // Front LEDs
    const matLedRed = new THREE.MeshBasicMaterial({ color: 0xff0044 });   // Rear LEDs

    // 1. Carbon Frame Plates (Length along Z, Front is -Z, Rear is +Z)
    const bottomPlate = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.04, 1.4), matCarbon);
    this.group.add(bottomPlate);

    const topPlate = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.04, 1.1), matCarbon);
    topPlate.position.y = 0.32;
    this.group.add(topPlate);

    // Standoffs
    [
      { x: 0.26, z: 0.45 }, { x: -0.26, z: 0.45 },
      { x: 0.26, z: -0.45 }, { x: -0.26, z: -0.45 }
    ].forEach(p => {
      const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.28, 12), matStandoff);
      stand.position.set(p.x, 0.16, p.z);
      this.group.add(stand);
    });

    // 2. 4 Quadcopter Arms & Motors
    // Front motors at -Z, Rear motors at +Z
    const armPositions = [
      { x: 0.8, z: -0.8, dir: 1, isFront: true },   // Front-Right (Motor 0)
      { x: -0.8, z: -0.8, dir: -1, isFront: true }, // Front-Left (Motor 1)
      { x: -0.8, z: 0.8, dir: 1, isFront: false },  // Rear-Left (Motor 2)
      { x: 0.8, z: 0.8, dir: -1, isFront: false }   // Rear-Right (Motor 3)
    ];

    armPositions.forEach((pos) => {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.05, 0.16), matCarbon);
      arm.position.set(pos.x / 1.7, 0, pos.z / 1.7);
      arm.lookAt(0, 0, 0);
      this.group.add(arm);

      const mGroup = new THREE.Group();
      mGroup.position.set(pos.x, 0.02, pos.z);

      const mBase = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.04, 24), matMotorBase);
      const mBell = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.1, 24), matMotorBell);
      mBell.position.y = 0.09;
      mGroup.add(mBase, mBell);

      // Navigation LEDs: Green on FRONT (-Z), Red on REAR (+Z)
      const led = new THREE.Mesh(
        new THREE.SphereGeometry(0.045, 8, 8),
        pos.isFront ? matLedGreen : matLedRed
      );
      led.position.set(0, -0.04, 0);
      mGroup.add(led);

      this.group.add(mGroup);

      // 3-Blade Propeller
      const pGroup = new THREE.Group();
      pGroup.position.set(pos.x, 0.18, pos.z);

      const pHub = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.04, 24), matProp);
      pGroup.add(pHub);

      const bladeGeo = new THREE.BoxGeometry(0.95, 0.012, 0.16);
      bladeGeo.translate(0.48, 0, 0);

      for (let b = 0; b < 3; b++) {
        const blade = new THREE.Mesh(bladeGeo, matProp);
        blade.rotation.y = (b * Math.PI * 2) / 3;
        blade.rotation.x = 0.25 * pos.dir;
        pGroup.add(blade);
      }

      this.group.add(pGroup);
      this.props.push({ mesh: pGroup, dir: pos.dir });
    });

    // 3. Battery Pack (Placed in Rear +Z)
    const bat = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.24, 0.95), matBattery);
    bat.position.set(0, 0.46, 0.1);
    this.group.add(bat);

    // 4. 3-Axis Gimbal Camera Housing (Placed at Front NOSE at -Z = -0.65)
    this.gimbalMesh = new THREE.Group();
    this.gimbalMesh.position.set(0, 0.16, -0.65);

    const gimbalBase = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.12, 16), matCarbon);
    const camHousing = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.32), matCarbon);
    camHousing.position.z = -0.12; // Forward in -Z

    const camLens = new THREE.Mesh(
      new THREE.SphereGeometry(0.09, 24, 24),
      new THREE.MeshPhysicalMaterial({ color: 0x02060d, roughness: 0.0, metalness: 1.0, clearcoat: 1.0 })
    );
    camLens.position.z = -0.28; // Front lens facing -Z forward

    this.gimbalMesh.add(gimbalBase, camHousing, camLens);
    this.group.add(this.gimbalMesh);
  }

  initGroundDust() {
    this.maxDust = 50;
    this.dustPool = [];
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(this.maxDust * 3);

    for (let i = 0; i < this.maxDust; i++) {
      this.dustPool.push({
        pos: new THREE.Vector3(0, -999, 0),
        vel: new THREE.Vector3(),
        life: 0
      });
    }

    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.dustParticles = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        size: 0.45,
        color: 0x8fa090,
        transparent: true,
        opacity: 0.5,
        blending: THREE.NormalBlending
      })
    );
    this.scene.add(this.dustParticles);
  }

  update(dronePhysics, gimbalPitchDegrees, dt = 0.016) {
    // Synchronize Position & Pure Quaternion Rotation
    this.group.position.copy(dronePhysics.position);
    this.group.quaternion.copy(dronePhysics.quaternion);

    // Rotate Propellers
    for (let i = 0; i < this.props.length; i++) {
      if (this.props[i]) {
        this.props[i].mesh.rotation.y = dronePhysics.motorAngles[i];
      }
    }

    // Pitch Gimbal Camera on Nose
    if (this.gimbalMesh) {
      // 0 deg is straight forward (-Z), -90 deg tilts lens down (-Y)
      this.gimbalMesh.rotation.x = -(gimbalPitchDegrees * Math.PI) / 180;
    }

    // Ground Dust Wash
    if (dronePhysics.isArmed && dronePhysics.position.y < 3.5) {
      const pAttr = this.dustParticles.geometry.attributes.position;
      const intensity = (3.5 - dronePhysics.position.y) / 3.5;

      for (let i = 0; i < this.dustPool.length; i++) {
        const d = this.dustPool[i];
        if (d.life <= 0 && Math.random() < 0.25 * intensity) {
          const angle = Math.random() * Math.PI * 2;
          const dist = 0.6 + Math.random() * 1.5;
          d.pos.set(
            dronePhysics.position.x + Math.cos(angle) * dist,
            0.08,
            dronePhysics.position.z + Math.sin(angle) * dist
          );
          d.vel.set(Math.cos(angle) * 4 * intensity, 0.2, Math.sin(angle) * 4 * intensity);
          d.life = 0.6;
        }

        if (d.life > 0) {
          d.life -= dt;
          d.pos.addScaledVector(d.vel, dt);
          pAttr.setXYZ(i, d.pos.x, d.pos.y, d.pos.z);
        } else {
          pAttr.setXYZ(i, 0, -999, 0);
        }
      }
      pAttr.needsUpdate = true;
    }
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = DroneModel;
} else if (typeof window !== 'undefined') {
  window.DroneModel = DroneModel;
}
