/**
 * real_character.js - Solid Walking Person Avatar in Google 3D Tiles
 * Handles:
 * - 3D Person Avatar rendering in Cesium
 * - 100% Solid ground standing on real streets & sidewalks
 * - Real building collision detection (cannot walk through walls)
 * - WASD walking, Shift sprint, Space jump, Mouse orbit look
 * - 1st Person & 3rd Person camera views
 */

class RealCharacterController {
  constructor(viewer, collisionSystem, audio) {
    this.viewer = viewer;
    this.collisionSystem = collisionSystem;
    this.audio = audio;

    // Local East-North-Up (ENU) coordinates: x = East, y = North, z = Up (Elevation)
    this.pos = { x: 0, y: 0, z: 0 };
    this.vel = { x: 0, y: 0, z: 0, y_vert: 0 };
    this.yaw = 0; // heading in radians
    this.pitch = Cesium.Math.toRadians(-18);

    this.radius = 0.55;
    this.height = 1.8;
    this.walkSpeed = 4.5;
    this.sprintSpeed = 8.5;
    this.jumpForce = 7.0;
    this.gravity = 18.0;

    this.onGround = true;
    this.isSprinting = false;
    this.isMoving = false;
    this.firstPerson = false;
    this.enabled = true;

    // Cesium Entity for Avatar
    this.worldPosition = new Cesium.Cartesian3();
    this.worldOrientation = new Cesium.Quaternion();
    this.avatarEntity = null;

    this.keys = {
      forward: false,
      backward: false,
      left: false,
      right: false,
      sprint: false,
      jump: false
    };

    this.initAvatarEntity();
    this.setupInputListeners();
  }

  initAvatarEntity() {
    // 3D Stylized Humanoid Avatar Entity in Cesium
    this.avatarEntity = this.viewer.entities.add({
      name: 'Human_Explorer_Avatar',
      position: new Cesium.CallbackProperty(() => this.worldPosition, false),
      orientation: new Cesium.CallbackProperty(() => this.worldOrientation, false),
      box: {
        dimensions: new Cesium.Cartesian3(0.55, 0.4, 1.8),
        material: Cesium.Color.fromCssColorString('#0284c7'),
        outline: true,
        outlineColor: Cesium.Color.fromCssColorString('#00f2fe')
      }
    });

    // Add Visor & Backpack for visual identification
    this.visorEntity = this.viewer.entities.add({
      name: 'Human_Avatar_Visor',
      position: new Cesium.CallbackProperty(() => {
        const offset = new Cesium.Cartesian3(0, 0.25, 0.65);
        const enuMat = this.collisionSystem.enuTransform;
        if (!enuMat) return this.worldPosition;
        return Cesium.Matrix4.multiplyByPoint(enuMat, new Cesium.Cartesian3(this.pos.x, this.pos.y + 0.22, this.pos.z + 0.65), new Cesium.Cartesian3());
      }, false),
      box: {
        dimensions: new Cesium.Cartesian3(0.3, 0.15, 0.12),
        material: Cesium.Color.fromCssColorString('#00f2fe')
      }
    });
  }

  setupInputListeners() {
    window.addEventListener('keydown', (e) => {
      if (!this.enabled || (document.activeElement && document.activeElement.tagName === 'INPUT')) return;
      switch (e.code) {
        case 'KeyW': case 'ArrowUp': this.keys.forward = true; break;
        case 'KeyS': case 'ArrowDown': this.keys.backward = true; break;
        case 'KeyA': case 'ArrowLeft': this.keys.left = true; break;
        case 'KeyD': case 'ArrowRight': this.keys.right = true; break;
        case 'ShiftLeft': case 'ShiftRight': this.keys.sprint = true; break;
        case 'Space':
          this.keys.jump = true;
          this.jump();
          break;
        case 'KeyV':
          this.toggleCameraView();
          break;
      }
    });

    window.addEventListener('keyup', (e) => {
      switch (e.code) {
        case 'KeyW': case 'ArrowUp': this.keys.forward = false; break;
        case 'KeyS': case 'ArrowDown': this.keys.backward = false; break;
        case 'KeyA': case 'ArrowLeft': this.keys.left = false; break;
        case 'KeyD': case 'ArrowRight': this.keys.right = false; break;
        case 'ShiftLeft': case 'ShiftRight': this.keys.sprint = false; break;
        case 'Space': this.keys.jump = false; break;
      }
    });

    // Mouse drag orbit controls in Cesium
    let isMouseDown = false;
    let prevX = 0;
    let prevY = 0;

    const container = this.viewer.container;
    container.addEventListener('mousedown', (e) => {
      isMouseDown = true;
      prevX = e.clientX;
      prevY = e.clientY;
    });

    window.addEventListener('mousemove', (e) => {
      if (!isMouseDown || !this.enabled) return;
      const dx = e.clientX - prevX;
      const dy = e.clientY - prevY;
      prevX = e.clientX;
      prevY = e.clientY;

      this.yaw += dx * 0.005;
      this.pitch -= dy * 0.004;
      this.pitch = Math.max(Cesium.Math.toRadians(-75), Math.min(Cesium.Math.toRadians(30), this.pitch));
    });

    window.addEventListener('mouseup', () => { isMouseDown = false; });
  }

  jump() {
    if (this.onGround) {
      this.vel.y_vert = this.jumpForce;
      this.onGround = false;
      if (this.audio) this.audio.playJump();
    }
  }

  toggleCameraView() {
    this.firstPerson = !this.firstPerson;
    if (this.avatarEntity) this.avatarEntity.show = !this.firstPerson;
    if (this.visorEntity) this.visorEntity.show = !this.firstPerson;
  }

  spawnAt(x, y, z) {
    this.pos = { x: x, y: y, z: z };
    this.vel = { x: 0, y: 0, z: 0, y_vert: 0 };
    this.onGround = true;
    this.updateWorldTransform();
  }

  update(dt) {
    if (!this.enabled) return;
    if (dt > 0.1) dt = 0.1;

    // 1. Calculate Local Directional Movement from Yaw
    // Local ENU: x = East, y = North, z = Up
    // Forward direction at angle yaw:
    const forwardX = Math.sin(this.yaw);
    const forwardY = Math.cos(this.yaw);
    const rightX = Math.cos(this.yaw);
    const rightY = -Math.sin(this.yaw);

    let moveX = 0;
    let moveY = 0;

    if (this.keys.forward) { moveX += forwardX; moveY += forwardY; }
    if (this.keys.backward) { moveX -= forwardX; moveY -= forwardY; }
    if (this.keys.right) { moveX += rightX; moveY += rightY; }
    if (this.keys.left) { moveX -= rightX; moveY -= rightY; }

    const inputMag = Math.hypot(moveX, moveY);
    this.isMoving = inputMag > 0.05;
    this.isSprinting = this.keys.sprint && this.isMoving;
    const speed = this.isSprinting ? this.sprintSpeed : this.walkSpeed;

    if (this.isMoving) {
      this.vel.x = (moveX / inputMag) * speed;
      this.vel.y = (moveY / inputMag) * speed;

      if (this.onGround && this.audio) {
        this.audio.playFootstep(this.isSprinting);
      }
    } else {
      this.vel.x *= 0.75;
      this.vel.y *= 0.75;
      if (Math.abs(this.vel.x) < 0.05) this.vel.x = 0;
      if (Math.abs(this.vel.y) < 0.05) this.vel.y = 0;
    }

    // 2. Gravity
    if (!this.onGround) {
      this.vel.y_vert -= this.gravity * dt;
    }

    // 3. Resolve Solid Collision against Google 3D Tiles
    const prevOnGround = this.onGround;
    const resolved = this.collisionSystem.resolveCharacter(
      this.pos,
      this.vel,
      this.radius,
      this.height,
      dt
    );

    this.pos = resolved.pos;
    this.vel.x = resolved.vel.x;
    this.vel.y = resolved.vel.y;
    this.onGround = resolved.onGround;

    if (!prevOnGround && this.onGround && this.audio) {
      this.audio.playLandImpact();
    }

    // 4. Update World Position in Cesium
    this.updateWorldTransform();

    // 5. Update Camera
    this.updateCamera();
  }

  updateWorldTransform() {
    this.collisionSystem.localToWorld(this.pos.x, this.pos.y, this.pos.z + 0.9, this.worldPosition);

    // Orientation quaternion in ENU
    const headingQuat = Cesium.Quaternion.fromAxisAngle(Cesium.Cartesian3.UNIT_Z, -this.yaw);
    const enuRot = Cesium.Matrix4.getMatrix3(this.collisionSystem.enuTransform, new Cesium.Matrix3());
    const enuQuat = Cesium.Quaternion.fromRotationMatrix(enuRot);
    Cesium.Quaternion.multiply(enuQuat, headingQuat, this.worldOrientation);
  }

  updateCamera() {
    if (this.firstPerson) {
      // First Person Camera View
      const eyeWorld = this.collisionSystem.localToWorld(this.pos.x, this.pos.y, this.pos.z + 1.65);
      this.viewer.camera.lookAt(
        eyeWorld,
        new Cesium.HeadingPitchRange(this.yaw, this.pitch, 0.1)
      );
    } else {
      // Third Person Chase Camera behind Avatar
      this.viewer.camera.lookAt(
        this.worldPosition,
        new Cesium.HeadingPitchRange(this.yaw, this.pitch, 5.5)
      );
    }
  }

  setVisible(visible) {
    this.enabled = visible;
    if (this.avatarEntity) this.avatarEntity.show = visible && !this.firstPerson;
    if (this.visorEntity) this.visorEntity.show = visible && !this.firstPerson;
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = RealCharacterController;
} else if (typeof window !== 'undefined') {
  window.RealCharacterController = RealCharacterController;
}
