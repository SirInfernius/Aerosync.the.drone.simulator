/**
 * CesiumDroneModel.js - High-Fidelity 3D Drone Entity for CesiumJS
 * Synchronizes 6-DoF flight dynamics, attitude, and animations with Cesium.
 */

class CesiumDroneModel {
  constructor(viewer, cesiumWorld, modelUri = 'fpv_racing_drone.glb') {
    this.viewer = viewer;
    this.cesiumWorld = cesiumWorld;
    this.modelUri = modelUri;

    this.entity = null;
    this.visible = true;
    this.scale = 2.2; // Prominent scale for clear visibility at 100m distance
    this.headingOffset = Math.PI * 0.5; // Rotated 90 degrees for perfect camera alignment
    this.propellerAngle = 0.0; // Procedural fan rotation angle
    this.fanSpinSpeed = 0.0;   // Real-world fan rotational speed (0.0 = completely stopped)

    this.initEntity();
  }

  setHeadingOffset(rad) {
    this.headingOffset = rad;
  }

  initEntity() {
    if (!this.viewer || !this.cesiumWorld) return;

    // Initial position at city origin
    const initialPos = this.cesiumWorld.originCartesian ? this.cesiumWorld.originCartesian.clone() : new Cesium.Cartesian3();

    // Procedural 3D Fan / Propeller Rotation Callbacks (Nodes: Propeller_FR, Propeller_FL, Propeller_RL, Propeller_RR)
    const makePropTRS = (dir) => {
      if (typeof Cesium === 'undefined' || !Cesium.TranslationRotationScale || !Cesium.CallbackProperty) return undefined;
      return new Cesium.TranslationRotationScale(
        undefined,
        new Cesium.CallbackProperty(() => {
          return Cesium.Quaternion.fromAxisAngle(
            Cesium.Cartesian3.UNIT_Y,
            this.propellerAngle * dir,
            new Cesium.Quaternion()
          );
        }, false),
        undefined
      );
    };

    const nodeTransforms = {};
    const fr = makePropTRS(1);
    const fl = makePropTRS(-1);
    const rl = makePropTRS(1);
    const rr = makePropTRS(-1);
    if (fr && fl && rl && rr) {
      nodeTransforms['Propeller_FR'] = fr;
      nodeTransforms['Propeller_FL'] = fl;
      nodeTransforms['Propeller_RL'] = rl;
      nodeTransforms['Propeller_RR'] = rr;
    }

    this.entity = this.viewer.entities.add({
      name: 'AeroSync_FPV_Racing_Quadcopter',
      position: initialPos,
      orientation: this.cesiumWorld.enuQuat ? this.cesiumWorld.enuQuat.clone() : undefined,
      model: {
        uri: this.modelUri,
        scale: this.scale,
        minimumPixelSize: 72,
        maximumScale: 18.0,
        runAnimations: true,
        clampAnimations: false,
        shadows: Cesium.ShadowMode.DISABLED,
        nodeTransformations: Object.keys(nodeTransforms).length > 0 ? nodeTransforms : undefined
      }
    });

    console.log('✅ [CesiumDroneModel] New 3D FPV Racing Quadcopter initialized with rotating fans:', this.modelUri);
  }

  setVisible(show) {
    this.visible = show;
    if (this.entity) {
      this.entity.show = show;
    }
  }

  update(dronePhysics, dt = 0.016) {
    if (!this.entity || !this.cesiumWorld) return;

    // 1. Calculate World Position in Cesium (ECEF)
    const worldPos = this.cesiumWorld.localToWorldCartesian(
      dronePhysics.position.x,
      dronePhysics.position.y,
      dronePhysics.position.z
    );
    this.entity.position = worldPos;

    // 2. Exact 6-DoF Heading, Pitch, Roll in Earth Tangent ENU Frame (Upright, Propellers Top)
    // Synchronized pitch and roll: forward tilts DOWN, backward tilts UP; left banks LEFT, right banks RIGHT!
    const heading = -dronePhysics.rotation.y + this.headingOffset;
    const pitch = -dronePhysics.rotation.x;
    const roll = dronePhysics.rotation.z;

    const hpr = new Cesium.HeadingPitchRoll(heading, pitch, roll);
    const finalQuat = Cesium.Transforms.headingPitchRollQuaternion(worldPos, hpr);

    this.entity.orientation = finalQuat;

    // 3. Dynamic Real-World Propeller Fan Blade Dynamics
    // STOPPED when disarmed / idle on ground; ROTATING at high speed when armed / flying!
    const isFlying = dronePhysics.isArmed && !dronePhysics.isCrashed;
    const targetSpinSpeed = isFlying ? (130.0 + (dronePhysics.speedKmh || 0) * 2.8) : 0.0;

    // Realistic motor inertia: spin up rapidly, spin down with mechanical friction to a complete stop
    const inertiaRate = (targetSpinSpeed > this.fanSpinSpeed) ? 18.0 : 5.0;
    this.fanSpinSpeed += (targetSpinSpeed - this.fanSpinSpeed) * Math.min(1.0, inertiaRate * dt);

    if (this.fanSpinSpeed > 0.05) {
      this.propellerAngle += this.fanSpinSpeed * dt * 10.0;
    }

    // Synchronize glTF animation collection: play loop while spinning, remove/stop when stopped
    if (this.viewer && this.viewer.scene && this.viewer.scene.primitives) {
      const prims = this.viewer.scene.primitives;
      for (let i = 0; i < prims.length; i++) {
        const p = prims.get(i);
        if (p && p.activeAnimations) {
          try {
            if (this.fanSpinSpeed > 4.0) {
              if (!p._droneAnimLooped) {
                p.activeAnimations.addAll({
                  loop: Cesium.ModelAnimationLoop.REPEAT,
                  multiplier: 6.0
                });
                p._droneAnimLooped = true;
              }
            } else {
              if (p._droneAnimLooped) {
                p.activeAnimations.removeAll();
                p._droneAnimLooped = false;
              }
            }
          } catch (_) {}
        }
      }
    }
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = CesiumDroneModel;
} else if (typeof window !== 'undefined') {
  window.CesiumDroneModel = CesiumDroneModel;
}
