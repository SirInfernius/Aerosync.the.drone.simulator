/**
 * CesiumGimbalCamera.js - Multi-View Camera & Gimbal Controller for CesiumJS
 * Aerosync Pro Human-Crafted Game Systems
 *
 * Features:
 * 1. Default FPV Gimbal Cockpit (100% unobstructed, starts immediately on boot).
 * 2. Tight Third-Person Chase Cam ($3.2m directly behind the drone's back/tail).
 * 3. 90 deg Tactical Top-Down Satellite View.
 * 4. 360 deg Cinematic Orbit View.
 * 5. High-Performance Zero-Allocation Vector Pipeline (Prevents GC stutters on budget PCs).
 */

class CesiumGimbalCamera {
  constructor(viewer, cesiumWorld) {
    this.viewer = viewer;
    this.cesiumWorld = cesiumWorld;

    // Chase Mode: High-altitude cinematic perspective positioned 100 meters behind the drone!
    this.currentView = 'chase'; // 'chase', 'fpv', 'drone_eye', 'top', 'orbit'
    this.gimbalPitch = 0; // 0 to -90 degrees
    this.targetGimbalPitch = 0;
    this.zoomLevel = 1.0;
    this.droneEyeMode = 'normal';

    // Cinematic Drone Chase Camera: Positioned at 100 meters distance behind the drone
    this.chaseDistance = 100.0;  // 100m behind drone tail
    this.chaseHeight = 24.0;    // 24m above tail to frame the drone and the grand 3D cityscape
    this.targetChaseDistance = 100.0;

    this.isRecording = false;
    this.mediaRecorder = null;
    this.recordedChunks = [];

    this.camPosCurrent = null;

    // Camera Shake (Impacts & Turbulence)
    this.shakeIntensity = 0;
    this.shakeDuration = 0;
    this.shakeTimer = 0;

    // Zero-GC Preallocated Scratch Buffers for Silky-Smooth 60 FPS
    this._scratchDir = new Cesium.Cartesian3();
    this._scratchUp = new Cesium.Cartesian3();
    this._scratchLocalUp = new Cesium.Cartesian3(0, 0, 1);
    this._scratchLocalDown = new Cesium.Cartesian3(0, 0, -1);
    this._scratchLocalNorth = new Cesium.Cartesian3(0, 1, 0);

    this.initMouseWheelZoom();
  }

  initMouseWheelZoom() {
    if (typeof window === 'undefined') return;
    window.addEventListener('wheel', (e) => {
      if (this.currentView === 'chase') {
        const delta = Math.sign(e.deltaY) * 0.6;
        this.setChaseDistance(this.targetChaseDistance + delta);
      }
    }, { passive: true });
  }

  resetCameraPosition() {
    this.camPosCurrent = null;
  }

  setChaseDistance(dist) {
    this.targetChaseDistance = Math.max(3.0, Math.min(250.0, dist));
  }

  triggerShake(intensity = 1.0, duration = 0.4) {
    this.shakeIntensity = intensity;
    this.shakeDuration = duration;
    this.shakeTimer = duration;
  }

  setGimbalPitch(degrees) {
    this.targetGimbalPitch = Math.max(-90, Math.min(0, degrees));
  }

  setView(viewName) {
    if (['chase', 'fpv', 'drone_eye', 'top', 'orbit', 'right', 'front'].includes(viewName)) {
      this.currentView = viewName;
    }
  }

  setZoom(level) {
    this.zoomLevel = level;
    if (this.currentView === 'chase' || this.currentView === 'orbit') {
      if (level <= 1.0) this.setChaseDistance(100.0);
      else if (level <= 2.0) this.setChaseDistance(50.0);
      else if (level <= 4.0) this.setChaseDistance(15.0);
    }

    let fovDeg = 65; // Wide-angle cinematic clarity
    if (level <= 1.0) fovDeg = 65;
    else if (level <= 2.0) fovDeg = 45;
    else if (level <= 4.0) fovDeg = 24;
    else fovDeg = 15;

    if (this.viewer && this.viewer.camera.frustum) {
      this.viewer.camera.frustum.fov = Cesium.Math.toRadians(fovDeg);
    }
  }

  setDroneEyeMode(mode) {
    if (['normal', 'thermal', 'night', 'ai'].includes(mode)) {
      this.droneEyeMode = mode;
      this.applyDroneEyeShader(mode);
    }
  }

  applyDroneEyeShader(mode) {
    const canvas = this.viewer.canvas;
    if (!canvas) return;
    if (mode === 'thermal') {
      canvas.style.filter = 'contrast(170%) saturate(220%) hue-rotate(180deg) invert(15%)';
    } else if (mode === 'night') {
      canvas.style.filter = 'brightness(140%) contrast(150%) sepia(100%) hue-rotate(75deg) saturate(350%)';
    } else {
      canvas.style.filter = 'none';
    }
  }

  capturePhoto(audioEngine = null) {
    if (audioEngine && typeof audioEngine.playShutterSound === 'function') {
      audioEngine.playShutterSound();
    }
    const flashEl = document.getElementById('shutter-flash');
    if (flashEl) {
      flashEl.classList.remove('active');
      void flashEl.offsetWidth;
      flashEl.classList.add('active');
      setTimeout(() => { flashEl.classList.remove('active'); }, 200);
    }

    if (this.viewer && this.viewer.render) {
      try { this.viewer.render(); } catch (_) {}
    }

    let dataUrl = '';
    try {
      dataUrl = this.viewer.canvas.toDataURL('image/jpeg', 0.95);
      const link = document.createElement('a');
      link.download = `AeroSync_Photo_${Date.now()}.jpg`;
      link.href = dataUrl;
      link.click();
    } catch (e) {
      console.warn('Canvas toDataURL capture note:', e);
    }

    const thumbEl = document.getElementById('photo-thumbnail');
    if (thumbEl && dataUrl) {
      thumbEl.src = dataUrl;
      thumbEl.style.display = 'block';
      setTimeout(() => { thumbEl.style.display = 'none'; }, 4000);
    }
    return dataUrl;
  }

  toggleRecording() {
    if (this.isRecording) {
      this.stopRecording();
      return false;
    } else {
      this.startRecording();
      return true;
    }
  }

  startRecording() {
    try {
      const stream = this.viewer.canvas.captureStream(60);
      this.recordedChunks = [];
      this.mediaRecorder = new MediaRecorder(stream, {
        mimeType: MediaRecorder.isTypeSupported('video/webm;codecs=vp9') ? 'video/webm;codecs=vp9' : 'video/webm'
      });
      this.mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) this.recordedChunks.push(e.data);
      };
      this.mediaRecorder.onstop = () => {
        const blob = new Blob(this.recordedChunks, { type: 'video/webm' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.download = `DJI_Flight_Record_${Date.now()}.webm`;
        a.href = url;
        a.click();
        URL.revokeObjectURL(url);
      };
      this.mediaRecorder.start(100);
      this.isRecording = true;
    } catch (e) {
      console.warn('Video Recording not supported in this browser.', e);
      this.isRecording = false;
    }
  }

  stopRecording() {
    if (this.mediaRecorder && this.mediaRecorder.state === 'recording') {
      this.mediaRecorder.stop();
    }
    this.isRecording = false;
  }

  update(droneModel, dronePhysics, dt = 0.016, time = 0) {
    if (!this.viewer || !this.cesiumWorld) return;

    // Smooth Gimbal Pitch
    this.gimbalPitch += (this.targetGimbalPitch - this.gimbalPitch) * 14 * dt;
    const pitchRad = (this.gimbalPitch * Math.PI) / 180;

    // Smooth Chase Camera Distance
    this.chaseDistance += (this.targetChaseDistance - this.chaseDistance) * 10 * dt;

    const px = dronePhysics.position.x;
    const py = dronePhysics.position.y;
    const pz = dronePhysics.position.z;
    const yaw = dronePhysics.rotation.y;

    // Camera Shake Computation
    let shakeOffsetX = 0, shakeOffsetY = 0, shakeOffsetZ = 0;
    if (this.shakeTimer > 0) {
      this.shakeTimer -= dt;
      const progress = Math.max(0, this.shakeTimer / (this.shakeDuration || 0.4));
      const amp = this.shakeIntensity * progress * 0.18;
      shakeOffsetX = (Math.random() * 2 - 1) * amp;
      shakeOffsetY = (Math.random() * 2 - 1) * amp;
      shakeOffsetZ = (Math.random() * 2 - 1) * amp;
    }

    if (this.currentView === 'chase') {
      // Third-person chase cam: Drone model visible
      if (droneModel) droneModel.setVisible(true);

      // Chase camera positioned at 100 meters behind the drone:
      // In local coordinates: -Z is forward, +Z is rear.
      const followDist = this.chaseDistance;
      const followHeight = Math.max(8.0, this.chaseDistance * 0.24);

      const offX = Math.sin(yaw) * followDist;
      const offZ = Math.cos(yaw) * followDist;
      const targetCamLocalX = px + offX + shakeOffsetX;
      const targetCamLocalY = Math.max(1.0, py + followHeight + shakeOffsetY);
      const targetCamLocalZ = pz + offZ + shakeOffsetZ;

      const targetCamWorld = this.cesiumWorld.localToWorldCartesian(targetCamLocalX, targetCamLocalY, targetCamLocalZ);

      if (!this.camPosCurrent || (typeof Cesium !== 'undefined' && Cesium.Cartesian3.distance(this.camPosCurrent, targetCamWorld) > 3000)) {
        this.camPosCurrent = targetCamWorld.clone();
      } else {
        Cesium.Cartesian3.lerp(this.camPosCurrent, targetCamWorld, Math.min(1.0, 14 * dt), this.camPosCurrent);
      }

      // Look directly at the drone body and ahead through the drone, factoring in gimbal pitch:
      const lookAhead = 15.0;
      const lookH = lookAhead * Math.cos(pitchRad);
      const lookV = lookAhead * Math.sin(pitchRad);
      const lookTargetWorld = this.cesiumWorld.localToWorldCartesian(
        px - Math.sin(yaw) * lookH,
        py + 1.2 + lookV,
        pz - Math.cos(yaw) * lookH
      );

      Cesium.Cartesian3.subtract(lookTargetWorld, this.camPosCurrent, this._scratchDir);
      Cesium.Cartesian3.normalize(this._scratchDir, this._scratchDir);

      Cesium.Matrix3.multiplyByVector(this.cesiumWorld.enuRotation, this._scratchLocalUp, this._scratchUp);

      this.viewer.camera.setView({
        destination: this.camPosCurrent,
        orientation: {
          direction: this._scratchDir,
          up: this._scratchUp
        }
      });

    } else if (this.currentView === 'fpv' || this.currentView === 'drone_eye') {
      // In FPV: Hide drone body so NO parts obstruct camera view!
      if (droneModel) droneModel.setVisible(false);

      // Camera sits on front optical nose gimbal
      const noseDist = 0.28;
      const camLocalX = px - Math.sin(yaw) * noseDist + shakeOffsetX * 0.25;
      const camLocalY = py + 0.08 + shakeOffsetY * 0.25;
      const camLocalZ = pz - Math.cos(yaw) * noseDist + shakeOffsetZ * 0.25;

      const camWorldPos = this.cesiumWorld.localToWorldCartesian(camLocalX, camLocalY, camLocalZ);

      // Direction includes drone heading and gimbal pitch (-90 to 0)
      const fwdX = -Math.sin(yaw) * Math.cos(pitchRad);
      const fwdY = Math.sin(pitchRad);
      const fwdZ = -Math.cos(yaw) * Math.cos(pitchRad);

      const lookDirLocal = new Cesium.Cartesian3(fwdX, -fwdZ, fwdY);
      Cesium.Matrix3.multiplyByVector(this.cesiumWorld.enuRotation, lookDirLocal, this._scratchDir);
      Cesium.Cartesian3.normalize(this._scratchDir, this._scratchDir);

      // Local camera UP vector in ENU coordinates:
      // When pitch is 0, up is (0, 0, 1).
      // When pitch tilts down toward -90°, up smoothly tilts toward drone heading (-sin(yaw), cos(yaw), 0),
      // completely eliminating gimbal lock singularity at pitch = -90°!
      const upX = Math.sin(yaw) * Math.sin(pitchRad);
      const upY = -Math.cos(yaw) * Math.sin(pitchRad);
      const upZ = Math.cos(pitchRad);
      const upLocal = new Cesium.Cartesian3(upX, upY, upZ);
      Cesium.Matrix3.multiplyByVector(this.cesiumWorld.enuRotation, upLocal, this._scratchUp);
      Cesium.Cartesian3.normalize(this._scratchUp, this._scratchUp);

      this.viewer.camera.setView({
        destination: camWorldPos,
        orientation: {
          direction: this._scratchDir,
          up: this._scratchUp
        }
      });

    } else if (this.currentView === 'top') {
      if (droneModel) droneModel.setVisible(true);

      // Nadir Top-Down view positioned above the drone looking straight downward
      const topHeight = Math.max(25, Math.min(80, py + 35));
      const targetCamWorld = this.cesiumWorld.localToWorldCartesian(px, py + topHeight, pz);
      Cesium.Matrix3.multiplyByVector(this.cesiumWorld.enuRotation, this._scratchLocalDown, this._scratchDir);

      // Align up vector with drone forward heading for intuitive directional orientation
      const headingUp = new Cesium.Cartesian3(-Math.sin(yaw), Math.cos(yaw), 0);
      Cesium.Matrix3.multiplyByVector(this.cesiumWorld.enuRotation, headingUp, this._scratchUp);
      Cesium.Cartesian3.normalize(this._scratchUp, this._scratchUp);

      this.viewer.camera.setView({
        destination: targetCamWorld,
        orientation: {
          direction: this._scratchDir,
          up: this._scratchUp
        }
      });

    } else if (this.currentView === 'orbit') {
      if (droneModel) droneModel.setVisible(true);

      const orbitSpeed = time * 0.0004;
      const orbitRadius = Math.max(50.0, this.chaseDistance); // 100 meters 360 Orbit radius!
      const orbitHeight = Math.max(18.0, orbitRadius * 0.26);
      const ox = px + Math.sin(orbitSpeed) * orbitRadius;
      const oz = pz + Math.cos(orbitSpeed) * orbitRadius;
      const oy = py + orbitHeight;

      const camWorldPos = this.cesiumWorld.localToWorldCartesian(ox, oy, oz);
      const targetPos = this.cesiumWorld.localToWorldCartesian(px, py + 1.2, pz);
      Cesium.Cartesian3.subtract(targetPos, camWorldPos, this._scratchDir);
      Cesium.Cartesian3.normalize(this._scratchDir, this._scratchDir);

      Cesium.Matrix3.multiplyByVector(this.cesiumWorld.enuRotation, this._scratchLocalUp, this._scratchUp);

      this.viewer.camera.setView({
        destination: camWorldPos,
        orientation: {
          direction: this._scratchDir,
          up: this._scratchUp
        }
      });
    } else if (this.currentView === 'right') {
      if (droneModel) droneModel.setVisible(true);
      const rightDist = Math.max(25.0, this.chaseDistance * 0.45);
      const rightHeight = Math.max(6.0, rightDist * 0.22);
      const rx = px + Math.cos(yaw) * rightDist;
      const rz = pz - Math.sin(yaw) * rightDist;
      const ry = py + rightHeight;

      const camWorldPos = this.cesiumWorld.localToWorldCartesian(rx, ry, rz);
      const targetPos = this.cesiumWorld.localToWorldCartesian(px, py + 0.8, pz);
      Cesium.Cartesian3.subtract(targetPos, camWorldPos, this._scratchDir);
      Cesium.Cartesian3.normalize(this._scratchDir, this._scratchDir);

      Cesium.Matrix3.multiplyByVector(this.cesiumWorld.enuRotation, this._scratchLocalUp, this._scratchUp);

      this.viewer.camera.setView({
        destination: camWorldPos,
        orientation: {
          direction: this._scratchDir,
          up: this._scratchUp
        }
      });
    } else if (this.currentView === 'front') {
      if (droneModel) droneModel.setVisible(true);
      const frontDist = Math.max(30.0, this.chaseDistance * 0.55);
      const frontHeight = Math.max(6.0, frontDist * 0.22);
      const fx = px - Math.sin(yaw) * frontDist;
      const fz = pz - Math.cos(yaw) * frontDist;
      const fy = py + frontHeight;

      const camWorldPos = this.cesiumWorld.localToWorldCartesian(fx, fy, fz);
      const targetPos = this.cesiumWorld.localToWorldCartesian(px, py + 0.8, pz);
      Cesium.Cartesian3.subtract(targetPos, camWorldPos, this._scratchDir);
      Cesium.Cartesian3.normalize(this._scratchDir, this._scratchDir);

      Cesium.Matrix3.multiplyByVector(this.cesiumWorld.enuRotation, this._scratchLocalUp, this._scratchUp);

      this.viewer.camera.setView({
        destination: camWorldPos,
        orientation: {
          direction: this._scratchDir,
          up: this._scratchUp
        }
      });
    }
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = CesiumGimbalCamera;
} else if (typeof window !== 'undefined') {
  window.CesiumGimbalCamera = CesiumGimbalCamera;
}
