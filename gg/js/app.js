/**
 * Main FPV Drone Simulator Application Entry Point
 */

class FpvApp {
  constructor() {
    this.container = document.getElementById('canvas-container');
    this.osdCanvas = document.getElementById('osd-canvas');
    
    // Core Subsystems
    this.scene = null;
    this.camera = null;
    this.renderer = null;

    this.physics = null;
    this.droneModel = null;
    this.environment = null;
    this.stuntDetector = null;
    this.virtualJoy = null;
    this.remoteSync = null;
    this.inputManager = null;
    this.audio = null;
    this.osd = null;
    this.ui = null;

    this.cameraMode = 'fpv'; // 'fpv' or 'chase'
    this.lastTime = performance.now();
    this.telemetryTimer = 0;

    this.init();
  }

  init() {
    // 1. Three.js Scene & Renderer
    this.scene = new THREE.Scene();

    this.camera = new THREE.PerspectiveCamera(
      95, // Wide FPV FOV
      window.innerWidth / window.innerHeight,
      0.05,
      1200
    );

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance'
    });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;

    this.container.appendChild(this.renderer.domElement);

    // 2. Physics & Stunts
    this.physics = new DronePhysics();
    this.stuntDetector = new StuntDetector(this.physics);

    // 3. 3D World & Drone Model
    this.environment = new Environment(this.scene);
    this.droneModel = new DroneModel(this.scene);

    // 4. Multi-Touch Joysticks (Visible for touch screens or mobile)
    this.virtualJoy = new MultiTouchJoy({
      container: document.getElementById('touch-controls-wrapper'),
      springThrottle: true
    });

    // 5. Remote Sync (Phone pairing over WebSocket)
    this.remoteSync = new RemoteSync({
      role: 'simulator',
      room: 'fpv-quad-1'
    });

    // 6. Unified Input Manager
    this.inputManager = new InputManager({
      physics: this.physics,
      remoteSync: this.remoteSync,
      virtualJoy: this.virtualJoy
    });

    this.inputManager.onCameraToggle = () => {
      this.cameraMode = this.cameraMode === 'fpv' ? 'chase' : 'fpv';
      if (this.ui) this.ui.setCameraMode(this.cameraMode);
    };

    this.inputManager.onModeToggle = () => {
      const modes = ['arcade', 'angle', 'acro'];
      const nextIdx = (modes.indexOf(this.physics.flightMode) + 1) % modes.length;
      const nextMode = modes[nextIdx];
      this.physics.setFlightMode(nextMode);
      if (this.ui) this.ui.setFlightMode(nextMode);
    };

    this.inputManager.onReset = () => this.resetDrone();

    // 7. Audio & OSD
    this.audio = new DroneAudio();
    this.osd = new FpvOSD(this.osdCanvas);

    // Stunt Callback
    this.stuntDetector.onStuntDetected = (stuntEvent) => {
      this.osd.showStunt(stuntEvent);
      if (stuntEvent.name.includes('GATE')) {
        this.audio.playGateChime();
      } else {
        this.audio.playStuntFanfare();
      }
    };

    // 8. UI Manager
    this.ui = new UIManager(this);

    this.remoteSync.onStatusChange = (statusText, isConnected) => {
      this.ui.updateRemoteStatus(statusText, isConnected);
    };

    // Window Resize Handler
    window.addEventListener('resize', () => this.onResize());

    // Start Simulation Loop
    requestAnimationFrame((t) => this.loop(t));
  }

  resetDrone() {
    this.physics.reset();
  }

  onResize() {
    const width = window.innerWidth;
    const height = window.innerHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  loop(timestamp) {
    requestAnimationFrame((t) => this.loop(t));

    const dt = Math.min((timestamp - this.lastTime) / 1000, 0.05);
    this.lastTime = timestamp;

    // 1. Get Controls Input
    const controls = this.inputManager.update(dt);

    // 2. Step Drone Physics
    const prevCrashed = this.physics.isCrashed;
    this.physics.update(dt, controls, this.environment.colliders);

    // Play crash SFX on transition
    if (!prevCrashed && this.physics.isCrashed) {
      this.audio.playCrashSound();
    }

    // 3. Update Stunt Detector & Environment Gates / Turbines / Waves
    this.stuntDetector.update(dt);
    this.environment.update(dt, this.physics.position, this.physics.velocity, this.stuntDetector);

    // 4. Update 3D Drone Model
    this.droneModel.update(this.physics, dt);

    // 5. Update Camera Position & Orientation
    this.updateCamera();

    // 6. Update Audio Engine
    this.audio.update(this.physics);

    // 7. Update Betaflight OSD Canvas
    this.osd.update(dt, this.physics, this.stuntDetector, this.cameraMode);

    // 8. Broadcast Telemetry to Phone Remote at ~20Hz
    this.telemetryTimer += dt;
    if (this.telemetryTimer >= 0.05) {
      this.telemetryTimer = 0;
      this.sendTelemetryToRemote();
    }

    // 9. Render Scene
    this.renderer.render(this.scene, this.camera);
  }

  updateCamera() {
    if (this.cameraMode === 'fpv') {
      // FPV Cockpit view (FPV Camera placed at front with camera uptilt angle)
      this.droneModel.setVisible(false); // Hide own frame in FPV cockpit
      this.camera.fov = 95;
      this.camera.updateProjectionMatrix();

      const camTransform = this.physics.getCameraTransform(new THREE.Vector3(0, 0.04, -0.06));
      this.camera.position.copy(camTransform.position);
      this.camera.quaternion.copy(camTransform.quaternion);
    } else {
      // 3rd Person Chase Cam
      this.droneModel.setVisible(true);
      this.camera.fov = 75;
      this.camera.updateProjectionMatrix();

      // Position chase camera behind and slightly above drone in yaw orientation
      const yaw = this.physics.rotation.y;
      const dist = 1.6;
      const height = 0.55;

      const chaseOffset = new THREE.Vector3(
        Math.sin(yaw) * dist,
        height,
        Math.cos(yaw) * dist
      );

      const targetPos = this.physics.position.clone().add(chaseOffset);
      this.camera.position.lerp(targetPos, 0.25);
      this.camera.lookAt(this.physics.position.clone().add(new THREE.Vector3(0, 0.1, 0)));
    }
  }

  sendTelemetryToRemote() {
    if (!this.remoteSync || !this.remoteSync.isConnected) return;

    this.remoteSync.sendTelemetry({
      voltage: this.physics.battery.voltage.toFixed(2),
      percentage: Math.round(this.physics.battery.percentage),
      speedKmh: Math.round(this.physics.velocity.length() * 3.6),
      altitudeM: (this.physics.position.y).toFixed(1),
      flightMode: this.physics.flightMode,
      isArmed: this.physics.isArmed,
      isCrashed: this.physics.isCrashed,
      score: this.stuntDetector ? this.stuntDetector.score : 0,
      combo: this.stuntDetector ? this.stuntDetector.combo : 1
    });
  }
}

// Instantiate on load
window.addEventListener('DOMContentLoaded', () => {
  window.app = new FpvApp();
});
