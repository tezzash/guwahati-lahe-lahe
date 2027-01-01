import * as THREE from 'three';
import { CSM } from 'three/examples/jsm/csm/CSM.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { SoundEngine } from './audio';
import {
  ADJACENCY,
  auditCityGraph,
  closestGroundRoad,
  EDGE_MAP,
  EDGE_SAMPLES,
  evaluateEdgeAt,
  findRoadRoute,
  getDistrictAt,
  getEdgeLength,
  getRiverBoundsAt,
  getSignalState,
  groundHeightAt,
  isInsideRiver,
  isUnderElevatedDeck,
  LOCKED_EXIT_PINS,
  NODE_MAP,
  rideHeightAt,
  ROAD_EDGES,
  ROAD_NODES,
  SIGNAL_INTERSECTIONS,
  UMANANDA_CENTER,
} from './cityGraph';
import {
  applySlidingCollision,
  createSatResult,
  createVehiclePhysicsState,
  ENTITY_OBB_EXTENTS,
  overlapsVertical,
  setInteriorSurfaceOverride,
  StaticObbCollider,
  stepVehiclePhysics,
  testObbVsObb,
  VehiclePhysicsState,
} from './physics';
import {
  buildExteriorPortalRigs,
  buildLandmarkInterior,
  ExteriorPortalRig,
  getPanBazarPortals,
  LandmarkInteriorBuild,
  LandmarkPortalDef,
} from './landmarkPortals';
import { buildCharacterRig, buildVehicleRig, CharacterRig, VehicleRig } from './models';
import {
  buildAllGuwahatiFlyovers,
  buildDeadEndTerminals,
  buildDistantHillsHorizon,
  buildJunctionFilletsAndRotaries,
  buildKumarBhaskarVarmaSetu,
  buildNewSaraighatBridge,
  buildRoadHardwareAndDressing,
  buildSaraighatBridge,
  KnockableProp,
} from './riverBridges';
import { buildGuwahatiCityDressing } from './cityDressing';
import { createAtmosphereSkyDome, SkyDomeController } from './skyDome';
import { FRAME_RATE_FPS, GameSettings, loadSettings, persistSettings } from './settings';
import { createInitialSave, hasSavedGame, loadSave, persistSave } from './storage';
import { createTextureAtlas, TextureAtlas } from './textures';
import {
  BoatStyleId,
  EngineCallbacks,
  GamePhase,
  HudSnapshot,
  LandmarkId,
  MinimapTrafficDot,
  ModalType,
  PhotoFilterPreset,
  SaveState,
  TimePreset,
  VEHICLE_CATALOG,
  VehicleId,
  WeatherMode,
} from './types';
import { createReflectiveWaterMaterial, ReflectiveWaterUniforms } from './waterShader';
import { SpatialObbGrid } from './spatialHash';
import { getSharedMaterialLibrary } from './materialLibrary';
import { createCityLivingSystem, CityLivingSystem } from './cityLiving';
import {
  ALL_GUWAHATI_DISTRICTS,
  SPEED_TRAPS,
  findNearbyPitstop,
  generateContractOffers,
  generatePanBazarOffers,
  snapRoadWaypointY,
} from './missions';
import { cameraModeLabel, cycleCameraMode, radioStationMeta } from './settings';
import { ActiveContract, ContractOffer, InteriorMinimapData, PitstopPrompt } from './types';
import {
  CLEAN_BASE_PAD,
  projectGpsToWorld,
  USE_OLD_WORLD,
  WATER_Y,
} from './projection';
import { getPanBazarGraph } from './panBazarGraph';
import { buildPanBazarRoadWorld, PanBazarWorldBuild } from './panBazarRoadBuilder';
import { createPanBazarLivingSystem, PanBazarLivingSystem } from './panBazarLiving';
import {
  createPanBazarPitstops,
  getPanBazarSignalState,
  PanBazarPitstopsSystem,
} from './panBazarPitstops';
import { createAssamTeaEstates, AssamTeaEstatesSystem } from './assamTeaEstates';
import { createGuwahatiLandmarks, GuwahatiLandmarksSystem } from './guwahatiLandmarks';
import {
  createGuwahatiLandmarksPlus,
  getPanBazarZoneAt,
  GuwahatiLandmarksPlusSystem,
  PAN_BAZAR_PASSPORT_ZONES,
} from './guwahatiLandmarksPlus';
import { disposeAssetRegistry, loadBundledHdriEnvironment } from './assetRegistry';
import {
  buildHeldWeaponMesh,
  CombatFxSystem,
  createCombatFxSystem,
  WEAPON_CATALOG,
  WeaponId,
} from './guwahatiCombat';
import {
  createSeamlessInteriors,
  SeamlessInteriorsSystem,
  SeamlessPromptInfo,
} from './guwahatiInteriorsSeamless';
import {
  createGuwahatiDestruction,
  GuwahatiDestructionSystem,
} from './guwahatiDestruction';
import {
  createGuwahatiMonsoon,
  GuwahatiMonsoonSystem,
} from './guwahatiMonsoon';
import {
  createGuwahatiPopStunts,
  GuwahatiPopStuntsSystem,
} from './guwahatiPopStunts';
import {
  createGuwahatiUrbanInfill,
  GuwahatiUrbanInfillSystem,
} from './guwahatiUrbanInfill';
import { createPanBazarMarkets, PanBazarMarketsSystem } from './panBazarMarkets';
import { createGuwahatiRailNetwork, GuwahatiRailNetworkSystem } from './guwahatiRailNetwork';
import { createGuwahatiCityInfra, GuwahatiCityInfraSystem } from './guwahatiCityInfra';
import { createPanBazarAtmosphere, PanBazarAtmosphereSystem } from './panBazarAtmosphere';
import { PanBazarController, GUWAHATI_TRIVIA, appendReceipt } from './engine/panBazarController';
import { GARAGE_UPGRADE_CATALOG, GarageUpgrades, getDynamicFuelPrice, QUICK_MISSIONS } from './guwahatiQuestsAndUpgrades';

type TrafficKind =
  | 'bus'
  | 'van'
  | 'auto'
  | 'toto'
  | 'car'
  | 'car_sedan'
  | 'car_ambassador'
  | 'car_suv'
  | 'car_pickup'
  | 'car_coupe'
  | 'car_ev'
  | 'bike'
  | 'bullet_350'
  | 'streetfighter'
  | 'scooty';

interface TrafficVehicle {
  kind: TrafficKind;
  rig: VehicleRig;
  edgeId: string;
  forward: boolean;
  t: number;
  speed: number;
  maxSpeed: number;
  laneOffset: number;
  baseLaneOffset: number;
  targetLaneOffset: number;
  hornNudge: number;
  hornNudgeTimer: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  stopping: boolean;
  honkCooldown: number;
  blinkerDir: 'none' | 'left' | 'right';
  blinkerTimer: number;
}

interface SignalVisual {
  nodeId: string;
  x: number;
  z: number;
  y: number;
  ewRed: THREE.MeshBasicMaterial;
  ewAmber: THREE.MeshBasicMaterial;
  ewGreen: THREE.MeshBasicMaterial;
  nsRed: THREE.MeshBasicMaterial;
  nsAmber: THREE.MeshBasicMaterial;
  nsGreen: THREE.MeshBasicMaterial;
}

interface SkidMarkEntry {
  mesh: THREE.Mesh;
  active: boolean;
}

interface SparkParticle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
}

export class GuwahatiWorldEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private atlas!: TextureAtlas;
  private sound = new SoundEngine();

  private phase: GamePhase = 'title';
  private modal: ModalType = null;
  private save: SaveState;
  private hasExistingSave: boolean;
  private settings: GameSettings;

  // Player physics & rig
  private phys: VehiclePhysicsState;
  private playerWalkCycle = 0;
  private charRig!: CharacterRig;
  private vehicleRigs: Partial<Record<VehicleId, VehicleRig>> = {};
  private parkedRig: VehicleRig | null = null;
  private parkedPos: { x: number; y: number; z: number; yaw: number; kind: VehicleId } | null = null;

  // Player headlight & brake glow lights
  private headlightL!: THREE.SpotLight;
  private headlightR!: THREE.SpotLight;
  private headlightTargetL!: THREE.Object3D;
  private headlightTargetR!: THREE.Object3D;
  private brakeGlowLight!: THREE.PointLight;

  // Camera state
  private camYaw = -Math.PI / 2;
  private camPitch = 0.39;
  private camPos = new THREE.Vector3();
  private camVel = new THREE.Vector3();
  private camLook = new THREE.Vector3();
  private camLookTargetScratch = new THREE.Vector3();
  private scratchUp = new THREE.Vector3(0, 1, 0);
  private scratchDir = new THREE.Vector3();
  private scratchRight = new THREE.Vector3();
  private scratchOrigin = new THREE.Vector3();
  private scratchEnd = new THREE.Vector3();
  private scratchFwd = new THREE.Vector3();
  private camRoll = 0;
  private camShake = 0;
  private pointerLocked = false;
  private hasLastGyroMouse = false;
  private lastGyroLookTime = -10;
  private dragActive = false;
  private lastMouseX = 0;
  private lastMouseY = 0;

  // Photo Mode state
  private photoMode = false;
  private photoYaw = 0.6;
  private photoPitch = 0.25;
  private photoDist = 8.5;
  private photoFov = 48;
  private photoFilter: PhotoFilterPreset = 'none';
  private photoHideUi = false;

  // Controls
  private keys = new Set<string>();
  private touchThrottle = 0;
  private touchSteer = 0;
  private touchHandbrake = false;
  private jumpQueued = false;
  private headlightsOn = false;
  private headlightsManualOverride = false;
  private hazardsOn = false;
  private cruiseSpeedMs: number | null = null;
  private indicator: 'none' | 'left' | 'right' = 'none';
  private prevBlinkPulse = false;

  // World colliders & structures
  private staticObbs: StaticObbCollider[] = [];
  private staticObbGrid = new SpatialObbGrid(26);
  private lastSafeRoadPoint = { x: 0, y: 0, z: 0, yaw: Math.PI };
  private hdriEnvRT: THREE.WebGLRenderTarget | null = null;
  private disposed = false;
  private playerContactShadow: THREE.Mesh | null = null;
  private panBazarWorld: PanBazarWorldBuild | null = null;
  private panBazarLiving: PanBazarLivingSystem | null = null;
  private panBazarPitstops: PanBazarPitstopsSystem | null = null;
  private assamTeaEstates: AssamTeaEstatesSystem | null = null;
  private guwahatiLandmarks: GuwahatiLandmarksSystem | null = null;
  private panBazarMarkets: PanBazarMarketsSystem | null = null;
  private railNetwork: GuwahatiRailNetworkSystem | null = null;
  private cityInfra: GuwahatiCityInfraSystem | null = null;
  private panBazarAtmosphere: PanBazarAtmosphereSystem | null = null;
  private panBazarCtrl: PanBazarController | null = null;
  private landmarksPlus: GuwahatiLandmarksPlusSystem | null = null;
  private combatFx: CombatFxSystem | null = null;
  private seamlessInteriors: SeamlessInteriorsSystem | null = null;
  private destruction: GuwahatiDestructionSystem | null = null;
  private monsoon: GuwahatiMonsoonSystem | null = null;
  private popStunts: GuwahatiPopStuntsSystem | null = null;
  private urbanInfill: GuwahatiUrbanInfillSystem | null = null;
  private doorAnimSec = 0;
  private trunkAnimSec = 0;
  private stuntMode = false;
  private turboAutoActive = false;
  private dancing = false;
  private chaiBuffSec = 0;
  private chillAuraSec = 0;
  private autoSlowMoSec = 0;
  private comicPopup: { id: number; text: string; color: string; angle: number } | null = null;
  private comicPopupUntil = 0;
  private comicPopupId = 0;
  private lastDriftPopupAt = -10;
  private lastAirPopupAt = -10;
  private activeWeapon: WeaponId = 'unarmed';
  private ammoPistol = 72;
  private ammoRifle = 180;
  private ammoGrenade = 6;
  private weaponWheelOpen = false;
  private aiming = false;
  private fireHeld = false;
  private fireCooldown = 0;
  private meleeComboIdx = 0;
  private meleeResetTimer = 0;
  private reticleSpread = 1;
  private hitMarkerAlpha = 0;
  private hitMarkerKill = false;
  private vehicleFireSec: number | null = null;
  private bumperDetached = false;
  private doorDetached = false;
  private smokeTick = 0;
  private seamlessPrompt: SeamlessPromptInfo | null = null;
  private rooftopOverrideY: number | null = null;
  private heldWeaponMesh: THREE.Group | null = null;
  private heldWeaponId: WeaponId = 'unarmed';
  private cachedRideSample: { roadName: string; onRoad: boolean } = { roadName: 'Pan Bazar', onRoad: true };
  private lastRailBellAt = -10;
  private lastTrainHornAt = -20;
  private lastTrafficHonkAt = -10;
  private lastCrossingRewardAt = -30;
  private lastGreetBonusAt = -10;
  private lastRoadName = '';
  private lastRoadToastAt = -20;
  private lastRoadCheckAt = -1;
  private lastGravelAt = -2;
  private healthPct = 100;
  private armorPct = 100;
  private wantedLevel = 0;
  private wantedCoolTimer = 0;
  private policeOrbitPhase = 0;
  private neighborhoodBanner: { id: number; title: string; subtitle: string } | null = null;
  private neighborhoodBannerUntil = 0;
  private neighborhoodBannerId = 0;
  private lastBannerDistrict = '';
  private portalDefs: LandmarkPortalDef[] = [];
  private portalRigs: ExteriorPortalRig[] = [];
  private portalGroup: THREE.Group | null = null;
  private portalDisposeFn: (() => void) | null = null;
  private activeInterior: LandmarkInteriorBuild | null = null;
  private lastInteriorZoneId: string | null = null;
  private exteriorObbs: StaticObbCollider[] = [];
  private exteriorReturnState: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    vehicle: VehicleId;
    camYaw: number;
  } | null = null;
  private portalReturnStack: Array<{
    interiorId: LandmarkId;
    x: number;
    y: number;
    z: number;
    yaw: number;
    camYaw: number;
  }> = [];
  private playerBoatRig: {
    group: THREE.Group;
    rowboatGrp: THREE.Group;
    swanGrp: THREE.Group;
    duckGrp: THREE.Group;
    ferryGrp: THREE.Group;
    speedboatGrp: THREE.Group;
    boaterGrp: THREE.Group;
    paddles: THREE.Mesh[];
    wakeL: THREE.Mesh;
    wakeR: THREE.Mesh;
  } | null = null;
  private boatStyle: BoatStyleId = 'swan_pedalo';
  private nearbyInteract: HudSnapshot['nearbyInteract'] = null;
  private activePlaque: HudSnapshot['activePlaque'] = null;
  private activePlaqueSpot: { x: number; z: number } | null = null;
  private boatingTour = {
    active: false,
    completed: false,
    buoyIndex: 0,
    timeLeftS: 150,
    score: 0,
    bestScore: 0,
    speciesSpotted: [] as string[],
  };
  private lastWaterWallToastAt = 0;
  private nearbyPortal: HudSnapshot['nearbyPortal'] = null;
  private portalFadeAlpha = 0;
  private portalTransition: {
    phase: 'fade_out' | 'fade_in';
    target: LandmarkId | 'exit';
    elapsed: number;
  } | null = null;
  private lastWalkOnlyToastAt = 0;
  private exitBeacons: THREE.MeshBasicMaterial[] = [];
  private knockables: KnockableProp[] = [];
  private retroMats: THREE.MeshStandardMaterial[] = [];
  private cityLiving!: CityLivingSystem;

  // Dynamic traffic & dusk-to-dawn lighting
  private traffic: TrafficVehicle[] = [];
  private signalVisuals: SignalVisual[] = [];
  private lampBulbMats: THREE.MeshBasicMaterial[] = [];
  private lampGlowInst: THREE.InstancedMesh | null = null;
  private lampGlowMat: THREE.MeshBasicMaterial | null = null;
  private lampGlowTex: THREE.CanvasTexture | null = null;

  // Atmosphere, lighting, CSM & water
  private sunLight!: THREE.DirectionalLight;
  private csm: CSM | null = null;
  private csmMaterials = new Set<THREE.Material>();
  private pmremGen: THREE.PMREMGenerator | null = null;
  private envRT: THREE.WebGLRenderTarget | null = null;
  private hemiLight!: THREE.HemisphereLight;
  private ambLight!: THREE.AmbientLight;
  private skyDome!: SkyDomeController;
  private riverUniforms!: ReflectiveWaterUniforms;
  private riverMat!: THREE.ShaderMaterial;
  private roadAsphaltMats: THREE.MeshStandardMaterial[] = [];
  private roadPadMats: THREE.MeshStandardMaterial[] = [];
  private roadWetness = 0;
  private underpassDarkness = 0;
  private underBridgeCamBlend = 0;
  private lastDeckBottomY = 99;
  private baseSunIntensity = 2.2;
  private rainLines!: THREE.LineSegments;
  private speedStreaks!: THREE.LineSegments;
  private speedStreakMat!: THREE.LineBasicMaterial;
  private lightningAlpha = 0;
  private nextLightningAt = 24;
  private thunderDelay = -1;

  // Skid marks, scrape sparks, engine smoke & wet tire spray
  private skidMarks: SkidMarkEntry[] = [];
  private skidIndex = 0;
  private skidDistAccum = 0;
  private sparks: SparkParticle[] = [];
  private sprayParticles: SparkParticle[] = [];
  private smokeParticles: SparkParticle[] = [];
  private sprayTimer = 0;
  private smokeTimer = 0;
  private prevThrottleSign = 0;
  private exhaustPopCooldown = 0;
  private lastScrapeSoundAt = 0;

  // Route, Waypoint & Gameplay Economy
  private customWaypoint: { x: number; z: number; label: string } | null = null;
  private routePoints: Array<{ x: number; z: number; y: number }> = [];
  private routeLine!: THREE.Line;
  private waypointBeacon!: THREE.Mesh;
  private contractRingMesh!: THREE.Mesh;
  private contractBeamMesh!: THREE.Mesh;
  private activeContract: ActiveContract | null = null;
  private availableOffers: ContractOffer[] = [];
  private pitstopNearby: PitstopPrompt | null = null;
  private speedTrapCooldowns = new Map<string, number>();
  private lastChallanAt = -30;
  private driftComboSec = 0;
  private airComboSec = 0;
  private lastDistrictChecked = '';
  private zeroSixtyStartMs = 0;
  private zeroSixtyBestSec: number | null = null;

  // Timing & telemetry
  private animId = 0;
  private lastFrameMs = 0;
  private simTime = 0;
  private timeOfDay = 16.92;
  private weatherPreset: WeatherMode | 'auto' = 'clear';
  private activeWeather: WeatherMode = 'clear';
  private rainIntensity = 0;
  private hudTimer = 0;
  private autoSaveTimer = 0;
  private distanceAccumM = 0;

  // Software GL guard & dynamic resolution scaling
  private isSoftwareGl = false;
  private renderInFlight = false;
  private glSyncObj: WebGLSync | null = null;
  private nextDrawAtMs = 0;
  private nextFpsFrameAtMs = 0;
  private avgFrameMs = 16.6;
  private currentDpr = 1;
  private resAdjustCooldown = 0;

  // Reusable scratch objects (zero per-frame GC)
  private satOut = createSatResult();
  private sunDirScratch = new THREE.Vector3(0.4, 0.5, 0.6);
  private csmDirScratch = new THREE.Vector3(-0.4, -0.5, -0.6);
  private fogColorScratch = new THREE.Color(0xc5dce8);
  private colorWhite = new THREE.Color(0xffffff);
  private colorWetRoad = new THREE.Color(0x6b727a);
  private colorPadDry = new THREE.Color(0x33373d);
  private colorPadWet = new THREE.Color(0x1b1f24);

  private toastState: { id: number; text: string; sub?: string; tone: 'info' | 'warn' } | null = null;
  private toastUntil = 0;
  private toastSeq = 1;
  private lastLockedToastAt = 0;

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.hasExistingSave = hasSavedGame();
    this.save = loadSave();
    this.settings = loadSettings();
    this.weatherPreset = this.save.weatherMode;
    this.activeWeather = this.save.weatherMode;
    this.sound.setMuted(this.save.muted);
    this.sound.setRadioStation(this.settings.radioStation);
    this.sound.setRadioVolume(this.settings.radioVolume);
    this.sound.setSfxVolume(this.settings.sfxVolume);

    const savedY = typeof this.save.playerY === 'number' && Number.isFinite(this.save.playerY) ? this.save.playerY : 0;
    const startH = USE_OLD_WORLD
      ? rideHeightAt(this.save.playerX, this.save.playerZ, savedY).y
      : getPanBazarGraph().sampleRideHeight(this.save.playerX, this.save.playerZ, savedY).y;
    this.phys = createVehiclePhysicsState(this.save.playerX, startH, this.save.playerZ, this.save.playerYaw);
    this.lastSafeRoadPoint = {
      x: this.save.playerX,
      y: Math.max(WATER_Y + 1.0, startH),
      z: this.save.playerZ,
      yaw: this.save.playerYaw,
    };

    this.initRendererAndScene();
    if (USE_OLD_WORLD) {
      this.buildPureGuwahatiWorld();
    } else {
      this.buildCleanBaseWorld();
    }
    this.buildPlayerRigs();
    if (USE_OLD_WORLD) {
      this.buildTraffic();
    }
    this.buildRainAndEffects();
    this.configureShadowsAndCsm();
    this.bindEvents();

    this.updateCamera(1);
    this.emitHud();

    if (USE_OLD_WORLD) {
      const audit = auditCityGraph();
      if (audit.lockedExitCount < 6) {
        console.warn('Guwahati exit check:', audit);
      }
    }

    this.lastFrameMs = performance.now();
    this.loop(this.lastFrameMs);
  }

  private initRendererAndScene(): void {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;

    const canvas = document.createElement('canvas');
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    const wantAA = this.settings.graphicsQuality !== 'low';
    const gl =
      (canvas.getContext('webgl2', { antialias: wantAA, powerPreference: 'high-performance', preserveDrawingBuffer: false }) as
        | WebGL2RenderingContext
        | null) ||
      (canvas.getContext('webgl', { antialias: wantAA, powerPreference: 'high-performance', preserveDrawingBuffer: false }) as
        | WebGLRenderingContext
        | null);

    let glRendererStr = '';
    let glVendorStr = '';
    if (gl) {
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      if (dbg) {
        glRendererStr = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '');
        glVendorStr = String(gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL) || '');
      }
      glRendererStr = `${glRendererStr} ${gl.getParameter(gl.RENDERER) || ''}`;
      glVendorStr = `${glVendorStr} ${gl.getParameter(gl.VENDOR) || ''}`;
    }
    this.isSoftwareGl = /swiftshader|llvmpipe|software|mesa offscreen|subzero/i.test(`${glRendererStr} ${glVendorStr}`);

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      context: gl ?? undefined,
      antialias: !this.isSoftwareGl && this.settings.graphicsQuality !== 'low',
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });

    this.currentDpr = this.computeBaseDpr();
    this.renderer.setPixelRatio(this.currentDpr);
    this.renderer.setSize(w, h);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.94;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && this.settings.graphicsQuality !== 'low';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0xc4d8e3, 0.00115);

    // Procedural outdoor PMREM sky environment (authentic sky/horizon/sun/ground reflections on glass & car paint)
    try {
      this.pmremGen = new THREE.PMREMGenerator(this.renderer);
      const envScene = new THREE.Scene();
      const skyGeo = new THREE.SphereGeometry(20, 16, 12);
      const skyMat = new THREE.ShaderMaterial({
        side: THREE.BackSide,
        vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
        fragmentShader: `
          varying vec3 vD;
          void main(){
            float y = vD.y;
            vec3 ground = vec3(0.14, 0.16, 0.13);
            vec3 horizon = vec3(0.92, 0.86, 0.78);
            vec3 zenith = vec3(0.24, 0.48, 0.82);
            vec3 col = y >= 0.0 ? mix(horizon, zenith, pow(clamp(y,0.0,1.0), 0.55)) : mix(horizon * 0.55, ground, pow(clamp(-y,0.0,1.0), 0.45));
            float sun = pow(max(dot(vD, normalize(vec3(0.65, 0.52, 0.55))), 0.0), 32.0);
            col += vec3(1.6, 1.35, 0.95) * sun;
            gl_FragColor = vec4(col, 1.0);
          }
        `,
      });
      const skyEnvMesh = new THREE.Mesh(skyGeo, skyMat);
      envScene.add(skyEnvMesh);
      this.envRT = this.pmremGen.fromScene(envScene, 0.02);
      skyGeo.dispose();
      skyMat.dispose();
      this.scene.environment = this.settings.graphicsQuality === 'low' ? null : this.envRT.texture;
      this.scene.environmentIntensity =
        this.settings.graphicsQuality === 'high' ? 0.56 : this.settings.graphicsQuality === 'medium' ? 0.42 : 0;
    } catch {
      if (!this.isSoftwareGl) {
        this.pmremGen = new THREE.PMREMGenerator(this.renderer);
        this.envRT = this.pmremGen.fromScene(new RoomEnvironment(), 0.04);
        this.scene.environment = this.envRT.texture;
      }
    }

    // Upgrade to bundled CC0 Poly Haven "Venice Sunset" Radiance HDRI for rich physically-based IBL
    if (!this.isSoftwareGl && this.settings.graphicsQuality !== 'low') {
      void loadBundledHdriEnvironment(this.renderer).then((hdri) => {
        if (!hdri || this.disposed) {
          hdri?.envRT.dispose();
          return;
        }
        this.hdriEnvRT?.dispose();
        this.hdriEnvRT = hdri.envRT;
        this.scene.environment = hdri.texture;
        this.scene.environmentIntensity = this.settings.graphicsQuality === 'high' ? 0.62 : 0.46;
      });
    }

    this.camera = new THREE.PerspectiveCamera(56, w / h, 0.45, 6200);

    // Balanced outdoor daylight lighting rig with tight player-centered shadow frustum
    this.hemiLight = new THREE.HemisphereLight(0xaecfe8, 0x4b5c43, 0.72);
    this.ambLight = new THREE.AmbientLight(0xfff1dc, 0.14);
    this.sunLight = new THREE.DirectionalLight(0xfff0d4, 1.65);
    this.sunLight.position.set(160, 210, 120);
    this.sunLight.castShadow = false;
    this.sunLight.shadow.mapSize.set(this.isSoftwareGl ? 1024 : 2048, this.isSoftwareGl ? 1024 : 2048);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 420;
    this.sunLight.shadow.camera.left = -58;
    this.sunLight.shadow.camera.right = 58;
    this.sunLight.shadow.camera.top = 58;
    this.sunLight.shadow.camera.bottom = -58;
    this.sunLight.shadow.bias = -0.0004;
    this.sunLight.shadow.normalBias = 0.025;
    this.scene.add(this.hemiLight, this.ambLight, this.sunLight, this.sunLight.target);

    this.skyDome = createAtmosphereSkyDome(3400);
    this.scene.add(this.skyDome.mesh);

    const maxAniso =
      this.isSoftwareGl || this.settings.graphicsQuality === 'low'
        ? 1
        : Math.min(4, this.renderer.capabilities.getMaxAnisotropy());
    this.atlas = createTextureAtlas(maxAniso);

    this.setupPostProcessing(w, h);
  }

  private registerCsmMaterials(root: THREE.Object3D): void {
    if (!this.csm) return;
    root.traverse((obj) => {
      const m = (obj as THREE.Mesh).material;
      if (!m) return;
      const mats = Array.isArray(m) ? m : [m];
      for (const mat of mats) {
        if (
          (mat instanceof THREE.MeshStandardMaterial || mat instanceof THREE.MeshPhysicalMaterial) &&
          !this.csmMaterials.has(mat)
        ) {
          this.csm!.setupMaterial(mat);
          this.csmMaterials.add(mat);
        }
      }
    });
  }

  private configureShadowsAndCsm(): void {
    if (this.csm) {
      this.csm.remove();
      this.csm.dispose();
      this.csm = null;
    }
    this.csmMaterials.clear();

    if (this.envRT) {
      if (this.settings.graphicsQuality === 'low') {
        this.scene.environment = null;
        this.scene.environmentIntensity = 0;
      } else {
        this.scene.environment = this.envRT.texture;
        this.scene.environmentIntensity = this.settings.graphicsQuality === 'high' ? 0.52 : 0.34;
      }
    }

    const q = this.settings.graphicsQuality;
    const useShadows = !this.isSoftwareGl && q !== 'low';
    this.renderer.shadowMap.enabled = useShadows;

    if (useShadows && q === 'high') {
      this.csmDirScratch.copy(this.sunDirScratch).negate().normalize();
      this.csm = new CSM({
        maxFar: 240,
        cascades: 2,
        mode: 'practical',
        parent: this.scene,
        shadowMapSize: 1024,
        lightDirection: this.csmDirScratch.clone(),
        camera: this.camera,
        lightIntensity: this.baseSunIntensity,
        lightNear: 5,
        lightFar: 420,
      });
      this.csm.fade = true;
      for (const l of this.csm.lights) {
        l.shadow.bias = -0.00045;
        l.shadow.normalBias = 0.03;
      }
      this.sunLight.visible = false;
      this.sunLight.castShadow = false;
      this.registerCsmMaterials(this.scene);
    } else if (useShadows && q === 'medium') {
      // Single tight player-centered shadow map — much faster than multi-cascade CSM
      this.sunLight.visible = true;
      this.sunLight.castShadow = true;
    } else {
      this.sunLight.visible = true;
      this.sunLight.castShadow = false;
    }
  }

  private computeBaseDpr(): number {
    if (this.isSoftwareGl) return 1;
    const raw = window.devicePixelRatio || 1;
    if (this.settings.graphicsQuality === 'low') return Math.min(raw, 1.0);
    if (this.settings.graphicsQuality === 'medium') return Math.min(raw, 1.25);
    return Math.min(raw, 1.5);
  }

  private setupPostProcessing(w: number, h: number): void {
    if (this.composer) {
      this.composer.dispose();
      this.composer = null;
      this.bloomPass = null;
    }
    // Skip full-screen bloom strictly on software WebGL; use crisp subtle bloom on real GPUs
    if (this.isSoftwareGl) return;

    const scale = this.settings.graphicsQuality === 'high' ? 1.0 : 0.5;
    const composer = new EffectComposer(this.renderer);
    composer.setPixelRatio(this.currentDpr);
    composer.setSize(w, h);
    composer.addPass(new RenderPass(this.scene, this.camera));

    const bloom = new UnrealBloomPass(
      new THREE.Vector2(Math.max(128, Math.floor(w * scale)), Math.max(128, Math.floor(h * scale))),
      0.16,
      0.42,
      0.86,
    );
    composer.addPass(bloom);
    composer.addPass(new OutputPass());

    this.composer = composer;
    this.bloomPass = bloom;
  }

  /**
   * STEP 2: Pan Bazar OSM Road World (area_3884f65f.txt) projected strictly at 1 unit = 1 metre.
   * Solid ground covering the entire area, chunked roads, single-polygon junctions, walk-only paths,
   * zero guardrails, and visible solid barricades at area-edge road ends.
   */
  private buildCleanBaseWorld(): void {
    const lowEnd = this.isSoftwareGl || this.settings.graphicsQuality === 'low';
    const built = buildPanBazarRoadWorld(lowEnd);
    this.panBazarWorld = built;
    this.scene.add(built.root);
    this.roadAsphaltMats.push(...built.roadAsphaltMats);

    this.staticObbs = [...built.barricadeObbs];
    this.exteriorObbs = [...this.staticObbs];
    this.staticObbGrid.insertAll(this.staticObbs);

    // GTA-style roadside portal gates for accessing iconic Guwahati landmarks directly inside
    this.portalDefs = getPanBazarPortals(built.graph);
    const extPortals = buildExteriorPortalRigs(this.portalDefs);
    this.portalGroup = extPortals.group;
    this.portalRigs = extPortals.rigs;
    this.portalDisposeFn = extPortals.dispose;
    this.scene.add(extPortals.group);

    const drawDist = lowEnd ? 900 : this.settings.graphicsQuality === 'medium' ? 1400 : 2200;
    built.updateChunkVisibility(this.phys.x, this.phys.z, drawDist);

    // Ensure riverUniforms is safe if referenced during photo/atmosphere ticks (no water void in Pan Bazar)
    this.riverUniforms = {
      uTime: { value: 0 },
      uRain: { value: 0 },
      uSunDir: { value: new THREE.Vector3(0.4, 0.5, 0.6) },
      uSunColor: { value: new THREE.Color(0xfff0d4) },
      uSkyColor: { value: new THREE.Color(0xc2dceb) },
      uFogColor: { value: new THREE.Color(0xc2dceb) },
    } as ReflectiveWaterUniforms;

    // Navigation & contract helpers (hidden until used)
    const rLineGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
    this.routeLine = new THREE.Line(
      rLineGeo,
      new THREE.LineBasicMaterial({ color: 0xf4c430, transparent: true, opacity: 0.92 }),
    );
    this.routeLine.visible = false;
    this.scene.add(this.routeLine);

    this.waypointBeacon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.45, 42, 12, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xffc83d, transparent: true, opacity: 0.36, side: THREE.DoubleSide, depthWrite: false }),
    );
    this.waypointBeacon.visible = false;
    this.scene.add(this.waypointBeacon);

    this.contractRingMesh = new THREE.Mesh(
      new THREE.RingGeometry(4.4, 5.2, 28),
      new THREE.MeshBasicMaterial({ color: 0x2fd88d, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }),
    );
    this.contractRingMesh.rotation.x = -Math.PI / 2;
    this.contractRingMesh.visible = false;
    this.scene.add(this.contractRingMesh);

    this.contractBeamMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.7, 1.3, 34, 14, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x2fd88d, transparent: true, opacity: 0.25, side: THREE.DoubleSide, depthWrite: false }),
    );
    this.contractBeamMesh.visible = false;
    this.scene.add(this.contractBeamMesh);
    // Living Pan Bazar AI Traffic (autos, buses, totos, bikes, scooties, cars) & walking pedestrians
    this.panBazarLiving = createPanBazarLivingSystem(built.graph, this.atlas, lowEnd);
    built.root.add(this.panBazarLiving.group);

    // Off-road Fuel & Service Stations, Assam Chai-Ghor Repair Stops & 6 working overhead Traffic Signals
    this.panBazarPitstops = createPanBazarPitstops(built.graph);
    built.root.add(this.panBazarPitstops.group);

    // Outskirts Assam Tea Garden Estates with instanced tea bushes, workers & plucking pitstops
    this.assamTeaEstates = createAssamTeaEstates(built.graph);
    built.root.add(this.assamTeaEstates.group);

    // Real-world Pan Bazar Guwahati Cafes, Bakeries, Heritage Buildings & Civic Landmarks
    this.guwahatiLandmarks = createGuwahatiLandmarks(built.graph);
    built.root.add(this.guwahatiLandmarks.group);

    // Bustling street markets, food carts (thelas), animated vendors, Book Lane & iconic shops/eateries
    this.panBazarMarkets = createPanBazarMarkets(built.graph);
    built.root.add(this.panBazarMarkets.group);

    // Exterior NFR Broad-Gauge Rail Network (GHY solar station, level crossings, 3 live trains)
    this.railNetwork = createGuwahatiRailNetwork(built.graph);
    built.root.add(this.railNetwork.group);

    // Overhead NH/city direction gantries, zebra crossings, Paltan Bazar ASTC Bus Stand & horizon hills
    this.cityInfra = createGuwahatiCityInfra(built.graph);
    built.root.add(this.cityInfra.group);

    // Master Pan Bazar finishing & living atmosphere (props, fauna, steam, dusk lights, exit checkpoints)
    this.panBazarAtmosphere = createPanBazarAtmosphere(built.graph);
    built.root.add(this.panBazarAtmosphere.group);

    // Modular Pan Bazar Street Details, Living Events, Rail Extras, Districts & Weather/Sky FX
    this.panBazarCtrl = new PanBazarController(built.graph, this.railNetwork);
    built.root.add(this.panBazarCtrl.group);

    // Explorable landmark zones: Riverfront Ghat Promenade, Saraighat Bridge, Nilachal Hill Temple, GS Road Flyover Market & GHY Junction FOB
    this.landmarksPlus = createGuwahatiLandmarksPlus(built.graph, this.railNetwork);
    built.root.add(this.landmarksPlus.group);

    // Combat FX (tracers, muzzle flashes, shell casings, sparks/dust, grenades, scorch decals)
    this.combatFx = createCombatFxSystem();
    built.root.add(this.combatFx.group);

    // Seamless walk-in interiors (Convenience Store, Tea/Momo Cafe, Police Lobby, Garage), ATMs, Benches & Rooftop Ladders
    this.seamlessInteriors = createSeamlessInteriors(built.graph);
    built.root.add(this.seamlessInteriors.group);

    // Destructible street props (stalls, poles, cones, hydrants w/ water fountains) & car damage debris
    this.destruction = createGuwahatiDestruction(built.graph);
    built.root.add(this.destruction.group);

    // Assam monsoon street flooding, reflective puddles, splash rings & hydroplaning physics
    this.monsoon = createGuwahatiMonsoon(built.graph);
    built.root.add(this.monsoon.group);

    // Grounded Assamese/English signage (stunt ramps, pink boost pads, rainbow fairy lights & turbo autos hidden unless Sandbox Mode is enabled)
    this.popStunts = createGuwahatiPopStunts(built.graph);
    this.popStunts.setSandboxVisible(Boolean(this.save.sandboxMode));
    built.root.add(this.popStunts.group);

    // Soft radial contact-shadow blob beneath player rig so vehicles stay visually planted even on low shadow tiers
    const csCanvas = document.createElement('canvas');
    csCanvas.width = 128;
    csCanvas.height = 128;
    const csCtx = csCanvas.getContext('2d');
    if (csCtx) {
      const grad = csCtx.createRadialGradient(64, 64, 8, 64, 64, 60);
      grad.addColorStop(0.0, 'rgba(6, 10, 14, 0.62)');
      grad.addColorStop(0.55, 'rgba(6, 10, 14, 0.30)');
      grad.addColorStop(1.0, 'rgba(6, 10, 14, 0.0)');
      csCtx.fillStyle = grad;
      csCtx.fillRect(0, 0, 128, 128);
    }
    const csTex = new THREE.CanvasTexture(csCanvas);
    const csGeo = new THREE.PlaneGeometry(1, 1);
    csGeo.rotateX(-Math.PI / 2);
    const csMat = new THREE.MeshBasicMaterial({
      map: csTex,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    this.playerContactShadow = new THREE.Mesh(csGeo, csMat);
    this.playerContactShadow.renderOrder = 1;
    this.scene.add(this.playerContactShadow);

    // High-density urban infill: raised paver sidewalks, courtyards, brick walls, AO-grounded buildings, water tanks, AC units, glowing awnings, trees, bushes & parked cars
    this.urbanInfill = createGuwahatiUrbanInfill(built.graph);
    built.root.add(this.urbanInfill.group);

    // Road-snapped taxi & delivery jobs across real Pan Bazar landmarks, markets, Book Lane & ASTC terminal
    const extraStops = [
      ...(this.panBazarMarkets?.spots.map((s) => ({ label: s.name, x: s.x, z: s.z })) ?? []),
      { label: 'ASTC Bus Terminal (Paltan Bazar)', x: this.cityInfra.busStandPos.x, z: this.cityInfra.busStandPos.z },
    ];
    this.availableOffers = generatePanBazarOffers(
      built.graph,
      this.portalDefs,
      this.phys.x,
      this.phys.z,
      this.save.activeVehicle,
      extraStops,
    );
  }

  private buildPureGuwahatiWorld(): void {
    // 1. Pure Terrain Heightfield (Brahmaputra riverbed, Umananda Island, Nilachal Hill, Valley)
    const size = 4300;
    const segs = this.isSoftwareGl || this.settings.graphicsQuality === 'low' ? 96 : 140;
    const tGeo = new THREE.PlaneGeometry(size, size, segs, segs);
    tGeo.rotateX(-Math.PI / 2);
    const pos = tGeo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    const cGrass = new THREE.Color(0x4a6b3e);
    const cHill = new THREE.Color(0x3a5433);
    const cSand = new THREE.Color(0xb89f78);
    const cClay = new THREE.Color(0x52483b);
    const cWork = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vz = pos.getZ(i);
      const y = groundHeightAt(vx, vz);
      pos.setY(i, y);

      const rb = getRiverBoundsAt(vx);
      const shoreDist = Math.min(Math.abs(vz - rb.northZ), Math.abs(vz - rb.southZ));
      const uDist = Math.hypot((vx - UMANANDA_CENTER.x) / UMANANDA_CENTER.rx, (vz - UMANANDA_CENTER.z) / UMANANDA_CENTER.rz);

      if (y < -1.1) {
        cWork.copy(cClay);
      } else if (y < 0.75 && (shoreDist < 18 || (uDist > 0.7 && uDist < 1.35))) {
        cWork.copy(cSand);
      } else if (y > 9) {
        cWork.copy(cHill).lerp(cGrass, 0.25);
      } else {
        cWork.copy(cGrass).lerp(cHill, ((Math.sin(vx * 0.025) + 1) * 0.22));
      }
      colors[i * 3] = cWork.r;
      colors[i * 3 + 1] = cWork.g;
      colors[i * 3 + 2] = cWork.b;
    }
    tGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    tGeo.computeVertexNormals();
    const terrainMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: this.atlas.grass,
      roughness: 0.94,
      metalness: 0.02,
    });
    const terrainMesh = new THREE.Mesh(tGeo, terrainMat);
    terrainMesh.receiveShadow = true;
    this.scene.add(terrainMesh);

    // 2. Reflective Brahmaputra River surface with shore-depth silt gradient (`aShore`)
    const rw = createReflectiveWaterMaterial({
      deepHex: 0x1b4649,
      shallowHex: 0x2f7066,
      skyHex: 0xc2dceb,
      sunHex: 0xffe4b3,
      flowX: 0.09,
      flowZ: 0.02,
      opacity: 0.94,
    });
    this.riverMat = rw.material;
    this.riverUniforms = rw.uniforms;
    const riverGeo = new THREE.PlaneGeometry(4300, 1250, 96, 28);
    riverGeo.rotateX(-Math.PI / 2);
    const rPos = riverGeo.attributes.position as THREE.BufferAttribute;
    const aShore = new Float32Array(rPos.count);
    for (let i = 0; i < rPos.count; i++) {
      const wx = rPos.getX(i);
      const wz = rPos.getZ(i) - 490;
      const rb = getRiverBoundsAt(wx);
      const dNorth = Math.max(0, wz - rb.northZ);
      const dSouth = Math.max(0, rb.southZ - wz);
      const uDist = Math.hypot((wx - UMANANDA_CENTER.x) / UMANANDA_CENTER.rx, (wz - UMANANDA_CENTER.z) / UMANANDA_CENTER.rz);
      const dIsland = Math.max(0, (uDist - 0.92) * 140);
      aShore[i] = Math.max(0, Math.min(1, Math.min(dNorth, dSouth, dIsland) / 48));
    }
    riverGeo.setAttribute('aShore', new THREE.BufferAttribute(aShore, 1));
    const riverMesh = new THREE.Mesh(riverGeo, this.riverMat);
    riverMesh.position.set(0, -1.4, -490);
    this.scene.add(riverMesh);

    // 3. Outer Meghalaya / North Guwahati distant mountain horizon
    buildDistantHillsHorizon(this.scene);

    // 4. Pure Guwahati Roads (ground carriageways + sidewalks + junction tarmac discs + elevated decks)
    this.buildRoadMeshes();

    // 5. Three Real 30-35m Brahmaputra Bridges + 15m Flyovers + Intersection Fillets/Rotaries + Dead-End Termini + Road Hardware
    const oldS = buildSaraighatBridge(this.scene, this.atlas);
    const newS = buildNewSaraighatBridge(this.scene, this.atlas);
    const kbv = buildKumarBhaskarVarmaSetu(this.scene, this.atlas);
    const fly = buildAllGuwahatiFlyovers(this.scene, this.atlas);
    const fillets = buildJunctionFilletsAndRotaries(this.scene, this.atlas);
    const termini = buildDeadEndTerminals(this.scene, this.atlas);
    const hardware = buildRoadHardwareAndDressing(this.scene, this.atlas);

    for (const r of [oldS, newS, kbv, fly]) {
      this.lampBulbMats.push(...r.lampMats);
      this.staticObbs.push(...r.pierObbs);
    }
    this.lampBulbMats.push(...fillets.lampMats, ...termini.lampMats, ...hardware.lampMats);
    this.staticObbs.push(...fillets.pierObbs, ...termini.pierObbs, ...hardware.pierObbs);
    this.retroMats.push(...hardware.retroMats);
    this.knockables.push(...hardware.knockables);

    // 5b. Guwahati City Architecture, Assam-type Bungalows, 3 Landmarks & Instanced Tropical Trees
    const dressing = buildGuwahatiCityDressing(this.scene, this.atlas);
    this.staticObbs.push(...dressing.obbs);
    this.lampBulbMats.push(...dressing.lampMats);

    // 6. Traffic Signals & Instanced Streetlights along main roads
    this.buildSignalsAndStreetlights();

    // 7. Six Vice City–Style Locked Highway Exit Gates
    this.buildLockedExitCheckpoints();

    // 7b. Populate Spatial OBB Hash Grid for O(1) collision & camera occlusion lookups
    this.staticObbGrid.insertAll(this.staticObbs);

    // 7c. Living Guwahati Street Pedestrians, Street Cows, River Ferries & Night Fireflies
    this.cityLiving = createCityLivingSystem(this.scene, this.atlas);

    // 8. GPS Route Line, Waypoint Beacon & Active Contract Pickup/Drop Ring
    const rLineGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
    this.routeLine = new THREE.Line(
      rLineGeo,
      new THREE.LineBasicMaterial({ color: 0xf4c430, transparent: true, opacity: 0.92 }),
    );
    this.routeLine.visible = false;
    this.scene.add(this.routeLine);

    this.waypointBeacon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.45, 42, 12, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xffc83d, transparent: true, opacity: 0.36, side: THREE.DoubleSide, depthWrite: false }),
    );
    this.waypointBeacon.visible = false;
    this.scene.add(this.waypointBeacon);

    this.contractRingMesh = new THREE.Mesh(
      new THREE.RingGeometry(4.4, 5.2, 28),
      new THREE.MeshBasicMaterial({ color: 0x2fd88d, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }),
    );
    this.contractRingMesh.rotation.x = -Math.PI / 2;
    this.contractRingMesh.visible = false;
    this.scene.add(this.contractRingMesh);

    this.contractBeamMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.7, 1.3, 34, 14, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x2fd88d, transparent: true, opacity: 0.25, side: THREE.DoubleSide, depthWrite: false }),
    );
    this.contractBeamMesh.visible = false;
    this.scene.add(this.contractBeamMesh);

    this.availableOffers = generateContractOffers(this.phys.x, this.phys.z, this.save.activeVehicle);
  }

  private buildRoadMeshes(): void {
    const makeAsphaltMat = (tex: THREE.CanvasTexture) => {
      const m = new THREE.MeshStandardMaterial({
        map: tex,
        normalMap: this.isSoftwareGl || this.settings.graphicsQuality === 'low' ? null : this.atlas.asphaltNormal,
        normalScale: new THREE.Vector2(0.22, 0.22),
        roughnessMap: this.atlas.asphaltRoughness,
        roughness: 0.96,
        metalness: 0.0,
      });
      this.roadAsphaltMats.push(m);
      return m;
    };

    const matStd = makeAsphaltMat(this.atlas.asphalt);
    const matDiv = makeAsphaltMat(this.atlas.asphaltDivided);
    const matBridge = makeAsphaltMat(this.atlas.bridgeDeck);
    const curbMat = new THREE.MeshStandardMaterial({ map: this.atlas.curbGS, roughness: 0.92, metalness: 0.0 });
    const sidewalkMat = new THREE.MeshStandardMaterial({ map: this.atlas.sidewalk, roughness: 0.96, metalness: 0.0 });

    for (const edge of ROAD_EDGES) {
      const pts = EDGE_SAMPLES.get(edge.id);
      if (!pts || pts.length < 2) continue;

      const hw = edge.width * 0.5;
      const mat =
        edge.surface === 'bridge' || edge.surface === 'flyover'
          ? matBridge
          : edge.surface === 'divided'
            ? matDiv
            : matStd;

      const pos: number[] = [];
      const uvs: number[] = [];
      const idx: number[] = [];

      const tileScale = edge.surface === 'divided' ? 14 : 10;
      let sLeft = 0;
      let sCenter = 0;
      let sRight = 0;
      let prevLx = 0;
      let prevLz = 0;
      let prevRx = 0;
      let prevRz = 0;
      let prevCx = 0;
      let prevCz = 0;

      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        const yOff = edge.elevated ? 0.04 : 0.03;
        const sinB = Math.sin(p.bankRad || 0);
        const cosB = Math.cos(p.bankRad || 0);
        const lat = hw * cosB;
        const lx = p.x - p.nx * lat;
        const lz = p.z - p.nz * lat;
        const rx = p.x + p.nx * lat;
        const rz = p.z + p.nz * lat;
        const crown = !edge.elevated && Math.abs(p.bankRad || 0) < 0.015 ? 0.026 : 0;

        if (i > 0) {
          sLeft += Math.hypot(lx - prevLx, lz - prevLz);
          sRight += Math.hypot(rx - prevRx, rz - prevRz);
          sCenter += Math.hypot(p.x - prevCx, p.z - prevCz);
        }
        prevLx = lx;
        prevLz = lz;
        prevRx = rx;
        prevRz = rz;
        prevCx = p.x;
        prevCz = p.z;

        pos.push(lx, p.y + yOff - hw * sinB, lz);
        pos.push(p.x, p.y + yOff + crown, p.z);
        pos.push(rx, p.y + yOff + hw * sinB, rz);

        // Independent edge arc-length UVs prevent outer-lane asphalt stretching on sharp curves
        uvs.push(0, sLeft / tileScale);
        uvs.push(0.5, sCenter / tileScale);
        uvs.push(1, sRight / tileScale);

        if (i < pts.length - 1) {
          const b = i * 3;
          idx.push(b, b + 1, b + 3, b + 1, b + 4, b + 3);
          idx.push(b + 1, b + 2, b + 4, b + 2, b + 5, b + 4);
        }
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      if (!this.isSoftwareGl && this.settings.graphicsQuality !== 'low') {
        geo.computeTangents();
      }
      const mesh = new THREE.Mesh(geo, mat);
      mesh.receiveShadow = true;
      this.scene.add(mesh);

      // Trim ground sidewalks back inside multi-way junction throats so aprons & fillets weld cleanly
      if (!edge.elevated && edge.sidewalkWidth > 0.4 && pts.length >= 4) {
        const fromDeg = (ADJACENCY.get(edge.from) || []).length;
        const toDeg = (ADJACENCY.get(edge.to) || []).length;
        const trimStartS = fromDeg >= 3 ? Math.max(4.5, edge.width * 0.52) : 0;
        const trimEndS = toDeg >= 3 ? Math.max(4.5, edge.width * 0.52) : 0;
        const totalEdgeS = pts[pts.length - 1].s;
        const swPts = pts.filter((p) => p.s >= trimStartS && p.s <= totalEdgeS - trimEndS);

        if (swPts.length >= 2) {
          const swPos: number[] = [];
          const swUvs: number[] = [];
          const swIdx: number[] = [];
          const outerHw = hw + edge.sidewalkWidth;
          for (const side of [-1, 1]) {
            const baseV = swPos.length / 3;
            for (let i = 0; i < swPts.length; i++) {
              const p = swPts[i];
              const sinB = Math.sin(p.bankRad || 0);
              const innerLat = side * hw;
              const outerLat = side * outerHw;
              const innerX = p.x + p.nx * innerLat;
              const innerZ = p.z + p.nz * innerLat;
              const outerX = p.x + p.nx * outerLat;
              const outerZ = p.z + p.nz * outerLat;
              swPos.push(innerX, p.y + 0.14 + innerLat * sinB, innerZ);
              swPos.push(outerX, p.y + 0.14 + outerLat * sinB, outerZ);
              swUvs.push(0, p.s / 5);
              swUvs.push(1, p.s / 5);
              if (i < swPts.length - 1) {
                const b = baseV + i * 2;
                if (side === 1) swIdx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
                else swIdx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
              }
            }
          }
          const swGeo = new THREE.BufferGeometry();
          swGeo.setAttribute('position', new THREE.Float32BufferAttribute(swPos, 3));
          swGeo.setAttribute('uv', new THREE.Float32BufferAttribute(swUvs, 2));
          swGeo.setIndex(swIdx);
          swGeo.computeVertexNormals();
          const swMesh = new THREE.Mesh(swGeo, sidewalkMat);
          swMesh.receiveShadow = true;
          this.scene.add(swMesh);

          // Thin mitered curb lip on divided arterials
          if (edge.surface === 'divided') {
            const cPos: number[] = [];
            const cIdx: number[] = [];
            for (const side of [-1, 1]) {
              const bv = cPos.length / 3;
              for (let i = 0; i < swPts.length; i++) {
                const p = swPts[i];
                const sinB = Math.sin(p.bankRad || 0);
                const l1 = side * (hw + 0.02);
                const l2 = side * (hw + 0.18);
                cPos.push(p.x + p.nx * l1, p.y + 0.02 + l1 * sinB, p.z + p.nz * l1);
                cPos.push(p.x + p.nx * l2, p.y + 0.16 + l2 * sinB, p.z + p.nz * l2);
                if (i < swPts.length - 1) {
                  const b = bv + i * 2;
                  if (side === 1) cIdx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
                  else cIdx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
                }
              }
            }
            const cGeo = new THREE.BufferGeometry();
            cGeo.setAttribute('position', new THREE.Float32BufferAttribute(cPos, 3));
            cGeo.setIndex(cIdx);
            cGeo.computeVertexNormals();
            this.scene.add(new THREE.Mesh(cGeo, curbMat));
          }
        }
      }
    }

    // Seamless circular asphalt junction pads at 2-way bends (3+ way intersections get welded fillet aprons & crosswalks)
    const discGeo = new THREE.CircleGeometry(1, 16);
    discGeo.rotateX(-Math.PI / 2);
    const padMat = new THREE.MeshStandardMaterial({
      color: 0x31353b,
      roughnessMap: this.atlas.asphaltRoughness,
      roughness: 0.96,
      metalness: 0.0,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.roadPadMats.push(padMat);

    for (const node of ROAD_NODES) {
      if (node.type === 'approach') continue;
      const edgeIds = ADJACENCY.get(node.id) || [];
      const groundCount = edgeIds.filter((eid) => {
        const e = EDGE_MAP.get(eid);
        return e && !e.elevated;
      }).length;
      if (groundCount >= 3 || groundCount === 0) continue;
      let maxW = 7.5;
      for (const eid of edgeIds) {
        const e = EDGE_MAP.get(eid);
        if (e && !e.elevated) maxW = Math.max(maxW, e.width);
      }
      const pad = new THREE.Mesh(discGeo, padMat);
      pad.scale.setScalar(maxW * 0.56);
      pad.position.set(node.x, node.y + 0.018, node.z);
      pad.receiveShadow = true;
      this.scene.add(pad);
    }
  }

  private buildSignalsAndStreetlights(): void {
    // Exclusion zones around 3+ way intersections so boundary poles never intrude on aprons/turning lanes
    const junctionZones: Array<{ x: number; z: number; r: number }> = [];
    for (const node of ROAD_NODES) {
      if (node.type === 'approach' || node.y > 0.4) continue;
      const eids = ADJACENCY.get(node.id) || [];
      const gEdges = eids.map((id) => EDGE_MAP.get(id)).filter((e): e is NonNullable<typeof e> => !!e && !e.elevated);
      if (gEdges.length >= 3) {
        const maxW = Math.max(...gEdges.map((e) => e.width));
        const filletR = node.type === 'rotary' ? Math.max(12.2, maxW * 0.92) : maxW * 0.72 + 2.0;
        junctionZones.push({ x: node.x, z: node.z, r: filletR + 4.2 });
      }
    }

    // Instanced boundary streetlamps strictly along outer road curbs (dusk-to-dawn auto-lit + solid pole OBBs)
    const lampPositions: Array<{ x: number; y: number; z: number; yaw: number }> = [];
    for (const edge of ROAD_EDGES) {
      if (edge.elevated || (edge.surface !== 'divided' && edge.surface !== 'arterial')) continue;
      const pts = EDGE_SAMPLES.get(edge.id);
      if (!pts || pts.length < 3) continue;
      const totalS = pts[pts.length - 1].s;
      let nextS = 20;
      for (const p of pts) {
        if (p.s < nextS || p.s > totalS - 18) continue;
        nextS = p.s + 38;
        const off = edge.width * 0.5 + 0.85;
        for (const s of [-1, 1]) {
          const lx = p.x + p.nx * s * off;
          const lz = p.z + p.nz * s * off;
          if (isInsideRiver(lx, lz) || isUnderElevatedDeck(lx, lz, 2.5).under) continue;
          if (junctionZones.some((jz) => Math.hypot(lx - jz.x, lz - jz.z) < jz.r)) continue;
          const near = closestGroundRoad(lx, lz, false);
          if (near.edge && near.dist < near.edge.width * 0.5 + 0.34) continue;
          if (lampPositions.some((ex) => Math.hypot(ex.x - lx, ex.z - lz) < 16.0)) continue;
          const ly = groundHeightAt(lx, lz);
          lampPositions.push({ x: lx, y: ly, z: lz, yaw: Math.atan2(-p.nx * s, -p.nz * s) });
        }
      }
    }

    if (lampPositions.length > 0) {
      const poleGeo = new THREE.CylinderGeometry(0.06, 0.095, 5.6, 6);
      poleGeo.translate(0, 2.8, 0);
      const poleMat = new THREE.MeshStandardMaterial({ color: 0x3b4248, roughness: 0.45, metalness: 0.72 });
      const poleInst = new THREE.InstancedMesh(poleGeo, poleMat, lampPositions.length);
      poleInst.receiveShadow = false;

      const armGeo = new THREE.BoxGeometry(0.1, 0.09, 1.45);
      armGeo.translate(0, 5.58, 0.65);
      const armInst = new THREE.InstancedMesh(armGeo, poleMat, lampPositions.length);

      const bulbGeo = new THREE.BoxGeometry(0.26, 0.09, 0.46);
      bulbGeo.translate(0, 5.5, 1.28);
      const bulbMat = new THREE.MeshBasicMaterial({ color: 0x4c4d49 });
      this.lampBulbMats.push(bulbMat);
      const bulbInst = new THREE.InstancedMesh(bulbGeo, bulbMat, lampPositions.length);

      // Soft warm ground illumination pools toggled automatically during dusk-to-dawn hours
      const gc = document.createElement('canvas');
      gc.width = 64;
      gc.height = 64;
      const gctx = gc.getContext('2d')!;
      const grad = gctx.createRadialGradient(32, 32, 2, 32, 32, 30);
      grad.addColorStop(0, 'rgba(255, 224, 150, 0.92)');
      grad.addColorStop(0.5, 'rgba(255, 198, 102, 0.36)');
      grad.addColorStop(1, 'rgba(255, 180, 80, 0)');
      gctx.fillStyle = grad;
      gctx.fillRect(0, 0, 64, 64);
      this.lampGlowTex = new THREE.CanvasTexture(gc);
      this.lampGlowTex.colorSpace = THREE.SRGBColorSpace;
      this.lampGlowMat = new THREE.MeshBasicMaterial({
        map: this.lampGlowTex,
        transparent: true,
        opacity: 0.34,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const glowGeo = new THREE.PlaneGeometry(11.5, 11.5);
      glowGeo.rotateX(-Math.PI / 2);
      this.lampGlowInst = new THREE.InstancedMesh(glowGeo, this.lampGlowMat, lampPositions.length);
      this.lampGlowInst.visible = false;

      const dummy = new THREE.Object3D();
      for (let i = 0; i < lampPositions.length; i++) {
        const lp = lampPositions[i];
        dummy.position.set(lp.x, lp.y, lp.z);
        dummy.rotation.set(0, lp.yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        poleInst.setMatrixAt(i, dummy.matrix);
        armInst.setMatrixAt(i, dummy.matrix);
        bulbInst.setMatrixAt(i, dummy.matrix);

        const gx = lp.x + Math.sin(lp.yaw) * 1.35;
        const gz = lp.z + Math.cos(lp.yaw) * 1.35;
        const gy = groundHeightAt(gx, gz);
        dummy.position.set(gx, gy + 0.09, gz);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        this.lampGlowInst.setMatrixAt(i, dummy.matrix);

        this.staticObbs.push({
          x: lp.x,
          z: lp.z,
          yaw: lp.yaw,
          hw: 0.2,
          hl: 0.2,
          minY: lp.y - 0.3,
          maxY: lp.y + 5.6,
          kind: 'pole',
        });
      }
      poleInst.instanceMatrix.needsUpdate = true;
      armInst.instanceMatrix.needsUpdate = true;
      bulbInst.instanceMatrix.needsUpdate = true;
      this.lampGlowInst.instanceMatrix.needsUpdate = true;
      poleInst.computeBoundingSphere();
      armInst.computeBoundingSphere();
      bulbInst.computeBoundingSphere();
      this.lampGlowInst.computeBoundingSphere();
      this.scene.add(poleInst, armInst, bulbInst, this.lampGlowInst);
    }

    // Traffic signals placed cleanly on intersection corners outside asphalt with solid mast OBBs
    const sigSteel = new THREE.MeshStandardMaterial({ color: 0x2a2f34, metalness: 0.7, roughness: 0.4 });
    const housingMat = new THREE.MeshStandardMaterial({ color: 0x16181a, roughness: 0.7 });
    const lensGeo = new THREE.SphereGeometry(0.14, 8, 8);

    for (const sig of SIGNAL_INTERSECTIONS) {
      if (isUnderElevatedDeck(sig.x, sig.z, 2.0).under) continue;
      const eids = ADJACENCY.get(sig.nodeId) || [];
      let maxW = 10.0;
      for (const eid of eids) {
        const ge = EDGE_MAP.get(eid);
        if (ge && !ge.elevated) maxW = Math.max(maxW, ge.width);
      }
      let offDiag = maxW * 0.62 + 1.8;
      let sx = sig.x + offDiag;
      let sz = sig.z + offDiag;
      for (let push = 0; push < 4; push++) {
        const near = closestGroundRoad(sx, sz, false);
        if (!near.edge || near.dist >= near.edge.width * 0.5 + 0.45) break;
        offDiag += 1.6;
        sx = sig.x + offDiag;
        sz = sig.z + offDiag;
      }
      const sy = groundHeightAt(sx, sz);

      const g = new THREE.Group();
      g.position.set(sx, sy, sz);

      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 5.4, 8), sigSteel);
      pole.position.y = 2.7;
      const arm = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.14, 0.14), sigSteel);
      arm.position.set(-2.1, 5.3, 0);

      const box = new THREE.Mesh(new THREE.BoxGeometry(0.46, 1.24, 0.46), housingMat);
      box.position.set(-3.2, 4.95, 0);
      g.add(pole, arm, box);

      const ewRed = new THREE.MeshBasicMaterial({ color: 0x441212 });
      const ewAmber = new THREE.MeshBasicMaterial({ color: 0x443310 });
      const ewGreen = new THREE.MeshBasicMaterial({ color: 0x12441e });
      const nsRed = new THREE.MeshBasicMaterial({ color: 0x441212 });
      const nsAmber = new THREE.MeshBasicMaterial({ color: 0x443310 });
      const nsGreen = new THREE.MeshBasicMaterial({ color: 0x12441e });

      const addLens = (mat: THREE.MeshBasicMaterial, lx: number, ly: number, lz: number) => {
        const m = new THREE.Mesh(lensGeo, mat);
        m.position.set(-3.2 + lx, 4.95 + ly, lz);
        g.add(m);
      };
      addLens(ewRed, 0.24, 0.34, 0);
      addLens(ewAmber, 0.24, 0, 0);
      addLens(ewGreen, 0.24, -0.34, 0);
      addLens(ewRed, -0.24, 0.34, 0);
      addLens(ewAmber, -0.24, 0, 0);
      addLens(ewGreen, -0.24, -0.34, 0);

      addLens(nsRed, 0, 0.34, 0.24);
      addLens(nsAmber, 0, 0, 0.24);
      addLens(nsGreen, 0, -0.34, 0.24);
      addLens(nsRed, 0, 0.34, -0.24);
      addLens(nsAmber, 0, 0, -0.24);
      addLens(nsGreen, 0, -0.34, -0.24);

      this.scene.add(g);
      this.staticObbs.push({
        x: sx,
        z: sz,
        yaw: 0,
        hw: 0.24,
        hl: 0.24,
        minY: sy - 0.3,
        maxY: sy + 5.5,
        kind: 'pole',
      });
      this.signalVisuals.push({
        nodeId: sig.nodeId,
        x: sig.x,
        z: sig.z,
        y: sig.y,
        ewRed,
        ewAmber,
        ewGreen,
        nsRed,
        nsAmber,
        nsGreen,
      });
    }
  }

  private buildLockedExitCheckpoints(): void {
    const jerseyMat = new THREE.MeshStandardMaterial({ color: 0xbcb7ac, roughness: 0.85 });
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0xc92c24, roughness: 0.55 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf4f2ec, roughness: 0.55 });
    const darkSteelMat = new THREE.MeshStandardMaterial({ color: 0x262a2e, metalness: 0.72, roughness: 0.4 });
    const yellowSafeMat = new THREE.MeshStandardMaterial({ color: 0xe6b622, roughness: 0.5 });

    for (const gate of LOCKED_EXIT_PINS) {
      const gy = groundHeightAt(gate.x, gate.z);
      const grp = new THREE.Group();
      grp.position.set(gate.x, gy, gate.z);
      grp.rotation.y = gate.yaw;

      // Twin highway concrete Jersey barriers + hazard stripe caps spanning 13.5m across roadway
      for (const bx of [-4.2, 0, 4.2]) {
        const block = new THREE.Mesh(new THREE.BoxGeometry(3.9, 1.05, 0.72), jerseyMat);
        block.position.set(bx, 0.52, 0);
        block.castShadow = true;
        block.receiveShadow = true;
        grp.add(block);

        const cap = new THREE.Mesh(new THREE.BoxGeometry(3.92, 0.22, 0.74), bx === 0 ? stripeMat : yellowSafeMat);
        cap.position.set(bx, 1.08, 0);
        grp.add(cap);
      }

      // Red-white striped highway gate rail
      for (let k = -5; k <= 5; k++) {
        const seg = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.2, 0.14), k % 2 === 0 ? stripeMat : whiteMat);
        seg.position.set(k * 1.18, 1.48, 0);
        grp.add(seg);
      }

      // Overhead gantry posts + sign ("EXPANSION AREA · NEXT UPDATE")
      for (const s of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 5.8, 8), darkSteelMat);
        post.position.set(s * 6.8, 2.9, 0);
        post.castShadow = true;
        grp.add(post);

        const beaconMat = new THREE.MeshBasicMaterial({ color: 0xffaa22 });
        this.exitBeacons.push(beaconMat);
        const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 8), beaconMat);
        beacon.position.set(s * 6.8, 6.0, 0);
        grp.add(beacon);
      }

      const beam = new THREE.Mesh(new THREE.BoxGeometry(14.2, 0.28, 0.34), darkSteelMat);
      beam.position.set(0, 5.55, 0);
      grp.add(beam);

      const signTex = this.atlas.makeSignTexture(
        `${gate.label.toUpperCase()} — LOCKED`,
        `${gate.destination.toUpperCase()} · NEXT UPDATE`,
        '#6a1a16',
        '#fff5d6',
        '#e6b622',
      );
      const boardMat = new THREE.MeshBasicMaterial({ map: signTex, side: THREE.DoubleSide });
      const board = new THREE.Mesh(new THREE.PlaneGeometry(8.6, 1.65), boardMat);
      board.position.set(0, 4.75, 0.22);
      const boardBack = board.clone();
      boardBack.position.z = -0.22;
      boardBack.rotation.y = Math.PI;
      grp.add(board, boardBack);

      this.scene.add(grp);

      // Tight SAT OBB barrier blocking the exit cleanly
      this.staticObbs.push({
        x: gate.x,
        z: gate.z,
        yaw: gate.yaw,
        hw: 7.2,
        hl: 0.72,
        minY: gy - 1.0,
        maxY: gy + 4.5,
        kind: 'gate',
      });
    }
  }

  private getSavedColorHex(vid: VehicleId): number | undefined {
    const hex = this.save.vehicleColors?.[vid];
    if (!hex) return undefined;
    const parsed = parseInt(hex.replace('#', ''), 16);
    return Number.isFinite(parsed) ? parsed : undefined;
  }

  private disposeRig(rig: VehicleRig): void {
    this.scene.remove(rig.group);
    rig.group.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
      const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
      for (const mt of mats) {
        this.csmMaterials.delete(mt);
        mt.dispose();
      }
    });
  }

  private ensurePlayerRig(vid: VehicleId): VehicleRig | undefined {
    if (vid === 'foot') return undefined;
    let rig = this.vehicleRigs[vid];
    if (!rig) {
      rig = buildVehicleRig(vid, this.atlas, this.getSavedColorHex(vid), true);
      rig.group.visible = false;
      this.scene.add(rig.group);
      this.registerCsmMaterials(rig.group);
      this.vehicleRigs[vid] = rig;
    }
    return rig;
  }

  private buildPlayerRigs(): void {
    this.charRig = buildCharacterRig(
      { shirt: 0x3b6e8c, pants: 0x263238, gamosa: true, backpack: true, umbrellaColor: 0x245675 },
      this.atlas,
    );
    this.scene.add(this.charRig.group);

    if (this.save.activeVehicle !== 'foot') {
      this.ensurePlayerRig(this.save.activeVehicle);
    }

    // Dynamic headlight SpotLights (skip on software WebGL for speed)
    this.headlightTargetL = new THREE.Object3D();
    this.headlightTargetR = new THREE.Object3D();
    this.scene.add(this.headlightTargetL, this.headlightTargetR);

    this.headlightL = new THREE.SpotLight(0xfff1d2, 0, 58, Math.PI * 0.24, 0.55, 1.4);
    this.headlightR = new THREE.SpotLight(0xfff1d2, 0, 58, Math.PI * 0.24, 0.55, 1.4);
    this.headlightL.target = this.headlightTargetL;
    this.headlightR.target = this.headlightTargetR;
    this.scene.add(this.headlightL, this.headlightR);

    this.brakeGlowLight = new THREE.PointLight(0xff2b22, 0, 12, 1.6);
    this.scene.add(this.brakeGlowLight);

    this.syncActivePlayerRigVisibility();
  }

  private ensurePlayerBoatRig(): void {
    if (this.playerBoatRig) return;
    const grp = new THREE.Group();
    const hullMat = new THREE.MeshStandardMaterial({ color: 0x8f3426, roughness: 0.65, metalness: 0.08 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0xefe2c6, roughness: 0.82, metalness: 0.0 });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x6f4e37, roughness: 0.9, metalness: 0.0 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xd4a238, roughness: 0.35, metalness: 0.72 });
    const paddleMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.68 });
    const paddles: THREE.Mesh[] = [];

    // 1. Classic Assam Canopy Rowboat
    const rowboatGrp = new THREE.Group();
    const hull = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.56, 4.4), hullMat);
    hull.position.y = 0.28;
    rowboatGrp.add(hull);
    const gunwale = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.1, 4.5), trimMat);
    gunwale.position.y = 0.56;
    rowboatGrp.add(gunwale);
    const bow = new THREE.Mesh(new THREE.ConeGeometry(1.3, 1.45, 4), hullMat);
    bow.rotation.x = Math.PI / 2;
    bow.rotation.z = Math.PI / 4;
    bow.scale.set(1, 1, 0.44);
    bow.position.set(0, 0.28, 2.85);
    rowboatGrp.add(bow);
    for (const tz of [-0.95, 0.85]) {
      const bench = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.12, 0.5), woodMat);
      bench.position.set(0, 0.5, tz);
      rowboatGrp.add(bench);
    }
    for (const [cx, cz] of [[-0.78, -1.05], [0.78, -1.05], [-0.78, 0.95], [0.78, 0.95]] as const) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 1.52, 6), brassMat);
      p.position.set(cx, 1.24, cz);
      rowboatGrp.add(p);
    }
    const canopy = new THREE.Mesh(
      new THREE.BoxGeometry(1.88, 0.12, 2.35),
      new THREE.MeshStandardMaterial({ color: 0xf4e3b8, roughness: 0.85, metalness: 0.0 }),
    );
    canopy.position.set(0, 2.0, -0.05);
    rowboatGrp.add(canopy);
    grp.add(rowboatGrp);

    // 2. White Swan Pedalo Boat (iconic Dighalipukhuri park boat!)
    const swanGrp = new THREE.Group();
    const swanMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.48, metalness: 0.05 });
    const orangeBeakMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.45 });
    const sHull = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.6, 4.1), swanMat);
    sHull.position.y = 0.3;
    swanGrp.add(sHull);
    for (const wx of [-0.88, 0.88]) {
      const wing = new THREE.Mesh(new THREE.SphereGeometry(0.72, 10, 8), swanMat);
      wing.scale.set(0.32, 0.58, 1.5);
      wing.position.set(wx, 0.62, -0.15);
      swanGrp.add(wing);
    }
    const sNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 1.85, 8), swanMat);
    sNeck.position.set(0, 1.25, 1.72);
    sNeck.rotation.x = 0.18;
    swanGrp.add(sNeck);
    const sHead = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), swanMat);
    sHead.position.set(0, 2.15, 1.9);
    swanGrp.add(sHead);
    const sBeak = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.48, 6), orangeBeakMat);
    sBeak.rotation.x = Math.PI / 2;
    sBeak.position.set(0, 2.1, 2.28);
    swanGrp.add(sBeak);
    const sCanopy = new THREE.Mesh(
      new THREE.BoxGeometry(1.8, 0.12, 2.1),
      new THREE.MeshStandardMaterial({ color: 0xfbcfe8, roughness: 0.78 }),
    );
    sCanopy.position.set(0, 2.02, -0.45);
    swanGrp.add(sCanopy);
    for (const px of [-1.05, 1.05]) {
      const pw = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.16, 8), paddleMat);
      pw.rotation.z = Math.PI / 2;
      pw.position.set(px, 0.26, -0.25);
      swanGrp.add(pw);
      paddles.push(pw);
    }
    grp.add(swanGrp);

    // 3. Cheerful Yellow Duck Pedalo Boat
    const duckGrp = new THREE.Group();
    const duckMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.48, metalness: 0.05 });
    const dHull = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.62, 4.0), duckMat);
    dHull.position.y = 0.3;
    duckGrp.add(dHull);
    for (const wx of [-0.88, 0.88]) {
      const wing = new THREE.Mesh(new THREE.SphereGeometry(0.68, 10, 8), duckMat);
      wing.scale.set(0.32, 0.56, 1.42);
      wing.position.set(wx, 0.6, -0.1);
      duckGrp.add(wing);
    }
    const dHead = new THREE.Mesh(new THREE.SphereGeometry(0.54, 12, 10), duckMat);
    dHead.position.set(0, 1.15, 1.65);
    duckGrp.add(dHead);
    const dBill = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.16, 0.58), orangeBeakMat);
    dBill.position.set(0, 1.05, 2.24);
    duckGrp.add(dBill);
    const dCanopy = new THREE.Mesh(
      new THREE.BoxGeometry(1.8, 0.12, 2.1),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.78 }),
    );
    dCanopy.position.set(0, 2.02, -0.45);
    duckGrp.add(dCanopy);
    for (const px of [-1.05, 1.05]) {
      const pw = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.16, 8), paddleMat);
      pw.rotation.z = Math.PI / 2;
      pw.position.set(px, 0.26, -0.25);
      duckGrp.add(pw);
      paddles.push(pw);
    }
    grp.add(duckGrp);

    // 4. Assam IWT Double-Deck Passenger Ferry (Brahmaputra River!)
    const ferryGrp = new THREE.Group();
    const ferryTeal = new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.45, metalness: 0.16 });
    const ferryCream = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.56, metalness: 0.08 });
    const ferryRed = new THREE.MeshStandardMaterial({ color: 0xc2410c, roughness: 0.48 });
    const ferryGlass = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.18, metalness: 0.65 });
    const fHull = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.9, 8.8), ferryTeal);
    fHull.position.y = 0.42;
    ferryGrp.add(fHull);
    const fBow = new THREE.Mesh(new THREE.ConeGeometry(2.48, 2.2, 4), ferryTeal);
    fBow.rotation.x = Math.PI / 2;
    fBow.rotation.z = Math.PI / 4;
    fBow.scale.set(1, 1, 0.36);
    fBow.position.set(0, 0.42, 5.45);
    ferryGrp.add(fBow);
    const fDeck = new THREE.Mesh(new THREE.BoxGeometry(3.65, 0.16, 9.0), ferryCream);
    fDeck.position.y = 0.9;
    ferryGrp.add(fDeck);
    const fCabin = new THREE.Mesh(new THREE.BoxGeometry(3.15, 1.55, 6.2), ferryCream);
    fCabin.position.set(0, 1.72, -0.35);
    ferryGrp.add(fCabin);
    const fWinBand = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.62, 5.2), ferryGlass);
    fWinBand.position.set(0, 1.88, -0.35);
    ferryGrp.add(fWinBand);
    const fRoof = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.18, 6.8), ferryTeal);
    fRoof.position.set(0, 2.55, -0.35);
    ferryGrp.add(fRoof);
    const fBridge = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.05, 1.9), ferryCream);
    fBridge.position.set(0, 3.12, 1.1);
    ferryGrp.add(fBridge);
    const fBridgeWin = new THREE.Mesh(new THREE.BoxGeometry(2.06, 0.48, 1.1), ferryGlass);
    fBridgeWin.position.set(0, 3.22, 1.52);
    ferryGrp.add(fBridgeWin);
    for (const bx of [-1.64, 1.64]) {
      const buoy = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.08, 8, 14), ferryRed);
      buoy.rotation.y = Math.PI / 2;
      buoy.position.set(bx, 1.28, 2.1);
      ferryGrp.add(buoy);
    }
    grp.add(ferryGrp);

    // 5. Sleek Brahmaputra River Speedboat
    const speedboatGrp = new THREE.Group();
    const sbWhite = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25, metalness: 0.2 });
    const sbRed = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.28, metalness: 0.22 });
    const sbHull = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.56, 5.4), sbWhite);
    sbHull.position.y = 0.28;
    speedboatGrp.add(sbHull);
    const sbStripe = new THREE.Mesh(new THREE.BoxGeometry(2.12, 0.18, 5.5), sbRed);
    sbStripe.position.y = 0.44;
    speedboatGrp.add(sbStripe);
    const sbBow = new THREE.Mesh(new THREE.ConeGeometry(1.45, 2.25, 4), sbWhite);
    sbBow.rotation.x = Math.PI / 2;
    sbBow.rotation.z = Math.PI / 4;
    sbBow.scale.set(1, 1, 0.38);
    sbBow.position.set(0, 0.28, 3.8);
    speedboatGrp.add(sbBow);
    const sbShield = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.55, 1.1), ferryGlass);
    sbShield.position.set(0, 0.85, 0.72);
    sbShield.rotation.x = -0.48;
    speedboatGrp.add(sbShield);
    for (const mx of [-0.45, 0.45]) {
      const motor = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.78, 0.46), new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4 }));
      motor.position.set(mx, 0.48, -2.85);
      speedboatGrp.add(motor);
    }
    grp.add(speedboatGrp);

    // Seated boater silhouette shared across open boats (hidden inside enclosed IWT Ferry cabin)
    const boaterGrp = new THREE.Group();
    const torso = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.58, 0.28),
      new THREE.MeshStandardMaterial({ color: 0x2c6e85, roughness: 0.85 }),
    );
    torso.position.set(0, 0.86, -0.95);
    boaterGrp.add(torso);
    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 8, 8),
      new THREE.MeshStandardMaterial({ color: 0xc8956c, roughness: 0.85 }),
    );
    head.position.set(0, 1.3, -0.95);
    boaterGrp.add(head);
    grp.add(boaterGrp);

    // Subtle foaming V-wake strips trailing behind the stern
    const wakeMat = new THREE.MeshBasicMaterial({
      color: 0xe6fbff,
      transparent: true,
      opacity: 0.5,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const wakeGeo = new THREE.PlaneGeometry(0.55, 3.6);
    wakeGeo.rotateX(-Math.PI / 2);
    wakeGeo.translate(0, 0, -1.8);
    const wakeL = new THREE.Mesh(wakeGeo, wakeMat);
    wakeL.position.set(-0.78, 0.06, -2.0);
    wakeL.rotation.y = 0.24;
    grp.add(wakeL);
    const wakeR = new THREE.Mesh(wakeGeo, wakeMat);
    wakeR.position.set(0.78, 0.06, -2.0);
    wakeR.rotation.y = -0.24;
    grp.add(wakeR);

    grp.visible = false;
    this.scene.add(grp);
    this.playerBoatRig = { group: grp, rowboatGrp, swanGrp, duckGrp, ferryGrp, speedboatGrp, boaterGrp, paddles, wakeL, wakeR };
    this.syncBoatStyleMesh();
  }

  private syncBoatStyleMesh(): void {
    if (!this.playerBoatRig) return;
    this.playerBoatRig.rowboatGrp.visible = this.boatStyle === 'rowboat';
    this.playerBoatRig.swanGrp.visible = this.boatStyle === 'swan_pedalo';
    this.playerBoatRig.duckGrp.visible = this.boatStyle === 'duck_pedalo';
    this.playerBoatRig.ferryGrp.visible = this.boatStyle === 'iwt_ferry';
    this.playerBoatRig.speedboatGrp.visible = this.boatStyle === 'river_speedboat';
    this.playerBoatRig.boaterGrp.visible = this.boatStyle !== 'iwt_ferry';
  }

  public setBoatStyle(style: BoatStyleId): void {
    this.boatStyle = style;
    this.syncBoatStyleMesh();
    const names: Record<BoatStyleId, string> = {
      rowboat: 'Assam Canopy Rowboat',
      swan_pedalo: 'White Swan Pedalo',
      duck_pedalo: 'Yellow Duck Pedalo',
      iwt_ferry: 'Assam IWT Passenger Ferry',
      river_speedboat: 'Brahmaputra River Speedboat',
    };
    const isRiver = this.activeInterior?.id === 'brahmaputra_ferry';
    this.showToast(names[style], `Switched ${isRiver ? 'river' : 'lake'} vessel · Press V to cycle`, 'info');
    this.emitHud();
  }

  public cycleBoatStyle(): void {
    const order: BoatStyleId[] =
      this.activeInterior?.id === 'brahmaputra_ferry'
        ? ['iwt_ferry', 'river_speedboat', 'swan_pedalo', 'duck_pedalo', 'rowboat']
        : ['swan_pedalo', 'duck_pedalo', 'rowboat'];
    const idx = (order.indexOf(this.boatStyle) + 1) % order.length;
    this.setBoatStyle(order[idx]);
  }

  public dismissPlaque(): void {
    this.activePlaque = null;
    this.activePlaqueSpot = null;
    this.emitHud();
  }

  private isWaterWorld(id?: string): boolean {
    const target = id ?? this.activeInterior?.id;
    return target === 'digholi_boating' || target === 'brahmaputra_ferry';
  }

  public startBoatingTour(): void {
    if (!this.isWaterWorld()) return;
    const isRiver = this.activeInterior?.id === 'brahmaputra_ferry';
    this.boatingTour = {
      active: true,
      completed: false,
      buoyIndex: 0,
      timeLeftS: 150,
      score: 0,
      bestScore: this.boatingTour.bestScore,
      speciesSpotted: [],
    };
    this.syncBoatingCheckpoints();
    this.showToast(
      isRiver ? 'Umananda Ferry Run Started!' : 'Wildlife & Lotus Tour Started!',
      'Cruise through all 6 glowing buoys in 150s',
      'info',
    );
    this.emitHud();
  }

  public stopBoatingTour(): void {
    this.boatingTour.active = false;
    this.boatingTour.completed = false;
    this.syncBoatingCheckpoints();
    this.emitHud();
  }

  private syncBoatingCheckpoints(): void {
    const cps = this.activeInterior?.checkpoints;
    if (!cps) return;
    cps.forEach((cp, idx) => {
      cp.group.visible = this.boatingTour.active && idx === this.boatingTour.buoyIndex;
    });
  }

  private refreshInteriorColliders(): void {
    if (!this.activeInterior) return;
    const list = [...this.activeInterior.colliders];
    if (this.activeInterior.interactiveGates) {
      for (const gt of this.activeInterior.interactiveGates) {
        list.push(...gt.getColliders());
      }
    }
    this.staticObbs = list;
    this.staticObbGrid.insertAll(this.staticObbs);
  }

  public activateNearbyInteract(): void {
    if (!this.nearbyInteract) return;
    const target = this.nearbyInteract;
    // Exterior Brahmaputra Ferry Ticketing Kiosk interaction (Pan Bazar riverfront)
    if (!this.activeInterior && target.id.endsWith('_kiosk') && this.panBazarWorld?.riverfront) {
      const kiosk = this.panBazarWorld.riverfront.kiosks.find((k) => k.id === target.id);
      if (kiosk) {
        this.sound.playRefuelChime();
        this.activePlaque = {
          id: kiosk.id,
          title: `${kiosk.ghatName} · Ferry Pass`,
          year: `Fare ₹${kiosk.fareInr}`,
          body: `${kiosk.routeLabel}\n${kiosk.schedule}\n\nWalk north onto the floating wooden dock and press [E] to board the Assam IWT riverboat world around Umananda Island!`,
        };
        this.activePlaqueSpot = { x: kiosk.x, z: kiosk.z };
        if ((this.save.moneyInr ?? 0) >= kiosk.fareInr) {
          this.save.moneyInr = (this.save.moneyInr ?? 0) - kiosk.fareInr;
          this.showToast(`Ferry Ticket Issued (-₹${kiosk.fareInr})`, `Walk north to the boarding dock at ${kiosk.ghatName}`, 'info');
        } else {
          this.showToast(`${kiosk.ghatName} Schedule`, 'Free boarding pass granted — walk north to the dock!', 'info');
        }
        this.emitHud();
      }
      return;
    }
    // Exterior Pan Bazar Cafe / Heritage Landmark / Park inspection
    if (!this.activeInterior && this.guwahatiLandmarks) {
      const spot = this.guwahatiLandmarks.spots.find((s) => s.id === target.id);
      if (spot) {
        if (spot.category === 'cafe') {
          this.sound.playRefuelChime();
          this.save.damagePct = Math.max(0, (this.save.damagePct ?? 0) - 10);
          this.activePlaque = {
            id: spot.id,
            title: spot.name,
            year: spot.year,
            body: `${spot.description}\n\nSignature Order: ${spot.cafeDrink ?? 'Assam Chai & House Bake'}`,
          };
          this.activePlaqueSpot = { x: spot.x, z: spot.z };
          this.showToast(`Stopped at ${spot.name}!`, spot.cafeDrink ? `Try: ${spot.cafeDrink}` : 'Refreshed & ready to drive', 'info');
        } else {
          this.activePlaque = {
            id: spot.id,
            title: spot.name,
            year: spot.year,
            body: spot.description,
          };
          this.activePlaqueSpot = { x: spot.x, z: spot.z };
        }
        this.markSpotVisited(spot.id);
        this.emitHud();
        return;
      }
    }
    // Exterior Pan Bazar Markets, Book Lane Shops, Sweet Houses & Restaurants
    if (!this.activeInterior && this.panBazarMarkets) {
      const mSpot = this.panBazarMarkets.spots.find((s) => s.id === target.id);
      if (mSpot) {
        if (mSpot.category === 'food') {
          this.sound.playRefuelChime();
          this.save.damagePct = Math.max(0, (this.save.damagePct ?? 0) - 8);
          this.showToast(`Tasted at ${mSpot.name}!`, `Specialty: ${mSpot.specialty}`, 'info');
        } else {
          this.sound.playCoinReward();
          this.showToast(`Visited ${mSpot.name}`, mSpot.specialty, 'info');
        }
        this.activePlaque = {
          id: mSpot.id,
          title: mSpot.name,
          year: mSpot.year,
          body: `${mSpot.description}\n\nMust-Try / Highlight: ${mSpot.specialty}`,
        };
        this.activePlaqueSpot = { x: mSpot.x, z: mSpot.z };
        this.markSpotVisited(mSpot.id);
        this.emitHud();
        return;
      }
    }
    if (!this.activeInterior) return;
    if (target.kind === 'gate' && this.activeInterior.interactiveGates) {
      const gt = this.activeInterior.interactiveGates.find((g) => g.id === target.id);
      if (gt) {
        const opened = gt.toggle();
        this.refreshInteriorColliders();
        this.showToast(
          opened ? 'War Memorial Gate Opened' : 'War Memorial Gate Closed',
          opened ? 'Walk north to explore historical plaques & Amar Jawan flame' : undefined,
          'info',
        );
      }
    } else if (target.kind === 'plaque' && this.activeInterior.plaques) {
      const pl = this.activeInterior.plaques.find((p) => p.id === target.id);
      if (pl) {
        this.activePlaque = { id: pl.id, title: pl.title, year: pl.year, body: pl.body };
        this.activePlaqueSpot = { x: pl.x, z: pl.z };
      }
    } else if (target.kind === 'tribute' && this.activeInterior.tributeSpot) {
      this.activeInterior.tributeSpot.onTribute();
      this.sound.playCoinReward();
      this.showToast('Tribute Offered', 'Marigold wreath honored before Amar Jawan Jyoti', 'info');
    }
    this.emitHud();
  }

  private syncActivePlayerRigVisibility(): void {
    const boating = this.isWaterWorld();
    if (boating) {
      this.ensurePlayerBoatRig();
      this.charRig.group.visible = false;
      for (const rig of Object.values(this.vehicleRigs) as Array<VehicleRig | undefined>) {
        if (rig) rig.group.visible = false;
      }
      if (this.playerBoatRig) this.playerBoatRig.group.visible = true;
      return;
    }
    if (this.playerBoatRig) this.playerBoatRig.group.visible = false;
    const v = this.save.activeVehicle;
    this.charRig.group.visible = v === 'foot';
    if (v !== 'foot') {
      this.ensurePlayerRig(v);
    }
    for (const [vid, rig] of Object.entries(this.vehicleRigs) as Array<[VehicleId, VehicleRig | undefined]>) {
      if (rig) rig.group.visible = v === vid;
    }
  }

  private activeTrafficCount(): number {
    if (this.isSoftwareGl || this.settings.graphicsQuality === 'low') return Math.min(12, this.traffic.length);
    if (this.settings.graphicsQuality === 'medium') return Math.min(22, this.traffic.length);
    return this.traffic.length;
  }

  private applyTrafficQualityBudget(): void {
    const activeCount = this.activeTrafficCount();
    for (let i = 0; i < this.traffic.length; i++) {
      this.traffic[i].rig.group.visible = i < activeCount;
    }
  }

  private buildTraffic(): void {
    const carColors = [0xdbe0e5, 0x9b2d30, 0x2c4b6e, 0xc9882c, 0x3b484f, 0x5d4a66, 0x2e6f5e];
    const kindPool: TrafficKind[] = [
      'car',
      'auto',
      'toto',
      'car_sedan',
      'bike',
      'car_suv',
      'scooty',
      'bus',
      'car_ambassador',
      'bullet_350',
      'van',
      'car_pickup',
      'streetfighter',
      'car_ev',
      'car_coupe',
    ];
    const roadEdges = ROAD_EDGES.filter((e) => getEdgeLength(e.id) > 28);
    const nonFlyoverEdges = roadEdges.filter((e) => !e.elevated || e.surface === 'bridge');
    const totalCount = this.isSoftwareGl ? 12 : 30;

    for (let i = 0; i < totalCount; i++) {
      const kind = kindPool[i % kindPool.length];
      const isCar = kind.startsWith('car');
      const customColor =
        kind === 'bus'
          ? i % 2 === 0
            ? 0x1e6f5c
            : 0xb0302e
          : isCar && kind !== 'car_ambassador'
            ? carColors[i % carColors.length]
            : undefined;

      const edgeList = kind === 'bus' || kind === 'toto' ? nonFlyoverEdges : roadEdges;
      const edge = edgeList[(i * 7) % edgeList.length];
      if (!edge) continue;
      const rig = buildVehicleRig(kind, this.atlas, customColor, true);
      this.scene.add(rig.group);
      const t = ((i * 0.27) % 0.7) + 0.15;
      const pt = evaluateEdgeAt(edge.id, t);
      const laneOffset = edge.surface === 'divided' ? Math.max(2.15, edge.width * 0.24) : Math.max(1.65, edge.width * 0.24);
      const forward = i % 2 === 0;
      const side = forward ? 1 : -1;

      const maxSpeed =
        kind === 'toto'
          ? 9.4
          : kind === 'bus'
            ? 11.2
            : kind === 'auto'
              ? 11.0
              : kind === 'van'
                ? 12.4
                : kind === 'scooty'
                  ? 12.6
                  : kind === 'bike' || kind === 'bullet_350' || kind === 'streetfighter'
                    ? 15.2
                    : 14.8;

      this.traffic.push({
        kind,
        rig,
        edgeId: edge.id,
        forward,
        t,
        speed: 7 + (i % 5),
        maxSpeed,
        laneOffset,
        baseLaneOffset: laneOffset,
        targetLaneOffset: laneOffset,
        hornNudge: 0,
        hornNudgeTimer: 0,
        x: pt.x + pt.nx * side * laneOffset,
        y: pt.y,
        z: pt.z + pt.nz * side * laneOffset,
        yaw: Math.atan2(forward ? pt.tx : -pt.tx, forward ? pt.tz : -pt.tz),
        stopping: false,
        honkCooldown: 0,
        blinkerDir: 'none',
        blinkerTimer: 0,
      });
    }
    this.applyTrafficQualityBudget();
  }

  private buildRainAndEffects(): void {
    // Rain streaks
    const count = 480;
    const pts = new Float32Array(count * 6);
    for (let i = 0; i < count; i++) {
      const rx = (Math.random() - 0.5) * 90;
      const ry = Math.random() * 44;
      const rz = (Math.random() - 0.5) * 90;
      pts[i * 6 + 0] = rx;
      pts[i * 6 + 1] = ry;
      pts[i * 6 + 2] = rz;
      pts[i * 6 + 3] = rx - 0.45;
      pts[i * 6 + 4] = ry - 2.3;
      pts[i * 6 + 5] = rz - 0.2;
    }
    const rGeo = new THREE.BufferGeometry();
    rGeo.setAttribute('position', new THREE.BufferAttribute(pts, 3));
    const rMat = new THREE.LineBasicMaterial({ color: 0xd0e2f0, transparent: true, opacity: 0.42 });
    this.rainLines = new THREE.LineSegments(rGeo, rMat);
    this.rainLines.visible = false;
    this.scene.add(this.rainLines);

    // Pre-allocated tire skid-mark pool (zero runtime allocation!)
    const skidGeo = new THREE.PlaneGeometry(0.28, 0.85);
    skidGeo.rotateX(-Math.PI / 2);
    const skidMat = new THREE.MeshBasicMaterial({
      color: 0x161719,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    for (let i = 0; i < 120; i++) {
      const m = new THREE.Mesh(skidGeo, skidMat);
      m.visible = false;
      this.scene.add(m);
      this.skidMarks.push({ mesh: m, active: false });
    }

    // Pre-allocated metallic scrape spark pool
    const sparkGeo = new THREE.BoxGeometry(0.08, 0.08, 0.28);
    const sparkMat = new THREE.MeshBasicMaterial({ color: 0xffc64d });
    for (let i = 0; i < 24; i++) {
      const m = new THREE.Mesh(sparkGeo, sparkMat);
      m.visible = false;
      this.scene.add(m);
      this.sparks.push({ mesh: m, vx: 0, vy: 0, vz: 0, life: 0 });
    }

    // Pre-allocated peripheral high-speed aerodynamic streaks (>95 km/h)
    const streakCount = 26;
    const sPos = new Float32Array(streakCount * 6);
    for (let i = 0; i < streakCount; i++) {
      const ang = (i / streakCount) * Math.PI * 2 + (i % 3) * 0.14;
      const rad = 2.8 + (i % 4) * 0.7;
      const sx = Math.cos(ang) * rad;
      const sy = Math.sin(ang) * rad * 0.65;
      sPos[i * 6 + 0] = sx * 0.92;
      sPos[i * 6 + 1] = sy * 0.92;
      sPos[i * 6 + 2] = -3.8;
      sPos[i * 6 + 3] = sx * 1.18;
      sPos[i * 6 + 4] = sy * 1.18;
      sPos[i * 6 + 5] = -6.8;
    }
    const sGeo = new THREE.BufferGeometry();
    sGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
    this.speedStreakMat = new THREE.LineBasicMaterial({
      color: 0xeaf4ff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this.speedStreaks = new THREE.LineSegments(sGeo, this.speedStreakMat);
    this.speedStreaks.frustumCulled = false;
    this.speedStreaks.visible = false;
    this.scene.add(this.speedStreaks);

    // Pre-allocated wet monsoon tire spray mist pool
    const sprayGeo = new THREE.SphereGeometry(0.11, 6, 6);
    const sprayMat = new THREE.MeshBasicMaterial({
      color: 0xd9e8f2,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });
    for (let i = 0; i < 32; i++) {
      const m = new THREE.Mesh(sprayGeo, sprayMat);
      m.visible = false;
      this.scene.add(m);
      this.sprayParticles.push({ mesh: m, vx: 0, vy: 0, vz: 0, life: 0 });
    }

    // Pre-allocated engine/exhaust damage smoke pool
    const smokeGeo = new THREE.SphereGeometry(0.18, 7, 7);
    const smokeMat = new THREE.MeshBasicMaterial({
      color: 0x5c6268,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });
    for (let i = 0; i < 18; i++) {
      const m = new THREE.Mesh(smokeGeo, smokeMat);
      m.visible = false;
      this.scene.add(m);
      this.smokeParticles.push({ mesh: m, vx: 0, vy: 0, vz: 0, life: 0 });
    }
  }

  private spawnScrapeSparks(x: number, y: number, z: number, count: number): void {
    let spawned = 0;
    for (const sp of this.sparks) {
      if (sp.life > 0) continue;
      sp.mesh.position.set(x, y + 0.45, z);
      sp.vx = (Math.random() - 0.5) * 9;
      sp.vy = 2.2 + Math.random() * 4.5;
      sp.vz = (Math.random() - 0.5) * 9;
      sp.life = 0.26 + Math.random() * 0.14;
      sp.mesh.visible = true;
      spawned++;
      if (spawned >= count) break;
    }
  }

  private laySkidMark(x: number, y: number, z: number, yaw: number): void {
    const entry = this.skidMarks[this.skidIndex];
    this.skidIndex = (this.skidIndex + 1) % this.skidMarks.length;
    entry.mesh.position.set(x, y + 0.055, z);
    entry.mesh.rotation.set(0, yaw, 0);
    entry.mesh.visible = true;
    entry.active = true;
  }

  private handleKeyDown = (e: KeyboardEvent) => {
    if (e.code === 'Escape' || e.key === 'Escape') {
      if (e.repeat) return;
      e.preventDefault();
      if (this.activePlaque) {
        this.dismissPlaque();
        return;
      }
      if (this.photoMode) {
        this.togglePhotoMode(false);
        return;
      }
      if (this.modal) {
        this.setModal(null);
        return;
      }
      if (this.phase === 'playing') {
        this.pauseGame();
      } else if (this.phase === 'paused') {
        this.resumeGame();
      }
      return;
    }

    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    this.keys.add(e.code);
    this.sound.unlock();

    if (this.phase !== 'playing' || this.modal) return;

    if (e.code === 'KeyP') {
      this.togglePhotoMode(!this.photoMode);
      return;
    }

    if (this.photoMode) {
      if (e.code === 'KeyH') {
        this.photoHideUi = !this.photoHideUi;
        this.emitHud();
      }
      return;
    }

    if (e.repeat) return;

    if (e.code === 'Space' && this.save.activeVehicle === 'foot') {
      this.jumpQueued = true;
    } else if (e.code === 'KeyF') {
      if (this.vehicleToggleLocked) return;
      this.vehicleToggleLocked = true;
      this.toggleEnterExitVehicle();
    } else if (e.code === 'KeyV' && this.isWaterWorld()) {
      this.cycleBoatStyle();
    } else if (e.code === 'KeyG') {
      this.setModal('garage');
    } else if (e.code === 'KeyM') {
      this.setModal('map');
    } else if (e.code === 'KeyN') {
      this.setModal('passport');
    } else if (e.code === 'KeyH') {
      if (this.stuntMode && this.save.activeVehicle !== 'foot' && Math.abs(this.phys.vy) < 0.25) {
        this.phys.vy = 9.5;
        this.spawnComicPopup('BOING!', '#22d3ee');
        this.sound.playBump(0.4);
      } else {
        this.headlightsOn = !this.headlightsOn;
        this.headlightsManualOverride = true;
      }
      this.emitHud();
    } else if (e.code === 'KeyX') {
      if (!this.save.sandboxMode) {
        this.showToast('Authentic Lahe Lahe Mode', 'Enable Sandbox Mode in Pause/Settings for Stunts & Weapons', 'info');
        return;
      }
      this.stuntMode = !this.stuntMode;
      this.sound.playUiChime();
      this.spawnComicPopup(this.stuntMode ? 'STUNT ON!' : 'CLASSIC', this.stuntMode ? '#ec4899' : '#94a3b8');
      this.showToast(
        this.stuntMode ? 'Arcade Stunt Mode ON' : 'Realistic Driving Mode',
        this.stuntMode ? 'Shift/Space: Nitro · H: Bunny-Hop · Ramps & Boost Pads active' : 'Normal Guwahati physics & traffic',
        'info',
      );
      this.emitHud();
    } else if (e.code === 'KeyK') {
      this.toggleCruiseControl();
    } else if (e.code === 'KeyT') {
      this.quickDispatchAction();
    } else if (e.code === 'KeyB') {
      this.triggerPitstop();
    } else if (e.code === 'KeyC') {
      this.cycleCamera();
    } else if (e.code === 'KeyY') {
      this.toggleMouseGyro();
    } else if (e.code === 'KeyR') {
      this.cycleRadio();
    } else if (e.code === 'KeyE') {
      if (this.seamlessPrompt) {
        this.activateSeamlessPrompt();
      } else if (this.nearbyInteract) {
        this.activateNearbyInteract();
      } else if (this.nearbyPortal && !this.portalTransition) {
        this.activateNearbyPortal();
      } else {
        this.sound.playHorn(this.save.activeVehicle);
        this.alertNearbyTraffic();
      }
    } else if (e.code === 'KeyV') {
      if (this.save.activeVehicle === 'foot') {
        this.dancing = !this.dancing;
        if (this.dancing && this.wantedLevel === 0) {
          this.spawnComicPopup('BIHU VIBE!', '#facc15');
          this.showToast('Bihu-Hip-Hop Flash Mob!', 'Press V again to stop dancing', 'info');
        }
      } else {
        this.aiming = !this.aiming;
      }
      this.emitHud();
    } else if (e.code === 'BracketLeft') {
      this.indicator = this.indicator === 'left' ? 'none' : 'left';
      this.emitHud();
    } else if (e.code === 'BracketRight') {
      this.indicator = this.indicator === 'right' ? 'none' : 'right';
      this.emitHud();
    }
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private handlePointerDown = (e: MouseEvent) => {
    if (this.phase !== 'playing' || this.modal || this.weaponWheelOpen) return;
    this.sound.unlock();
    if (e.button === 2 && this.save.sandboxMode) {
      this.aiming = true;
      this.emitHud();
      return;
    }
    if (e.button === 0 && this.save.sandboxMode && (this.aiming || this.save.activeVehicle === 'foot')) {
      this.fireHeld = true;
      this.triggerWeaponFire();
    }
    this.dragActive = true;
    this.lastMouseX = e.clientX;
    this.lastMouseY = e.clientY;
  };

  private handlePointerMove = (e: MouseEvent) => {
    if (this.phase !== 'playing' || this.modal) {
      this.hasLastGyroMouse = false;
      return;
    }
    const gyroActive = this.settings.mouseGyro;
    if (!this.dragActive && !this.pointerLocked && !gyroActive) {
      this.hasLastGyroMouse = false;
      return;
    }

    let dx = 0;
    let dy = 0;
    if (this.pointerLocked) {
      dx = e.movementX;
      dy = e.movementY;
    } else if (this.dragActive) {
      dx = e.clientX - this.lastMouseX;
      dy = e.clientY - this.lastMouseY;
    } else if (gyroActive) {
      if (!this.hasLastGyroMouse) {
        this.lastMouseX = e.clientX;
        this.lastMouseY = e.clientY;
        this.hasLastGyroMouse = true;
        return;
      }
      dx = e.clientX - this.lastMouseX;
      dy = e.clientY - this.lastMouseY;
      // Ignore giant jumps when re-entering window/iframe or switching focus
      if (Math.abs(dx) > 160 || Math.abs(dy) > 160) {
        this.lastMouseX = e.clientX;
        this.lastMouseY = e.clientY;
        return;
      }
    }

    this.lastMouseX = e.clientX;
    this.lastMouseY = e.clientY;
    this.hasLastGyroMouse = true;

    if (dx === 0 && dy === 0) return;

    const sens = (this.dragActive || this.pointerLocked ? 0.0045 : 0.0038) * this.settings.mouseSensitivity;
    const ySign = this.settings.invertY ? -1 : 1;

    if (this.photoMode) {
      this.photoYaw -= dx * sens;
      this.photoPitch = Math.max(-0.25, Math.min(1.15, this.photoPitch + dy * sens * ySign));
    } else {
      this.camYaw -= dx * sens;
      this.camPitch = Math.max(0.08, Math.min(1.05, this.camPitch + dy * sens * ySign));
      this.lastGyroLookTime = this.simTime;
    }
  };

  private handlePointerLeave = () => {
    this.hasLastGyroMouse = false;
  };

  private handlePointerUp = (e: MouseEvent) => {
    this.dragActive = false;
    if (e.button === 0) this.fireHeld = false;
    if (e.button === 2) {
      this.aiming = false;
      this.emitHud();
    }
  };

  private handleWheel = (e: WheelEvent) => {
    if (!this.photoMode) return;
    this.photoDist = Math.max(3.5, Math.min(34, this.photoDist + e.deltaY * 0.012));
  };

  private handleResize = () => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.csm?.updateFrustums();
    this.renderer.setSize(w, h);
    if (this.composer) {
      this.composer.setSize(w, h);
    }
  };

  private handleContextLost = (e: Event) => {
    e.preventDefault();
    cancelAnimationFrame(this.animId);
  };

  private handleContextRestored = () => {
    this.lastFrameMs = performance.now();
    this.loop(this.lastFrameMs);
  };

  private handleWindowBlur = () => {
    this.keys.clear();
    this.vehicleToggleLocked = false;
    this.dragActive = false;
    this.hasLastGyroMouse = false;
    this.touchHandbrake = false;
    this.touchThrottle = 0;
    this.touchSteer = 0;
  };

  private handleVisibilityChange = () => {
    if (document.hidden) this.handleWindowBlur();
  };

  private bindEvents(): void {
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleWindowBlur);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    document.addEventListener('mouseleave', this.handlePointerLeave);
    window.addEventListener('mouseup', this.handlePointerUp);
    window.addEventListener('mousemove', this.handlePointerMove);
    window.addEventListener('resize', this.handleResize);
    this.renderer.domElement.addEventListener('mousedown', this.handlePointerDown);
    this.renderer.domElement.addEventListener('contextmenu', this.handleContextMenu);
    this.renderer.domElement.addEventListener('wheel', this.handleWheel, { passive: true });
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored);
  }

  private spawnComicPopup(text: string, color = '#facc15'): void {
    this.comicPopupId += 1;
    this.comicPopup = {
      id: this.comicPopupId,
      text,
      color,
      angle: -8 + Math.random() * 16,
    };
    this.comicPopupUntil = this.simTime + 1.15;
  }

  private handleContextMenu = (e: MouseEvent) => {
    e.preventDefault();
  };

  public setWeaponWheelOpen(open: boolean): void {
    this.weaponWheelOpen = open;
    if (open) this.fireHeld = false;
    this.emitHud();
  }

  public selectWeapon(w: WeaponId): void {
    this.activeWeapon = w;
    this.sound.playUiChime();
    this.syncHeldWeaponMesh();
    this.emitHud();
  }

  private syncHeldWeaponMesh(): void {
    if (this.heldWeaponMesh) {
      this.charRig.rightArm.remove(this.heldWeaponMesh);
      this.heldWeaponMesh = null;
    }
    this.heldWeaponId = this.activeWeapon;
    if (this.activeWeapon === 'unarmed') return;
    const m = buildHeldWeaponMesh(this.activeWeapon);
    m.position.set(0, -0.38, 0.14);
    m.rotation.set(0.05, Math.PI, 0);
    this.charRig.rightArm.add(m);
    this.heldWeaponMesh = m;
  }

  private activateSeamlessPrompt(): void {
    const pr = this.seamlessPrompt;
    if (!pr) return;
    const cash = this.save.moneyInr ?? 0;
    if (pr.kind === 'buy_snack') {
      if (cash < (pr.costInr ?? 40)) {
        this.showToast('Not enough cash', 'Use a street ATM kiosk to withdraw ₹250', 'warn');
        return;
      }
      this.save.moneyInr = cash - (pr.costInr ?? 40);
      this.healthPct = Math.min(100, this.healthPct + 55);
      this.chaiBuffSec = 25;
      this.spawnComicPopup('CHAI BOOST!', '#fbbf24');
      this.sound.playRefuelChime();
      this.showToast('Kadak Chai Buff!', '+55 HP · Super Sprint & Jump (25s)', 'info');
    } else if (pr.kind === 'buy_momo') {
      if (cash < (pr.costInr ?? 35)) {
        this.showToast('Not enough cash', 'Use a street ATM kiosk to withdraw ₹250', 'warn');
        return;
      }
      this.save.moneyInr = cash - (pr.costInr ?? 35);
      this.healthPct = Math.min(100, this.healthPct + 75);
      this.chillAuraSec = 25;
      this.wantedLevel = 0;
      this.spawnComicPopup('CHILL AURA!', '#34d399');
      this.sound.playChaiKettleCue();
      this.showToast('Spicy Momo & Chai!', '+75 HP · Zero-Wanted Chill Aura (25s)', 'info');
    } else if (pr.kind === 'buy_armor') {
      if (cash < (pr.costInr ?? 120)) {
        this.showToast('Not enough cash', 'Need ₹120 at Pan Bazar Thana desk', 'warn');
        return;
      }
      this.save.moneyInr = cash - (pr.costInr ?? 120);
      this.armorPct = 100;
      this.wantedLevel = 0;
      this.sound.playRefuelChime();
      this.showToast('Tactical Vest Equipped', 'Armor 100% · Wanted Level cleared (-₹120)', 'info');
    } else if (pr.kind === 'garage_repair') {
      if (cash < (pr.costInr ?? 80)) {
        this.showToast('Not enough cash', 'Need ₹80 for full garage service', 'warn');
        return;
      }
      this.save.moneyInr = cash - (pr.costInr ?? 80);
      this.save.damagePct = 0;
      this.save.fuelPct = 100;
      this.vehicleFireSec = null;
      this.bumperDetached = false;
      this.doorDetached = false;
      this.sound.playRefuelChime();
      this.showToast('Brahmaputra Customs', 'Full repair, bodywork & refuel (-₹80)', 'info');
    } else if (pr.kind === 'atm_withdraw') {
      this.save.moneyInr = cash + 250;
      this.sound.playCoinReward();
      this.showToast('ATM Withdrawal', '+₹250 added to wallet', 'info');
    } else if (pr.kind === 'bench_rest') {
      this.timeOfDay = (this.timeOfDay + 2) % 24;
      this.sound.playUiChime();
      this.showToast('Rested on Bench', 'Guwahati clock advanced +2 hours', 'info');
    } else if (pr.kind === 'ladder_up' && pr.targetX !== undefined && pr.targetY !== undefined && pr.targetZ !== undefined) {
      this.rooftopOverrideY = pr.targetY;
      this.phys.x = pr.targetX;
      this.phys.y = pr.targetY;
      this.phys.z = pr.targetZ;
      this.phys.vx = 0;
      this.phys.vz = 0;
      this.showToast('Rooftop Sniper Vantage', 'High ground reached — press E at ladder to descend', 'info');
    } else if (pr.kind === 'ladder_down' && pr.targetX !== undefined && pr.targetY !== undefined && pr.targetZ !== undefined) {
      this.rooftopOverrideY = null;
      this.phys.x = pr.targetX;
      this.phys.y = pr.targetY;
      this.phys.z = pr.targetZ;
      this.phys.vx = 0;
      this.phys.vz = 0;
      this.showToast('Street Level', 'Descended fire escape', 'info');
    }
    this.emitHud();
  }

  private triggerWeaponFire(): void {
    if (!this.save.sandboxMode || !this.combatFx || this.fireCooldown > 0 || this.activeInterior) return;
    const spec = WEAPON_CATALOG[this.activeWeapon];
    this.fireCooldown = spec.fireRateSec;

    const dir = this.scratchDir;
    this.camera.getWorldDirection(dir).normalize();
    const right = this.scratchRight.crossVectors(dir, this.scratchUp).normalize();
    const origin = this.scratchOrigin.set(this.phys.x, this.phys.y + 1.48, this.phys.z).addScaledVector(right, 0.25);

    if (this.activeWeapon === 'unarmed') {
      this.meleeComboIdx = (this.meleeComboIdx + 1) % 3;
      this.meleeResetTimer = 1.1;
      const forwardDir = this.scratchFwd.set(Math.sin(this.phys.yaw), 0, Math.cos(this.phys.yaw));
      const hitPed = this.panBazarLiving?.rayHitPed(origin, forwardDir, spec.range + 0.8, spec.damage + this.meleeComboIdx * 10, spec.knockback + this.meleeComboIdx * 2.5);
      const broke = this.seamlessInteriors?.damageBreakablesAt(
        this.phys.x + forwardDir.x * 1.4,
        this.phys.y + 1.0,
        this.phys.z + forwardDir.z * 1.4,
        1.8,
        (k) => (k === 'bottle' ? this.sound.playGlassShatter() : this.sound.playMetalCrash(0.55)),
      ) ?? 0;
      this.sound.playMeleeHit(this.meleeComboIdx);
      this.camShake = Math.max(this.camShake, 0.14);
      if (hitPed) {
        this.hitMarkerAlpha = 1;
        this.hitMarkerKill = hitPed.killed;
        this.scratchEnd.set(hitPed.x, hitPed.y, hitPed.z);
        this.combatFx.spawnImpact(this.scratchEnd, 'blood');
        this.sound.playPanicScream();
        if (hitPed.killed) this.wantedLevel = Math.min(5, Math.max(1, this.wantedLevel + 1));
      } else if (broke > 0) {
        this.hitMarkerAlpha = 0.8;
        this.hitMarkerKill = false;
      }
      return;
    }

    if (this.activeWeapon === 'grenade') {
      if (this.ammoGrenade <= 0) {
        this.showToast('No grenades left', 'Buy supplies or switch weapons', 'warn');
        return;
      }
      this.ammoGrenade -= 1;
      this.combatFx.throwGrenade(origin, dir, 16.5, this.phys.y);
      this.sound.playMeleeHit(1);
      this.reticleSpread = Math.min(2.6, this.reticleSpread + 0.65);
      return;
    }

    // Firearms: pistol or rifle
    if (this.activeWeapon === 'pistol') {
      if (this.ammoPistol <= 0) {
        this.showToast('Out of 9mm ammo', 'Switch to Rifle or Fists', 'warn');
        return;
      }
      this.ammoPistol -= 1;
    } else {
      if (this.ammoRifle <= 0) {
        this.showToast('Out of rifle ammo', 'Switch to Pistol or Fists', 'warn');
        return;
      }
      this.ammoRifle -= 1;
    }

    const spread = spec.spreadRad * (this.aiming ? 0.45 : 1.0) * this.reticleSpread;
    dir.x += (Math.random() - 0.5) * spread;
    dir.y += (Math.random() - 0.5) * spread * 0.7;
    dir.z += (Math.random() - 0.5) * spread;
    dir.normalize();

    this.sound.playGunshot(this.activeWeapon);
    this.combatFx.spawnMuzzleFlash(origin, dir);
    this.combatFx.spawnShellCasing(origin, right, this.phys.y);
    this.camShake = Math.max(this.camShake, this.activeWeapon === 'rifle' ? 0.14 : 0.09);
    this.reticleSpread = Math.min(2.8, this.reticleSpread + (this.activeWeapon === 'rifle' ? 0.28 : 0.42));

    const endPt = this.scratchEnd.copy(origin).addScaledVector(dir, spec.range);
    const pedHit = this.panBazarLiving?.rayHitPed(origin, dir, spec.range, spec.damage, spec.knockback);
    if (pedHit) {
      endPt.set(pedHit.x, pedHit.y, pedHit.z);
      this.combatFx.spawnImpact(endPt, 'blood');
      this.hitMarkerAlpha = 1;
      this.hitMarkerKill = pedHit.killed;
      this.sound.playPanicScream();
      this.wantedLevel = Math.min(5, this.wantedLevel + (pedHit.killed ? 1 : 0) || 1);
      this.wantedCoolTimer = 20;
    } else {
      const propHit = this.seamlessInteriors?.rayHitBreakable(origin, dir, spec.range, (k) =>
        k === 'bottle' ? this.sound.playGlassShatter() : this.sound.playMetalCrash(0.55),
      );
      if (propHit) {
        endPt.copy(propHit);
        this.combatFx.spawnImpact(propHit, 'spark');
        this.hitMarkerAlpha = 0.85;
        this.hitMarkerKill = false;
      } else {
        this.combatFx.spawnImpact(endPt, 'dust');
      }
    }
    this.combatFx.spawnTracer(origin, endPt, this.activeWeapon === 'rifle' ? 0xffd166 : 0xfef08a);
    this.panBazarLiving?.triggerCommotion(this.phys.x, this.phys.z, 34);
  }

  private alertNearbyTraffic(): void {
    const count = this.activeTrafficCount();
    let honkedBack = false;
    for (let i = 0; i < count; i++) {
      const v = this.traffic[i];
      const d = Math.hypot(v.x - this.phys.x, v.z - this.phys.z);
      if (d < 22) {
        if (!honkedBack && v.honkCooldown <= 0) {
          honkedBack = true;
          const trafficKindToHorn = v.kind === 'bus' ? 'bus' : v.kind === 'van' ? 'car' : v.kind;
          if (trafficKindToHorn === 'bus') this.sound.playBusAirHorn();
          else this.sound.playHorn(trafficKindToHorn);
        }
        v.honkCooldown = 2.6;
        v.hornNudgeTimer = 2.0;
        v.hornNudge = v.laneOffset > 2.2 ? -0.68 : 0.68;
      }
    }
    if (!USE_OLD_WORLD && this.panBazarLiving) {
      const comm = this.panBazarLiving.triggerCommotion(this.phys.x, this.phys.z, 26);
      if (!honkedBack && comm.honkedKind) {
        honkedBack = true;
        if (comm.honkedKind === 'bus') this.sound.playBusAirHorn();
        else this.sound.playHorn(comm.honkedKind === 'van' ? 'car_suv' : comm.honkedKind);
      }
    }
    const cowReacted = this.cityLiving?.reactToHorn(this.phys.x, this.phys.z);
    if (cowReacted) {
      this.sound.playCowMoo();
    }
    if (!USE_OLD_WORLD && this.panBazarCtrl?.triggerGreet(this.phys.x, this.phys.z, this.simTime)) {
      if (this.simTime - this.lastGreetBonusAt > 12) {
        this.lastGreetBonusAt = this.simTime;
        this.addMoneyWithReceipt('Friendly Horn Greet', 15);
        this.showToast('Locals waved back! (+₹15)', 'Lahe Lahe Pan Bazar vibes', 'info');
      }
    }
  }

  private lastVehicleToggleMs = 0;
  private vehicleToggleLocked = false;

  private toggleEnterExitVehicle(): void {
    const nowMs = performance.now();
    if (nowMs - this.lastVehicleToggleMs < 900) return;
    this.lastVehicleToggleMs = nowMs;
    if (this.isWaterWorld()) {
      this.showToast('You are on the lake boat', 'Return to the south pier and press E to exit', 'info');
      return;
    }
    if (this.save.activeVehicle === 'foot') {
      if (
        this.parkedPos &&
        Math.hypot(this.phys.x - this.parkedPos.x, this.phys.z - this.parkedPos.z) < 4.5
      ) {
        this.save.activeVehicle = this.parkedPos.kind;
        this.phys.x = this.parkedPos.x;
        this.phys.y = this.parkedPos.y;
        this.phys.z = this.parkedPos.z;
        this.phys.yaw = this.parkedPos.yaw;
        this.phys.vx = 0;
        this.phys.vz = 0;
        if (this.parkedRig) {
          this.disposeRig(this.parkedRig);
          this.parkedRig = null;
        }
        this.parkedPos = null;
        this.syncActivePlayerRigVisibility();
        this.doorAnimSec = 1.15;
        this.showToast(`Entered ${VEHICLE_CATALOG[this.save.activeVehicle].name}`, undefined, 'info');
        this.emitHud();
      } else {
        const turbo = !USE_OLD_WORLD && !this.activeInterior
          ? this.popStunts?.claimNearestTurboAuto(this.phys.x, this.phys.z, 6.2)
          : null;
        if (turbo) {
          this.save.activeVehicle = 'auto';
          this.turboAutoActive = true;
          this.phys.x = turbo.x;
          this.phys.y = turbo.y;
          this.phys.z = turbo.z;
          this.phys.yaw = turbo.yaw;
          this.syncActivePlayerRigVisibility();
          this.doorAnimSec = 1.25;
          this.spawnComicPopup('TURBO AUTO!', '#ec4899');
          this.sound.playHorn('toto');
          this.showToast('Suped-Up Turbo Auto-Rickshaw!', 'Extreme drift + two-wheel lean + nitro boost', 'info');
          this.emitHud();
          return;
        }
        const hijacked = !USE_OLD_WORLD && !this.activeInterior
          ? this.panBazarLiving?.hijackNearest(this.phys.x, this.phys.y, this.phys.z, 6.2)
          : null;
        if (hijacked) {
          const mappedVid: VehicleId =
            hijacked.kind === 'bus' || hijacked.kind === 'van' ? 'car_suv' : hijacked.kind;
          this.save.activeVehicle = mappedVid;
          this.turboAutoActive = false;
          this.phys.x = hijacked.x;
          this.phys.y = hijacked.y;
          this.phys.z = hijacked.z;
          this.phys.yaw = hijacked.yaw;
          const carry = Math.min(5.0, hijacked.speed * 0.45);
          this.phys.vx = Math.sin(hijacked.yaw) * carry;
          this.phys.vz = Math.cos(hijacked.yaw) * carry;
          this.syncActivePlayerRigVisibility();
          this.doorAnimSec = 1.2;
          this.sound.playBump(0.32);
          this.sound.playExhaustPop();
          this.panBazarLiving?.triggerCommotion(this.phys.x, this.phys.z, 18);
          this.wantedLevel = Math.min(5, this.wantedLevel + 1);
          this.wantedCoolTimer = 18;
          this.showToast(
            `Entered ${hijacked.variantLabel}`,
            'Press F to exit · E to honk · X for Stunt Mode',
            'info',
          );
          this.emitHud();
        } else {
          this.showToast('Open Garage (G) to summon a vehicle', 'Or press F beside any passing vehicle', 'info');
        }
      }
      return;
    }

    // Exit when rolling slowly or stopped onto safe ground
    if (Math.abs(this.phys.speedTotal) > 4.2) {
      this.showToast('Slow down to exit', 'Brake gently before stepping out', 'warn');
      return;
    }

    const exitX = this.phys.x - Math.cos(this.phys.yaw) * 1.65;
    const exitZ = this.phys.z + Math.sin(this.phys.yaw) * 1.65;
    let exitSample: { y: number; onRoad: boolean };
    if (this.activeInterior) {
      const ib = this.activeInterior.bounds;
      const inBounds = exitX >= ib.minX + 0.6 && exitX <= ib.maxX - 0.6 && exitZ >= ib.minZ + 0.6 && exitZ <= ib.maxZ - 0.6;
      const hitsInteriorObj = this.activeInterior.colliders.some((c) => {
        if (!overlapsVertical(this.activeInterior!.groundY, this.activeInterior!.groundY + 1.8, c.minY, c.maxY)) return false;
        return testObbVsObb(exitX, exitZ, this.phys.yaw, 0.45, 0.45, c.x, c.z, c.yaw, c.hw, c.hl, this.satOut);
      });
      exitSample = { y: this.activeInterior.groundY, onRoad: inBounds && !hitsInteriorObj };
    } else if (USE_OLD_WORLD) {
      exitSample = {
        y: rideHeightAt(exitX, exitZ, this.phys.y).y,
        onRoad: !isInsideRiver(exitX, exitZ) && groundHeightAt(exitX, exitZ) >= WATER_Y + 0.5,
      };
    } else {
      exitSample = getPanBazarGraph().sampleRideHeight(exitX, exitZ, this.phys.y);
    }
    if (!exitSample.onRoad || Math.abs(exitSample.y - this.phys.y) > 1.15) {
      this.showToast('Unsafe exit spot', 'Pull onto a flat road or path to step out', 'warn');
      return;
    }

    // Step out on foot cleanly beside driver door
    const curKind = this.save.activeVehicle;
    if (this.parkedRig) {
      this.disposeRig(this.parkedRig);
      this.parkedRig = null;
    }
    this.parkedRig = buildVehicleRig(curKind, this.atlas, this.getSavedColorHex(curKind), false);
    this.parkedRig.group.position.set(this.phys.x, this.phys.y, this.phys.z);
    this.parkedRig.group.rotation.y = this.phys.yaw;
    this.scene.add(this.parkedRig.group);
    this.registerCsmMaterials(this.parkedRig.group);
    this.parkedPos = { x: this.phys.x, y: this.phys.y, z: this.phys.z, yaw: this.phys.yaw, kind: curKind };

    this.phys.x = exitX;
    this.phys.z = exitZ;
    this.phys.y = exitSample.y;
    this.phys.vx = 0;
    this.phys.vz = 0;
    this.save.activeVehicle = 'foot';
    this.turboAutoActive = false;
    this.doorAnimSec = 1.45;
    this.syncActivePlayerRigVisibility();
    this.saveStateNow();
    this.lastVehicleToggleMs = performance.now();
    this.showToast('Exited vehicle', 'Press F near it to get back in', 'info');
    this.emitHud();
  }

  public startNewGame(): void {
    this.save = createInitialSave();
    persistSave(this.save);
    this.hasExistingSave = true;
    const startH = USE_OLD_WORLD
      ? rideHeightAt(this.save.playerX, this.save.playerZ, 0).y
      : getPanBazarGraph().sampleRideHeight(this.save.playerX, this.save.playerZ, 0).y;
    this.phys = createVehiclePhysicsState(this.save.playerX, startH, this.save.playerZ, this.save.playerYaw);
    this.lastSafeRoadPoint = { x: this.save.playerX, y: Math.max(WATER_Y + 1.0, startH), z: this.save.playerZ, yaw: this.save.playerYaw };
    if (this.parkedRig) {
      this.disposeRig(this.parkedRig);
      this.parkedRig = null;
    }
    this.parkedPos = null;
    this.activeContract = null;
    this.save.parkedVehicle = null;
    this.save.activeContract = null;
    this.forceExitInteriorImmediate();
    this.syncContractBeacon();
    this.camYaw = this.save.playerYaw + Math.PI;
    this.syncActivePlayerRigVisibility();
    this.sound.unlock();
    this.phase = 'playing';
    this.modal = null;
    if (USE_OLD_WORLD) {
      this.showToast('Guwahati Open Roads', 'Drive smooth · G Garage · M GPS Map · P Photo Mode', 'info');
    } else {
      this.popStunts?.setSandboxVisible(false);
      this.save.onboardingDone = true;
      this.startQuickMission('tea_run');
      this.showToast(
        'First Run: Monsoon Tea Run',
        'Grab hot Assam chai at Cotton University & drop it gently at Kachari Ghat',
        'info',
      );
    }
    this.emitHud();
  }

  public continueGame(): void {
    this.save = loadSave();
    this.popStunts?.setSandboxVisible(Boolean(this.save.sandboxMode));
    const savedY = typeof this.save.playerY === 'number' && Number.isFinite(this.save.playerY) ? this.save.playerY : 0;
    const startH = USE_OLD_WORLD
      ? rideHeightAt(this.save.playerX, this.save.playerZ, savedY).y
      : getPanBazarGraph().sampleRideHeight(this.save.playerX, this.save.playerZ, savedY).y;
    this.phys = createVehiclePhysicsState(this.save.playerX, startH, this.save.playerZ, this.save.playerYaw);
    this.lastSafeRoadPoint = { x: this.save.playerX, y: Math.max(WATER_Y + 1.0, startH), z: this.save.playerZ, yaw: this.save.playerYaw };

    if (this.parkedRig) {
      this.disposeRig(this.parkedRig);
      this.parkedRig = null;
    }
    this.parkedPos = null;
    if (this.save.parkedVehicle && this.save.parkedVehicle.kind !== 'foot') {
      const pv = this.save.parkedVehicle;
      this.parkedPos = { ...pv };
      this.parkedRig = buildVehicleRig(pv.kind, this.atlas, this.getSavedColorHex(pv.kind), false);
      this.parkedRig.group.position.set(pv.x, pv.y, pv.z);
      this.parkedRig.group.rotation.y = pv.yaw;
      this.scene.add(this.parkedRig.group);
      this.registerCsmMaterials(this.parkedRig.group);
    }

    this.activeContract = this.save.activeContract ? { ...this.save.activeContract } : null;
    if (this.activeContract) {
      const isPick = this.activeContract.stage === 'to_pickup';
      this.setCustomWaypoint(
        isPick ? this.activeContract.pickupX : this.activeContract.dropX,
        isPick ? this.activeContract.pickupZ : this.activeContract.dropZ,
        isPick ? `Pickup: ${this.activeContract.pickupLabel}` : `Drop: ${this.activeContract.dropLabel}`,
      );
    }
    this.syncContractBeacon();

    this.camYaw = this.save.playerYaw + Math.PI;
    this.syncActivePlayerRigVisibility();
    this.sound.unlock();
    this.phase = 'playing';
    this.modal = null;
    this.emitHud();
  }

  public pauseGame(): void {
    if (this.phase !== 'playing') return;
    this.phase = 'paused';
    this.dragActive = false;
    this.keys.clear();
    this.saveStateNow();
    this.emitHud();
  }

  public resumeGame(): void {
    if (this.phase !== 'paused') return;
    this.phase = 'playing';
    this.sound.unlock();
    this.emitHud();
  }

  public setModal(m: ModalType): void {
    this.modal = m;
    this.keys.clear();
    this.dragActive = false;
    this.emitHud();
  }

  public switchVehicle(id: VehicleId): void {
    if (this.parkedRig) {
      this.disposeRig(this.parkedRig);
      this.parkedRig = null;
    }
    this.parkedPos = null;
    this.save.activeVehicle = id;
    this.turboAutoActive = false;
    this.vehicleFireSec = null;
    this.bumperDetached = false;
    this.doorDetached = false;
    this.phys.vx = 0;
    this.phys.vz = 0;
    this.phys.vy = 0;
    this.phys.pitch = 0;
    this.phys.roll = 0;
    this.syncActivePlayerRigVisibility();
    this.saveStateNow();
    this.modal = null;
    this.showToast(`Switched to ${VEHICLE_CATALOG[id].name}`, VEHICLE_CATALOG[id].assameseNote, 'info');
    this.emitHud();
  }

  public setVehicleColor(id: VehicleId, hex: string): void {
    this.save.vehicleColors = { ...(this.save.vehicleColors || {}), [id]: hex };
    const existing = this.vehicleRigs[id];
    if (existing) {
      this.disposeRig(existing);
      delete this.vehicleRigs[id];
    }
    if (this.parkedPos?.kind === id && this.parkedRig) {
      this.disposeRig(this.parkedRig);
      this.parkedRig = buildVehicleRig(id, this.atlas, this.getSavedColorHex(id), false);
      this.parkedRig.group.position.set(this.parkedPos.x, this.parkedPos.y, this.parkedPos.z);
      this.parkedRig.group.rotation.y = this.parkedPos.yaw;
      this.scene.add(this.parkedRig.group);
      this.registerCsmMaterials(this.parkedRig.group);
    }
    this.syncActivePlayerRigVisibility();
    this.saveStateNow();
    this.emitHud();
  }

  public setWeatherPreset(w: WeatherMode | 'auto'): void {
    this.weatherPreset = w;
    if (w !== 'auto') {
      this.activeWeather = w;
      this.save.weatherMode = w;
      this.saveStateNow();
    }
    this.emitHud();
  }

  public toggleGoldenMonsoon(): void {
    if (this.activeWeather === 'monsoon') {
      this.weatherPreset = 'golden';
      this.activeWeather = 'golden';
      this.timeOfDay = 16.92;
      this.save.weatherMode = 'golden';
      this.save.timePreset = 'sunset';
      this.showToast('Golden Hour Sunshine', 'Warm Brahmaputra light restored', 'info');
    } else {
      this.weatherPreset = 'monsoon';
      this.activeWeather = 'monsoon';
      this.save.weatherMode = 'monsoon';
      this.showToast('Assam Monsoon Rain', 'Wet reflective asphalt & heavy showers', 'info');
    }
    this.saveStateNow();
    this.emitHud();
  }

  public setTimePreset(t: TimePreset): void {
    this.save.timePreset = t;
    if (t === 'morning') this.timeOfDay = 7.4;
    else if (t === 'afternoon') this.timeOfDay = 14.5;
    else if (t === 'sunset') this.timeOfDay = 17.6;
    else if (t === 'night') this.timeOfDay = 21.8;
    this.saveStateNow();
    this.emitHud();
  }

  public toggleMute(): void {
    const next = !this.save.muted;
    this.save.muted = next;
    this.sound.setMuted(next);
    this.saveStateNow();
    this.emitHud();
  }

  public cycleCamera(): void {
    const next = cycleCameraMode(this.settings.cameraMode);
    this.updateEngineSettings({ cameraMode: next });
    this.showToast(`Camera: ${cameraModeLabel(next)}`, undefined, 'info');
  }

  public toggleMouseGyro(): void {
    const next = !this.settings.mouseGyro;
    this.hasLastGyroMouse = false;
    this.updateEngineSettings({ mouseGyro: next });
    this.showToast(
      `Mouse Gyro: ${next ? 'ON' : 'OFF'}`,
      next ? 'Move mouse to look around · Press Y to toggle' : 'Click & drag to move camera · Press Y to toggle',
      'info',
    );
  }

  public cycleRadio(): void {
    const order: GameSettings['radioStation'][] = ['off', 'folk', 'lofi', 'bihu', 'funk', 'rain'];
    const next = order[(order.indexOf(this.settings.radioStation) + 1) % order.length];
    this.updateEngineSettings({ radioStation: next });
    this.sound.setRadioStation(next);
    const meta = radioStationMeta(next);
    this.showToast(`Radio: ${meta.freq} · ${meta.program}`, undefined, 'info');
  }

  public toggleHazards(): void {
    this.hazardsOn = !this.hazardsOn;
    this.showToast(this.hazardsOn ? 'Hazard Lights ON' : 'Hazard Lights OFF', undefined, 'info');
    this.emitHud();
  }

  public toggleCruiseControl(): void {
    const vid = this.save.activeVehicle;
    if (vid === 'foot' || vid === 'cycle' || vid === 'hand_rickshaw') return;
    if (this.cruiseSpeedMs !== null) {
      this.cruiseSpeedMs = null;
      this.showToast('Cruise Control Disengaged', undefined, 'info');
      this.emitHud();
      return;
    }
    if (this.phys.speedForward < 5.5) {
      this.showToast('Reach 20+ km/h to lock Cruise Control', undefined, 'info');
      return;
    }
    this.cruiseSpeedMs = this.phys.speedForward;
    this.showToast(`Cruise Locked: ${Math.round(this.cruiseSpeedMs * 3.6)} km/h`, 'Press S / Space or K to cancel', 'info');
    this.emitHud();
  }

  public quickDispatchAction(): void {
    if (this.activeContract) {
      const tx = this.activeContract.stage === 'to_pickup' ? this.activeContract.pickupX : this.activeContract.dropX;
      const tz = this.activeContract.stage === 'to_pickup' ? this.activeContract.pickupZ : this.activeContract.dropZ;
      const d = Math.round(Math.hypot(tx - this.phys.x, tz - this.phys.z));
      this.showToast(
        `${this.activeContract.stage === 'to_pickup' ? 'Pickup' : 'Drop-off'}: ${
          this.activeContract.stage === 'to_pickup' ? this.activeContract.pickupLabel : this.activeContract.dropLabel
        }`,
        `${d}m away · Reward ₹${this.activeContract.rewardInr}`,
        'info',
      );
      return;
    }
    if (this.availableOffers.length === 0) {
      this.availableOffers = this.generateOffersForCurrentWorld(this.save.activeVehicle);
    }
    if (this.availableOffers[0]) {
      this.acceptContract(this.availableOffers[0].id);
    }
  }

  private generateOffersForCurrentWorld(vid: VehicleId): ContractOffer[] {
    if (!USE_OLD_WORLD && this.panBazarWorld) {
      const extraStops = [
        ...(this.panBazarMarkets?.spots.map((s) => ({ label: s.name, x: s.x, z: s.z })) ?? []),
        ...(this.cityInfra ? [{ label: 'ASTC Bus Terminal (Paltan Bazar)', x: this.cityInfra.busStandPos.x, z: this.cityInfra.busStandPos.z }] : []),
      ];
      return generatePanBazarOffers(this.panBazarWorld.graph, this.portalDefs, this.phys.x, this.phys.z, vid, extraStops);
    }
    return generateContractOffers(this.phys.x, this.phys.z, vid);
  }

  public acceptContract(offerId: string): void {
    const offer = this.availableOffers.find((o) => o.id === offerId) || this.availableOffers[0];
    if (!offer) return;
    this.activeContract = {
      ...offer,
      stage: 'to_pickup',
      startedAtSec: this.simTime,
      elapsedSec: 0,
      cleanBonusInr: Math.round(offer.rewardInr * 0.25),
    };
    this.setCustomWaypoint(offer.pickupX, offer.pickupZ, `Pickup: ${offer.pickupLabel}`);
    this.syncContractBeacon();
    this.modal = null;
    this.showToast(`Contract Accepted: ${offer.title}`, `Pick up ${offer.clientName} at ${offer.pickupLabel} (₹${offer.rewardInr})`, 'info');
    this.emitHud();
  }

  public cancelContract(): void {
    if (!this.activeContract) return;
    this.activeContract = null;
    this.contractRingMesh.visible = false;
    this.contractBeamMesh.visible = false;
    this.clearWaypoint();
    this.availableOffers = this.generateOffersForCurrentWorld(this.save.activeVehicle);
    this.showToast('Contract Cancelled', 'Fresh Guwahati fares ready on Dispatch', 'info');
    this.emitHud();
  }

  public refreshContractOffers(): void {
    this.availableOffers = this.generateOffersForCurrentWorld(this.save.activeVehicle);
    this.emitHud();
  }

  public triggerPitstop(): void {
    if (!this.pitstopNearby) return;
    if (this.pitstopNearby.kind === 'tea_garden') {
      this.assamTeaEstates?.markPlucked(this.pitstopNearby.id, this.simTime);
      this.save.moneyInr = (this.save.moneyInr ?? 450) + 65;
      this.save.damagePct = Math.max(0, (this.save.damagePct ?? 0) - 15);
      this.sound.playCoinReward();
      this.showToast('Fresh Assam Tea Plucked! (+₹65)', `${this.pitstopNearby.name} · Two leaves & a bud`, 'info');
      this.pitstopNearby = null;
      this.saveStateNow();
      this.emitHud();
      return;
    }
    const fuel = this.save.fuelPct ?? 100;
    const damage = this.save.damagePct ?? 0;
    const needsService = fuel < 99.5 || damage > 0.5;
    if (!needsService) {
      this.showToast('Already full & clean', 'No refuel or repair needed right now', 'info');
      this.emitHud();
      return;
    }
    const money = this.save.moneyInr ?? 450;
    const cost = money >= this.pitstopNearby.costInr ? this.pitstopNearby.costInr : 0;
    this.save.moneyInr = Math.max(0, money - cost);
    if (this.pitstopNearby.kind === 'gas_station') {
      this.save.fuelPct = 100;
      this.save.damagePct = 0;
      this.healthPct = 100;
      this.armorPct = 100;
      this.showToast(
        `${this.pitstopNearby.name}`,
        cost > 0 ? `Tank Full & Serviced (-₹${cost})` : 'Courtesy Emergency Fuel & Service!',
        'info',
      );
    } else {
      this.save.fuelPct = Math.min(100, fuel + 25);
      this.save.damagePct = Math.max(0, damage - 55);
      this.healthPct = Math.min(100, this.healthPct + 45);
      this.armorPct = Math.min(100, this.armorPct + 25);
      this.showToast(
        `Hot Assam Chai at ${this.pitstopNearby.name}`,
        cost > 0 ? `Refreshed & Patched Up (-₹${cost})` : 'Free Roadside Chai & Tune-up!',
        'info',
      );
    }
    this.sound.playRefuelChime();
    this.saveStateNow();
    this.emitHud();
  }

  public repairAndRefuelInGarage(): void {
    const fuel = this.save.fuelPct ?? 100;
    const damage = this.save.damagePct ?? 0;
    if (fuel >= 99.5 && damage <= 0.5) {
      this.showToast('Already full & undamaged', 'No charge — tank is full and body is clean', 'info');
      this.emitHud();
      return;
    }
    const money = this.save.moneyInr ?? 450;
    const cost = money >= 80 ? 80 : 0;
    this.save.moneyInr = Math.max(0, money - cost);
    this.save.fuelPct = 100;
    this.save.damagePct = 0;
    this.healthPct = 100;
    this.armorPct = 100;
    this.sound.playRefuelChime();
    this.trunkAnimSec = 2.0;
    this.doorAnimSec = 1.25;
    this.saveStateNow();
    this.showToast('Vehicle Restored & Tank Filled', cost > 0 ? `Garage Service (-₹${cost})` : 'Complimentary Garage Rescue', 'info');
    this.emitHud();
  }

  private syncContractBeacon(): void {
    if (!this.activeContract) {
      this.contractRingMesh.visible = false;
      this.contractBeamMesh.visible = false;
      return;
    }
    const isPick = this.activeContract.stage === 'to_pickup';
    const tx = isPick ? this.activeContract.pickupX : this.activeContract.dropX;
    const tz = isPick ? this.activeContract.pickupZ : this.activeContract.dropZ;
    const ty = snapRoadWaypointY(tx, tz);
    const col = isPick ? 0x38bdf8 : 0x2fd88d;
    (this.contractRingMesh.material as THREE.MeshBasicMaterial).color.setHex(col);
    (this.contractBeamMesh.material as THREE.MeshBasicMaterial).color.setHex(col);
    this.contractRingMesh.position.set(tx, ty + 0.25, tz);
    this.contractBeamMesh.position.set(tx, ty + 17, tz);
    this.contractRingMesh.visible = true;
    this.contractBeamMesh.visible = true;
  }

  public updateEngineSettings(patch: Partial<GameSettings>): void {
    const prevQuality = this.settings.graphicsQuality;
    this.settings = { ...this.settings, ...patch };
    persistSettings(this.settings);
    this.sound.setRadioStation(this.settings.radioStation);
    this.sound.setRadioVolume(this.settings.radioVolume);
    this.sound.setSfxVolume(this.settings.sfxVolume);

    if (patch.frameRateLimit) {
      this.nextFpsFrameAtMs = 0;
    }
    if (patch.graphicsQuality && patch.graphicsQuality !== prevQuality) {
      this.currentDpr = this.computeBaseDpr();
      this.renderer.setPixelRatio(this.currentDpr);
      this.configureShadowsAndCsm();
      this.applyTrafficQualityBudget();
      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      this.setupPostProcessing(w, h);
    }
    this.emitHud();
  }

  public togglePhotoMode(enable: boolean): void {
    this.photoMode = enable;
    if (enable) {
      this.photoYaw = this.camYaw;
      this.photoPitch = Math.max(0.1, this.camPitch);
      this.photoDist = this.save.activeVehicle === 'foot' ? 4.2 : 7.8;
      this.photoHideUi = false;
      this.keys.clear();
      if (!USE_OLD_WORLD && !this.activeInterior && this.panBazarCtrl) {
        const prev = this.save.sunriseGhatsSnapped ?? [];
        const ghat = this.panBazarCtrl.checkSunriseGhatSnap(this.phys.x, this.phys.z, prev);
        if (ghat) {
          const next = [...prev, ghat.id];
          this.save.sunriseGhatsSnapped = next;
          this.sound.playPassportStamp();
          if (next.length === 3) {
            this.addMoneyWithReceipt('Sunrise Riverfront Photo Challenge', 400);
            this.showToast('All 3 River Ghats Snapped! (+₹400)', 'Kachari, Sukreswar & Uzan Bazar', 'info');
          } else {
            this.saveStateNow();
            this.showToast(`Snapped ${ghat.name}! (${next.length}/3)`, 'Snap remaining river ghats in Photo Mode', 'info');
          }
        }
      }
    } else {
      this.camera.fov = 58;
      this.camera.updateProjectionMatrix();
      this.csm?.updateFrustums();
    }
    this.emitHud();
  }

  public washVehicle(): void {
    const cost = 35;
    if ((this.save.mudLevel ?? 0) < 0.05) {
      this.showToast('Vehicle Already Sparkling!', 'Drive through monsoon rain to get muddy', 'info');
      return;
    }
    this.save.mudLevel = 0;
    this.save.moneyInr = Math.max(0, (this.save.moneyInr ?? 450) - cost);
    this.save.receiptLog = appendReceipt(this.save.receiptLog, 'Wash & Shine Pitstop', -cost, this.formatClock(this.timeOfDay));
    this.sound.playRefuelChime();
    this.saveStateNow();
    this.showToast('Wash & Shine Complete (-₹35)', 'Monsoon mud cleared · Showroom finish!', 'info');
    this.emitHud();
  }

  public answerTrivia(plaqueId: string, optionIdx: number): void {
    const card = GUWAHATI_TRIVIA[plaqueId];
    if (!card) return;
    const prev = this.save.triviaAnswered ?? [];
    if (prev.includes(plaqueId)) return;
    this.save.triviaAnswered = [...prev, plaqueId];
    if (optionIdx === card.correctIdx) {
      this.addMoneyWithReceipt(`Trivia: ${plaqueId}`, card.bonusInr);
      this.sound.playCoinReward();
      this.showToast(`Correct! (+₹${card.bonusInr})`, card.question, 'info');
    } else {
      this.saveStateNow();
      this.showToast('Good try!', `Answer: ${card.options[card.correctIdx]}`, 'warn');
    }
    this.emitHud();
  }

  private addMoneyWithReceipt(label: string, amountInr: number): void {
    this.save.moneyInr = Math.max(0, (this.save.moneyInr ?? 450) + amountInr);
    this.save.receiptLog = appendReceipt(this.save.receiptLog, label, amountInr, this.formatClock(this.timeOfDay));
    this.evaluateTrophies();
    this.saveStateNow();
  }

  public buyGarageUpgrade(key: keyof GarageUpgrades): void {
    const item = GARAGE_UPGRADE_CATALOG.find((u) => u.key === key);
    if (!item) return;
    const upg = this.save.garageUpgrades ?? { gripTires: false, ledLamps: false, ecoEngine: false, hornPack: false };
    if (upg[key]) return;
    if ((this.save.moneyInr ?? 450) < item.costInr) {
      this.showToast('Not enough INR', `Need ₹${item.costInr} for ${item.label}`, 'warn');
      return;
    }
    this.save.garageUpgrades = { ...upg, [key]: true };
    this.addMoneyWithReceipt(`Upgrade: ${item.label}`, -item.costInr);
    this.sound.playCoinReward();
    this.showToast(`Installed ${item.label}!`, item.desc, 'info');
    this.emitHud();
  }

  public setEventPreset(preset: 'normal' | 'durga_puja' | 'book_fair'): void {
    this.save.eventPreset = preset;
    this.sound.playUiChime();
    this.saveStateNow();
    const label = preset === 'durga_puja' ? 'Durga Puja Pandal Active' : preset === 'book_fair' ? 'Weekend Book Fair Open' : 'Normal Pan Bazar Day';
    this.showToast(label, 'Explore Dighalipukhuri & Cotton University', 'info');
    this.emitHud();
  }

  public setGraphicsPreset(preset: 'low' | 'balanced' | 'high' | 'ultra'): void {
    this.save.graphicsPreset = preset;
    const ratio = preset === 'low' ? 0.75 : preset === 'balanced' ? 1.0 : preset === 'high' ? 1.35 : Math.min(2, window.devicePixelRatio || 1.5);
    this.currentDpr = ratio;
    this.renderer.setPixelRatio(ratio);
    this.composer?.setPixelRatio(ratio);
    this.sound.playUiChime();
    this.saveStateNow();
    this.emitHud();
  }

  public setColorblindMinimap(on: boolean): void {
    this.save.colorblindMinimap = on;
    this.sound.playUiChime();
    this.saveStateNow();
    this.emitHud();
  }

  public setTouchWheelMode(on: boolean): void {
    this.save.touchWheelMode = on;
    this.sound.playUiChime();
    this.saveStateNow();
    this.emitHud();
  }

  public setSandboxMode(on: boolean): void {
    this.save.sandboxMode = on;
    this.popStunts?.setSandboxVisible(on);
    if (!on) {
      this.stuntMode = false;
      this.turboAutoActive = false;
      this.aiming = false;
      this.fireHeld = false;
      this.weaponWheelOpen = false;
      this.activeWeapon = 'unarmed';
      this.wantedLevel = 0;
    }
    this.sound.playUiChime();
    this.saveStateNow();
    this.showToast(
      on ? 'Sandbox Chaos Mode ON' : 'Authentic Lahe Lahe Mode',
      on ? 'Stunt ramps, boost pads, turbo autos & weapons enabled' : 'Pure Guwahati driving, courier runs & city exploration',
      'info',
    );
    this.emitHud();
  }

  public startQuickMission(id: 'tea_run' | 'night_rush' | 'medical_drop' | 'slalom_test'): void {
    const m = QUICK_MISSIONS.find((q) => q.id === id);
    if (!m) return;
    const pickup = projectGpsToWorld(m.pickupLat, m.pickupLon);
    const drop = projectGpsToWorld(m.dropLat, m.dropLon);
    const distM = Math.max(180, Math.round(Math.hypot(drop.x - pickup.x, drop.z - pickup.z) * 1.2));
    this.activeContract = {
      id: `courier_${m.id}_${Date.now()}`,
      kind: m.id === 'tea_run' ? 'tea_express' : m.id === 'medical_drop' ? 'vip_transfer' : 'passenger_fare',
      title: m.label,
      clientName: m.fragile ? 'Fragile Delivery' : 'Express Parcel',
      pickupLabel: m.pickupLabel,
      pickupX: pickup.x,
      pickupZ: pickup.z,
      dropLabel: m.dropLabel,
      dropX: drop.x,
      dropZ: drop.z,
      distanceM: distM,
      rewardInr: m.rewardInr,
      recommendedCategory: 'cars',
      stage: 'to_pickup',
      startedAtSec: this.simTime,
      elapsedSec: 0,
      cleanBonusInr: Math.round(m.rewardInr * 0.25),
      isCourierRun: true,
      fragile: m.fragile,
      integrityPct: 100,
      timeLimitSec: m.timeLimitSec,
    };
    this.setCustomWaypoint(pickup.x, pickup.z, `Pickup: ${m.pickupLabel}`);
    this.syncContractBeacon();
    this.modal = null;
    this.sound.playUiChime();
    this.showToast(
      `Started: ${m.label}`,
      `Drive to ${m.pickupLabel} (${m.timeLimitSec}s · ${m.fragile ? 'Fragile!' : 'Express'})`,
      'info',
    );
    this.saveStateNow();
    this.emitHud();
  }

  private evaluateTrophies(): void {
    const t = new Set(this.save.unlockedTrophies ?? []);
    const vis = this.save.visitedSpots ?? [];
    if (['mk_book_land', 'mk_binimoy_books', 'mk_books_den', 'mk_modern_book_depot'].every((id) => vis.includes(id))) t.add('bookworm');
    if (['mk_cotton_chaat', 'mk_makhan_bhog', 'lm_shaikh_brothers', 'lm_bibliophilia'].every((id) => vis.includes(id))) t.add('foodie');
    if ((this.save.gamusaCollected?.length ?? 0) >= 5) t.add('gamusa_hunter');
    if ((this.save.sunriseGhatsSnapped?.length ?? 0) >= 3) t.add('ghat_artist');
    if ((this.save.receiptLog ?? []).some((r) => r.label.includes('Rail Crossing'))) t.add('rail_respecter');
    if (this.save.bestSprintSec !== null && this.save.bestSprintSec !== undefined) t.add('sprinter');
    this.save.unlockedTrophies = [...t];
  }

  public setPhotoOptions(patch: { fov?: number; filter?: PhotoFilterPreset; hideUi?: boolean }): void {
    if (typeof patch.fov === 'number') this.photoFov = Math.max(28, Math.min(92, patch.fov));
    if (patch.filter !== undefined) this.photoFilter = patch.filter;
    if (typeof patch.hideUi === 'boolean') this.photoHideUi = patch.hideUi;
    this.emitHud();
  }

  public capturePhotoDataUrl(): string {
    // Render one fresh frame cleanly right before grabbing buffer
    this.renderCurrentFrame();
    const srcCanvas = this.renderer.domElement;
    if (this.photoFilter === 'none') {
      return srcCanvas.toDataURL('image/png');
    }
    const filterCss =
      this.photoFilter === 'assam_gold'
        ? 'contrast(1.06) saturate(1.22) sepia(0.22)'
        : this.photoFilter === 'monsoon_noir'
          ? 'contrast(1.18) saturate(0.58) brightness(0.94)'
          : this.photoFilter === 'warm_sunset'
            ? 'contrast(1.08) saturate(1.28) hue-rotate(-8deg)'
            : this.photoFilter === 'vhs'
              ? 'contrast(1.24) saturate(1.38) sepia(0.18) hue-rotate(-6deg)'
              : this.photoFilter === 'pop_art'
                ? 'contrast(1.42) saturate(1.92) brightness(1.06)'
                : 'contrast(1.08) saturate(1.1) brightness(1.04)';
    const out = document.createElement('canvas');
    out.width = srcCanvas.width;
    out.height = srcCanvas.height;
    const ctx = out.getContext('2d');
    if (!ctx) return srcCanvas.toDataURL('image/png');
    ctx.filter = filterCss;
    ctx.drawImage(srcCanvas, 0, 0);
    return out.toDataURL('image/png');
  }

  public setCustomWaypoint(x: number, z: number, label = 'Pinned Destination'): void {
    this.customWaypoint = { x, z, label };
    const raw = USE_OLD_WORLD
      ? findRoadRoute(this.phys.x, this.phys.z, x, z)
      : getPanBazarGraph().findRoute(this.phys.x, this.phys.z, x, z);
    this.routePoints = raw;
    if (raw.length >= 2) {
      const vecs = raw.map((p) => new THREE.Vector3(p.x, p.y + 0.35, p.z));
      this.routeLine.geometry.dispose();
      this.routeLine.geometry = new THREE.BufferGeometry().setFromPoints(vecs);
      this.routeLine.visible = true;
    }
    const wy = USE_OLD_WORLD
      ? groundHeightAt(x, z)
      : getPanBazarGraph().sampleRideHeight(x, z, 0).y;
    this.waypointBeacon.position.set(x, wy + 21, z);
    this.waypointBeacon.visible = true;
    this.emitHud();
  }

  public clearWaypoint(): void {
    this.customWaypoint = null;
    this.routePoints = [];
    this.routeLine.visible = false;
    this.waypointBeacon.visible = false;
    this.emitHud();
  }

  public setTouchControls(throttle: number, steer: number, handbrake: boolean): void {
    this.touchThrottle = throttle;
    this.touchSteer = steer;
    this.touchHandbrake = handbrake;
  }

  public triggerTouchAction(action: 'horn' | 'headlights' | 'exit'): void {
    this.sound.unlock();
    if (action === 'horn') {
      this.sound.playHorn(this.save.activeVehicle);
      this.alertNearbyTraffic();
    } else if (action === 'headlights') {
      this.headlightsOn = !this.headlightsOn;
      this.headlightsManualOverride = true;
      this.emitHud();
    } else if (action === 'exit') {
      this.toggleEnterExitVehicle();
    }
  }

  public triggerJump(): void {
    if (this.save.activeVehicle === 'foot') {
      this.jumpQueued = true;
    }
  }

  public unstuckToNearestRoad(): void {
    let targetX = this.phys.x;
    let targetY = this.phys.y;
    let targetZ = this.phys.z;
    let targetYaw = this.phys.yaw;
    let found = false;

    if (USE_OLD_WORLD) {
      const nearest = closestGroundRoad(this.phys.x, this.phys.z, true);
      const pt = nearest.point;
      if (pt) {
        targetX = pt.x;
        targetY = pt.y + 0.12;
        targetZ = pt.z;
        targetYaw = Math.atan2(pt.tx, pt.tz);
        found = true;
      }
    } else {
      const graph = getPanBazarGraph();
      let bestDistSq = Infinity;
      for (const sp of graph.spans) {
        if (sp.walkOnly) continue;
        const pts = sp.trimmedPoints.length >= 2 ? sp.trimmedPoints : sp.points;
        for (let i = 0; i < pts.length - 1; i++) {
          const a = pts[i];
          const b = pts[i + 1];
          const abx = b.x - a.x;
          const abz = b.z - a.z;
          const lenSq = abx * abx + abz * abz;
          if (lenSq < 1e-4) continue;
          const t = Math.max(0, Math.min(1, ((this.phys.x - a.x) * abx + (this.phys.z - a.z) * abz) / lenSq));
          const px = a.x + abx * t;
          const pz = a.z + abz * t;
          const dSq = (this.phys.x - px) * (this.phys.x - px) + (this.phys.z - pz) * (this.phys.z - pz);
          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            targetX = px;
            targetY = a.y + (b.y - a.y) * t + 0.12;
            targetZ = pz;
            targetYaw = Math.atan2(abx, abz);
            found = true;
          }
        }
      }
      if (!found) {
        targetX = graph.spawn.x;
        targetY = graph.spawn.y + 0.12;
        targetZ = graph.spawn.z;
        targetYaw = graph.spawn.yaw;
        found = true;
      }
    }

    if (!found) return;
    this.phys = createVehiclePhysicsState(targetX, targetY, targetZ, targetYaw);
    this.camYaw = targetYaw + Math.PI;
    this.phase = 'playing';
    this.modal = null;
    this.saveStateNow();
    this.showToast('Relocated to Nearest Road', undefined, 'info');
    this.emitHud();
  }

  public resetProgress(): void {
    this.clearWaypoint();
    this.startNewGame();
  }

  private showToast(text: string, sub?: string, tone: 'info' | 'warn' = 'info'): void {
    this.toastState = { id: this.toastSeq++, text, sub, tone };
    this.toastUntil = this.simTime + 3.8;
  }

  public activateNearbyPortal(): void {
    if (!this.nearbyPortal || this.portalTransition) return;
    this.portalTransition = {
      phase: 'fade_out',
      target: this.nearbyPortal.action === 'enter' ? this.nearbyPortal.id : 'exit',
      elapsed: 0,
    };
    this.keys.clear();
    this.emitHud();
  }

  public enterLandmarkDirect(id: LandmarkId): void {
    if (this.portalTransition) return;
    this.portalTransition = { phase: 'fade_out', target: id, elapsed: 0 };
    this.modal = null;
    this.keys.clear();
    this.emitHud();
  }

  public exitLandmarkNow(): void {
    if (!this.activeInterior || this.portalTransition) return;
    this.portalTransition = { phase: 'fade_out', target: 'exit', elapsed: 0 };
    this.modal = null;
    this.keys.clear();
    this.emitHud();
  }

  private forceExitInteriorImmediate(): void {
    if (!this.activeInterior) return;
    this.scene.remove(this.activeInterior.group);
    this.activeInterior.dispose();
    this.activeInterior = null;
    setInteriorSurfaceOverride(null);
    if (this.panBazarWorld) this.panBazarWorld.root.visible = true;
    if (this.portalGroup) this.portalGroup.visible = true;
    this.staticObbs = [...this.exteriorObbs];
    this.staticObbGrid.insertAll(this.staticObbs);
    this.exteriorReturnState = null;
    this.portalReturnStack = [];
    this.portalFadeAlpha = 0;
    this.portalTransition = null;
    this.nearbyPortal = null;
    for (const sp of this.sparks) {
      sp.life = 0;
      sp.mesh.visible = false;
    }
    this.syncActivePlayerRigVisibility();
  }

  private performPortalSwap(target: LandmarkId | 'exit'): void {
    if (target === 'exit') {
      if (!this.activeInterior) return;
      this.scene.remove(this.activeInterior.group);
      this.activeInterior.dispose();
      this.activeInterior = null;

      // If entered via a sub-portal (e.g. Dighalipukhuri Park pier -> Boat World), step back onto the pier!
      const parentRet = this.portalReturnStack.pop();
      if (parentRet) {
        const parentInterior = buildLandmarkInterior(parentRet.interiorId);
        this.activeInterior = parentInterior;
        this.scene.add(parentInterior.group);
        setInteriorSurfaceOverride(parentInterior.groundY);
        this.refreshInteriorColliders();
        this.save.activeVehicle = 'foot';
        this.phys = createVehiclePhysicsState(parentRet.x, parentRet.y, parentRet.z, parentRet.yaw);
        this.camYaw = parentRet.camYaw;
        this.lastInteriorZoneId = null;
        this.nearbyInteract = null;
        this.activePlaque = null;
        this.boatingTour.active = false;
        this.syncActivePlayerRigVisibility();
        const pDef = this.portalDefs.find((d) => d.id === parentRet.interiorId);
        this.showToast(`Returned to ${pDef?.name || 'Park'}`, 'Stepped back onto the boating pier', 'info');
        return;
      }

      setInteriorSurfaceOverride(null);

      if (this.panBazarWorld) this.panBazarWorld.root.visible = true;
      if (this.portalGroup) this.portalGroup.visible = true;
      if (this.parkedRig) this.parkedRig.group.visible = true;

      this.staticObbs = [...this.exteriorObbs];
      this.staticObbGrid.insertAll(this.staticObbs);

      if (this.exteriorReturnState) {
        const ret = this.exteriorReturnState;
        this.save.activeVehicle = ret.vehicle;
        this.phys.x = ret.x;
        this.phys.y = ret.y;
        this.phys.z = ret.z;
        this.phys.yaw = ret.yaw;
        this.phys.vx = 0;
        this.phys.vy = 0;
        this.phys.vz = 0;
        this.camYaw = ret.camYaw;
        this.exteriorReturnState = null;
      }
      this.lastInteriorZoneId = null;
      this.nearbyInteract = null;
      this.activePlaque = null;
      this.boatingTour.active = false;
      this.syncActivePlayerRigVisibility();
      this.showToast('Back in Pan Bazar', 'Returned to your entrance gate', 'info');
      return;
    }

    // Save exterior return point ONLY when stepping from Pan Bazar into an interior
    if (!this.activeInterior) {
      this.exteriorReturnState = {
        x: this.phys.x,
        y: this.phys.y,
        z: this.phys.z,
        yaw: this.phys.yaw,
        vehicle: this.save.activeVehicle,
        camYaw: this.camYaw,
      };
      this.portalReturnStack = [];
    } else {
      // Save parent interior pier state when jumping from park pier into the separate Boat Water World
      this.portalReturnStack.push({
        interiorId: this.activeInterior.id,
        x: this.activeInterior.id === 'digholi_pukhuri' ? 0 : this.phys.x,
        y: this.phys.y,
        z: this.activeInterior.id === 'digholi_pukhuri' ? 44.0 : this.phys.z,
        yaw: 0,
        camYaw: this.camYaw,
      });
      this.scene.remove(this.activeInterior.group);
      this.activeInterior.dispose();
      this.activeInterior = null;
    }

    // Hide Pan Bazar exterior world & load the self-contained GTA landmark interior
    if (this.panBazarWorld) this.panBazarWorld.root.visible = false;
    if (this.portalGroup) this.portalGroup.visible = false;
    if (this.parkedRig) this.parkedRig.group.visible = false;

    const interior = buildLandmarkInterior(target);
    this.activeInterior = interior;
    this.scene.add(interior.group);
    setInteriorSurfaceOverride(interior.groundY);

    this.refreshInteriorColliders();

    this.save.activeVehicle = 'foot';
    this.phys = createVehiclePhysicsState(interior.spawn.x, interior.spawn.y, interior.spawn.z, interior.spawn.yaw);
    this.camYaw = interior.spawn.yaw + Math.PI;
    this.lastInteriorZoneId = null;
    this.nearbyInteract = null;
    this.activePlaque = null;
    this.boatingTour.active = false;
    this.boatingTour.completed = false;
    if (target === 'brahmaputra_ferry') this.boatStyle = 'iwt_ferry';
    else if (target === 'digholi_boating') this.boatStyle = 'swan_pedalo';
    this.syncBoatStyleMesh();
    this.syncBoatingCheckpoints();
    for (const sp of this.sparks) {
      sp.life = 0;
      sp.mesh.visible = false;
    }
    this.syncActivePlayerRigVisibility();
    const def = this.portalDefs.find((d) => d.id === target);
    this.showToast(
      def ? def.name : 'Landmark Loaded',
      target === 'brahmaputra_ferry'
        ? 'WASD steer · V switch Ferry/Speedboat · Start Umananda Ferry Run!'
        : this.isWaterWorld(target)
          ? 'WASD steer · V switch Swan/Duck Pedalo · Start 150s Lake Tour!'
          : (def ? def.subtitle : 'Press E at exit gate to leave'),
      'info',
    );
  }

  private saveStateNow(): void {
    // Save exterior position if currently inside a landmark interior so reloads stay on valid roads
    const savePos = this.activeInterior && this.exteriorReturnState ? this.exteriorReturnState : this.phys;
    this.save.playerX = Math.round(savePos.x * 10) / 10;
    this.save.playerY = Math.round(savePos.y * 100) / 100;
    this.save.playerZ = Math.round(savePos.z * 10) / 10;
    this.save.playerYaw = Math.round(savePos.yaw * 100) / 100;
    this.save.parkedVehicle = this.parkedPos ? { ...this.parkedPos } : null;
    this.save.activeContract = this.activeContract ? { ...this.activeContract } : null;
    persistSave(this.save);
  }

  private loop = (nowMs: number) => {
    this.animId = requestAnimationFrame(this.loop);
    if (this.renderInFlight) return;
    if (this.isSoftwareGl && nowMs < this.nextDrawAtMs) return;

    const targetFps = FRAME_RATE_FPS[this.settings.frameRateLimit] ?? 60;
    const minIntervalMs = 1000 / targetFps;
    // Small 1.5ms tolerance prevents 60Hz vsync jitter from skipping every other frame at Mid (60 FPS).
    if (nowMs + 1.5 < this.nextFpsFrameAtMs) return;
    this.nextFpsFrameAtMs = nowMs + minIntervalMs;

    const rawDt = Math.min(0.05, Math.max(0.001, (nowMs - this.lastFrameMs) / 1000));
    this.lastFrameMs = nowMs;

    // Dynamic resolution scaling (EWMA frame timing relative to selected FPS cap budget)
    this.avgFrameMs = this.avgFrameMs * 0.9 + rawDt * 1000 * 0.1;
    if (!this.isSoftwareGl && this.settings.dynamicResScale && this.simTime > this.resAdjustCooldown) {
      const baseDpr = this.computeBaseDpr();
      if (this.avgFrameMs > minIntervalMs * 1.45 && this.currentDpr > baseDpr * 0.72) {
        this.currentDpr = Math.max(0.75, Math.round((this.currentDpr - 0.15) * 20) / 20);
        this.renderer.setPixelRatio(this.currentDpr);
        this.composer?.setPixelRatio(this.currentDpr);
        this.resAdjustCooldown = this.simTime + 2.5;
      } else if (this.avgFrameMs < minIntervalMs * 0.92 && this.currentDpr < baseDpr) {
        this.currentDpr = Math.min(baseDpr, Math.round((this.currentDpr + 0.1) * 20) / 20);
        this.renderer.setPixelRatio(this.currentDpr);
        this.composer?.setPixelRatio(this.currentDpr);
        this.resAdjustCooldown = this.simTime + 3.0;
      }
    }

    if (this.phase === 'playing' && !this.modal) {
      if (!this.photoMode) {
        const timeScale = this.weaponWheelOpen ? 0.24 : this.autoSlowMoSec > 0 ? 0.48 : 1.0;
        const simDt = rawDt * timeScale;
        this.simTime += simDt;
        if (this.fireCooldown > 0) this.fireCooldown = Math.max(0, this.fireCooldown - rawDt);
        if (this.meleeResetTimer > 0) {
          this.meleeResetTimer -= rawDt;
          if (this.meleeResetTimer <= 0) this.meleeComboIdx = 0;
        }
        if (this.hitMarkerAlpha > 0) this.hitMarkerAlpha = Math.max(0, this.hitMarkerAlpha - rawDt * 4.0);
        this.reticleSpread = THREE.MathUtils.damp(this.reticleSpread, this.aiming ? 0.8 : 1.0, 7.5, rawDt);
        if (this.fireHeld && this.activeWeapon === 'rifle' && !this.weaponWheelOpen && this.fireCooldown <= 0) {
          this.triggerWeaponFire();
        }
        if (this.heldWeaponId !== this.activeWeapon) this.syncHeldWeaponMesh();
        this.updateAtmosphere(simDt);
        if (USE_OLD_WORLD) this.updateSignals(simDt);
        else if (!this.activeInterior) {
          this.panBazarPitstops?.update(this.simTime);
          this.assamTeaEstates?.update(this.simTime);
          this.guwahatiLandmarks?.update(this.simTime);
          this.panBazarMarkets?.update(this.simTime);
          this.railNetwork?.update(this.simTime);
          this.panBazarAtmosphere?.update(this.simTime, this.timeOfDay, this.rainIntensity);
          this.landmarksPlus?.update(this.simTime, this.timeOfDay, this.rainIntensity);
          this.seamlessInteriors?.update(simDt, this.simTime);
          this.destruction?.update(simDt);
          this.monsoon?.update(simDt, this.simTime, this.rainIntensity, this.phys.x, this.phys.z, this.phys.y);
          this.combatFx?.update(
            simDt,
            (ex, ey, ez, rad) => {
              this.sound.playGrenadeBoom();
              this.camShake = Math.max(this.camShake, 0.85);
              this.panBazarLiving?.damagePedsAt(ex, ey, ez, rad, 160, 18);
              this.seamlessInteriors?.damageBreakablesAt(ex, ey, ez, rad * 0.7, (k) =>
                k === 'bottle' ? this.sound.playGlassShatter() : this.sound.playMetalCrash(0.75),
              );
              this.destruction?.explodeAt(ex, ez, rad, (k) =>
                k === 'hydrant' ? this.sound.playHydrantGush() : this.sound.playMetalCrash(0.85),
              );
              this.wantedLevel = Math.min(5, this.wantedLevel + 2);
              this.wantedCoolTimer = 24;
            },
            () => this.sound.playShellClink(),
            (qx, qz, qy) => getPanBazarGraph().sampleRideHeight(qx, qz, qy).y,
          );
          this.seamlessPrompt = this.seamlessInteriors?.getNearestPrompt(this.phys.x, this.phys.y, this.phys.z) ?? null;

          // Collect dropped glowing cash pickups
          const cashPicked = this.panBazarLiving?.collectCash(this.phys.x, this.phys.z, 2.8) ?? 0;
          if (cashPicked > 0) {
            this.save.moneyInr = (this.save.moneyInr ?? 450) + cashPicked;
            this.sound.playCoinReward();
            this.showToast(`+₹${cashPicked} Cash`, 'Picked up dropped cash', 'info');
          }

          // Vehicle vs destructible props, pedestrians & monsoon flood physics
          if (this.save.activeVehicle !== 'foot') {
            if (Math.abs(this.phys.speedTotal) > 0.2) {
              this.destruction?.checkVehicleCollisions(
                this.phys.x,
                this.phys.y,
                this.phys.z,
                this.phys.vx,
                this.phys.vz,
                1.65,
                (kind) => {
                  this.camShake = Math.max(this.camShake, kind === 'cone' ? 0.16 : 0.42);
                  if (kind === 'hydrant') this.sound.playHydrantGush();
                  else this.sound.playMetalCrash(kind === 'stall' ? 0.9 : 0.7);
                },
              );
              const pedHits = this.panBazarLiving?.checkVehiclePedHits(
                this.phys.x,
                this.phys.y,
                this.phys.z,
                this.phys.vx,
                this.phys.vz,
                1.55,
              ) ?? 0;
              if (pedHits > 0) {
                this.sound.playBump(0.85);
                this.sound.playPanicScream();
                this.camShake = Math.max(this.camShake, 0.35);
                this.wantedLevel = Math.min(5, this.wantedLevel + 1);
                this.wantedCoolTimer = 20;
              }
            }
            const floodDepth = this.monsoon?.sampleFloodDepth(this.phys.x, this.phys.z, this.rainIntensity) ?? 0;
            if (floodDepth > 0.18 && Math.abs(this.phys.speedTotal) > 3.2) {
              this.phys.vx *= 1 - floodDepth * 0.015;
              this.phys.vz *= 1 - floodDepth * 0.015;
              this.phys.slipRatio = Math.max(this.phys.slipRatio, floodDepth * 0.62);
              this.monsoon?.spawnWheelSpray(this.phys.x, this.phys.y, this.phys.z, this.phys.yaw, this.phys.speedTotal);
            }
            // Progressive vehicle damage smoke, fire countdown & explosion
            const curDmg = this.save.damagePct ?? 0;
            if (curDmg > 42 && !this.bumperDetached) {
              this.bumperDetached = true;
              this.destruction?.spawnCarDebris(this.phys.x, this.phys.y, this.phys.z, 0x334155, 'bumper');
              this.sound.playMetalCrash(0.9);
            }
            if (curDmg > 68 && !this.doorDetached) {
              this.doorDetached = true;
              this.destruction?.spawnCarDebris(this.phys.x, this.phys.y, this.phys.z, 0xb91c1c, 'door');
              this.sound.playGlassShatter();
            }
            this.smokeTick -= rawDt;
            if (curDmg > 45 && this.smokeTick <= 0) {
              this.smokeTick = curDmg > 85 ? 0.07 : 0.14;
              this.destruction?.spawnEngineSmoke(this.phys.x, this.phys.y, this.phys.z, curDmg >= 88);
            }
            if (curDmg >= 88) {
              if (this.vehicleFireSec === null) this.vehicleFireSec = 4.5;
              this.vehicleFireSec -= rawDt;
              if (this.vehicleFireSec <= 0) {
                const ex = this.phys.x;
                const ey = this.phys.y;
                const ez = this.phys.z;
                this.combatFx?.spawnExplosionFx(ex, ey, ez, 11.5);
                this.destruction?.explodeAt(ex, ez, 11.5, () => undefined);
                this.panBazarLiving?.damagePedsAt(ex, ey, ez, 12, 180, 20);
                this.sound.playGrenadeBoom();
                this.camShake = 1.05;
                this.save.damagePct = 0;
                this.vehicleFireSec = null;
                this.bumperDetached = false;
                this.doorDetached = false;
                this.save.activeVehicle = 'foot';
                this.turboAutoActive = false;
                this.phys.x += 3.2;
                this.phys.y = getPanBazarGraph().sampleRideHeight(this.phys.x, this.phys.z, this.phys.y).y;
                this.phys.vx = 0;
                this.phys.vz = 0;
                this.phys.vy = 0;
                this.syncActivePlayerRigVisibility();
                this.saveStateNow();
                this.showToast('VEHICLE EXPLODED!', 'Escaped on foot — find another ride', 'warn');
              }
            } else {
              this.vehicleFireSec = null;
            }
          } else {
            this.vehicleFireSec = null;
          }
          // Pop-art neon signs, stunt ramps, boost pads, turbo auto & rainbow trails
          if (this.doorAnimSec > 0) this.doorAnimSec = Math.max(0, this.doorAnimSec - rawDt);
          if (this.trunkAnimSec > 0) this.trunkAnimSec = Math.max(0, this.trunkAnimSec - rawDt);
          if (this.chaiBuffSec > 0) this.chaiBuffSec = Math.max(0, this.chaiBuffSec - rawDt);
          if (this.chillAuraSec > 0) {
            this.chillAuraSec = Math.max(0, this.chillAuraSec - rawDt);
            this.wantedLevel = 0;
          }
          if (this.autoSlowMoSec > 0) this.autoSlowMoSec = Math.max(0, this.autoSlowMoSec - rawDt);
          if (this.comicPopup && this.simTime > this.comicPopupUntil) this.comicPopup = null;

          this.popStunts?.update(simDt, this.simTime, this.timeOfDay);
          this.urbanInfill?.update(this.timeOfDay);
          if (this.save.activeVehicle !== 'foot') {
            const rampY = this.popStunts?.sampleRampHeight(this.phys.x, this.phys.z);
            if (rampY !== null && rampY !== undefined && this.phys.y < rampY + 0.35 && Math.abs(this.phys.speedTotal) > 8) {
              this.phys.y = rampY;
              this.phys.vy = Math.max(this.phys.vy, 7.2 + Math.min(8, Math.abs(this.phys.speedTotal) * 0.25));
              if (this.simTime - this.lastAirPopupAt > 2.2) {
                this.lastAirPopupAt = this.simTime;
                this.spawnComicPopup('AIR TIME!', '#22d3ee');
                this.autoSlowMoSec = 0.65;
              }
            }
            const pad = this.popStunts?.checkBoostPad(this.phys.x, this.phys.z);
            if (pad) {
              this.phys.vx += pad.dirX * 16 * simDt;
              this.phys.vz += pad.dirZ * 16 * simDt;
              this.popStunts?.spawnNitroFlame(this.phys.x, this.phys.y, this.phys.z, this.phys.yaw);
              if (this.simTime - this.lastAirPopupAt > 1.8) {
                this.lastAirPopupAt = this.simTime;
                this.spawnComicPopup('BOOST!', '#f43f5e');
              }
            }
            const nitroHeld = (this.stuntMode || this.turboAutoActive) && (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.keys.has('Space'));
            if (nitroHeld) {
              this.phys.vx += Math.sin(this.phys.yaw) * 26 * rawDt;
              this.phys.vz += Math.cos(this.phys.yaw) * 26 * rawDt;
              this.popStunts?.spawnNitroFlame(this.phys.x, this.phys.y, this.phys.z, this.phys.yaw);
            }
            if (this.phys.slipRatio > 0.38 && Math.abs(this.phys.speedTotal) > 7) {
              this.popStunts?.spawnDriftSmoke(this.phys.x, this.phys.y, this.phys.z, this.phys.yaw, this.stuntMode || this.turboAutoActive);
              if (this.simTime - this.lastDriftPopupAt > 2.6) {
                this.lastDriftPopupAt = this.simTime;
                this.spawnComicPopup('SKRRRT!', '#facc15');
              }
            }
          }
          this.panBazarCtrl?.update({
            dt: rawDt,
            simTime: this.simTime,
            timeOfDay: this.timeOfDay,
            rainIntensity: this.rainIntensity,
            playerX: this.phys.x,
            playerY: this.phys.y,
            playerZ: this.phys.z,
            playerYaw: this.phys.yaw,
            playerSpeed: this.phys.speedTotal,
            onRoad: this.cachedRideSample.onRoad,
            collectedGamusa: this.save.gamusaCollected ?? [],
            drifting: this.phys.slipRatio > 0.42 && this.phys.speedTotal > 6,
            hazardsOn: this.hazardsOn,
            eventPreset: this.save.eventPreset ?? 'normal',
            nearestTrainDist: this.railNetwork ? this.railNetwork.getNearestTrainDist(this.phys.x, this.phys.z) : 999,
            onThunder: () => this.sound.playThunder(),
            onSpeedBreaker: () => this.sound.playSpeedBreakerThump(),
            onTempleShankh: () => this.sound.playTempleShankh(),
            onChaiCue: () => this.sound.playChaiKettleCue(),
            onTrackClack: () => this.sound.playTrackClicketyClack(),
            onSteamerHorn: () => this.sound.playSteamerHorn(),
            onFrogChorus: () => this.sound.playFrogChorus(),
          });
        }
        this.updatePlayer(rawDt);
        // Subtle spatial railway crossing bell & distant train horn cues
        if (!USE_OLD_WORLD && !this.activeInterior && this.railNetwork) {
          const dCross = this.railNetwork.getNearestClosedCrossingDist(this.phys.x, this.phys.z);
          if (dCross < 68 && this.simTime - this.lastRailBellAt > 1.25) {
            this.lastRailBellAt = this.simTime;
            this.sound.playCrossingBell(Math.max(0.2, 1 - dCross / 75));
          }
          const dTrain = this.railNetwork.getNearestTrainDist(this.phys.x, this.phys.z);
          if (dTrain < 115 && this.simTime - this.lastTrainHornAt > 14.0) {
            this.lastTrainHornAt = this.simTime;
            this.sound.playTrainHorn(Math.max(0.22, 1 - dTrain / 125));
          }
        }
        const closedCrossings = this.railNetwork
          ? this.railNetwork.crossings.filter((c) => c.closed).map((c) => ({ x: c.x, z: c.z }))
          : undefined;
        if (USE_OLD_WORLD) this.updateTraffic(rawDt);
        else if (!this.activeInterior && this.panBazarLiving) {
          const aiHeadlights = this.headlightsOn || this.timeOfDay >= 17.2 || this.timeOfDay < 6.0 || this.rainIntensity > 0.45;
          this.panBazarLiving.update(
            simDt,
            this.simTime,
            this.phys.x,
            this.phys.y,
            this.phys.z,
            this.save.activeVehicle,
            aiHeadlights,
            this.rainIntensity,
            this.panBazarPitstops?.signals,
            closedCrossings,
            this.phys.speedTotal,
            (kind) => {
              if (this.simTime - this.lastTrafficHonkAt > 2.2) {
                this.lastTrafficHonkAt = this.simTime;
                if (kind === 'bus') this.sound.playBusAirHorn();
                else this.sound.playHorn(kind === 'van' ? 'car_suv' : kind);
              }
            },
            this.timeOfDay,
          );
        }
        this.updateParticles(rawDt);
      } else {
        // Gentle ambient water shimmer in photo mode while pausing motion
        this.riverUniforms.uTime.value += rawDt * 0.25;
      }
      this.updateCamera(rawDt);
    } else if (this.phase === 'title') {
      this.simTime += rawDt;
      this.updateAtmosphere(rawDt);
      if (!USE_OLD_WORLD) {
        this.panBazarPitstops?.update(this.simTime);
        this.assamTeaEstates?.update(this.simTime);
        this.guwahatiLandmarks?.update(this.simTime);
        this.panBazarMarkets?.update(this.simTime);
        this.railNetwork?.update(this.simTime);
        this.panBazarAtmosphere?.update(this.simTime, this.timeOfDay, this.rainIntensity);
        this.landmarksPlus?.update(this.simTime, this.timeOfDay, this.rainIntensity);
      }
      if (!USE_OLD_WORLD && this.panBazarLiving) {
        const closedCrossings = this.railNetwork
          ? this.railNetwork.crossings.filter((c) => c.closed).map((c) => ({ x: c.x, z: c.z }))
          : undefined;
        this.panBazarLiving.update(
          rawDt * 0.7,
          this.simTime,
          this.phys.x,
          this.phys.y,
          this.phys.z,
          this.save.activeVehicle,
          this.headlightsOn,
          this.rainIntensity,
          this.panBazarPitstops?.signals,
          closedCrossings,
        );
      }
      if (USE_OLD_WORLD) {
        this.updateTraffic(rawDt * 0.6);
        // Orbit smoothly over Saraighat Bridge / Central Guwahati on title screen
        const a = this.simTime * 0.08;
        this.camera.position.set(Math.cos(a) * 145, 58, Math.sin(a) * 145 - 90);
        this.camera.lookAt(0, 8, -110);
      } else {
        const sp = getPanBazarGraph().spawn;
        const a = this.simTime * 0.09;
        this.camera.position.set(sp.x + Math.cos(a) * 95, 52, sp.z + Math.sin(a) * 95);
        this.camera.lookAt(sp.x, 1.5, sp.z);
      }
    }

    if (this.toastState && this.simTime > this.toastUntil) {
      this.toastState = null;
    }
    if (this.neighborhoodBanner && this.simTime > this.neighborhoodBannerUntil) {
      this.neighborhoodBanner = null;
    }
    if (this.wantedLevel > 0 && this.phase === 'playing' && !this.modal && !this.photoMode) {
      this.policeOrbitPhase += rawDt * (0.42 + this.wantedLevel * 0.08);
      this.wantedCoolTimer -= rawDt;
      if (this.wantedCoolTimer <= 0) {
        this.wantedLevel = Math.max(0, this.wantedLevel - 1);
        this.wantedCoolTimer = 18;
      }
    }
    if (this.healthPct < 100 && this.phase === 'playing' && !this.modal && this.wantedLevel === 0) {
      this.healthPct = Math.min(100, this.healthPct + rawDt * 0.45);
    }

    this.hudTimer += rawDt;
    const hudInterval = this.settings.graphicsQuality === 'low' || this.isSoftwareGl ? 0.14 : 0.08;
    if (this.hudTimer >= hudInterval) {
      this.hudTimer = 0;
      this.emitHud();
    }

    if (this.phase === 'playing') {
      this.autoSaveTimer += rawDt;
      if (this.autoSaveTimer >= 6.0) {
        this.autoSaveTimer = 0;
        this.saveStateNow();
      }
    }

    this.renderCurrentFrame();
  };

  private renderCurrentFrame(): void {
    this.renderInFlight = true;
    try {
      this.csm?.update();
      if (this.composer && !this.isSoftwareGl && this.settings.graphicsQuality === 'high') {
        this.composer.render();
      } else {
        this.renderer.render(this.scene, this.camera);
      }
    } finally {
      this.renderInFlight = false;
      this.afterDraw();
    }
  }

  private afterDraw(): void {
    if (!this.isSoftwareGl) return;
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (gl && typeof gl.fenceSync === 'function') {
      if (this.glSyncObj) {
        try {
          gl.deleteSync(this.glSyncObj);
        } catch {
          // Ignore
        }
      }
      this.glSyncObj = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
    }
    this.nextDrawAtMs = performance.now() + 26;
  }

  private updateAtmosphere(dt: number): void {
    if (this.save.timePreset === 'auto') {
      this.timeOfDay = (this.timeOfDay + dt * 0.045) % 24;
    }

    if (this.weatherPreset === 'auto') {
      const cyc = (this.simTime * 0.008) % 4;
      this.activeWeather = cyc < 1.3 ? 'clear' : cyc < 2.2 ? 'golden' : cyc < 3.1 ? 'mist' : 'monsoon';
    } else {
      this.activeWeather = this.weatherPreset;
    }

    const targetRain = this.activeWeather === 'monsoon' ? 1 : 0;
    this.rainIntensity += (targetRain - this.rainIntensity) * Math.min(1, dt * 1.4);

    // Sun angle & color
    const dayAngle = ((this.timeOfDay - 6) / 12) * Math.PI;
    const sunElev = Math.sin(dayAngle);
    const sunAzimuth = Math.cos(dayAngle);
    this.sunDirScratch.set(sunAzimuth * 0.8, Math.max(0.12, sunElev), 0.55).normalize();

    const isNight = this.timeOfDay < 5.6 || this.timeOfDay > 19.2;
    const isSunset = (this.timeOfDay > 16.5 && this.timeOfDay <= 19.2) || (this.timeOfDay >= 5.6 && this.timeOfDay < 7.5);

    let sunInt = 1.55;
    let hemiBase = 0.68;
    if (this.activeWeather === 'monsoon') {
      this.sunLight.color.setHex(0x8aa2b8);
      sunInt = isNight ? 0.36 : 0.72;
      hemiBase = isNight ? 0.34 : 0.56;
      this.fogColorScratch.setHex(isNight ? 0x1a2634 : 0x6f8290);
      (this.scene.fog as THREE.FogExp2).density = 0.00145;
      if (this.simTime > this.nextLightningAt) {
        this.lightningAlpha = 1.0;
        this.nextLightningAt = this.simTime + 11 + Math.random() * 14;
        this.thunderDelay = 0.4 + Math.random() * 0.8;
      }
    } else if (this.activeWeather === 'mist') {
      this.sunLight.color.setHex(0xf5e8d0);
      sunInt = isNight ? 0.4 : 1.15;
      hemiBase = 0.65;
      this.fogColorScratch.setHex(isNight ? 0x1b2838 : 0xc2cdd4);
      (this.scene.fog as THREE.FogExp2).density = 0.00155;
    } else if (this.activeWeather === 'golden' || isSunset) {
      this.sunLight.color.setHex(0xf6a958);
      sunInt = 1.94;
      hemiBase = 0.58;
      this.fogColorScratch.setHex(0xe2b17e);
      (this.scene.fog as THREE.FogExp2).density = 0.00102;
    } else if (isNight) {
      this.sunLight.color.setHex(0x7ca2d4);
      sunInt = 0.46;
      hemiBase = 0.36;
      this.fogColorScratch.setHex(0x131d2b);
      (this.scene.fog as THREE.FogExp2).density = 0.00084;
    } else {
      this.sunLight.color.setHex(0xfff1d8);
      sunInt = 1.62;
      hemiBase = 0.68;
      this.fogColorScratch.setHex(0xb8cfde);
      (this.scene.fog as THREE.FogExp2).density = 0.00058;
    }

    if (this.lightningAlpha > 0) {
      this.lightningAlpha = Math.max(0, this.lightningAlpha - dt * 4.2);
      sunInt += this.lightningAlpha * 2.2;
    }
    this.baseSunIntensity = sunInt;
    this.sunLight.intensity = sunInt;

    // Smooth underpass shadow occlusion beneath flyovers & bridge approaches
    const underDeck =
      !this.phys.onFlyover &&
      !this.phys.onBridge &&
      (USE_OLD_WORLD
        ? isUnderElevatedDeck(this.phys.x, this.phys.z, 2.5).under
        : getPanBazarGraph().getOverheadBridgeClearance(this.phys.x, this.phys.z, this.phys.y).underBridge);
    this.underpassDarkness += ((underDeck ? 1 : 0) - this.underpassDarkness) * Math.min(1, dt * 6);
    const shadeFactor = 1 - this.underpassDarkness * 0.42;
    this.hemiLight.intensity = hemiBase * shadeFactor;
    this.ambLight.intensity = 0.16 * shadeFactor;
    if (!this.isSoftwareGl) {
      const tierEnv = this.settings.graphicsQuality === 'high' ? 0.24 : this.settings.graphicsQuality === 'medium' ? 0.12 : 0;
      this.scene.environmentIntensity = tierEnv * shadeFactor;
    }

    // Drive CSM or fallback directional light
    if (this.csm) {
      this.csmDirScratch.copy(this.sunDirScratch).negate().normalize();
      this.csm.lightDirection.copy(this.csmDirScratch);
      for (const l of this.csm.lights) {
        l.color.copy(this.sunLight.color);
        l.intensity = sunInt;
      }
    } else {
      // Snap shadow camera target to texel grid so shadows stay crisp without shimmering during motion
      const snap = 116 / (this.isSoftwareGl ? 1024 : 2048);
      const sx = Math.round(this.phys.x / snap) * snap;
      const sz = Math.round(this.phys.z / snap) * snap;
      this.sunLight.target.position.set(sx, 0, sz);
      this.sunLight.position.set(
        sx + this.sunDirScratch.x * 160,
        Math.max(40, this.sunDirScratch.y * 160),
        sz + this.sunDirScratch.z * 160,
      );
    }

    (this.scene.fog as THREE.FogExp2).color.copy(this.fogColorScratch);
    this.skyDome.update(this.timeOfDay, this.simTime, this.rainIntensity, this.sunDirScratch, isSunset ? 0.35 : 0);

    // Water shader uniforms synced with fog
    this.riverUniforms.uTime.value = this.simTime;
    this.riverUniforms.uRain.value = this.rainIntensity;
    this.riverUniforms.uSunDir.value.copy(this.sunDirScratch);
    this.riverUniforms.uSunColor.value.copy(this.sunLight.color);
    this.riverUniforms.uSkyColor.value.copy(this.fogColorScratch);
    this.riverUniforms.uFogColor.value.copy(this.fogColorScratch);

    // Progressive wet reflective asphalt & puddles during Assam monsoon rain
    if (this.rainIntensity > 0.25) {
      this.roadWetness = Math.min(1, this.roadWetness + dt * 0.34);
    } else {
      this.roadWetness = Math.max(0, this.roadWetness - dt * 0.08);
    }
    const minWetRough =
      this.settings.graphicsQuality === 'low' || this.isSoftwareGl
        ? 0.48
        : this.settings.graphicsQuality === 'medium'
          ? 0.32
          : 0.22;
    const wetRoughness = THREE.MathUtils.lerp(0.86, minWetRough, this.roadWetness);
    const wetEnv = THREE.MathUtils.lerp(0.85, 2.15, this.roadWetness);
    for (const m of this.roadAsphaltMats) {
      m.roughness = wetRoughness;
      m.metalness = 0.02 + this.roadWetness * 0.24;
      m.envMapIntensity = wetEnv;
      m.color.copy(this.colorWhite).lerp(this.colorWetRoad, this.roadWetness * 0.65);
    }
    for (const pm of this.roadPadMats) {
      pm.roughness = wetRoughness;
      pm.metalness = 0.08 + this.roadWetness * 0.16;
      pm.envMapIntensity = wetEnv;
      pm.color.copy(this.colorPadDry).lerp(this.colorPadWet, this.roadWetness * 0.68);
    }
    // Dynamic subtle UnrealBloom for neon signs, highway gantries, pink stunt ramps, streetlamps & glowing windows
    if (this.bloomPass) {
      const duskOrStorm = this.timeOfDay >= 17.0 || this.timeOfDay < 6.0 || this.rainIntensity > 0.35;
      const targetStrength = duskOrStorm ? 0.34 : this.activeWeather === 'golden' ? 0.26 : 0.18;
      this.bloomPass.strength += (targetStrength - this.bloomPass.strength) * Math.min(1, dt * 2.5);
    }

    // Streetlamp & vehicle headlight auto dusk-to-dawn schedule (17:12 evening through 05:45 sunrise, plus storms)
    const eveningToDawn = this.timeOfDay >= 17.2 || this.timeOfDay < 5.75;
    const lampsActive = eveningToDawn || this.rainIntensity > 0.45;
    if (!this.headlightsManualOverride && this.save.activeVehicle !== 'foot') {
      this.headlightsOn = lampsActive;
    }
    const lampWarm = lampsActive ? 0xffe4ad : 0x4c4d49;
    for (const lm of this.lampBulbMats) {
      lm.color.setHex(lampWarm);
    }
    if (this.lampGlowInst && this.lampGlowMat) {
      this.lampGlowInst.visible = lampsActive && this.settings.graphicsQuality !== 'low';
      this.lampGlowMat.opacity = isNight ? 0.36 : 0.24;
    }
    const retroGlow = lampsActive || this.headlightsOn ? 1.15 : 0.3;
    if (this.panBazarWorld) {
      this.panBazarWorld.lampBulbMat.emissiveIntensity = lampsActive ? 1.15 : 0.08;
      // Smoothly ramp randomized interior emissive window lights from daylight off -> golden dusk -> glowing night
      const winGlow = isNight ? 1.18 : isSunset ? 0.52 : lampsActive ? 0.42 : 0.04;
      for (const fm of this.panBazarWorld.facadeMats) {
        fm.emissiveIntensity = winGlow;
      }
    }
    for (const rm of this.retroMats) {
      rm.emissiveIntensity = retroGlow;
    }
    const pulse = Math.sin(this.simTime * 5.2) > 0;
    for (const eb of this.exitBeacons) {
      eb.color.setHex(pulse ? 0xffa81c : 0x452b05);
    }

    // Rain particle streaks centered cleanly on camera (skip tiny drizzle on low-end)
    if (this.rainIntensity > (this.settings.graphicsQuality === 'low' ? 0.25 : 0.08)) {
      this.rainLines.visible = true;
      this.rainLines.position.set(this.phys.x, this.phys.y, this.phys.z);
      const posAttr = this.rainLines.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < posAttr.count; i += 2) {
        let py = posAttr.getY(i) - dt * 36;
        if (py < -2) py += 44;
        posAttr.setY(i, py);
        posAttr.setY(i + 1, py - 2.3);
      }
      posAttr.needsUpdate = true;
      (this.rainLines.material as THREE.LineBasicMaterial).opacity = this.rainIntensity * 0.45;
    } else {
      this.rainLines.visible = false;
    }

    // Delayed realistic thunder clap after lightning flash
    if (this.thunderDelay > 0) {
      this.thunderDelay -= dt;
      if (this.thunderDelay <= 0) {
        this.thunderDelay = -1;
        this.sound.playThunder();
      }
    }

    // Auto-headlights only if the player hasn't manually toggled them
    if (
      !this.headlightsManualOverride &&
      (isNight || this.rainIntensity > 0.65) &&
      !this.headlightsOn &&
      this.save.activeVehicle !== 'foot'
    ) {
      this.headlightsOn = true;
    }

    // Update Guwahati Pedestrians, Street Cows, Brahmaputra Ferries & Fireflies
    const nightFactor =
      this.timeOfDay >= 18.0
        ? Math.min(1, (this.timeOfDay - 18.0) / 1.5)
        : this.timeOfDay < 6.0
          ? Math.min(1, Math.max(0, (6.0 - this.timeOfDay) / 1.5))
          : 0;
    this.cityLiving?.update(dt, this.simTime, this.rainIntensity, nightFactor, this.phys.x, this.phys.z);

    if (this.contractRingMesh.visible) {
      const pulseScale = 1 + Math.sin(this.simTime * 4.2) * 0.12;
      this.contractRingMesh.scale.setScalar(pulseScale);
    }
  }

  private updateSignals(_dt: number): void {
    for (const sv of this.signalVisuals) {
      const sig = SIGNAL_INTERSECTIONS.find((s) => s.nodeId === sv.nodeId);
      if (!sig) continue;
      const ew = getSignalState(sig, this.simTime, 'EW');
      const ns = getSignalState(sig, this.simTime, 'NS');

      sv.ewRed.color.setHex(ew === 'red' ? 0xff3b30 : 0x331010);
      sv.ewAmber.color.setHex(ew === 'amber' ? 0xffcc00 : 0x33280a);
      sv.ewGreen.color.setHex(ew === 'green' ? 0x28cd41 : 0x0d3316);
      sv.nsRed.color.setHex(ns === 'red' ? 0xff3b30 : 0x331010);
      sv.nsAmber.color.setHex(ns === 'amber' ? 0xffcc00 : 0x33280a);
      sv.nsGreen.color.setHex(ns === 'green' ? 0x28cd41 : 0x0d3316);
    }
  }

  private updatePlayer(dt: number): void {
    const vid = this.save.activeVehicle;
    const prevX = this.phys.x;
    const prevZ = this.phys.z;

    let throttle = this.touchThrottle;
    let steer = this.touchSteer;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) throttle += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) throttle -= 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) steer += 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) steer -= 1;
    throttle = Math.max(-1, Math.min(1, throttle));
    steer = Math.max(-1, Math.min(1, steer));

    const handbrake = this.touchHandbrake || (vid !== 'foot' && this.keys.has('Space'));
    const sprint = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    const jumpPressed = this.jumpQueued;
    this.jumpQueued = false;

    // Cruise control governor (cancels on manual brake, handbrake, or non-motorized)
    if (throttle < -0.05 || handbrake || vid === 'foot' || vid === 'cycle' || vid === 'hand_rickshaw') {
      this.cruiseSpeedMs = null;
    } else if (this.cruiseSpeedMs !== null && throttle < 0.05) {
      const err = this.cruiseSpeedMs - this.phys.speedForward;
      throttle = Math.max(0, Math.min(0.85, err * 0.38));
    }

    const spec = VEHICLE_CATALOG[vid];
    const motorized = spec.drivetrain !== 'foot' && spec.drivetrain !== 'pedal';
    const curFuel = this.save.fuelPct ?? 100;
    const outOfFuel = motorized && curFuel <= 0.2;

    const isBoating = this.isWaterWorld();
    if (isBoating) {
      // Per-vessel water physics (fast speedboat, stately IWT passenger ferry, nimble lake pedalos)
      const isSpeed = this.boatStyle === 'river_speedboat';
      const isFerry = this.boatStyle === 'iwt_ferry';
      const maxSpd = isSpeed
        ? (sprint ? 28.0 : 20.0)
        : isFerry
          ? (sprint ? 16.0 : 12.5)
          : (sprint ? 20.0 : 14.0);
      const baseTurn = isSpeed ? 1.75 : isFerry ? 1.05 : 1.45;
      const turnRate = baseTurn * (throttle < -0.1 ? -1 : 1);
      if (Math.abs(steer) > 0.02) {
        this.phys.yaw += steer * turnRate * dt;
      }
      const fwdX = Math.sin(this.phys.yaw);
      const fwdZ = Math.cos(this.phys.yaw);
      const fwdAccel = isSpeed ? 18.0 : isFerry ? 8.5 : 12.5;
      const accel = throttle > 0 ? fwdAccel : throttle < 0 ? 7.5 : 0;
      this.phys.speedForward += throttle * accel * dt;
      if (handbrake) this.phys.speedForward *= Math.max(0, 1 - 4.2 * dt);
      this.phys.speedForward *= Math.max(0, 1 - (isFerry ? 1.05 : 1.35) * dt);
      this.phys.speedForward = Math.max(-6.5, Math.min(maxSpd, this.phys.speedForward));
      this.phys.vx = fwdX * this.phys.speedForward;
      this.phys.vz = fwdZ * this.phys.speedForward;
      this.phys.x += this.phys.vx * dt;
      this.phys.z += this.phys.vz * dt;
      this.phys.y = this.activeInterior!.groundY;
      this.phys.vy = 0;
      this.phys.grounded = true;
      this.phys.speedTotal = Math.abs(this.phys.speedForward);
      this.phys.roll = THREE.MathUtils.lerp(this.phys.roll, -steer * 0.08 * Math.min(1, this.phys.speedTotal / 4), dt * 5);
      this.phys.pitch = THREE.MathUtils.lerp(this.phys.pitch, -throttle * 0.045, dt * 4);
    } else {
      stepVehiclePhysics(
        this.phys,
        vid,
        {
          throttle,
          steer,
          handbrake,
          sprint,
          jumpPressed,
          rainIntensity: this.rainIntensity,
          damagePct: this.save.damagePct ?? 0,
          outOfFuel,
        },
        dt,
        this.camYaw,
      );
    }

    if (USE_OLD_WORLD) {
      const inWater =
        !this.phys.onBridge &&
        !this.phys.onFlyover &&
        isInsideRiver(this.phys.x, this.phys.z) &&
        groundHeightAt(this.phys.x, this.phys.z) < WATER_Y + 0.35;
      const fellBelowWater = this.phys.y <= WATER_Y + 0.15;

      if (inWater && fellBelowWater) {
        this.phys.x = this.lastSafeRoadPoint.x;
        this.phys.y = this.lastSafeRoadPoint.y;
        this.phys.z = this.lastSafeRoadPoint.z;
        this.phys.yaw = this.lastSafeRoadPoint.yaw;
        this.phys.vx = 0;
        this.phys.vy = 0;
        this.phys.vz = 0;
        this.phys.speedForward = 0;
        this.phys.speedLateral = 0;
        this.phys.speedTotal = 0;
        this.phys.yawRate = 0;
        this.phys.yawSpinVel = 0;
        this.phys.grounded = true;
        this.cruiseSpeedMs = null;
        this.showToast('Returned to last safe road point', 'Dropped off edge into water', 'warn');
      } else if (this.phys.grounded && !inWater && this.phys.y >= WATER_Y + 0.85) {
        this.lastSafeRoadPoint.x = this.phys.x;
        this.lastSafeRoadPoint.y = this.phys.y;
        this.lastSafeRoadPoint.z = this.phys.z;
        this.lastSafeRoadPoint.yaw = this.phys.yaw;
      }
    } else if (this.activeInterior) {
      // Self-contained GTA-style landmark interior bounds & exit gate check
      const ib = this.activeInterior.bounds;
      if (this.phys.x < ib.minX) { this.phys.x = ib.minX; this.phys.vx = Math.max(0, this.phys.vx); }
      if (this.phys.x > ib.maxX) { this.phys.x = ib.maxX; this.phys.vx = Math.min(0, this.phys.vx); }
      if (this.phys.z < ib.minZ) { this.phys.z = ib.minZ; this.phys.vz = Math.max(0, this.phys.vz); }
      if (this.phys.z > ib.maxZ) { this.phys.z = ib.maxZ; this.phys.vz = Math.min(0, this.phys.vz); }
      this.activeInterior.update(this.simTime);
      const pulse = 1 + Math.sin(this.simTime * 3.8) * 0.08;
      this.activeInterior.exitRing.scale.setScalar(pulse);
      const eg = this.activeInterior.exitGate;
      const dExit = Math.hypot(this.phys.x - eg.x, this.phys.z - eg.z);
      const def = this.portalDefs.find((d) => d.id === this.activeInterior!.id);
      let nextPortal: HudSnapshot['nearbyPortal'] = null;
      if (this.activeInterior.subPortals) {
        for (const sp of this.activeInterior.subPortals) {
          if (Math.hypot(this.phys.x - sp.x, this.phys.z - sp.z) <= sp.radius) {
            nextPortal = {
              id: sp.id,
              label: sp.label,
              subtitle: sp.subtitle,
              action: 'enter',
            };
            break;
          }
        }
      }
      if (!nextPortal && dExit <= (eg.radius > 4 ? eg.radius + 1.5 : 6.0)) {
        const retParent = this.portalReturnStack[this.portalReturnStack.length - 1];
        const retName = retParent
          ? (this.portalDefs.find((d) => d.id === retParent.interiorId)?.name || 'Park')
          : 'Pan Bazar';
        nextPortal = {
          id: this.activeInterior.id,
          label: `Exit ${def?.name || 'Landmark'}`,
          subtitle: `Return to ${retName}`,
          action: 'exit',
        };
      }
      this.nearbyPortal = nextPortal;
      // Interactive gates, historical plaques & tribute flame check
      let nextInteract: HudSnapshot['nearbyInteract'] = null;
      if (this.activeInterior.interactiveGates) {
        for (const gt of this.activeInterior.interactiveGates) {
          if (Math.hypot(this.phys.x - gt.x, this.phys.z - gt.z) <= gt.radius) {
            nextInteract = {
              id: gt.id,
              kind: 'gate',
              label: gt.isOpen ? gt.labelClose : gt.labelOpen,
              subtitle: gt.isOpen ? 'Close the wrought-iron gates' : 'Swing open to enter the War Memorial',
            };
            break;
          }
        }
      }
      if (!nextInteract && this.activeInterior.plaques) {
        for (const pl of this.activeInterior.plaques) {
          if (Math.hypot(this.phys.x - pl.x, this.phys.z - pl.z) <= pl.radius) {
            nextInteract = {
              id: pl.id,
              kind: 'plaque',
              label: `Read: ${pl.title}`,
              subtitle: pl.year,
            };
            break;
          }
        }
      }
      if (!nextInteract && this.activeInterior.tributeSpot) {
        const ts = this.activeInterior.tributeSpot;
        if (Math.hypot(this.phys.x - ts.x, this.phys.z - ts.z) <= ts.radius) {
          nextInteract = {
            id: 'amar_jawan_tribute',
            kind: 'tribute',
            label: 'Pay Tribute · Eternal Flame',
            subtitle: 'Honour Amar Jawan Jyoti',
          };
        }
      }
      this.nearbyInteract = nextInteract;
      if (this.activePlaque && this.activePlaqueSpot) {
        if (Math.hypot(this.phys.x - this.activePlaqueSpot.x, this.phys.z - this.activePlaqueSpot.z) > 6.5) {
          this.activePlaque = null;
          this.activePlaqueSpot = null;
        }
      }

      // Boating Minigame: 90s Wildlife & Lotus Checkpoint Tour + Species Spotting
      if (this.isWaterWorld()) {
        const cps = this.activeInterior.checkpoints;
        if (this.boatingTour.active && cps) {
          this.boatingTour.timeLeftS = Math.max(0, this.boatingTour.timeLeftS - dt);
          const curCp = cps[this.boatingTour.buoyIndex];
          if (curCp) {
            curCp.group.visible = true;
            curCp.ring.scale.setScalar(1 + Math.sin(this.simTime * 4.5) * 0.12);
            if (Math.hypot(this.phys.x - curCp.x, this.phys.z - curCp.z) <= curCp.radius) {
              curCp.group.visible = false;
              this.boatingTour.score += 150;
              this.boatingTour.buoyIndex++;
              this.sound.playCoinReward();
              if (this.boatingTour.buoyIndex >= cps.length) {
                const timeBonus = Math.round(this.boatingTour.timeLeftS * 5);
                const wildBonus = this.boatingTour.speciesSpotted.length * 100;
                this.boatingTour.score += timeBonus + wildBonus;
                this.boatingTour.bestScore = Math.max(this.boatingTour.bestScore, this.boatingTour.score);
                const cashReward = 400 + Math.round(timeBonus * 0.6) + wildBonus;
                this.save.moneyInr = (this.save.moneyInr ?? 0) + cashReward;
                this.saveStateNow();
                this.boatingTour.active = false;
                this.boatingTour.completed = true;
                this.showToast('Lake Tour Complete!', `Score ${this.boatingTour.score} · +₹${cashReward} earned!`, 'info');
              } else {
                const nextCp = cps[this.boatingTour.buoyIndex];
                this.showToast(`Buoy Cleared! (+150)`, `Next: ${nextCp.label}`, 'info');
              }
            }
          }
          if (this.boatingTour.active && this.boatingTour.timeLeftS <= 0) {
            this.boatingTour.active = false;
            this.boatingTour.completed = false;
            this.syncBoatingCheckpoints();
            this.showToast('Time Up!', `Collected ${this.boatingTour.buoyIndex}/${cps.length} buoys · Try again!`, 'warn');
          }
        }
        // Wildlife spotting works during tour OR free-roaming around Dighalipukhuri!
        if (this.activeInterior.wildlifeSpecies) {
          for (const ws of this.activeInterior.wildlifeSpecies) {
            if (this.boatingTour.speciesSpotted.includes(ws.id)) continue;
            if (Math.hypot(this.phys.x - ws.x, this.phys.z - ws.z) <= ws.radius) {
              this.boatingTour.speciesSpotted.push(ws.id);
              this.boatingTour.score += 100;
              this.save.moneyInr = (this.save.moneyInr ?? 0) + 75;
              this.sound.playCoinReward();
              this.showToast(`Spotted: ${ws.label}!`, '+₹75 Wildlife Discovery Bonus', 'info');
            }
          }
        }
      }

      // Interactive sub-zones inside multi-part landmarks (e.g. Dighalipukhuri Boat Ride Ghat & War Memorial)
      if (this.activeInterior.zones && this.activeInterior.zones.length > 0) {
        let hitZoneId: string | null = null;
        for (const z of this.activeInterior.zones) {
          if (Math.hypot(this.phys.x - z.x, this.phys.z - z.z) <= z.radius) {
            hitZoneId = z.id;
            if (this.lastInteriorZoneId !== z.id) {
              this.lastInteriorZoneId = z.id;
              this.showToast(z.label, z.subtitle, 'info');
            }
            break;
          }
        }
        if (!hitZoneId) this.lastInteriorZoneId = null;
      }
    } else if (this.panBazarWorld) {
      const g = this.panBazarWorld.graph;
      const b = g.bounds;

      // Update spatial chunk visibility around player for smooth low-end FPS
      const drawDist = this.isSoftwareGl || this.settings.graphicsQuality === 'low'
        ? 900
        : this.settings.graphicsQuality === 'medium'
          ? 1400
          : 2200;
      this.panBazarWorld.updateChunkVisibility(this.phys.x, this.phys.z, drawDist);

      // Pulse exterior GTA portal gate rings & detect player proximity
      let foundPortal: HudSnapshot['nearbyPortal'] = null;
      const pulse = 1 + Math.sin(this.simTime * 3.6) * 0.07;
      for (const rig of this.portalRigs) {
        rig.ring.scale.setScalar(pulse);
        const d = Math.hypot(this.phys.x - rig.def.x, this.phys.z - rig.def.z);
        const dy = Math.abs(this.phys.y - rig.def.y);
        if (d <= 10.5 && dy < 2.2 && !foundPortal) {
          foundPortal = {
            id: rig.def.id,
            label: `Enter ${rig.def.name}`,
            subtitle: rig.def.subtitle,
            action: 'enter',
          };
        }
      }
      // Animate moored riverfront ferries & glowing boarding dock halos
      let extInteract: HudSnapshot['nearbyInteract'] = null;
      if (this.panBazarWorld.environment) {
        this.panBazarWorld.environment.update(this.simTime, this.timeOfDay, this.rainIntensity);
      }
      if (this.panBazarWorld.riverfront) {
        this.panBazarWorld.riverfront.update(this.simTime);
        for (const dock of this.panBazarWorld.riverfront.docks) {
          if (!foundPortal && Math.hypot(this.phys.x - dock.x, this.phys.z - dock.z) <= dock.radius) {
            foundPortal = {
              id: 'brahmaputra_ferry',
              label: `Board Ferry · ${dock.ghatName}`,
              subtitle: 'Sail the mighty Brahmaputra & Umananda Island',
              action: 'enter',
            };
          }
        }
        for (const k of this.panBazarWorld.riverfront.kiosks) {
          if (Math.hypot(this.phys.x - k.x, this.phys.z - k.z) <= k.radius) {
            extInteract = {
              id: k.id,
              kind: 'plaque',
              label: `Ferry Ticket · ₹${k.fareInr}`,
              subtitle: `${k.ghatName} Schedule & Boarding Pass`,
            };
            break;
          }
        }
      }
      if (!extInteract && this.guwahatiLandmarks) {
        for (const spot of this.guwahatiLandmarks.spots) {
          if (Math.hypot(this.phys.x - spot.x, this.phys.z - spot.z) <= spot.radius) {
            extInteract = {
              id: spot.id,
              kind: 'plaque',
              label: spot.category === 'cafe' ? `Visit: ${spot.name}` : `Inspect: ${spot.name}`,
              subtitle: spot.cafeDrink || spot.subtitle,
            };
            break;
          }
        }
      }
      if (!extInteract && this.panBazarMarkets) {
        for (const mSpot of this.panBazarMarkets.spots) {
          if (Math.hypot(this.phys.x - mSpot.x, this.phys.z - mSpot.z) <= mSpot.radius) {
            const verb = mSpot.category === 'food' ? 'Dine' : mSpot.category === 'market' ? 'Explore' : 'Browse';
            extInteract = {
              id: mSpot.id,
              kind: 'plaque',
              label: `${verb}: ${mSpot.name}`,
              subtitle: mSpot.specialty,
            };
            break;
          }
        }
      }
      this.nearbyInteract = extInteract;
      if (this.activePlaque && this.activePlaqueSpot) {
        const maxDist = this.activePlaque.id.endsWith('_kiosk') ? 10.5 : 14.0;
        if (Math.hypot(this.phys.x - this.activePlaqueSpot.x, this.phys.z - this.activePlaqueSpot.z) > maxDist) {
          this.activePlaque = null;
          this.activePlaqueSpot = null;
        }
      }
      this.nearbyPortal = foundPortal;

      // Walk-only enforcement: vehicles cannot drive onto ground footways, steps, or paths
      const pbSample = g.sampleRideHeight(this.phys.x, this.phys.z, this.phys.y);
      if (vid !== 'foot' && pbSample.onWalkOnly && !this.phys.onBridge && !pbSample.onBridge) {
        const pushMag = Math.hypot(pbSample.pushX, pbSample.pushZ);
        const pushScale = pushMag > 0.45 ? 0.45 / pushMag : 1;
        this.phys.x += pbSample.pushX * pushScale;
        this.phys.z += pbSample.pushZ * pushScale;
        this.phys.vx *= 0.25;
        this.phys.vz *= 0.25;
        this.phys.speedForward *= 0.25;
        this.phys.y = g.sampleRideHeight(this.phys.x, this.phys.z, this.phys.y).y;
        if (this.simTime - this.lastWalkOnlyToastAt > 2.4) {
          this.lastWalkOnlyToastAt = this.simTime;
          this.showToast('Walk-only path', 'Press F to step out on foot', 'warn');
        }
      }

      // Hard exterior water-polygon barrier: cars & pedestrians can NEVER drive onto ponds like Dighalipukhuri
      if (this.phys.y < 0.65 && g.waterPolys.length > 0) {
        for (const wp of g.waterPolys) {
          const pts = wp.points;
          if (pts.length < 3) continue;
          let inside = false;
          for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
            const xi = pts[i].x;
            const zi = pts[i].z;
            const xj = pts[j].x;
            const zj = pts[j].z;
            if ((zi > this.phys.z) !== (zj > this.phys.z) && this.phys.x < ((xj - xi) * (this.phys.z - zi)) / (zj - zi + 1e-12) + xi) {
              inside = !inside;
            }
          }
          if (!inside) continue;
          // Push smoothly to the nearest edge point + 0.9m outward toward dry bank
          let bestD2 = Infinity;
          let bx = this.phys.x;
          let bz = this.phys.z;
          let bnx = 0;
          let bnz = 1;
          for (let i = 0; i < pts.length; i++) {
            const a = pts[i];
            const bPt = pts[(i + 1) % pts.length];
            const sx = bPt.x - a.x;
            const sz = bPt.z - a.z;
            const sLen2 = sx * sx + sz * sz || 1;
            const t = Math.max(0, Math.min(1, ((this.phys.x - a.x) * sx + (this.phys.z - a.z) * sz) / sLen2));
            const cx = a.x + sx * t;
            const cz = a.z + sz * t;
            const d2 = (this.phys.x - cx) ** 2 + (this.phys.z - cz) ** 2;
            if (d2 < bestD2) {
              bestD2 = d2;
              bx = cx;
              bz = cz;
              const sLen = Math.sqrt(sLen2);
              bnx = (cx - this.phys.x) / (Math.sqrt(d2) || 1);
              bnz = (cz - this.phys.z) / (Math.sqrt(d2) || 1);
              if (d2 < 0.04) {
                bnx = -sz / sLen;
                bnz = sx / sLen;
              }
            }
          }
          this.phys.x = bx + bnx * 0.95;
          this.phys.z = bz + bnz * 0.95;
          this.phys.vx *= -0.15;
          this.phys.vz *= -0.15;
          this.phys.speedForward *= 0.15;
          if (this.simTime - this.lastWaterWallToastAt > 2.5) {
            this.lastWaterWallToastAt = this.simTime;
            this.showToast('Lake water boundary', 'Use the Boat Ride Gate [E] to enter the water world', 'warn');
          }
          break;
        }
      }

      // Keep vehicle safely inside the solid ground area (visible red perimeter curb)
      const minX = b.groundMinX + 6;
      const maxX = b.groundMaxX - 6;
      const minZ = b.groundMinZ + 6;
      const maxZ = b.groundMaxZ - 6;
      if (this.phys.x < minX) { this.phys.x = minX; this.phys.vx = Math.max(0, this.phys.vx); }
      if (this.phys.x > maxX) { this.phys.x = maxX; this.phys.vx = Math.min(0, this.phys.vx); }
      if (this.phys.z < minZ) { this.phys.z = minZ; this.phys.vz = Math.max(0, this.phys.vz); }
      if (this.phys.z > maxZ) { this.phys.z = maxZ; this.phys.vz = Math.min(0, this.phys.vz); }

      if (this.phys.grounded && !pbSample.onWalkOnly) {
        this.lastSafeRoadPoint.x = this.phys.x;
        this.lastSafeRoadPoint.y = this.phys.y;
        this.lastSafeRoadPoint.z = this.phys.z;
        this.lastSafeRoadPoint.yaw = this.phys.yaw;
      }
    }

    // Drive smooth GTA-style black fade transition between Pan Bazar and landmark interiors
    if (this.portalTransition) {
      this.portalTransition.elapsed += dt;
      const dur = 0.34;
      if (this.portalTransition.phase === 'fade_out') {
        this.portalFadeAlpha = Math.min(1, this.portalTransition.elapsed / dur);
        if (this.portalFadeAlpha >= 1) {
          this.performPortalSwap(this.portalTransition.target);
          this.portalTransition.phase = 'fade_in';
          this.portalTransition.elapsed = 0;
        }
      } else {
        this.portalFadeAlpha = Math.max(0, 1 - this.portalTransition.elapsed / dur);
        if (this.portalFadeAlpha <= 0) {
          this.portalTransition = null;
        }
      }
    }

    // Resolve Tight SAT OBB collisions against static solid props & dynamic traffic (no guardrails/parapets/invisible walls)
    this.resolvePlayerObbCollisions(vid);

    // Bridge expansion joint & speed breaker tactile suspension feedback
    if (this.phys.jointHitImpulse > 0) {
      this.sound.playJointTick(this.phys.jointHitImpulse);
      this.camShake = Math.max(this.camShake, 0.045 * this.phys.jointHitImpulse);
    }
    if (this.phys.bumpHitImpulse > 0) {
      this.sound.playBumpClunk(this.phys.bumpHitImpulse);
      this.camShake = Math.max(this.camShake, 0.085 * this.phys.bumpHitImpulse);
    }

    // Knockable roadside cones/bollards physics simulation
    const pExtK = ENTITY_OBB_EXTENTS[vid];
    const hitR = Math.max(0.55, pExtK.hw) + 0.35;
    for (const k of this.knockables) {
      const distPlayer = Math.hypot(k.x - this.phys.x, k.z - this.phys.z);
      if (k.knocked && distPlayer > 260) {
        k.knocked = false;
        k.x = k.baseX;
        k.y = k.baseY;
        k.z = k.baseZ;
        k.vx = 0;
        k.vy = 0;
        k.vz = 0;
        k.rx = 0;
        k.rz = 0;
        k.vrx = 0;
        k.vrz = 0;
        k.mesh.position.set(k.x, k.y, k.z);
        k.mesh.rotation.set(0, 0, 0);
        continue;
      }

      if (!k.knocked && distPlayer < hitR + k.radius && Math.abs(this.phys.y - k.y) < 1.5 && this.phys.speedTotal > 1.2) {
        k.knocked = true;
        const dx = k.x - this.phys.x;
        const dz = k.z - this.phys.z;
        const dLen = Math.hypot(dx, dz) || 1;
        const launch = Math.min(18, 4.5 + this.phys.speedTotal * 0.72);
        k.vx = this.phys.vx * 0.6 + (dx / dLen) * launch;
        k.vz = this.phys.vz * 0.6 + (dz / dLen) * launch;
        k.vy = Math.min(8.5, 2.4 + this.phys.speedTotal * 0.22);
        k.vrx = (Math.random() - 0.5) * 14;
        k.vrz = (Math.random() - 0.5) * 14;
        this.sound.playBump(0.28);
      }

      if (k.knocked && (Math.abs(k.vx) > 0.05 || Math.abs(k.vz) > 0.05 || k.y > k.baseY + 0.02 || Math.abs(k.vy) > 0.05)) {
        k.vy -= 19.6 * dt;
        k.x += k.vx * dt;
        k.y += k.vy * dt;
        k.z += k.vz * dt;
        k.rx += k.vrx * dt;
        k.rz += k.vrz * dt;
        const floorY = groundHeightAt(k.x, k.z);
        if (k.y <= floorY) {
          k.y = floorY;
          k.vy = Math.abs(k.vy) > 1.8 ? -k.vy * 0.34 : 0;
          k.vx *= 0.76;
          k.vz *= 0.76;
          k.vrx *= 0.72;
          k.vrz *= 0.72;
        }
        k.mesh.position.set(k.x, k.y, k.z);
        k.mesh.rotation.set(k.rx, 0, k.rz);
      }
    }

    // Telemetry & cumulative stats
    const moved = Math.hypot(this.phys.x - prevX, this.phys.z - prevZ);
    this.distanceAccumM += moved;
    if (this.distanceAccumM >= 10) {
      this.save.totalDistanceKm += this.distanceAccumM / 1000;
      this.distanceAccumM = 0;
    }
    const kmh = Math.round(this.phys.speedTotal * 3.6);
    if (kmh > this.save.topSpeedKmh) {
      this.save.topSpeedKmh = kmh;
    }

    // Tire skid marks on hard drift / cornering
    if (vid !== 'foot' && vid !== 'cycle' && this.phys.grounded && this.phys.slipRatio > 0.36) {
      this.skidDistAccum += moved;
      if (this.skidDistAccum > 0.72) {
        this.skidDistAccum = 0;
        const ext = ENTITY_OBB_EXTENTS[vid];
        const rx = Math.cos(this.phys.yaw);
        const rz = -Math.sin(this.phys.yaw);
        const fx = Math.sin(this.phys.yaw);
        const fz = Math.cos(this.phys.yaw);
        const rearX = this.phys.x - fx * (ext.hl * 0.55);
        const rearZ = this.phys.z - fz * (ext.hl * 0.55);
        const isSingleTrack = VEHICLE_CATALOG[vid].drivetrain === '2wheel';
        if (isSingleTrack) {
          this.laySkidMark(rearX, this.phys.y, rearZ, this.phys.yaw);
        } else {
          const track = ext.hw * 0.68;
          this.laySkidMark(rearX - rx * track, this.phys.y, rearZ - rz * track, this.phys.yaw);
          this.laySkidMark(rearX + rx * track, this.phys.y, rearZ + rz * track, this.phys.yaw);
        }
      }
    }

    // Wet tire water spray particles at speed during rain
    if (
      vid !== 'foot' &&
      this.roadWetness > 0.25 &&
      this.phys.grounded &&
      this.phys.speedTotal > 6 &&
      !this.isSoftwareGl &&
      this.settings.graphicsQuality !== 'low'
    ) {
      this.sprayTimer += dt * (8 + this.phys.speedTotal * 0.9);
      if (this.sprayTimer >= 1) {
        this.sprayTimer = 0;
        const ext = ENTITY_OBB_EXTENTS[vid];
        const rx = Math.cos(this.phys.yaw);
        const rz = -Math.sin(this.phys.yaw);
        const fx = Math.sin(this.phys.yaw);
        const fz = Math.cos(this.phys.yaw);
        const rearX = this.phys.x - fx * (ext.hl * 0.58);
        const rearZ = this.phys.z - fz * (ext.hl * 0.58);
        const isSingleTrack = VEHICLE_CATALOG[vid].drivetrain === '2wheel' || vid === 'cycle';
        const sideTrack = isSingleTrack ? 0 : ext.hw * 0.72;
        for (const sSide of sideTrack === 0 ? [0] : [-1, 1]) {
          for (const sp of this.sprayParticles) {
            if (sp.life > 0) continue;
            sp.mesh.position.set(rearX + rx * sideTrack * sSide, this.phys.y + 0.18, rearZ + rz * sideTrack * sSide);
            sp.vx = -fx * (1.8 + Math.random() * 2.2) + rx * sSide * (0.6 + Math.random() * 0.9);
            sp.vy = 1.1 + Math.random() * (0.08 * this.phys.speedTotal);
            sp.vz = -fz * (1.8 + Math.random() * 2.2) + rz * sSide * (0.6 + Math.random() * 0.9);
            sp.life = 0.28 + Math.random() * 0.18;
            sp.mesh.visible = true;
            break;
          }
        }
      }
    }

    // Fuel / Battery consumption & EV/Toto regenerative braking recovery
    if (motorized && moved > 0.02) {
      const burnPerM = spec.drivetrain === 'ev' || vid === 'toto' ? 0.0022 : 0.0026;
      const throttleLoad = 0.45 + Math.abs(throttle) * 0.75 + (sprint ? 0.45 : 0);
      let nextFuel = Math.max(0, curFuel - moved * burnPerM * throttleLoad);
      if ((spec.drivetrain === 'ev' || vid === 'toto') && throttle < -0.1 && this.phys.speedForward > 3) {
        nextFuel = Math.min(100, nextFuel + dt * 0.45);
      }
      this.save.fuelPct = Number(nextFuel.toFixed(2));
    }

    // Exhaust backfire pops on high-RPM throttle lift (sport/thumper models)
    if (this.exhaustPopCooldown > 0) this.exhaustPopCooldown -= dt;
    if (
      (vid === 'car_coupe' || vid === 'streetfighter' || vid === 'bullet_350') &&
      this.prevThrottleSign > 0.4 &&
      throttle <= 0.05 &&
      this.phys.rpmPct > 0.68 &&
      this.exhaustPopCooldown <= 0
    ) {
      this.exhaustPopCooldown = 0.65;
      this.sound.playExhaustPop();
      const fx = Math.sin(this.phys.yaw);
      const fz = Math.cos(this.phys.yaw);
      this.spawnScrapeSparks(this.phys.x - fx * 1.4, this.phys.y + 0.12, this.phys.z - fz * 1.4, 2);
    }
    this.prevThrottleSign = throttle;

    // Damaged engine-bay / exhaust dark smoke wisps when damage > 55%
    if (vid !== 'foot' && (this.save.damagePct ?? 0) > 55 && !this.isSoftwareGl) {
      this.smokeTimer += dt * 7.5;
      if (this.smokeTimer >= 1) {
        this.smokeTimer = 0;
        const fx = Math.sin(this.phys.yaw);
        const fz = Math.cos(this.phys.yaw);
        for (const sm of this.smokeParticles) {
          if (sm.life > 0) continue;
          sm.mesh.position.set(this.phys.x + fx * 1.15, this.phys.y + 0.95, this.phys.z + fz * 1.15);
          sm.vx = (Math.random() - 0.5) * 1.2 - this.phys.vx * 0.25;
          sm.vy = 1.8 + Math.random() * 1.2;
          sm.vz = (Math.random() - 0.5) * 1.2 - this.phys.vz * 0.25;
          sm.life = 0.55 + Math.random() * 0.25;
          sm.mesh.visible = true;
          break;
        }
      }
    }

    // Check road-name updates, Gamusa pickups, rail crossing bonuses, pitstops, red-light E-Challans & stunt combos
    this.updateGuwahatiProgression(vid, dt, kmh);
    if (!USE_OLD_WORLD && !this.activeInterior) {
      const zone = getPanBazarZoneAt(this.phys.x, this.phys.z, getPanBazarGraph().bounds);
      if (zone.id !== this.lastBannerDistrict) {
        this.lastBannerDistrict = zone.id;
        this.neighborhoodBannerId += 1;
        this.neighborhoodBanner = {
          id: this.neighborhoodBannerId,
          title: zone.id,
          subtitle: zone.tagline,
        };
        this.neighborhoodBannerUntil = this.simTime + 3.8;
        const pZone = PAN_BAZAR_PASSPORT_ZONES.find((z) => z.id === zone.id);
        const discovered = this.save.discoveredDistricts || ['Pan Bazar'];
        if (pZone && !discovered.includes(pZone.id)) {
          this.save.discoveredDistricts = [...discovered, pZone.id];
          this.addMoneyWithReceipt(`Passport Stamp: ${pZone.id}`, pZone.bonusInr);
          this.sound.playPassportStamp();
          this.showToast(`Zone Discovered: ${pZone.id} (+₹${pZone.bonusInr})`, pZone.tagline, 'info');
        }
      }
    }
    if (!USE_OLD_WORLD && !this.activeInterior && this.activeContract) {
      // Pan Bazar active taxi/courier contract with optional timer & fragile cargo integrity
      this.activeContract.elapsedSec += dt;
      const limit = this.activeContract.timeLimitSec;
      if (typeof limit === 'number' && this.activeContract.elapsedSec >= limit) {
        const failedTitle = this.activeContract.title;
        this.activeContract = null;
        this.contractRingMesh.visible = false;
        this.contractBeamMesh.visible = false;
        this.clearWaypoint();
        this.sound.playChallanBeep();
        this.showToast(`Run Expired: ${failedTitle}`, 'Take it steady and try again from Map → Events', 'warn');
        this.saveStateNow();
      } else {
        if (this.activeContract.stage === 'to_drop' && this.activeContract.fragile) {
          const curInt = this.activeContract.integrityPct ?? 100;
          let loss = 0;
          if (this.phys.scrapeImpulse > 0.45) loss += this.phys.scrapeImpulse * 6.5;
          if (this.phys.bumpHitImpulse > 0.35) loss += this.phys.bumpHitImpulse * 3.5;
          if (this.phys.slipRatio > 0.58 && this.phys.speedTotal > 10) loss += dt * 4.2;
          if (loss > 0) {
            this.activeContract.integrityPct = Math.max(0, Math.round((curInt - loss) * 10) / 10);
          }
        }
        if (this.activeContract.stage === 'to_pickup') {
          if (Math.hypot(this.phys.x - this.activeContract.pickupX, this.phys.z - this.activeContract.pickupZ) < 18.0) {
            this.activeContract.stage = 'to_drop';
            this.sound.playRefuelChime();
            this.setCustomWaypoint(this.activeContract.dropX, this.activeContract.dropZ, `Drop: ${this.activeContract.dropLabel}`);
            this.syncContractBeacon();
            this.showToast(
              `Picked Up: ${this.activeContract.title}`,
              `Head to ${this.activeContract.dropLabel}${this.activeContract.fragile ? ' · Keep it smooth!' : ''}`,
              'info',
            );
          }
        } else if (Math.hypot(this.phys.x - this.activeContract.dropX, this.phys.z - this.activeContract.dropZ) < 19.0) {
          const intFrac = this.activeContract.fragile ? Math.max(0.35, (this.activeContract.integrityPct ?? 100) / 100) : 1;
          const basePay = Math.round(this.activeContract.rewardInr * intFrac);
          const cleanBonus = intFrac >= 0.85 ? this.activeContract.cleanBonusInr : 0;
          const totalPay = basePay + cleanBonus;
          this.save.totalFaresDone = (this.save.totalFaresDone ?? 0) + 1;
          const doneTitle = this.activeContract.title;
          this.addMoneyWithReceipt(`Delivered: ${doneTitle}`, totalPay);
          this.sound.playCoinReward();
          this.activeContract = null;
          this.contractRingMesh.visible = false;
          this.contractBeamMesh.visible = false;
          this.clearWaypoint();
          this.availableOffers = this.generateOffersForCurrentWorld(vid);
          this.saveStateNow();
          this.showToast(
            `Delivered! +₹${totalPay}`,
            cleanBonus > 0 ? `${doneTitle} · Smooth Lahe Lahe Bonus (+₹${cleanBonus})` : `${doneTitle} complete`,
            'info',
          );
        }
      }
    }

    // Sync rendered player mesh + suspension pitch/roll + wheels + wipers + headlights
    this.syncPlayerMesh(vid, dt, throttle);

    // Clear waypoint when reached (only if not owned by active contract)
    if (this.customWaypoint && !this.activeContract) {
      const distWp = Math.hypot(this.phys.x - this.customWaypoint.x, this.phys.z - this.customWaypoint.z);
      if (distWp < 12) {
        this.showToast(`Arrived: ${this.customWaypoint.label}`, undefined, 'info');
        this.clearWaypoint();
      }
    }

    // Continuous Spatial Web Audio update
    let riverNearZ: number = CLEAN_BASE_PAD.minZ;
    let riverProx = 0;
    let underFlyover = false;
    if (USE_OLD_WORLD) {
      const rb = getRiverBoundsAt(this.phys.x);
      const distN = Math.abs(this.phys.z - rb.northZ);
      const distS = Math.abs(this.phys.z - rb.southZ);
      riverNearZ = distN < distS ? rb.northZ : rb.southZ;
      const riverDist = this.phys.onBridge ? 18 : Math.min(distN, distS);
      riverProx = Math.max(0, 1 - riverDist / 260);
      underFlyover =
        vid !== 'foot' &&
        !this.phys.onFlyover &&
        !this.phys.onBridge &&
        isUnderElevatedDeck(this.phys.x, this.phys.z, 2.5).under;
    } else {
      const dEdge = Math.max(0, this.phys.z - CLEAN_BASE_PAD.minZ);
      riverProx = Math.max(0, 1 - dEdge / 120);
    }

    const isTempleHour = this.timeOfDay >= 16.5 || this.timeOfDay <= 7.5;
    const templeProx = this.activeInterior?.id === 'kamakhya_temple' ? 0.95 : isTempleHour ? 0.55 : 0.26;
    this.sound.updateContinuous(
      vid,
      Math.min(1, this.phys.speedTotal / Math.max(1, spec.maxSpeed)),
      this.phys.rpmPct,
      this.phys.gear,
      this.phys.slipRatio,
      this.phys.surface,
      this.rainIntensity,
      true,
      {
        playerX: this.phys.x,
        playerY: this.phys.y,
        playerZ: this.phys.z,
        camYaw: this.camYaw,
        riverNearX: this.phys.x,
        riverNearZ,
        riverProx,
        trafficNear: this.activeInterior ? 0 : 0.42,
        underFlyover,
        templeProx,
      },
    );

    const ambKind: 'none' | 'lake' | 'park' | 'campus' | 'temple' = !this.activeInterior
      ? 'none'
      : this.isWaterWorld()
        ? 'lake'
        : this.activeInterior.id === 'digholi_pukhuri'
          ? 'park'
          : this.activeInterior.id === 'cotton_university'
            ? 'campus'
            : this.activeInterior.id === 'kamakhya_temple'
              ? 'temple'
              : 'none';
    const boatSpdRatio = this.isWaterWorld() ? Math.min(1, this.phys.speedTotal / 14.0) : 0;
    this.sound.updateInteriorAmbience(ambKind, boatSpdRatio);
  }

  private updateGuwahatiProgression(vid: VehicleId, dt: number, kmh: number): void {
    // 1. First-visit Guwahati District Passport unlocks (old world only; Pan Bazar uses getPanBazarZoneAt)
    if (USE_OLD_WORLD) {
      const curDistrict = getDistrictAt(this.phys.x, this.phys.z);
      if (curDistrict !== this.lastDistrictChecked) {
        this.lastDistrictChecked = curDistrict;
        const guide = ALL_GUWAHATI_DISTRICTS.find((d) => d.id === curDistrict);
        const discovered = this.save.discoveredDistricts || ['Pan Bazaar'];
        if (guide && !discovered.includes(curDistrict)) {
          this.save.discoveredDistricts = [...discovered, curDistrict];
          this.save.moneyInr = (this.save.moneyInr ?? 450) + guide.bonusInr;
          this.sound.playCoinReward();
          this.saveStateNow();
        }
        const bannerInfo = { id: curDistrict, tagline: guide?.tagline || 'Guwahati · Assam' };
        if (bannerInfo.id !== this.lastBannerDistrict) {
          this.lastBannerDistrict = bannerInfo.id;
          this.neighborhoodBannerId += 1;
          this.neighborhoodBanner = {
            id: this.neighborhoodBannerId,
            title: bannerInfo.id,
            subtitle: bannerInfo.tagline,
          };
          this.neighborhoodBannerUntil = this.simTime + 3.8;
        }
      }
    }

    // 1b. Shared single sampleRideHeight() per tick + road-name toast + off-road mud/gravel + Gamusa pickups
    if (!USE_OLD_WORLD && !this.activeInterior && this.simTime - this.lastRoadCheckAt > 0.45) {
      this.lastRoadCheckAt = this.simTime;
      const sample = getPanBazarGraph().sampleRideHeight(this.phys.x, this.phys.z, this.phys.y);
      this.cachedRideSample = { roadName: sample.roadName || 'Pan Bazar', onRoad: sample.onRoad };
      const rName = (sample.roadName || '').trim();
      if (
        sample.onRoad &&
        rName &&
        rName !== 'Unnamed Road' &&
        rName !== 'Off-Road' &&
        rName !== 'Junction' &&
        rName !== this.lastRoadName
      ) {
        const hadPrev = this.lastRoadName.length > 0;
        this.lastRoadName = rName;
        if (hadPrev && this.simTime - this.lastRoadToastAt > 4.5) {
          this.lastRoadToastAt = this.simTime;
          this.showToast(`Turning onto ${this.formatRoadLabel(rName)}`, 'Pan Bazar · Guwahati', 'info');
        }
      }
      // Subtle gravel crunch & mud buildup off-road or in heavy rain
      if (vid !== 'foot' && this.phys.speedTotal > 3.0) {
        if (!sample.onRoad && this.simTime - this.lastGravelAt > 0.45) {
          this.lastGravelAt = this.simTime;
          this.sound.playGravelCrunch();
          this.save.mudLevel = Math.min(1, (this.save.mudLevel ?? 0) + 0.03);
        } else if (this.rainIntensity > 0.45) {
          this.save.mudLevel = Math.min(1, (this.save.mudLevel ?? 0) + 0.008);
        }
      }
      // Hidden golden Gamusa ribbon pickup (#41)
      const gPick = this.panBazarCtrl?.checkGamusaPickup(this.phys.x, this.phys.z, this.save.gamusaCollected ?? []);
      if (gPick) {
        const nextG = [...(this.save.gamusaCollected ?? []), gPick.id];
        this.save.gamusaCollected = nextG;
        this.sound.playPassportStamp();
        const bonus = nextG.length === 10 ? 620 : 120;
        this.addMoneyWithReceipt(`Gamusa: ${gPick.label}`, bonus);
        this.showToast(
          nextG.length === 10 ? 'All 10 Golden Gamusas Found! (+₹620)' : `Collected Gamusa! (${nextG.length}/10 · +₹120)`,
          gPick.label,
          'info',
        );
      }
    }
    if (
      !USE_OLD_WORLD &&
      !this.activeInterior &&
      this.railNetwork &&
      this.phys.speedTotal < 1.2 &&
      this.railNetwork.getNearestClosedCrossingDist(this.phys.x, this.phys.z) < 28 &&
      this.simTime - this.lastCrossingRewardAt > 25
    ) {
      this.lastCrossingRewardAt = this.simTime;
      this.addMoneyWithReceipt('Rail Crossing Safe Stop', 40);
      this.sound.playCoinReward();
      this.showToast('Safe Stop at Rail Crossing (+₹40)', 'Lahe Lahe courtesy bonus', 'info');
    }

    // 2. 0–60 km/h sprint timer (persisted into save + unlocks Sprinter trophy)
    if (vid !== 'foot') {
      if (kmh < 4) {
        this.zeroSixtyStartMs = performance.now();
      } else if (kmh >= 60 && this.zeroSixtyStartMs > 0) {
        const sec = (performance.now() - this.zeroSixtyStartMs) / 1000;
        this.zeroSixtyStartMs = 0;
        if (sec > 0.6 && sec < 20 && (this.zeroSixtyBestSec === null || sec < this.zeroSixtyBestSec)) {
          this.zeroSixtyBestSec = Number(sec.toFixed(1));
          const prevBest = this.save.bestSprintSec;
          if (prevBest === null || prevBest === undefined || this.zeroSixtyBestSec < prevBest) {
            this.save.bestSprintSec = this.zeroSixtyBestSec;
            this.evaluateTrophies();
            this.saveStateNow();
            this.showToast(`0–60 km/h Sprint: ${this.zeroSixtyBestSec.toFixed(1)}s!`, 'New personal record', 'info');
          }
        }
      }
    }

    // 3. Highway & Bridge Speed Traps (old world only)
    if (USE_OLD_WORLD && vid !== 'foot' && kmh >= 40) {
      for (const trap of SPEED_TRAPS) {
        const cd = this.speedTrapCooldowns.get(trap.id) ?? 0;
        if (this.simTime < cd) continue;
        if (
          Math.hypot(this.phys.x - trap.x, this.phys.z - trap.z) < trap.radius &&
          Math.abs(this.phys.y - trap.y) < 6
        ) {
          this.speedTrapCooldowns.set(trap.id, this.simTime + 15);
          const prevBest = this.save.bestSpeedTrapKmh ?? 0;
          if (kmh > prevBest) {
            this.save.bestSpeedTrapKmh = kmh;
            this.save.moneyInr = (this.save.moneyInr ?? 450) + 50;
            this.sound.playCoinReward();
            this.showToast(`New Trap Record: ${kmh} km/h! (+₹50)`, trap.name, 'info');
          } else {
            this.showToast(`${trap.name}: ${kmh} km/h`, `Limit ${trap.speedLimitKmh} km/h · Best ${prevBest} km/h`, 'info');
          }
        }
      }
    }

    // 4. Red-Light E-Challan accountability (only when blowing fast through a red signal > 42 km/h)
    if (vid !== 'foot' && !this.activeInterior && kmh > 42 && this.simTime - this.lastChallanAt > 25 && !this.phys.onBridge && !this.phys.onFlyover) {
      const fx = Math.sin(this.phys.yaw);
      const fz = Math.cos(this.phys.yaw);
      if (USE_OLD_WORLD) {
        for (const sig of SIGNAL_INTERSECTIONS) {
          if (Math.hypot(sig.x - this.phys.x, sig.z - this.phys.z) < 9.5) {
            const axis: 'EW' | 'NS' = Math.abs(fx) >= Math.abs(fz) ? 'EW' : 'NS';
            if (getSignalState(sig, this.simTime, axis) === 'red') {
              this.lastChallanAt = this.simTime;
              this.addMoneyWithReceipt('Red-Light E-Challan', -50);
              this.sound.playChallanBeep();
              this.showToast('Red-Light E-Challan (-₹50)', 'Stop smoothly on Guwahati signals', 'warn');
            }
            break;
          }
        }
      } else if (this.panBazarPitstops) {
        for (const sig of this.panBazarPitstops.signals) {
          if (Math.hypot(sig.x - this.phys.x, sig.z - this.phys.z) < 10.5) {
            const axis: 'EW' | 'NS' = Math.abs(fx) >= Math.abs(fz) ? 'EW' : 'NS';
            if (getPanBazarSignalState(sig, this.simTime, axis) === 'red') {
              this.lastChallanAt = this.simTime;
              this.addMoneyWithReceipt(`E-Challan: ${sig.label}`, -50);
              this.sound.playChallanBeep();
              this.showToast('Red-Light E-Challan (-₹50)', `Ran red light at ${sig.label}`, 'warn');
            }
            break;
          }
        }
      }
    }

    // 5. Drift & Airtime Stunt Combos
    if (vid !== 'foot' && this.phys.grounded && this.phys.slipRatio > 0.45 && this.phys.speedTotal > 9.5) {
      this.driftComboSec += dt;
    } else if (this.driftComboSec >= 1.2) {
      const bonus = Math.min(180, Math.round(this.driftComboSec * 18));
      this.addMoneyWithReceipt('Guwahati Drift Bonus', bonus);
      this.sound.playCoinReward();
      this.showToast(`Clean Guwahati Drift (+₹${bonus})`, `${this.driftComboSec.toFixed(1)}s slide`, 'info');
      this.driftComboSec = 0;
    } else {
      this.driftComboSec = Math.max(0, this.driftComboSec - dt * 2.5);
    }

    if (vid !== 'foot' && !this.phys.grounded) {
      this.airComboSec += dt;
    } else if (this.airComboSec >= 0.65) {
      const bonus = Math.min(160, Math.round(this.airComboSec * 45));
      this.addMoneyWithReceipt('Flyover Airtime Bonus', bonus);
      this.sound.playCoinReward();
      this.showToast(`Flyover Airtime (+₹${bonus})`, `${this.airComboSec.toFixed(1)}s hang time`, 'info');
      this.airComboSec = 0;
    } else {
      this.airComboSec = 0;
    }

    // 6. Nearby Gas Station / Roadside Cha-Ghor Pitstop
    if (!USE_OLD_WORLD && !this.activeInterior && (this.panBazarPitstops || this.assamTeaEstates)) {
      this.pitstopNearby =
        this.panBazarPitstops?.findNearby(
          this.phys.x,
          this.phys.z,
          this.phys.speedTotal,
          this.save.fuelPct ?? 100,
          this.save.damagePct ?? 0,
          vid,
        ) ??
        this.assamTeaEstates?.findNearbyPitstop(this.phys.x, this.phys.z, this.simTime, this.phys.speedTotal) ??
        null;
    } else if (USE_OLD_WORLD) {
      this.pitstopNearby = findNearbyPitstop(
        this.phys.x,
        this.phys.z,
        this.phys.speedTotal,
        this.save.fuelPct ?? 100,
        this.save.damagePct ?? 0,
        vid,
      );
    } else {
      this.pitstopNearby = null;
    }

    // 7. Active Contract Pickup & Drop-off progression (old world; Pan Bazar handled in updatePlayer)
    if (USE_OLD_WORLD && this.activeContract) {
      this.activeContract.elapsedSec += dt;
      if (this.activeContract.stage === 'to_pickup') {
        const dPick = Math.hypot(this.phys.x - this.activeContract.pickupX, this.phys.z - this.activeContract.pickupZ);
        if (dPick < 14.5) {
          this.activeContract.stage = 'to_drop';
          this.sound.playRefuelChime();
          this.setCustomWaypoint(this.activeContract.dropX, this.activeContract.dropZ, `Drop: ${this.activeContract.dropLabel}`);
          this.syncContractBeacon();
          this.showToast(
            `Picked Up ${this.activeContract.clientName}`,
            `Head to ${this.activeContract.dropLabel} (₹${this.activeContract.rewardInr})`,
            'info',
          );
        }
      } else {
        const dDrop = Math.hypot(this.phys.x - this.activeContract.dropX, this.phys.z - this.activeContract.dropZ);
        if (dDrop < 15.5) {
          const totalPay = this.activeContract.rewardInr + this.activeContract.cleanBonusInr;
          this.save.moneyInr = (this.save.moneyInr ?? 450) + totalPay;
          this.save.totalFaresDone = (this.save.totalFaresDone ?? 0) + 1;
          this.sound.playCoinReward();
          const doneTitle = this.activeContract.title;
          this.activeContract = null;
          this.contractRingMesh.visible = false;
          this.contractBeamMesh.visible = false;
          this.clearWaypoint();
          this.availableOffers = generateContractOffers(this.phys.x, this.phys.z, vid);
          this.saveStateNow();
          this.showToast(`Delivered! +₹${totalPay}`, `${doneTitle} complete`, 'info');
        }
      }
    }
  }

  private resolvePlayerObbCollisions(vid: VehicleId): void {
    const ext =
      this.isWaterWorld()
        ? { hw: 0.95, hl: 2.3, h: 1.8 }
        : ENTITY_OBB_EXTENTS[vid];
    const pMinY = this.phys.y;
    const pMaxY = this.phys.y + ext.h;
    const maxR = Math.hypot(ext.hw, ext.hl);

    // 1. Static OBB colliders via O(1) SpatialObbGrid lookup
    const nearObbs = this.staticObbGrid.queryRadius(this.phys.x, this.phys.z, maxR + 14);
    for (const obb of nearObbs) {
      if (!overlapsVertical(pMinY, pMaxY, obb.minY, obb.maxY)) continue;
      if (Math.hypot(this.phys.x - obb.x, this.phys.z - obb.z) > maxR + Math.hypot(obb.hw, obb.hl) + 1) continue;

      if (
        testObbVsObb(
          this.phys.x,
          this.phys.z,
          this.phys.yaw,
          ext.hw,
          ext.hl,
          obb.x,
          obb.z,
          obb.yaw,
          obb.hw,
          obb.hl,
          this.satOut,
        )
      ) {
        applySlidingCollision(
          this.phys,
          this.satOut.mtvX,
          this.satOut.mtvZ,
          this.satOut.depth,
          this.satOut.cornerBias,
          1.0,
          0.12,
          0.92,
        );
        if (obb.kind === 'gate' && this.simTime - this.lastLockedToastAt > 3.2) {
          this.lastLockedToastAt = this.simTime;
          this.showToast('Highway Closed — Expansion Area', 'Unlocking in the next Guwahati update', 'warn');
        }
      }
    }

    // Invisible physics edge containment on elevated bridges & ramps (gentle guide, never snags junction aprons)
    if (!this.activeInterior && this.panBazarWorld && this.phys.y >= 0.68) {
      const clamp = this.panBazarWorld.graph.clampToBridgeEdge(this.phys.x, this.phys.z, this.phys.y, ext.hw);
      if (clamp.clamped) {
        applySlidingCollision(
          this.phys,
          clamp.normalX,
          clamp.normalZ,
          clamp.depth,
          0,
          1.0,
          0.04,
          0.985,
        );
      }
    }

    // 3. Dynamic AI Traffic OBBs (exterior roads only — never inside landmark interiors or boating world)
    if (!this.activeInterior) {
      for (const v of this.traffic) {
        const vExt = ENTITY_OBB_EXTENTS[v.kind];
        const vMinY = v.y;
        const vMaxY = v.y + vExt.h;
        if (!overlapsVertical(pMinY, pMaxY, vMinY, vMaxY)) continue;
        if (Math.hypot(this.phys.x - v.x, this.phys.z - v.z) > maxR + Math.hypot(vExt.hw, vExt.hl) + 0.5) continue;

        if (
          testObbVsObb(
            this.phys.x,
            this.phys.z,
            this.phys.yaw,
            ext.hw,
            ext.hl,
            v.x,
            v.z,
            v.yaw,
            vExt.hw,
            vExt.hl,
            this.satOut,
          )
        ) {
          // Heavier bus pushes player out slightly more; nimble bike/car splits cleanly
          const share = v.kind === 'bus' ? 0.92 : 0.78;
          applySlidingCollision(
            this.phys,
            this.satOut.mtvX,
            this.satOut.mtvZ,
            this.satOut.depth,
            this.satOut.cornerBias,
            share,
            0.1,
            0.93,
          );
          v.x -= this.satOut.mtvX * this.satOut.depth * (1 - share);
          v.z -= this.satOut.mtvZ * this.satOut.depth * (1 - share);
          v.speed *= 0.78;
          v.honkCooldown = 0.6;
        }
      }
      if (this.panBazarLiving) {
        for (const v of this.panBazarLiving.vehicles) {
          const vExt = ENTITY_OBB_EXTENTS[v.kind];
          if (!overlapsVertical(pMinY, pMaxY, v.y, v.y + vExt.h)) continue;
          if (Math.hypot(this.phys.x - v.x, this.phys.z - v.z) > maxR + Math.hypot(vExt.hw, vExt.hl) + 0.5) continue;
          if (
            testObbVsObb(
              this.phys.x,
              this.phys.z,
              this.phys.yaw,
              ext.hw,
              ext.hl,
              v.x,
              v.z,
              v.yaw,
              vExt.hw,
              vExt.hl,
              this.satOut,
            )
          ) {
            const share = v.kind === 'bus' ? 0.92 : 0.78;
            applySlidingCollision(
              this.phys,
              this.satOut.mtvX,
              this.satOut.mtvZ,
              this.satOut.depth,
              this.satOut.cornerBias,
              share,
              0.1,
              0.93,
            );
            v.speed *= 0.3;
          }
        }
      }
      // Solid physical collision against moving NFR locomotives, passenger coaches & freight wagons
      if (this.railNetwork && !this.activeInterior) {
        for (const tc of this.railNetwork.trainColliders) {
          if (!overlapsVertical(pMinY, pMaxY, 0, tc.h)) continue;
          const tcR = Math.hypot(tc.hw, tc.hl);
          if (Math.hypot(this.phys.x - tc.x, this.phys.z - tc.z) > maxR + tcR + 0.6) continue;
          if (
            testObbVsObb(
              this.phys.x,
              this.phys.z,
              this.phys.yaw,
              ext.hw,
              ext.hl,
              tc.x,
              tc.z,
              tc.yaw,
              tc.hw,
              tc.hl,
              this.satOut,
            )
          ) {
            applySlidingCollision(
              this.phys,
              this.satOut.mtvX,
              this.satOut.mtvZ,
              this.satOut.depth + 0.12,
              this.satOut.cornerBias,
              1.0, // Train is unstoppable — player bounces/slides firmly outside carriage
              0.22,
              0.55,
            );
            this.phys.scrapeImpulse = Math.max(this.phys.scrapeImpulse, vid === 'foot' ? 2.8 : 9.5);
            if (this.simTime - this.lastRailBellAt > 1.8) {
              this.lastRailBellAt = this.simTime;
              this.showToast('Solid NFR Train Barrier!', 'Wait behind the level crossing gate', 'warn');
            }
          }
        }
      }
    }

    // Audio, spark, damage & clean-delivery penalty when glancing/scraping at speed
    if (this.phys.scrapeImpulse > 2.2) {
      this.camShake = Math.min(0.45, this.phys.scrapeImpulse * 0.025);
      if (vid !== 'foot' && !this.activeInterior) {
        this.spawnScrapeSparks(this.satOut.contactX || this.phys.x, this.phys.y, this.satOut.contactZ || this.phys.z, 6);
      }
      if (vid !== 'foot' && !this.activeInterior && this.phys.scrapeImpulse > 6.5) {
        const dmgAdd = Math.min(14, (this.phys.scrapeImpulse - 6.0) * 0.72);
        this.save.damagePct = Math.min(100, Number(((this.save.damagePct ?? 0) + dmgAdd).toFixed(1)));
        const shieldHit = dmgAdd * 0.85;
        if (this.armorPct > 0) {
          const absorbed = Math.min(this.armorPct, shieldHit);
          this.armorPct = Math.max(0, this.armorPct - absorbed);
          this.healthPct = Math.max(15, this.healthPct - (shieldHit - absorbed));
        } else {
          this.healthPct = Math.max(15, this.healthPct - shieldHit);
        }
        if (this.save.sandboxMode && dmgAdd > 11 && this.wantedLevel < 5) {
          this.wantedLevel = Math.min(5, this.wantedLevel + 1);
          this.wantedCoolTimer = 18;
        }
        if (this.activeContract && this.activeContract.stage === 'to_drop') {
          this.activeContract.cleanBonusInr = Math.max(0, this.activeContract.cleanBonusInr - 15);
        }
      }
      if (this.simTime - this.lastScrapeSoundAt > 0.16 && !this.activeInterior) {
        this.lastScrapeSoundAt = this.simTime;
        if (this.phys.scrapeImpulse > 10) {
          this.sound.playBump(Math.min(1, this.phys.scrapeImpulse / 24));
        } else {
          this.sound.playScrape(Math.min(1, this.phys.scrapeImpulse / 14));
        }
      }
    }
  }

  private syncPlayerMesh(vid: VehicleId, dt: number, throttle: number): void {
    if (this.isWaterWorld()) {
      this.ensurePlayerBoatRig();
      if (this.playerBoatRig) {
        this.playerBoatRig.group.visible = true;
        this.playerBoatRig.group.position.set(
          this.phys.x,
          this.phys.y + Math.sin(this.simTime * 2.2) * 0.055,
          this.phys.z,
        );
        this.playerBoatRig.group.rotation.order = 'YXZ';
        this.playerBoatRig.group.rotation.set(
          this.phys.pitch + Math.sin(this.simTime * 1.6) * 0.02,
          this.phys.yaw,
          this.phys.roll + Math.cos(this.simTime * 1.4) * 0.025,
        );
        const wakeScale = Math.min(1.6, Math.max(0.05, this.phys.speedTotal / 5.5));
        this.playerBoatRig.wakeL.scale.set(0.5 + wakeScale * 0.5, 1, wakeScale);
        this.playerBoatRig.wakeR.scale.set(0.5 + wakeScale * 0.5, 1, wakeScale);
        // Spin pedalo side paddle wheels smoothly with forward/reverse velocity
        for (const pw of this.playerBoatRig.paddles) {
          pw.rotation.x += this.phys.speedForward * dt * 2.2;
        }
      }
      this.headlightL.intensity = 0;
      this.headlightR.intensity = 0;
      this.brakeGlowLight.intensity = 0;
      return;
    }
    if (vid === 'foot') {
      this.charRig.group.position.set(this.phys.x, this.phys.y, this.phys.z);
      this.charRig.group.rotation.set(0, this.phys.yaw, 0);

      const speed = this.phys.speedTotal;
      if (speed > 0.25 && this.phys.grounded) {
        this.playerWalkCycle += dt * (4.5 + speed * 0.9);
        const s = Math.sin(this.playerWalkCycle);
        const c = Math.cos(this.playerWalkCycle);
        this.charRig.leftLeg.rotation.x = s * 0.58;
        this.charRig.rightLeg.rotation.x = -s * 0.58;
        this.charRig.leftKnee.rotation.x = Math.max(0, -c * 0.65);
        this.charRig.rightKnee.rotation.x = Math.max(0, c * 0.65);
        this.charRig.leftArm.rotation.x = -s * 0.44;
        this.charRig.rightArm.rotation.x = s * 0.44;
        this.charRig.torsoGroup.position.y = 0.8 + Math.abs(c) * 0.045;
      } else {
        this.charRig.leftLeg.rotation.x *= 0.82;
        this.charRig.rightLeg.rotation.x *= 0.82;
        this.charRig.leftArm.rotation.x *= 0.82;
        this.charRig.rightArm.rotation.x *= 0.82;
        this.charRig.torsoGroup.position.y = 0.8 + Math.sin(this.simTime * 2.1) * 0.008;
      }
      if (this.charRig.umbrella) {
        this.charRig.umbrella.visible = this.rainIntensity > 0.35;
      }
      if (this.playerContactShadow) {
        this.playerContactShadow.position.set(this.phys.x, this.phys.y + 0.04, this.phys.z);
        this.playerContactShadow.rotation.y = this.phys.yaw;
        this.playerContactShadow.scale.set(1.1, 1, 1.0);
      }
      this.headlightL.intensity = 0;
      this.headlightR.intensity = 0;
      this.brakeGlowLight.intensity = 0;
      return;
    }

    const rig = this.vehicleRigs[vid];
    if (!rig) return;
    const spec = VEHICLE_CATALOG[vid];
    const isCar = spec.category === 'cars';
    const isFpv = this.settings.cameraMode === 'first_person' && !this.photoMode;

    rig.group.position.set(this.phys.x, this.phys.y + this.phys.heave, this.phys.z);
    if (this.playerContactShadow) {
      const ext = ENTITY_OBB_EXTENTS[vid];
      this.playerContactShadow.position.set(this.phys.x, this.phys.y + 0.035, this.phys.z);
      this.playerContactShadow.rotation.y = this.phys.yaw;
      this.playerContactShadow.scale.set(ext.hw * 2.55, 1, ext.hl * 2.35);
    }
    rig.group.rotation.order = 'YXZ';
    const stuntRoll = this.turboAutoActive && Math.abs(this.phys.steerAngle) > 0.16 && this.phys.speedTotal > 8 ? Math.sign(this.phys.steerAngle) * 0.42 : 0;
    rig.group.rotation.set(this.phys.pitch, this.phys.yaw, this.phys.roll + stuntRoll);

    // Smooth spring-eased door-opening & trunk-closing animations on active & parked vehicles
    const doorAng = this.doorAnimSec > 0 ? Math.sin(Math.min(1, this.doorAnimSec / 1.25) * Math.PI) * 1.08 : 0;
    const trunkAng = this.trunkAnimSec > 0 ? Math.sin(Math.min(1, this.trunkAnimSec / 2.0) * Math.PI) * -0.95 : 0;
    if (rig.leftDoorPivot) {
      rig.leftDoorPivot.rotation.y = THREE.MathUtils.damp(rig.leftDoorPivot.rotation.y, doorAng, 9, dt);
    }
    if (rig.trunkPivot) {
      rig.trunkPivot.rotation.x = THREE.MathUtils.damp(rig.trunkPivot.rotation.x, trunkAng, 8, dt);
    }
    if (this.parkedRig?.leftDoorPivot) {
      this.parkedRig.leftDoorPivot.rotation.y = THREE.MathUtils.damp(this.parkedRig.leftDoorPivot.rotation.y, doorAng, 9, dt);
    }
    if (this.parkedRig?.trunkPivot) {
      this.parkedRig.trunkPivot.rotation.x = THREE.MathUtils.damp(this.parkedRig.trunkPivot.rotation.x, trunkAng, 8, dt);
    }

    // Spin wheels proportionally + front wheel steering pivot + independent 4-corner suspension travel
    for (const w of rig.wheels) {
      w.rotation.x += this.phys.speedForward * dt * 2.6;
    }
    for (const sp of rig.frontSteerPivots) {
      sp.rotation.y = this.phys.steerAngle;
    }
    if (rig.steerWheel) {
      if (isCar) {
        rig.steerWheel.rotation.z = this.phys.steerAngle * 2.2;
      } else {
        rig.steerWheel.rotation.y = this.phys.steerAngle * 0.92;
      }
    }
    if (rig.riderGroup) {
      rig.riderGroup.visible = !isFpv;
      if (!isFpv && (spec.drivetrain === '2wheel' || vid === 'cycle')) {
        rig.riderGroup.rotation.z = Math.max(-0.2, Math.min(0.2, this.phys.steerAngle * 0.35));
      }
    }
    if (rig.passengerGroup) {
      const sway = Math.max(-0.14, Math.min(0.14, -this.phys.yawRate * 0.14));
      const bounce = Math.sin(this.simTime * 8.5) * Math.min(0.032, this.phys.speedTotal * 0.004);
      rig.passengerGroup.rotation.z = sway;
      rig.passengerGroup.position.y = bounce;
    }
    if (rig.pullerRig) {
      const spd = Math.abs(this.phys.speedForward);
      if (spd > 0.2) {
        const phase = this.simTime * (5.2 + spd * 1.45);
        const s = Math.sin(phase);
        const c = Math.cos(phase);
        rig.pullerRig.leftLeg.rotation.x = s * 0.65;
        rig.pullerRig.rightLeg.rotation.x = -s * 0.65;
        rig.pullerRig.leftKnee.rotation.x = Math.max(0, -c * 0.72);
        rig.pullerRig.rightKnee.rotation.x = Math.max(0, c * 0.72);
        rig.pullerRig.leftArm.rotation.x = 0.62 - s * 0.16;
        rig.pullerRig.rightArm.rotation.x = 0.62 + s * 0.16;
        rig.pullerRig.torsoGroup.position.y = 0.8 + Math.abs(c) * 0.055;
      } else {
        rig.pullerRig.leftLeg.rotation.x *= 0.8;
        rig.pullerRig.rightLeg.rotation.x *= 0.8;
        rig.pullerRig.leftArm.rotation.x = 0.65;
        rig.pullerRig.rightArm.rotation.x = 0.65;
        rig.pullerRig.torsoGroup.position.y = 0.8 + Math.sin(this.simTime * 2.2) * 0.008;
      }
    }

    const wc = this.phys.wheelCompress;
    const fTravel = (wc[0] + wc[1]) * 0.5;
    const rTravel = (wc[2] + wc[3]) * 0.5;
    for (let wi = 0; wi < rig.wheelMounts.length; wi++) {
      const mount = rig.wheelMounts[wi];
      const baseY = rig.wheelRestY[wi] ?? mount.position.y;
      const offset =
        isCar && rig.wheelMounts.length === 4
          ? wc[wi]
          : wi < (rig.wheelMounts.length === 2 ? 1 : rig.wheelMounts.length === 3 ? 1 : 2)
            ? fTravel
            : rTravel;
      mount.position.y = baseY + Math.max(-0.08, Math.min(0.11, offset));
    }

    // Headlights, brake lights & turn blinkers
    const hlColor = this.headlightsOn ? 0xfff8dc : 0x5c5b53;
    for (const m of rig.headlights) m.color.setHex(hlColor);

    const braking = (throttle < -0.05 && this.phys.speedForward > 0.5) || this.keys.has('Space');
    const brColor = braking ? 0xff2b2b : 0x6e1818;
    for (const m of rig.brakeLights) m.color.setHex(brColor);

    if (braking && !this.isSoftwareGl && this.settings.graphicsQuality !== 'low') {
      const fx = Math.sin(this.phys.yaw);
      const fz = Math.cos(this.phys.yaw);
      const rearDist = isCar ? ENTITY_OBB_EXTENTS[vid].hl : 1.15;
      this.brakeGlowLight.position.set(this.phys.x - fx * rearDist, this.phys.y + 0.68, this.phys.z - fz * rearDist);
      this.brakeGlowLight.intensity = 3.2;
    } else {
      this.brakeGlowLight.intensity = 0;
    }

    const blinkOn = Math.sin(this.simTime * 7.5) > 0;
    const anyBlinkActive = this.hazardsOn || this.indicator !== 'none';
    if (anyBlinkActive && blinkOn !== this.prevBlinkPulse) {
      this.sound.playBlinkerTick(blinkOn);
    }
    this.prevBlinkPulse = blinkOn;

    const leftLit = (this.hazardsOn || this.indicator === 'left') && blinkOn;
    const rightLit = (this.hazardsOn || this.indicator === 'right') && blinkOn;
    for (const m of rig.leftBlinkers) {
      m.color.setHex(leftLit ? 0xffb822 : 0x5a4318);
    }
    for (const m of rig.rightBlinkers) {
      m.color.setHex(rightLit ? 0xffb822 : 0x5a4318);
    }

    // Monsoon windshield wipers sweep
    if (rig.wipers && rig.wipers.length > 0) {
      const wipeAng = this.rainIntensity > 0.2 ? Math.sin(this.simTime * 5.2) * 0.56 : 0;
      for (const wp of rig.wipers) {
        wp.rotation.z = wipeAng;
      }
    }

    // Dynamic headlight SpotLights
    if (this.headlightsOn && !this.isSoftwareGl && this.settings.graphicsQuality !== 'low') {
      const fx = Math.sin(this.phys.yaw);
      const fz = Math.cos(this.phys.yaw);
      const rx = Math.cos(this.phys.yaw);
      const rz = -Math.sin(this.phys.yaw);
      const hlOff = isCar ? 0.62 : vid === 'auto' || vid === 'toto' ? 0.36 : 0;
      const fwdZ = isCar ? ENTITY_OBB_EXTENTS[vid].hl - 0.15 : 1.15;

      this.headlightL.position.set(this.phys.x - rx * hlOff + fx * fwdZ, this.phys.y + 0.85, this.phys.z - rz * hlOff + fz * fwdZ);
      this.headlightR.position.set(this.phys.x + rx * hlOff + fx * fwdZ, this.phys.y + 0.85, this.phys.z + rz * hlOff + fz * fwdZ);
      this.headlightTargetL.position.set(this.phys.x - rx * hlOff + fx * 26, this.phys.y - 0.5, this.phys.z - rz * hlOff + fz * 26);
      this.headlightTargetR.position.set(this.phys.x + rx * hlOff + fx * 26, this.phys.y - 0.5, this.phys.z + rz * hlOff + fz * 26);
      this.headlightL.intensity = isCar ? 42 : vid === 'hand_rickshaw' || vid === 'cycle' ? 22 : 34;
      this.headlightR.intensity = hlOff > 0 ? 42 : 0;
    } else {
      this.headlightL.intensity = 0;
      this.headlightR.intensity = 0;
    }
  }

  private updateTraffic(dt: number): void {
    const activeCount = this.activeTrafficCount();
    for (let i = 0; i < activeCount; i++) {
      const v = this.traffic[i];
      const edge = EDGE_MAP.get(v.edgeId);
      if (!edge) continue;
      const edgeLen = Math.max(10, getEdgeLength(v.edgeId));
      const vExt = ENTITY_OBB_EXTENTS[v.kind];

      let targetSpeed = v.maxSpeed * (1 - this.rainIntensity * 0.16);
      v.stopping = false;
      v.targetLaneOffset = v.baseLaneOffset;

      // Red traffic signal & roundabout entry yield checks near upcoming junction
      const targetNodeId = v.forward ? edge.to : edge.from;
      const node = NODE_MAP.get(targetNodeId);
      if (node) {
        const dNode = Math.hypot(node.x - v.x, node.z - v.z);
        if (node.type === 'signal' && dNode < 19 && dNode > 3) {
          const sig = SIGNAL_INTERSECTIONS.find((s) => s.nodeId === node.id);
          if (sig) {
            const pt = evaluateEdgeAt(v.edgeId, v.t);
            const axis: 'EW' | 'NS' = Math.abs(pt.tx) >= Math.abs(pt.tz) ? 'EW' : 'NS';
            if (getSignalState(sig, this.simTime, axis) !== 'green') {
              targetSpeed = 0;
              v.stopping = true;
            }
          }
        } else if (node.type === 'rotary' && dNode < 22 && dNode > 4) {
          targetSpeed = Math.min(targetSpeed, 7.5);
        }
      }

      // Check headway ahead along same direction (player + other traffic) using OBB-aware spacing
      const fx = Math.sin(v.yaw);
      const fz = Math.cos(v.yaw);
      const dPx = this.phys.x - v.x;
      const dPz = this.phys.z - v.z;
      const fwdP = dPx * fx + dPz * fz;
      const latP = Math.abs(-dPx * fz + dPz * fx);
      const pExt = ENTITY_OBB_EXTENTS[this.save.activeVehicle];
      if (
        this.phase === 'playing' &&
        overlapsVertical(v.y, v.y + vExt.h, this.phys.y, this.phys.y + pExt.h) &&
        fwdP > 0 &&
        fwdP < vExt.hl + pExt.hl + 7.0 &&
        latP < vExt.hw + pExt.hw + 0.55
      ) {
        targetSpeed = 0;
        v.stopping = true;
        if (v.honkCooldown <= 0 && fwdP < vExt.hl + pExt.hl + 3.5) {
          v.honkCooldown = 4.2 + Math.random() * 2;
          if (v.kind === 'bus') this.sound.playBusAirHorn();
        }
      }

      for (let j = 0; j < activeCount; j++) {
        if (i === j) continue;
        const o = this.traffic[j];
        const oExt = ENTITY_OBB_EXTENTS[o.kind];
        if (!overlapsVertical(v.y, v.y + vExt.h, o.y, o.y + oExt.h)) continue;
        const dx = o.x - v.x;
        const dz = o.z - v.z;
        const dSq = dx * dx + dz * dz;
        if (dSq > 196) continue; // > 14m early out
        const fwd = dx * fx + dz * fz;
        const lat = Math.abs(-dx * fz + dz * fx);

        // Same-direction headway & passing shift (never cross into central median on divided roads)
        if (fwd > 0 && fwd < vExt.hl + oExt.hl + 6.5 && lat < vExt.hw + oExt.hw + 0.55) {
          if (edge.surface === 'divided' && v.maxSpeed > o.speed + 1.5 && fwd > vExt.hl + oExt.hl + 2.2) {
            v.targetLaneOffset = v.baseLaneOffset > 3.2 ? Math.max(2.05, v.baseLaneOffset - 1.3) : v.baseLaneOffset + 1.3;
          } else {
            targetSpeed = Math.min(targetSpeed, o.speed * 0.85);
            if (fwd < vExt.hl + oExt.hl + 2.8) targetSpeed = 0;
          }
        } else if (fwd > -0.5 && fwd < vExt.hl + oExt.hl + 7.5 && lat < vExt.hw + oExt.hl + 1.8) {
          // Cross-traffic intersection yield (higher speed / lower index yields to prevent pass-through)
          const oFx = Math.sin(o.yaw);
          const oFz = Math.cos(o.yaw);
          if (Math.abs(fx * oFx + fz * oFz) < 0.7 && (o.speed > v.speed + 0.4 || j < i)) {
            targetSpeed = 0;
            v.stopping = true;
          }
        }
      }

      if (v.honkCooldown > 0) v.honkCooldown -= dt;
      if (v.hornNudgeTimer > 0) v.hornNudgeTimer = Math.max(0, v.hornNudgeTimer - dt);
      const minSafeLane = edge.surface === 'divided' ? 2.0 : 1.35;
      const desiredLane = Math.max(minSafeLane, v.targetLaneOffset + (v.hornNudgeTimer > 0 ? v.hornNudge : 0));
      v.laneOffset += (desiredLane - v.laneOffset) * Math.min(1, dt * 4.5);
      v.speed += (targetSpeed - v.speed) * Math.min(1, dt * (targetSpeed < v.speed ? 6.5 : 2.6));

      v.t += ((v.forward ? 1 : -1) * v.speed * dt) / edgeLen;

      if (v.t >= 0.99 || v.t <= 0.01) {
        const endNodeId = v.t >= 0.99 ? edge.to : edge.from;
        const nextOptions = (ADJACENCY.get(endNodeId) || []).filter((eid) => {
          if (eid === v.edgeId) return false;
          const ne = EDGE_MAP.get(eid);
          if (!ne) return false;
          if ((v.kind === 'bus' || v.kind === 'toto') && ne.elevated && ne.surface !== 'bridge') return false;
          return true;
        });
        if (nextOptions.length > 0) {
          const nextId = nextOptions[Math.floor(Math.random() * nextOptions.length)];
          const ne = EDGE_MAP.get(nextId)!;
          const oldFx = Math.sin(v.yaw);
          const oldFz = Math.cos(v.yaw);
          const nextForward = ne.from === endNodeId;
          const nextPt = evaluateEdgeAt(nextId, nextForward ? 0.04 : 0.96);
          const nfx = nextForward ? nextPt.tx : -nextPt.tx;
          const nfz = nextForward ? nextPt.tz : -nextPt.tz;
          const turnCross = oldFx * nfz - oldFz * nfx;
          if (Math.abs(turnCross) > 0.28) {
            v.blinkerDir = turnCross > 0 ? 'left' : 'right';
            v.blinkerTimer = 2.6;
          }
          v.edgeId = nextId;
          v.forward = nextForward;
          v.t = v.forward ? 0.02 : 0.98;
          v.baseLaneOffset = ne.surface === 'divided' ? Math.max(2.15, ne.width * 0.24) : Math.max(1.65, ne.width * 0.24);
          v.targetLaneOffset = v.baseLaneOffset;
          v.laneOffset = v.baseLaneOffset;
        } else {
          // Clean U-turn at dead-end stub or locked highway exit
          v.forward = !v.forward;
          v.t = Math.max(0.02, Math.min(0.98, v.t));
        }
      }

      if (v.blinkerTimer > 0) {
        v.blinkerTimer -= dt;
        if (v.blinkerTimer <= 0) v.blinkerDir = 'none';
      }

      const pt = evaluateEdgeAt(v.edgeId, v.t);
      const side = v.forward ? 1 : -1;
      v.x = pt.x + pt.nx * side * v.laneOffset;
      v.y = pt.y;
      v.z = pt.z + pt.nz * side * v.laneOffset;
      const targetYaw = Math.atan2(v.forward ? pt.tx : -pt.tx, v.forward ? pt.tz : -pt.tz);
      let dYaw = targetYaw - v.yaw;
      while (dYaw > Math.PI) dYaw -= Math.PI * 2;
      while (dYaw < -Math.PI) dYaw += Math.PI * 2;
      v.yaw += dYaw * Math.min(1, dt * 8);

      v.rig.group.position.set(v.x, v.y, v.z);
      v.rig.group.rotation.set(0, v.yaw, 0);
      for (const w of v.rig.wheels) {
        w.rotation.x += v.speed * dt * 2.5;
      }
      const steerVis = Math.max(-0.36, Math.min(0.36, dYaw * 1.4));
      for (const sp of v.rig.frontSteerPivots) {
        sp.rotation.y = steerVis;
      }
      if (v.rig.passengerGroup) {
        v.rig.passengerGroup.rotation.z = Math.max(-0.12, Math.min(0.12, -dYaw * 0.85));
      }
      const brColor = v.stopping ? 0xff2b2b : 0x6e1818;
      for (const bl of v.rig.brakeLights) bl.color.setHex(brColor);
      const hlColor = this.headlightsOn ? 0xfff5cc : 0x777368;
      for (const hl of v.rig.headlights) hl.color.setHex(hlColor);

      const tBlinkPulse = v.blinkerDir !== 'none' && Math.sin(this.simTime * 7.5 + i) > 0;
      for (const lb of v.rig.leftBlinkers) {
        lb.color.setHex(v.blinkerDir === 'left' && tBlinkPulse ? 0xffb822 : 0x5a4318);
      }
      for (const rb of v.rig.rightBlinkers) {
        rb.color.setHex(v.blinkerDir === 'right' && tBlinkPulse ? 0xffb822 : 0x5a4318);
      }
    }

    // Physical AI-vs-AI OBB separation so vehicles never overlap or ghost through each other
    for (let i = 0; i < activeCount; i++) {
      const a = this.traffic[i];
      const aExt = ENTITY_OBB_EXTENTS[a.kind];
      for (let j = i + 1; j < activeCount; j++) {
        const b = this.traffic[j];
        const bExt = ENTITY_OBB_EXTENTS[b.kind];
        if (!overlapsVertical(a.y, a.y + aExt.h, b.y, b.y + bExt.h)) continue;
        if (Math.hypot(a.x - b.x, a.z - b.z) > aExt.hl + bExt.hl + 1.5) continue;
        if (testObbVsObb(a.x, a.z, a.yaw, aExt.hw, aExt.hl, b.x, b.z, b.yaw, bExt.hw, bExt.hl, this.satOut)) {
          const push = this.satOut.depth * 0.52;
          a.x += this.satOut.mtvX * push;
          a.z += this.satOut.mtvZ * push;
          b.x -= this.satOut.mtvX * push;
          b.z -= this.satOut.mtvZ * push;
          a.speed *= 0.65;
          b.speed *= 0.65;
          a.rig.group.position.set(a.x, a.y, a.z);
          b.rig.group.position.set(b.x, b.y, b.z);
        }
      }
    }
  }

  private updateParticles(dt: number): void {
    for (const sp of this.sparks) {
      if (sp.life <= 0) continue;
      sp.life -= dt;
      if (sp.life <= 0) {
        sp.mesh.visible = false;
        continue;
      }
      sp.vy -= 18 * dt;
      sp.mesh.position.x += sp.vx * dt;
      sp.mesh.position.y += sp.vy * dt;
      sp.mesh.position.z += sp.vz * dt;
    }

    for (const wp of this.sprayParticles) {
      if (wp.life <= 0) continue;
      wp.life -= dt;
      if (wp.life <= 0) {
        wp.mesh.visible = false;
        continue;
      }
      wp.vy -= 9.5 * dt;
      wp.mesh.position.x += wp.vx * dt;
      wp.mesh.position.y += wp.vy * dt;
      wp.mesh.position.z += wp.vz * dt;
    }

    for (const sm of this.smokeParticles) {
      if (sm.life <= 0) continue;
      sm.life -= dt;
      if (sm.life <= 0) {
        sm.mesh.visible = false;
        continue;
      }
      sm.vy += 1.4 * dt;
      sm.mesh.position.x += sm.vx * dt;
      sm.mesh.position.y += sm.vy * dt;
      sm.mesh.position.z += sm.vz * dt;
    }
  }

  private updateCamera(dt: number): void {
    if (this.photoMode) {
      this.speedStreaks.visible = false;
      this.camera.fov = this.photoFov;
      this.camera.updateProjectionMatrix();
      const targetY = this.phys.y + 1.25;
      const cx = this.phys.x + Math.sin(this.photoYaw) * Math.cos(this.photoPitch) * this.photoDist;
      const cy = targetY + Math.sin(this.photoPitch) * this.photoDist;
      const cz = this.phys.z + Math.cos(this.photoYaw) * Math.cos(this.photoPitch) * this.photoDist;
      const floorY = (USE_OLD_WORLD ? rideHeightAt(cx, cz, cy).y : getPanBazarGraph().sampleRideHeight(cx, cz, cy).y) + 0.55;
      this.camera.position.set(cx, Math.max(floorY, cy), cz);
      this.camera.lookAt(this.phys.x, targetY, this.phys.z);
      return;
    }

    const vid = this.save.activeVehicle;
    const isFoot = vid === 'foot';

    // Gentle auto-follow behind moving vehicle (yields briefly while using Mouse Gyro, plus Q look-back)
    const lookBack = !isFoot && this.keys.has('KeyQ');
    const recentlyLooked = this.settings.mouseGyro && this.simTime - this.lastGyroLookTime < 1.8;
    if (!isFoot && !this.dragActive && (lookBack || (!recentlyLooked && Math.abs(this.phys.speedForward) > 2.0))) {
      const targetCamYaw = lookBack
        ? this.phys.yaw
        : this.phys.speedForward >= 0
          ? this.phys.yaw + Math.PI
          : this.phys.yaw;
      let diff = targetCamYaw - this.camYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.camYaw += diff * Math.min(1, dt * (lookBack ? 12 : 3.1));
    }

    if (this.settings.cameraMode === 'first_person' || this.settings.cameraMode === 'hood') {
      this.speedStreaks.visible = false;
      const specFpv = VEHICLE_CATALOG[vid];
      const isCarFpv = specFpv.category === 'cars';
      const isHood = this.settings.cameraMode === 'hood' && !isFoot;
      // Hide redundant player exterior body mesh on foot FPP to avoid clipping & reduce overdraw
      if (isFoot) this.charRig.group.visible = false;

      const eyeY = isHood
        ? isCarFpv
          ? vid === 'car_suv' || vid === 'car_mpv' || vid === 'car_pickup'
            ? 1.32
            : vid === 'car_coupe'
              ? 0.92
              : 1.08
          : 1.18
        : isFoot
          ? 1.62
          : vid === 'hand_rickshaw'
            ? 1.38
            : vid === 'toto'
              ? 1.46
              : vid === 'auto'
                ? 1.48
                : isCarFpv
                  ? vid === 'car_suv' || vid === 'car_mpv' || vid === 'car_pickup'
                    ? 1.54
                    : vid === 'car_coupe'
                      ? 1.09
                      : 1.25
                  : 1.34;
      const fwdDist = isHood
        ? isCarFpv
          ? ENTITY_OBB_EXTENTS[vid].hl * 0.44
          : 0.62
        : isFoot
          ? 0.12
          : vid === 'hand_rickshaw'
            ? -0.24
            : vid === 'toto' || vid === 'auto'
              ? 0.18
              : isCarFpv
                ? -0.18
                : -0.08;
      const fx = Math.sin(this.phys.yaw);
      const fz = Math.cos(this.phys.yaw);
      const rx = Math.cos(this.phys.yaw);
      const rz = -Math.sin(this.phys.yaw);
      const latSeat = !isHood && isCarFpv && vid !== 'car_jeep' ? -0.35 : 0;
      const fpX = this.phys.x + fx * fwdDist + rx * latSeat;
      const fpY = this.phys.y + this.phys.heave + eyeY;
      const fpZ = this.phys.z + fz * fwdDist + rz * latSeat;
      this.camPos.x = THREE.MathUtils.damp(this.camPos.x, fpX, 22, dt);
      this.camPos.y = THREE.MathUtils.damp(this.camPos.y, fpY, 22, dt);
      this.camPos.z = THREE.MathUtils.damp(this.camPos.z, fpZ, 22, dt);
      this.camVel.set(0, 0, 0);
      this.camera.position.copy(this.camPos);
      // Speed-based FOV scaling in first-person / hood view as well
      const fpSpeedRatio = Math.min(1, this.phys.speedTotal / 44);
      const fpTargetFov = isFoot ? 56 : isHood ? 58 + fpSpeedRatio * 12 : isCarFpv ? 66 + fpSpeedRatio * 8 : 57 + fpSpeedRatio * 9;
      if (Math.abs(this.camera.fov - fpTargetFov) > 0.1) {
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, fpTargetFov, 5.5, dt);
        this.camera.updateProjectionMatrix();
        this.csm?.updateFrustums();
      }
      const lookYaw = isFoot ? this.camYaw + Math.PI : lookBack ? this.phys.yaw + Math.PI : this.phys.yaw;
      const cockpitTilt = !isFoot && !isHood && isCarFpv ? -1.4 : 0;
      this.camera.lookAt(
        fpX + Math.sin(lookYaw) * 18,
        fpY + cockpitTilt + (0.34 - this.camPitch) * 6 + Math.sin(this.phys.pitch) * 12,
        fpZ + Math.cos(lookYaw) * 18,
      );
      if (!isFoot && Math.abs(this.phys.roll) > 0.001) {
        this.camera.rotateZ(this.phys.roll * 0.45);
      }
      return;
    }

    if (isFoot && this.charRig.group.visible === false && this.save.activeVehicle === 'foot') {
      this.charRig.group.visible = true;
    }

    const speedRatio = Math.min(1, this.phys.speedTotal / 44);
    const speedKmh = this.phys.speedTotal * 3.6;
    const altVista = !isFoot && this.phys.y > 10 ? Math.min(1, (this.phys.y - 10) / 22) : 0;
    const isCloseCam = this.settings.cameraMode === 'close';

    // Detect bridge deck overhead at the car or slightly behind it toward the chase camera
    let deckUnderNow = false;
    let overheadDeckBottomY = Infinity;
    if (!isFoot && !USE_OLD_WORLD) {
      const g = getPanBazarGraph();
      const probeCar = g.getOverheadBridgeClearance(this.phys.x, this.phys.z, this.phys.y);
      const backX = this.phys.x + Math.sin(this.camYaw) * 4.8;
      const backZ = this.phys.z + Math.cos(this.camYaw) * 4.8;
      const probeBack = g.getOverheadBridgeClearance(backX, backZ, this.phys.y);
      if (probeCar.underBridge || probeBack.underBridge) {
        deckUnderNow = true;
        overheadDeckBottomY = Math.min(
          probeCar.underBridge ? probeCar.deckBottomY : Infinity,
          probeBack.underBridge ? probeBack.deckBottomY : Infinity,
        );
        this.lastDeckBottomY = overheadDeckBottomY;
      }
    }
    // Smooth asymmetric blend: dip promptly under deck, ease gently back after leaving (no flicker)
    const blendRate = deckUnderNow ? 4.5 : 2.1;
    this.underBridgeCamBlend += ((deckUnderNow ? 1 : 0) - this.underBridgeCamBlend) * Math.min(1, dt * blendRate);
    const ub = this.underBridgeCamBlend;

    const normalBaseDist =
      (isFoot ? 4.4 : isCloseCam ? 6.4 : 10.6 + speedRatio * 2.4) + altVista * 1.8;
    const underBridgeDist = isFoot ? 4.0 : 6.1;
    const baseDist = normalBaseDist + (underBridgeDist - normalBaseDist) * ub;

    const targetFov = isFoot ? 54 : isCloseCam ? 56 + speedRatio * 10 : 54 + speedRatio * 14 + altVista * 4;
    if (Math.abs(this.camera.fov - targetFov) > 0.1) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 4.8, dt);
      this.camera.updateProjectionMatrix();
      this.csm?.updateFrustums();
    }

    const normalPitchEff = this.camPitch + altVista * 0.06;
    const underBridgePitch = Math.min(normalPitchEff, 0.14);
    const pitchEff = normalPitchEff + (underBridgePitch - normalPitchEff) * ub;

    const normalTargetY = this.phys.y + (isFoot ? 1.45 : isCloseCam ? 1.35 : 1.65 + altVista * 0.4);
    const targetY = normalTargetY - 0.35 * ub;
    let desiredX = this.phys.x + Math.sin(this.camYaw) * Math.cos(pitchEff) * baseDist;
    let desiredY = targetY + Math.sin(pitchEff) * baseDist;
    let desiredZ = this.phys.z + Math.cos(this.camYaw) * Math.cos(pitchEff) * baseDist;

    // Over-the-shoulder aiming shift & tight zoom
    if (this.aiming && !this.photoMode) {
      const aimRightX = Math.cos(this.camYaw);
      const aimRightZ = -Math.sin(this.camYaw);
      const shoulderOff = isFoot ? 0.95 : 1.35;
      const aimBack = isFoot ? 2.55 : 4.2;
      desiredX = this.phys.x + Math.sin(this.camYaw) * aimBack + aimRightX * shoulderOff;
      desiredY = this.phys.y + (isFoot ? 1.72 : 2.15);
      desiredZ = this.phys.z + Math.cos(this.camYaw) * aimBack + aimRightZ * shoulderOff;
    }

    // Smoothly cap chase camera Y safely beneath the bridge soffit while blended under deck
    if (ub > 0.01 && Number.isFinite(this.lastDeckBottomY)) {
      const soffitCapY = Math.max(this.phys.y + 1.15, this.lastDeckBottomY - 0.85);
      const clampedY = Math.min(desiredY, soffitCapY);
      desiredY = desiredY + (clampedY - desiredY) * ub;
    }

    // Anti-clipping ray pullback against nearby flyover piers, gates & elevated deck soffits (via SpatialObbGrid)
    const rayNearObbs = this.staticObbGrid.queryRadius(
      (this.phys.x + desiredX) * 0.5,
      (this.phys.z + desiredZ) * 0.5,
      baseDist * 0.65 + 4,
    );
    for (let s = 1; s <= 4; s++) {
      const frac = s * 0.25;
      const sx = this.phys.x + (desiredX - this.phys.x) * frac;
      const sy = targetY + (desiredY - targetY) * frac;
      const sz = this.phys.z + (desiredZ - this.phys.z) * frac;
      let hit = false;
      for (const obb of rayNearObbs) {
        if (sy < obb.minY || sy > obb.maxY) continue;
        if (Math.hypot(sx - obb.x, sz - obb.z) > Math.hypot(obb.hw, obb.hl) + 0.7) continue;
        const c = Math.cos(-obb.yaw);
        const sn = Math.sin(-obb.yaw);
        const lx = (sx - obb.x) * c - (sz - obb.z) * sn;
        const lz = (sx - obb.x) * sn + (sz - obb.z) * c;
        if (Math.abs(lx) < obb.hw + 0.4 && Math.abs(lz) < obb.hl + 0.4) {
          hit = true;
          break;
        }
      }
      if (!hit && USE_OLD_WORLD) {
        const deck = isUnderElevatedDeck(sx, sz, 0.5);
        if (deck.under && Math.abs(sy - deck.deckY) < 1.35 && sy < deck.deckY + 0.2) {
          hit = true;
        }
      }
      if (hit) {
        const safeFrac = Math.max(0.28, frac - 0.16);
        desiredX = this.phys.x + (desiredX - this.phys.x) * safeFrac;
        desiredY = targetY + (desiredY - targetY) * safeFrac;
        desiredZ = this.phys.z + (desiredZ - this.phys.z) * safeFrac;
        break;
      }
    }

    const groundFloor =
      (this.activeInterior
        ? this.activeInterior.groundY
        : USE_OLD_WORLD
          ? rideHeightAt(desiredX, desiredZ, desiredY).y
          : getPanBazarGraph().sampleRideHeight(desiredX, desiredZ, desiredY).y) + 0.65;

    // Critically-damped second-order spring chase camera for silky inertial weight
    const targetCamY = Math.max(groundFloor, desiredY);
    const omega = ub > 0.05 ? 11.5 : isFoot ? 14.0 : 9.5;
    const dampK = 2.0 * omega * 0.94;
    const springDt = Math.min(dt, 0.05);
    const ax = (desiredX - this.camPos.x) * omega * omega - this.camVel.x * dampK;
    const ay = (targetCamY - this.camPos.y) * omega * omega - this.camVel.y * dampK;
    const az = (desiredZ - this.camPos.z) * omega * omega - this.camVel.z * dampK;
    this.camVel.x += ax * springDt;
    this.camVel.y += ay * springDt;
    this.camVel.z += az * springDt;
    this.camPos.x += this.camVel.x * springDt;
    this.camPos.y += this.camVel.y * springDt;
    this.camPos.z += this.camVel.z * springDt;

    // Prevent runaway spring overshoot on teleports / respawns
    const distFromTarget = Math.hypot(this.camPos.x - desiredX, this.camPos.z - desiredZ);
    if (distFromTarget > 32) {
      this.camPos.set(desiredX, targetCamY, desiredZ);
      this.camVel.set(0, 0, 0);
    }

    if (this.camShake > 0.005) {
      this.camPos.x += (Math.random() - 0.5) * this.camShake;
      this.camPos.y += (Math.random() - 0.5) * this.camShake;
      this.camShake *= Math.max(0, 1 - dt * 10);
    }

    // Curve-apex look-ahead & subtle drift lag
    const lookAhead = isFoot ? 0 : speedRatio * 3.4 * (1 - this.phys.slipRatio * 0.35);
    this.camLookTargetScratch.set(
      this.phys.x + Math.sin(this.phys.yaw) * lookAhead,
      targetY,
      this.phys.z + Math.cos(this.phys.yaw) * lookAhead,
    );
    this.camLook.x = THREE.MathUtils.damp(this.camLook.x, this.camLookTargetScratch.x, 14, dt);
    this.camLook.y = THREE.MathUtils.damp(this.camLook.y, this.camLookTargetScratch.y, 14, dt);
    this.camLook.z = THREE.MathUtils.damp(this.camLook.z, this.camLookTargetScratch.z, 14, dt);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);

    // Subtle speed-reactive horizon lean on banked curves & high-speed sweeping corners
    const targetCamRoll = isFoot
      ? 0
      : Math.max(-0.048, Math.min(0.048, this.phys.roadBankRad * 0.45 - this.phys.speedForward * this.phys.yawRate * 0.0022));
    this.camRoll = THREE.MathUtils.damp(this.camRoll, targetCamRoll, 8, dt);
    if (Math.abs(this.camRoll) > 0.0005) {
      this.camera.rotateZ(this.camRoll);
    }

    // Peripheral aerodynamic wind streaks past 95 km/h (skipped on low quality / software WebGL)
    if (!this.isSoftwareGl && this.settings.graphicsQuality !== 'low' && !isFoot && speedKmh > 95) {
      const streakFrac = Math.min(1, (speedKmh - 95) / 60);
      this.speedStreaks.visible = true;
      this.speedStreakMat.opacity = streakFrac * 0.28;
      this.speedStreaks.position.copy(this.camera.position);
      this.speedStreaks.quaternion.copy(this.camera.quaternion);
      this.speedStreaks.rotateZ(this.simTime * 0.65);
    } else {
      this.speedStreaks.visible = false;
    }
  }

  private getUpcomingSignal(): HudSnapshot['upcomingSignal'] {
    if (this.activeInterior || this.save.activeVehicle === 'foot') return null;
    const fx = Math.sin(this.phys.yaw);
    const fz = Math.cos(this.phys.yaw);
    let best: HudSnapshot['upcomingSignal'] = null;
    let bestD = 75;
    if (!USE_OLD_WORLD && this.panBazarPitstops) {
      for (const sig of this.panBazarPitstops.signals) {
        const dx = sig.x - this.phys.x;
        const dz = sig.z - this.phys.z;
        const d = Math.hypot(dx, dz);
        if (d > bestD || d < 4) continue;
        if ((dx * fx + dz * fz) / d < 0.72) continue;
        const axis: 'EW' | 'NS' = Math.abs(fx) >= Math.abs(fz) ? 'EW' : 'NS';
        bestD = d;
        best = {
          state: getPanBazarSignalState(sig, this.simTime, axis),
          distance: Math.round(d),
          label: sig.label,
        };
      }
      return best;
    }
    if (!USE_OLD_WORLD) return null;
    for (const sig of SIGNAL_INTERSECTIONS) {
      const dx = sig.x - this.phys.x;
      const dz = sig.z - this.phys.z;
      const d = Math.hypot(dx, dz);
      if (d > bestD || d < 4) continue;
      if ((dx * fx + dz * fz) / d < 0.72) continue;
      const axis: 'EW' | 'NS' = Math.abs(fx) >= Math.abs(fz) ? 'EW' : 'NS';
      const node = NODE_MAP.get(sig.nodeId);
      bestD = d;
      best = {
        state: getSignalState(sig, this.simTime, axis),
        distance: Math.round(d),
        label: node?.label || node?.district || 'Intersection Signal',
      };
    }
    return best;
  }

  private formatClock(h: number): string {
    const hr24 = Math.floor(h) % 24;
    const min = Math.floor((h % 1) * 60);
    const suffix = hr24 >= 12 ? 'PM' : 'AM';
    const hr12 = hr24 % 12 === 0 ? 12 : hr24 % 12;
    return `${hr12}:${String(min).padStart(2, '0')} ${suffix}`;
  }

  private formatRoadLabel(raw: string): string {
    const trimmed = raw.trim();
    switch (trimmed.toLowerCase()) {
      case 'primary road':
      case 'primary_link road':
        return 'Main Artery';
      case 'secondary road':
      case 'secondary_link road':
        return 'City Avenue';
      case 'tertiary road':
      case 'tertiary_link road':
        return 'Bazar Road';
      case 'residential road':
        return 'Residential Lane';
      case 'service road':
        return 'Service Lane';
      case 'living_street road':
        return 'Inner Lane';
      case 'unclassified road':
        return 'Local Street';
      case 'junction':
        return 'Crossing';
      case 'off-road':
        return 'Pan Bazar';
      default:
        return trimmed || 'Pan Bazar';
    }
  }

  private emitHud(): void {
    const vid = this.save.activeVehicle;
    const spec = VEHICLE_CATALOG[vid];
    this.callbacks.onSnapshot({
      phase: this.phase,
      district: this.activeInterior
        ? this.portalDefs.find((d) => d.id === this.activeInterior!.id)?.name || 'Landmark'
        : USE_OLD_WORLD
          ? getDistrictAt(this.phys.x, this.phys.z)
          : `Pan Bazar · ${this.formatRoadLabel(this.cachedRideSample.roadName)}`,
      speedKmh: Math.round(this.phys.speedTotal * 3.6),
      gear: this.phys.gear,
      rpmPct: this.phys.rpmPct,
      slipRatio: this.phys.slipRatio,
      surfaceKind: this.phys.surface,
      elevationM: Math.round(this.phys.y * 10) / 10,
      activeVehicle: vid,
      vehicleColors: { ...(this.save.vehicleColors || {}) },
      lifestyleLabel: spec.lifestyleLabel,
      headlightsOn: this.headlightsOn,
      hazardsOn: this.hazardsOn,
      cruiseSpeedKmh: this.cruiseSpeedMs !== null ? Math.round(this.cruiseSpeedMs * 3.6) : null,
      indicator: this.indicator,
      weather: this.activeWeather,
      weatherPreset: this.weatherPreset,
      timeOfDay: this.timeOfDay,
      timeLabel: this.formatClock(this.timeOfDay),
      timePreset: this.save.timePreset,
      rainIntensity: this.rainIntensity,
      customWaypoint: this.customWaypoint,
      routePoints: this.routePoints.map((p) => ({ x: p.x, z: p.z })),
      playerX: this.phys.x,
      playerZ: this.phys.z,
      playerYaw: this.phys.yaw,
      parkedVehiclePos: this.parkedPos
        ? { x: this.parkedPos.x, z: this.parkedPos.z, name: VEHICLE_CATALOG[this.parkedPos.kind].name }
        : null,
      toast: this.toastState,
      modal: this.modal,
      muted: this.save.muted,
      hasSave: this.hasExistingSave,
      trafficDots: this.activeInterior
        ? []
        : !USE_OLD_WORLD && this.panBazarLiving
          ? this.panBazarLiving.getMinimapDots()
          : this.traffic.map((t) => {
              const dotKind: MinimapTrafficDot['kind'] =
                t.kind === 'bus'
                  ? 'bus'
                  : t.kind === 'van'
                    ? 'van'
                    : t.kind === 'auto'
                      ? 'auto'
                      : t.kind === 'toto'
                        ? 'toto'
                        : t.kind === 'bike' || t.kind === 'bullet_350' || t.kind === 'streetfighter' || t.kind === 'scooty'
                          ? 'bike'
                          : 'car';
              return { x: t.x, z: t.z, kind: dotKind };
            }),
      lockedExits: USE_OLD_WORLD ? LOCKED_EXIT_PINS : [],
      upcomingSignal: this.getUpcomingSignal(),
      radioStation: this.settings.radioStation,
      radioVolume: this.settings.radioVolume,
      sfxVolume: this.settings.sfxVolume,
      cameraMode: this.settings.cameraMode,
      graphicsQuality: this.settings.graphicsQuality,
      frameRateLimit: this.settings.frameRateLimit,
      mouseSensitivity: this.settings.mouseSensitivity,
      invertY: this.settings.invertY,
      mouseGyro: this.settings.mouseGyro,
      dynamicResScale: this.settings.dynamicResScale,
      photoMode: this.photoMode,
      photoFov: this.photoFov,
      photoFilter: this.photoFilter,
      photoHideUi: this.photoHideUi,
      totalDistanceKm: Math.round(this.save.totalDistanceKm * 10) / 10,
      topSpeedKmh: this.save.topSpeedKmh,
      moneyInr: Math.round(this.save.moneyInr ?? 450),
      fuelPct: Math.round(this.save.fuelPct ?? 100),
      damagePct: Math.round(this.save.damagePct ?? 0),
      healthPct: Math.round(this.healthPct),
      armorPct: Math.round(this.armorPct),
      wantedLevel: this.wantedLevel,
      policeBlips:
        this.wantedLevel > 0 && !this.activeInterior
          ? [0, 1].slice(0, this.wantedLevel >= 2 ? 2 : 1).map((idx) => {
              const ang = this.policeOrbitPhase * (idx === 0 ? 1 : -0.82) + idx * Math.PI * 0.9;
              const rad = Math.max(58, 125 - this.wantedLevel * 12 + idx * 24);
              const px = this.phys.x + Math.cos(ang) * rad;
              const pz = this.phys.z + Math.sin(ang) * rad;
              return { x: px, z: pz, yaw: -ang + (idx === 0 ? Math.PI : 0) };
            })
          : [],
      neighborhoodBanner: this.neighborhoodBanner,
      activeWeapon: this.activeWeapon,
      ammoPistol: this.ammoPistol,
      ammoRifle: this.ammoRifle,
      ammoGrenade: this.ammoGrenade,
      aiming: this.aiming,
      reticleSpread: this.reticleSpread,
      hitMarkerAlpha: this.hitMarkerAlpha,
      hitMarkerKill: this.hitMarkerKill,
      weaponWheelOpen: this.weaponWheelOpen,
      vehicleFireSec: this.vehicleFireSec !== null ? Math.max(0, Number(this.vehicleFireSec.toFixed(1))) : null,
      seamlessPrompt: this.seamlessPrompt ? { label: this.seamlessPrompt.label, sub: this.seamlessPrompt.sub, costInr: this.seamlessPrompt.costInr } : null,
      isOnRooftop: this.rooftopOverrideY !== null,
      stuntMode: this.stuntMode,
      turboAutoActive: this.turboAutoActive,
      dancing: this.dancing,
      chaiBuffSec: Math.ceil(this.chaiBuffSec),
      chillAuraSec: Math.ceil(this.chillAuraSec),
      comicPopup: this.comicPopup,
      debugStats: {
        fps: Math.round(1000 / Math.max(1, this.avgFrameMs)),
        drawCalls: this.renderer.info.render.calls,
        triangles: this.renderer.info.render.triangles,
        activeChunks: this.panBazarWorld?.getActiveChunkCount() ?? 0,
      },
      totalFaresDone: this.save.totalFaresDone ?? 0,
      bestSpeedTrapKmh: this.save.bestSpeedTrapKmh ?? 0,
      discoveredDistricts: (this.save.discoveredDistricts || ['Pan Bazar']).map((d) =>
        d === 'Pan Bazaar' || d === 'Panbazar' ? 'Pan Bazar' : d === 'Fancy Bazaar' ? 'Fancy Bazar' : d,
      ),
      totalDistrictCount: USE_OLD_WORLD ? ALL_GUWAHATI_DISTRICTS.length : PAN_BAZAR_PASSPORT_ZONES.length,
      activeContract: this.activeContract ? { ...this.activeContract } : null,
      availableOffers: this.availableOffers,
      pitstopNearby: this.pitstopNearby,
      comboHud:
        this.driftComboSec >= 0.45
          ? {
              label: `Drift ${this.driftComboSec.toFixed(1)}s`,
              bonusInr: Math.min(180, Math.round(this.driftComboSec * 18)),
              progress: Math.min(1, this.driftComboSec / 4),
            }
          : this.airComboSec >= 0.25
            ? {
                label: `Airtime ${this.airComboSec.toFixed(1)}s`,
                bonusInr: Math.min(160, Math.round(this.airComboSec * 45)),
                progress: Math.min(1, this.airComboSec / 2),
              }
            : null,
      nearbyPortal: this.nearbyPortal,
      activeInterior: this.activeInterior
        ? (() => {
            const def = this.portalDefs.find((d) => d.id === this.activeInterior!.id);
            return {
              id: this.activeInterior.id,
              name: def?.name || 'Landmark',
              subtitle: def?.subtitle || '',
            };
          })()
        : null,
      portalFadeAlpha: this.portalFadeAlpha,
      portalLocations: this.portalDefs.map((d) => ({ id: d.id, name: d.name, x: d.x, z: d.z })),
      nearbyInteract: this.nearbyInteract,
      activePlaque: this.activePlaque,
      boatingHud:
        this.isWaterWorld()
          ? {
              boatStyle: this.boatStyle,
              tourActive: this.boatingTour.active,
              buoysCollected: this.boatingTour.buoyIndex,
              totalBuoys: this.activeInterior?.checkpoints?.length ?? 6,
              timeLeftS: this.boatingTour.timeLeftS,
              score: this.boatingTour.score,
              speciesSpotted: [...this.boatingTour.speciesSpotted],
              totalSpecies: this.activeInterior?.wildlifeSpecies?.length ?? 4,
              bestScore: this.boatingTour.bestScore,
              nextBuoyLabel: this.activeInterior?.checkpoints?.[this.boatingTour.buoyIndex]?.label,
              completed: this.boatingTour.completed,
              isRiver: this.activeInterior?.id === 'brahmaputra_ferry',
            }
          : null,
      interiorMap: this.buildInteriorMinimapData(),
      landmarkPins: !USE_OLD_WORLD
        ? [
            ...(this.guwahatiLandmarks?.spots.map((s) => ({
              id: s.id,
              name: s.name,
              category: s.category,
              x: s.x,
              z: s.z,
            })) ?? []),
            ...(this.assamTeaEstates?.estates.map((e) => ({
              id: e.id,
              name: e.name,
              category: 'tea_estate' as const,
              x: e.pitstopX,
              z: e.pitstopZ,
            })) ?? []),
            ...(this.panBazarMarkets?.spots.map((m) => ({
              id: m.id,
              name: m.name,
              category: m.category,
              x: m.x,
              z: m.z,
            })) ?? []),
          ]
        : [],
      railTrackPoints: !USE_OLD_WORLD && this.railNetwork ? this.railNetwork.polyline : [],
      railTrains: !USE_OLD_WORLD && this.railNetwork ? this.railNetwork.trainDots : [],
      visitedSpots: this.save.visitedSpots ?? [],
      bookLaneProgress: ['mk_book_land', 'mk_binimoy_books', 'mk_books_den', 'mk_modern_book_depot'].filter((id) =>
        (this.save.visitedSpots ?? []).includes(id),
      ).length,
      foodCrawlProgress: ['mk_cotton_chaat', 'mk_makhan_bhog', 'lm_shaikh_brothers', 'lm_bibliophilia'].filter((id) =>
        (this.save.visitedSpots ?? []).includes(id),
      ).length,
      currentRoadName: this.lastRoadName ? this.formatRoadLabel(this.lastRoadName) : undefined,
      gamusaCollected: this.save.gamusaCollected ?? [],
      sunriseGhatsSnapped: this.save.sunriseGhatsSnapped ?? [],
      triviaAnswered: this.save.triviaAnswered ?? [],
      receiptLog: this.save.receiptLog ?? [],
      mudLevel: this.save.mudLevel ?? 0,
      garageUpgrades: this.save.garageUpgrades ?? { gripTires: false, ledLamps: false, ecoEngine: false, hornPack: false },
      unlockedTrophies: this.save.unlockedTrophies ?? [],
      bestSprintSec: this.save.bestSprintSec ?? null,
      eventPreset: this.save.eventPreset ?? 'normal',
      graphicsPreset: this.save.graphicsPreset ?? 'balanced',
      colorblindMinimap: Boolean(this.save.colorblindMinimap),
      touchWheelMode: Boolean(this.save.touchWheelMode),
      sandboxMode: Boolean(this.save.sandboxMode),
      fuelPriceInr: getDynamicFuelPrice(Math.floor(Date.now() / 86_400_000)),
    });
  }

  private markSpotVisited(id: string): void {
    const prev = this.save.visitedSpots ?? [];
    if (prev.includes(id)) return;
    const bookIds = ['mk_book_land', 'mk_binimoy_books', 'mk_books_den', 'mk_modern_book_depot'];
    const foodIds = ['mk_cotton_chaat', 'mk_makhan_bhog', 'lm_shaikh_brothers', 'lm_bibliophilia'];
    const prevBooks = bookIds.filter((b) => prev.includes(b)).length;
    const prevFood = foodIds.filter((f) => prev.includes(f)).length;
    const next = [...prev, id];
    this.save.visitedSpots = next;
    this.sound.playPassportStamp();
    const nextBooks = bookIds.filter((b) => next.includes(b)).length;
    const nextFood = foodIds.filter((f) => next.includes(f)).length;
    if (prevBooks < 4 && nextBooks === 4) {
      this.addMoneyWithReceipt('Book Lane Quest Complete', 250);
      this.sound.playCoinReward();
      this.showToast('Book Lane Quest Complete! (+₹250)', 'Visited all 4 iconic Pan Bazar bookshops', 'info');
    } else if (prevFood < 4 && nextFood === 4) {
      this.addMoneyWithReceipt('Street-Food Crawl Complete', 300);
      this.sound.playCoinReward();
      this.showToast('Street-Food Crawl Complete! (+₹300)', 'Sampled Pan Bazar classics & cafes', 'info');
    } else {
      this.saveStateNow();
    }
  }

  private buildInteriorMinimapData(): InteriorMinimapData | null {
    const inter = this.activeInterior;
    if (!inter) return null;
    if (inter.id === 'brahmaputra_ferry') {
      return {
        kind: 'lake',
        title: 'Brahmaputra River',
        bounds: inter.bounds,
        exitGate: { x: inter.exitGate.x, z: inter.exitGate.z, label: 'Kachari Ghat' },
        islands: [{ x: 0, z: -24, rx: 32, rz: 30 }],
        buoys: inter.checkpoints?.map((cp, idx) => ({
          x: cp.x,
          z: cp.z,
          active: this.boatingTour.active && idx === this.boatingTour.buoyIndex,
          done: this.boatingTour.active && idx < this.boatingTour.buoyIndex,
        })),
        wildlife: inter.wildlifeSpecies?.map((ws) => ({
          x: ws.x,
          z: ws.z,
          spotted: this.boatingTour.speciesSpotted.includes(ws.id),
          label: ws.label,
        })),
      };
    }
    if (inter.id === 'digholi_boating') {
      return {
        kind: 'lake',
        title: 'Dighalipukhuri Lake',
        bounds: inter.bounds,
        exitGate: { x: inter.exitGate.x, z: inter.exitGate.z, label: 'Exit Pier' },
        islands: [
          { x: 0, z: -20, rx: 14, rz: 12 },
          { x: 68, z: -36, rx: 11, rz: 9 },
          { x: -112, z: 42, rx: 12, rz: 10 },
          { x: 108, z: -94, rx: 10, rz: 9 },
          { x: -104, z: -88, rx: 10, rz: 9 },
          { x: 96, z: 76, rx: 11, rz: 8 },
        ],
        bridgeLine: { x1: -28, z1: -10, x2: 28, z2: -10 },
        buoys: inter.checkpoints?.map((cp, idx) => ({
          x: cp.x,
          z: cp.z,
          active: this.boatingTour.active && idx === this.boatingTour.buoyIndex,
          done: this.boatingTour.active && idx < this.boatingTour.buoyIndex,
        })),
        wildlife: inter.wildlifeSpecies?.map((ws) => ({
          x: ws.x,
          z: ws.z,
          spotted: this.boatingTour.speciesSpotted.includes(ws.id),
          label: ws.label,
        })),
      };
    }
    if (inter.id === 'digholi_pukhuri') {
      return {
        kind: 'park',
        title: 'Dighalipukhuri Park',
        bounds: inter.bounds,
        exitGate: { x: inter.exitGate.x, z: inter.exitGate.z, label: 'Exit' },
        subPortal: inter.subPortals?.[0]
          ? { x: inter.subPortals[0].x, z: inter.subPortals[0].z, label: 'Boat Ghat' }
          : undefined,
        waterRect: { x: 0, z: 16, w: 84, d: 52 },
        highlights: [
          { x: 0, z: -56, label: 'War Memorial', color: '#f59e0b' },
          { x: 0, z: 16, label: 'Gazebo', color: '#a7f3d0' },
        ],
      };
    }
    if (inter.id === 'cotton_university') {
      return {
        kind: 'campus',
        title: 'Cotton University',
        bounds: inter.bounds,
        exitGate: { x: inter.exitGate.x, z: inter.exitGate.z, label: 'Exit' },
        highlights: [{ x: 0, z: -36, label: 'Heritage Hall', color: '#ef6c47' }],
      };
    }
    if (inter.id === 'kamakhya_temple') {
      return {
        kind: 'temple',
        title: 'Kamakhya Temple',
        bounds: inter.bounds,
        exitGate: { x: inter.exitGate.x, z: inter.exitGate.z, label: 'Exit' },
        waterRect: { x: 36, z: -8, w: 22, d: 32 },
        highlights: [{ x: 0, z: -18, label: 'Sanctum', color: '#f59e0b' }],
      };
    }
    if (inter.id === 'guwahati_station') {
      return {
        kind: 'station',
        title: 'Guwahati Junction',
        bounds: inter.bounds,
        exitGate: { x: inter.exitGate.x, z: inter.exitGate.z, label: 'Exit' },
        tracks: [
          { z: -4.5, x1: -80, x2: 80 },
          { z: -16.5, x1: -80, x2: 80 },
        ],
        highlights: [
          { x: 22, z: 28, label: 'Chai Stall', color: '#2dd4bf' },
          { x: -22, z: 28, label: 'Tickets', color: '#f59e0b' },
          { x: -30, z: -10.5, label: 'Foot Overbridge', color: '#38bdf8' },
        ],
      };
    }
    if (inter.id === 'river_heritage') {
      return {
        kind: 'heritage',
        title: 'River Heritage Centre',
        bounds: inter.bounds,
        exitGate: { x: inter.exitGate.x, z: inter.exitGate.z, label: 'Exit' },
        waterRect: { x: 0, z: -48, w: 140, d: 24 },
        highlights: [
          { x: 0, z: -12, label: 'Old DC Bungalow', color: '#fbbf24' },
          { x: 34, z: -18, label: 'River Cafe', color: '#f472b6' },
        ],
      };
    }
    if (inter.id === 'assam_museum') {
      return {
        kind: 'museum',
        title: 'Museum & Culture Plaza',
        bounds: inter.bounds,
        exitGate: { x: inter.exitGate.x, z: inter.exitGate.z, label: 'Exit' },
        highlights: [
          { x: 0, z: -26, label: 'Assam State Museum', color: '#fbbf24' },
          { x: -30, z: 12, label: 'Sculpture Courtyard', color: '#22c55e' },
        ],
      };
    }
    return null;
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.animId);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleWindowBlur);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    document.removeEventListener('mouseleave', this.handlePointerLeave);
    window.removeEventListener('mouseup', this.handlePointerUp);
    window.removeEventListener('mousemove', this.handlePointerMove);
    window.removeEventListener('resize', this.handleResize);
    this.renderer.domElement.removeEventListener('mousedown', this.handlePointerDown);
    this.renderer.domElement.removeEventListener('contextmenu', this.handleContextMenu);
    this.renderer.domElement.removeEventListener('wheel', this.handleWheel);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);

    this.composer?.dispose();
    if (this.csm) {
      this.csm.remove();
      this.csm.dispose();
      this.csm = null;
    }
    this.hdriEnvRT?.dispose();
    this.hdriEnvRT = null;
    disposeAssetRegistry();
    this.envRT?.dispose();
    this.pmremGen?.dispose();
    this.cityLiving?.dispose();
    this.activeInterior?.dispose();
    this.portalDisposeFn?.();
    setInteriorSurfaceOverride(null);
    this.urbanInfill?.dispose();
    this.popStunts?.dispose();
    this.monsoon?.dispose();
    this.destruction?.dispose();
    this.seamlessInteriors?.dispose();
    this.combatFx?.dispose();
    this.landmarksPlus?.dispose();
    this.panBazarCtrl?.dispose();
    this.panBazarAtmosphere?.dispose();
    this.cityInfra?.dispose();
    this.railNetwork?.dispose();
    this.panBazarMarkets?.dispose();
    this.guwahatiLandmarks?.dispose();
    this.assamTeaEstates?.dispose();
    this.panBazarPitstops?.dispose();
    this.panBazarWorld?.dispose();
    this.skyDome.dispose();
    this.riverMat?.dispose();
    this.lampGlowTex?.dispose();
    this.atlas.dispose();
    this.sound.dispose();

    this.scene.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
      if (Array.isArray(m.material)) {
        for (const mt of m.material) mt.dispose();
      } else if (m.material) {
        m.material.dispose();
      }
    });

    getSharedMaterialLibrary().dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
