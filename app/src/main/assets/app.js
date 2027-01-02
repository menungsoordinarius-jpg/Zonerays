import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { parseBbmodel } from './bbmodel-loader.js';

// Disable WebView/browser context menu & unwanted selection across the app
document.addEventListener('contextmenu', (e) => e.preventDefault(), { capture: true });
document.addEventListener('dragstart', (e) => e.preventDefault());
document.addEventListener('selectstart', (e) => {
  if (!(e.target instanceof HTMLInputElement)) e.preventDefault();
});

// ---------- DOM References ----------
const el = {
  fileInput: document.getElementById('glb-file-input'),
  systemMenuGroup: document.getElementById('system-menu-group'),
  menuSystemBtn: document.getElementById('menu-system-btn'),
  menuSystemDropdown: document.getElementById('menu-system-dropdown'),
  systemSubmenuGroup: document.getElementById('system-submenu-group'),
  systemSubmenuBtn: document.getElementById('system-submenu-btn'),
  systemSubmenu: document.getElementById('system-submenu'),
  actionCheckUpdate: document.getElementById('action-check-update'),
  menuFileBtn: document.getElementById('menu-file-btn'),
  menuFileDropdown: document.getElementById('menu-file-dropdown'),
  menuFileGroup: document.getElementById('file-menu-group'),
  actionImportGlb: document.getElementById('action-import-glb'),
  actionImportBbmodel: document.getElementById('action-import-bbmodel'),
  editMenuGroup: document.getElementById('edit-menu-group'),
  menuEditBtn: document.getElementById('menu-edit-btn'),
  menuEditDropdown: document.getElementById('menu-edit-dropdown'),
  actionResetMenu: document.getElementById('action-reset-camera-menu'),
  btnResetCamera: document.getElementById('btn-reset-camera'),
  viewportImportBtn: document.getElementById('viewport-import-btn'),
  viewportEmpty: document.getElementById('viewport-empty'),
  viewportWrap: document.getElementById('viewport-wrap'),
  canvas: document.getElementById('viewport-canvas'),
  gizmoCanvas: document.getElementById('gizmo-canvas'),
  loadingOverlay: document.getElementById('loading-overlay'),
  loadingText: document.getElementById('loading-text'),
  toast: document.getElementById('toast'),
  dropOverlay: document.getElementById('drop-overlay'),
  toggleGrid: document.getElementById('toggle-grid'),
  toggleTextures: document.getElementById('toggle-textures'),
  toggleWireframe: document.getElementById('toggle-wireframe'),
  toolRotate: document.getElementById('tool-rotate'),
  toolMove: document.getElementById('tool-move'),
  toolScale: document.getElementById('tool-scale'),
  cycleLighting: document.getElementById('cycle-lighting'),
  lightingLabel: document.getElementById('lighting-label'),
  toggleLeftPanel: document.getElementById('toggle-left-panel'),
  toggleRightPanel: document.getElementById('toggle-right-panel'),
  workspace: document.getElementById('workspace'),
  hierarchyCount: document.getElementById('hierarchy-count'),
  hierarchySearchWrap: document.getElementById('hierarchy-search-wrap'),
  hierarchySearch: document.getElementById('hierarchy-search'),
  hierarchyList: document.getElementById('hierarchy-list'),
  tabInspector: document.getElementById('tab-inspector'),
  tabLighting: document.getElementById('tab-lighting'),
  inspectorPanelWrap: document.getElementById('inspector-panel-wrap'),
  lightingPanelWrap: document.getElementById('lighting-panel-wrap'),
  selectedTypeBadge: document.getElementById('selected-type-badge'),
  inspectorBody: document.getElementById('inspector-body'),
  treeContextMenu: document.getElementById('tree-context-menu'),
  objectDetailsOverlay: document.getElementById('object-details-overlay'),
  objectDetailsTypeBadge: document.getElementById('object-details-type-badge'),
  objectDetailsBody: document.getElementById('object-details-body'),
  objectDetailsCloseBtn: document.getElementById('object-details-close-btn'),
  deleteConfirmOverlay: document.getElementById('delete-confirm-overlay'),
  deleteConfirmMsg: document.getElementById('delete-confirm-msg'),
  deleteCancelBtn: document.getElementById('delete-cancel-btn'),
  deleteConfirmBtn: document.getElementById('delete-confirm-btn'),
  statusDot: document.getElementById('status-dot'),
  statusFilename: document.getElementById('status-filename'),
  statusMetaSep: document.getElementById('status-meta-sep'),
  statusMeta: document.getElementById('status-meta'),
  statusFps: document.getElementById('status-fps'),
  // Lighting UI
  presetButtons: Array.from(document.querySelectorAll('[data-preset]')),
  exposureSlider: document.getElementById('exposure-slider'),
  exposureVal: document.getElementById('exposure-val'),
  sunAzimuth: document.getElementById('sun-azimuth'),
  sunAzimuthVal: document.getElementById('sun-azimuth-val'),
  sunElevation: document.getElementById('sun-elevation'),
  sunElevationVal: document.getElementById('sun-elevation-val'),
  sunColor: document.getElementById('sun-color'),
  sunColorHex: document.getElementById('sun-color-hex'),
  sunIntensity: document.getElementById('sun-intensity'),
  sunIntensityVal: document.getElementById('sun-intensity-val'),
  hemiSkyColor: document.getElementById('hemi-sky-color'),
  hemiSkyHex: document.getElementById('hemi-sky-hex'),
  hemiGroundColor: document.getElementById('hemi-ground-color'),
  hemiGroundHex: document.getElementById('hemi-ground-hex'),
  hemiIntensity: document.getElementById('hemi-intensity'),
  hemiIntensityVal: document.getElementById('hemi-intensity-val'),
  plAddBtn: document.getElementById('pl-add-btn'),
  plDeleteBtn: document.getElementById('pl-delete-btn'),
  plList: document.getElementById('pl-list'),
  plEditor: document.getElementById('pl-editor'),
  plSelectedName: document.getElementById('pl-selected-name'),
  plPosX: document.getElementById('pl-pos-x'),
  plPosY: document.getElementById('pl-pos-y'),
  plPosZ: document.getElementById('pl-pos-z'),
  plColor: document.getElementById('pl-color'),
  plColorHex: document.getElementById('pl-color-hex'),
  plIntensity: document.getElementById('pl-intensity'),
  plIntensityVal: document.getElementById('pl-intensity-val'),
  plDistance: document.getElementById('pl-distance'),
  plDistanceVal: document.getElementById('pl-distance-val'),
  shadowToggleBtn: document.getElementById('shadow-toggle-btn'),
  shadowResButtons: Array.from(document.querySelectorAll('[data-shadow-res]')),
  shadowInfoRes: document.getElementById('shadow-info-res'),
  shadowInfoArea: document.getElementById('shadow-info-area'),
  // Preview Mode & Floor Reflection UI
  btnRefreshPreview: document.getElementById('btn-refresh-preview'),
  previewBadge: document.getElementById('preview-badge'),
  previewModeButtons: Array.from(document.querySelectorAll('[data-preview-mode]')),
  previewFpsWarning: document.getElementById('preview-fps-warning'),
  reflectionToggleBtn: document.getElementById('reflection-toggle-btn'),
  reflectionStrength: document.getElementById('reflection-strength'),
  reflectionStrengthVal: document.getElementById('reflection-strength-val'),
  // Render PNG Dialog
  actionRender: document.getElementById('action-render'),
  renderDialogOverlay: document.getElementById('render-dialog-overlay'),
  renderResButtons: Array.from(document.querySelectorAll('[data-render-res]')),
  renderBgButtons: Array.from(document.querySelectorAll('[data-render-bg]')),
  renderCancelBtn: document.getElementById('render-cancel-btn'),
  renderConfirmBtn: document.getElementById('render-confirm-btn'),
  // Update Dialog
  updateDialogOverlay: document.getElementById('update-dialog-overlay'),
  updateCurrentVer: document.getElementById('update-current-ver'),
  updateLatestVer: document.getElementById('update-latest-ver'),
  updateStatusText: document.getElementById('update-status-text'),
  updateProgressWrap: document.getElementById('update-progress-wrap'),
  updateProgressFill: document.getElementById('update-progress-fill'),
  updateProgressPct: document.getElementById('update-progress-pct'),
  updateCloseBtn: document.getElementById('update-close-btn'),
  updateCancelBtn: document.getElementById('update-cancel-btn'),
  updateRetryBtn: document.getElementById('update-retry-btn'),
  updateDownloadBtn: document.getElementById('update-download-btn'),
};

// ---------- Three.js Scene Setup ----------
const renderer = new THREE.WebGLRenderer({
  canvas: el.canvas,
  antialias: true,
  alpha: true,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
// Shadows default OFF ("default mati")
renderer.shadowMap.enabled = false;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

let activeTreeMenuBtn = null;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x3d3d3d);

const camera = new THREE.PerspectiveCamera(45, 1, 0.08, 220);
const DEFAULT_CAM_POS = new THREE.Vector3(6, 4.4, 6.8);
const DEFAULT_TARGET = new THREE.Vector3(0, 0.5, 0);
camera.position.copy(DEFAULT_CAM_POS);

function updateCameraClipPlanes(maxDim = 3, distance = 10, gridSize = 16) {
  const safeMaxDim = Math.max(0.1, Number(maxDim) || 3);
  const safeDist = Math.max(safeMaxDim * 1.2, Number(distance) || 10);
  const safeGrid = Math.max(4, Number(gridSize) || 16);
  const near = THREE.MathUtils.clamp(
    Math.min(safeMaxDim * 0.025, safeDist * 0.015),
    0.005,
    4.0,
  );
  const rawFar = Math.max(safeDist * 16, safeGrid * 6, 80);
  const far = Math.max(near * 250, Math.min(near * 4000, rawFar));
  camera.near = near;
  camera.far = far;
  camera.updateProjectionMatrix();
  controls.minDistance = Math.max(near * 1.5, safeMaxDim * 0.08);
  controls.maxDistance = Math.max(safeDist * 6, far * 0.45);
}

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.screenSpacePanning = true;
controls.target.copy(DEFAULT_TARGET);
// Desktop mouse scheme: left click selects object, right drag rotates, middle drag pans, scroll zooms
controls.mouseButtons = {
  LEFT: null,
  MIDDLE: THREE.MOUSE.PAN,
  RIGHT: THREE.MOUSE.ROTATE,
};
// Touch fallback: 1-finger rotate, 2-finger pinch/pan
controls.touches = {
  ONE: THREE.TOUCH.ROTATE,
  TWO: THREE.TOUCH.DOLLY_PAN,
};
controls.update();

// TransformControls for moving selected PointLight with the mouse
// Note: In Three.js 0.170.0, add transformControls.getHelper() to the scene.
const transformControls = new TransformControls(camera, renderer.domElement);
transformControls.setMode('translate');
transformControls.setSize(0.72);
transformControls.setSpace('world');
const transformHelper = transformControls.getHelper();
transformHelper.name = '__zonerays_transform_helper__';
transformHelper.traverse((child) => {
  if (child.isMesh || child.isLine || child.isPoints) {
    child.castShadow = false;
    child.receiveShadow = false;
  }
});
scene.add(transformHelper);

let isDraggingTransform = false;
let lastGizmoDragEndTime = 0;
transformControls.addEventListener('dragging-changed', (event) => {
  isDraggingTransform = Boolean(event.value);
  controls.enabled = !isDraggingTransform;
  if (isDraggingTransform) {
    downInfo = null;
    invalidateManualPreview();
  } else {
    lastGizmoDragEndTime = performance.now();
  }
});
transformControls.addEventListener('mouseDown', () => {
  isDraggingTransform = true;
  controls.enabled = false;
  downInfo = null;
  invalidateManualPreview();
});
transformControls.addEventListener('mouseUp', () => {
  isDraggingTransform = false;
  controls.enabled = true;
  lastGizmoDragEndTime = performance.now();
  if (state.activeTool && state.selectedUuid && lightingState.shadows.enabled && shouldUseFullQuality()) {
    refreshModelBoundsForShadows();
  } else if (lightingState.shadows.enabled && shouldUseFullQuality() && getSelectedPointLight()?.light.castShadow) {
    updatePointLightShadows(true);
  }
  if (state.models.length > 0) {
    const camDist = camera.position.distanceTo(state.modelCenter);
    updateCameraClipPlanes(state.modelMaxDim, Math.max(camDist, state.modelRadius * 2.5), state.gridSize);
  }
});

controls.addEventListener('start', () => {
  invalidateManualPreview();
});
el.canvas.addEventListener('wheel', () => {
  invalidateManualPreview();
}, { passive: true });

// Offline PBR Environment for vivid metallic/roughness GLB textures
const pmremGenerator = new THREE.PMREMGenerator(renderer);
const roomEnv = new RoomEnvironment();
const envRT = pmremGenerator.fromScene(roomEnv, 0.04);
scene.environment = envRT.texture;
scene.environmentIntensity = 0.72;
roomEnv.dispose();
pmremGenerator.dispose();

// ---------- Lighting Rig & Presets ----------
const LIGHTING_PRESETS = {
  siang: {
    label: 'Siang',
    exposure: 1.05,
    envIntensity: 0.72,
    sun: { azimuth: 42, elevation: 54, color: '#fff6e8', intensity: 2.4 },
    hemi: { skyColor: '#dce8ff', groundColor: '#323b4a', intensity: 0.95 },
  },
  sore: {
    label: 'Sore',
    exposure: 1.12,
    envIntensity: 0.52,
    sun: { azimuth: 248, elevation: 18, color: '#ff9d5c', intensity: 2.75 },
    hemi: { skyColor: '#8da7d6', groundColor: '#4a3128', intensity: 0.72 },
  },
  malam: {
    label: 'Malam',
    exposure: 0.88,
    envIntensity: 0.24,
    sun: { azimuth: 135, elevation: 42, color: '#9ec5ff', intensity: 0.85 },
    hemi: { skyColor: '#324875', groundColor: '#111622', intensity: 0.45 },
  },
};
const PRESET_ORDER = ['siang', 'sore', 'malam'];

const MAX_SHADOW_POINT_LIGHTS = 2;
const POINT_LIGHT_SHADOW_MAP_SIZE = 512;

const lightingState = {
  preset: 'siang',
  exposure: 1.05,
  sun: { azimuth: 42, elevation: 54, color: '#fff6e8', intensity: 2.4 },
  hemi: { skyColor: '#dce8ff', groundColor: '#323b4a', intensity: 0.95 },
  shadows: {
    enabled: false, // Default OFF ("default mati")
    quality: 1024,  // Rendah 512 | Sedang 1024 | Tinggi 2048
    halfExtent: 4,
  },
  reflection: {
    enabled: false, // Default OFF ("default mati")
    strength: 0.35, // 0..1
  },
  pointLights: [], // [{ id, name, light, marker, halo, color, intensity, distance }]
  selectedPointLightId: null,
  nextPointLightIndex: 1,
};

const previewState = {
  mode: 'manual',       // 'manual' (default) | 'realtime'
  manualActive: false,  // true while holding a single full-quality preview frame
  forceFullPass: false, // true during Render PNG
  lowFpsStartTime: null,
  lowFpsSuggested: false,
};
const previewCamPos = new THREE.Vector3();
const previewCamTarget = new THREE.Vector3();
let activeShadowSignature = '';

function shouldUseFullQuality() {
  return previewState.forceFullPass || previewState.mode === 'realtime' || previewState.manualActive;
}

function getReflectionTargetSize(widthPx, heightPx) {
  return {
    w: Math.max(64, Math.floor(widthPx * 0.5)),
    h: Math.max(64, Math.floor(heightPx * 0.5)),
  };
}

const hemiLight = new THREE.HemisphereLight(0xdce8ff, 0x323b4a, 0.95);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight(0xfff6e8, 2.4);
sunLight.castShadow = false;
sunLight.shadow.mapSize.set(1024, 1024);
sunLight.shadow.bias = -0.0004;
sunLight.shadow.normalBias = 0.025;
sunLight.shadow.radius = 2;
scene.add(sunLight);
scene.add(sunLight.target);

// Container for PointLights and their clickable viewport markers
const pointLightsGroup = new THREE.Group();
pointLightsGroup.name = '__zonerays_point_lights__';
scene.add(pointLightsGroup);

// Shared geometries for PointLight marker spheres
const plMarkerGeo = new THREE.SphereGeometry(0.14, 16, 12);
const plHaloGeo = new THREE.RingGeometry(0.19, 0.24, 28);

// Permanent container holding all imported models in the scene
const modelsGroup = new THREE.Group();
modelsGroup.name = '__zonerays_models__';
scene.add(modelsGroup);

// Grid & Origin Axis Helpers + Shadow-Receiving Floor
const gridGroup = new THREE.Group();
gridGroup.name = '__zonerays_grid__';
scene.add(gridGroup);

let currentGridSize = 16;

let gridMajor = null;
let gridMinor = null;
let axisLineX = null;
let axisLineZ = null;
let shadowFloor = null;
let reflectionFloor = null;
const refBufSize = new THREE.Vector2();

function setReflectionTargetSize(widthPx, heightPx) {
  if (!reflectionFloor) return;
  const rt = reflectionFloor.getRenderTarget?.();
  if (!rt) return;
  const target = getReflectionTargetSize(widthPx, heightPx);
  if (rt.width !== target.w || rt.height !== target.h) {
    rt.setSize(target.w, target.h);
  }
}

function resizeReflectionTargetToViewport() {
  renderer.getDrawingBufferSize(refBufSize);
  setReflectionTargetSize(refBufSize.x || 512, refBufSize.y || 512);
}

function styleGridMaterial(obj, opts) {
  const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
  for (const m of mats) {
    if (!m) continue;
    m.transparent = true;
    m.opacity = opts.opacity ?? 1.0;
    m.depthTest = true;
    m.depthWrite = false;
    if (opts.polygonOffsetFactor !== undefined) {
      m.polygonOffset = true;
      m.polygonOffsetFactor = opts.polygonOffsetFactor;
      m.polygonOffsetUnits = opts.polygonOffsetUnits ?? opts.polygonOffsetFactor;
    }
    m.needsUpdate = true;
  }
  obj.renderOrder = opts.renderOrder;
}

function rebuildGrid(size = 16, modelMaxDimRef = 2) {
  while (gridGroup.children.length > 0) {
    const child = gridGroup.children.pop();
    child.geometry?.dispose?.();
    if (Array.isArray(child.material)) child.material.forEach((m) => m.dispose());
    else child.material?.dispose?.();
  }

  const clamped = Math.max(2, size);
  const step = Math.max(1, Math.ceil(clamped / 50));
  const gridSize = Math.ceil((clamped * 4) / (step * 20)) * step * 20;
  currentGridSize = gridSize;

  // Scene-scaled vertical separation so shadow floor, reflector, and grid never share depth
  const refDim = Math.max(0.5, Number(modelMaxDimRef) || 2, clamped * 0.15);
  const floorGap = THREE.MathUtils.clamp(refDim * 0.0015, 0.003, 0.06);

  gridMinor = new THREE.GridHelper(gridSize, gridSize / step, 0x4a4a4a, 0x4a4a4a);
  gridMinor.position.y = floorGap * 0.25;
  styleGridMaterial(gridMinor, { opacity: 0.9, renderOrder: 10, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  gridGroup.add(gridMinor);

  gridMajor = new THREE.GridHelper(gridSize, gridSize / (step * 10), 0x585858, 0x585858);
  gridMajor.position.y = floorGap * 0.5;
  styleGridMaterial(gridMajor, { opacity: 0.95, renderOrder: 11, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  gridGroup.add(gridMajor);

  const half = gridSize / 2;
  const xGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(-half, floorGap * 0.75, 0),
    new THREE.Vector3(half, floorGap * 0.75, 0),
  ]);
  axisLineX = new THREE.Line(xGeo, new THREE.LineBasicMaterial({ color: 0x9c3d4a }));
  styleGridMaterial(axisLineX, { opacity: 1.0, renderOrder: 12 });
  gridGroup.add(axisLineX);

  const zGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0, floorGap * 0.75, -half),
    new THREE.Vector3(0, floorGap * 0.75, half),
  ]);
  axisLineZ = new THREE.Line(zGeo, new THREE.LineBasicMaterial({ color: 0x638a2c }));
  styleGridMaterial(axisLineZ, { opacity: 1.0, renderOrder: 12 });
  gridGroup.add(axisLineZ);

  // Shadow-receiving dark gray floor sits strictly below the reflection plane & grid
  if (shadowFloor) {
    scene.remove(shadowFloor);
    shadowFloor.geometry?.dispose?.();
    shadowFloor.material?.dispose?.();
  }
  const floorGeo = new THREE.PlaneGeometry(gridSize, gridSize);
  const floorMat = new THREE.MeshStandardMaterial({
    color: 0x333333,
    roughness: 0.92,
    metalness: 0.0,
    depthTest: true,
    depthWrite: true,
    polygonOffset: true,
    polygonOffsetFactor: 4,
    polygonOffsetUnits: 4,
  });
  shadowFloor = new THREE.Mesh(floorGeo, floorMat);
  shadowFloor.name = '__zonerays_shadow_floor__';
  shadowFloor.rotation.x = -Math.PI / 2;
  shadowFloor.position.y = -floorGap * 2;
  shadowFloor.renderOrder = -20;
  shadowFloor.castShadow = false;
  shadowFloor.receiveShadow = true;
  shadowFloor.visible = Boolean(lightingState.shadows.enabled && shouldUseFullQuality());
  scene.add(shadowFloor);

  // Half-resolution planar reflection floor using Three.js Reflector addon
  if (reflectionFloor) {
    scene.remove(reflectionFloor);
    reflectionFloor.geometry?.dispose?.();
    reflectionFloor.dispose?.();
  }
  renderer.getDrawingBufferSize(refBufSize);
  const target = getReflectionTargetSize(refBufSize.x || 512, refBufSize.y || 512);
  const refGeo = new THREE.PlaneGeometry(gridSize, gridSize);
  reflectionFloor = new Reflector(refGeo, {
    color: 0xffffff,
    textureWidth: target.w,
    textureHeight: target.h,
    clipBias: 0.003,
    multisample: 0,
  });
  reflectionFloor.name = '__zonerays_reflection_floor__';
  reflectionFloor.rotation.x = -Math.PI / 2;
  reflectionFloor.position.y = -floorGap;
  reflectionFloor.renderOrder = -10;
  reflectionFloor.castShadow = false;
  reflectionFloor.receiveShadow = false;

  const refMat = reflectionFloor.material;
  refMat.uniforms.uOpacity = { value: lightingState.reflection.strength };
  refMat.transparent = true;
  refMat.depthTest = true;
  refMat.depthWrite = false;
  refMat.polygonOffset = true;
  refMat.polygonOffsetFactor = 2;
  refMat.polygonOffsetUnits = 2;
  refMat.fragmentShader = /* glsl */ `
    uniform vec3 color;
    uniform sampler2D tDiffuse;
    uniform float uOpacity;
    varying vec4 vUv;

    #include <logdepthbuf_pars_fragment>

    void main() {
      #include <logdepthbuf_fragment>
      vec4 base = texture2DProj(tDiffuse, vUv);
      gl_FragColor = vec4(base.rgb * color, base.a * uOpacity);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `;
  refMat.needsUpdate = true;

  const origOnBeforeRender = reflectionFloor.onBeforeRender;
  reflectionFloor.onBeforeRender = function (r, s, c, geo, mat, grp) {
    const prevGridVis = gridGroup.visible;
    const prevFloorVis = shadowFloor ? shadowFloor.visible : false;
    const prevTransformVis = transformHelper.visible;
    const prevMarkerVis = lightingState.pointLights.map((item) => item.marker.visible);
    gridGroup.visible = false;
    if (shadowFloor) shadowFloor.visible = false;
    transformHelper.visible = false;
    for (let i = 0; i < lightingState.pointLights.length; i++) {
      lightingState.pointLights[i].marker.visible = false;
    }
    try {
      origOnBeforeRender.call(this, r, s, c, geo, mat, grp);
    } finally {
      gridGroup.visible = prevGridVis;
      if (shadowFloor) shadowFloor.visible = prevFloorVis;
      transformHelper.visible = prevTransformVis;
      for (let i = 0; i < lightingState.pointLights.length; i++) {
        lightingState.pointLights[i].marker.visible = prevMarkerVis[i];
      }
    }
  };

  reflectionFloor.visible = Boolean(lightingState.reflection.enabled && shouldUseFullQuality());
  scene.add(reflectionFloor);
}
rebuildGrid(16, 3);
updateCameraClipPlanes(3, DEFAULT_CAM_POS.distanceTo(DEFAULT_TARGET), currentGridSize);

// Selection Silhouette Outline (2px screen-space orange outline)
const OUTLINE_LAYER = 31;
let selectedObjectRef = null;
let outlineTarget = null;
const outlineBufSize = new THREE.Vector2();
const outlineClearColor = new THREE.Color();
const outlineMaskMaterial = new THREE.MeshBasicMaterial({
  color: 0xffffff,
  side: THREE.DoubleSide,
  transparent: false,
  toneMapped: false,
  fog: false,
  depthTest: true,
  depthWrite: true,
});
const outlineScene = new THREE.Scene();
const outlineCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const outlineMaterial = new THREE.ShaderMaterial({
  uniforms: {
    tMask: { value: null },
    uTexelSize: { value: new THREE.Vector2(1, 1) },
    uColor: { value: new THREE.Vector3(1.0, 0x9f / 255.0, 0x2c / 255.0) },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = vec4(position.xy, 0.0, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tMask;
    uniform vec2 uTexelSize;
    uniform vec3 uColor;
    varying vec2 vUv;

    void main() {
      float center = texture2D(tMask, vUv).r;
      if (center > 0.5) discard;

      float maxNeighbor = 0.0;
      for (int r = 1; r <= 2; r++) {
        float fr = float(r);
        float d = fr * 0.70710678;
        maxNeighbor = max(maxNeighbor, texture2D(tMask, vUv + vec2( fr,  0.0) * uTexelSize).r);
        maxNeighbor = max(maxNeighbor, texture2D(tMask, vUv + vec2(-fr,  0.0) * uTexelSize).r);
        maxNeighbor = max(maxNeighbor, texture2D(tMask, vUv + vec2( 0.0,  fr) * uTexelSize).r);
        maxNeighbor = max(maxNeighbor, texture2D(tMask, vUv + vec2( 0.0, -fr) * uTexelSize).r);
        maxNeighbor = max(maxNeighbor, texture2D(tMask, vUv + vec2( d,    d) * uTexelSize).r);
        maxNeighbor = max(maxNeighbor, texture2D(tMask, vUv + vec2(-d,    d) * uTexelSize).r);
        maxNeighbor = max(maxNeighbor, texture2D(tMask, vUv + vec2( d,   -d) * uTexelSize).r);
        maxNeighbor = max(maxNeighbor, texture2D(tMask, vUv + vec2(-d,   -d) * uTexelSize).r);
      }

      if (maxNeighbor <= 0.5) discard;
      gl_FragColor = vec4(uColor, 1.0);
    }
  `,
  transparent: false,
  blending: THREE.NoBlending,
  depthTest: false,
  depthWrite: false,
  toneMapped: false,
});
const outlineQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), outlineMaterial);
outlineQuad.frustumCulled = false;
outlineScene.add(outlineQuad);

function ensureOutlineTarget() {
  renderer.getDrawingBufferSize(outlineBufSize);
  const bw = Math.max(1, Math.floor(outlineBufSize.x));
  const bh = Math.max(1, Math.floor(outlineBufSize.y));
  if (!outlineTarget) {
    outlineTarget = new THREE.WebGLRenderTarget(bw, bh, {
      format: THREE.RGBAFormat,
      type: THREE.UnsignedByteType,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      wrapS: THREE.ClampToEdgeWrapping,
      wrapT: THREE.ClampToEdgeWrapping,
      depthBuffer: true,
      stencilBuffer: false,
    });
  } else if (outlineTarget.width !== bw || outlineTarget.height !== bh) {
    outlineTarget.setSize(bw, bh);
  }
  outlineMaterial.uniforms.uTexelSize.value.set(1 / bw, 1 / bh);
}

function renderSelectionOutline() {
  if (!selectedObjectRef) return;

  const savedLayers = [];
  selectedObjectRef.traverse((child) => {
    if (child.isMesh || child.isSkinnedMesh || child.isInstancedMesh) {
      savedLayers.push([child, child.layers.mask]);
      child.layers.enable(OUTLINE_LAYER);
    }
  });
  if (savedLayers.length === 0) return;

  ensureOutlineTarget();
  if (!outlineTarget || outlineTarget.width <= 0 || outlineTarget.height <= 0) {
    for (let i = 0; i < savedLayers.length; i++) {
      savedLayers[i][0].layers.mask = savedLayers[i][1];
    }
    return;
  }

  const prevTarget = renderer.getRenderTarget();
  const prevOverride = scene.overrideMaterial;
  const prevBackground = scene.background;
  const prevAutoClear = renderer.autoClear;
  const prevShadowAutoUpdate = renderer.shadowMap.autoUpdate;
  const prevCameraMask = camera.layers.mask;
  renderer.getClearColor(outlineClearColor);
  const prevClearAlpha = renderer.getClearAlpha();

  // Pass 1: Render white silhouette mask strictly into offscreen outlineTarget (never shown on screen)
  try {
    renderer.shadowMap.autoUpdate = false;
    scene.overrideMaterial = outlineMaskMaterial;
    scene.background = null;
    camera.layers.set(OUTLINE_LAYER);

    renderer.setRenderTarget(outlineTarget);
    renderer.setClearColor(0x000000, 1);
    renderer.clear(true, true, false);
    renderer.render(scene, camera);
  } finally {
    for (let i = 0; i < savedLayers.length; i++) {
      savedLayers[i][0].layers.mask = savedLayers[i][1];
    }
    camera.layers.mask = prevCameraMask;
    scene.overrideMaterial = prevOverride;
    scene.background = prevBackground;
    renderer.setRenderTarget(prevTarget);
    renderer.setClearColor(outlineClearColor, prevClearAlpha);
    renderer.shadowMap.autoUpdate = prevShadowAutoUpdate;
  }

  // Pass 2: Draw only outer 2px orange edge pixels over main render; discard interior & background
  outlineMaterial.uniforms.tMask.value = outlineTarget.texture;
  renderer.autoClear = false;
  try {
    renderer.render(outlineScene, outlineCamera);
  } finally {
    renderer.autoClear = prevAutoClear;
    outlineMaterial.uniforms.tMask.value = null;
  }
}

// Clay material used when Tekstur toggle is turned off
const clayMaterial = new THREE.MeshStandardMaterial({
  color: 0xb7c2d0,
  roughness: 0.68,
  metalness: 0.08,
  side: THREE.DoubleSide,
});

// ---------- App State ----------
const state = {
  currentFileName: '',
  modelRoot: null, // points to modelsGroup when at least 1 model is loaded
  models: [],      // [{ id, name, fileName, wrapper, root, stats, textureUuids }]
  nextModelIndex: 1,
  gridSize: 16,
  modelStats: { objects: 0, meshes: 0, triangles: 0, textures: 0 },
  modelCenter: new THREE.Vector3(0, 0.5, 0),
  modelRadius: 2.0,
  modelMaxDim: 3.0,
  modelBox: new THREE.Box3(new THREE.Vector3(-1.5, 0, -1.5), new THREE.Vector3(1.5, 2, 1.5)),
  selectedUuid: null,
  activeRightTab: 'lighting',
  nodeMap: new Map(), // uuid -> THREE.Object3D
  expandedUuids: new Set(),
  originalMaterials: new Map(), // mesh.uuid -> Material | Material[]
  texturesEnabled: true,
  wireframeEnabled: false,
  gridVisible: true,
  activeTool: null, // null | 'move' | 'rotate' | 'scale'
  homeCameraPos: DEFAULT_CAM_POS.clone(),
  homeTarget: DEFAULT_TARGET.clone(),
  searchQuery: '',
  cameraAnim: null,
};

const gltfLoader = new GLTFLoader();
const raycaster = new THREE.Raycaster();
const pointerNDC = new THREE.Vector2();

let toastTimer = null;
function showToast(message, variant = 'ok') {
  el.toast.textContent = message;
  el.toast.className = `toast is-${variant}`;
  el.toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.toast.hidden = true;
  }, 2800);
}

// ---------- Lighting & Shadow Core ----------
const shadowUpY = new THREE.Vector3(0, 1, 0);
const shadowUpZ = new THREE.Vector3(0, 0, -1);
const shadowLookMat = new THREE.Matrix4();
const shadowViewMat = new THREE.Matrix4();
const shadowFallbackBox = new THREE.Box3();
const shadowCornerPts = Array.from({ length: 8 }, () => new THREE.Vector3());

function updateSunAndShadowBounds() {
  const center = state.modelCenter;
  const radius = Math.max(state.modelRadius, 0.25);
  const maxDim = Math.max(state.modelMaxDim, 0.25);

  const az = THREE.MathUtils.degToRad(lightingState.sun.azimuth);
  const elRad = THREE.MathUtils.degToRad(lightingState.sun.elevation);
  const sinEl = Math.sin(elRad);
  const cosEl = Math.cos(elRad);
  const dist = Math.max(radius * 2.6, maxDim * 2.2, 6);

  const x = center.x + dist * cosEl * Math.sin(az);
  const y = center.y + dist * sinEl;
  const z = center.z + dist * cosEl * Math.cos(az);

  sunLight.position.set(x, y, z);
  sunLight.target.position.copy(center);
  sunLight.target.updateMatrixWorld();
  sunLight.color.set(lightingState.sun.color);
  sunLight.intensity = lightingState.sun.intensity;

  // Match Three.js directional shadow camera orientation to compute tight light-space bounds
  const upVec = Math.abs(sinEl) > 0.995 ? shadowUpZ : shadowUpY;
  sunLight.shadow.camera.up.copy(upVec);
  shadowLookMat.lookAt(sunLight.position, center, upVec);
  shadowLookMat.setPosition(sunLight.position);
  shadowViewMat.copy(shadowLookMat).invert();

  const box = state.modelBox && !state.modelBox.isEmpty()
    ? state.modelBox
    : shadowFallbackBox.setFromCenterAndSize(
        center,
        shadowCornerPts[0].set(maxDim, maxDim, maxDim),
      );

  const bx0 = box.min.x;
  const by0 = box.min.y;
  const bz0 = box.min.z;
  const bx1 = box.max.x;
  const by1 = box.max.y;
  const bz1 = box.max.z;

  shadowCornerPts[0].set(bx0, by0, bz0);
  shadowCornerPts[1].set(bx0, by0, bz1);
  shadowCornerPts[2].set(bx0, by1, bz0);
  shadowCornerPts[3].set(bx0, by1, bz1);
  shadowCornerPts[4].set(bx1, by0, bz0);
  shadowCornerPts[5].set(bx1, by0, bz1);
  shadowCornerPts[6].set(bx1, by1, bz0);
  shadowCornerPts[7].set(bx1, by1, bz1);

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  let maxFloorDepth = -Infinity;
  const floorY = shadowFloor ? shadowFloor.position.y : -0.002;
  const safeSinEl = Math.max(0.08, Math.abs(sinEl));

  for (let i = 0; i < 8; i++) {
    const p = shadowCornerPts[i];
    const worldY = p.y;
    p.applyMatrix4(shadowViewMat);
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
    if (p.z < minZ) minZ = p.z;
    if (p.z > maxZ) maxZ = p.z;

    const depthAtCorner = -p.z;
    if (depthAtCorner > maxFloorDepth) maxFloorDepth = depthAtCorner;
    // Extend depth far enough so cast shadows reach the floor plane even at low sun (5–15°)
    if (sinEl > 0.01 && worldY > floorY) {
      const rayToFloor = Math.min((worldY - floorY) / safeSinEl, maxDim * 14);
      const hitDepth = depthAtCorner + rayToFloor;
      if (hitDepth > maxFloorDepth) maxFloorDepth = hitDepth;
    }
  }

  const spanX = Math.max(0.5, maxX - minX);
  const spanY = Math.max(0.5, maxY - minY);
  const padX = Math.max(spanX * 0.08, maxDim * 0.06);
  const padY = Math.max(spanY * 0.08, maxDim * 0.06);

  const camLeft = minX - padX;
  const camRight = maxX + padX;
  const camBottom = minY - padY;
  const camTop = maxY + padY;
  const camNear = Math.max(0.05, -maxZ - Math.max(maxDim * 0.12, 0.2));
  const camFar = Math.max(camNear + 0.5, maxFloorDepth + Math.max(maxDim * 0.15, 0.25));

  const frustumW = camRight - camLeft;
  const frustumH = camTop - camBottom;
  lightingState.shadows.halfExtent = Math.max(frustumW, frustumH) * 0.5;

  sunLight.shadow.camera.left = camLeft;
  sunLight.shadow.camera.right = camRight;
  sunLight.shadow.camera.top = camTop;
  sunLight.shadow.camera.bottom = camBottom;
  sunLight.shadow.camera.near = camNear;
  sunLight.shadow.camera.far = camFar;
  sunLight.shadow.camera.updateProjectionMatrix();

  // Calibrate bias & normalBias from tight texel size and sun elevation to kill 5–15° acne without detaching base shadows
  const texelWorldSize = Math.max(frustumW, frustumH) / lightingState.shadows.quality;
  const clampedSinEl = Math.max(0.085, Math.abs(sinEl));
  const lowAngleT = THREE.MathUtils.clamp((25 - lightingState.sun.elevation) / 20, 0, 1);
  const angleFactor = 1.0 + lowAngleT * 1.15;
  const baseNormalBias = texelWorldSize * (0.9 + 0.35 * (1 - clampedSinEl));
  const maxNormalBias = Math.min(maxDim * 0.022, texelWorldSize * 2.8);
  sunLight.shadow.normalBias = Math.min(maxNormalBias, Math.max(0.002, baseNormalBias * angleFactor));

  const depthRange = Math.max(0.5, camFar - camNear);
  const targetWorldBias = texelWorldSize * (0.35 + lowAngleT * 0.55);
  sunLight.shadow.bias = -THREE.MathUtils.clamp(targetWorldBias / depthRange, 0.0001, 0.0008);
  sunLight.shadow.radius = 2;

  if (lightingState.shadows.enabled) {
    renderer.shadowMap.needsUpdate = true;
  }

  el.shadowInfoArea.textContent = `${frustumW.toFixed(1)}×${frustumH.toFixed(1)} m`;
}

function updatePointLightShadows(shadowsOverride) {
  const shadowsOn = shadowsOverride !== undefined
    ? Boolean(shadowsOverride)
    : Boolean(shouldUseFullQuality() && lightingState.shadows.enabled);
  const radius = Math.max(state.modelRadius, 0.25);
  const maxDim = Math.max(state.modelMaxDim, 0.25);
  let castStateChanged = false;

  for (let i = 0; i < lightingState.pointLights.length; i++) {
    const item = lightingState.pointLights[i];
    const shouldCast = Boolean(shadowsOn && i < MAX_SHADOW_POINT_LIGHTS);
    if (item.light.castShadow !== shouldCast) {
      item.light.castShadow = shouldCast;
      castStateChanged = true;
    }

    if (shouldCast) {
      if (
        item.light.shadow.mapSize.x !== POINT_LIGHT_SHADOW_MAP_SIZE ||
        item.light.shadow.mapSize.y !== POINT_LIGHT_SHADOW_MAP_SIZE
      ) {
        item.light.shadow.map?.dispose();
        item.light.shadow.map = null;
        item.light.shadow.mapSize.set(POINT_LIGHT_SHADOW_MAP_SIZE, POINT_LIGHT_SHADOW_MAP_SIZE);
      }

      const lightToCenter = item.light.position.distanceTo(state.modelCenter);
      const shadowNear = Math.max(0.04, Math.min(0.25, maxDim * 0.03, lightToCenter * 0.25 || 0.25));
      const maxReach = Math.max(lightToCenter + radius * 2.5, maxDim * 3.5);
      const shadowFar = item.distance > 0
        ? Math.max(shadowNear + 1.0, Math.min(item.distance, maxReach * 1.5))
        : Math.max(shadowNear + 1.0, maxReach);

      if (item.light.shadow.camera.near !== shadowNear || item.light.shadow.camera.far !== shadowFar) {
        item.light.shadow.camera.near = shadowNear;
        item.light.shadow.camera.far = shadowFar;
        item.light.shadow.camera.updateProjectionMatrix();
      }

      // Cube shadow face texel estimate at model distance (90° FOV per face -> 2*d / 512)
      const plTexelSize = (2 * Math.max(lightToCenter, radius * 0.8)) / POINT_LIGHT_SHADOW_MAP_SIZE;
      item.light.shadow.bias = -THREE.MathUtils.clamp(
        (plTexelSize * 0.35) / Math.max(0.5, shadowFar - shadowNear),
        0.00015,
        0.0008,
      );
      item.light.shadow.normalBias = Math.max(
        0.002,
        Math.min(maxDim * 0.024, plTexelSize * 1.6),
      );
      item.light.shadow.radius = 2;
    } else if (item.light.shadow.map) {
      item.light.shadow.map.dispose();
      item.light.shadow.map = null;
    }

    item.marker.castShadow = false;
    item.marker.receiveShadow = false;
    item.halo.castShadow = false;
    item.halo.receiveShadow = false;
  }

  if (shadowsOn && lightingState.pointLights.length > 0) {
    renderer.shadowMap.needsUpdate = true;
  }
  return castStateChanged;
}

function updateHemisphereLight() {
  hemiLight.color.set(lightingState.hemi.skyColor);
  hemiLight.groundColor.set(lightingState.hemi.groundColor);
  hemiLight.intensity = lightingState.hemi.intensity;
}

function refreshSceneMaterialsForLighting() {
  scene.traverse((child) => {
    if (!child.isMesh || !child.material) return;
    const list = Array.isArray(child.material) ? child.material : [child.material];
    for (const m of list) {
      if (m) m.needsUpdate = true;
    }
  });
}

function syncRenderQualityForMode() {
  const full = shouldUseFullQuality();
  const shadowsActive = Boolean(full && lightingState.shadows.enabled);
  const reflectionActive = Boolean(full && lightingState.reflection.enabled);
  const res = lightingState.shadows.quality;

  renderer.shadowMap.enabled = shadowsActive;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  sunLight.castShadow = shadowsActive;

  if (sunLight.shadow.mapSize.x !== res || sunLight.shadow.mapSize.y !== res) {
    sunLight.shadow.map?.dispose();
    sunLight.shadow.map = null;
    sunLight.shadow.mapSize.set(res, res);
  }

  if (shadowFloor) {
    shadowFloor.visible = shadowsActive;
  }

  if (reflectionFloor) {
    reflectionFloor.visible = reflectionActive;
    if (reflectionFloor.material?.uniforms?.uOpacity) {
      reflectionFloor.material.uniforms.uOpacity.value = lightingState.reflection.strength;
    }
  }

  if (shadowsActive) {
    updateSunAndShadowBounds();
  }
  updatePointLightShadows(shadowsActive);

  const activePlShadows = lightingState.pointLights.reduce(
    (acc, item) => acc + (item.light.castShadow ? 1 : 0),
    0,
  );
  const sig = `${shadowsActive ? 1 : 0}:${activePlShadows}`;
  if (sig !== activeShadowSignature) {
    activeShadowSignature = sig;
    refreshSceneMaterialsForLighting();
  }

  if (shadowsActive) {
    renderer.shadowMap.needsUpdate = true;
  }
}

function syncPreviewUi() {
  el.previewModeButtons.forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.previewMode === previewState.mode);
  });
  const showBadge = previewState.mode === 'manual' && previewState.manualActive;
  if (el.previewBadge) el.previewBadge.hidden = !showBadge;
  if (el.btnRefreshPreview) {
    el.btnRefreshPreview.classList.toggle('is-active', showBadge);
  }
  if (el.previewFpsWarning) {
    el.previewFpsWarning.hidden = !(
      previewState.mode === 'realtime' && previewState.lowFpsSuggested
    );
  }
}

function setPreviewMode(mode, notify = false) {
  const next = mode === 'realtime' ? 'realtime' : 'manual';
  previewState.mode = next;
  previewState.manualActive = false;
  previewState.lowFpsStartTime = null;
  previewState.lowFpsSuggested = false;

  syncRenderQualityForMode();
  syncPreviewUi();

  if (notify) {
    showToast(
      next === 'realtime'
        ? 'Mode Real-time aktif'
        : 'Mode Manual aktif (viewport ringan saat mengedit)',
      'ok',
    );
  }
}

function invalidateManualPreview() {
  if (previewState.mode !== 'manual' || !previewState.manualActive) return;
  previewState.manualActive = false;
  syncRenderQualityForMode();
  syncPreviewUi();
}

function triggerManualPreview() {
  if (previewState.mode === 'realtime') {
    if (lightingState.shadows.enabled) {
      updateSunAndShadowBounds();
      updatePointLightShadows(true);
      renderer.shadowMap.needsUpdate = true;
    }
    showToast('Mode Real-time sudah aktif', 'ok');
    return;
  }

  state.cameraAnim = null;
  const prevDamping = controls.enableDamping;
  controls.enableDamping = false;
  controls.update();
  controls.enableDamping = prevDamping;

  previewState.manualActive = true;
  syncRenderQualityForMode();
  resizeReflectionTargetToViewport();

  for (const item of lightingState.pointLights) {
    if (item.halo.visible) {
      item.halo.quaternion.copy(camera.quaternion);
    }
  }

  renderer.render(scene, camera);
  renderSelectionOutline();
  drawOrientationGizmo();

  previewCamPos.copy(camera.position);
  previewCamTarget.copy(controls.target);
  syncPreviewUi();
}

function applyReflectionSettings(notify = false) {
  const enabled = lightingState.reflection.enabled;
  const pct = Math.round(lightingState.reflection.strength * 100);

  if (el.reflectionToggleBtn) {
    el.reflectionToggleBtn.textContent = enabled ? 'NYALA' : 'MATI';
    el.reflectionToggleBtn.classList.toggle('is-on', enabled);
    el.reflectionToggleBtn.setAttribute('aria-pressed', String(enabled));
  }
  if (el.reflectionStrength) {
    el.reflectionStrength.value = String(lightingState.reflection.strength);
  }
  if (el.reflectionStrengthVal) {
    el.reflectionStrengthVal.textContent = `${pct}%`;
  }

  syncRenderQualityForMode();
  if (notify) {
    showToast(enabled ? `Pantulan aktif (${pct}%)` : 'Pantulan dimatikan', 'ok');
  }
}

function applyShadowSettings(notify = false) {
  const enabled = lightingState.shadows.enabled;
  const res = lightingState.shadows.quality;

  syncRenderQualityForMode();
  renderPointLightUi();

  // Sync UI
  el.shadowToggleBtn.textContent = enabled ? 'NYALA' : 'MATI';
  el.shadowToggleBtn.classList.toggle('is-on', enabled);
  el.shadowToggleBtn.setAttribute('aria-pressed', String(enabled));
  el.shadowInfoRes.textContent = `${res}×${res}`;
  el.shadowResButtons.forEach((btn) => {
    const btnRes = Number(btn.dataset.shadowRes);
    btn.classList.toggle('is-active', btnRes === res);
  });

  if (notify) {
    if (enabled && lightingState.pointLights.length > MAX_SHADOW_POINT_LIGHTS) {
      showToast(
        `Bayangan aktif (${res}px). Maksimal ${MAX_SHADOW_POINT_LIGHTS} PointLight berbayang demi performa.`,
        'error',
      );
    } else if (enabled && previewState.mode === 'manual') {
      showToast(`Bayangan aktif (${res}px). Tekan refresh untuk pratinjau.`, 'ok');
    } else {
      showToast(enabled ? `Bayangan aktif (${res}px)` : 'Bayangan dimatikan', 'ok');
    }
  }
}

function syncLightingUi() {
  el.exposureSlider.value = String(lightingState.exposure);
  el.exposureVal.textContent = lightingState.exposure.toFixed(2);

  el.sunAzimuth.value = String(lightingState.sun.azimuth);
  el.sunAzimuthVal.textContent = `${Math.round(lightingState.sun.azimuth)}°`;

  el.sunElevation.value = String(lightingState.sun.elevation);
  el.sunElevationVal.textContent = `${Math.round(lightingState.sun.elevation)}°`;

  el.sunColor.value = lightingState.sun.color;
  el.sunColorHex.textContent = lightingState.sun.color.toUpperCase();

  el.sunIntensity.value = String(lightingState.sun.intensity);
  el.sunIntensityVal.textContent = lightingState.sun.intensity.toFixed(2);

  el.hemiSkyColor.value = lightingState.hemi.skyColor;
  el.hemiSkyHex.textContent = lightingState.hemi.skyColor.toUpperCase();

  el.hemiGroundColor.value = lightingState.hemi.groundColor;
  el.hemiGroundHex.textContent = lightingState.hemi.groundColor.toUpperCase();

  el.hemiIntensity.value = String(lightingState.hemi.intensity);
  el.hemiIntensityVal.textContent = lightingState.hemi.intensity.toFixed(2);

  el.presetButtons.forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.preset === lightingState.preset);
  });

  const activePreset = LIGHTING_PRESETS[lightingState.preset];
  if (activePreset) {
    el.lightingLabel.textContent = activePreset.label;
    el.viewportWrap.classList.remove('mood-siang', 'mood-sore', 'mood-malam');
    el.viewportWrap.classList.add(`mood-${lightingState.preset}`);
  }
}

function applyPreset(presetKey, notify = false) {
  const preset = LIGHTING_PRESETS[presetKey];
  if (!preset) return;

  lightingState.preset = presetKey;
  lightingState.exposure = preset.exposure;
  lightingState.sun = { ...preset.sun };
  lightingState.hemi = { ...preset.hemi };

  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = lightingState.exposure;
  scene.environmentIntensity = preset.envIntensity;

  updateSunAndShadowBounds();
  updateHemisphereLight();
  syncLightingUi();

  if (notify) {
    showToast(`Preset pencahayaan: ${preset.label}`, 'ok');
  }
}

// ---------- PointLight Management + TransformControls ----------
function getSelectedPointLight() {
  return lightingState.pointLights.find((p) => p.id === lightingState.selectedPointLightId) || null;
}

function isPointLightTabActive() {
  const panel1 = document.getElementById('panel-1');
  return Boolean(
    state.activeRightTab === 'lighting' &&
      panel1 &&
      panel1.classList.contains('is-open'),
  );
}

function getSelectedSceneObject() {
  return state.selectedUuid ? state.nodeMap.get(state.selectedUuid) || null : null;
}

const TOOL_MODE_MAP = {
  move: 'translate',
  rotate: 'rotate',
  scale: 'scale',
};

function syncToolButtons() {
  const buttons = [
    ['move', el.toolMove],
    ['rotate', el.toolRotate],
    ['scale', el.toolScale],
  ];
  for (const [tool, btn] of buttons) {
    if (!btn) continue;
    const active = state.activeTool === tool;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
  }
}

function setActiveTool(tool) {
  const next = state.activeTool === tool ? null : tool;
  state.activeTool = next;
  syncToolButtons();
  invalidateManualPreview();
  syncTransformAttachment();
}

function syncTransformAttachment() {
  const selLight = getSelectedPointLight();
  const attachLight = Boolean(selLight && isPointLightTabActive());
  const selObj = getSelectedSceneObject();
  const attachObject = Boolean(!attachLight && state.activeTool && selObj);

  for (const item of lightingState.pointLights) {
    const isSel = selLight && item.id === selLight.id;
    item.halo.visible = Boolean(isSel);
    item.marker.material.opacity = isSel ? 1.0 : 0.78;
    const baseScale = Math.max(0.45, Math.min(2.5, state.modelMaxDim * 0.28));
    item.marker.scale.setScalar(isSel ? baseScale * 1.15 : baseScale);
  }

  if (attachLight) {
    transformControls.setMode('translate');
    transformControls.setSpace('world');
    transformControls.attach(selLight.light);
    transformHelper.visible = true;
  } else if (attachObject) {
    const mode = TOOL_MODE_MAP[state.activeTool] || 'translate';
    transformControls.setMode(mode);
    transformControls.setSpace(mode === 'translate' ? 'world' : 'local');
    transformControls.attach(selObj);
    transformHelper.visible = true;
  } else {
    transformControls.detach();
    transformHelper.visible = false;
  }
  transformHelper.traverse((child) => {
    if (child.isMesh || child.isLine || child.isPoints) {
      child.castShadow = false;
      child.receiveShadow = false;
    }
  });
}

function updateSelectedPointLightPosUi() {
  const sel = getSelectedPointLight();
  if (!sel) return;
  el.plPosX.textContent = sel.light.position.x.toFixed(2);
  el.plPosY.textContent = sel.light.position.y.toFixed(2);
  el.plPosZ.textContent = sel.light.position.z.toFixed(2);
}

let inspectorTransformRefs = null;
const tmpWorldPos = new THREE.Vector3();
const tmpSizeBox = new THREE.Box3();
const tmpSizeVec = new THREE.Vector3();
let lastShadowBoundsUpdate = 0;

function updateSelectedObjectInspectorTransform(obj) {
  if (!obj || !inspectorTransformRefs) return;
  obj.updateWorldMatrix(true, false);
  obj.getWorldPosition(tmpWorldPos);
  if (inspectorTransformRefs.pos) {
    inspectorTransformRefs.pos.x.textContent = fmtNum(tmpWorldPos.x, 3);
    inspectorTransformRefs.pos.y.textContent = fmtNum(tmpWorldPos.y, 3);
    inspectorTransformRefs.pos.z.textContent = fmtNum(tmpWorldPos.z, 3);
  }
  if (inspectorTransformRefs.rot) {
    inspectorTransformRefs.rot.x.textContent = fmtNum(THREE.MathUtils.radToDeg(obj.rotation.x), 1);
    inspectorTransformRefs.rot.y.textContent = fmtNum(THREE.MathUtils.radToDeg(obj.rotation.y), 1);
    inspectorTransformRefs.rot.z.textContent = fmtNum(THREE.MathUtils.radToDeg(obj.rotation.z), 1);
  }
  if (inspectorTransformRefs.scale) {
    inspectorTransformRefs.scale.x.textContent = fmtNum(obj.scale.x, 2);
    inspectorTransformRefs.scale.y.textContent = fmtNum(obj.scale.y, 2);
    inspectorTransformRefs.scale.z.textContent = fmtNum(obj.scale.z, 2);
  }
  if (inspectorTransformRefs.size) {
    tmpSizeBox.setFromObject(obj);
    if (!tmpSizeBox.isEmpty()) {
      tmpSizeBox.getSize(tmpSizeVec);
      inspectorTransformRefs.size.textContent = `${fmtNum(tmpSizeVec.x, 2)} × ${fmtNum(tmpSizeVec.y, 2)} × ${fmtNum(tmpSizeVec.z, 2)}`;
    }
  }
}

function refreshModelBoundsForShadows() {
  if (!state.modelRoot || state.models.length === 0) return;
  state.modelRoot.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(state.modelRoot);
  if (box.isEmpty()) return;
  box.getCenter(state.modelCenter);
  const size = box.getSize(new THREE.Vector3());
  state.modelMaxDim = Math.max(size.x, size.y, size.z, 0.1);
  const sphere = box.getBoundingSphere(new THREE.Sphere());
  state.modelRadius = Math.max(sphere.radius, 0.1);
  state.modelBox.copy(box);
  updateSunAndShadowBounds();
  updatePointLightShadows();
  if (lightingState.shadows.enabled && shouldUseFullQuality()) {
    renderer.shadowMap.needsUpdate = true;
  }
}

transformControls.addEventListener('objectChange', () => {
  const target = transformControls.object;
  if (!target) return;
  invalidateManualPreview();

  const selLight = getSelectedPointLight();
  if (selLight && target === selLight.light) {
    updateSelectedPointLightPosUi();
    if (lightingState.shadows.enabled && shouldUseFullQuality() && selLight.light.castShadow) {
      const now = performance.now();
      if (now - lastShadowBoundsUpdate >= 80) {
        lastShadowBoundsUpdate = now;
        updatePointLightShadows(true);
      } else {
        renderer.shadowMap.needsUpdate = true;
      }
    }
    return;
  }

  const selObj = getSelectedSceneObject();
  if (selObj && target === selObj) {
    selObj.updateMatrixWorld(true);
    updateSelectedObjectInspectorTransform(selObj);
    if (lightingState.shadows.enabled && shouldUseFullQuality()) {
      const now = performance.now();
      if (now - lastShadowBoundsUpdate >= 100) {
        lastShadowBoundsUpdate = now;
        refreshModelBoundsForShadows();
      } else {
        renderer.shadowMap.needsUpdate = true;
      }
    }
  }
});

function renderPointLightUi() {
  el.plList.replaceChildren();
  const sel = getSelectedPointLight();
  el.plDeleteBtn.disabled = !sel;

  if (lightingState.pointLights.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'hint-micro';
    empty.textContent = 'Belum ada PointLight. Klik Tambah Lampu untuk menambahkan sumber cahaya titik.';
    el.plList.appendChild(empty);
    el.plEditor.hidden = true;
    syncTransformAttachment();
    return;
  }

  for (let idx = 0; idx < lightingState.pointLights.length; idx++) {
    const item = lightingState.pointLights[idx];
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'pl-item';
    if (sel && sel.id === item.id) btn.classList.add('is-selected');

    const dot = document.createElement('span');
    dot.className = 'pl-dot';
    dot.style.background = item.color;

    const name = document.createElement('span');
    name.className = 'pl-item-name';
    name.textContent = item.name;

    if (lightingState.shadows.enabled && idx < MAX_SHADOW_POINT_LIGHTS) {
      const badge = document.createElement('span');
      badge.textContent = 'Berat';
      badge.title = 'Bayangan PointLight aktif (berat untuk performa)';
      badge.style.fontSize = '10px';
      badge.style.lineHeight = '1';
      badge.style.padding = '2px 5px';
      badge.style.marginLeft = '4px';
      badge.style.borderRadius = '4px';
      badge.style.background = '#92400e';
      badge.style.color = '#fef3c7';
      badge.style.fontWeight = '600';
      badge.style.verticalAlign = 'middle';
      name.appendChild(badge);
    } else if (lightingState.shadows.enabled && idx >= MAX_SHADOW_POINT_LIGHTS) {
      const badge = document.createElement('span');
      badge.textContent = 'Tanpa bayangan';
      badge.title = `Maksimal ${MAX_SHADOW_POINT_LIGHTS} PointLight berbayang`;
      badge.style.fontSize = '10px';
      badge.style.lineHeight = '1';
      badge.style.padding = '2px 5px';
      badge.style.marginLeft = '4px';
      badge.style.borderRadius = '4px';
      badge.style.background = '#3f3f46';
      badge.style.color = '#d4d4d8';
      badge.style.verticalAlign = 'middle';
      name.appendChild(badge);
    }

    const meta = document.createElement('span');
    meta.className = 'pl-item-meta';
    meta.textContent = `${item.intensity.toFixed(1)} | ${item.distance === 0 ? '∞' : `${item.distance.toFixed(0)}m`}`;

    btn.append(dot, name, meta);
    btn.addEventListener('click', () => selectPointLight(item.id));
    el.plList.appendChild(btn);
  }

  if (lightingState.shadows.enabled && lightingState.pointLights.length > MAX_SHADOW_POINT_LIGHTS) {
    const note = document.createElement('p');
    note.className = 'hint-micro';
    note.style.color = '#fbbf24';
    note.textContent = `Batas bayangan: maksimal ${MAX_SHADOW_POINT_LIGHTS} PointLight berbayang demi performa.`;
    el.plList.appendChild(note);
  }

  if (sel) {
    el.plEditor.hidden = false;
    el.plSelectedName.textContent = sel.name;
    el.plColor.value = sel.color;
    el.plColorHex.textContent = sel.color.toUpperCase();
    el.plIntensity.value = String(sel.intensity);
    el.plIntensityVal.textContent = sel.intensity.toFixed(1);
    el.plDistance.value = String(sel.distance);
    el.plDistanceVal.textContent = sel.distance === 0 ? '∞' : `${sel.distance.toFixed(1)} m`;
    updateSelectedPointLightPosUi();
  } else {
    el.plEditor.hidden = true;
  }

  syncTransformAttachment();
}

function addPointLight() {
  const index = lightingState.nextPointLightIndex++;
  const id = `pl-${index}-${Date.now()}`;
  const defaultColors = ['#38bdf8', '#fbbf24', '#fb7185', '#4ade80', '#c084fc'];
  const color = defaultColors[(index - 1) % defaultColors.length];
  const spread = Math.max(1.4, state.modelRadius * 0.9);
  const angle = (index - 1) * 1.45;
  const x = state.modelCenter.x + Math.cos(angle) * spread;
  const y = state.modelCenter.y + Math.max(0.8, state.modelMaxDim * 0.48);
  const z = state.modelCenter.z + Math.sin(angle) * spread;
  const defaultDistance = Math.max(12, Math.round(state.modelMaxDim * 5));
  const defaultIntensity = 8.0;

  // decay = 1 yields predictable illumination across imported models of varying scales
  const light = new THREE.PointLight(color, defaultIntensity, defaultDistance, 1);
  light.name = `PointLight ${index}`;
  light.castShadow = false;
  light.position.set(x, y, z);

  const markerMat = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0.95,
    depthTest: true,
  });
  const marker = new THREE.Mesh(plMarkerGeo, markerMat);
  marker.userData.pointLightId = id;
  marker.castShadow = false;
  marker.receiveShadow = false;
  light.add(marker);

  const haloMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.85,
  });
  const halo = new THREE.Mesh(plHaloGeo, haloMat);
  halo.visible = false;
  halo.castShadow = false;
  halo.receiveShadow = false;
  marker.add(halo);

  pointLightsGroup.add(light);

  const entry = {
    id,
    name: `PointLight ${index}`,
    light,
    marker,
    halo,
    color,
    intensity: defaultIntensity,
    distance: defaultDistance,
  };
  lightingState.pointLights.push(entry);
  lightingState.selectedPointLightId = id;

  // Ensure slider range comfortably fits larger models
  if (defaultDistance > Number(el.plDistance.max)) {
    el.plDistance.max = String(Math.ceil(defaultDistance * 1.5));
  }

  updatePointLightShadows();
  refreshSceneMaterialsForLighting();
  setRightTab('lighting');
  renderPointLightUi();

  if (lightingState.shadows.enabled && lightingState.pointLights.length > MAX_SHADOW_POINT_LIGHTS) {
    showToast(
      `Maksimal ${MAX_SHADOW_POINT_LIGHTS} PointLight berbayang demi performa. ${entry.name} tidak menghasilkan bayangan.`,
      'error',
    );
  } else {
    showToast(`${entry.name} ditambahkan`, 'ok');
  }
}

function selectPointLight(id) {
  invalidateManualPreview();
  lightingState.selectedPointLightId = id;
  renderPointLightUi();
}

function deleteSelectedPointLight() {
  const sel = getSelectedPointLight();
  if (!sel) return;

  transformControls.detach();
  pointLightsGroup.remove(sel.light);
  sel.marker.material?.dispose?.();
  sel.halo.material?.dispose?.();
  sel.light.dispose?.();

  lightingState.pointLights = lightingState.pointLights.filter((p) => p.id !== sel.id);
  lightingState.selectedPointLightId =
    lightingState.pointLights.length > 0
      ? lightingState.pointLights[lightingState.pointLights.length - 1].id
      : null;

  updatePointLightShadows();
  refreshSceneMaterialsForLighting();
  renderPointLightUi();
  showToast(`${sel.name} dihapus`, 'ok');
}

function setRightTab(_tabName) {
  state.activeRightTab = 'lighting';

  if (el.tabInspector) {
    el.tabInspector.classList.remove('is-active');
    el.tabInspector.setAttribute('aria-selected', 'false');
  }
  if (el.tabLighting) {
    el.tabLighting.classList.add('is-active');
    el.tabLighting.setAttribute('aria-selected', 'true');
  }

  if (el.inspectorPanelWrap) el.inspectorPanelWrap.hidden = true;
  if (el.lightingPanelWrap) el.lightingPanelWrap.hidden = false;

  syncTransformAttachment();
}

// Initialize default preset (Siang), shadows (MATI), reflection (MATI), and preview mode (Manual)
applyPreset('siang', false);
applyShadowSettings(false);
applyReflectionSettings(false);
setPreviewMode('manual', false);
renderPointLightUi();

// ---------- Resize Handling ----------
function handleResize() {
  closeTreeContextMenu();
  invalidateManualPreview();
  const rect = el.viewportWrap.getBoundingClientRect();
  const w = Math.max(1, Math.floor(rect.width));
  const h = Math.max(1, Math.floor(rect.height));
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  ensureOutlineTarget();
  resizeReflectionTargetToViewport();
}
const resizeObserver = new ResizeObserver(handleResize);
resizeObserver.observe(el.viewportWrap);
window.addEventListener('resize', handleResize);
handleResize();

// ---------- Formatting Helpers ----------
function fmtNum(v, decimals = 3) {
  if (!Number.isFinite(v)) return '0.000';
  const cleaned = Math.abs(v) < 0.00005 ? 0 : v;
  return cleaned.toFixed(decimals);
}

function fmtInt(n) {
  return Math.round(n).toLocaleString('id-ID');
}

function fmtCompactInt(n) {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return String(n);
}

function getObjectDisplayName(obj) {
  if (obj.name && obj.name.trim().length > 0) return obj.name.trim();
  return `${getObjectTypeLabel(obj)}`;
}

function getObjectTypeLabel(obj) {
  if (obj.isSkinnedMesh) return 'SkinnedMesh';
  if (obj.isInstancedMesh) return 'InstancedMesh';
  if (obj.isMesh) return 'Mesh';
  if (obj.isLight) return 'Light';
  if (obj.isCamera) return 'Camera';
  if (obj.isBone) return 'Bone';
  if (obj.isGroup) return 'Group';
  if (obj.isScene) return 'Scene';
  return 'Object3D';
}

function getMeshTriangles(mesh) {
  const geo = mesh?.geometry;
  if (!geo) return 0;
  const count = geo.index ? geo.index.count : (geo.attributes?.position?.count || 0);
  const multiplier = mesh.isInstancedMesh ? mesh.count : 1;
  return Math.floor(count / 3) * multiplier;
}

function getMeshVertices(mesh) {
  const geo = mesh?.geometry;
  if (!geo?.attributes?.position) return 0;
  const multiplier = mesh.isInstancedMesh ? mesh.count : 1;
  return geo.attributes.position.count * multiplier;
}

function getSubtreeStats(obj) {
  let triangles = 0;
  let vertices = 0;
  let meshCount = 0;
  obj.traverse((child) => {
    if (child.isMesh) {
      meshCount += 1;
      triangles += getMeshTriangles(child);
      vertices += getMeshVertices(child);
    }
  });
  return { triangles, vertices, meshCount };
}

function collectTextureInfo(material) {
  const slots = [
    ['map', 'Base Color'],
    ['normalMap', 'Normal'],
    ['roughnessMap', 'Roughness'],
    ['metalnessMap', 'Metalness'],
    ['emissiveMap', 'Emissive'],
    ['aoMap', 'AO'],
    ['alphaMap', 'Alpha'],
    ['bumpMap', 'Bump'],
  ];
  const found = [];
  for (const [prop, label] of slots) {
    const tex = material?.[prop];
    if (tex && tex.isTexture) {
      const img = tex.image;
      const dim = img && img.width && img.height ? ` ${img.width}x${img.height}` : '';
      found.push(`${label}${dim}`);
    }
  }
  return found;
}

// ---------- Material & Texture Controls ----------
function applyMaterialFlags() {
  if (!state.modelRoot) return;
  clayMaterial.wireframe = state.wireframeEnabled;

  state.modelRoot.traverse((child) => {
    if (!child.isMesh) return;
    const orig = state.originalMaterials.get(child.uuid);
    if (!orig) return;

    if (state.texturesEnabled) {
      child.material = orig;
      const list = Array.isArray(orig) ? orig : [orig];
      for (const m of list) {
        if (m) {
          m.wireframe = state.wireframeEnabled;
          m.needsUpdate = true;
        }
      }
    } else {
      child.material = clayMaterial;
    }
  });
}

function enhanceTextures(material, maxAniso) {
  const texProps = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap', 'alphaMap', 'bumpMap'];
  const uniqueSet = new Set();
  for (const prop of texProps) {
    const tex = material?.[prop];
    if (tex && tex.isTexture) {
      if (tex.magFilter !== THREE.NearestFilter) {
        tex.anisotropy = Math.min(8, maxAniso);
      }
      if (prop === 'map' || prop === 'emissiveMap') {
        tex.colorSpace = THREE.SRGBColorSpace;
      }
      tex.needsUpdate = true;
      uniqueSet.add(tex.uuid);
    }
  }
  return uniqueSet;
}

// ---------- Cleanup / Dispose ----------
function disposeObjectResources(root) {
  const geometries = new Set();
  const materials = new Set();
  const textures = new Set();

  root.traverse((child) => {
    if (child.geometry) geometries.add(child.geometry);
    const matRef = state.originalMaterials.get(child.uuid) || child.material;
    if (matRef) {
      const list = Array.isArray(matRef) ? matRef : [matRef];
      for (const m of list) {
        if (m && m !== clayMaterial) materials.add(m);
      }
    }
  });

  for (const mat of materials) {
    for (const value of Object.values(mat)) {
      if (value && value.isTexture) textures.add(value);
    }
    mat.dispose?.();
  }
  for (const tex of textures) tex.dispose?.();
  for (const geo of geometries) geo.dispose?.();
}

function clearSelectionBox() {
  selectedObjectRef = null;
}

function updateSelectionBox(targetObj) {
  selectedObjectRef = targetObj || null;
}

// ---------- Camera Framing & Animation ----------
function frameObject(obj, animate = false) {
  invalidateManualPreview();
  const box = new THREE.Box3().setFromObject(obj);
  if (box.isEmpty()) return;

  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const maxDim = Math.max(size.x, size.y, size.z, 0.1);
  const sphere = box.getBoundingSphere(new THREE.Sphere());
  const radius = Math.max(sphere.radius, 0.05);

  // Store model metrics so shadows & PointLights adapt to model size
  state.modelCenter.copy(center);
  state.modelRadius = radius;
  state.modelMaxDim = maxDim;
  state.modelBox.copy(box);

  const fovRad = THREE.MathUtils.degToRad(camera.fov);
  const fitHeightDist = radius / Math.sin(fovRad / 2);
  const fitWidthDist = fitHeightDist / Math.max(camera.aspect, 0.5);
  const distance = Math.max(fitHeightDist, fitWidthDist) * 1.18;

  const dir = new THREE.Vector3(0.85, 0.58, 1.0).normalize();
  const targetPos = center.clone().addScaledVector(dir, distance);

  state.homeCameraPos.copy(targetPos);
  state.homeTarget.copy(center);

  // Scale grid, shadow floor, reflector & adaptive camera clipping to the scene bounds
  const footprint = Math.max(size.x, size.z, maxDim * 0.8);
  const gridSize = Math.max(4, Math.ceil((footprint * 2.6) / 2) * 2);
  state.gridSize = gridSize;
  rebuildGrid(gridSize, maxDim);
  gridGroup.visible = state.gridVisible;

  updateCameraClipPlanes(maxDim, distance, state.gridSize);

  // Refit directional sun & point light shadow maps to the loaded model
  updateSunAndShadowBounds();
  updatePointLightShadows();
  syncTransformAttachment();

  if (animate) {
    startCameraAnim(targetPos, center);
  } else {
    state.cameraAnim = null;
    camera.position.copy(targetPos);
    controls.target.copy(center);
    controls.update();
  }
}

function startCameraAnim(toPos, toTarget, durationMs = 360) {
  state.cameraAnim = {
    startTime: performance.now(),
    duration: durationMs,
    fromPos: camera.position.clone(),
    toPos: toPos.clone(),
    fromTarget: controls.target.clone(),
    toTarget: toTarget.clone(),
  };
}

function resetCamera() {
  invalidateManualPreview();
  startCameraAnim(state.homeCameraPos, state.homeTarget, 340);
  showToast('Kamera direset', 'ok');
}

// ---------- Load GLB ----------
function setLoading(active, text = 'Memuat model...') {
  el.loadingOverlay.hidden = !active;
  el.loadingText.textContent = text;
  if (active) {
    el.statusDot.className = 'status-dot is-loading';
  } else {
    el.statusDot.className = state.modelRoot ? 'status-dot is-loaded' : 'status-dot';
  }
}

function stripModelExtension(fileName) {
  return String(fileName || '')
    .replace(/\.(glb|gltf|bbmodel)$/i, '')
    .trim() || 'Model';
}

function getUniqueModelName(baseName) {
  const cleanBase = (baseName || 'Model').trim() || 'Model';
  const existing = new Set(state.models.map((m) => m.name.toLowerCase()));
  if (!existing.has(cleanBase.toLowerCase())) return cleanBase;
  let n = 2;
  while (existing.has(`${cleanBase} ${n}`.toLowerCase())) {
    n += 1;
  }
  return `${cleanBase} ${n}`;
}

function getModelEntryByWrapper(obj) {
  if (!obj) return null;
  return state.models.find((m) => m.wrapper === obj) || null;
}

function getModelEntryForObject(obj) {
  let curr = obj;
  while (curr && curr !== modelsGroup && curr !== scene) {
    const match = getModelEntryByWrapper(curr);
    if (match) return match;
    curr = curr.parent;
  }
  return null;
}

function isObjectInside(obj, ancestor) {
  let curr = obj;
  while (curr) {
    if (curr === ancestor) return true;
    curr = curr.parent;
  }
  return false;
}

function recomputeSceneMetrics() {
  let totalObjects = 0;
  let totalMeshes = 0;
  let totalTris = 0;
  const allTex = new Set();

  for (const m of state.models) {
    totalObjects += m.stats.objects;
    totalMeshes += m.stats.meshes;
    totalTris += m.stats.triangles;
    m.textureUuids.forEach((id) => allTex.add(id));
  }

  const count = state.models.length;
  state.modelRoot = count > 0 ? modelsGroup : null;
  state.modelStats = {
    objects: totalObjects,
    meshes: totalMeshes,
    triangles: totalTris,
    textures: allTex.size,
  };

  if (count === 0) {
    state.currentFileName = '';
    el.viewportEmpty.hidden = false;
    el.hierarchySearchWrap.hidden = true;
    el.hierarchySearch.value = '';
    state.searchQuery = '';
    el.statusFilename.textContent = 'Tidak ada file';
    el.statusFilename.title = '';
    el.statusDot.className = 'status-dot';
    el.statusMetaSep.hidden = true;
    el.statusMeta.hidden = true;
    el.statusMeta.textContent = '';
    el.hierarchyCount.textContent = '0';
  } else if (count === 1) {
    const single = state.models[0];
    state.currentFileName = single.fileName;
    el.viewportEmpty.hidden = true;
    el.hierarchySearchWrap.hidden = totalObjects < 6;
    el.statusFilename.textContent = single.name;
    el.statusFilename.title = single.fileName;
    el.statusDot.className = 'status-dot is-loaded';
    el.statusMetaSep.hidden = false;
    el.statusMeta.hidden = false;
    el.statusMeta.textContent = `${totalMeshes} mesh • ${fmtCompactInt(totalTris)} tris • ${allTex.size} tekstur`;
    el.hierarchyCount.textContent = String(totalObjects);
  } else {
    state.currentFileName = `${count} model`;
    el.viewportEmpty.hidden = true;
    el.hierarchySearchWrap.hidden = totalObjects < 6;
    el.statusFilename.textContent = `${count} model`;
    el.statusFilename.title = state.models.map((m) => m.name).join(', ');
    el.statusDot.className = 'status-dot is-loaded';
    el.statusMetaSep.hidden = false;
    el.statusMeta.hidden = false;
    el.statusMeta.textContent = `${totalMeshes} mesh • ${fmtCompactInt(totalTris)} tris • ${allTex.size} tekstur`;
    el.hierarchyCount.textContent = String(totalObjects);
  }
}

function resetSceneBoundsToDefault() {
  state.modelCenter.set(0, 0.5, 0);
  state.modelRadius = 2.0;
  state.modelMaxDim = 3.0;
  state.modelBox.set(new THREE.Vector3(-1.5, 0, -1.5), new THREE.Vector3(1.5, 2, 1.5));
  state.gridSize = 16;
  state.homeCameraPos.copy(DEFAULT_CAM_POS);
  state.homeTarget.copy(DEFAULT_TARGET);
  rebuildGrid(16, state.modelMaxDim);
  gridGroup.visible = state.gridVisible;
  updateCameraClipPlanes(state.modelMaxDim, DEFAULT_CAM_POS.distanceTo(DEFAULT_TARGET), state.gridSize);
  updateSunAndShadowBounds();
  updatePointLightShadows();
  syncRenderQualityForMode();
}

function readFileAsArrayBuffer(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file dari perangkat'));
    reader.onload = (ev) => {
      const buf = ev.target?.result;
      if (buf instanceof ArrayBuffer) resolve(buf);
      else reject(new Error('Data file tidak valid'));
    };
    reader.readAsArrayBuffer(file);
  });
}

function readFileAsText(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file dari perangkat'));
    reader.onload = (ev) => {
      const text = ev.target?.result;
      if (typeof text === 'string' && text.trim()) resolve(text);
      else reject(new Error('File .bbmodel kosong atau tidak valid'));
    };
    reader.readAsText(file);
  });
}

function parseGltfBuffer(buffer) {
  return new Promise((resolve, reject) => {
    gltfLoader.parse(
      buffer,
      '',
      (gltf) => resolve(gltf),
      (err) => reject(err || new Error('Format GLB tidak valid atau rusak')),
    );
  });
}

let isImportingModels = false;
async function loadModelFiles(fileList) {
  const files = Array.from(fileList || []).filter(Boolean);
  if (files.length === 0 || isImportingModels) return;

  const supported = [];
  let unsupportedCount = 0;
  for (const file of files) {
    const lower = (file.name || '').toLowerCase();
    if (lower.endsWith('.glb') || lower.endsWith('.gltf') || lower.endsWith('.bbmodel')) {
      supported.push(file);
    } else {
      unsupportedCount += 1;
    }
  }

  if (supported.length === 0) {
    showToast('Pilih file berformat .glb, .gltf, atau .bbmodel', 'error');
    return;
  }

  const hadExistingModels = state.models.length > 0;
  isImportingModels = true;
  let loadedCount = 0;
  const warnings = [];
  const errors = [];

  try {
    for (let i = 0; i < supported.length; i++) {
      const file = supported[i];
      const lower = (file.name || '').toLowerCase();
      setLoading(
        true,
        supported.length > 1
          ? `Memuat (${i + 1}/${supported.length}) ${file.name}...`
          : `Memuat ${file.name}...`,
      );
      try {
        if (lower.endsWith('.bbmodel')) {
          const text = await readFileAsText(file);
          const result = await parseBbmodel(text, file.name);
          applyLoadedModel(result, file.name, { deferFrame: true, silentSuccess: true });
          loadedCount += 1;
          if (result.warnings?.length) warnings.push(...result.warnings);
        } else {
          const buffer = await readFileAsArrayBuffer(file);
          const gltf = await parseGltfBuffer(buffer);
          applyLoadedModel(gltf, file.name, { deferFrame: true, silentSuccess: true });
          loadedCount += 1;
        }
      } catch (err) {
        console.error(err);
        errors.push(`${file.name}: ${err?.message || 'format tidak valid'}`);
      }
    }

    if (loadedCount > 0 && state.modelRoot) {
      applyMaterialFlags();
      frameObject(modelsGroup, hadExistingModels);
      if (lightingState.shadows.enabled && shouldUseFullQuality()) {
        renderer.shadowMap.needsUpdate = true;
      }
      renderHierarchy();
      syncTransformAttachment();
    }
  } finally {
    isImportingModels = false;
    setLoading(false);
  }

  if (unsupportedCount > 0) {
    errors.push(`${unsupportedCount} file tidak didukung dilewati.`);
  }
  if (errors.length > 0) {
    showToast(errors[0], 'error');
  } else if (warnings.length > 0) {
    showToast(warnings.join(' '), 'error');
  } else if (loadedCount === 1) {
    const last = state.models[state.models.length - 1];
    showToast(`Model ditambahkan: ${last?.name || supported[0].name}`, 'ok');
  } else if (loadedCount > 1) {
    showToast(`${loadedCount} model ditambahkan`, 'ok');
  }
}

function handleSelectedModelFile(file) {
  if (file) loadModelFiles([file]);
}

function applyLoadedModel(gltf, fileName, options = {}) {
  const root = gltf.scene || gltf.scenes?.[0];
  if (!root) {
    throw new Error('Model tidak berisi scene 3D');
  }

  const hadExisting = state.models.length > 0;
  const rawBaseName = stripModelExtension(fileName) || root.name || 'Model';
  const uniqueName = getUniqueModelName(rawBaseName);
  const modelId = `model-${state.nextModelIndex++}`;

  // Wrap inside a clean container so centering offset lives on root, while wrapper transform is free
  const wrapper = new THREE.Group();
  wrapper.name = uniqueName;
  wrapper.userData.modelId = modelId;
  root.userData.modelId = modelId;
  wrapper.add(root);

  // Measure and center horizontally at local (0, 0), resting base on Y = 0
  wrapper.updateMatrixWorld(true);
  const rawBox = new THREE.Box3().setFromObject(wrapper);
  let newSize = new THREE.Vector3(1, 1, 1);
  if (!rawBox.isEmpty()) {
    const center = rawBox.getCenter(new THREE.Vector3());
    root.position.x -= center.x;
    root.position.z -= center.z;
    root.position.y -= rawBox.min.y;
    rawBox.getSize(newSize);
  }
  wrapper.updateMatrixWorld(true);

  // Place new models to the right (+X) of existing models so they never overlap
  if (hadExisting) {
    modelsGroup.updateMatrixWorld(true);
    const existingBox = new THREE.Box3().setFromObject(modelsGroup);
    if (!existingBox.isEmpty()) {
      const gap = Math.max(0.5, Math.min(4.0, Math.max(newSize.x, newSize.z, 1) * 0.25));
      wrapper.position.x = existingBox.max.x + gap + newSize.x * 0.5;
    }
  }

  modelsGroup.add(wrapper);
  wrapper.updateMatrixWorld(true);

  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const textureUuids = new Set();
  let totalObjects = 1; // count wrapper as the model's root entry
  let totalMeshes = 0;
  let totalTris = 0;

  state.nodeMap.set(wrapper.uuid, wrapper);
  root.traverse((child) => {
    if (child !== root) {
      totalObjects += 1;
    } else if (root.isMesh || root.children.length === 0) {
      totalObjects += 1;
    }
    state.nodeMap.set(child.uuid, child);

    if (child.isMesh) {
      totalMeshes += 1;
      totalTris += getMeshTriangles(child);
      child.castShadow = true;
      child.receiveShadow = true;

      if (child.material) {
        state.originalMaterials.set(child.uuid, child.material);
        const list = Array.isArray(child.material) ? child.material : [child.material];
        for (const m of list) {
          // Use FrontSide shadow casting on DoubleSide materials to reduce self-shadow stripes
          if (m && m.side === THREE.DoubleSide) {
            m.shadowSide = THREE.FrontSide;
          }
          const found = enhanceTextures(m, maxAniso);
          found.forEach((id) => textureUuids.add(id));
        }
      }
    }
  });

  // Auto-expand the new model row for quick scanning
  state.expandedUuids.add(wrapper.uuid);
  if (root.children.length > 0) {
    state.expandedUuids.add(root.uuid);
  }

  const entry = {
    id: modelId,
    name: uniqueName,
    fileName,
    wrapper,
    root,
    stats: {
      objects: totalObjects,
      meshes: totalMeshes,
      triangles: totalTris,
      textures: textureUuids.size,
    },
    textureUuids,
  };
  state.models.push(entry);

  invalidateManualPreview();
  recomputeSceneMetrics();

  if (!options.deferFrame) {
    applyMaterialFlags();
    frameObject(modelsGroup, hadExisting);
    if (lightingState.shadows.enabled && shouldUseFullQuality()) {
      renderer.shadowMap.needsUpdate = true;
    }
    renderHierarchy();
    syncTransformAttachment();
  }

  if (!options.silentSuccess) {
    showToast(`Model ditambahkan: ${uniqueName}`, 'ok');
  }
  return entry;
}

function deleteModelById(modelId) {
  const idx = state.models.findIndex((m) => m.id === modelId);
  if (idx === -1) return;
  const entry = state.models[idx];

  closeTreeContextMenu();
  invalidateManualPreview();

  const selObj = getSelectedSceneObject();
  if (selObj && isObjectInside(selObj, entry.wrapper)) {
    transformControls.detach();
    state.selectedUuid = null;
    clearSelectionBox();
  }
  if (activeDetailsObjUuid) {
    const detObj = state.nodeMap.get(activeDetailsObjUuid);
    if (!detObj || isObjectInside(detObj, entry.wrapper)) {
      closeObjectDetailsDialog();
    }
  }

  entry.wrapper.traverse((child) => {
    state.nodeMap.delete(child.uuid);
    state.expandedUuids.delete(child.uuid);
    state.originalMaterials.delete(child.uuid);
  });

  modelsGroup.remove(entry.wrapper);
  disposeObjectResources(entry.wrapper);
  state.models.splice(idx, 1);

  recomputeSceneMetrics();

  if (state.models.length > 0) {
    modelsGroup.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(modelsGroup);
    if (!box.isEmpty()) {
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      const maxDim = Math.max(size.x, size.y, size.z, 0.1);
      const sphere = box.getBoundingSphere(new THREE.Sphere());
      state.modelCenter.copy(center);
      state.modelMaxDim = maxDim;
      state.modelRadius = Math.max(sphere.radius, 0.1);
      state.modelBox.copy(box);

      const footprint = Math.max(size.x, size.z, maxDim * 0.8);
      const gridSize = Math.max(4, Math.ceil((footprint * 2.6) / 2) * 2);
      state.gridSize = gridSize;
      rebuildGrid(gridSize, maxDim);
      gridGroup.visible = state.gridVisible;

      const camDist = camera.position.distanceTo(center);
      updateCameraClipPlanes(maxDim, Math.max(camDist, sphere.radius * 2.5), state.gridSize);
      updateSunAndShadowBounds();
      updatePointLightShadows();
      syncRenderQualityForMode();
    }
  } else {
    resetSceneBoundsToDefault();
  }

  renderHierarchy();
  syncTransformAttachment();
  showToast(`Model dihapus: ${entry.name}`, 'ok');
}

// ---------- Hierarchy Panel ----------
function createNodeIconSvg(obj) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('aria-hidden', 'true');
  let typeClass = 'type-group';
  let markup = '<path d="M2.5 5l5.5-3 5.5 3v6L8 14l-5.5-3V5z" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linejoin="round"/>';

  if (obj.isMesh) {
    typeClass = 'type-mesh';
    markup = '<path d="M8 1.8l6 3.2v6L8 14.2 2 11V5l6-3.2z" fill="currentColor" fill-opacity="0.2" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/><path d="M2 5l6 3.2L14 5M8 8.2v6" fill="none" stroke="currentColor" stroke-width="1.1"/>';
  } else if (obj.isLight) {
    typeClass = 'type-light';
    markup = '<circle cx="8" cy="8" r="3" fill="currentColor" fill-opacity="0.3" stroke="currentColor" stroke-width="1.3"/><path d="M8 1.5v2M8 12.5v2M1.5 8h2M12.5 8h2" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/>';
  } else if (obj.isCamera) {
    typeClass = 'type-camera';
    markup = '<rect x="1.8" y="4.5" width="8.5" height="7" rx="1.2" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M10.3 7l4-2v6l-4-2z" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/>';
  }

  svg.classList.add('tree-icon', typeClass);
  svg.innerHTML = markup;
  return svg;
}

// Extensible menu items for each hierarchy row's three-dots popup (future: Cut, Copy, Paste)
const TREE_CONTEXT_MENU_ITEMS = [
  {
    id: 'details',
    label: 'Details',
    action: (obj) => openObjectDetailsDialog(obj),
  },
];

let activeDetailsObjUuid = null;
let pendingDeleteModelId = null;

function closeTreeContextMenu() {
  if (activeTreeMenuBtn) {
    activeTreeMenuBtn.classList.remove('is-open');
    activeTreeMenuBtn.setAttribute('aria-expanded', 'false');
    activeTreeMenuBtn = null;
  }
  if (el.treeContextMenu) {
    el.treeContextMenu.hidden = true;
    el.treeContextMenu.replaceChildren();
  }
}

function openDeleteConfirmDialog(modelEntry) {
  if (!modelEntry || !el.deleteConfirmOverlay) return;
  closeTreeContextMenu();
  pendingDeleteModelId = modelEntry.id;
  if (el.deleteConfirmMsg) {
    el.deleteConfirmMsg.textContent = `Hapus model "${modelEntry.name}" beserta semua turunannya dari adegan?`;
  }
  el.deleteConfirmOverlay.hidden = false;
}

function closeDeleteConfirmDialog() {
  pendingDeleteModelId = null;
  if (el.deleteConfirmOverlay) {
    el.deleteConfirmOverlay.hidden = true;
  }
}

function openTreeContextMenu(obj, anchorBtn) {
  if (!el.treeContextMenu || !obj || !anchorBtn) return;

  if (activeTreeMenuBtn === anchorBtn && !el.treeContextMenu.hidden) {
    closeTreeContextMenu();
    return;
  }

  closeTreeContextMenu();
  el.treeContextMenu.replaceChildren();

  const items = [...TREE_CONTEXT_MENU_ITEMS];
  const modelEntry = getModelEntryByWrapper(obj);
  if (modelEntry) {
    items.push({
      id: 'delete',
      label: 'Hapus',
      danger: true,
      action: () => openDeleteConfirmDialog(modelEntry),
    });
  }

  for (const item of items) {
    const menuBtn = document.createElement('button');
    menuBtn.type = 'button';
    menuBtn.role = 'menuitem';
    menuBtn.textContent = item.label;
    menuBtn.dataset.action = item.id;
    if (item.danger) menuBtn.classList.add('is-danger');
    if (item.disabled) menuBtn.disabled = true;
    menuBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      closeTreeContextMenu();
      item.action(obj);
    });
    el.treeContextMenu.appendChild(menuBtn);
  }

  el.treeContextMenu.style.left = '0px';
  el.treeContextMenu.style.top = '0px';
  el.treeContextMenu.hidden = false;

  const anchorRect = anchorBtn.getBoundingClientRect();
  const menuRect = el.treeContextMenu.getBoundingClientRect();
  const pad = 8;

  let left = anchorRect.right - menuRect.width;
  if (left < pad) left = pad;
  if (left + menuRect.width > window.innerWidth - pad) {
    left = Math.max(pad, window.innerWidth - menuRect.width - pad);
  }

  let top = anchorRect.bottom + 4;
  if (top + menuRect.height > window.innerHeight - pad) {
    top = anchorRect.top - menuRect.height - 4;
  }
  if (top < pad) top = pad;

  el.treeContextMenu.style.left = `${Math.round(left)}px`;
  el.treeContextMenu.style.top = `${Math.round(top)}px`;

  activeTreeMenuBtn = anchorBtn;
  anchorBtn.classList.add('is-open');
  anchorBtn.setAttribute('aria-expanded', 'true');
}

function closeObjectDetailsDialog() {
  activeDetailsObjUuid = null;
  inspectorTransformRefs = null;
  if (el.objectDetailsOverlay) {
    el.objectDetailsOverlay.hidden = true;
  }
}

function openObjectDetailsDialog(obj) {
  if (!obj || !el.objectDetailsOverlay) return;
  closeTreeContextMenu();
  activeDetailsObjUuid = obj.uuid;
  renderObjectDetails(obj);
  el.objectDetailsOverlay.hidden = false;
}

function getDisplayedChildrenForNode(obj, modelEntry) {
  if (modelEntry && obj === modelEntry.wrapper) {
    return modelEntry.root.isMesh ? [modelEntry.root] : (modelEntry.root.children || []);
  }
  return obj.children || [];
}

function renderHierarchy() {
  closeTreeContextMenu();
  el.hierarchyList.replaceChildren();

  if (!state.models || state.models.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty-state';
    empty.innerHTML = `
      <svg class="empty-icon" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" />
        <path d="M12 12l8-4.5M12 12v9M12 12L4 7.5" fill="none" stroke="currentColor" stroke-width="1.3" opacity="0.6" />
      </svg>
      <p class="empty-title">Belum ada model</p>
      <p class="empty-sub">Import file .GLB atau .BBModel lewat menu Import</p>
    `;
    el.hierarchyList.appendChild(empty);
    return;
  }

  const query = state.searchQuery.trim().toLowerCase();
  const frag = document.createDocumentFragment();

  const matchesQuery = (obj, modelEntry) => {
    if (!query) return true;
    if (getObjectDisplayName(obj).toLowerCase().includes(query)) return true;
    return getDisplayedChildrenForNode(obj, modelEntry).some((child) => matchesQuery(child, modelEntry));
  };

  function appendNode(obj, depth, modelEntry) {
    if (!matchesQuery(obj, modelEntry)) return;

    const row = document.createElement('div');
    row.className = 'tree-row';
    if (obj.uuid === state.selectedUuid) row.classList.add('is-selected');
    row.style.paddingLeft = `${6 + depth * 12}px`;
    row.dataset.uuid = obj.uuid;
    row.setAttribute('role', 'treeitem');
    row.setAttribute('aria-selected', String(obj.uuid === state.selectedUuid));

    const displayedChildren = getDisplayedChildrenForNode(obj, modelEntry);
    const hasChildren = displayedChildren.length > 0;
    const isExpanded = Boolean(query) || state.expandedUuids.has(obj.uuid);

    const caret = document.createElement('button');
    caret.type = 'button';
    caret.className = 'tree-caret';
    if (!hasChildren) {
      caret.classList.add('is-spacer');
    } else if (isExpanded) {
      caret.classList.add('is-expanded');
    }
    caret.innerHTML = '<svg viewBox="0 0 12 12"><path d="M4 2l4 4-4 4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    caret.addEventListener('click', (e) => {
      e.stopPropagation();
      if (state.expandedUuids.has(obj.uuid)) state.expandedUuids.delete(obj.uuid);
      else state.expandedUuids.add(obj.uuid);
      renderHierarchy();
    });
    row.appendChild(caret);

    row.appendChild(createNodeIconSvg(obj));

    const label = document.createElement('span');
    label.className = 'tree-label';
    label.textContent = getObjectDisplayName(obj);
    row.appendChild(label);

    if (obj.isMesh) {
      const tris = document.createElement('span');
      tris.className = 'tree-tris';
      tris.textContent = fmtCompactInt(getMeshTriangles(obj));
      row.appendChild(tris);
    }

    const moreBtn = document.createElement('button');
    moreBtn.type = 'button';
    moreBtn.className = 'tree-more-btn';
    moreBtn.title = 'Opsi';
    moreBtn.setAttribute('aria-label', `Opsi ${getObjectDisplayName(obj)}`);
    moreBtn.setAttribute('aria-haspopup', 'menu');
    moreBtn.setAttribute('aria-expanded', 'false');
    moreBtn.innerHTML = '<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><circle cx="8" cy="3.2" r="1.35"/><circle cx="8" cy="8" r="1.35"/><circle cx="8" cy="12.8" r="1.35"/></svg>';
    moreBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      selectObject(obj.uuid, { skipScroll: true });
      const freshBtn = el.hierarchyList.querySelector(
        `.tree-row[data-uuid="${CSS.escape(obj.uuid)}"] .tree-more-btn`,
      ) || moreBtn;
      openTreeContextMenu(obj, freshBtn);
    });
    row.appendChild(moreBtn);

    row.addEventListener('click', () => {
      closeTreeContextMenu();
      selectObject(obj.uuid);
    });
    frag.appendChild(row);

    if (hasChildren && isExpanded) {
      for (const child of displayedChildren) {
        appendNode(child, depth + 1, modelEntry);
      }
    }
  }

  for (const modelEntry of state.models) {
    appendNode(modelEntry.wrapper, 0, modelEntry);
  }
  el.hierarchyList.appendChild(frag);
}

// ---------- Inspector Panel ----------
function makeVec3Row(labelText, x, y, z, decimals = 3) {
  const row = document.createElement('div');
  row.className = 'vec3-row';

  const lbl = document.createElement('span');
  lbl.className = 'vec3-label';
  lbl.textContent = labelText;
  row.appendChild(lbl);

  const grid = document.createElement('div');
  grid.className = 'vec3-grid';

  for (const [axis, val] of [['x', x], ['y', y], ['z', z]]) {
    const pill = document.createElement('div');
    pill.className = 'axis-pill';

    const k = document.createElement('span');
    k.className = `axis-key ${axis}`;
    k.textContent = axis.toUpperCase();

    const v = document.createElement('span');
    v.className = 'axis-val';
    v.textContent = fmtNum(val, decimals);

    pill.append(k, v);
    grid.appendChild(pill);
  }

  row.appendChild(grid);
  return row;
}

function makeKvRow(labelText, valueText, highlight = false) {
  const row = document.createElement('div');
  row.className = 'kv-row';

  const l = document.createElement('span');
  l.className = 'kv-label';
  l.textContent = labelText;

  const v = document.createElement('span');
  v.className = highlight ? 'kv-value is-highlight' : 'kv-value';
  v.textContent = valueText;

  row.append(l, v);
  return row;
}

function makeCard(titleText) {
  const card = document.createElement('div');
  card.className = 'inspector-card';

  const head = document.createElement('div');
  head.className = 'inspector-card-title';
  head.textContent = titleText;

  const body = document.createElement('div');
  body.className = 'inspector-card-body';

  card.append(head, body);
  return { card, body };
}

function renderObjectDetails(obj) {
  inspectorTransformRefs = null;
  if (!el.objectDetailsBody) return;
  el.objectDetailsBody.replaceChildren();

  if (!obj) {
    if (el.objectDetailsTypeBadge) el.objectDetailsTypeBadge.hidden = true;
    return;
  }

  const modelEntry = getModelEntryByWrapper(obj);
  const owningModel = modelEntry || getModelEntryForObject(obj);
  const isModelRoot = Boolean(modelEntry);
  const typeLabel = isModelRoot ? 'Model' : getObjectTypeLabel(obj);
  if (el.objectDetailsTypeBadge) {
    el.objectDetailsTypeBadge.textContent = typeLabel;
    el.objectDetailsTypeBadge.hidden = false;
  }

  if (isModelRoot) {
    const summary = makeCard('RINGKASAN MODEL');
    summary.body.append(
      makeKvRow('Objek', fmtInt(modelEntry.stats.objects)),
      makeKvRow('Mesh', fmtInt(modelEntry.stats.meshes)),
      makeKvRow('Total Segitiga', fmtInt(modelEntry.stats.triangles), true),
      makeKvRow('Tekstur Unik', fmtInt(modelEntry.stats.textures)),
    );
    el.objectDetailsBody.appendChild(summary.card);
  }

  const idCard = makeCard('OBJEK');
  const nameEl = document.createElement('div');
  nameEl.className = 'obj-name-value';
  nameEl.textContent = getObjectDisplayName(obj);
  idCard.body.appendChild(nameEl);
  idCard.body.appendChild(makeKvRow('Tipe', typeLabel));

  const chain = [];
  let p = obj.parent;
  while (p && p !== modelsGroup && p !== scene) {
    if (!owningModel || p !== owningModel.root) {
      chain.unshift(getObjectDisplayName(p));
    }
    p = p.parent;
  }
  if (chain.length > 0) {
    const pathEl = document.createElement('div');
    pathEl.className = 'obj-path-value';
    pathEl.textContent = chain.join(' / ');
    idCard.body.appendChild(pathEl);
  }
  el.objectDetailsBody.appendChild(idCard.card);

  obj.updateWorldMatrix(true, false);
  const worldPos = new THREE.Vector3();
  obj.getWorldPosition(worldPos);
  const rx = THREE.MathUtils.radToDeg(obj.rotation.x);
  const ry = THREE.MathUtils.radToDeg(obj.rotation.y);
  const rz = THREE.MathUtils.radToDeg(obj.rotation.z);

  const posRow = makeVec3Row('Posisi', worldPos.x, worldPos.y, worldPos.z, 3);
  const rotRow = makeVec3Row('Rotasi', rx, ry, rz, 1);
  const scaleRow = makeVec3Row('Skala', obj.scale.x, obj.scale.y, obj.scale.z, 2);

  const posVals = posRow.querySelectorAll('.axis-val');
  const rotVals = rotRow.querySelectorAll('.axis-val');
  const scaleVals = scaleRow.querySelectorAll('.axis-val');

  const txCard = makeCard('TRANSFORM');
  txCard.body.append(posRow, rotRow, scaleRow);
  el.objectDetailsBody.appendChild(txCard.card);

  const stats = obj.isMesh
    ? { triangles: getMeshTriangles(obj), vertices: getMeshVertices(obj), meshCount: 1 }
    : getSubtreeStats(obj);
  const geoCard = makeCard('GEOMETRI');
  geoCard.body.append(
    makeKvRow('Segitiga', fmtInt(stats.triangles), true),
    makeKvRow('Vertex', fmtInt(stats.vertices)),
  );
  if (!obj.isMesh) {
    geoCard.body.append(makeKvRow('Mesh Anak', fmtInt(stats.meshCount)));
  }

  let sizeValEl = null;
  const bbox = new THREE.Box3().setFromObject(obj);
  if (!bbox.isEmpty()) {
    const sz = bbox.getSize(new THREE.Vector3());
    const sizeRow = makeKvRow('Ukuran (m)', `${fmtNum(sz.x, 2)} × ${fmtNum(sz.y, 2)} × ${fmtNum(sz.z, 2)}`);
    sizeValEl = sizeRow.querySelector('.kv-value');
    geoCard.body.append(sizeRow);
  }
  el.objectDetailsBody.appendChild(geoCard.card);

  inspectorTransformRefs = {
    pos: posVals.length === 3 ? { x: posVals[0], y: posVals[1], z: posVals[2] } : null,
    rot: rotVals.length === 3 ? { x: rotVals[0], y: rotVals[1], z: rotVals[2] } : null,
    scale: scaleVals.length === 3 ? { x: scaleVals[0], y: scaleVals[1], z: scaleVals[2] } : null,
    size: sizeValEl,
  };

  const matSet = new Set();
  if (obj.isMesh) {
    const orig = state.originalMaterials.get(obj.uuid) || obj.material;
    const list = Array.isArray(orig) ? orig : [orig];
    list.forEach((m) => m && matSet.add(m));
  } else {
    obj.traverse((child) => {
      if (child.isMesh && matSet.size < 8) {
        const orig = state.originalMaterials.get(child.uuid) || child.material;
        const list = Array.isArray(orig) ? orig : [orig];
        list.forEach((m) => m && matSet.add(m));
      }
    });
  }

  if (matSet.size > 0) {
    const matCard = makeCard('MATERIAL & TEKSTUR');
    for (const mat of matSet) {
      const box = document.createElement('div');
      box.className = 'mat-item';

      const head = document.createElement('div');
      head.className = 'mat-header';

      const swatch = document.createElement('span');
      swatch.className = 'mat-swatch';
      if (mat.color?.getStyle) swatch.style.background = mat.color.getStyle();
      else swatch.style.background = '#64748b';

      const mName = document.createElement('span');
      mName.className = 'mat-name';
      mName.textContent = mat.name || mat.type || 'Material';

      head.append(swatch, mName);
      box.appendChild(head);

      const texTags = document.createElement('div');
      texTags.className = 'tex-tags';
      const texInfos = collectTextureInfo(mat);
      if (texInfos.length === 0) {
        const noneTag = document.createElement('span');
        noneTag.className = 'tex-tag is-none';
        noneTag.textContent = 'Tanpa tekstur';
        texTags.appendChild(noneTag);
      } else {
        for (const info of texInfos) {
          const tag = document.createElement('span');
          tag.className = 'tex-tag';
          tag.textContent = info;
          texTags.appendChild(tag);
        }
      }
      box.appendChild(texTags);
      matCard.body.appendChild(box);
    }
    el.objectDetailsBody.appendChild(matCard.card);
  }
}

function renderInspector(obj) {
  if (!el.objectDetailsOverlay || el.objectDetailsOverlay.hidden) {
    inspectorTransformRefs = null;
    return;
  }
  if (!obj) {
    closeObjectDetailsDialog();
    return;
  }
  if (activeDetailsObjUuid === obj.uuid) {
    renderObjectDetails(obj);
  }
}

// ---------- Object Selection ----------
function selectObject(uuid, options = {}) {
  invalidateManualPreview();
  state.selectedUuid = uuid;
  const obj = uuid ? state.nodeMap.get(uuid) || null : null;

  if (obj) {
    let curr = obj.parent;
    while (curr && curr !== state.modelRoot && curr !== scene) {
      state.expandedUuids.add(curr.uuid);
      curr = curr.parent;
    }
  }

  updateSelectionBox(obj);
  renderHierarchy();
  renderInspector(obj);
  syncTransformAttachment();

  if (obj && !options.skipScroll) {
    const activeRow = el.hierarchyList.querySelector(`.tree-row.is-selected`);
    activeRow?.scrollIntoView({ block: 'nearest' });
  }
}

// ---------- Pointer Raycasting (Mouse Left Click + Touch Tap Fallback) ----------
let downInfo = null;

el.canvas.addEventListener('pointerdown', (e) => {
  closeFileMenu();
  // Never start selection when interacting with TransformControls gizmo
  if (isDraggingTransform || transformControls.dragging || (transformHelper.visible && transformControls.axis !== null)) {
    downInfo = null;
    return;
  }
  const isLeftMouse = e.pointerType === 'mouse' && e.button === 0;
  const isTouch = e.pointerType === 'touch' && e.isPrimary;
  if (isLeftMouse || isTouch) {
    downInfo = { x: e.clientX, y: e.clientY, pointerType: e.pointerType, time: performance.now() };
  } else {
    downInfo = null;
  }
});

el.canvas.addEventListener('pointerup', (e) => {
  if (!downInfo) return;
  if (isDraggingTransform || transformControls.dragging || performance.now() - lastGizmoDragEndTime < 120) {
    downInfo = null;
    return;
  }
  const dx = e.clientX - downInfo.x;
  const dy = e.clientY - downInfo.y;
  const dist = Math.hypot(dx, dy);
  const dt = performance.now() - downInfo.time;
  const maxMove = downInfo.pointerType === 'touch' ? 9 : 6;
  const maxDuration = downInfo.pointerType === 'touch' ? 400 : 800;
  downInfo = null;

  if (dist > maxMove || dt > maxDuration) return;

  const rect = el.canvas.getBoundingClientRect();
  pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

  raycaster.setFromCamera(pointerNDC, camera);

  // Check PointLight markers first so users can click lamps in the viewport
  if (lightingState.pointLights.length > 0) {
    const markers = lightingState.pointLights.map((p) => p.marker);
    const lightHits = raycaster.intersectObjects(markers, false);
    if (lightHits.length > 0) {
      const id = lightHits[0].object.userData.pointLightId;
      if (id) {
        const plTabBtn = document.querySelector('.panel-right .side-btn[data-target="panel-1"]');
        if (plTabBtn && !plTabBtn.classList.contains('is-active')) {
          plTabBtn.click();
        } else {
          setRightTab('lighting');
        }
        selectPointLight(id);
        return;
      }
    }
  }

  if (!state.modelRoot) return;

  const hits = raycaster.intersectObject(state.modelRoot, true);
  const meshHit = hits.find((h) => h.object && h.object.isMesh && h.object.visible);

  if (meshHit) {
    selectObject(meshHit.object.uuid);
  } else {
    selectObject(null);
  }
});

el.canvas.addEventListener('pointercancel', () => {
  downInfo = null;
});

// ---------- Menu, Tabs & Toolbar Wiring ----------
function closeFileMenu() {
  el.menuFileDropdown.hidden = true;
  el.menuFileBtn.setAttribute('aria-expanded', 'false');
}

function closeEditMenu() {
  if (el.menuEditDropdown) el.menuEditDropdown.hidden = true;
  if (el.menuEditBtn) el.menuEditBtn.setAttribute('aria-expanded', 'false');
}

function closeSystemMenu() {
  if (el.menuSystemDropdown) el.menuSystemDropdown.hidden = true;
  if (el.systemSubmenu) el.systemSubmenu.hidden = true;
  if (el.menuSystemBtn) el.menuSystemBtn.setAttribute('aria-expanded', 'false');
  if (el.systemSubmenuBtn) el.systemSubmenuBtn.setAttribute('aria-expanded', 'false');
}

function toggleSystemMenu() {
  if (!el.menuSystemDropdown) return;
  const isOpen = !el.menuSystemDropdown.hidden;
  closeFileMenu();
  closeEditMenu();
  el.menuSystemDropdown.hidden = isOpen;
  if (isOpen && el.systemSubmenu) {
    el.systemSubmenu.hidden = true;
    el.systemSubmenuBtn?.setAttribute('aria-expanded', 'false');
  }
  el.menuSystemBtn?.setAttribute('aria-expanded', String(!isOpen));
}

function toggleFileMenu() {
  const isOpen = !el.menuFileDropdown.hidden;
  closeSystemMenu();
  closeEditMenu();
  el.menuFileDropdown.hidden = isOpen;
  el.menuFileBtn.setAttribute('aria-expanded', String(!isOpen));
}

function toggleEditMenu() {
  if (!el.menuEditDropdown) return;
  const isOpen = !el.menuEditDropdown.hidden;
  closeSystemMenu();
  closeFileMenu();
  el.menuEditDropdown.hidden = isOpen;
  el.menuEditBtn?.setAttribute('aria-expanded', String(!isOpen));
}

function openFilePicker(mode = 'all') {
  closeFileMenu();
  closeEditMenu();
  closeSystemMenu();
  if (mode === 'bbmodel') {
    el.fileInput.accept = '.bbmodel,.json';
  } else if (mode === 'glb') {
    el.fileInput.accept = '.glb,.gltf';
  } else {
    el.fileInput.accept = '.glb,.gltf,.bbmodel';
  }
  el.fileInput.value = '';
  el.fileInput.click();
}

el.menuSystemBtn?.addEventListener('click', (e) => {
  e.stopPropagation();
  toggleSystemMenu();
});

el.systemSubmenuBtn?.addEventListener('click', (e) => {
  e.stopPropagation();
  if (!el.systemSubmenu) return;
  const isOpen = !el.systemSubmenu.hidden;
  el.systemSubmenu.hidden = isOpen;
  el.systemSubmenuBtn.setAttribute('aria-expanded', String(!isOpen));
});

el.systemSubmenuGroup?.addEventListener('pointerenter', (e) => {
  if (e.pointerType !== 'mouse' || !el.systemSubmenu || el.menuSystemDropdown?.hidden) return;
  el.systemSubmenu.hidden = false;
  el.systemSubmenuBtn?.setAttribute('aria-expanded', 'true');
});

el.menuFileBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  toggleFileMenu();
});

el.menuEditBtn?.addEventListener('click', (e) => {
  e.stopPropagation();
  toggleEditMenu();
});

document.addEventListener('click', (e) => {
  if (!el.menuFileGroup.contains(e.target)) closeFileMenu();
  if (el.editMenuGroup && !el.editMenuGroup.contains(e.target)) closeEditMenu();
  if (el.systemMenuGroup && !el.systemMenuGroup.contains(e.target)) closeSystemMenu();
});

el.actionImportGlb.addEventListener('click', () => openFilePicker('glb'));
el.actionImportBbmodel?.addEventListener('click', () => openFilePicker('bbmodel'));
el.viewportImportBtn.addEventListener('click', () => openFilePicker('all'));
el.actionResetMenu.addEventListener('click', () => {
  closeEditMenu();
  closeFileMenu();
  resetCamera();
});
el.btnResetCamera.addEventListener('click', resetCamera);

el.fileInput.addEventListener('change', (e) => {
  const files = e.target.files;
  if (files && files.length > 0) loadModelFiles(files);
});

el.toggleGrid.addEventListener('click', () => {
  invalidateManualPreview();
  state.gridVisible = !state.gridVisible;
  gridGroup.visible = state.gridVisible;
  el.toggleGrid.classList.toggle('is-active', state.gridVisible);
  el.toggleGrid.setAttribute('aria-pressed', String(state.gridVisible));
});

el.toggleTextures.addEventListener('click', () => {
  invalidateManualPreview();
  state.texturesEnabled = !state.texturesEnabled;
  el.toggleTextures.classList.toggle('is-active', state.texturesEnabled);
  el.toggleTextures.setAttribute('aria-pressed', String(state.texturesEnabled));
  applyMaterialFlags();
  showToast(state.texturesEnabled ? 'Tekstur aktif' : 'Mode clay (tanpa tekstur)', 'ok');
});

el.toggleWireframe.addEventListener('click', () => {
  invalidateManualPreview();
  state.wireframeEnabled = !state.wireframeEnabled;
  el.toggleWireframe.classList.toggle('is-active', state.wireframeEnabled);
  el.toggleWireframe.setAttribute('aria-pressed', String(state.wireframeEnabled));
  applyMaterialFlags();
});

el.btnRefreshPreview?.addEventListener('click', () => {
  triggerManualPreview();
});

el.cycleLighting.addEventListener('click', () => {
  invalidateManualPreview();
  const currentIdx = PRESET_ORDER.indexOf(lightingState.preset);
  const nextKey = PRESET_ORDER[(currentIdx + 1) % PRESET_ORDER.length];
  applyPreset(nextKey, true);
});

el.toggleLeftPanel.addEventListener('click', () => {
  const collapsed = el.workspace.classList.toggle('left-collapsed');
  el.toggleLeftPanel.classList.toggle('is-active', !collapsed);
  el.toggleLeftPanel.setAttribute('aria-pressed', String(!collapsed));
});

el.toggleRightPanel.addEventListener('click', () => {
  const collapsed = el.workspace.classList.toggle('right-collapsed');
  el.toggleRightPanel.classList.toggle('is-active', !collapsed);
  el.toggleRightPanel.setAttribute('aria-pressed', String(!collapsed));
});

el.tabInspector?.addEventListener('click', () => setRightTab('lighting'));
el.tabLighting?.addEventListener('click', () => setRightTab('lighting'));

document.querySelectorAll('.panel-right .menu .side-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    setTimeout(() => syncTransformAttachment(), 0);
  });
});

el.hierarchyList.addEventListener('scroll', () => {
  closeTreeContextMenu();
}, { passive: true });

document.addEventListener('pointerdown', (e) => {
  if (!el.treeContextMenu || el.treeContextMenu.hidden) return;
  const target = e.target;
  if (
    target instanceof Node &&
    (el.treeContextMenu.contains(target) ||
      (target instanceof Element && target.closest('.tree-more-btn')))
  ) {
    return;
  }
  closeTreeContextMenu();
});

el.objectDetailsCloseBtn?.addEventListener('click', () => {
  closeObjectDetailsDialog();
});

el.objectDetailsOverlay?.addEventListener('click', (e) => {
  if (e.target === el.objectDetailsOverlay) {
    closeObjectDetailsDialog();
  }
});

el.deleteCancelBtn?.addEventListener('click', () => {
  closeDeleteConfirmDialog();
});

el.deleteConfirmBtn?.addEventListener('click', () => {
  const targetId = pendingDeleteModelId;
  closeDeleteConfirmDialog();
  if (targetId) deleteModelById(targetId);
});

el.deleteConfirmOverlay?.addEventListener('click', (e) => {
  if (e.target === el.deleteConfirmOverlay) {
    closeDeleteConfirmDialog();
  }
});

el.toolMove?.addEventListener('click', () => setActiveTool('move'));
el.toolRotate?.addEventListener('click', () => setActiveTool('rotate'));
el.toolScale?.addEventListener('click', () => setActiveTool('scale'));
syncToolButtons();

// Lighting Controls Wiring
el.presetButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    invalidateManualPreview();
    const key = btn.dataset.preset;
    if (key) applyPreset(key, true);
  });
});

el.exposureSlider.addEventListener('input', (e) => {
  invalidateManualPreview();
  const val = parseFloat(e.target.value);
  lightingState.exposure = val;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = val;
  el.exposureVal.textContent = val.toFixed(2);
});

el.sunAzimuth.addEventListener('input', (e) => {
  invalidateManualPreview();
  const val = parseFloat(e.target.value);
  lightingState.sun.azimuth = val;
  el.sunAzimuthVal.textContent = `${Math.round(val)}°`;
  updateSunAndShadowBounds();
});

el.sunElevation.addEventListener('input', (e) => {
  invalidateManualPreview();
  const val = parseFloat(e.target.value);
  lightingState.sun.elevation = val;
  el.sunElevationVal.textContent = `${Math.round(val)}°`;
  updateSunAndShadowBounds();
});

el.sunColor.addEventListener('input', (e) => {
  invalidateManualPreview();
  const hex = e.target.value;
  lightingState.sun.color = hex;
  el.sunColorHex.textContent = hex.toUpperCase();
  updateSunAndShadowBounds();
});

el.sunIntensity.addEventListener('input', (e) => {
  invalidateManualPreview();
  const val = parseFloat(e.target.value);
  lightingState.sun.intensity = val;
  el.sunIntensityVal.textContent = val.toFixed(2);
  updateSunAndShadowBounds();
});

el.hemiSkyColor.addEventListener('input', (e) => {
  invalidateManualPreview();
  const hex = e.target.value;
  lightingState.hemi.skyColor = hex;
  el.hemiSkyHex.textContent = hex.toUpperCase();
  updateHemisphereLight();
});

el.hemiGroundColor.addEventListener('input', (e) => {
  invalidateManualPreview();
  const hex = e.target.value;
  lightingState.hemi.groundColor = hex;
  el.hemiGroundHex.textContent = hex.toUpperCase();
  updateHemisphereLight();
});

el.hemiIntensity.addEventListener('input', (e) => {
  invalidateManualPreview();
  const val = parseFloat(e.target.value);
  lightingState.hemi.intensity = val;
  el.hemiIntensityVal.textContent = val.toFixed(2);
  updateHemisphereLight();
});

// PointLight UI Wiring
el.plAddBtn.addEventListener('click', () => {
  invalidateManualPreview();
  addPointLight();
});
el.plDeleteBtn.addEventListener('click', () => {
  invalidateManualPreview();
  deleteSelectedPointLight();
});

el.plColor.addEventListener('input', (e) => {
  invalidateManualPreview();
  const sel = getSelectedPointLight();
  if (!sel) return;
  const hex = e.target.value;
  sel.color = hex;
  sel.light.color.set(hex);
  sel.marker.material.color.set(hex);
  el.plColorHex.textContent = hex.toUpperCase();
  renderPointLightUi();
});

el.plIntensity.addEventListener('input', (e) => {
  invalidateManualPreview();
  const sel = getSelectedPointLight();
  if (!sel) return;
  const val = parseFloat(e.target.value);
  sel.intensity = val;
  sel.light.intensity = val;
  el.plIntensityVal.textContent = val.toFixed(1);
  // Update metadata in list row without rebuilding the slider being dragged
  const activeMeta = el.plList.querySelector('.pl-item.is-selected .pl-item-meta');
  if (activeMeta) activeMeta.textContent = `${val.toFixed(1)} | ${sel.distance === 0 ? '∞' : `${sel.distance.toFixed(0)}m`}`;
});

el.plDistance.addEventListener('input', (e) => {
  invalidateManualPreview();
  const sel = getSelectedPointLight();
  if (!sel) return;
  const val = parseFloat(e.target.value);
  sel.distance = val;
  sel.light.distance = val;
  el.plDistanceVal.textContent = val === 0 ? '∞' : `${val.toFixed(1)} m`;
  const activeMeta = el.plList.querySelector('.pl-item.is-selected .pl-item-meta');
  if (activeMeta) activeMeta.textContent = `${sel.intensity.toFixed(1)} | ${val === 0 ? '∞' : `${val.toFixed(0)}m`}`;
  if (lightingState.shadows.enabled && shouldUseFullQuality() && sel.light.castShadow) {
    updatePointLightShadows(true);
  }
});

// Preview Mode & Reflection Controls Wiring
el.previewModeButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    const mode = btn.dataset.previewMode;
    if (mode) setPreviewMode(mode, true);
  });
});

el.reflectionToggleBtn?.addEventListener('click', () => {
  invalidateManualPreview();
  lightingState.reflection.enabled = !lightingState.reflection.enabled;
  applyReflectionSettings(true);
});

el.reflectionStrength?.addEventListener('input', (e) => {
  invalidateManualPreview();
  const val = parseFloat(e.target.value);
  lightingState.reflection.strength = Number.isFinite(val) ? val : 0.35;
  applyReflectionSettings(false);
});

// Shadow Controls Wiring
el.shadowToggleBtn.addEventListener('click', () => {
  invalidateManualPreview();
  lightingState.shadows.enabled = !lightingState.shadows.enabled;
  applyShadowSettings(true);
});

el.shadowResButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    invalidateManualPreview();
    const res = Number(btn.dataset.shadowRes);
    if (!res) return;
    lightingState.shadows.quality = res;
    applyShadowSettings(lightingState.shadows.enabled);
  });
});

el.hierarchySearch.addEventListener('input', (e) => {
  state.searchQuery = e.target.value;
  renderHierarchy();
});

// Keyboard shortcuts (for Bluetooth keyboard / ChromeOS desktop mode)
window.addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLInputElement) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'o') {
    e.preventDefault();
    openFilePicker();
  } else if (e.key.toLowerCase() === 'r') {
    e.preventDefault();
    resetCamera();
  } else if (e.key.toLowerCase() === 'g') {
    el.toggleGrid.click();
  } else if (e.key.toLowerCase() === 'w') {
    el.toggleWireframe.click();
  } else if (e.key === 'Escape') {
    closeTreeContextMenu();
    closeDeleteConfirmDialog();
    closeObjectDetailsDialog();
    if (el.updateDialogOverlay && !el.updateDialogOverlay.hidden) {
      closeUpdateDialog();
    }
    closeRenderDialog();
    closeFileMenu();
    closeEditMenu();
    closeSystemMenu();
    selectObject(null);
  }
});

// ---------- Render ke PNG ----------
const renderDialogState = {
  width: 1280,
  height: 720,
  bgMode: 'viewport', // 'viewport' | 'transparent'
};

function openRenderDialog() {
  if (document.activeElement instanceof HTMLElement) {
    document.activeElement.blur();
  }
  if (!state.modelRoot) {
    showToast('Belum ada model untuk dirender', 'error');
    return;
  }
  if (el.renderDialogOverlay) {
    el.renderDialogOverlay.hidden = false;
  }
}

function closeRenderDialog() {
  if (el.renderDialogOverlay) {
    el.renderDialogOverlay.hidden = true;
  }
}

function buildRenderFileName(width, height) {
  const baseRaw = state.models.length === 1
    ? state.models[0].name
    : state.models.length > 1
      ? 'scene'
      : 'model';
  const baseClean = baseRaw.replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 32) || 'model';
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}_${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  return `zonerays_${baseClean}_${width}x${height}_${stamp}.png`;
}

function renderSceneToPng(width, height, bgMode) {
  if (!state.modelRoot) {
    showToast('Belum ada model untuk dirender', 'error');
    return;
  }

  const prevPixelRatio = renderer.getPixelRatio();
  const prevSize = new THREE.Vector2();
  renderer.getSize(prevSize);
  const prevAspect = camera.aspect;
  const prevTarget = renderer.getRenderTarget();
  const prevBackground = scene.background;
  const prevClearColor = new THREE.Color();
  renderer.getClearColor(prevClearColor);
  const prevClearAlpha = renderer.getClearAlpha();
  const prevAutoClear = renderer.autoClear;
  const prevShadowAutoUpdate = renderer.shadowMap.autoUpdate;
  const prevGridVisible = gridGroup.visible;
  const prevAxisXVisible = axisLineX ? axisLineX.visible : true;
  const prevAxisZVisible = axisLineZ ? axisLineZ.visible : true;
  const prevTransformVisible = transformHelper.visible;
  const prevMarkerVisibility = lightingState.pointLights.map((item) => item.marker.visible);

  let dataUrl = '';
  try {
    // Selalu pakai kualitas lengkap saat Render PNG (bayangan, point light, pantulan)
    previewState.forceFullPass = true;
    syncRenderQualityForMode();
    setReflectionTargetSize(width, height);

    // Biarkan grid tetap terlihat di atas pantulan; sembunyikan sumbu, TransformControls, dan penanda lampu
    gridGroup.visible = prevGridVisible;
    if (axisLineX) axisLineX.visible = false;
    if (axisLineZ) axisLineZ.visible = false;
    transformHelper.visible = false;
    for (let i = 0; i < lightingState.pointLights.length; i++) {
      lightingState.pointLights[i].marker.visible = false;
    }

    if (bgMode === 'transparent') {
      scene.background = null;
      renderer.setClearColor(0x000000, 0);
    } else {
      scene.background = prevBackground;
      renderer.setClearColor(prevClearColor, 1);
    }

    renderer.setRenderTarget(null);
    renderer.setPixelRatio(1);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();

    renderer.autoClear = true;
    renderer.clear(true, true, false);
    // Render langsung tanpa renderSelectionOutline() agar garis tepi oranye tidak ikut ter-render
    renderer.render(scene, camera);

    dataUrl = renderer.domElement.toDataURL('image/png');
  } catch (err) {
    console.error(err);
    showToast('Gagal merender gambar PNG', 'error');
    return;
  } finally {
    previewState.forceFullPass = false;
    gridGroup.visible = prevGridVisible;
    if (axisLineX) axisLineX.visible = prevAxisXVisible;
    if (axisLineZ) axisLineZ.visible = prevAxisZVisible;
    transformHelper.visible = prevTransformVisible;
    for (let i = 0; i < lightingState.pointLights.length; i++) {
      lightingState.pointLights[i].marker.visible = prevMarkerVisibility[i];
    }
    scene.background = prevBackground;
    renderer.setRenderTarget(prevTarget);
    renderer.setClearColor(prevClearColor, prevClearAlpha);
    renderer.autoClear = prevAutoClear;
    renderer.shadowMap.autoUpdate = prevShadowAutoUpdate;
    renderer.setPixelRatio(prevPixelRatio);
    renderer.setSize(prevSize.x, prevSize.y, false);
    camera.aspect = prevAspect;
    camera.updateProjectionMatrix();
    ensureOutlineTarget();
    resizeReflectionTargetToViewport();
    syncRenderQualityForMode();

    renderer.render(scene, camera);
    renderSelectionOutline();
  }

  if (!dataUrl || !dataUrl.startsWith('data:image/png;base64,')) {
    showToast('Data gambar PNG tidak valid', 'error');
    return;
  }

  const fileName = buildRenderFileName(width, height);
  const base64 = dataUrl.slice('data:image/png;base64,'.length);

  if (window.ZoneraysBridge && typeof window.ZoneraysBridge.savePng === 'function') {
    showToast('Menyimpan PNG...', 'ok');
    window.ZoneraysBridge.savePng(base64, fileName);
  } else {
    // Fallback untuk pratinjau browser desktop
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    showToast(`Render selesai: ${fileName}`, 'ok');
  }
}

window.onZoneraysSaveResult = (ok, message) => {
  showToast(message || (ok ? 'PNG tersimpan' : 'Gagal menyimpan PNG'), ok ? 'ok' : 'error');
};

el.actionRender?.addEventListener('click', (e) => {
  e.stopPropagation();
  openRenderDialog();
});

el.renderCancelBtn?.addEventListener('click', closeRenderDialog);

el.renderDialogOverlay?.addEventListener('click', (e) => {
  if (e.target === el.renderDialogOverlay) closeRenderDialog();
});

el.renderResButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    const raw = btn.dataset.renderRes || '1280x720';
    const [wStr, hStr] = raw.split('x');
    const w = Number(wStr);
    const h = Number(hStr);
    if (!w || !h) return;
    renderDialogState.width = w;
    renderDialogState.height = h;
    el.renderResButtons.forEach((b) => b.classList.toggle('is-active', b === btn));
  });
});

el.renderBgButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    const mode = btn.dataset.renderBg === 'transparent' ? 'transparent' : 'viewport';
    renderDialogState.bgMode = mode;
    el.renderBgButtons.forEach((b) => b.classList.toggle('is-active', b === btn));
  });
});

el.renderConfirmBtn?.addEventListener('click', () => {
  closeRenderDialog();
  renderSceneToPng(renderDialogState.width, renderDialogState.height, renderDialogState.bgMode);
});

// ---------- Update Dalam Aplikasi ----------
const updateDialogState = {
  downloading: false,
  primaryMode: 'download', // 'download' | 'resume' | 'install'
  hasLatest: false,
  apkReady: false,
  canResume: false,
  percent: 0,
  currentText: '-',
  latestText: '-',
};

function formatVersionLabel(name, code) {
  if (!name) return '-';
  return code > 0 ? `v${name} (${code})` : `v${name}`;
}

function readCurrentAppVersion() {
  try {
    if (window.ZoneraysBridge && typeof window.ZoneraysBridge.getAppVersionJson === 'function') {
      const parsed = JSON.parse(window.ZoneraysBridge.getAppVersionJson());
      return formatVersionLabel(parsed.versionName, Number(parsed.versionCode || 0));
    }
  } catch (err) {
    console.error(err);
  }
  return '-';
}

function readStoredUpdateState() {
  try {
    if (window.ZoneraysBridge && typeof window.ZoneraysBridge.getUpdateStateJson === 'function') {
      return JSON.parse(window.ZoneraysBridge.getUpdateStateJson());
    }
  } catch (err) {
    console.error(err);
  }
  return null;
}

function setUpdateProgress(percent) {
  const safePct = Math.max(0, Math.min(100, Math.round(Number(percent) || 0)));
  updateDialogState.percent = safePct;
  if (el.updateProgressFill) el.updateProgressFill.style.width = `${safePct}%`;
  if (el.updateProgressPct) el.updateProgressPct.textContent = `${safePct}%`;
}

function setUpdateStatus(message, tone = '') {
  if (!el.updateStatusText) return;
  el.updateStatusText.textContent = message;
  el.updateStatusText.classList.toggle('is-error', tone === 'error');
  el.updateStatusText.classList.toggle('is-ok', tone === 'ok');
}

function setPrimaryButton(visible, mode, label) {
  updateDialogState.primaryMode = mode;
  if (!el.updateDownloadBtn) return;
  el.updateDownloadBtn.hidden = !visible;
  el.updateDownloadBtn.disabled = false;
  if (label) el.updateDownloadBtn.textContent = label;
}

function openUpdateDialog() {
  closeSystemMenu();
  if (document.activeElement instanceof HTMLElement) {
    document.activeElement.blur();
  }
  if (!el.updateDialogOverlay) return;

  updateDialogState.currentText = readCurrentAppVersion();
  if (el.updateCurrentVer) el.updateCurrentVer.textContent = updateDialogState.currentText;
  el.updateDialogOverlay.hidden = false;

  const snapshot = readStoredUpdateState();
  if (snapshot) {
    window.onZoneraysUpdateEvent(snapshot);
    const keepCurrentView =
      snapshot.isDownloading ||
      snapshot.status === 'downloading' ||
      snapshot.apkReady ||
      snapshot.status === 'ready_to_install' ||
      snapshot.status === 'permission_required' ||
      snapshot.canResume ||
      snapshot.status === 'paused';
    if (!keepCurrentView) {
      triggerCheckForUpdate();
    }
    return;
  }

  triggerCheckForUpdate();
}

function closeUpdateDialog() {
  if (el.updateDialogOverlay) el.updateDialogOverlay.hidden = true;
}

window.openZoneraysUpdateDialog = () => {
  openUpdateDialog();
};

function triggerCheckForUpdate() {
  updateDialogState.downloading = false;
  if (el.updateProgressWrap) el.updateProgressWrap.hidden = true;
  if (el.updateCancelBtn) el.updateCancelBtn.hidden = true;
  if (el.updateRetryBtn) el.updateRetryBtn.hidden = true;
  setPrimaryButton(false, 'download', 'Unduh');

  if (window.ZoneraysBridge && typeof window.ZoneraysBridge.checkForUpdate === 'function') {
    setUpdateStatus('Memeriksa pembaruan...');
    window.ZoneraysBridge.checkForUpdate();
  } else {
    setUpdateStatus('Fitur update hanya tersedia pada aplikasi Android.', 'error');
  }
}

function triggerDownloadUpdate() {
  if (window.ZoneraysBridge && typeof window.ZoneraysBridge.downloadUpdate === 'function') {
    updateDialogState.downloading = true;
    const resumePct = updateDialogState.canResume ? updateDialogState.percent : 0;
    setUpdateProgress(resumePct);
    if (el.updateProgressWrap) el.updateProgressWrap.hidden = false;
    if (el.updateCancelBtn) el.updateCancelBtn.hidden = false;
    if (el.updateRetryBtn) el.updateRetryBtn.hidden = true;
    setPrimaryButton(false, 'download', 'Unduh');
    setUpdateStatus(`Mengunduh pembaruan... ${resumePct}%`);
    window.ZoneraysBridge.downloadUpdate();
  } else {
    setUpdateStatus('Fitur unduh hanya tersedia pada aplikasi Android.', 'error');
  }
}

window.onZoneraysUpdateEvent = (evt) => {
  if (!evt || !el.updateDialogOverlay) return;

  if (evt.currentVersionName) {
    updateDialogState.currentText = formatVersionLabel(
      evt.currentVersionName,
      Number(evt.currentVersionCode || 0),
    );
    if (el.updateCurrentVer) el.updateCurrentVer.textContent = updateDialogState.currentText;
  }

  if (evt.latestVersionName && Number(evt.latestVersionCode || 0) > 0) {
    updateDialogState.hasLatest = true;
    updateDialogState.latestText = formatVersionLabel(
      evt.latestVersionName,
      Number(evt.latestVersionCode || 0),
    );
    if (el.updateLatestVer) el.updateLatestVer.textContent = updateDialogState.latestText;
  } else if (evt.status === 'checking' && !updateDialogState.hasLatest) {
    if (el.updateLatestVer) el.updateLatestVer.textContent = '-';
  }

  const status = evt.status;
  const msg = evt.message || '';
  const pct = Math.max(0, Math.min(100, Math.round(Number(evt.percent) || 0)));
  const canResume = Boolean(evt.canResume);
  const apkReady = Boolean(evt.apkReady);

  updateDialogState.canResume = canResume;
  updateDialogState.apkReady = apkReady;

  if (status === 'checking') {
    updateDialogState.downloading = false;
    if (el.updateProgressWrap) el.updateProgressWrap.hidden = true;
    if (el.updateCancelBtn) el.updateCancelBtn.hidden = true;
    if (el.updateRetryBtn) el.updateRetryBtn.hidden = true;
    setPrimaryButton(false, 'download', 'Unduh');
    setUpdateStatus(msg || 'Memeriksa pembaruan...');
  } else if (status === 'uptodate') {
    updateDialogState.downloading = false;
    updateDialogState.canResume = false;
    updateDialogState.apkReady = false;
    if (el.updateProgressWrap) el.updateProgressWrap.hidden = true;
    if (el.updateCancelBtn) el.updateCancelBtn.hidden = true;
    if (el.updateRetryBtn) el.updateRetryBtn.hidden = true;
    setPrimaryButton(false, 'download', 'Unduh');
    if (el.updateLatestVer) {
      el.updateLatestVer.textContent =
        evt.latestVersionName
          ? formatVersionLabel(evt.latestVersionName, Number(evt.latestVersionCode || 0))
          : updateDialogState.currentText;
    }
    setUpdateStatus(msg || 'Aplikasi sudah versi terbaru.', 'ok');
  } else if (status === 'available') {
    updateDialogState.downloading = false;
    if (el.updateCancelBtn) el.updateCancelBtn.hidden = true;
    if (el.updateRetryBtn) el.updateRetryBtn.hidden = true;
    if (canResume && pct > 0) {
      if (el.updateProgressWrap) el.updateProgressWrap.hidden = false;
      setUpdateProgress(pct);
      setPrimaryButton(true, 'resume', `Lanjutkan (${pct}%)`);
    } else {
      if (el.updateProgressWrap) el.updateProgressWrap.hidden = true;
      setUpdateProgress(0);
      setPrimaryButton(true, 'download', 'Unduh');
    }
    setUpdateStatus(msg || 'Pembaruan tersedia.');
  } else if (status === 'downloading') {
    updateDialogState.downloading = true;
    if (el.updateProgressWrap) el.updateProgressWrap.hidden = false;
    setUpdateProgress(pct);
    if (el.updateCancelBtn) el.updateCancelBtn.hidden = false;
    if (el.updateRetryBtn) el.updateRetryBtn.hidden = true;
    setPrimaryButton(false, 'download', 'Unduh');
    setUpdateStatus(msg || `Mengunduh pembaruan... ${pct}%`);
  } else if (status === 'paused' || status === 'cancelled') {
    updateDialogState.downloading = false;
    if (el.updateCancelBtn) el.updateCancelBtn.hidden = true;
    if (canResume) {
      if (el.updateProgressWrap) el.updateProgressWrap.hidden = false;
      setUpdateProgress(pct);
      if (el.updateRetryBtn) el.updateRetryBtn.hidden = true;
      setPrimaryButton(true, 'resume', `Lanjutkan (${pct}%)`);
      setUpdateStatus(msg || `Unduhan dijeda (${pct}%).`);
    } else {
      if (el.updateProgressWrap) el.updateProgressWrap.hidden = true;
      if (el.updateRetryBtn) el.updateRetryBtn.hidden = false;
      setPrimaryButton(updateDialogState.hasLatest, 'download', 'Unduh');
      setUpdateStatus(msg || 'Unduhan dibatalkan.');
    }
  } else if (status === 'ready_to_install' || status === 'downloaded') {
    updateDialogState.downloading = false;
    updateDialogState.apkReady = true;
    if (el.updateProgressWrap) el.updateProgressWrap.hidden = false;
    setUpdateProgress(100);
    if (el.updateCancelBtn) el.updateCancelBtn.hidden = true;
    if (el.updateRetryBtn) el.updateRetryBtn.hidden = true;
    setPrimaryButton(true, 'install', 'Pasang');
    setUpdateStatus(msg || 'Pembaruan siap dipasang.', 'ok');
  } else if (status === 'permission_required') {
    updateDialogState.downloading = false;
    updateDialogState.apkReady = true;
    if (el.updateProgressWrap) el.updateProgressWrap.hidden = false;
    setUpdateProgress(100);
    if (el.updateCancelBtn) el.updateCancelBtn.hidden = true;
    if (el.updateRetryBtn) el.updateRetryBtn.hidden = true;
    setPrimaryButton(true, 'install', 'Pasang');
    setUpdateStatus(msg || 'Izinkan pemasangan dari sumber ini untuk memasang pembaruan.', 'error');
  } else if (status === 'error') {
    updateDialogState.downloading = false;
    if (el.updateCancelBtn) el.updateCancelBtn.hidden = true;
    if (apkReady) {
      if (el.updateProgressWrap) el.updateProgressWrap.hidden = false;
      setUpdateProgress(100);
      if (el.updateRetryBtn) el.updateRetryBtn.hidden = true;
      setPrimaryButton(true, 'install', 'Pasang');
    } else if (canResume) {
      if (el.updateProgressWrap) el.updateProgressWrap.hidden = false;
      setUpdateProgress(pct);
      if (el.updateRetryBtn) el.updateRetryBtn.hidden = false;
      setPrimaryButton(true, 'resume', `Lanjutkan (${pct}%)`);
    } else {
      if (el.updateProgressWrap) el.updateProgressWrap.hidden = true;
      if (el.updateRetryBtn) el.updateRetryBtn.hidden = false;
      setPrimaryButton(false, 'download', 'Unduh');
    }
    setUpdateStatus(msg || 'Terjadi kesalahan saat memeriksa pembaruan.', 'error');
  }
};

el.actionCheckUpdate?.addEventListener('click', (e) => {
  e.stopPropagation();
  openUpdateDialog();
});

el.updateDownloadBtn?.addEventListener('click', () => {
  if (updateDialogState.primaryMode === 'install') {
    if (window.ZoneraysBridge && typeof window.ZoneraysBridge.installPendingApk === 'function') {
      window.ZoneraysBridge.installPendingApk();
    }
  } else {
    triggerDownloadUpdate();
  }
});

el.updateRetryBtn?.addEventListener('click', () => {
  triggerCheckForUpdate();
});

el.updateCloseBtn?.addEventListener('click', () => {
  closeUpdateDialog();
});

el.updateCancelBtn?.addEventListener('click', () => {
  if (window.ZoneraysBridge && typeof window.ZoneraysBridge.cancelUpdate === 'function') {
    window.ZoneraysBridge.cancelUpdate();
  }
});

el.updateDialogOverlay?.addEventListener('click', (e) => {
  if (e.target === el.updateDialogOverlay) {
    closeUpdateDialog();
  }
});

// Drag-and-drop GLB onto viewport
let dragDepth = 0;
el.viewportWrap.addEventListener('dragenter', (e) => {
  e.preventDefault();
  dragDepth += 1;
  el.dropOverlay.hidden = false;
});
el.viewportWrap.addEventListener('dragover', (e) => {
  e.preventDefault();
});
el.viewportWrap.addEventListener('dragleave', () => {
  dragDepth = Math.max(0, dragDepth - 1);
  if (dragDepth === 0) el.dropOverlay.hidden = true;
});
el.viewportWrap.addEventListener('drop', (e) => {
  e.preventDefault();
  dragDepth = 0;
  el.dropOverlay.hidden = true;
  const files = e.dataTransfer?.files;
  if (files && files.length > 0) loadModelFiles(files);
});

// ---------- Mini Orientation Gizmo Renderer ----------
const gizmoCtx = el.gizmoCanvas.getContext('2d');
const invQuat = new THREE.Quaternion();
const gizmoAxes = [
  { label: 'X', dir: new THREE.Vector3(1, 0, 0), color: '#f87171' },
  { label: 'Y', dir: new THREE.Vector3(0, 1, 0), color: '#4ade80' },
  { label: 'Z', dir: new THREE.Vector3(0, 0, 1), color: '#60a5fa' },
];

function drawOrientationGizmo() {
  const ctx = gizmoCtx;
  if (!ctx) return;
  const w = el.gizmoCanvas.width;
  const h = el.gizmoCanvas.height;
  const cx = w / 2;
  const cy = h / 2;
  const len = 38;

  ctx.clearRect(0, 0, w, h);

  ctx.beginPath();
  ctx.arc(cx, cy, 52, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(13, 16, 22, 0.45)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.lineWidth = 2;
  ctx.stroke();

  invQuat.copy(camera.quaternion).invert();
  const projected = gizmoAxes
    .map((a) => {
      const v = a.dir.clone().applyQuaternion(invQuat);
      return { ...a, x: cx + v.x * len, y: cy - v.y * len, z: v.z };
    })
    .sort((a, b) => a.z - b.z);

  for (const a of projected) {
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(a.x, a.y);
    ctx.strokeStyle = a.color;
    ctx.lineWidth = a.z >= 0 ? 4 : 2.5;
    ctx.globalAlpha = a.z >= 0 ? 1 : 0.48;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(a.x, a.y, a.z >= 0 ? 12 : 9.5, 0, Math.PI * 2);
    ctx.fillStyle = a.color;
    ctx.fill();

    ctx.globalAlpha = 1;
    ctx.fillStyle = '#0a0e14';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(a.label, a.x, a.y + 0.5);
  }
}

// ---------- Main Render Loop & Live FPS ----------
let frameCount = 0;
let fpsLastTime = performance.now();

function animate(now) {
  requestAnimationFrame(animate);

  // Hold the refreshed single frame in Manual mode until camera/object/settings change
  if (previewState.mode === 'manual' && previewState.manualActive) {
    if (state.cameraAnim) {
      invalidateManualPreview();
    } else {
      controls.update();
      const camMoved =
        camera.position.distanceToSquared(previewCamPos) > 1e-6 ||
        controls.target.distanceToSquared(previewCamTarget) > 1e-6;
      if (camMoved) {
        invalidateManualPreview();
      } else {
        frameCount = 0;
        fpsLastTime = now;
        return;
      }
    }
  }

  if (state.cameraAnim) {
    const tRaw = (now - state.cameraAnim.startTime) / state.cameraAnim.duration;
    const t = Math.min(1, Math.max(0, tRaw));
    const ease = 1 - Math.pow(1 - t, 3);
    camera.position.lerpVectors(state.cameraAnim.fromPos, state.cameraAnim.toPos, ease);
    controls.target.lerpVectors(state.cameraAnim.fromTarget, state.cameraAnim.toTarget, ease);
    if (t >= 1) state.cameraAnim = null;
  }

  // Keep PointLight selection rings billboarded toward camera
  for (const item of lightingState.pointLights) {
    if (item.halo.visible) {
      item.halo.quaternion.copy(camera.quaternion);
    }
  }

  controls.update();
  renderer.render(scene, camera);
  renderSelectionOutline();
  drawOrientationGizmo();

  frameCount += 1;
  const elapsed = now - fpsLastTime;
  if (elapsed >= 450) {
    const fps = Math.round((frameCount * 1000) / elapsed);
    el.statusFps.textContent = `${fps} FPS`;
    el.statusFps.className = fps >= 45 ? 'status-fps' : fps >= 24 ? 'status-fps is-mid' : 'status-fps is-low';
    frameCount = 0;
    fpsLastTime = now;

    if (previewState.mode === 'realtime') {
      if (fps < 24) {
        if (previewState.lowFpsStartTime === null) {
          previewState.lowFpsStartTime = now;
        } else if (now - previewState.lowFpsStartTime >= 3000 && !previewState.lowFpsSuggested) {
          previewState.lowFpsSuggested = true;
          syncPreviewUi();
          showToast('FPS di bawah 24. Disarankan beralih ke mode Manual.', 'error');
        }
      } else {
        previewState.lowFpsStartTime = null;
      }
    }
  }
}

requestAnimationFrame(animate);
