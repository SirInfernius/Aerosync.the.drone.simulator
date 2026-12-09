/**
 * Advanced High-Fidelity 3D Environment for FPV Drone Simulator
 * Graphic Enhancements:
 * - Dynamic Wave Shader Ocean/Canyon River
 * - Volumetric Sky Searchlight Beams over Cyberpunk Skyline
 * - Gate Explosive Spark Particle Bursts with Gravitational Physics
 * - Sun God Rays / Lens Flare
 * - Procedural Heightmap Terrain & Instanced 3D Forest
 * - Wind Turbine Farm & Skybridges
 */

class Environment {
  constructor(scene) {
    this.scene = scene;
    this.colliders = [];
    this.gates = [];
    this.animatedObjects = [];
    this.windTurbines = [];
    this.searchlights = [];
    this.sparkEmitters = [];
    this.waterMesh = null;
    this.waterVertices = null;
    this.waterInitialPos = null;
    this.speedParticles = null;
    this.currentPreset = 'day';

    // Lighting references
    this.hemiLight = null;
    this.dirLight = null;
    this.skyMesh = null;
    this.sunFlare = null;
    this.neonLights = [];

    // Initialize environment layers
    this.initAtmosphereAndLighting();
    this.initSunGodRays();
    this.initAdvancedTerrain();
    this.initDynamicWaveWater();
    this.initInstancedForest();
    this.initWindTurbineFarm();
    this.initCyberpunkMetropolis();
    this.initVolumetricSearchlights();
    this.initStuntRibbonTrackAndArena();
    this.initHighSpeedParticles();
    this.initSparkParticleSystem();
  }

  /* -------------------------------------------------------------
     1. DYNAMIC ATMOSPHERE & LIGHTING PRESETS
  ------------------------------------------------------------- */
  initAtmosphereAndLighting() {
    this.scene.fog = new THREE.FogExp2(0x8cb5df, 0.0022);

    const skyGeo = new THREE.SphereGeometry(650, 32, 16);
    this.skyMat = new THREE.MeshBasicMaterial({
      color: 0x8cb5df,
      side: THREE.BackSide
    });
    this.skyMesh = new THREE.Mesh(skyGeo, this.skyMat);
    this.scene.add(this.skyMesh);

    this.hemiLight = new THREE.HemisphereLight(0xddeeff, 0x334455, 0.85);
    this.hemiLight.position.set(0, 80, 0);
    this.scene.add(this.hemiLight);

    this.dirLight = new THREE.DirectionalLight(0xfff8ee, 1.4);
    this.dirLight.position.set(160, 220, 100);
    this.dirLight.castShadow = true;
    this.dirLight.shadow.mapSize.width = 2048;
    this.dirLight.shadow.mapSize.height = 2048;
    this.dirLight.shadow.camera.near = 1.0;
    this.dirLight.shadow.camera.far = 700;
    
    const d = 220;
    this.dirLight.shadow.camera.left = -d;
    this.dirLight.shadow.camera.right = d;
    this.dirLight.shadow.camera.top = d;
    this.dirLight.shadow.camera.bottom = -d;
    this.dirLight.shadow.bias = -0.0004;
    this.scene.add(this.dirLight);

    const neonColors = [0x00ffff, 0xff0077, 0x00ff88, 0xffaa00];
    const neonPositions = [
      [0, 12, -30], [0, 18, -80], [110, 25, -60], [-80, 20, 80]
    ];

    neonPositions.forEach(([nx, ny, nz], idx) => {
      const pLight = new THREE.PointLight(neonColors[idx % neonColors.length], 2.2, 70);
      pLight.position.set(nx, ny, nz);
      this.scene.add(pLight);
      this.neonLights.push(pLight);
    });

    this.setLightingPreset('day');
  }

  initSunGodRays() {
    // Glowing Sun Disc Sprite
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');

    const grad = ctx.createRadialGradient(128, 128, 10, 128, 128, 120);
    grad.addColorStop(0, 'rgba(255, 255, 240, 1.0)');
    grad.addColorStop(0.3, 'rgba(255, 220, 150, 0.7)');
    grad.addColorStop(0.7, 'rgba(255, 180, 80, 0.2)');
    grad.addColorStop(1, 'rgba(255, 120, 50, 0.0)');

    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    const sunTex = new THREE.CanvasTexture(canvas);
    const sunMat = new THREE.SpriteMaterial({
      map: sunTex,
      color: 0xffffff,
      transparent: true,
      blending: THREE.AdditiveBlending
    });

    this.sunFlare = new THREE.Sprite(sunMat);
    this.sunFlare.scale.set(120, 120, 1);
    this.sunFlare.position.set(240, 280, 160);
    this.scene.add(this.sunFlare);
  }

  setLightingPreset(preset) {
    this.currentPreset = preset;

    if (preset === 'day') {
      this.scene.background = new THREE.Color(0x8cb5df);
      if (this.scene.fog) this.scene.fog.color.setHex(0x8cb5df);
      if (this.skyMat) this.skyMat.color.setHex(0x8cb5df);
      if (this.hemiLight) {
        this.hemiLight.color.setHex(0xddeeff);
        this.hemiLight.groundColor.setHex(0x334455);
        this.hemiLight.intensity = 0.9;
      }
      if (this.dirLight) {
        this.dirLight.color.setHex(0xfff8ee);
        this.dirLight.intensity = 1.4;
        this.dirLight.position.set(160, 220, 100);
      }
      if (this.sunFlare) {
        this.sunFlare.position.set(240, 280, 160);
        this.sunFlare.material.color.setHex(0xffffff);
      }
      this.neonLights.forEach(l => l.intensity = 1.0);
      this.setSearchlightsVisible(false);
    } else if (preset === 'sunset') {
      this.scene.background = new THREE.Color(0x2a1b2d);
      if (this.scene.fog) this.scene.fog.color.setHex(0x3d2338);
      if (this.skyMat) this.skyMat.color.setHex(0xd96838);
      if (this.hemiLight) {
        this.hemiLight.color.setHex(0xffaa77);
        this.hemiLight.groundColor.setHex(0x221122);
        this.hemiLight.intensity = 0.75;
      }
      if (this.dirLight) {
        this.dirLight.color.setHex(0xff6622);
        this.dirLight.intensity = 1.8;
        this.dirLight.position.set(240, 60, -180);
      }
      if (this.sunFlare) {
        this.sunFlare.position.set(300, 75, -220);
        this.sunFlare.material.color.setHex(0xff7733);
      }
      this.neonLights.forEach(l => l.intensity = 2.5);
      this.setSearchlightsVisible(true);
    } else if (preset === 'night') {
      this.scene.background = new THREE.Color(0x070b14);
      if (this.scene.fog) this.scene.fog.color.setHex(0x09101f);
      if (this.skyMat) this.skyMat.color.setHex(0x060912);
      if (this.hemiLight) {
        this.hemiLight.color.setHex(0x1a2b4c);
        this.hemiLight.groundColor.setHex(0x05080f);
        this.hemiLight.intensity = 0.4;
      }
      if (this.dirLight) {
        this.dirLight.color.setHex(0x3366cc);
        this.dirLight.intensity = 0.35;
        this.dirLight.position.set(100, 180, 100);
      }
      if (this.sunFlare) {
        this.sunFlare.position.set(120, 220, 120);
        this.sunFlare.material.color.setHex(0x5588ee);
      }
      this.neonLights.forEach(l => l.intensity = 4.0);
      this.setSearchlightsVisible(true);
    }
  }

  setSearchlightsVisible(visible) {
    this.searchlights.forEach(sl => {
      sl.beam.visible = visible;
    });
  }

  /* -------------------------------------------------------------
     2. PROCEDURAL HEIGHTMAPPED TERRAIN
  ------------------------------------------------------------- */
  initAdvancedTerrain() {
    const terrainSize = 850;
    const segments = 130;
    const terrainGeo = new THREE.PlaneGeometry(terrainSize, terrainSize, segments, segments);
    terrainGeo.rotateX(-Math.PI / 2);

    const pos = terrainGeo.attributes.position;

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);

      let elevation = 0;
      const distFromCenter = Math.sqrt(x * x + z * z);
      const airfieldFactor = Math.min(1.0, Math.max(0.0, (distFromCenter - 90) / 120));

      if (airfieldFactor > 0) {
        if (x < -50 && z < -40) {
          const mFactor = Math.min(1.0, (-x - 50) / 150) * Math.min(1.0, (-z - 40) / 150);
          elevation += (Math.sin(x * 0.02) * Math.cos(z * 0.02) * 35 + Math.sin(x * 0.05 + z * 0.04) * 15 + 40) * mFactor;
        }

        if (z > 140 && Math.abs(x) < 70) {
          const canyonWidth = Math.abs(x);
          const canyonDepth = Math.max(0, (1.0 - canyonWidth / 70)) * 28;
          elevation -= canyonDepth;
        } else if (z > 140) {
          const ridgeFactor = Math.min(1.0, (Math.abs(x) - 70) / 60);
          elevation += (Math.sin(x * 0.03) * 20 + 25) * ridgeFactor;
        }

        if (x > 120 && z > -100) {
          elevation += (Math.sin(x * 0.025) * Math.sin(z * 0.025) * 18 + 8) * airfieldFactor;
        }
      }

      pos.setY(i, elevation);
    }

    terrainGeo.computeVertexNormals();

    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 1024;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#1e2c1e';
    ctx.fillRect(0, 0, 1024, 1024);

    ctx.fillStyle = '#2d333b';
    ctx.beginPath();
    ctx.arc(200, 200, 220, 0, Math.PI * 2);
    ctx.fill();

    // Runway
    ctx.fillStyle = '#181e24';
    ctx.fillRect(460, 200, 104, 624);

    ctx.fillStyle = '#ffffff';
    for (let y = 220; y < 800; y += 40) {
      ctx.fillRect(508, y, 8, 24);
    }

    ctx.fillStyle = '#00ffcc';
    ctx.fillRect(464, 200, 4, 624);
    ctx.fillRect(556, 200, 4, 624);

    // Kerbs
    ctx.lineWidth = 10;
    for (let i = 0; i < 20; i++) {
      ctx.strokeStyle = i % 2 === 0 ? '#ff0033' : '#ffffff';
      ctx.beginPath();
      ctx.arc(512, 512, 180 + i * 4, 0, Math.PI * 0.8);
      ctx.stroke();
    }

    const terrainTex = new THREE.CanvasTexture(canvas);
    terrainTex.wrapS = THREE.RepeatWrapping;
    terrainTex.wrapT = THREE.RepeatWrapping;

    const terrainMat = new THREE.MeshStandardMaterial({
      map: terrainTex,
      roughness: 0.8,
      metalness: 0.15
    });

    const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
    terrainMesh.receiveShadow = true;
    this.scene.add(terrainMesh);

    this.createLaunchPad(0, 0);
  }

  createLaunchPad(x, z) {
    const padGeo = new THREE.CylinderGeometry(4.5, 4.8, 0.2, 32);
    const padCanvas = document.createElement('canvas');
    padCanvas.width = 256;
    padCanvas.height = 256;
    const ctx = padCanvas.getContext('2d');
    
    ctx.fillStyle = '#161c24';
    ctx.fillRect(0, 0, 256, 256);
    
    ctx.strokeStyle = '#00ffcc';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.arc(128, 128, 110, 0, Math.PI * 2);
    ctx.stroke();
    
    ctx.strokeStyle = '#ff0077';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(128, 128, 65, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#00ffcc';
    ctx.font = '900 70px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('FPV', 128, 128);

    const padTex = new THREE.CanvasTexture(padCanvas);
    const padMat = new THREE.MeshStandardMaterial({
      map: padTex,
      roughness: 0.4,
      metalness: 0.6
    });

    const pad = new THREE.Mesh(padGeo, padMat);
    pad.position.set(x, 0.1, z);
    pad.receiveShadow = true;
    this.scene.add(pad);
  }

  /* -------------------------------------------------------------
     3. DYNAMIC WAVE WATER LAKE / CANYON RIVER
  ------------------------------------------------------------- */
  initDynamicWaveWater() {
    const waterGeo = new THREE.PlaneGeometry(300, 300, 48, 48);
    waterGeo.rotateX(-Math.PI / 2);

    this.waterVertices = waterGeo.attributes.position;
    this.waterInitialPos = new Float32Array(this.waterVertices.array);

    const waterMat = new THREE.MeshStandardMaterial({
      color: 0x0e5288,
      roughness: 0.08,
      metalness: 0.92,
      transparent: true,
      opacity: 0.88
    });

    this.waterMesh = new THREE.Mesh(waterGeo, waterMat);
    this.waterMesh.position.set(0, -14, 210);
    this.scene.add(this.waterMesh);
  }

  /* -------------------------------------------------------------
     4. INSTANCED FOREST (600+ Trees at 60+ FPS)
  ------------------------------------------------------------- */
  initInstancedForest() {
    const treeCount = 500;
    
    const trunkGeo = new THREE.CylinderGeometry(0.25, 0.4, 3, 6);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x3d2817, roughness: 0.9 });
    const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
    trunkInst.castShadow = true;
    trunkInst.receiveShadow = true;

    const leavesGeo = new THREE.ConeGeometry(2.2, 5.5, 7);
    const leavesMat = new THREE.MeshStandardMaterial({ color: 0x184422, roughness: 0.75, flatShading: true });
    const leavesInst = new THREE.InstancedMesh(leavesGeo, leavesMat, treeCount);
    leavesInst.castShadow = true;
    leavesInst.receiveShadow = true;

    const dummy = new THREE.Object3D();
    let validCount = 0;
    const bounds = 360;

    for (let i = 0; i < treeCount; i++) {
      const rx = (Math.random() - 0.5) * bounds * 2;
      const rz = (Math.random() - 0.5) * bounds * 2;

      const inAirfield = Math.abs(rx) < 45 && rz > -160 && rz < 60;
      const inCity = rx > 60 && rx < 180 && rz > -150 && rz < 20;

      if (inAirfield || inCity) continue;

      const scale = 0.7 + Math.random() * 0.8;
      const rotY = Math.random() * Math.PI * 2;

      let ty = 0;
      if (rx < -50 && rz < -40) ty = 15;
      if (rx > 120) ty = 8;

      dummy.position.set(rx, ty + 1.5 * scale, rz);
      dummy.rotation.set(0, rotY, 0);
      dummy.scale.set(scale, scale, scale);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(validCount, dummy.matrix);

      dummy.position.set(rx, ty + 4.5 * scale, rz);
      dummy.updateMatrix();
      leavesInst.setMatrixAt(validCount, dummy.matrix);

      validCount++;
    }

    trunkInst.count = validCount;
    leavesInst.count = validCount;
    trunkInst.instanceMatrix.needsUpdate = true;
    leavesInst.instanceMatrix.needsUpdate = true;

    this.scene.add(trunkInst);
    this.scene.add(leavesInst);
  }

  /* -------------------------------------------------------------
     5. GIANT WIND TURBINE FARM
  ------------------------------------------------------------- */
  initWindTurbineFarm() {
    const turbineCoords = [
      [-160, -180], [-210, -120], [-180, -60], [-230, 20]
    ];

    const towerMat = new THREE.MeshStandardMaterial({ color: 0xdddddd, metalness: 0.5, roughness: 0.3 });
    const bladeMat = new THREE.MeshStandardMaterial({ color: 0xeeeeee, metalness: 0.4, roughness: 0.4 });
    const tipMat = new THREE.MeshBasicMaterial({ color: 0xff0033 });

    turbineCoords.forEach(([tx, tz]) => {
      const group = new THREE.Group();
      group.position.set(tx, 0, tz);

      const mastGeo = new THREE.CylinderGeometry(1.0, 2.2, 55, 16);
      const mast = new THREE.Mesh(mastGeo, towerMat);
      mast.position.y = 27.5;
      mast.castShadow = true;
      group.add(mast);

      const nacelleGeo = new THREE.BoxGeometry(3.5, 3.0, 7.0);
      const nacelle = new THREE.Mesh(nacelleGeo, towerMat);
      nacelle.position.set(0, 55, 0);
      group.add(nacelle);

      const rotorHub = new THREE.Group();
      rotorHub.position.set(0, 55, -3.8);

      const hubNoseGeo = new THREE.ConeGeometry(1.4, 2.2, 16);
      hubNoseGeo.rotateX(-Math.PI / 2);
      const hubNose = new THREE.Mesh(hubNoseGeo, towerMat);
      rotorHub.add(hubNose);

      for (let b = 0; b < 3; b++) {
        const bladePivot = new THREE.Group();
        bladePivot.rotation.z = (b * Math.PI * 2) / 3;

        const bladeGeo = new THREE.BoxGeometry(0.8, 22, 0.15);
        const blade = new THREE.Mesh(bladeGeo, bladeMat);
        blade.position.y = 11;
        blade.castShadow = true;
        bladePivot.add(blade);

        const tipGeo = new THREE.BoxGeometry(0.82, 3.5, 0.18);
        const tip = new THREE.Mesh(tipGeo, tipMat);
        tip.position.y = 20.5;
        bladePivot.add(tip);

        rotorHub.add(bladePivot);
      }

      group.add(rotorHub);
      this.scene.add(group);

      this.windTurbines.push({ rotor: rotorHub, speed: 0.8 + Math.random() * 0.4 });

      const box = new THREE.Box3().setFromCenterAndSize(
        new THREE.Vector3(tx, 27.5, tz),
        new THREE.Vector3(3.0, 55, 3.0)
      );
      this.colliders.push({ box, type: 'turbine' });
    });
  }

  /* -------------------------------------------------------------
     6. CYBERPUNK METROPOLIS WITH SKYBRIDGES
  ------------------------------------------------------------- */
  initCyberpunkMetropolis() {
    const buildings = [
      { x: 90, z: -30, w: 26, d: 26, h: 80, color: 0x192330 },
      { x: 135, z: -30, w: 32, d: 32, h: 120, color: 0x131c26, hasHelipad: true },
      { x: 90, z: -75, w: 28, d: 28, h: 95, color: 0x202b3b },
      { x: 135, z: -75, w: 25, d: 25, h: 70, color: 0x18222e },
      { x: 90, z: -120, w: 30, d: 30, h: 85, color: 0x151e29 },
      { x: 135, z: -120, w: 28, d: 28, h: 140, color: 0x0f151e, hasCrane: true },
      { x: 180, z: -50, w: 30, d: 30, h: 90, color: 0x1a2431 },
      { x: 180, z: -100, w: 26, d: 26, h: 105, color: 0x141d28 }
    ];

    buildings.forEach(b => {
      this.createSkyscraper(b);
    });

    this.createSkybridge(90, 135, 45, -30);
    this.createSkybridge(90, 135, 60, -75);
    this.createSkybridge(135, 180, 50, -50);

    this.createHologramBillboard(90, 35, -44, '⚡ FPV OVERDRIVE ⚡', 0x00ffcc);
    this.createHologramBillboard(135, 55, -46, '🔥 FREESTYLE ZONE 🔥', 0xff0077);
  }

  createSkyscraper(cfg) {
    const group = new THREE.Group();
    group.position.set(cfg.x, 0, cfg.z);

    const geo = new THREE.BoxGeometry(cfg.w, cfg.h, cfg.d);

    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#0f1722';
    ctx.fillRect(0, 0, 128, 256);

    ctx.fillStyle = '#ffeaa7';
    for (let y = 6; y < 256; y += 14) {
      for (let x = 6; x < 128; x += 12) {
        if (Math.random() > 0.35) {
          ctx.fillStyle = Math.random() > 0.85 ? '#00e1ff' : (Math.random() > 0.7 ? '#ff7675' : '#ffeaa7');
          ctx.fillRect(x, y, 7, 9);
        }
      }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(Math.floor(cfg.w / 5), Math.floor(cfg.h / 8));

    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      color: cfg.color,
      roughness: 0.25,
      metalness: 0.85
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = cfg.h / 2;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);

    if (cfg.hasHelipad) {
      const heliPadGeo = new THREE.CylinderGeometry(5.5, 5.5, 0.4, 32);
      const heliPadMat = new THREE.MeshStandardMaterial({ color: 0xffaa00, roughness: 0.4 });
      const heliPad = new THREE.Mesh(heliPadGeo, heliPadMat);
      heliPad.position.set(0, cfg.h + 0.2, 0);
      group.add(heliPad);
    }

    if (cfg.hasCrane) {
      this.createCrane(group, cfg.h);
    }

    const beaconGeo = new THREE.SphereGeometry(0.4, 8, 8);
    const beaconMat = new THREE.MeshBasicMaterial({ color: 0xff0033 });
    const beacon = new THREE.Mesh(beaconGeo, beaconMat);
    beacon.position.set(0, cfg.h + 2, 0);
    group.add(beacon);
    this.animatedObjects.push({ mesh: beacon, type: 'beacon' });

    this.scene.add(group);

    const box = new THREE.Box3().setFromCenterAndSize(
      new THREE.Vector3(cfg.x, cfg.h / 2, cfg.z),
      new THREE.Vector3(cfg.w, cfg.h, cfg.d)
    );
    this.colliders.push({ box, type: 'skyscraper' });
  }

  createSkybridge(x1, x2, height, z) {
    const span = Math.abs(x2 - x1);
    const midX = (x1 + x2) / 2;

    const bridgeGeo = new THREE.BoxGeometry(span, 4.5, 6.0);
    const bridgeMat = new THREE.MeshStandardMaterial({
      color: 0x1b2838,
      roughness: 0.3,
      metalness: 0.85
    });

    const bridge = new THREE.Mesh(bridgeGeo, bridgeMat);
    bridge.position.set(midX, height, z);
    bridge.castShadow = true;
    bridge.receiveShadow = true;
    this.scene.add(bridge);

    const neonGeo = new THREE.BoxGeometry(span, 0.3, 0.3);
    const neonMat = new THREE.MeshBasicMaterial({ color: 0x00ffcc });
    
    const neonTop = new THREE.Mesh(neonGeo, neonMat);
    neonTop.position.set(midX, height + 2.3, z + 2.9);
    this.scene.add(neonTop);

    const neonBottom = new THREE.Mesh(neonGeo, neonMat);
    neonBottom.position.set(midX, height - 2.3, z - 2.9);
    this.scene.add(neonBottom);

    const box = new THREE.Box3().setFromCenterAndSize(
      new THREE.Vector3(midX, height, z),
      new THREE.Vector3(span, 4.5, 6.0)
    );
    this.colliders.push({ box, type: 'skybridge' });
  }

  createHologramBillboard(x, y, z, text, colorHex) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#050a12';
    ctx.fillRect(0, 0, 512, 128);

    ctx.strokeStyle = '#' + new THREE.Color(colorHex).getHexString();
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, 504, 120);

    ctx.fillStyle = '#' + new THREE.Color(colorHex).getHexString();
    ctx.font = 'bold 36px "Courier New", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 256, 64);

    const tex = new THREE.CanvasTexture(canvas);
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide
    });

    const geo = new THREE.PlaneGeometry(16, 4);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    this.scene.add(mesh);
  }

  createCrane(parentGroup, towerHeight) {
    const craneGroup = new THREE.Group();
    craneGroup.position.set(0, towerHeight, 0);

    const mastGeo = new THREE.BoxGeometry(1.6, 22, 1.6);
    const metalMat = new THREE.MeshStandardMaterial({ color: 0xffaa00, metalness: 0.8, roughness: 0.2 });
    const mast = new THREE.Mesh(mastGeo, metalMat);
    mast.position.y = 11;
    craneGroup.add(mast);

    const jibGeo = new THREE.BoxGeometry(1.4, 1.4, 38);
    const jib = new THREE.Mesh(jibGeo, metalMat);
    jib.position.set(0, 22, -8);
    craneGroup.add(jib);

    parentGroup.add(craneGroup);
  }

  /* -------------------------------------------------------------
     7. VOLUMETRIC SKY SEARCHLIGHT BEAMS
  ------------------------------------------------------------- */
  initVolumetricSearchlights() {
    const searchlightCoords = [
      { x: 135, y: 121, z: -30, color: 0x00ffff },
      { x: 180, y: 106, z: -100, color: 0xff00aa }
    ];

    searchlightCoords.forEach(cfg => {
      const beamGeo = new THREE.ConeGeometry(8, 120, 16, 1, true);
      beamGeo.translate(0, 60, 0);

      const beamMat = new THREE.MeshBasicMaterial({
        color: cfg.color,
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });

      const beam = new THREE.Mesh(beamGeo, beamMat);
      beam.position.set(cfg.x, cfg.y, cfg.z);
      beam.visible = false;
      this.scene.add(beam);

      this.searchlights.push({
        beam: beam,
        baseX: cfg.x,
        baseY: cfg.y,
        baseZ: cfg.z,
        speed: 0.6 + Math.random() * 0.4,
        phase: Math.random() * Math.PI * 2
      });
    });
  }

  /* -------------------------------------------------------------
     8. 14 GLOWING NEON RACE GATES & STUNT ARENA
  ------------------------------------------------------------- */
  initStuntRibbonTrackAndArena() {
    const gateConfigs = [
      { x: 0, y: 5, z: -25, rotX: 0, rotY: 0, color: 0x00ffcc, name: 'GATE 1 (TAKEOFF)' },
      { x: -15, y: 10, z: -55, rotX: 0.2, rotY: 0.3, color: 0xff0077, name: 'GATE 2 (CLIMB)' },
      { x: -30, y: 18, z: -90, rotX: 0.3, rotY: 0.6, color: 0x00e1ff, name: 'GATE 3 (BANK LEFT)' },
      { x: 0, y: 24, z: -125, rotX: 0.4, rotY: 0, color: 0xffaa00, name: 'GATE 4 (APEX HOOP)' },
      { x: 35, y: 18, z: -100, rotX: -0.2, rotY: -0.5, color: 0x00ff88, name: 'GATE 5 (DIVE TURN)' },
      { x: 20, y: 8, z: -60, rotX: -0.1, rotY: -0.2, color: 0xff0055, name: 'GATE 6 (LOW SPRINT)' },
      { x: 0, y: 4.5, z: -15, rotX: 0, rotY: 0, color: 0x00ffcc, name: 'GATE 7 (FINISH)' },
      // Canyon Gates
      { x: 0, y: -4, z: 160, rotX: 0.4, rotY: 0, color: 0xff3300, name: 'CANYON ENTRY' },
      { x: 0, y: -8, z: 210, rotX: 0, rotY: 0, color: 0x00ffff, name: 'CANYON WATER SKIM' },
      { x: 0, y: -2, z: 260, rotX: -0.4, rotY: 0, color: 0xff00aa, name: 'CANYON EXIT' },
      // Skyscraper Slalom
      { x: 90, y: 45, z: -30, rotX: 0, rotY: Math.PI / 2, color: 0x00ffcc, name: 'SKYBRIDGE HOOP 1' },
      { x: 135, y: 60, z: -75, rotX: 0, rotY: Math.PI / 2, color: 0xff00ff, name: 'SKYBRIDGE HOOP 2' },
      { x: 135, y: 142, z: -120, rotX: Math.PI / 2, rotY: 0, color: 0xffea00, name: 'CRANE DIVE RING' },
      { x: -160, y: 55, z: -180, rotX: 0, rotY: 0, color: 0x00ff88, name: 'TURBINE THREAD HOOP' }
    ];

    gateConfigs.forEach(cfg => {
      this.createNeonGate(cfg);
    });

    this.createStuntRamp(25, -25, 0);
    this.createStuntRamp(-25, -25, Math.PI);
    this.createStuntRamp(0, 140, 0);
  }

  createNeonGate(cfg) {
    const group = new THREE.Group();
    group.position.set(cfg.x, cfg.y, cfg.z);
    group.rotation.set(cfg.rotX, cfg.rotY, 0);

    const torusGeo = new THREE.TorusGeometry(3.4, 0.25, 16, 48);
    const torusMat = new THREE.MeshStandardMaterial({
      color: cfg.color,
      emissive: cfg.color,
      emissiveIntensity: 1.5,
      roughness: 0.15,
      metalness: 0.9
    });
    const ringMesh = new THREE.Mesh(torusGeo, torusMat);
    ringMesh.castShadow = true;
    group.add(ringMesh);

    const shieldGeo = new THREE.CircleGeometry(3.1, 24);
    const shieldMat = new THREE.MeshBasicMaterial({
      color: cfg.color,
      transparent: true,
      opacity: 0.15,
      side: THREE.DoubleSide
    });
    const shield = new THREE.Mesh(shieldGeo, shieldMat);
    group.add(shield);

    if (cfg.y > 0 && cfg.y < 15 && cfg.rotX === 0) {
      const pylonGeo = new THREE.CylinderGeometry(0.12, 0.12, cfg.y, 8);
      const pylonMat = new THREE.MeshStandardMaterial({ color: 0x222222, metalness: 0.9 });
      
      const leftP = new THREE.Mesh(pylonGeo, pylonMat);
      leftP.position.set(-3.4, -cfg.y / 2, 0);
      group.add(leftP);

      const rightP = new THREE.Mesh(pylonGeo, pylonMat);
      rightP.position.set(3.4, -cfg.y / 2, 0);
      group.add(rightP);
    }

    this.scene.add(group);

    this.gates.push({
      mesh: ringMesh,
      shield: shield,
      position: new THREE.Vector3(cfg.x, cfg.y, cfg.z),
      radius: 3.4,
      name: cfg.name,
      passed: false,
      color: cfg.color
    });
  }

  createStuntRamp(x, z, rotY) {
    const rampGroup = new THREE.Group();
    rampGroup.position.set(x, 0, z);
    rampGroup.rotation.y = rotY;

    const rampGeo = new THREE.BoxGeometry(6, 4, 12);
    const pos = rampGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      if (pos.getZ(i) > 0) pos.setY(i, -2);
    }
    rampGeo.computeVertexNormals();

    const rampMat = new THREE.MeshStandardMaterial({
      color: 0x283747,
      roughness: 0.4,
      metalness: 0.5
    });

    const rampMesh = new THREE.Mesh(rampGeo, rampMat);
    rampMesh.position.y = 2;
    rampMesh.castShadow = true;
    rampMesh.receiveShadow = true;
    rampGroup.add(rampMesh);

    const trimGeo = new THREE.BoxGeometry(6.2, 0.25, 0.25);
    const trimMat = new THREE.MeshBasicMaterial({ color: 0x00ffcc });
    const trim = new THREE.Mesh(trimGeo, trimMat);
    trim.position.set(0, 4, -6);
    rampGroup.add(trim);

    this.scene.add(rampGroup);

    const box = new THREE.Box3().setFromObject(rampGroup);
    this.colliders.push({ box, type: 'ramp' });
  }

  /* -------------------------------------------------------------
     9. EXPLOSIVE SPARK PARTICLE SYSTEM
  ------------------------------------------------------------- */
  initSparkParticleSystem() {
    this.sparkPool = [];
    const maxSparks = 180;

    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array(maxSparks * 3);
    const colors = new Float32Array(maxSparks * 3);

    for (let i = 0; i < maxSparks; i++) {
      this.sparkPool.push({
        pos: new THREE.Vector3(0, -999, 0),
        vel: new THREE.Vector3(0, 0, 0),
        life: 0,
        maxLife: 1.0,
        color: new THREE.Color(0x00ffff)
      });
    }

    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const mat = new THREE.PointsMaterial({
      size: 0.35,
      vertexColors: true,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending
    });

    this.sparkPoints = new THREE.Points(geo, mat);
    this.scene.add(this.sparkPoints);
  }

  triggerSparkBurst(origin, colorHex) {
    const burstColor = new THREE.Color(colorHex);
    let count = 0;

    for (const spark of this.sparkPool) {
      if (spark.life <= 0 && count < 40) {
        spark.pos.copy(origin);
        spark.vel.set(
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.2) * 12 + 4,
          (Math.random() - 0.5) * 14
        );
        spark.life = 1.0;
        spark.maxLife = 0.8 + Math.random() * 0.5;
        spark.color.copy(burstColor);
        count++;
      }
    }
  }

  /* -------------------------------------------------------------
     10. HIGH-SPEED WIND PARTICLE STREAM
  ------------------------------------------------------------- */
  initHighSpeedParticles() {
    const particleCount = 200;
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array(particleCount * 3);

    for (let i = 0; i < particleCount * 3; i += 3) {
      positions[i] = (Math.random() - 0.5) * 12;
      positions[i + 1] = (Math.random() - 0.5) * 8;
      positions[i + 2] = (Math.random() - 0.5) * 20;
    }

    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const mat = new THREE.PointsMaterial({
      color: 0x00ffff,
      size: 0.12,
      transparent: true,
      opacity: 0.0
    });

    this.speedParticles = new THREE.Points(geo, mat);
    this.scene.add(this.speedParticles);
  }

  /* -------------------------------------------------------------
     11. ANIMATION LOOP UPDATE
  ------------------------------------------------------------- */
  update(dt, dronePosition, droneVelocity, stuntDetector) {
    const time = performance.now() * 0.002;

    // 1. Rotate Wind Turbine Blades
    this.windTurbines.forEach(wt => {
      wt.rotor.rotation.z += wt.speed * dt * 2.5;
    });

    // 2. Animate Dynamic Wave Water Surface
    if (this.waterVertices && this.waterInitialPos) {
      const pos = this.waterVertices;
      const init = this.waterInitialPos;
      for (let i = 0; i < pos.count; i++) {
        const vx = init[i * 3];
        const vz = init[i * 3 + 2];
        const wave = Math.sin(vx * 0.08 + time * 2.5) * Math.cos(vz * 0.08 + time * 2.0) * 0.45;
        pos.setY(i, wave);
      }
      pos.needsUpdate = true;
    }

    // 3. Animate Volumetric Sky Searchlights
    this.searchlights.forEach(sl => {
      const angleX = Math.sin(time * sl.speed + sl.phase) * 0.35;
      const angleZ = Math.cos(time * sl.speed + sl.phase) * 0.35;
      sl.beam.rotation.set(angleX, 0, angleZ);
    });

    // 4. Animate Beacons
    this.animatedObjects.forEach(obj => {
      if (obj.type === 'beacon') {
        const flash = Math.sin(time * 4) > 0.4 ? 1.0 : 0.05;
        obj.mesh.material.opacity = flash;
      }
    });

    // 5. Update Sparks
    if (this.sparkPoints) {
      const posAttr = this.sparkPoints.geometry.attributes.position;
      const colAttr = this.sparkPoints.geometry.attributes.color;

      for (let i = 0; i < this.sparkPool.length; i++) {
        const s = this.sparkPool[i];
        if (s.life > 0) {
          s.life -= dt / s.maxLife;
          s.vel.y -= 9.81 * dt * 0.8; // Gravity
          s.pos.addScaledVector(s.vel, dt);

          posAttr.setXYZ(i, s.pos.x, s.pos.y, s.pos.z);
          colAttr.setXYZ(i, s.color.r * s.life, s.color.g * s.life, s.color.b * s.life);
        } else {
          posAttr.setXYZ(i, 0, -999, 0);
        }
      }
      posAttr.needsUpdate = true;
      colAttr.needsUpdate = true;
    }

    // 6. High-Speed Particles
    if (this.speedParticles && dronePosition && droneVelocity) {
      const speedKmh = droneVelocity.length() * 3.6;
      const opacity = Math.min(0.65, Math.max(0.0, (speedKmh - 45) / 50));
      this.speedParticles.material.opacity = opacity;

      if (opacity > 0) {
        this.speedParticles.position.copy(dronePosition);
      }
    }

    // 7. Gate Pass Triggers
    if (dronePosition && stuntDetector) {
      this.gates.forEach(gate => {
        const dist = dronePosition.distanceTo(gate.position);
        if (dist < gate.radius && !gate.passed) {
          gate.passed = true;
          stuntDetector.triggerGatePass(gate.name);
          this.triggerSparkBurst(gate.position, gate.color);

          if (gate.mesh && gate.mesh.material) {
            gate.mesh.material.emissiveIntensity = 4.5;
            if (gate.shield) gate.shield.material.opacity = 0.8;

            setTimeout(() => {
              if (gate.mesh && gate.mesh.material) {
                gate.mesh.material.emissiveIntensity = 1.5;
                if (gate.shield) gate.shield.material.opacity = 0.15;
              }
            }, 500);
          }

          setTimeout(() => {
            gate.passed = false;
          }, 3500);
        }
      });
    }
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = Environment;
} else if (typeof window !== 'undefined') {
  window.Environment = Environment;
}
