/**
 * GimbalCamera.js - Multi-View Camera & Gimbal Controller
 * Third-Person Chase Cam is Horizon-Stabilized & perfectly positioned.
 * FPV Cockpit Cam is 100% unobstructed with full 6-DoF Gimbal Pitch.
 */
class GimbalCamera {
  constructor(camera, renderer, scene) {
    this.camera = camera;
    this.renderer = renderer;
    this.scene = scene;

    this.gimbalPitch = 0; // 0 (horizon) to -90 (down)
    this.targetGimbalPitch = 0;
    this.currentView = 'chase'; // 'chase', 'fpv', 'drone_eye', 'top', 'orbit'
    this.zoomLevel = 1.0;
    this.targetFov = 75;

    this.droneEyeMode = 'normal'; // 'normal', 'thermal', 'night', 'ai'

    this.mediaRecorder = null;
    this.recordedChunks = [];
    this.isRecording = false;
  }

  setGimbalPitch(degrees) {
    this.targetGimbalPitch = Math.max(-90, Math.min(0, degrees));
  }

  setZoom(level) {
    this.zoomLevel = level;
    if (level <= 1.0) this.targetFov = 75;
    else if (level <= 2.0) this.targetFov = 45;
    else if (level <= 4.0) this.targetFov = 24;
    else this.targetFov = 14;
  }

  setView(viewName) {
    if (['chase', 'fpv', 'drone_eye', 'top', 'orbit'].includes(viewName)) {
      this.currentView = viewName;
    }
  }

  setDroneEyeMode(mode) {
    if (['normal', 'thermal', 'night', 'ai'].includes(mode)) {
      this.droneEyeMode = mode;
      this.applyDroneEyeShader(mode);
    }
  }

  applyDroneEyeShader(mode) {
    const canvas = this.renderer.domElement;
    if (mode === 'thermal') {
      canvas.style.filter = 'contrast(170%) saturate(220%) hue-rotate(180deg) invert(15%)';
    } else if (mode === 'night') {
      canvas.style.filter = 'brightness(140%) contrast(150%) sepia(100%) hue-rotate(75deg) saturate(350%)';
    } else {
      canvas.style.filter = 'none';
    }
  }

  capturePhoto(audioEngine = null) {
    if (audioEngine) audioEngine.playShutterSound();

    const flashEl = document.getElementById('shutter-flash');
    if (flashEl) {
      flashEl.classList.remove('active');
      void flashEl.offsetWidth;
      flashEl.classList.add('active');
    }

    const dataUrl = this.renderer.domElement.toDataURL('image/jpeg', 0.95);
    const link = document.createElement('a');
    link.download = `DJI_Photo_${Date.now()}.jpg`;
    link.href = dataUrl;
    link.click();

    const thumbEl = document.getElementById('photo-thumbnail');
    if (thumbEl) {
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
      const stream = this.renderer.domElement.captureStream(60);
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

  update(droneGroup, droneVelocity, dt = 0.016, time = 0) {
    // 1. Smooth Gimbal Pitch
    this.gimbalPitch += (this.targetGimbalPitch - this.gimbalPitch) * 14 * dt;
    const pitchRad = (this.gimbalPitch * Math.PI) / 180;

    // 2. Smooth FOV
    this.camera.fov += (this.targetFov - this.camera.fov) * 8 * dt;
    this.camera.updateProjectionMatrix();

    const dronePos = droneGroup.position;
    const droneQuat = droneGroup.quaternion;

    if (this.currentView === 'chase') {
      // Show drone body in third-person view
      droneGroup.visible = true;

      // Extract Drone Heading (Yaw only) for stable horizon tracking during flips
      const curEuler = new THREE.Euler().setFromQuaternion(droneQuat, 'YXZ');
      const yaw = curEuler.y;

      // Positioned behind and slightly elevated for clear, cinematic framing
      const followDist = 5.8;
      const followHeight = 2.0;

      const targetCamPos = new THREE.Vector3(
        dronePos.x + Math.sin(yaw) * followDist,
        Math.max(0.45, dronePos.y + followHeight),
        dronePos.z + Math.cos(yaw) * followDist
      );

      this.camera.position.lerp(targetCamPos, Math.min(1.0, 14 * dt));
      this.camera.up.set(0, 1, 0); // Always keep world horizon stable

      // Look directly at drone center with subtle upward framing bias
      const lookTarget = dronePos.clone().add(new THREE.Vector3(0, 0.25, 0));
      this.camera.lookAt(lookTarget);

    } else if (this.currentView === 'fpv' || this.currentView === 'drone_eye') {
      // In FPV / Drone Eye mode: Hide drone body so NO part of the drone obstructs the camera view!
      droneGroup.visible = false;

      // Position camera directly on front nose tip (0, 0.05, -0.4)
      const gimbalOffset = new THREE.Vector3(0, 0.05, -0.4).applyQuaternion(droneQuat);
      this.camera.position.copy(dronePos).add(gimbalOffset);

      const localLook = new THREE.Vector3(0, Math.sin(pitchRad), -Math.cos(pitchRad)).applyQuaternion(droneQuat);
      this.camera.up.set(0, 1, 0).applyQuaternion(droneQuat);
      this.camera.lookAt(this.camera.position.clone().add(localLook));

    } else if (this.currentView === 'top') {
      droneGroup.visible = true;
      const targetPos = dronePos.clone().add(new THREE.Vector3(0, 65, 0));
      this.camera.position.lerp(targetPos, 10 * dt);
      this.camera.up.set(0, 0, -1);
      this.camera.lookAt(dronePos);

    } else if (this.currentView === 'orbit') {
      droneGroup.visible = true;
      const orbitSpeed = time * 0.0008;
      const orbitRadius = 6.0;
      const orbitPos = new THREE.Vector3(
        dronePos.x + Math.sin(orbitSpeed) * orbitRadius,
        dronePos.y + 2.0,
        dronePos.z + Math.cos(orbitSpeed) * orbitRadius
      );
      this.camera.position.lerp(orbitPos, 8 * dt);
      this.camera.up.set(0, 1, 0);
      this.camera.lookAt(dronePos);
    }
  }

  renderAIBoundingBoxes(objectsToTrack, overlayContainer) {
    if (this.droneEyeMode !== 'ai' || !overlayContainer) {
      overlayContainer.innerHTML = '';
      return;
    }

    let html = '';
    const width = window.innerWidth;
    const height = window.innerHeight;

    objectsToTrack.forEach(obj => {
      const pos = obj.position.clone();
      pos.project(this.camera);

      if (pos.z < 1.0 && pos.x >= -1 && pos.x <= 1 && pos.y >= -1 && pos.y <= 1) {
        const sx = (pos.x * 0.5 + 0.5) * width;
        const sy = (-(pos.y * 0.5) + 0.5) * height;
        const dist = this.camera.position.distanceTo(obj.position);

        if (dist < 450) {
          const boxSize = Math.max(28, Math.min(120, (600 / dist)));
          html += `
            <div class="ai-bbox" style="left:${sx - boxSize/2}px; top:${sy - boxSize/2}px; width:${boxSize}px; height:${boxSize}px;">
              <div class="ai-label">${obj.name || 'TARGET'} [${Math.round(dist)}m]</div>
              <div class="ai-corner tl"></div>
              <div class="ai-corner tr"></div>
              <div class="ai-corner bl"></div>
              <div class="ai-corner br"></div>
            </div>
          `;
        }
      }
    });

    overlayContainer.innerHTML = html;
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = GimbalCamera;
} else if (typeof window !== 'undefined') {
  window.GimbalCamera = GimbalCamera;
}
