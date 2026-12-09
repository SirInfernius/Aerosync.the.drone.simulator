/**
 * real_app.js - Main Application Orchestrator for Real City Map Simulator
 * Integrates:
 * - CesiumJS with Google Photorealistic 3D Tiles
 * - Real East-North-Up (ENU) tangent physics coordinate system
 * - Real Collision System for solid land, rooftops, and building walls
 * - Walking Person avatar & 6-DoF Drone flight takeoff
 * - First page State & City search and live geocoding
 */

class RealCitySimulatorApp {
  constructor() {
    this.containerId = 'cesiumContainer';
    this.apiKey = '';
    this.viewer = null;
    this.tileset = null;

    // Subsystems
    this.collisionSystem = null;
    this.characterController = null;
    this.droneController = null;
    this.map2d = null;
    this.audio = null;
    this.ui = null;

    this.currentCity = REAL_CITY_DATABASE[0];
    this.activeMode = 'person'; // 'person' or 'drone'
    this.isReady = false;
    this.lastTime = performance.now();

    // Solid Launch Pad entity in Cesium
    this.launchPadEntity = null;

    this.init();
  }

  init() {
    if (typeof Cesium === 'undefined') {
      console.error('[RealCityApp] CesiumJS library not found!');
      return;
    }

    if (Cesium.Ion) {
      Cesium.Ion.defaultAccessToken = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJub25jZSI6IkVaRHluOHR6UVloQ1RiYlMiLCJqdGkiOiJjMTFkMzQ5NS1kNjMwLTQxNjAtYmJkNC0wYzZkNTYzZGI2NmIiLCJpZCI6NDg4ODY3LCJzdWIiOiJMb3N0TWVlcmthdDUyNDciLCJpc3MiOiJodHRwczovL2FwaS5jZXNpdW0uY29tIiwiYXVkIjoiYWVyb3N5bmMiLCJpYXQiOjE3ODk1MzMyMjZ9.0DxxtjL8zfBr9YMbE9DQHuQYCQoBbv_5XVOLZakQln4';
    }

    // 1. Initialize High-Performance Cesium Viewer
    this.viewer = new Cesium.Viewer(this.containerId, {
      imageryProvider: false,
      baseLayerPicker: false,
      requestRenderMode: false,
      timeline: false,
      animation: false,
      homeButton: false,
      sceneModePicker: false,
      navigationHelpButton: false,
      geocoder: false,
      fullscreenButton: false,
      infoBox: false,
      selectionIndicator: false,
      creditContainer: document.createElement('div')
    });

    // Disable default ellipsoid globe so photorealistic Google 3D Tiles render cleanly
    this.viewer.scene.globe.show = false;

    // Performance settings
    this.viewer.resolutionScale = Math.min(window.devicePixelRatio || 1.0, 1.25);
    this.viewer.scene.postProcessStages.fxaa.enabled = true;

    // 2. Load Google Photorealistic 3D Tileset
    const tilesetUrl = '';
    const tilesetOptions = {
      showCreditsOnScreen: false,
      maximumScreenSpaceError: 16,
      maximumMemoryUsage: 512,
      dynamicScreenSpaceError: true
    };

    const onTilesetReady = (tileset) => {
      this.tileset = tileset;
      this.isReady = true;
      console.log('✅ [RealCityApp] Google Photorealistic 3D Tiles successfully loaded!');
    };

    if (Cesium.Cesium3DTileset.fromUrl) {
      Cesium.Cesium3DTileset.fromUrl(tilesetUrl, tilesetOptions).then(tileset => {
        this.viewer.scene.primitives.add(tileset);
        onTilesetReady(tileset);
      }).catch(err => {
        console.warn('Tileset fromUrl fallback:', err);
      });
    } else {
      try {
        const tileset = this.viewer.scene.primitives.add(new Cesium.Cesium3DTileset({
          url: tilesetUrl,
          ...tilesetOptions
        }));
        if (tileset.readyPromise) {
          tileset.readyPromise.then(() => onTilesetReady(tileset));
        } else {
          onTilesetReady(tileset);
        }
      } catch (err) {
        console.error('Failed to add 3D tileset:', err);
      }
    }

    // 3. Initialize Physics, Audio & Controllers
    this.collisionSystem = new RealCollisionSystem(this.viewer, this.tileset);
    this.audio = new CityAudio();
    this.characterController = new RealCharacterController(this.viewer, this.collisionSystem, this.audio);
    this.droneController = new RealDroneController(this.viewer, this.collisionSystem, this.audio);

    // Initialize 2D Interactive Map with Place Naming from Net
    if (typeof RealMap2D !== 'undefined') {
      try {
        this.map2d = new RealMap2D('map2d-container');
        this.map2d.onLocationSelect = (lon, lat) => {
          this.teleportToCoords(lon, lat);
        };
      } catch (err) {
        console.warn('[RealApp] RealMap2D init warning:', err);
      }
    }

    // 4. Connect Collision Alerts to UI
    this.collisionSystem.onImpact((data) => {
      if (this.ui) {
        this.ui.triggerCollisionAlert(data);
      }
    });

    // 5. Initialize UI Manager
    this.ui = new RealUIManager(this);

    // 6. Global Keys & Audio Unlock
    this.setupGlobalEvents();

    // 7. Start Simulation Loop
    this.startLoop();
  }

  setupGlobalEvents() {
    window.addEventListener('keydown', (e) => {
      if (document.activeElement && document.activeElement.tagName === 'INPUT') return;
      if (e.code === 'KeyF') {
        this.toggleMode();
      }
      if (e.code === 'KeyR') {
        this.resetPlayer();
      }
    });

    const unlockAudio = () => {
      if (this.audio) this.audio.ensureContext();
      window.removeEventListener('click', unlockAudio);
      window.removeEventListener('keydown', unlockAudio);
    };
    window.addEventListener('click', unlockAudio);
    window.addEventListener('keydown', unlockAudio);
  }

  loadCity(citySpec, initialMode = 'person') {
    this.currentCity = citySpec;
    this.activeMode = initialMode;

    // 1. Update ENU coordinate frame in Collision Engine
    this.collisionSystem.setCoordinateFrame(citySpec.lon, citySpec.lat, citySpec.baseHeight);

    // Update 2D Map with place naming and landmarks
    if (this.map2d) {
      this.map2d.setCity(citySpec);
    }

    // 2. Build Solid Launch Pad on the real street / plaza
    this.createSolidLaunchPad(citySpec);

    // 3. Smooth Cinematic Fly-To camera transition to the real city
    this.viewer.camera.flyTo({
      destination: Cesium.Cartesian3.fromDegrees(
        citySpec.lon,
        citySpec.lat,
        citySpec.baseHeight + (citySpec.range || 120)
      ),
      orientation: {
        heading: Cesium.Math.toRadians(citySpec.heading || 0),
        pitch: Cesium.Math.toRadians(citySpec.pitch || -22),
        roll: 0.0
      },
      duration: 2.2,
      complete: () => {
        // Spawn active controller
        const spawnX = 0;
        const spawnY = 0;
        const spawnZ = 0.5;

        this.characterController.spawnAt(spawnX, spawnY, spawnZ);
        this.droneController.spawnAt(spawnX, spawnY, spawnZ);

        this.applyModeVisibility();
      }
    });
  }

  createSolidLaunchPad(citySpec) {
    if (this.launchPadEntity) {
      this.viewer.entities.remove(this.launchPadEntity);
    }

    const padSpec = citySpec.solidLaunchPad || {
      lon: citySpec.lon,
      lat: citySpec.lat,
      heightOffset: 0.8,
      radius: 12.0
    };

    const padPos = Cesium.Cartesian3.fromDegrees(
      padSpec.lon,
      padSpec.lat,
      citySpec.baseHeight + padSpec.heightOffset
    );

    // Visual Solid Launch Platform
    this.launchPadEntity = this.viewer.entities.add({
      name: 'Real_Solid_Launchpad_Platform',
      position: padPos,
      cylinder: {
        length: 0.4,
        topRadius: padSpec.radius,
        bottomRadius: padSpec.radius + 0.5,
        material: Cesium.Color.fromCssColorString('#1e293b'),
        outline: true,
        outlineColor: Cesium.Color.fromCssColorString('#facc15')
      }
    });
  }

  toggleMode() {
    if (this.activeMode === 'person') {
      // Transition from Walking Person to Drone Takeoff
      const pos = this.characterController.pos;
      this.activeMode = 'drone';
      this.droneController.spawnAt(pos.x, pos.y, pos.z);
      this.droneController.yaw = this.characterController.yaw;
      this.droneController.armAndTakeoff();
    } else {
      // Transition from Drone to Walking Person
      const pos = this.droneController.pos;
      this.activeMode = 'person';
      this.characterController.spawnAt(pos.x, pos.y, pos.z);
      this.characterController.yaw = this.droneController.yaw;
      if (this.audio) this.audio.stopDroneSound();
    }
    this.applyModeVisibility();
  }

  applyModeVisibility() {
    if (this.activeMode === 'person') {
      this.characterController.setVisible(true);
      this.droneController.setVisible(false);
    } else {
      this.characterController.setVisible(false);
      this.droneController.setVisible(true);
    }
  }

  resetPlayer() {
    this.characterController.spawnAt(0, 0, 0.5);
    this.droneController.spawnAt(0, 0, 0.5);
  }

  teleportToCoords(lon, lat) {
    if (!this.collisionSystem) return;
    const baseHeight = this.currentCity ? (this.currentCity.baseHeight || 10) : 10;
    this.collisionSystem.setCoordinateFrame(lon, lat, baseHeight);
    this.viewer.camera.flyTo({
      destination: Cesium.Cartesian3.fromDegrees(lon, lat, baseHeight + 50),
      orientation: {
        heading: 0,
        pitch: Cesium.Math.toRadians(-25),
        roll: 0
      },
      duration: 1.5,
      complete: () => {
        if (this.activeMode === 'drone') {
          this.droneController.spawnAt(0, 0, 8);
        } else {
          this.characterController.spawnAt(0, 0, 0.5);
        }
      }
    });
  }

  startLoop() {
    const loop = (now) => {
      requestAnimationFrame(loop);

      const dt = Math.min(0.08, (now - this.lastTime) / 1000.0);
      this.lastTime = now;

      if (this.isReady) {
        let currentPos = null;
        let currentVel = null;
        let currentYaw = 0;

        if (this.activeMode === 'person') {
          this.characterController.update(dt);
          currentPos = this.characterController.pos;
          currentVel = this.characterController.vel;
          currentYaw = this.characterController.yaw;
        } else {
          this.droneController.update(dt);
          currentPos = this.droneController.pos;
          currentVel = this.droneController.vel;
          currentYaw = this.droneController.yaw;
        }

        // Gather Telemetry & Feed 2D Map
        if (currentPos) {
          const worldPos = this.collisionSystem.localToWorld(currentPos.x, currentPos.y, currentPos.z);
          const carto = Cesium.Cartographic.fromCartesian(worldPos);
          const lonDeg = Cesium.Math.toDegrees(carto.longitude);
          const latDeg = Cesium.Math.toDegrees(carto.latitude);
          const headingDeg = Cesium.Math.toDegrees(currentYaw || 0);
          const altitude = Math.max(0, currentPos.z);

          // Real-time 2D Map Synchronization
          if (this.map2d) {
            this.map2d.updatePosition(lonDeg, latDeg, headingDeg, altitude);
          }

          if (this.ui) {
            this.ui.updateHUD({
              mode: this.activeMode,
              flightMode: this.droneController ? this.droneController.flightMode : 'normal',
              cameraView: this.droneController ? this.droneController.cameraView : 'chase',
              gimbalPitch: this.droneController ? this.droneController.gimbalPitch : 0,
              rthActive: this.droneController ? this.droneController.rthActive : false,
              pos: currentPos,
              speed: Math.hypot(currentVel.x, currentVel.y),
              altitude: altitude,
              yaw: currentYaw,
              isRoof: currentPos.z > 6.0,
              carto: carto
            });
          }
        }
      }
    };

    requestAnimationFrame(loop);
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.app = new RealCitySimulatorApp();
});

if (typeof module !== 'undefined' && module.exports) {
  module.exports = RealCitySimulatorApp;
}
