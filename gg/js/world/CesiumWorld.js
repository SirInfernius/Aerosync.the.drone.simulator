/**
 * CesiumWorld.js - Google Photorealistic 3D Tiles & Real-World Metropolis Engine
 * Streams high-resolution real-world 3D cities from Google Maps / Cesium Ion using CesiumJS.
 * Implements East-North-Up (ENU) tangent plane coordinate transform for
 * seamless real-world 6-DoF drone flight simulation.
 */

const DEFAULT_CESIUM_ION_TOKEN = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJub25jZSI6IkVaRHluOHR6UVloQ1RiYlMiLCJqdGkiOiJjMTFkMzQ5NS1kNjMwLTQxNjAtYmJkNC0wYzZkNTYzZGI2NmIiLCJpZCI6NDg4ODY3LCJzdWIiOiJMb3N0TWVlcmthdDUyNDciLCJpc3MiOiJodHRwczovL2FwaS5jZXNpdW0uY29tIiwiYXVkIjoiYWVyb3N5bmMiLCJpYXQiOjE3ODk1MzMyMjZ9.0DxxtjL8zfBr9YMbE9DQHuQYCQoBbv_5XVOLZakQln4';

class CesiumWorld {
  constructor(containerId = 'cesiumContainer', apiKey = '', ionToken = DEFAULT_CESIUM_ION_TOKEN) {
    this.containerId = containerId;
    this.apiKey = apiKey;
    this.ionToken = ionToken || DEFAULT_CESIUM_ION_TOKEN;

    // Set Cesium Ion default access token immediately
    if (typeof Cesium !== 'undefined' && Cesium.Ion) {
      Cesium.Ion.defaultAccessToken = this.ionToken;
    }

    // Real-World Iconic 3D City Presets with accurate geographic coordinates
    this.cityPresets = {
      singapore: {
        id: 'singapore',
        name: 'Singapore',
        district: 'Marina Bay Sands & Downtown Core',
        state: 'Singapore',
        lon: 103.8585,
        lat: 1.2840,
        baseHeight: 8.0,
        initialHeading: 55,
        initialPitch: -18,
        initialAlt: 65.0,
        landmarks: ['Marina Bay Sands Skypark', 'Downtown Heliport Pad', 'One Raffles Quay Tower', 'Gardens by the Bay Supertree', 'Marina Bay Financial Centre']
      },
      nyc: {
        id: 'nyc',
        name: 'New York City',
        district: 'Manhattan Financial District',
        state: 'New York',
        lon: -74.0060,
        lat: 40.7128,
        baseHeight: 18.0,
        initialHeading: 35,
        initialPitch: -20,
        initialAlt: 60.0,
        landmarks: ['One World Trade Center', 'Battery Park Helipad', 'Wall Street NYSE', 'Brooklyn Bridge Tower', 'Hudson River Marine Terminal']
      },
      sf: {
        id: 'sf',
        name: 'San Francisco',
        district: 'Financial District & Embarcadero',
        state: 'California',
        lon: -122.3990,
        lat: 37.7925,
        baseHeight: 16.0,
        initialHeading: 45,
        initialPitch: -20,
        initialAlt: 65.0,
        landmarks: ['Transamerica Pyramid', 'Salesforce Tower', 'Ferry Building Tower', 'Bay Bridge Anchorage']
      },
      paris: {
        id: 'paris',
        name: 'Paris',
        district: 'Eiffel Tower & Champ de Mars',
        state: 'France',
        lon: 2.2945,
        lat: 48.8584,
        baseHeight: 35.0,
        initialHeading: 140,
        initialPitch: -18,
        initialAlt: 70.0,
        landmarks: ['Eiffel Tower Spire', 'Champ de Mars Monument', 'Trocadéro Fountains', 'Pont d\'Iéna River Arch']
      },
      tokyo: {
        id: 'tokyo',
        name: 'Tokyo',
        district: 'Shibuya & Tokyo Tower',
        state: 'Japan',
        lon: 139.7016,
        lat: 35.6580,
        baseHeight: 28.0,
        initialHeading: 0,
        initialPitch: -20,
        initialAlt: 60.0,
        landmarks: ['Tokyo Tower Main Deck', 'Shibuya Scramble Crossing', 'Shibuya 109 Iconic Spire', 'Miyashita Park Skydeck']
      },
      london: {
        id: 'london',
        name: 'London',
        district: 'Tower Bridge & Thames River',
        state: 'UK',
        lon: -0.0754,
        lat: 51.5055,
        baseHeight: 12.0,
        initialHeading: 90,
        initialPitch: -18,
        initialAlt: 55.0,
        landmarks: ['Tower Bridge North Pylon', 'The Shard Summit', 'HMS Belfast Radar Mast', 'London City Hall Plaza']
      },
      dubai: {
        id: 'dubai',
        name: 'Dubai',
        district: 'Downtown & Burj Khalifa',
        state: 'UAE',
        lon: 55.2744,
        lat: 25.1972,
        baseHeight: 14.0,
        initialHeading: 60,
        initialPitch: -22,
        initialAlt: 75.0,
        landmarks: ['Burj Khalifa Spire', 'Dubai Mall Lake', 'Address Downtown', 'Business Bay Canal']
      }
    };

    this.currentCityKey = 'nyc';
    this.currentCity = this.cityPresets.nyc;
    this.currentDistrictName = this.currentCity.district;

    // Coordinate Transform Matrices (ECEF <-> Local Tangent ENU)
    this.originCartesian = null;
    this.enuTransform = null;
    this.invEnuTransform = null;
    this.enuRotation = null;
    this.enuQuat = null;

    // Cesium Objects
    this.viewer = null;
    this.tileset = null;
    this.isReady = false;

    // Loading Callbacks
    this.onLoadingProgress = null;
    this.onLoadingComplete = null;

    // Radar & Mission Landmarks
    this.inspectionTargets = [];
    this.buildingBoxes = [];
    this._customBuildingEntities = [];

    this.initViewer();
  }

  initViewer() {
    if (typeof Cesium === 'undefined') {
      console.error('[CesiumWorld] CesiumJS library not loaded!');
      return;
    }

    if (Cesium.Ion) {
      Cesium.Ion.defaultAccessToken = this.ionToken;
    }

    // Clean, high-performance viewer with reliable ground map tiles & photo buffer
    this.viewer = new Cesium.Viewer(this.containerId, {
      contextOptions: {
        webgl: {
          preserveDrawingBuffer: true,
          alpha: true
        }
      },
      skyBox: false, // CRITICAL: NEVER load space starfield cube map (prevents black sky with white spots)
      skyAtmosphere: new Cesium.SkyAtmosphere(),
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

    // Explicitly configure high-resolution CartoDB Voyager map tiles on the globe
    try {
      this.viewer.imageryLayers.removeAll();
      const voyagerProvider = new Cesium.UrlTemplateImageryProvider({
        url: 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png',
        subdomains: 'abcd',
        maximumLevel: 19
      });
      this.viewer.imageryLayers.addImageryProvider(voyagerProvider);
    } catch (e) {
      console.warn('[CesiumWorld] Imagery provider setup notice:', e);
    }

    // Enable continuous clock animation so glTF model animations (propellers) run
    this.viewer.clock.shouldAnimate = true;
    this.viewer.clock.multiplier = 1.0;

    // Enable globe & atmosphere permanently so there is never a black void
    if (this.viewer.scene) {
      if (this.viewer.scene.globe) {
        this.viewer.scene.globe.show = true;
        this.viewer.scene.globe.enableLighting = false;
        this.viewer.scene.globe.depthTestAgainstTerrain = false;
        this.viewer.scene.globe.baseColor = Cesium.Color.fromCssColorString('#0284c7');
      }
      if (this.viewer.scene.skyAtmosphere) {
        this.viewer.scene.skyAtmosphere.show = true;
      }
      if (this.viewer.scene.skyBox) {
        this.viewer.scene.skyBox.show = false;
      }
    }

    // Apply daylight weather atmosphere immediately from frame 1
    this.setWeather('day');

    // Laptop Performance & 60 FPS Optimizations
    this.viewer.resolutionScale = Math.min(window.devicePixelRatio || 1.0, 1.25);
    if (this.viewer.scene.postProcessStages && this.viewer.scene.postProcessStages.fxaa) {
      this.viewer.scene.postProcessStages.fxaa.enabled = true;
    }
    this.viewer.scene.screenSpaceCameraController.enableRotate = false;
    this.viewer.scene.screenSpaceCameraController.enableTranslate = false;
    this.viewer.scene.screenSpaceCameraController.enableZoom = false;
    this.viewer.scene.screenSpaceCameraController.enableTilt = false;
    this.viewer.scene.screenSpaceCameraController.enableLook = false;

    // Setup initial ENU frame and render 3D landmarks for default city
    this.updateCoordinateFrame(this.currentCity);

    // Mount 3D Photorealistic Tiles with multi-tier fallback (Ion -> Google Direct -> OSM Buildings)
    this.loadTileset();
  }

  async loadTileset() {
    const tilesetOptions = {
      showCreditsOnScreen: false,
      maximumScreenSpaceError: 32, // Smooth 60 FPS profile for laptop & budget PCs
      maximumMemoryUsage: 512,     // Lean memory footprint prevents stutter
      dynamicScreenSpaceError: true,
      dynamicScreenSpaceErrorDensity: 0.00278,
      dynamicScreenSpaceErrorFactor: 4.0,
      preloadWhenHidden: true,
      skipLevelOfDetail: true,
      baseScreenSpaceError: 1024,
      skipScreenSpaceErrorFactor: 16,
      skipLevels: 1,
      immediatelyLoadDesiredLevelOfDetail: false,
      loadSiblings: false,
      cullWithChildrenBounds: true
    };

    const onReady = (tileset) => {
      this.tileset = tileset;
      this.isReady = true;
      console.log('✅ [CesiumWorld] 3D Map Tileset successfully online!');
      // Keep globe visible so water, roads, and land contours remain visible
      if (this.viewer && this.viewer.scene && this.viewer.scene.globe) {
        this.viewer.scene.globe.show = true;
      }
      if (this.onLoadingComplete) this.onLoadingComplete();
      if (this.tileset && this.tileset.tileLoad) {
        this.tileset.tileLoad.addEventListener(() => {
          if (this.onLoadingProgress) {
            this.onLoadingProgress(100, '3D Photorealistic Map', 1, 1);
          }
        });
      }
    };

    let tileset = null;

    // 1. Try createGooglePhotorealistic3DTileset via Cesium Ion
    if (typeof Cesium.createGooglePhotorealistic3DTileset === 'function') {
      try {
        console.log('🌐 [CesiumWorld] Loading Google 3D Tiles via Cesium Ion...');
        tileset = await Cesium.createGooglePhotorealistic3DTileset(tilesetOptions);
        this.viewer.scene.primitives.add(tileset);
        onReady(tileset);
        return;
      } catch (e) {
        console.warn('⚠️ [CesiumWorld] createGooglePhotorealistic3DTileset failed:', e.message);
      }
    }

    // 2. Try Cesium Ion Asset ID 2275207 (Google Photorealistic 3D Tiles)
    if (Cesium.Cesium3DTileset && typeof Cesium.Cesium3DTileset.fromIonAssetId === 'function') {
      try {
        console.log('🌐 [CesiumWorld] Loading via Cesium Ion Asset ID 2275207...');
        tileset = await Cesium.Cesium3DTileset.fromIonAssetId(2275207, tilesetOptions);
        this.viewer.scene.primitives.add(tileset);
        onReady(tileset);
        return;
      } catch (e) {
        console.warn('⚠️ [CesiumWorld] fromIonAssetId(2275207) failed:', e.message);
      }
    }

    // 3. Fallback: Cesium OSM 3D Buildings
    try {
      console.log('🌐 [CesiumWorld] Loading 3D Buildings via Cesium OSM...');
      if (typeof Cesium.createOsmBuildingsAsync === 'function') {
        tileset = await Cesium.createOsmBuildingsAsync();
        this.viewer.scene.primitives.add(tileset);
        onReady(tileset);
        return;
      }
    } catch (e) {
      console.warn('⚠️ [CesiumWorld] createOsmBuildingsAsync failed:', e.message);
    }

    // Final fallback: Globe visible with full architectural landmark meshes
    if (this.viewer && this.viewer.scene && this.viewer.scene.globe) {
      this.viewer.scene.globe.show = true;
    }
    this.isReady = true;
    if (this.onLoadingComplete) this.onLoadingComplete();
  }

  updateCoordinateFrame(citySpec) {
    this.originCartesian = Cesium.Cartesian3.fromDegrees(citySpec.lon, citySpec.lat, citySpec.baseHeight);
    this.enuTransform = Cesium.Transforms.eastNorthUpToFixedFrame(this.originCartesian);
    this.invEnuTransform = Cesium.Matrix4.inverseTransformation(this.enuTransform, new Cesium.Matrix4());
    this.enuRotation = Cesium.Matrix4.getMatrix3(this.enuTransform, new Cesium.Matrix3());
    this.enuQuat = Cesium.Quaternion.fromRotationMatrix(this.enuRotation);
    this.currentDistrictName = citySpec.district;

    // Real-World Landmarks & Inspection Targets for this city
    const landmarkMap = {
      singapore: [
        { name: 'Marina Bay Sands Skypark', position: { x: 70, y: 205, z: 20 }, inspected: false },
        { name: 'Downtown Heliport Pad', position: { x: 0, y: 5, z: 0 }, inspected: false },
        { name: 'One Raffles Quay Tower', position: { x: -260, y: 220, z: 80 }, inspected: false },
        { name: 'Gardens by the Bay Supertree', position: { x: 220, y: 50, z: -150 }, inspected: false },
        { name: 'Marina Bay Financial Centre', position: { x: -180, y: 240, z: 120 }, inspected: false },
        { name: 'Singapore Flyer Observation Wheel', position: { x: 340, y: 165, z: -40 }, inspected: false }
      ],
      nyc: [
        { name: 'One World Trade Center', position: { x: 80, y: 417, z: -140 }, inspected: false },
        { name: 'Battery Park Helipad', position: { x: -40, y: 5, z: 220 }, inspected: false },
        { name: 'Wall Street NYSE', position: { x: 120, y: 120, z: -30 }, inspected: false },
        { name: 'Brooklyn Bridge Tower', position: { x: 380, y: 84, z: 120 }, inspected: false },
        { name: 'Empire State Building', position: { x: 450, y: 380, z: -600 }, inspected: false }
      ],
      sf: [
        { name: 'Transamerica Pyramid', position: { x: 40, y: 260, z: -160 }, inspected: false },
        { name: 'Salesforce Tower', position: { x: 180, y: 326, z: 90 }, inspected: false },
        { name: 'Ferry Building Tower', position: { x: 260, y: 75, z: -80 }, inspected: false },
        { name: 'Bay Bridge Anchorage', position: { x: 350, y: 160, z: 220 }, inspected: false }
      ],
      paris: [
        { name: 'Eiffel Tower Spire', position: { x: 0, y: 330, z: 0 }, inspected: false },
        { name: 'Champ de Mars Monument', position: { x: 0, y: 25, z: 240 }, inspected: false },
        { name: 'Trocadéro Fountains', position: { x: -20, y: 35, z: -280 }, inspected: false },
        { name: 'Pont d\'Iéna River Arch', position: { x: -10, y: 22, z: -120 }, inspected: false }
      ],
      tokyo: [
        { name: 'Tokyo Tower Main Deck', position: { x: 60, y: 332, z: 120 }, inspected: false },
        { name: 'Shibuya Scramble Crossing', position: { x: 0, y: 18, z: 0 }, inspected: false },
        { name: 'Shibuya 109 Iconic Spire', position: { x: -40, y: 110, z: -70 }, inspected: false },
        { name: 'Miyashita Park Skydeck', position: { x: 120, y: 70, z: -140 }, inspected: false }
      ],
      london: [
        { name: 'Tower Bridge North Pylon', position: { x: 0, y: 65, z: 0 }, inspected: false },
        { name: 'The Shard Summit', position: { x: -280, y: 310, z: 180 }, inspected: false },
        { name: 'HMS Belfast Radar Mast', position: { x: -160, y: 32, z: 40 }, inspected: false },
        { name: 'London City Hall Plaza', position: { x: 90, y: 45, z: 70 }, inspected: false }
      ]
    };

    this.inspectionTargets = landmarkMap[citySpec.id] || landmarkMap.singapore;

    // Dense & Tough 3D Building Collision Matrix
    const buildingCatalog = {
      singapore: [
        { x: 0, z: 0, w: 55, d: 45, h: 200, name: 'Marina Bay Sands Tower 1' },
        { x: 65, z: 20, w: 55, d: 45, h: 200, name: 'Marina Bay Sands Tower 2' },
        { x: 130, z: 40, w: 55, d: 45, h: 200, name: 'Marina Bay Sands Tower 3' },
        { x: 65, z: 20, w: 220, d: 42, h: 10, baseY: 200, name: 'Marina Bay Sands SkyPark' },
        { x: -180, z: 120, w: 50, d: 50, h: 280, name: 'Marina Bay Financial Centre' },
        { x: -260, z: 80, w: 50, d: 50, h: 245, name: 'One Raffles Quay' },
        { x: 220, z: -150, w: 40, d: 40, h: 50, name: 'Supertree Grove Center' },
        { x: 180, z: -180, w: 35, d: 35, h: 42, name: 'Supertree West' },
        { x: 260, z: -120, w: 35, d: 35, h: 38, name: 'Supertree East' },
        { x: 340, z: -40, w: 30, d: 30, h: 165, name: 'Singapore Flyer' }
      ],
      nyc: [
        { x: 80, z: -140, w: 55, d: 55, h: 417, name: 'One World Trade Center' },
        { x: 120, z: -160, w: 45, d: 45, h: 280, name: '2 World Trade Center' },
        { x: 90, z: -190, w: 45, d: 45, h: 260, name: '3 World Trade Center' },
        { x: 60, z: -170, w: 45, d: 45, h: 220, name: '4 World Trade Center' },
        { x: 120, z: -30, w: 50, d: 45, h: 120, name: 'Wall Street NYSE' },
        { x: 155, z: -35, w: 42, d: 42, h: 250, name: '40 Wall Street' },
        { x: 175, z: -60, w: 40, d: 40, h: 270, name: '70 Pine Street Tower' },
        { x: 135, z: -75, w: 55, d: 45, h: 210, name: '28 Liberty Street Plaza' },
        { x: -40, z: 220, w: 35, d: 35, h: 14, name: 'Battery Park Helipad' },
        { x: 380, z: 120, w: 50, d: 50, h: 84, name: 'Brooklyn Bridge Tower' },
        { x: 450, z: -600, w: 65, d: 50, h: 443, name: 'Empire State Building' }
      ],
      sf: [
        { x: 40, z: -160, w: 48, d: 48, h: 260, name: 'Transamerica Pyramid' },
        { x: 180, z: 90, w: 55, d: 55, h: 326, name: 'Salesforce Tower' },
        { x: 120, z: 40, w: 45, d: 45, h: 210, name: '181 Fremont' },
        { x: 260, z: -80, w: 65, d: 45, h: 75, name: 'Ferry Building Tower' },
        { x: 350, z: 220, w: 55, d: 55, h: 160, name: 'Bay Bridge Anchorage' }
      ],
      paris: [
        { x: 0, z: 0, w: 45, d: 45, h: 330, name: 'Eiffel Tower Spire' },
        { x: 0, z: 240, w: 40, d: 60, h: 25, name: 'Champ de Mars Monument' },
        { x: -20, z: -280, w: 80, d: 50, h: 35, name: 'Trocadéro Fountains' },
        { x: -10, z: -120, w: 60, d: 30, h: 22, name: 'Pont d\'Iéna River Arch' }
      ],
      tokyo: [
        { x: 60, z: 120, w: 45, d: 45, h: 332, name: 'Tokyo Tower Main Deck' },
        { x: 0, z: 0, w: 45, d: 45, h: 18, name: 'Shibuya Scramble Crossing' },
        { x: -40, z: -70, w: 40, d: 40, h: 110, name: 'Shibuya 109 Iconic Spire' },
        { x: 120, z: -140, w: 65, d: 50, h: 70, name: 'Miyashita Park Skydeck' }
      ],
      london: [
        { x: 0, z: 0, w: 50, d: 40, h: 65, name: 'Tower Bridge North Pylon' },
        { x: 0, z: 70, w: 50, d: 40, h: 65, name: 'Tower Bridge South Pylon' },
        { x: -280, z: 180, w: 55, d: 55, h: 310, name: 'The Shard Summit' },
        { x: -160, z: 40, w: 55, d: 30, h: 32, name: 'HMS Belfast Radar Mast' }
      ]
    };

    this.buildingBoxes = (buildingCatalog[citySpec.id] || buildingCatalog.singapore).map(b => ({
      x: b.x,
      z: b.z,
      w: b.w,
      d: b.d,
      h: b.h,
      baseY: b.baseY || 0,
      name: b.name
    }));

    // Render iconic real-world 3D architectural landmarks for this city
    this.render3DBuildingEntities(citySpec);
  }

  render3DBuildingEntities(citySpec) {
    if (!this.viewer || !this.viewer.entities) return;

    // Remove any previously added architectural entities
    if (this._customBuildingEntities && this._customBuildingEntities.length > 0) {
      this._customBuildingEntities.forEach(ent => {
        try { this.viewer.entities.remove(ent); } catch (_) {}
      });
    }
    this._customBuildingEntities = [];

    // Clean Helipad Landing Pad at Base Origin (0, 0, 0)
    const pos = this.localToWorldCartesian(0, 0.4, 0);
    const pad = this.viewer.entities.add({
      name: 'Helipad_Alpha_Home',
      position: pos,
      cylinder: {
        length: 0.6,
        topRadius: 14,
        bottomRadius: 14,
        material: Cesium.Color.fromCssColorString('rgba(16, 185, 129, 0.45)'),
        outline: true,
        outlineColor: Cesium.Color.fromCssColorString('#00ff88'),
        outlineWidth: 1.5
      }
    });
    this._customBuildingEntities.push(pad);
  }

  setCity(cityKey, onComplete = null) {
    const spec = this.cityPresets[cityKey] || this.cityPresets.nyc;
    this.currentCityKey = cityKey;
    this.currentCity = spec;
    this.updateCoordinateFrame(spec);

    // Immediately reset camera vector so camera does not lerp through Earth core
    if (window.cesiumGimbalCamera && window.cesiumGimbalCamera.resetCameraPosition) {
      window.cesiumGimbalCamera.resetCameraPosition();
    }

    if (this.viewer && this.viewer.camera) {
      this.viewer.camera.flyTo({
        destination: Cesium.Cartesian3.fromDegrees(spec.lon, spec.lat, spec.baseHeight + spec.initialAlt),
        orientation: {
          heading: Cesium.Math.toRadians(spec.initialHeading),
          pitch: Cesium.Math.toRadians(spec.initialPitch),
          roll: 0.0
        },
        duration: 2.0,
        complete: () => {
          if (onComplete) onComplete(spec);
        }
      });
    }

    return spec;
  }

  setCustomCoordinates(lon, lat, baseHeight = 20) {
    const spec = {
      id: 'custom',
      name: 'Custom Location',
      district: `${lat.toFixed(4)}°, ${lon.toFixed(4)}°`,
      lon: lon,
      lat: lat,
      baseHeight: baseHeight,
      initialHeading: 0,
      initialPitch: -20,
      initialAlt: 60.0
    };
    this.currentCity = spec;
    this.currentDistrictName = spec.district;
    this.updateCoordinateFrame(spec);

    if (window.cesiumGimbalCamera && window.cesiumGimbalCamera.resetCameraPosition) {
      window.cesiumGimbalCamera.resetCameraPosition();
    }

    this.viewer.camera.flyTo({
      destination: Cesium.Cartesian3.fromDegrees(lon, lat, baseHeight + 60.0),
      orientation: {
        heading: 0,
        pitch: Cesium.Math.toRadians(-20),
        roll: 0.0
      },
      duration: 1.5
    });
  }

  /**
   * Convert local flight space (x = East, y = Altitude, z = South/North)
   * to Earth Cartesian3 (ECEF) world coordinates.
   */
  localToWorldCartesian(localX, localY, localZ, result = new Cesium.Cartesian3()) {
    // Three.js local flight space: X is East (+), Y is Up (+), Z is South (+)
    // Cesium ENU local space: X is East (+), Y is North (+), Z is Up (+)
    const local = new Cesium.Cartesian3(localX, -localZ, localY);
    return Cesium.Matrix4.multiplyByPoint(this.enuTransform, local, result);
  }

  /**
   * Convert local drone orientation (Three.js Quaternion)
   * to Earth Cartesian world quaternion.
   */
  localToWorldQuaternion(qx, qy, qz, qw, result = new Cesium.Quaternion()) {
    // Map Three quaternion (X, Y, Z, W) to Cesium ENU (X, -Z, Y, W)
    const localQuat = new Cesium.Quaternion(qx, -qz, qy, qw);
    return Cesium.Quaternion.multiply(this.enuQuat, localQuat, result);
  }

  /**
   * Sample real-world elevation from Google 3D Tiles at current longitude/latitude.
   */
  sampleHeight(worldCartesian) {
    if (!this.viewer || !this.viewer.scene) return 0.0;
    try {
      const cartographic = Cesium.Cartographic.fromCartesian(worldCartesian);
      if (!cartographic) return 0.0;
      const height = this.viewer.scene.sampleHeight(cartographic, [this.tileset]);
      return (height !== undefined && Number.isFinite(height)) ? height : this.currentCity.baseHeight;
    } catch (e) {
      return this.currentCity.baseHeight;
    }
  }

  getTerrainHeight(x, z) {
    return 0.0;
  }

  getNearbyBuildings(x, z, radius = 90) {
    return this.buildingBoxes.filter(b => {
      const halfW = (b.w || 35) / 2;
      const halfD = (b.d || 35) / 2;
      const dx = Math.max(0, Math.abs(b.x - x) - halfW);
      const dz = Math.max(0, Math.abs(b.z - z) - halfD);
      return (dx * dx + dz * dz) <= (radius * radius);
    });
  }

  setWeather(preset) {
    if (!this.viewer) return;
    this.currentWeatherPreset = preset;
    const scene = this.viewer.scene;
    const canvas = this.viewer.canvas;
    const container = document.getElementById(this.containerId);

    // Dynamic solar time & sun elevation according to weather
    const weatherTimes = {
      day: '2026-06-21T16:00:00Z',      // 12:00 PM EDT (High noon sun)
      sunset: '2026-06-21T23:35:00Z',   // 19:35 PM EDT (Golden hour sunset)
      night: '2026-06-22T04:30:00Z',    // 00:30 AM EDT (Midnight starry sky)
      fog: '2026-06-21T10:15:00Z',      // 06:15 AM EDT (Dawn low-visibility haze)
      rain: '2026-06-21T19:30:00Z'      // 15:30 PM EDT (Overcast storm front)
    };

    if (weatherTimes[preset] && typeof Cesium !== 'undefined' && Cesium.JulianDate) {
      try {
        this.viewer.clock.currentTime = Cesium.JulianDate.fromIso8601(weatherTimes[preset]);
      } catch (_) {}
    }

    // High-Vibrancy Atmosphere & Sky Background Colors according to weather
    const skyColors = {
      day: '#38bdf8',      // Vivid crisp blue daylight sky
      sunset: '#c2410c',   // Golden hour sunset amber-crimson
      night: '#030b1c',    // Deep midnight indigo sky
      fog: '#94a3b8',      // Atmospheric low-vis mist
      rain: '#1e293b'      // Storm front dark charcoal
    };

    const globeColors = {
      day: '#0284c7',
      sunset: '#9a3412',
      night: '#020617',
      fog: '#64748b',
      rain: '#111827'
    };

    const skyGradients = {
      day: 'linear-gradient(180deg, #0284c7 0%, #38bdf8 45%, #7dd3fc 75%, #bae6fd 100%)',
      sunset: 'linear-gradient(180deg, #3b0764 0%, #991b1b 28%, #ea580c 60%, #f59e0b 82%, #fde047 100%)',
      night: 'radial-gradient(ellipse at 70% 30%, #1e3a8a 0%, #0c1b3a 45%, #020b1c 100%)',
      fog: 'linear-gradient(180deg, #475569 0%, #64748b 40%, #94a3b8 75%, #cbd5e1 100%)',
      rain: 'linear-gradient(180deg, #090d16 0%, #111827 30%, #1e293b 65%, #334155 100%)'
    };

    if (container && skyGradients[preset]) {
      container.style.background = skyGradients[preset];
    }
    if (typeof document !== 'undefined' && document.body && skyGradients[preset]) {
      document.body.style.background = skyGradients[preset];
    }

    // Canvas atmospheric filter
    if (canvas) {
      if (preset === 'day') {
        canvas.style.filter = 'none';
      } else if (preset === 'sunset') {
        canvas.style.filter = 'sepia(30%) saturate(150%) hue-rotate(-10deg) contrast(108%)';
      } else if (preset === 'night') {
        canvas.style.filter = 'brightness(60%) contrast(135%) hue-rotate(195deg) saturate(95%)';
      } else if (preset === 'fog') {
        canvas.style.filter = 'contrast(80%) brightness(110%) blur(0.2px) saturate(65%)';
      } else if (preset === 'rain') {
        canvas.style.filter = 'contrast(120%) brightness(82%) saturate(72%) hue-rotate(5deg)';
      }
    }

    // Atmospheric Fog Density & SkyAtmosphere Shifting
    if (scene) {
      // Scene Background Color - WebGL canvas clears directly to realistic weather sky!
      if (skyColors[preset] && typeof Cesium !== 'undefined' && Cesium.Color) {
        scene.backgroundColor = Cesium.Color.fromCssColorString(skyColors[preset]);
      }

      // Globe base color matches atmosphere
      if (scene.globe && globeColors[preset] && typeof Cesium !== 'undefined' && Cesium.Color) {
        scene.globe.baseColor = Cesium.Color.fromCssColorString(globeColors[preset]);
        scene.globe.enableLighting = (preset === 'sunset' || preset === 'night');
      }

      // SkyBox control: NEVER show outer-space starfield cube map!
      if (scene.skyBox) {
        scene.skyBox.show = false;
      }

      if (scene.sun) scene.sun.show = (preset !== 'night');
      if (scene.moon) scene.moon.show = (preset === 'night');

      if (scene.fog) {
        scene.fog.enabled = true;
        if (preset === 'fog') {
          scene.fog.density = 0.0032;
          scene.fog.minimumBrightness = 0.58;
        } else if (preset === 'rain') {
          scene.fog.density = 0.0018;
          scene.fog.minimumBrightness = 0.28;
        } else if (preset === 'night') {
          scene.fog.density = 0.0003;
          scene.fog.minimumBrightness = 0.08;
        } else {
          scene.fog.density = 0.0001;
          scene.fog.minimumBrightness = 0.40;
        }
      }

      if (scene.skyAtmosphere) {
        scene.skyAtmosphere.show = (preset !== 'night');
        if (preset === 'sunset') {
          scene.skyAtmosphere.hueShift = -0.22;
          scene.skyAtmosphere.saturationShift = 0.65;
          scene.skyAtmosphere.brightnessShift = 0.22;
        } else if (preset === 'fog') {
          scene.skyAtmosphere.hueShift = 0.0;
          scene.skyAtmosphere.saturationShift = -0.70;
          scene.skyAtmosphere.brightnessShift = 0.15;
        } else if (preset === 'rain') {
          scene.skyAtmosphere.hueShift = 0.05;
          scene.skyAtmosphere.saturationShift = -0.45;
          scene.skyAtmosphere.brightnessShift = -0.30;
        } else {
          // day
          scene.skyAtmosphere.hueShift = 0.0;
          scene.skyAtmosphere.saturationShift = 0.25;
          scene.skyAtmosphere.brightnessShift = 0.25;
        }
      }
    }
  }

  setWeatherPreset(preset) {
    this.setWeather(preset);
  }

  update(dt, now, dronePos) {
    // Spatial update if needed
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = CesiumWorld;
} else if (typeof window !== 'undefined') {
  window.CesiumWorld = CesiumWorld;
}
