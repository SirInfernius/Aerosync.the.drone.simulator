/**
 * TrafficEngine.js - Dynamic Moving Vehicles with Headlights, Pedestrians, and AI Target Pursuit
 */
class TrafficEngine {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.vehicles = [];
    this.pedestrians = [];
    this.targetVehicle = null; // AI Mission 4 Pursuit Target

    this.initTraffic();
    this.initPedestrians();
    this.initTargetCar();
  }

  initTraffic() {
    const carColors = [0xd32f2f, 0x1976d2, 0x388e3c, 0xfbc02d, 0x7b1fa2, 0xffffff, 0x212121];
    const roadX = [-400, -200, 200, 400, -600, 600];
    const roadZ = [-400, -200, 200, 400, -600, 600];

    // Create 45 autonomous traffic vehicles
    for (let i = 0; i < 45; i++) {
      const isNorthSouth = Math.random() > 0.5;
      const laneCoord = isNorthSouth 
        ? roadX[Math.floor(Math.random() * roadX.length)]
        : roadZ[Math.floor(Math.random() * roadZ.length)];
      
      const dir = Math.random() > 0.5 ? 1 : -1;
      const speed = 12 + Math.random() * 14; // m/s (45-95 km/h)
      const color = carColors[Math.floor(Math.random() * carColors.length)];

      const car = this.buildCarMesh(color);
      const startPos = (Math.random() - 0.5) * 2000;

      if (isNorthSouth) {
        car.position.set(laneCoord + (dir > 0 ? 6 : -6), 0.6, startPos);
        car.rotation.y = dir > 0 ? 0 : Math.PI;
      } else {
        car.position.set(startPos, 0.6, laneCoord + (dir > 0 ? 6 : -6));
        car.rotation.y = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
      }

      this.group.add(car);
      this.vehicles.push({
        mesh: car,
        isNorthSouth,
        laneCoord,
        dir,
        speed,
        distLimit: 1400
      });
    }
  }

  buildCarMesh(bodyColor) {
    const carGroup = new THREE.Group();

    // Main Chassis
    const bodyMat = new THREE.MeshStandardMaterial({ color: bodyColor, metalness: 0.6, roughness: 0.3 });
    const cabinMat = new THREE.MeshPhysicalMaterial({ color: 0x111827, roughness: 0.1, metalness: 0.9, clearcoat: 1.0 });
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.8 });
    const headLightMat = new THREE.MeshBasicMaterial({ color: 0xfffbe8 });
    const tailLightMat = new THREE.MeshBasicMaterial({ color: 0xff0022 });

    const body = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.9, 5.0), bodyMat);
    body.position.y = 0.5;
    body.castShadow = true;
    carGroup.add(body);

    const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.8, 2.6), cabinMat);
    cabin.position.set(0, 1.25, -0.3);
    cabin.castShadow = true;
    carGroup.add(cabin);

    // Wheels
    const wheelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.35, 16);
    wheelGeo.rotateZ(Math.PI / 2);
    [
      { x: -1.2, z: 1.5 }, { x: 1.2, z: 1.5 },
      { x: -1.2, z: -1.5 }, { x: 1.2, z: -1.5 }
    ].forEach(wPos => {
      const w = new THREE.Mesh(wheelGeo, wheelMat);
      w.position.set(wPos.x, 0.42, wPos.z);
      carGroup.add(w);
    });

    // Headlights (Z+ is front)
    [-0.8, 0.8].forEach(hx => {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.25, 0.1), headLightMat);
      hl.position.set(hx, 0.65, 2.5);
      carGroup.add(hl);
    });

    // Taillights (Z- is rear)
    [-0.8, 0.8].forEach(tx => {
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.25, 0.1), tailLightMat);
      tl.position.set(tx, 0.65, -2.5);
      carGroup.add(tl);
    });

    return carGroup;
  }

  initTargetCar() {
    // Pursuit Mission AI Target Car (High-visibility neon yellow sports car)
    const targetGroup = this.buildCarMesh(0x00ff88);
    
    // Add flashing roof strobe for mission target visibility
    const strobe = new THREE.Mesh(
      new THREE.SphereGeometry(0.3, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0x00ffff })
    );
    strobe.position.set(0, 1.8, 0);
    targetGroup.add(strobe);

    targetGroup.position.set(-200, 0.6, -300);
    this.group.add(targetGroup);

    this.targetVehicle = {
      mesh: targetGroup,
      strobe,
      speed: 16.0, // ~58 km/h
      pathIndex: 0,
      waypoints: [
        new THREE.Vector3(-200, 0.6, -300),
        new THREE.Vector3(-200, 0.6, 300),
        new THREE.Vector3(200, 0.6, 300),
        new THREE.Vector3(200, 0.6, -300),
        new THREE.Vector3(400, 0.6, -300),
        new THREE.Vector3(400, 0.6, 400),
        new THREE.Vector3(-400, 0.6, 400),
        new THREE.Vector3(-400, 0.6, -300)
      ]
    };
  }

  initPedestrians() {
    const pedMat = new THREE.MeshStandardMaterial({ color: 0x3b82f6, roughness: 0.8 });
    const headMat = new THREE.MeshStandardMaterial({ color: 0xffdbac, roughness: 0.6 });

    for (let i = 0; i < 30; i++) {
      const pedGroup = new THREE.Group();
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.3, 1.1, 8), pedMat);
      body.position.y = 0.9;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), headMat);
      head.position.y = 1.6;

      pedGroup.add(body, head);
      
      const px = -350 + (Math.random() - 0.5) * 600;
      const pz = -350 + (Math.random() - 0.5) * 600;
      pedGroup.position.set(px, 0, pz);

      this.group.add(pedGroup);
      this.pedestrians.push({
        mesh: pedGroup,
        speed: 1.2 + Math.random() * 0.8,
        dir: Math.random() * Math.PI * 2
      });
    }
  }

  update(dt = 0.016, time = 0) {
    // 1. Update Autonomous Traffic Flow
    this.vehicles.forEach(v => {
      if (v.isNorthSouth) {
        v.mesh.position.z += v.speed * v.dir * dt;
        if (Math.abs(v.mesh.position.z) > v.distLimit) {
          v.mesh.position.z = -v.dir * v.distLimit;
        }
      } else {
        v.mesh.position.x += v.speed * v.dir * dt;
        if (Math.abs(v.mesh.position.x) > v.distLimit) {
          v.mesh.position.x = -v.dir * v.distLimit;
        }
      }
    });

    // 2. Update AI Mission Pursuit Target Vehicle
    if (this.targetVehicle) {
      const tv = this.targetVehicle;
      const currentTarget = tv.waypoints[tv.pathIndex];
      const toTarget = new THREE.Vector3().subVectors(currentTarget, tv.mesh.position);
      const dist = toTarget.length();

      if (dist < 5.0) {
        tv.pathIndex = (tv.pathIndex + 1) % tv.waypoints.length;
      } else {
        toTarget.normalize();
        tv.mesh.position.addScaledVector(toTarget, tv.speed * dt);
        
        // Smoothly rotate car facing travel direction
        const targetRotY = Math.atan2(toTarget.x, toTarget.z);
        tv.mesh.rotation.y = targetRotY;
      }

      // Flash target roof strobe
      if (tv.strobe) {
        tv.strobe.visible = Math.sin(time * 0.012) > 0;
      }
    }

    // 3. Update Pedestrians
    this.pedestrians.forEach(p => {
      p.mesh.position.x += Math.sin(p.dir) * p.speed * dt;
      p.mesh.position.z += Math.cos(p.dir) * p.speed * dt;
      if (Math.random() < 0.005) {
        p.dir += (Math.random() - 0.5) * Math.PI;
      }
    });
  }
}

// Global Export
window.TrafficEngine = TrafficEngine;
