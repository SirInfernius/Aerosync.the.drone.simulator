/**
 * CityWorld.js - Grand Unified Metropolis & Regional Open World
 * Combines Downtown Skyscraper Core, International Airport, Olympic Stadium,
 * Marina Yacht Harbor, Mountain Observatory, Waterfront Port, Skybridge, and Helipads.
 * Seamlessly integrates Quaternius Downtown City MegaKit & 8D World Assets across a 24km world.
 */
class CityWorld {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.buildingBoxes = [];
    this.waterMesh = null;
    this.waterPositions = null;
    this.waterInitPositions = null;
    this.windTurbines = [];
    this.beaconLights = [];
    this.helipads = [];
    this.inspectionTargets = [];

    // Animated world components
    this.radarDishes = [];
    this.lighthouseBeam = null;
    this.stadiumLights = [];

    // Spatial Hash Grid for high-performance O(1) LiDAR & Collision checking
    this.gridCellSize = 100;
    this.spatialGrid = new Map();

    // GLTF Asset Cache & Central Loading Manager
    this.loadedModels = {};
    this.loadingManager = (typeof THREE !== 'undefined' && THREE.LoadingManager) ? new THREE.LoadingManager() : null;
    this.onLoadingProgress = null;
    this.onLoadingComplete = null;

    if (this.loadingManager) {
      this.loadingManager.onProgress = (url, itemsLoaded, itemsTotal) => {
        const percent = Math.min(100, Math.round((itemsLoaded / itemsTotal) * 100));
        if (this.onLoadingProgress) {
          this.onLoadingProgress(percent, url, itemsLoaded, itemsTotal);
        }
      };
      this.loadingManager.onLoad = () => {
        if (this.onLoadingComplete) {
          this.onLoadingComplete();
        }
      };
      this.loadingManager.onError = (url) => {
        console.warn('[CityWorld LoadingManager] Error loading:', url);
      };
    }

    this.gltfLoader = (typeof THREE !== 'undefined' && THREE.GLTFLoader)
      ? new THREE.GLTFLoader(this.loadingManager)
      : null;

    // Infinite Fusion World Streaming Engine (Optimized for Laptop 60 FPS)
    this.TILE_SIZE = 1800;
    this.ACTIVE_RADIUS = 0; // Center 6.4km world is fully rich; stream adjacent tiles on approach
    this.UNLOAD_RADIUS = 2; // Keep memory under 200MB on simple laptops
    this.FUSION_SEED = 731928;
    this.fusionGroup = new THREE.Group();
    this.group.add(this.fusionGroup);

    this.tileMap = new Map(); // key `${tx},${tz}` -> THREE.Group
    this.tileBuildingBoxes = new Map(); // key -> Array of collision boxes
    this.fusionTemplates = { bigcity: null, citymap: null };
    this.fusionBoxes = { bigcity: [], citymap: [] };
    this.fusionTemplatesLoaded = false;
    this.lastStreamGrid = { cx: null, cz: null };
    this.lastStreamTime = 0;
    this.currentDistrictName = 'Downtown Plaza & Metro Core';

    this.initWorld();
    this.loadQuaterniusMegaKit();
    this.loadDailyUseCityModules();
    this.loadInfiniteFusionTemplates();
  }

  initWorld() {
    this.createGrandTerrain();
    this.createWaterCanalAndMarinaBasin();
    this.createDowntownCentralPlaza();
    this.createAirportComplex();
    this.createStadiumArena();
    this.createMarinaBayAndLighthouse();
    this.createMountainObservatory();
    this.createWaterfrontCargoPort();
    this.createProceduralDistricts();
    this.createSkybridgesAndTunnels();
    this.createParkAndTrees();
    this.createWindTurbines();
    this.buildSpatialIndex();
  }

  buildSpatialIndex() {
    this.spatialGrid.clear();
    for (let i = 0; i < this.buildingBoxes.length; i++) {
      this.addBuildingToSpatialIndex(this.buildingBoxes[i]);
    }
  }

  addBuildingToSpatialIndex(b) {
    const minCellX = Math.floor((b.x - b.w / 2) / this.gridCellSize);
    const maxCellX = Math.floor((b.x + b.w / 2) / this.gridCellSize);
    const minCellZ = Math.floor((b.z - b.d / 2) / this.gridCellSize);
    const maxCellZ = Math.floor((b.z + b.d / 2) / this.gridCellSize);

    for (let cx = minCellX; cx <= maxCellX; cx++) {
      for (let cz = minCellZ; cz <= maxCellZ; cz++) {
        const key = `${cx},${cz}`;
        let cell = this.spatialGrid.get(key);
        if (!cell) {
          cell = [];
          this.spatialGrid.set(key, cell);
        }
        cell.push(b);
      }
    }
  }

  removeBuildingFromSpatialIndex(b) {
    const minCellX = Math.floor((b.x - b.w / 2) / this.gridCellSize);
    const maxCellX = Math.floor((b.x + b.w / 2) / this.gridCellSize);
    const minCellZ = Math.floor((b.z - b.d / 2) / this.gridCellSize);
    const maxCellZ = Math.floor((b.z + b.d / 2) / this.gridCellSize);

    for (let cx = minCellX; cx <= maxCellX; cx++) {
      for (let cz = minCellZ; cz <= maxCellZ; cz++) {
        const key = `${cx},${cz}`;
        const cell = this.spatialGrid.get(key);
        if (cell) {
          const idx = cell.indexOf(b);
          if (idx !== -1) {
            cell.splice(idx, 1);
          }
          if (cell.length === 0) {
            this.spatialGrid.delete(key);
          }
        }
      }
    }
  }

  getNearbyBuildings(x, z, radius = 250) {
    const minCellX = Math.floor((x - radius) / this.gridCellSize);
    const maxCellX = Math.floor((x + radius) / this.gridCellSize);
    const minCellZ = Math.floor((z - radius) / this.gridCellSize);
    const maxCellZ = Math.floor((z + radius) / this.gridCellSize);

    const result = new Set();
    for (let cx = minCellX; cx <= maxCellX; cx++) {
      for (let cz = minCellZ; cz <= maxCellZ; cz++) {
        const cell = this.spatialGrid.get(`${cx},${cz}`);
        if (cell) {
          for (let i = 0; i < cell.length; i++) {
            result.add(cell[i]);
          }
        }
      }
    }
    return Array.from(result);
  }

  // =========================================================================
  // 100% FLAT METROPOLIS GROUND ELEVATION (ZERO MOUNTAINS / ZERO ELEVATION)
  // =========================================================================
  getTerrainHeight(x, z) {
    return 0.0;
  }

  getBiomeName(x, z) {
    if (Math.abs(x) < 450 && Math.abs(z) < 450) {
      return 'DOWNTOWN PLAZA & SKYSCRAPERS';
    } else if (z > 500 && Math.abs(x) < 500) {
      return 'INTERNATIONAL AIRPORT COMPLEX';
    } else if (Math.abs(x - 780) < 220 && Math.abs(z) < 1400) {
      return 'COASTAL WATERWAY & MARINA';
    } else if (x < -260 && Math.abs(z) < 550) {
      return 'RESIDENTIAL TOWNSHIP & PARKS';
    } else if (x > 350 && z < -200) {
      return 'INDUSTRIAL LOGISTICS HUB';
    } else if (x < -500 && z > 400) {
      return 'OLYMPIC STADIUM DISTRICT';
    } else if (z < -500 && x < -500) {
      return 'SCIENCE & RESEARCH CAMPUS';
    } else {
      const tx = Math.floor(x / this.TILE_SIZE);
      const tz = Math.floor(z / this.TILE_SIZE);
      return `REGIONAL METROPOLIS [${tx},${tz}]`;
    }
  }

  // =========================================================================
  // 1. EXPANSIVE 24KM TERRAIN & PERIMETER MOUNTAIN HORIZON
  // =========================================================================
  createSatellite2DGroundTexture() {
    if (typeof document === 'undefined') return null;
    const canvas = document.createElement('canvas');
    canvas.width = 2048;
    canvas.height = 2048;
    const ctx = canvas.getContext('2d');

    // 1. Natural Satellite Soil & Earth Base (Loam, Clay, and Agricultural Fields)
    ctx.fillStyle = '#22291d';
    ctx.fillRect(0, 0, 2048, 2048);

    // Agricultural patchwork & soil gradients in outer perimeter
    const fieldCols = ['#2e3725', '#383222', '#27341e', '#3a3426', '#2b3922', '#332d1e'];
    for (let x = 0; x < 2048; x += 96) {
      for (let y = 0; y < 2048; y += 96) {
        const distFromCenter = Math.hypot(x - 1024, y - 1024);
        if (distFromCenter > 380) {
          const col = fieldCols[Math.floor(Math.abs(Math.sin(x * 12.3 + y * 34.5)) * fieldCols.length)];
          ctx.fillStyle = col;
          ctx.fillRect(x + 2, y + 2, 92, 92);

          // Plowing / furrow striations for satellite realism
          ctx.fillStyle = 'rgba(0, 0, 0, 0.08)';
          for (let f = 4; f < 92; f += 8) {
            ctx.fillRect(x + 2, y + f, 92, 2);
          }
        }
      }
    }

    // 2. Metropolitan Urban Base (Asphalt & Pavement zoning)
    ctx.fillStyle = '#1e242b';
    ctx.fillRect(512, 512, 1024, 1024);

    // 3. Residential House Neighborhoods (West & Northwest)
    for (let rx = 540; rx < 960; rx += 48) {
      for (let ry = 540; ry < 960; ry += 48) {
        ctx.fillStyle = (rx + ry) % 96 === 0 ? '#264c23' : '#1f421c';
        ctx.fillRect(rx + 3, ry + 3, 42, 42);

        // House roof footprint
        const roofCols = ['#8b3a24', '#703320', '#3b434c', '#2c333a', '#4a535c'];
        const rCol = roofCols[(rx * 7 + ry * 13) % roofCols.length];
        ctx.fillStyle = rCol;
        ctx.fillRect(rx + 10, ry + 10, 26, 22);

        // Driveway to street
        ctx.fillStyle = '#363d45';
        ctx.fillRect(rx + 16, ry + 32, 12, 11);
      }
    }

    // 4. Commercial & Downtown Core Plazas (Center)
    ctx.fillStyle = '#2c3540';
    ctx.fillRect(860, 860, 328, 328);
    ctx.fillStyle = '#3a4450';
    ctx.fillRect(920, 920, 208, 208);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.lineWidth = 2;
    for (let p = 920; p <= 1128; p += 26) {
      ctx.beginPath(); ctx.moveTo(p, 920); ctx.lineTo(p, 1128); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(920, p); ctx.lineTo(1128, p); ctx.stroke();
    }

    // 5. Industrial Logistics Zone (East & Southeast)
    ctx.fillStyle = '#272d33';
    ctx.fillRect(1180, 600, 280, 420);
    for (let iy = 620; iy < 1000; iy += 70) {
      ctx.fillStyle = '#3d454d';
      ctx.fillRect(1200, iy, 140, 48);
      ctx.strokeStyle = '#a68b32';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(1198, iy - 2, 144, 52);
      ctx.fillStyle = 'rgba(180, 80, 40, 0.6)';
      ctx.fillRect(1360, iy, 40, 20);
      ctx.fillStyle = 'rgba(40, 100, 180, 0.6)';
      ctx.fillRect(1360, iy + 26, 40, 20);
    }

    // 6. Waterway Canal & Marina Basin (Deep Navy/Blue)
    ctx.fillStyle = '#062947';
    ctx.fillRect(1320, 400, 160, 1248);
    ctx.fillStyle = '#545d66';
    ctx.fillRect(1312, 400, 8, 1248);
    ctx.fillRect(1480, 400, 8, 1248);
    ctx.fillStyle = '#5c5443';
    ctx.fillRect(1304, 400, 8, 1248);
    ctx.fillRect(1488, 400, 8, 1248);

    // 7. Airport Zone & Runways (South)
    ctx.fillStyle = '#1e242a';
    ctx.fillRect(800, 1250, 440, 680);
    ctx.fillStyle = '#13171c';
    ctx.fillRect(992, 1280, 64, 620);
    ctx.fillStyle = '#ffffff';
    for (let k = 998; k < 1050; k += 6) {
      ctx.fillRect(k, 1290, 4, 28);
      ctx.fillRect(k, 1860, 4, 28);
    }
    for (let cl = 1330; cl < 1850; cl += 40) {
      ctx.fillRect(1022, cl, 4, 22);
    }
    ctx.fillStyle = '#161b20';
    ctx.fillRect(1080, 1310, 44, 540);

    // 8. Satellite Street & Highway Grid Network
    ctx.fillStyle = '#15191e';
    ctx.fillRect(490, 490, 1068, 24);
    ctx.fillRect(490, 1534, 1068, 24);
    ctx.fillRect(490, 490, 24, 1068);
    ctx.fillRect(1534, 490, 24, 1068);
    ctx.fillRect(1012, 490, 24, 1068);
    for (let wy = 620; wy <= 1420; wy += 130) {
      ctx.fillRect(490, wy, 1068, 18);
    }
    for (let wx = 620; wx <= 1420; wx += 130) {
      if (Math.abs(wx - 1012) > 40) {
        ctx.fillRect(wx, 490, 16, 1068);
      }
    }

    // Yellow Centerlines on Major Roads
    ctx.strokeStyle = '#d4b038';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([8, 8]);
    ctx.beginPath();
    ctx.moveTo(502, 502); ctx.lineTo(1546, 502);
    ctx.moveTo(502, 1546); ctx.lineTo(1546, 1546);
    ctx.moveTo(502, 502); ctx.lineTo(502, 1546);
    ctx.moveTo(1546, 502); ctx.lineTo(1546, 1546);
    ctx.moveTo(1024, 490); ctx.lineTo(1024, 1546);
    ctx.stroke();
    ctx.setLineDash([]);

    // White Crosswalks at Major Intersections
    ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
    for (let cx = 620; cx <= 1420; cx += 130) {
      for (let cy = 620; cy <= 1420; cy += 130) {
        for (let s = -10; s <= 10; s += 4) {
          ctx.fillRect(cx + s, cy - 14, 2, 6);
          ctx.fillRect(cx + s, cy + 14, 2, 6);
          ctx.fillRect(cx - 14, cy + s, 6, 2);
          ctx.fillRect(cx + 14, cy + s, 6, 2);
        }
      }
    }

    // 9. Parks & Botanical Green Spaces
    ctx.fillStyle = '#1c4a22';
    ctx.beginPath(); ctx.arc(750, 1024, 90, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(880, 780, 65, 0, Math.PI * 2); ctx.fill();

    const texture = new THREE.CanvasTexture(canvas);
    texture.anisotropy = 16;
    texture.generateMipmaps = true;
    return texture;
  }

  // =========================================================================
  // 1. 100% FLAT METROPOLITAN GROUND TERRAIN (6.4KM CORE & 24KM HORIZON)
  // =========================================================================
  createGrandTerrain() {
    // 1. Clean, Polished Flat 3D Metropolitan Ground Mesh (6400m x 6400m at Y = 0)
    const gridSize = 6400;
    const metroGeo = new THREE.PlaneGeometry(gridSize, gridSize, 64, 64);
    metroGeo.rotateX(-Math.PI / 2);

    const satelliteTex = this.createSatellite2DGroundTexture();
    const metroMat = new THREE.MeshStandardMaterial({
      map: satelliteTex || null,
      color: satelliteTex ? 0xffffff : 0x222a1f,
      roughness: 0.88,
      metalness: 0.08
    });
    const metroGround = new THREE.Mesh(metroGeo, metroMat);
    metroGround.position.set(0, 0, 0);
    metroGround.receiveShadow = true;
    this.group.add(metroGround);

    // 2. Vast 24km x 24km Regional Perimeter Horizon Plane at Y = -0.05
    const regGeo = new THREE.PlaneGeometry(24000, 24000, 32, 32);
    regGeo.rotateX(-Math.PI / 2);

    const regMat = new THREE.MeshStandardMaterial({
      color: 0x1a2218,
      roughness: 0.95,
      metalness: 0.05
    });
    const regionalGround = new THREE.Mesh(regGeo, regMat);
    regionalGround.position.set(0, -0.05, 0);
    regionalGround.receiveShadow = true;
    this.group.add(regionalGround);
  }

  // =========================================================================
  // 2. WATERWAY CANAL & MARINA HARBOR (Recessed at Y = -0.4m)
  // =========================================================================
  createWaterCanalAndMarinaBasin() {
    const waterGeo = new THREE.PlaneGeometry(180, 3600, 32, 64);
    waterGeo.rotateX(-Math.PI / 2);
    this.waterPositions = waterGeo.attributes.position;
    this.waterInitPositions = new Float32Array(this.waterPositions.array);

    const waterMat = new THREE.MeshStandardMaterial({
      color: 0x073f6b,
      roughness: 0.08,
      metalness: 0.92,
      transparent: true,
      opacity: 0.88
    });
    this.waterMesh = new THREE.Mesh(waterGeo, waterMat);
    this.waterMesh.position.set(780, -0.4, 0);
    this.group.add(this.waterMesh);
  }

  // =========================================================================
  // 3. DOWNTOWN CENTRAL PLAZA AT (0, 2.0, 0)
  // =========================================================================
  createDowntownCentralPlaza() {
    const baseY = this.getTerrainHeight(0, 0);

    // Grand Pedestrian Plaza
    const plazaGeo = new THREE.BoxGeometry(130, 0.2, 130);
    const plazaMat = new THREE.MeshStandardMaterial({ color: 0x212a36, roughness: 0.68 });
    const plaza = new THREE.Mesh(plazaGeo, plazaMat);
    plaza.position.set(0, baseY + 0.1, 0);
    plaza.receiveShadow = true;
    this.group.add(plaza);

    // Launch Helipad Pad at (0, baseY + 0.6, 0)
    const padOuter = new THREE.Mesh(
      new THREE.CylinderGeometry(15, 15, 0.25, 32),
      new THREE.MeshStandardMaterial({ color: 0x0f1826, roughness: 0.55 })
    );
    padOuter.position.set(0, baseY + 0.25, 0);
    this.group.add(padOuter);

    const padRing = new THREE.Mesh(
      new THREE.RingGeometry(11.5, 14.5, 32),
      new THREE.MeshBasicMaterial({ color: 0x00f2fe, side: THREE.DoubleSide })
    );
    padRing.rotation.x = -Math.PI / 2;
    padRing.position.set(0, baseY + 0.39, 0);
    this.group.add(padRing);

    // Illuminated "H" Emblem
    const hBar1 = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 12.5), new THREE.MeshBasicMaterial({ color: 0xffd700 }));
    hBar1.rotation.x = -Math.PI / 2;
    hBar1.position.set(-4.5, baseY + 0.41, 0);
    this.group.add(hBar1);

    const hBar2 = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 12.5), new THREE.MeshBasicMaterial({ color: 0xffd700 }));
    hBar2.rotation.x = -Math.PI / 2;
    hBar2.position.set(4.5, baseY + 0.41, 0);
    this.group.add(hBar2);

    const hBar3 = new THREE.Mesh(new THREE.PlaneGeometry(9.0, 2.2), new THREE.MeshBasicMaterial({ color: 0xffd700 }));
    hBar3.rotation.x = -Math.PI / 2;
    hBar3.position.set(0, baseY + 0.41, 0);
    this.group.add(hBar3);

    this.helipads.push(new THREE.Vector3(0, baseY + 0.6, 0));
  }

  // =========================================================================
  // 4. INTERNATIONAL AIRPORT COMPLEX (Z = 1100)
  // =========================================================================
  createAirportComplex() {
    const baseY = this.getTerrainHeight(0, 1100);

    // Primary Runway 09L/27R (80m x 1200m)
    const r1Geo = new THREE.PlaneGeometry(80, 1200);
    const rMat = new THREE.MeshStandardMaterial({ color: 0x181c22, roughness: 0.82 });
    const r1 = new THREE.Mesh(r1Geo, rMat);
    r1.rotation.x = -Math.PI / 2;
    r1.position.set(0, baseY + 0.04, 1100);
    r1.receiveShadow = true;
    this.group.add(r1);

    // Secondary Cross Runway 09R/27L (55m x 950m)
    const r2Geo = new THREE.PlaneGeometry(55, 950);
    const r2 = new THREE.Mesh(r2Geo, rMat);
    r2.rotation.x = -Math.PI / 2;
    r2.position.set(160, baseY + 0.04, 1150);
    r2.receiveShadow = true;
    this.group.add(r2);

    // Centerline Stripes
    const stripeGeo = new THREE.PlaneGeometry(2.5, 32);
    const stripeMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    for (let z = 550; z <= 1650; z += 60) {
      const stripe = new THREE.Mesh(stripeGeo, stripeMat);
      stripe.rotation.x = -Math.PI / 2;
      stripe.position.set(0, baseY + 0.06, z);
      this.group.add(stripe);
    }

    // Taxiways connecting runways
    const taxiwayGeo = new THREE.PlaneGeometry(35, 160);
    const taxiway = new THREE.Mesh(taxiwayGeo, rMat);
    taxiway.rotation.x = -Math.PI / 2;
    taxiway.position.set(80, baseY + 0.045, 1100);
    this.group.add(taxiway);

    // International Passenger Terminal Building (Curved Glass Canopy)
    const terminalGeo = new THREE.BoxGeometry(220, 22, 65);
    const terminalMat = new THREE.MeshStandardMaterial({ color: 0x22354a, metalness: 0.8, roughness: 0.2 });
    const terminal = new THREE.Mesh(terminalGeo, terminalMat);
    terminal.position.set(-180, baseY + 11, 1050);
    terminal.castShadow = true;
    this.group.add(terminal);

    this.buildingBoxes.push({ x: -180, z: 1050, w: 220, d: 65, h: 22, baseY: baseY, type: 'airport_terminal' });

    // Aircraft Hangars
    const hangarGeo = new THREE.BoxGeometry(110, 26, 75);
    const hangarMat = new THREE.MeshStandardMaterial({ color: 0x334455, roughness: 0.65 });
    
    const hangar1 = new THREE.Mesh(hangarGeo, hangarMat);
    hangar1.position.set(-190, baseY + 13, 1250);
    hangar1.castShadow = true;
    this.group.add(hangar1);

    const hangar2 = new THREE.Mesh(hangarGeo, hangarMat);
    hangar2.position.set(-190, baseY + 13, 1380);
    hangar2.castShadow = true;
    this.group.add(hangar2);

    this.buildingBoxes.push({ x: -190, z: 1250, w: 110, d: 75, h: 26, baseY: baseY, type: 'hangar' });
    this.buildingBoxes.push({ x: -190, z: 1380, w: 110, d: 75, h: 26, baseY: baseY, type: 'hangar' });

    // Air Traffic Control Tower with Revolving Radar Dish
    const towerGeo = new THREE.CylinderGeometry(7, 10, 78, 16);
    const towerMat = new THREE.MeshStandardMaterial({ color: 0x6e7f91, roughness: 0.35 });
    const atcTower = new THREE.Mesh(towerGeo, towerMat);
    atcTower.position.set(-80, baseY + 39, 920);
    atcTower.castShadow = true;
    this.group.add(atcTower);

    // ATC Radar Dish
    const radarGeo = new THREE.CylinderGeometry(8, 2, 2.5, 16);
    const radarDish = new THREE.Mesh(radarGeo, new THREE.MeshStandardMaterial({ color: 0xffaa00 }));
    radarDish.position.set(-80, baseY + 80, 920);
    this.group.add(radarDish);
    this.radarDishes.push(radarDish);

    this.buildingBoxes.push({ x: -80, z: 920, w: 20, d: 20, h: 82, baseY: baseY, type: 'atc_tower' });

    this.inspectionTargets.push({
      name: 'Airport Radar Dish Array',
      position: new THREE.Vector3(-80, baseY + 80, 920),
      inspected: false
    });
  }

  // =========================================================================
  // 5. OLYMPIC STADIUM ARENA (-600, baseY, 600)
  // =========================================================================
  createStadiumArena() {
    const stadiumCenter = new THREE.Vector3(-600, 0, 600);
    const baseY = this.getTerrainHeight(stadiumCenter.x, stadiumCenter.z);

    // Outer Elliptical Bowl Walls
    const bowlGeo = new THREE.CylinderGeometry(140, 115, 38, 32, 1, true);
    const bowlMat = new THREE.MeshStandardMaterial({ color: 0x3b4c5e, roughness: 0.6 });
    const bowl = new THREE.Mesh(bowlGeo, bowlMat);
    bowl.position.set(stadiumCenter.x, baseY + 19, stadiumCenter.z);
    bowl.castShadow = true;
    this.group.add(bowl);

    // Halo Roof Ring (Pilots can dive through the center!)
    const roofRing = new THREE.Mesh(
      new THREE.TorusGeometry(135, 12, 16, 48),
      new THREE.MeshStandardMaterial({ color: 0x00f2fe, metalness: 0.7, roughness: 0.3 })
    );
    roofRing.rotation.x = Math.PI / 2;
    roofRing.position.set(stadiumCenter.x, baseY + 40, stadiumCenter.z);
    this.group.add(roofRing);

    // Emerald Green Football Pitch
    const pitchGeo = new THREE.PlaneGeometry(110, 75);
    const pitchMat = new THREE.MeshStandardMaterial({ color: 0x1f7a28, roughness: 0.85 });
    const pitch = new THREE.Mesh(pitchGeo, pitchMat);
    pitch.rotation.x = -Math.PI / 2;
    pitch.position.set(stadiumCenter.x, baseY + 0.15, stadiumCenter.z);
    this.group.add(pitch);

    // 4 Corner Stadium Floodlight Pylons
    const pylonOffsets = [
      { ox: -130, oz: -130 },
      { ox: 130, oz: -130 },
      { ox: -130, oz: 130 },
      { ox: 130, oz: 130 }
    ];

    pylonOffsets.forEach(po => {
      const pylon = new THREE.Mesh(
        new THREE.CylinderGeometry(1.5, 2.5, 65, 8),
        new THREE.MeshStandardMaterial({ color: 0x8899aa })
      );
      pylon.position.set(stadiumCenter.x + po.ox, baseY + 32.5, stadiumCenter.z + po.oz);
      this.group.add(pylon);

      const lampHead = new THREE.Mesh(
        new THREE.BoxGeometry(14, 5, 4),
        new THREE.MeshBasicMaterial({ color: 0xffffee })
      );
      lampHead.position.set(stadiumCenter.x + po.ox, baseY + 66, stadiumCenter.z + po.oz);
      this.group.add(lampHead);
      this.stadiumLights.push(lampHead);
    });

    this.buildingBoxes.push({
      x: stadiumCenter.x,
      z: stadiumCenter.z,
      w: 270,
      d: 270,
      h: 42,
      baseY: baseY,
      type: 'stadium'
    });

    this.inspectionTargets.push({
      name: 'Olympic Stadium Ring Center',
      position: new THREE.Vector3(stadiumCenter.x, baseY + 40, stadiumCenter.z),
      inspected: false
    });
  }

  // =========================================================================
  // 6. MARINA BAY & YACHT HARBOR (540, 0.2, 100)
  // =========================================================================
  createMarinaBayAndLighthouse() {
    const marinaCenter = new THREE.Vector3(540, 0, 100);

    // Wooden Boardwalk Finger Piers resting on water surface
    const pierMat = new THREE.MeshStandardMaterial({ color: 0x5a3e26, roughness: 0.8 });
    for (let p = 0; p < 4; p++) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(16, 1.2, 140), pierMat);
      pier.position.set(marinaCenter.x + p * 36, 0.2, marinaCenter.z);
      this.group.add(pier);

      // Moored Motor Yachts in slips
      for (let y = -45; y <= 45; y += 45) {
        const boatHull = new THREE.Mesh(
          new THREE.BoxGeometry(7, 3.2, 18),
          new THREE.MeshStandardMaterial({ color: 0xf5f5f5, roughness: 0.3 })
        );
        boatHull.position.set(marinaCenter.x + p * 36 + 12, 0.8, marinaCenter.z + y);
        this.group.add(boatHull);

        const cabin = new THREE.Mesh(
          new THREE.BoxGeometry(5.5, 2.4, 9),
          new THREE.MeshStandardMaterial({ color: 0x1e3a5f, metalness: 0.8 })
        );
        cabin.position.set(marinaCenter.x + p * 36 + 12, 3.2, marinaCenter.z + y - 1.5);
        this.group.add(cabin);
      }
    }

    // Maritime Lighthouse Tower positioned on canal embankment
    const lhBaseY = this.getTerrainHeight(680, 260);
    const lhBase = new THREE.Mesh(
      new THREE.CylinderGeometry(8, 11, 42, 16),
      new THREE.MeshStandardMaterial({ color: 0xdd2222, roughness: 0.5 })
    );
    lhBase.position.set(680, lhBaseY + 21, 260);
    this.group.add(lhBase);

    // Lantern Room & Revolving Searchlight Beam
    const lanternRoom = new THREE.Mesh(
      new THREE.CylinderGeometry(6, 6, 8, 16),
      new THREE.MeshBasicMaterial({ color: 0xffffaa })
    );
    lanternRoom.position.set(680, lhBaseY + 46, 260);
    this.group.add(lanternRoom);

    // Rotating Light Beam
    const beamGeo = new THREE.ConeGeometry(25, 140, 16, 1, true);
    beamGeo.rotateX(Math.PI / 2);
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xffea88,
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide
    });
    this.lighthouseBeam = new THREE.Mesh(beamGeo, beamMat);
    this.lighthouseBeam.position.set(680, lhBaseY + 46, 260);
    this.group.add(this.lighthouseBeam);

    this.buildingBoxes.push({ x: 680, z: 260, w: 22, d: 22, h: 50, baseY: lhBaseY, type: 'lighthouse' });

    this.inspectionTargets.push({
      name: 'Marina Lighthouse Beacon',
      position: new THREE.Vector3(680, lhBaseY + 48, 260),
      inspected: false
    });
  }

  // =========================================================================
  // 7. HIGHLAND OBSERVATORY & RADIO RESEARCH CAMPUS (-900, baseY, -600)
  // =========================================================================
  createMountainObservatory() {
    const mtnCenter = new THREE.Vector3(-900, 0, -600);
    const baseY = this.getTerrainHeight(mtnCenter.x, mtnCenter.z); // Soaring Highland Summit ~135m!

    // Landscaped Science Campus Ground
    const campusGeo = new THREE.CircleGeometry(160, 32);
    const campusMat = new THREE.MeshStandardMaterial({ color: 0x223528, roughness: 0.9 });
    const campusBase = new THREE.Mesh(campusGeo, campusMat);
    campusBase.rotation.x = -Math.PI / 2;
    campusBase.position.set(mtnCenter.x, baseY + 0.05, mtnCenter.z);
    this.group.add(campusBase);

    // White Astronomical Observatory Dome (Ground Level)
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(22, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0xf0f4f8, metalness: 0.4, roughness: 0.2 })
    );
    dome.position.set(mtnCenter.x - 35, baseY + 0.05, mtnCenter.z);
    this.group.add(dome);

    // Laboratory & Operations Center
    const labGeo = new THREE.BoxGeometry(48, 14, 36);
    const labMat = new THREE.MeshStandardMaterial({ color: 0x3d4b5c, roughness: 0.5 });
    const lab = new THREE.Mesh(labGeo, labMat);
    lab.position.set(mtnCenter.x + 10, baseY + 7, mtnCenter.z);
    this.group.add(lab);

    // Tall Telecommunications Lattice Mast (75m tall on mountain summit)
    const mast = new THREE.Mesh(
      new THREE.CylinderGeometry(0.8, 4.5, 75, 6),
      new THREE.MeshStandardMaterial({ color: 0xcc2233, roughness: 0.4 })
    );
    mast.position.set(mtnCenter.x + 45, baseY + 37.5, mtnCenter.z);
    this.group.add(mast);

    // Hazard Flashing Beacon at Mast Tip
    const mastTipBeacon = new THREE.Mesh(
      new THREE.SphereGeometry(1.8, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xff0022 })
    );
    mastTipBeacon.position.set(mtnCenter.x + 45, baseY + 76, mtnCenter.z);
    this.group.add(mastTipBeacon);
    this.beaconLights.push(mastTipBeacon);

    // Deep Space Satellite Dish Array
    for (let d = -1; d <= 1; d++) {
      const dish = new THREE.Mesh(
        new THREE.CylinderGeometry(8, 2, 3, 16),
        new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.6 })
      );
      dish.position.set(mtnCenter.x - 35 + d * 32, baseY + 6, mtnCenter.z + 45);
      dish.rotation.x = 0.4;
      this.group.add(dish);
    }

    // Real physical building colliders: Observatory Dome and Lattice Mast
    const domeBox = {
      x: mtnCenter.x - 35,
      z: mtnCenter.z,
      w: 36,
      d: 36,
      h: 26,
      baseY: baseY,
      type: 'observatory_dome'
    };
    this.buildingBoxes.push(domeBox);

    const mastBox = {
      x: mtnCenter.x + 45,
      z: mtnCenter.z,
      w: 12,
      d: 12,
      h: 76,
      baseY: baseY,
      type: 'radio_mast'
    };
    this.buildingBoxes.push(mastBox);

    this.inspectionTargets.push({
      name: 'Observatory Research Campus Dome',
      position: new THREE.Vector3(mtnCenter.x - 35, baseY + 22, mtnCenter.z),
      inspected: false
    });
  }

  // =========================================================================
  // 8. WATERFRONT CARGO PORT & PROMENADE (750, baseY, 200)
  // =========================================================================
  createWaterfrontCargoPort() {
    const portCenter = new THREE.Vector3(750, 0, 200);
    const baseY = this.getTerrainHeight(portCenter.x, portCenter.z);

    // Coastal Wharf Deck
    const deckGeo = new THREE.BoxGeometry(80, 1.0, 120);
    const deckMat = new THREE.MeshStandardMaterial({ color: 0x2a333c, roughness: 0.8 });
    const deck = new THREE.Mesh(deckGeo, deckMat);
    deck.position.set(portCenter.x, baseY + 0.5, portCenter.z);
    deck.castShadow = true;
    this.group.add(deck);

    // Colorful Shipping Container Stacks on Quay
    const containerColors = [0xb91c1c, 0x1d4ed8, 0x047857, 0xb45309];
    for (let cx = -25; cx <= 25; cx += 15) {
      for (let cz = -35; cz <= 35; cz += 25) {
        const stackHeight = Math.floor(1 + Math.random() * 3);
        for (let h = 0; h < stackHeight; h++) {
          const col = containerColors[Math.floor(Math.random() * containerColors.length)];
          const cMesh = new THREE.Mesh(
            new THREE.BoxGeometry(6.5, 6.2, 14),
            new THREE.MeshStandardMaterial({ color: col, roughness: 0.5 })
          );
          cMesh.position.set(portCenter.x + cx + 55, baseY + 1.0 + 3.1 + h * 6.2, portCenter.z + cz);
          this.group.add(cMesh);
        }
      }
    }

    // Container stack obstacle on wharf
    this.buildingBoxes.push({
      x: portCenter.x + 55,
      z: portCenter.z,
      w: 32,
      d: 80,
      h: 16,
      baseY: baseY + 1.0,
      type: 'container_stacks'
    });
  }

  // =========================================================================
  // 9. QUATERNIUS DOWNTOWN CITY MEGAKIT & 8D WORLD ASSETS
  // =========================================================================
  loadQuaterniusMegaKit() {
    if (!this.gltfLoader) {
      console.warn('GLTFLoader not available. Fallback to procedural metropolis.');
      return;
    }

    // Load AeroSync 8D World Model into the Central District
    this.gltfLoader.load(
      'assets/GLB/Worlds/8D_World_Demo.glb',
      (gltf) => {
        gltf.scene.traverse(child => {
          if (child.isMesh) {
            child.castShadow = true;
            child.receiveShadow = true;
          }
        });
        gltf.scene.position.set(0, 0.05, -280);
        this.group.add(gltf.scene);
      },
      undefined,
      (err) => { console.warn('8D World Demo GLB notice:', err); }
    );

    const modelFiles = [
      { key: 'b_large', path: 'assets/city/Building_Large_2.gltf' },
      { key: 'b_med', path: 'assets/city/Building_Medium_2_001.gltf' },
      { key: 'b_small', path: 'assets/city/Building_Small_1.gltf' },
      { key: 'road_cross', path: 'assets/city/Street_4WayIntersection.gltf' },
      { key: 'road_4lane', path: 'assets/city/Street_4Lane.gltf' },
      { key: 'road_2lane', path: 'assets/city/Street_2Lane.gltf' },
      { key: 'prop_planter', path: 'assets/city/Prop_Planter_Single.gltf' },
      { key: 'prop_ac', path: 'assets/city/Prop_ACUnit.gltf' },
      { key: 'prop_bollard', path: 'assets/city/Prop_Bollard.gltf' },
      { key: 'stairs', path: 'assets/city/Stairs_Entrance_Concrete.gltf' }
    ];

    let loadedCount = 0;
    const totalToLoad = modelFiles.length;

    modelFiles.forEach(item => {
      this.gltfLoader.load(
        item.path,
        (gltf) => {
          gltf.scene.traverse(child => {
            if (child.isMesh) {
              child.castShadow = true;
              child.receiveShadow = true;
              if (child.material) {
                child.material.side = THREE.FrontSide;
              }
            }
          });
          this.loadedModels[item.key] = gltf.scene;
          loadedCount++;
          if (loadedCount === totalToLoad) {
            this.buildQuaterniusDowntownDistrict();
          }
        },
        undefined,
        (err) => { console.warn(`Failed loading ${item.path}:`, err); }
      );
    });
  }

  buildQuaterniusDowntownDistrict() {
    const bLarge = this.loadedModels['b_large'];
    const bMed = this.loadedModels['b_med'];
    const bSmall = this.loadedModels['b_small'];
    const roadCross = this.loadedModels['road_cross'];
    const road4Lane = this.loadedModels['road_4lane'];
    const planter = this.loadedModels['prop_planter'];
    const acUnit = this.loadedModels['prop_ac'];
    const stairs = this.loadedModels['stairs'];

    if (!bLarge || !bMed || !bSmall) return;

    const downtownGroup = new THREE.Group();
    const cityRadius = 1400;
    const blockStep = 180;

    for (let x = -cityRadius; x <= cityRadius; x += blockStep) {
      for (let z = -cityRadius; z <= 650; z += blockStep) {
        // Leave Central Plaza clear
        if (Math.abs(x) < 75 && Math.abs(z) < 75) continue;
        // Leave River corridor clear
        if (x > 450 && x < 1050) continue;

        const dist = Math.hypot(x, z);
        if (dist > cityRadius) continue;

        const streetBaseY = this.getTerrainHeight(x, z);

        // Street Intersections
        if (roadCross) {
          const crossInst = roadCross.clone();
          crossInst.position.set(x, streetBaseY + 0.05, z);
          crossInst.scale.set(1.4, 1.0, 1.4);
          downtownGroup.add(crossInst);
        }

        if (road4Lane) {
          const r4 = road4Lane.clone();
          r4.position.set(x, streetBaseY + 0.05, z - blockStep / 2);
          r4.scale.set(2.2, 1.0, 4.2);
          downtownGroup.add(r4);
        }

        // Place 4 Quaternius Buildings in 4 Quadrants
        const quadrants = [
          { ox: -45, oz: -45, rot: 0 },
          { ox: 45, oz: -45, rot: Math.PI / 2 },
          { ox: 45, oz: 45, rot: Math.PI },
          { ox: -45, oz: 45, rot: -Math.PI / 2 }
        ];

        quadrants.forEach((q, qIdx) => {
          const bx = x + q.ox;
          const bz = z + q.oz;
          const bBaseY = this.getTerrainHeight(bx, bz);

          const seed = Math.abs(Math.sin(bx * 0.03 + bz * 0.07));
          let template = bSmall;
          let scaleX = 2.4, scaleY = 2.2 + seed * 2.8, scaleZ = 2.4;
          let baseW = 12.5 * scaleX, baseD = 14.5 * scaleZ, baseH = 17.0 * scaleY;

          if (seed > 0.65) {
            template = bLarge;
            scaleX = 2.4; scaleY = 2.4 + seed * 3.8; scaleZ = 2.4;
            baseW = 20.6 * scaleX; baseD = 16.6 * scaleZ; baseH = 28.0 * scaleY;
          } else if (seed > 0.35) {
            template = bMed;
            scaleX = 2.4; scaleY = 2.2 + seed * 3.2; scaleZ = 2.4;
            baseW = 15.0 * scaleX; baseD = 13.0 * scaleZ; baseH = 25.0 * scaleY;
          }

          const buildingMesh = template.clone();
          buildingMesh.position.set(bx, bBaseY, bz);
          buildingMesh.rotation.y = q.rot;
          buildingMesh.scale.set(scaleX, scaleY, scaleZ);
          downtownGroup.add(buildingMesh);

          this.buildingBoxes.push({
            x: bx,
            z: bz,
            w: baseW,
            d: baseD,
            h: baseH,
            baseY: bBaseY,
            type: 'quaternius_megakit'
          });

          // Rooftop AC Units
          if (acUnit && seed > 0.4) {
            const ac = acUnit.clone();
            ac.position.set(bx + (Math.random() - 0.5) * 8, bBaseY + baseH, bz + (Math.random() - 0.5) * 8);
            ac.scale.set(2.5, 2.5, 2.5);
            downtownGroup.add(ac);
          }

          // Sidewalk Planter & Stairs
          if (planter && qIdx === 0) {
            const p = planter.clone();
            p.position.set(bx - baseW / 2 - 3.5, bBaseY + 0.1, bz);
            p.scale.set(1.5, 1.5, 1.5);
            downtownGroup.add(p);
          }
          if (stairs && seed > 0.5) {
            const st = stairs.clone();
            st.position.set(bx, bBaseY + 0.1, bz - baseD / 2 - 1.5);
            st.scale.set(1.5, 1.5, 1.5);
            downtownGroup.add(st);
          }

          // Rooftop Helipads & Safety Beacons
          if (baseH > 95 && Math.random() > 0.7 && this.helipads.length < 10) {
            this.createRooftopHelipad(bx, bBaseY + baseH, bz);
          }
          if (baseH > 110 && this.beaconLights.length < 28) {
            const beacon = new THREE.Mesh(
              new THREE.SphereGeometry(1.2, 8, 8),
              new THREE.MeshBasicMaterial({ color: 0xff0033 })
            );
            beacon.position.set(bx, bBaseY + baseH + 1.5, bz);
            downtownGroup.add(beacon);
            this.beaconLights.push(beacon);
          }
        });
      }
    }

    this.group.add(downtownGroup);
    this.buildSpatialIndex();
  }

  createProceduralDistricts() {
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x1a334d,
      roughness: 0.15,
      metalness: 0.85
    });

    const towerSpecs = [
      { x: -180, z: -180, w: 45, d: 45, h: 140, name: 'AeroSync Global Tower' },
      { x: 180, z: -180, w: 40, d: 40, h: 125, name: 'Quantum FinTech Center' },
      { x: -180, z: 180, w: 38, d: 38, h: 110, name: 'Skyline Plaza North' },
      { x: 180, z: 180, w: 48, d: 48, h: 135.5, name: 'Grand Helipad Tower' }
    ];

    towerSpecs.forEach(spec => {
      const baseY = this.getTerrainHeight(spec.x, spec.z);
      const geo = new THREE.BoxGeometry(spec.w, spec.h, spec.d);
      const mesh = new THREE.Mesh(geo, glassMat);
      mesh.position.set(spec.x, baseY + spec.h / 2, spec.z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.group.add(mesh);

      this.buildingBoxes.push({
        x: spec.x,
        z: spec.z,
        w: spec.w,
        d: spec.d,
        h: spec.h,
        baseY: baseY,
        type: 'tower'
      });

      this.createRooftopHelipad(spec.x, baseY + spec.h, spec.z);
      this.inspectionTargets.push({
        name: spec.name,
        position: new THREE.Vector3(spec.x, baseY + spec.h - 15, spec.z),
        inspected: false
      });
    });
  }

  createRooftopHelipad(x, y, z) {
    const pad = new THREE.Mesh(
      new THREE.CylinderGeometry(10, 10, 0.4, 24),
      new THREE.MeshStandardMaterial({ color: 0x222b38, roughness: 0.6 })
    );
    pad.position.set(x, y + 0.2, z);
    this.group.add(pad);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(8, 9.5, 24),
      new THREE.MeshBasicMaterial({ color: 0x00f2fe, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, y + 0.42, z);
    this.group.add(ring);

    this.helipads.push(new THREE.Vector3(x, y + 0.5, z));
  }

  createSkybridgesAndTunnels() {
    // 1. Skybridge connecting East and West Towers
    const bridgeBaseY = this.getTerrainHeight(0, -180);
    const bridgeGeo = new THREE.BoxGeometry(160, 12, 14);
    const bridgeMat = new THREE.MeshStandardMaterial({ color: 0x2a3b4c, roughness: 0.4, metalness: 0.7 });
    const bridge = new THREE.Mesh(bridgeGeo, bridgeMat);
    bridge.position.set(0, bridgeBaseY + 81.6, -180);
    this.group.add(bridge);

    this.buildingBoxes.push({
      x: 0,
      z: -180,
      w: 160,
      d: 14,
      h: 12,
      baseY: bridgeBaseY + 75.6,
      type: 'skybridge'
    });

    this.inspectionTargets.push({
      name: 'Skybridge Structural Arch',
      position: new THREE.Vector3(0, bridgeBaseY + 88, -180),
      inspected: false
    });

    // 2. Ground Canal Road Bridges (Spans across the plunged canal with 7m fly-under air clearance!)
    const canalBridgeZs = [-350, 150, 650];
    const bridgeDeckMat = new THREE.MeshStandardMaterial({ color: 0x232a32, roughness: 0.85 });
    const bridgePillarMat = new THREE.MeshStandardMaterial({ color: 0x4a5563, roughness: 0.6 });
    const bridgeRailingMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.3 });

    canalBridgeZs.forEach((bz, idx) => {
      // Main Road Deck (240m span from X=660 to X=900, 22m wide) at Y = 6.0m
      const deck = new THREE.Mesh(new THREE.BoxGeometry(240, 1.8, 22), bridgeDeckMat);
      deck.position.set(780, 6.0, bz);
      deck.castShadow = true;
      deck.receiveShadow = true;
      this.group.add(deck);

      // Yellow Centerline on Bridge Deck
      const yellowLine = new THREE.Mesh(
        new THREE.BoxGeometry(240, 0.05, 0.8),
        new THREE.MeshBasicMaterial({ color: 0xffd700 })
      );
      yellowLine.position.set(780, 6.95, bz);
      this.group.add(yellowLine);

      // Safety Guardrails
      for (const side of [-10, 10]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(240, 1.2, 0.6), bridgeRailingMat);
        rail.position.set(780, 7.5, bz + side);
        this.group.add(rail);
      }

      // Concrete Bridge Support Piers on West (670) and East (890) banks
      for (const px of [670, 890]) {
        const pier = new THREE.Mesh(new THREE.BoxGeometry(12, 14.0, 24), bridgePillarMat);
        pier.position.set(px, -1.0, bz);
        pier.castShadow = true;
        this.group.add(pier);

        this.buildingBoxes.push({
          x: px,
          z: bz,
          w: 12,
          d: 24,
          h: 14.0,
          baseY: -8.0,
          type: 'bridge_pier'
        });
      }

      // Register upper road deck collision (Fly-under clearance between Y = -1m and Y = 5.0m is completely open!)
      this.buildingBoxes.push({
        x: 780,
        z: bz,
        w: 240,
        d: 22,
        h: 2.4,
        baseY: 5.1,
        type: 'road_bridge'
      });

      this.inspectionTargets.push({
        name: `Canal Bridge #${idx + 1} (Fly-Under Arch)`,
        position: new THREE.Vector3(780, 2.5, bz),
        inspected: false
      });
    });

    // 3. Ground Highway Fly-Through Tunnel (Western Ridge at X = -450, Z = 250)
    const tBaseY = this.getTerrainHeight(-450, 250);
    const tunnelGroup = new THREE.Group();
    tunnelGroup.position.set(-450, tBaseY, 250);

    const tunWallMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.8 });
    const tunCeilMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.9 });
    const tunLength = 80;

    // West and East Side Walls
    const wallLeft = new THREE.Mesh(new THREE.BoxGeometry(3, 14, tunLength), tunWallMat);
    wallLeft.position.set(-14, 7, 0);
    tunnelGroup.add(wallLeft);

    const wallRight = new THREE.Mesh(new THREE.BoxGeometry(3, 14, tunLength), tunWallMat);
    wallRight.position.set(14, 7, 0);
    tunnelGroup.add(wallRight);

    // Arch Roof Deck (Allows traffic above, open inside for drone flight!)
    const tunRoof = new THREE.Mesh(new THREE.BoxGeometry(31, 2.5, tunLength), tunCeilMat);
    tunRoof.position.set(0, 14.5, 0);
    tunnelGroup.add(tunRoof);

    // Glowing Cyan Interior LED Guide Strips along ceiling
    const ledMat = new THREE.MeshBasicMaterial({ color: 0x00f2fe });
    for (const lx of [-10, 10]) {
      const ledStrip = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.2, tunLength), ledMat);
      ledStrip.position.set(lx, 13.1, 0);
      tunnelGroup.add(ledStrip);
    }

    this.group.add(tunnelGroup);

    // Register Tunnel Walls and Ceiling (Inside is open for aerobatic flight!)
    this.buildingBoxes.push({ x: -464, z: 250, w: 3, d: tunLength, h: 14, baseY: tBaseY, type: 'tunnel_wall' });
    this.buildingBoxes.push({ x: -436, z: 250, w: 3, d: tunLength, h: 14, baseY: tBaseY, type: 'tunnel_wall' });
    this.buildingBoxes.push({ x: -450, z: 250, w: 31, d: tunLength, h: 3, baseY: tBaseY + 14, type: 'tunnel_roof' });

    this.inspectionTargets.push({
      name: 'Highway Fly-Through Tunnel (South Entry)',
      position: new THREE.Vector3(-450, tBaseY + 6, 250 - tunLength / 2),
      inspected: false
    });
    this.inspectionTargets.push({
      name: 'Highway Fly-Through Tunnel (North Exit)',
      position: new THREE.Vector3(-450, tBaseY + 6, 250 + tunLength / 2),
      inspected: false
    });
  }

  createParkAndTrees() {
    const pBaseY = this.getTerrainHeight(-380, 0);
    const parkGeo = new THREE.PlaneGeometry(260, 260);
    const parkMat = new THREE.MeshStandardMaterial({ color: 0x1f4d2b, roughness: 0.9 });
    const park = new THREE.Mesh(parkGeo, parkMat);
    park.rotation.x = -Math.PI / 2;
    park.position.set(-380, pBaseY + 0.05, 0);
    this.group.add(park);

    const trunkGeo = new THREE.CylinderGeometry(0.6, 0.8, 8, 6);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4a2e18 });
    const leafGeo = new THREE.ConeGeometry(5.5, 14, 7);
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x1b5e20, roughness: 0.8 });

    for (let i = 0; i < 40; i++) {
      const tx = -380 + (Math.random() - 0.5) * 220;
      const tz = (Math.random() - 0.5) * 220;
      const treeBaseY = this.getTerrainHeight(tx, tz);

      const tree = new THREE.Group();
      const trunk = new THREE.Mesh(trunkGeo, trunkMat);
      trunk.position.y = 4;
      trunk.castShadow = true;
      tree.add(trunk);

      const leaves = new THREE.Mesh(leafGeo, leafMat);
      leaves.position.y = 12;
      leaves.castShadow = true;
      tree.add(leaves);

      tree.position.set(tx, treeBaseY, tz);
      this.group.add(tree);
    }
  }

  createWindTurbines() {
    const mastGeo = new THREE.CylinderGeometry(1.2, 2.5, 90, 12);
    const mastMat = new THREE.MeshStandardMaterial({ color: 0xdde4ec, roughness: 0.3 });
    const bladeGeo = new THREE.BoxGeometry(1.2, 38, 0.3);
    const bladeMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2 });

    const turbinePositions = [
      { x: -950, z: -850 },
      { x: -750, z: -950 },
      { x: -550, z: -850 },
      { x: 950, z: -400 },
      { x: 1050, z: 0 }
    ];

    turbinePositions.forEach((pos, idx) => {
      const baseY = this.getTerrainHeight(pos.x, pos.z);
      const turbineGroup = new THREE.Group();
      turbineGroup.position.set(pos.x, baseY, pos.z);

      const mast = new THREE.Mesh(mastGeo, mastMat);
      mast.position.y = 45;
      mast.castShadow = true;
      turbineGroup.add(mast);

      const rotorHub = new THREE.Group();
      rotorHub.position.set(0, 90, 0);

      for (let b = 0; b < 3; b++) {
        const blade = new THREE.Mesh(bladeGeo, bladeMat);
        blade.position.y = 19;
        const bladeArm = new THREE.Group();
        bladeArm.rotation.z = (b * Math.PI * 2) / 3;
        bladeArm.add(blade);
        rotorHub.add(bladeArm);
      }

      turbineGroup.add(rotorHub);
      this.group.add(turbineGroup);
      this.windTurbines.push(rotorHub);

      this.buildingBoxes.push({
        x: pos.x,
        z: pos.z,
        w: 12,
        d: 12,
        h: 92,
        baseY: baseY,
        type: 'turbine'
      });

      this.inspectionTargets.push({
        name: `Wind Turbine Rotor #${idx + 1}`,
        position: new THREE.Vector3(pos.x, baseY + 90, pos.z),
        inspected: false
      });
    });
  }

  // =========================================================================
  // 11. DAILY USE CITY MODULES (Houses, Bridges, Fly-Through Tunnels, Yards, Parks)
  // =========================================================================
  loadDailyUseCityModules() {
    if (!this.gltfLoader) return;

    const moduleFiles = [
      { key: 'bridge', path: 'assets/GLB/Modules/bridge.glb' },
      { key: 'tunnel', path: 'assets/GLB/Modules/tunnel.glb' },
      { key: 'city_block', path: 'assets/GLB/Modules/city_block.glb' },
      { key: 'industrial_yard', path: 'assets/GLB/Modules/industrial_yard.glb' },
      { key: 'park', path: 'assets/GLB/Modules/park.glb' },
      { key: 'rooftop_landing_zone', path: 'assets/GLB/Modules/rooftop_landing_zone.glb' },
      { key: 'waterfront', path: 'assets/GLB/Modules/waterfront.glb' },
      { key: 'airport', path: 'assets/GLB/Modules/airport.glb' }
    ];

    let loadedCount = 0;
    moduleFiles.forEach(item => {
      this.gltfLoader.load(
        item.path,
        (gltf) => {
          const root = gltf.scene;
          root.traverse(child => {
            if (child.isMesh) {
              child.castShadow = true;
              child.receiveShadow = true;
              if (child.material) {
                child.material.side = THREE.FrontSide;
              }
            }
          });
          this.loadedModels[item.key] = root;
          loadedCount++;
          if (loadedCount === moduleFiles.length) {
            this.buildDailyUseCityLayout();
          }
        },
        undefined,
        (err) => { console.warn(`Notice loading ${item.path}:`, err); }
      );
    });
  }

  buildDailyUseCityLayout() {
    const bridgeModel = this.loadedModels['bridge'];
    const tunnelModel = this.loadedModels['tunnel'];
    const cityBlockModel = this.loadedModels['city_block'];
    const industrialYardModel = this.loadedModels['industrial_yard'];
    const parkModel = this.loadedModels['park'];
    const rooftopPadModel = this.loadedModels['rooftop_landing_zone'];
    const waterfrontModel = this.loadedModels['waterfront'];
    const airportModel = this.loadedModels['airport'];

    const modulesGroup = new THREE.Group();

    // 1. CANAL BRIDGES: High-detail 3D arch bridges across the canal
    if (bridgeModel) {
      const bridgeSpans = [
        { x: 780, y: 5.0, z: -350, rotY: 0, name: 'North Canal Road Bridge' },
        { x: 780, y: 5.0, z: 150, rotY: 0, name: 'Central Boulevard Canal Bridge' },
        { x: 780, y: 5.0, z: 650, rotY: 0, name: 'South Harbor Express Bridge' }
      ];

      bridgeSpans.forEach((bSpec) => {
        const br = bridgeModel.clone(true);
        br.scale.set(3.4, 1.8, 2.4);
        br.position.set(bSpec.x, bSpec.y, bSpec.z);
        br.rotation.y = bSpec.rotY;
        modulesGroup.add(br);
      });
    }

    // 2. FLY-THROUGH TUNNELS: Highway vehicular tunnels for aerobatic FPV flight
    if (tunnelModel) {
      const tunnelLocs = [
        { x: -450, z: 250, rotY: 0 },
        { x: 350, z: -350, rotY: Math.PI / 2 }
      ];

      tunnelLocs.forEach(tSpec => {
        const tBaseY = this.getTerrainHeight(tSpec.x, tSpec.z);
        const tun = tunnelModel.clone(true);
        tun.scale.set(2.5, 3.0, 2.5);
        tun.position.set(tSpec.x, tBaseY + 0.05, tSpec.z);
        tun.rotation.y = tSpec.rotY;
        modulesGroup.add(tun);
      });
    }

    // 3. RESIDENTIAL HOUSES & CITY BLOCKS: Authentic daily-use neighborhoods on Rolling Hills
    if (cityBlockModel) {
      const residentialBlocks = [
        { x: -380, z: -380, rot: 0 },
        { x: -580, z: -220, rot: Math.PI / 2 },
        { x: -380, z: 220, rot: Math.PI },
        { x: -580, z: 380, rot: -Math.PI / 2 },
        { x: -680, z: 0, rot: 0 },
        { x: 380, z: -180, rot: 0 }
      ];

      residentialBlocks.forEach((rSpec, idx) => {
        const rBaseY = this.getTerrainHeight(rSpec.x, rSpec.z);
        const block = cityBlockModel.clone(true);
        block.scale.set(1.5, 1.5, 1.5);
        block.position.set(rSpec.x, rBaseY + 0.05, rSpec.z);
        block.rotation.y = rSpec.rot;
        modulesGroup.add(block);

        // 4 individual house cluster boxes so streets and courtyard are 100% flyable!
        const subOffsets = [
          { ox: -40, oz: -40 },
          { ox: 40, oz: -40 },
          { ox: -40, oz: 40 },
          { ox: 40, oz: 40 }
        ];
        subOffsets.forEach(so => {
          const houseBox = {
            x: rSpec.x + so.ox,
            z: rSpec.z + so.oz,
            w: 42,
            d: 42,
            h: 15.0,
            baseY: rBaseY,
            type: 'residential_house'
          };
          this.buildingBoxes.push(houseBox);
          this.addBuildingToSpatialIndex(houseBox);
        });

        this.inspectionTargets.push({
          name: `Residential Neighborhood Community #${idx + 1}`,
          position: new THREE.Vector3(rSpec.x, rBaseY + 30, rSpec.z),
          inspected: false
        });
      });
    }

    // 4. INDUSTRIAL LOGISTICS YARDS: Warehouses, freight containers, and cranes
    if (industrialYardModel) {
      const industrialZones = [
        { x: 650, z: -500, rot: 0, name: 'North Cargo Logistics Yard' },
        { x: 850, z: -650, rot: Math.PI / 2, name: 'South Freight Terminal Yard' },
        { x: -480, z: 520, rot: 0, name: 'Canyon Heavy Freight Logistics Yard' }
      ];

      industrialZones.forEach(iSpec => {
        const iBaseY = this.getTerrainHeight(iSpec.x, iSpec.z);
        const yard = industrialYardModel.clone(true);
        yard.scale.set(2.2, 2.2, 2.2);
        yard.position.set(iSpec.x, iBaseY + 0.05, iSpec.z);
        yard.rotation.y = iSpec.rot;
        modulesGroup.add(yard);

        // Warehouse building collider within the yard, leaving open runway/driveway clear
        const bBox = {
          x: iSpec.x - 15,
          z: iSpec.z,
          w: 48,
          d: 38,
          h: 18.0,
          baseY: iBaseY,
          type: 'industrial_warehouse'
        };
        this.buildingBoxes.push(bBox);
        this.addBuildingToSpatialIndex(bBox);

        this.inspectionTargets.push({
          name: iSpec.name,
          position: new THREE.Vector3(iSpec.x, iBaseY + 22, iSpec.z),
          inspected: false
        });
      });
    }

    // 5. WATERFRONT PROMENADE & DOCKS
    if (waterfrontModel) {
      const docks = [
        { x: 720, z: -100, rot: 0 },
        { x: 720, z: 380, rot: 0 }
      ];

      docks.forEach((dSpec, idx) => {
        const dBaseY = this.getTerrainHeight(dSpec.x, dSpec.z);
        const wf = waterfrontModel.clone(true);
        wf.scale.set(2.2, 1.5, 2.2);
        wf.position.set(dSpec.x, dBaseY + 0.1, dSpec.z);
        wf.rotation.y = dSpec.rot;
        modulesGroup.add(wf);

        this.inspectionTargets.push({
          name: `Waterfront Promenade Dock #${idx + 1}`,
          position: new THREE.Vector3(dSpec.x, dBaseY + 5, dSpec.z),
          inspected: false
        });
      });
    }

    // 6. URBAN CIVIC PARKS
    if (parkModel) {
      const parks = [
        { x: -380, z: 0, rot: 0 },
        { x: -180, z: 350, rot: Math.PI / 2 },
        { x: -500, z: -150, rot: 0 }
      ];

      parks.forEach(pSpec => {
        const pBaseY = this.getTerrainHeight(pSpec.x, pSpec.z);
        const pk = parkModel.clone(true);
        pk.scale.set(2.5, 1.8, 2.5);
        pk.position.set(pSpec.x, pBaseY + 0.1, pSpec.z);
        pk.rotation.y = pSpec.rot;
        modulesGroup.add(pk);
      });
    }

    // 7. ROOFTOP LANDING ZONES (Mounted on Downtown High-Rise Towers)
    if (rooftopPadModel) {
      const rooftopTowers = [
        { x: -180, y: 140, z: -180 },
        { x: 180, y: 125, z: -180 },
        { x: -180, y: 110, z: 180 },
        { x: 180, y: 135.5, z: 180 }
      ];

      rooftopTowers.forEach(rSpec => {
        const tBaseY = this.getTerrainHeight(rSpec.x, rSpec.z);
        const rPad = rooftopPadModel.clone(true);
        rPad.scale.set(1.4, 1.2, 1.4);
        rPad.position.set(rSpec.x, tBaseY + rSpec.y + 0.1, rSpec.z);
        modulesGroup.add(rPad);

        this.helipads.push(new THREE.Vector3(rSpec.x, tBaseY + rSpec.y + 0.6, rSpec.z));
      });
    }

    // 8. AIRPORT DISTRICT FACILITIES
    if (airportModel) {
      const aBaseY = this.getTerrainHeight(-120, 1180);
      const apt = airportModel.clone(true);
      apt.scale.set(2.0, 1.8, 2.0);
      apt.position.set(-120, aBaseY + 0.05, 1180);
      modulesGroup.add(apt);

      const bBox = {
        x: -120,
        z: 1180,
        w: 140,
        d: 140,
        h: 28.8,
        baseY: aBaseY,
        type: 'airport_facility'
      };
      this.buildingBoxes.push(bBox);
      this.addBuildingToSpatialIndex(bBox);
    }

    this.group.add(modulesGroup);
    this.buildSpatialIndex();
    console.log('✅ [DailyUseModules] All house blocks, bridges, fly-through tunnels, industrial yards, waterfront, and parks placed with organic 3D elevations across 5 biomes!');
  }

  // =========================================================================
  // 12. INFINITE FUSION WORLD ENGINE (Merges GM Bigcity & City Map)
  // =========================================================================
  loadInfiniteFusionTemplates() {
    if (!this.gltfLoader) {
      console.warn('[InfiniteFusion] GLTFLoader unavailable. Running procedural city only.');
      return;
    }

    const loadTemplatePromise = (key, url, scale) => {
      return new Promise((resolve) => {
        this.gltfLoader.load(
          url,
          (gltf) => {
            const root = gltf.scene;
            root.scale.setScalar(scale);
            root.updateMatrixWorld(true);

            // 1. STRICT MOUNTAIN & TERRAIN PURGE: Discard any mesh with mountain materials or huge footprints
            const toRemove = [];
            root.traverse(child => {
              if (child.isMesh) {
                const matName = (child.material?.name || '').toLowerCase();
                const mBox = new THREE.Box3().setFromObject(child);
                const sz = new THREE.Vector3();
                mBox.getSize(sz);

                // Any mesh with footprint > 350m or terrain/mountain material is an elevated landform
                const isMountain = sz.x > 350 || sz.z > 350 ||
                  /merged_materials|material_[1234]_|material_28|material_75|material_100|material_103|material_110|terrain|mountain|rock|hill|cliff|ground/i.test(matName);
                if (isMountain) {
                  toRemove.push(child);
                }
              }
            });
            toRemove.forEach(m => {
              if (m.parent) m.parent.remove(m);
              if (m.geometry) m.geometry.dispose();
              if (m.material) {
                if (Array.isArray(m.material)) m.material.forEach(mat => mat.dispose());
                else m.material.dispose();
              }
            });

            // 2. CENTER HORIZONTALLY & GROUND AT Y = 0.0m
            root.updateMatrixWorld(true);
            const box = new THREE.Box3().setFromObject(root);
            const center = box.getCenter(new THREE.Vector3());
            root.position.set(-center.x, -box.min.y, -center.z);
            root.updateMatrixWorld(true);

            // 3. FAST LAPTOP RENDERING OPTIMIZATIONS (Solid 60 FPS)
            root.traverse(o => {
              if (o.isMesh) {
                o.castShadow = false; // Bypass expensive shadow pass on thousands of background building triangles
                o.receiveShadow = true;
                o.frustumCulled = true; // High-performance frustum culling
                o.matrixAutoUpdate = false; // Freeze static transforms
                o.updateMatrix();
                if (o.material) {
                  o.material.side = THREE.FrontSide;
                  o.material.roughness = 0.85;
                  o.material.metalness = 0.15;
                  o.material.precision = 'mediump';
                }
              }
            });

            // 4. Extract building collision footprints only for authentic buildings
            const bBoxes = [];
            root.traverse(child => {
              if (child.isMesh) {
                const mBox = new THREE.Box3().setFromObject(child);
                const sz = new THREE.Vector3();
                const ct = new THREE.Vector3();
                mBox.getSize(sz);
                mBox.getCenter(ct);
                // Only consider substantial building structures
                if (sz.y > 6 && sz.x > 8 && sz.z > 8 && sz.x < 350 && sz.z < 350) {
                  bBoxes.push({
                    center: ct,
                    halfExtents: new THREE.Vector3(sz.x / 2, sz.y / 2, sz.z / 2),
                    height: sz.y
                  });
                }
              }
            });

            this.fusionTemplates[key] = root;
            this.fusionBoxes[key] = bBoxes;
            console.log(`[InfiniteFusion] Template '${key}' loaded with ${bBoxes.length} pure building colliders (all mountains removed).`);
            resolve(root);
          },
          undefined,
          (err) => {
            console.warn(`[InfiniteFusion] Failed loading template '${key}' from ${url}:`, err);
            resolve(null);
          }
        );
      });
    };

    Promise.all([
      loadTemplatePromise('bigcity', 'source_assets/gm_bigcity/scene.gltf', 1.0),
      loadTemplatePromise('citymap', 'source_assets/city_map/scene.gltf', 0.06)
    ]).then(() => {
      if (this.fusionTemplates.bigcity || this.fusionTemplates.citymap) {
        this.fusionTemplatesLoaded = true;

        // Place a permanent, flat skyscraper district at the former mountain zone (-950, 0, -650)
        if (this.fusionTemplates.citymap) {
          const cityMapCore = this.fusionTemplates.citymap.clone(true);
          cityMapCore.position.set(-950, 0, -650);
          this.fusionGroup.add(cityMapCore);

          this.fusionBoxes.citymap.forEach(box => {
            const worldCenter = box.center.clone().add(new THREE.Vector3(-950, 0, -650));
            const cBox = {
              x: worldCenter.x,
              z: worldCenter.z,
              w: box.halfExtents.x * 2,
              d: box.halfExtents.z * 2,
              h: box.height,
              baseY: 0,
              type: 'citymap_skyscraper'
            };
            this.buildingBoxes.push(cBox);
            this.addBuildingToSpatialIndex(cBox);
          });
        }

        // Place a permanent, flat skyscraper district at the eastern metropolis zone (1100, 0, -650)
        if (this.fusionTemplates.bigcity) {
          const bigcityCore = this.fusionTemplates.bigcity.clone(true);
          bigcityCore.position.set(1100, 0, -650);
          this.fusionGroup.add(bigcityCore);

          this.fusionBoxes.bigcity.forEach(box => {
            const worldCenter = box.center.clone().add(new THREE.Vector3(1100, 0, -650));
            const cBox = {
              x: worldCenter.x,
              z: worldCenter.z,
              w: box.halfExtents.x * 2,
              d: box.halfExtents.z * 2,
              h: box.height,
              baseY: 0,
              type: 'bigcity_skyscraper'
            };
            this.buildingBoxes.push(cBox);
            this.addBuildingToSpatialIndex(cBox);
          });
        }

        console.log('[InfiniteFusion] Map merge complete! All building types placed at Y=0 on flat ground. Streaming surrounding infinite districts...');
        this.streamAround(new THREE.Vector3(0, 0, 0));
      }
    });
  }

  hashCoord(x, z, seed = this.FUSION_SEED) {
    let n = (x * 374761393 + z * 668265263 + seed * 69069) | 0;
    n = (n ^ (n >>> 13)) * 1274126177 | 0;
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }

  tileRand(tx, tz, k = 0) {
    return this.hashCoord(tx * 31 + k, tz * 47 - k, this.FUSION_SEED);
  }

  createTile(tx, tz) {
    const key = `${tx},${tz}`;
    if (this.tileMap.has(key)) return;

    // Center tile (0, 0) is reserved for Downtown Plaza, Airport Runway, Stadium, Marina & Helipads
    if (tx === 0 && tz === 0) return;

    if (!this.fusionTemplatesLoaded) return;

    const tileBaseY = this.getTerrainHeight(tx * this.TILE_SIZE, tz * this.TILE_SIZE);
    const g = new THREE.Group();
    g.position.set(tx * this.TILE_SIZE, tileBaseY, tz * this.TILE_SIZE);
    g.userData = { tx, tz, key, tileBaseY };

    const r = this.tileRand(tx, tz, 0);
    const useBig = (r < 0.48 && this.fusionTemplates.bigcity) || !this.fusionTemplates.citymap;
    const districtType = useBig ? 'bigcity' : 'citymap';
    const template = this.fusionTemplates[districtType] || this.fusionTemplates.bigcity || this.fusionTemplates.citymap;
    if (!template) return;

    const m = template.clone(true);
    const rotAngles = [0, Math.PI / 2, Math.PI, Math.PI * 1.5];
    const rotIdx = Math.floor(this.tileRand(tx, tz, 4) * 4);
    const rot = rotAngles[rotIdx];
    m.rotation.y = rot;

    const mirror = this.tileRand(tx, tz, 9) > 0.52;
    if (mirror) m.scale.x *= -1;

    const s = 0.90 + this.tileRand(tx, tz, 12) * 0.22;
    m.scale.multiplyScalar(s);
    m.position.y = 0;

    // For tile (0, 1), offset slightly to preserve aircraft glide path for Runway 09L/27R
    if (tx === 0 && tz === 1) {
      m.position.x += 160;
    }

    g.add(m);

    // Seam Infrastructure: 44m wide connecting highways with luminous yellow lines
    const roadMat = new THREE.MeshStandardMaterial({ color: 0x1b2025, roughness: 0.92 });
    const lineMat = new THREE.MeshBasicMaterial({ color: 0xc8b85a });
    const roadW = 44;
    for (const axis of [0, 1]) {
      const geo = new THREE.BoxGeometry(axis ? this.TILE_SIZE : roadW, 1.8, axis ? roadW : this.TILE_SIZE);
      const road = new THREE.Mesh(geo, roadMat);
      road.position.y = -0.9;
      road.receiveShadow = true;
      g.add(road);

      const lg = new THREE.BoxGeometry(axis ? this.TILE_SIZE : 2, 0.15, axis ? 2 : this.TILE_SIZE);
      const line = new THREE.Mesh(lg, lineMat);
      line.position.y = 0.1;
      g.add(line);
    }

    // Procedural Green Parks & Trees
    if (this.tileRand(tx, tz, 20) < 0.24) {
      const parkRadius = 140 + this.tileRand(tx, tz, 21) * 110;
      const park = new THREE.Mesh(
        new THREE.CircleGeometry(parkRadius, 24),
        new THREE.MeshStandardMaterial({ color: 0x22482c, roughness: 0.95 })
      );
      park.rotation.x = -Math.PI / 2;
      const px = -this.TILE_SIZE * 0.25 + this.tileRand(tx, tz, 22) * this.TILE_SIZE * 0.5;
      const pz = -this.TILE_SIZE * 0.25 + this.tileRand(tx, tz, 23) * this.TILE_SIZE * 0.5;
      park.position.set(px, 0.8, pz);
      park.receiveShadow = true;
      g.add(park);

      const trunkGeo = new THREE.CylinderGeometry(1.6, 2.4, 18, 6);
      const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4a3221, roughness: 0.9 });
      const crownGeo = new THREE.IcosahedronGeometry(12, 1);
      const crownMat = new THREE.MeshStandardMaterial({ color: 0x2b6b35, roughness: 0.85 });

      for (let i = 0; i < 10; i++) {
        const toffX = (this.tileRand(tx, tz, 30 + i) - 0.5) * parkRadius * 1.3;
        const toffZ = (this.tileRand(tx, tz, 50 + i) - 0.5) * parkRadius * 1.3;
        const trunk = new THREE.Mesh(trunkGeo, trunkMat);
        trunk.position.set(px + toffX, 9, pz + toffZ);
        trunk.castShadow = true;
        g.add(trunk);

        const crown = new THREE.Mesh(crownGeo, crownMat);
        crown.position.set(px + toffX, 22, pz + toffZ);
        crown.castShadow = true;
        g.add(crown);
      }
    }

    // Aerial Ring Gates / Mission Waypoints for FPV practice
    if (this.tileRand(tx, tz, 80) < 0.25) {
      const pts = [
        [-this.TILE_SIZE * 0.35, 95 + this.tileRand(tx, tz, 81) * 55, 0],
        [this.TILE_SIZE * 0.35, 95 + this.tileRand(tx, tz, 82) * 55, 0],
        [0, 105 + this.tileRand(tx, tz, 83) * 50, -this.TILE_SIZE * 0.35],
        [0, 105 + this.tileRand(tx, tz, 84) * 50, this.TILE_SIZE * 0.35]
      ];
      const ringGeo = new THREE.TorusGeometry(26, 3.2, 12, 32);
      const ringMat = new THREE.MeshBasicMaterial({ color: 0x00f2fe });
      pts.forEach(([rx, ry, rz], ringIdx) => {
        const ring = new THREE.Mesh(ringGeo, ringMat);
        ring.rotation.x = Math.PI / 2;
        ring.position.set(rx, ry, rz);
        g.add(ring);

        const worldTargetPos = new THREE.Vector3(
          tx * this.TILE_SIZE + rx,
          ry,
          tz * this.TILE_SIZE + rz
        );
        this.inspectionTargets.push({
          name: `District [${tx},${tz}] Aerial Gate #${ringIdx + 1}`,
          position: worldTargetPos,
          inspected: false,
          tileKey: key
        });
      });
    }

    // Transform and register collision boxes
    const tileBoxes = [];
    const rawBoxes = this.fusionBoxes[districtType] || [];
    const cos = Math.cos(rot);
    const sin = Math.sin(rot);
    const sx = m.scale.x;
    const sy = m.scale.y;
    const sz = m.scale.z;
    const offX = m.position.x;
    const offZ = m.position.z;

    for (let i = 0; i < rawBoxes.length; i++) {
      const rb = rawBoxes[i];
      const cx = rb.center.x * sx;
      const cy = rb.center.y * sy;
      const cz = rb.center.z * sz;

      const rotX = cx * cos - cz * sin;
      const rotZ = cx * sin + cz * cos;

      const worldX = tx * this.TILE_SIZE + offX + rotX;
      const worldZ = tz * this.TILE_SIZE + offZ + rotZ;

      const ex = Math.abs(rb.halfExtents.x * sx);
      const ey = Math.abs(rb.halfExtents.y * sy);
      const ez = Math.abs(rb.halfExtents.z * sz);

      const worldEx = Math.abs(ex * cos) + Math.abs(ez * sin);
      const worldEz = Math.abs(ex * sin) + Math.abs(ez * cos);

      const boxItem = {
        x: worldX,
        z: worldZ,
        w: worldEx * 2,
        d: worldEz * 2,
        h: Math.max(12, cy + ey),
        baseY: tileBaseY,
        type: 'fusion_' + districtType,
        tileKey: key
      };

      this.buildingBoxes.push(boxItem);
      this.addBuildingToSpatialIndex(boxItem);
      tileBoxes.push(boxItem);
    }

    this.tileBuildingBoxes.set(key, tileBoxes);
    this.tileMap.set(key, g);
    this.fusionGroup.add(g);
  }

  removeFarTiles(cx, cz) {
    for (const [key, g] of this.tileMap) {
      const dx = Math.abs(g.userData.tx - cx);
      const dz = Math.abs(g.userData.tz - cz);
      if (dx > this.UNLOAD_RADIUS || dz > this.UNLOAD_RADIUS) {
        this.fusionGroup.remove(g);

        // Clean up collision boxes
        const boxes = this.tileBuildingBoxes.get(key);
        if (boxes) {
          for (let i = 0; i < boxes.length; i++) {
            const b = boxes[i];
            this.removeBuildingFromSpatialIndex(b);
            const bIdx = this.buildingBoxes.indexOf(b);
            if (bIdx !== -1) {
              this.buildingBoxes.splice(bIdx, 1);
            }
          }
          this.tileBuildingBoxes.delete(key);
        }

        // Clean up inspection targets
        this.inspectionTargets = this.inspectionTargets.filter(t => t.tileKey !== key);
        this.tileMap.delete(key);
      }
    }
  }

  streamAround(pos) {
    const cx = Math.floor(pos.x / this.TILE_SIZE);
    const cz = Math.floor(pos.z / this.TILE_SIZE);

    for (let x = -this.ACTIVE_RADIUS; x <= this.ACTIVE_RADIUS; x++) {
      for (let z = -this.ACTIVE_RADIUS; z <= this.ACTIVE_RADIUS; z++) {
        this.createTile(cx + x, cz + z);
      }
    }
    this.removeFarTiles(cx, cz);
  }

  getDistrictInfo(x, z) {
    const tx = Math.floor(x / this.TILE_SIZE);
    const tz = Math.floor(z / this.TILE_SIZE);
    if (tx === 0 && tz === 0) {
      return { tx: 0, tz: 0, name: 'Downtown Plaza & Airport Hub', type: 'central' };
    }
    const r = this.tileRand(tx, tz, 0);
    const type = r < 0.48 ? 'GM Bigcity' : 'City Map';
    return { tx, tz, name: `District [${tx},${tz}] (${type})`, type };
  }

  update(dt, time, dronePos) {
    // 1. Animate Wind Turbines
    const spinRate = dt * 1.8;
    for (let i = 0; i < this.windTurbines.length; i++) {
      this.windTurbines[i].rotation.z += spinRate;
    }

    // 2. Animate Water Canal Waves
    if (this.waterMesh && this.waterPositions && this.waterInitPositions) {
      const pos = this.waterPositions.array;
      const init = this.waterInitPositions;
      const t = time * 0.002;
      for (let i = 1; i < pos.length; i += 3) {
        pos[i] = init[i] + Math.sin(t + init[i - 1] * 0.05 + init[i + 1] * 0.05) * 0.35;
      }
      this.waterPositions.needsUpdate = true;
    }

    // 3. Blink Skyscraper & Obstacle Hazard Beacons
    const beaconState = Math.sin(time * 0.006) > 0;
    for (let i = 0; i < this.beaconLights.length; i++) {
      this.beaconLights[i].visible = beaconState;
    }

    // 4. Animate Airport Radar Dishes
    for (let i = 0; i < this.radarDishes.length; i++) {
      this.radarDishes[i].rotation.y += dt * 1.5;
    }

    // 5. Rotate Marina Lighthouse Searchlight Beam
    if (this.lighthouseBeam) {
      this.lighthouseBeam.rotation.y += dt * 0.8;
    }

    // 6. Dynamic Biome Detection & Infinite Fusion Tile Streaming
    const currentPos = dronePos || (typeof window !== 'undefined' && window.dronePhysics ? window.dronePhysics.position : null);
    if (currentPos) {
      this.currentDistrictName = this.getBiomeName(currentPos.x, currentPos.z);
    }
    if (currentPos && this.fusionTemplatesLoaded) {
      if (!this.lastStreamTime || (time - this.lastStreamTime) > 300) {
        this.lastStreamTime = time;
        const cx = Math.floor(currentPos.x / this.TILE_SIZE);
        const cz = Math.floor(currentPos.z / this.TILE_SIZE);
        if (cx !== this.lastStreamGrid.cx || cz !== this.lastStreamGrid.cz) {
          this.lastStreamGrid.cx = cx;
          this.lastStreamGrid.cz = cz;
          this.streamAround(currentPos);
        }
      }
    }
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = CityWorld;
} else if (typeof window !== 'undefined') {
  window.CityWorld = CityWorld;
}
