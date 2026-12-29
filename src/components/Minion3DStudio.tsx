import React, { useCallback, useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { TransformControls } from "three/addons/controls/TransformControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import {
  Box,
  Camera,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  FolderOpen,
  Layers,
  Loader2,
  Moon,
  Move3d,
  Orbit,
  Plus,
  Rotate3d,
  RotateCcw,
  Save,
  Scale3d,
  Sparkles,
  Sun,
  Trash2,
  Upload,
} from "lucide-react";
import {
  AI_3D_IDEAS,
  Custom3DModel,
  Custom3DPart,
  FINISH_DEFAULTS,
  FINISH_LABELS_VI,
  GEOMETRY_LABELS_VI,
  PartGeometryType,
  PartMaterialFinish,
  PartMotionType,
  STARTER_3D_MODELS,
  VALID_GEOMETRY_TYPES,
  loadSaved3DModels,
  sanitizeCustomModel,
  saveSaved3DModels,
} from "../lib/studio3dTypes";
import {
  buildPartMesh,
  disposeObject3D,
  exportGroupToGLB,
  exportGroupToOBJ,
  exportGroupToSTL,
  exportModelJSON,
  groundGroupToFloor,
} from "../lib/studio3dBuilder";

type SceneMode = "flagship" | "custom";
type DockTab = "ai" | "build" | "view";
type CameraPreset = "hero" | "closeup" | "top";
type LightingTheme = "light" | "dark";
type ModuleMode = "full" | "rings" | "core";
type GizmoMode = "translate" | "rotate" | "scale";
type AiStyle = "balanced" | "cyberpunk" | "minimal" | "gold";

const COLOR_SWATCHES = [
  "#F8FAFC",
  "#94A3B8",
  "#1E293B",
  "#2563EB",
  "#38BDF8",
  "#10B981",
  "#F59E0B",
  "#EF4444",
  "#8B5CF6",
  "#EC4899",
];

// Reusable module-scope math helpers (zero GC inside animation loop)
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _pos = new THREE.Vector3();
const _scale = new THREE.Vector3();
const _camGoal = new THREE.Vector3();
const _targetGoal = new THREE.Vector3();
const _bgTarget = new THREE.Color();
const _dirVec = new THREE.Vector3();
const _centroid = new THREE.Vector3();
const _box3 = new THREE.Box3();

function detectSoftwareGl(): boolean {
  try {
    const probe = document.createElement("canvas");
    const gl = probe.getContext("webgl2") || probe.getContext("webgl");
    if (!gl) return true;
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || "");
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createStudioFloorTexture(dark: boolean): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = dark ? "#0B1120" : "#F1F5F9";
  ctx.fillRect(0, 0, 512, 512);

  ctx.strokeStyle = dark
    ? "rgba(96, 165, 250, 0.14)"
    : "rgba(15, 23, 42, 0.08)";
  ctx.lineWidth = 1.5;
  for (let i = 0; i <= 512; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }

  ctx.strokeStyle = dark
    ? "rgba(59, 130, 246, 0.25)"
    : "rgba(37, 99, 235, 0.12)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(256, 0);
  ctx.lineTo(256, 512);
  ctx.moveTo(0, 256);
  ctx.lineTo(512, 256);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;
  const grad = ctx.createRadialGradient(128, 128, 14, 128, 128, 120);
  grad.addColorStop(0, "rgba(0, 0, 0, 0.48)");
  grad.addColorStop(0.55, "rgba(0, 0, 0, 0.18)");
  grad.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export const Minion3DStudio: React.FC = () => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  const [sceneMode, setSceneMode] = useState<SceneMode>("flagship");
  const [dockTab, setDockTab] = useState<DockTab>("ai");
  const [dockOpen, setDockOpen] = useState(true);

  const [cameraPreset, setCameraPreset] = useState<CameraPreset>("hero");
  const [lightingTheme, setLightingTheme] = useState<LightingTheme>("dark");
  const [moduleMode, setModuleMode] = useState<ModuleMode>("full");
  const [explode, setExplode] = useState(0);
  const [autoSpin, setAutoSpin] = useState(true);
  const [hoverInfo, setHoverInfo] = useState<string>(
    "Kéo để xoay · Cuộn để phóng to · Phím H ẩn/hiện bảng"
  );

  // AI generator state
  const [aiPrompt, setAiPrompt] = useState("");
  const [aiStyle, setAiStyle] = useState<AiStyle>("balanced");
  const [aiLoading, setAiLoading] = useState(false);
  const [statusNotice, setStatusNotice] = useState<{
    text: string;
    kind: "info" | "error";
  } | null>(null);

  // Custom model state
  const [customModel, setCustomModel] = useState<Custom3DModel>(
    () => STARTER_3D_MODELS[0]
  );
  const [savedModels, setSavedModels] = useState<Custom3DModel[]>(() =>
    loadSaved3DModels()
  );
  const [selectedPartId, setSelectedPartId] = useState<string | null>(null);
  const [gizmoMode, setGizmoMode] = useState<GizmoMode>("translate");

  // Mutable refs for Three.js bridge (prevents scene teardown on React updates)
  const sceneApiRef = useRef<{
    renderer: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    customGroup: THREE.Group;
    flagshipRoot: THREE.Group;
    nodesMesh: THREE.InstancedMesh;
    syncCustomModel: (model: Custom3DModel) => void;
    groundCustom: () => void;
    capturePng: () => void;
    isDraggingGizmo: () => boolean;
  } | null>(null);

  const stateRef = useRef({
    sceneMode,
    cameraPreset,
    lightingTheme,
    moduleMode,
    explode,
    autoSpin,
    camMoving: false,
    selectedPartId,
    gizmoMode,
  });

  const customModelRef = useRef<Custom3DModel>(customModel);
  const isGizmoUpdatingRef = useRef(false);

  const showNotice = useCallback((text: string, kind: "info" | "error" = "info") => {
    setStatusNotice({ text, kind });
  }, []);

  useEffect(() => {
    if (!statusNotice) return;
    const t = window.setTimeout(() => setStatusNotice(null), 4200);
    return () => window.clearTimeout(t);
  }, [statusNotice]);

  useEffect(() => {
    stateRef.current.sceneMode = sceneMode;
  }, [sceneMode]);

  useEffect(() => {
    stateRef.current.cameraPreset = cameraPreset;
    stateRef.current.camMoving = true;
  }, [cameraPreset]);

  useEffect(() => {
    stateRef.current.lightingTheme = lightingTheme;
  }, [lightingTheme]);

  useEffect(() => {
    stateRef.current.moduleMode = moduleMode;
  }, [moduleMode]);

  useEffect(() => {
    stateRef.current.explode = explode;
  }, [explode]);

  useEffect(() => {
    stateRef.current.autoSpin = autoSpin;
  }, [autoSpin]);

  useEffect(() => {
    stateRef.current.selectedPartId = selectedPartId;
  }, [selectedPartId]);

  useEffect(() => {
    stateRef.current.gizmoMode = gizmoMode;
  }, [gizmoMode]);

  useEffect(() => {
    customModelRef.current = customModel;
    if (isGizmoUpdatingRef.current) {
      isGizmoUpdatingRef.current = false;
      return;
    }
    sceneApiRef.current?.syncCustomModel(customModel);
  }, [customModel]);

  const updateSelectedPart = useCallback(
    (patch: Partial<Custom3DPart>) => {
      if (!selectedPartId) return;
      setCustomModel((prev) => ({
        ...prev,
        parts: prev.parts.map((p) =>
          p.id === selectedPartId ? { ...p, ...patch } : p
        ),
      }));
    },
    [selectedPartId]
  );

  const handleAddPart = useCallback(
    (type: PartGeometryType) => {
      const idx = customModelRef.current.parts.length + 1;
      const offsetX = ((idx % 3) - 1) * 0.65;
      const offsetZ = (((idx + 1) % 3) - 1) * 0.35;
      const newPart: Custom3DPart = {
        id: `part_${Date.now()}_${idx}`,
        name: `${GEOMETRY_LABELS_VI[type]} ${idx}`,
        type,
        position: [Number(offsetX.toFixed(2)), 0.6, Number(offsetZ.toFixed(2))],
        rotationDeg: type === "torus" || type === "ring" ? [90, 0, 0] : [0, 0, 0],
        scale: [0.85, 0.85, 0.85],
        color: COLOR_SWATCHES[idx % COLOR_SWATCHES.length],
        finish: type === "octahedron" ? "emissive" : "glossy",
        roughness: type === "octahedron" ? 0.2 : 0.18,
        metalness: type === "torus" ? 0.9 : 0.22,
        emissive: type === "octahedron" ? "#38BDF8" : undefined,
        emissiveIntensity: type === "octahedron" ? 1.4 : 0,
        opacity: 1,
        motion: "none",
      };
      setSceneMode("custom");
      setDockTab("build");
      setCustomModel((prev) => {
        if (prev.parts.length >= 28) {
          showNotice("Tối đa 28 bộ phận trong 1 mô hình để giữ tốc độ mượt.", "error");
          return prev;
        }
        return { ...prev, parts: [...prev.parts, newPart] };
      });
      setSelectedPartId(newPart.id);
      setAutoSpin(false);
    },
    [showNotice]
  );

  const handleDuplicateSelected = useCallback(() => {
    if (!selectedPartId) return;
    const orig = customModelRef.current.parts.find((p) => p.id === selectedPartId);
    if (!orig) return;
    if (customModelRef.current.parts.length >= 28) {
      showNotice("Tối đa 28 bộ phận trong 1 mô hình.", "error");
      return;
    }
    const copy: Custom3DPart = {
      ...orig,
      id: `part_${Date.now()}_dup`,
      name: `${orig.name} (bản sao)`.slice(0, 48),
      position: [
        Number((orig.position[0] + 0.55).toFixed(3)),
        orig.position[1],
        orig.position[2],
      ],
    };
    setCustomModel((prev) => ({ ...prev, parts: [...prev.parts, copy] }));
    setSelectedPartId(copy.id);
  }, [selectedPartId, showNotice]);

  const handleDeleteSelected = useCallback(() => {
    if (!selectedPartId) return;
    setCustomModel((prev) => ({
      ...prev,
      parts: prev.parts.filter((p) => p.id !== selectedPartId),
    }));
    setSelectedPartId(null);
  }, [selectedPartId]);

  // Keyboard shortcuts: H toggle dock, G/R/S gizmo mode, Delete selected part
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);
      if (isTyping) return;

      const k = e.key.toLowerCase();
      if (k === "h") {
        setDockOpen((v) => !v);
      } else if (k === "g" && sceneMode === "custom") {
        setGizmoMode("translate");
      } else if (k === "r" && sceneMode === "custom") {
        setGizmoMode("rotate");
      } else if (k === "s" && sceneMode === "custom") {
        setGizmoMode("scale");
      } else if ((e.key === "Delete" || e.key === "Backspace") && sceneMode === "custom" && selectedPartId) {
        handleDeleteSelected();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [sceneMode, selectedPartId, handleDeleteSelected]);

  // Main Three.js scene lifecycle (mounted once)
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    const width = Math.max(300, container.clientWidth);
    const height = Math.max(320, container.clientHeight);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#0B1120");
    scene.fog = new THREE.FogExp2("#0B1120", 0.042);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.set(0, 3.0, 7.6);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: false,
      powerPreference: "high-performance",
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.setSize(width, height);
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    container.appendChild(renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 2.0;
    controls.maxDistance = 16;
    controls.maxPolarAngle = Math.PI * 0.495;
    controls.target.set(0, 1.6, 0);
    controls.addEventListener("start", () => {
      stateRef.current.camMoving = false;
    });

    // TransformControls for interactive custom kitbashing
    const transformControls = new TransformControls(camera, renderer.domElement);
    transformControls.setSize(0.72);
    const gizmoHelper = transformControls.getHelper();
    scene.add(gizmoHelper);

    let gizmoDragging = false;
    transformControls.addEventListener("dragging-changed", (event) => {
      gizmoDragging = Boolean(event.value);
      controls.enabled = !gizmoDragging;
      if (!gizmoDragging && transformControls.object) {
        const obj = transformControls.object;
        const pid = obj.userData?.partId as string | undefined;
        if (pid) {
          isGizmoUpdatingRef.current = true;
          const pos: [number, number, number] = [
            Number(obj.position.x.toFixed(3)),
            Number(obj.position.y.toFixed(3)),
            Number(obj.position.z.toFixed(3)),
          ];
          const rot: [number, number, number] = [
            Number(THREE.MathUtils.radToDeg(obj.rotation.x).toFixed(1)),
            Number(THREE.MathUtils.radToDeg(obj.rotation.y).toFixed(1)),
            Number(THREE.MathUtils.radToDeg(obj.rotation.z).toFixed(1)),
          ];
          const scl: [number, number, number] = [
            Number(Math.max(0.05, obj.scale.x).toFixed(3)),
            Number(Math.max(0.05, obj.scale.y).toFixed(3)),
            Number(Math.max(0.05, obj.scale.z).toFixed(3)),
          ];
          obj.userData.basePos = [...pos];
          obj.userData.baseScale = [...scl];
          setCustomModel((prev) => ({
            ...prev,
            parts: prev.parts.map((p) =>
              p.id === pid ? { ...p, position: pos, rotationDeg: rot, scale: scl } : p
            ),
          }));
        }
      }
    });

    // Warm/Cool 3-point studio lighting rig
    const hemiLight = new THREE.HemisphereLight("#93C5FD", "#0F172A", 0.85);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight("#FFF8EB", 2.35);
    keyLight.position.set(6, 9, 6);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 26;
    keyLight.shadow.camera.left = -6;
    keyLight.shadow.camera.right = 6;
    keyLight.shadow.camera.top = 6;
    keyLight.shadow.camera.bottom = -6;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight("#3B82F6", 1.85);
    rimLight.position.set(-5, 4, -5);
    scene.add(rimLight);

    const coreLight = new THREE.PointLight("#60A5FA", 4.2, 10, 1.6);
    coreLight.position.set(0, 2.0, 0);
    scene.add(coreLight);

    // Studio floor + soft radial contact shadow
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const floorDarkTex = createStudioFloorTexture(true);
    const floorLightTex = createStudioFloorTexture(false);
    floorDarkTex.anisotropy = maxAniso;
    floorLightTex.anisotropy = maxAniso;

    const floorGeo = new THREE.CircleGeometry(22, 64);
    const floorMat = new THREE.MeshStandardMaterial({
      map: floorDarkTex,
      roughness: 0.55,
      metalness: 0.25,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = !isSoftwareGl;
    scene.add(floor);

    const shadowTex = createContactShadowTexture();
    const shadowGeo = new THREE.PlaneGeometry(5.6, 5.6);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.45,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = 0.015;
    scene.add(contactShadow);

    // Selection bounding-box helper
    const selectionHelper = new THREE.BoxHelper(new THREE.Object3D(), "#38BDF8");
    selectionHelper.visible = false;
    scene.add(selectionHelper);

    // ---------------- FLAGSHIP ONE GPT SCULPTURE ----------------
    const obsidianMat = new THREE.MeshPhysicalMaterial({
      color: "#0F172A",
      roughness: 0.22,
      metalness: 0.82,
      clearcoat: 0.9,
      clearcoatRoughness: 0.15,
    });
    const chromeMat = new THREE.MeshStandardMaterial({
      color: "#CBD5E1",
      roughness: 0.16,
      metalness: 0.94,
    });
    const blueAccentMat = new THREE.MeshStandardMaterial({
      color: "#2563EB",
      emissive: "#1D4ED8",
      emissiveIntensity: 0.85,
      roughness: 0.2,
      metalness: 0.4,
    });
    const glowCyanMat = new THREE.MeshStandardMaterial({
      color: "#60A5FA",
      emissive: "#3B82F6",
      emissiveIntensity: 1.5,
      roughness: 0.15,
      metalness: 0.1,
    });
    const glassShellMat = new THREE.MeshPhysicalMaterial({
      color: "#DBEAFE",
      transparent: true,
      opacity: isSoftwareGl ? 0.28 : 0.22,
      roughness: 0.08,
      metalness: 0.05,
      transmission: isSoftwareGl ? 0 : 0.72,
      thickness: 0.45,
      ior: 1.45,
      depthWrite: false,
    });

    const flagshipRoot = new THREE.Group();
    scene.add(flagshipRoot);

    const pedestalGroup = new THREE.Group();
    const baseDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(1.75, 1.95, 0.22, 64),
      obsidianMat
    );
    baseDisc.position.y = 0.11;
    baseDisc.receiveShadow = !isSoftwareGl;
    baseDisc.castShadow = !isSoftwareGl;
    pedestalGroup.add(baseDisc);

    const midDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(1.32, 1.48, 0.16, 64),
      chromeMat
    );
    midDisc.position.y = 0.3;
    midDisc.receiveShadow = !isSoftwareGl;
    midDisc.castShadow = !isSoftwareGl;
    pedestalGroup.add(midDisc);

    const baseGlowRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.42, 0.032, 16, 96),
      glowCyanMat
    );
    baseGlowRing.rotation.x = Math.PI / 2;
    baseGlowRing.position.y = 0.24;
    pedestalGroup.add(baseGlowRing);

    const outerGlowRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.88, 0.018, 12, 96),
      blueAccentMat
    );
    outerGlowRing.rotation.x = Math.PI / 2;
    outerGlowRing.position.y = 0.05;
    pedestalGroup.add(outerGlowRing);
    flagshipRoot.add(pedestalGroup);

    const coreGroup = new THREE.Group();
    coreGroup.position.set(0, 2.05, 0);
    const innerSphere = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.68, 2),
      obsidianMat
    );
    innerSphere.castShadow = !isSoftwareGl;
    coreGroup.add(innerSphere);

    const coreWire = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.73, 1),
      new THREE.MeshBasicMaterial({
        color: "#60A5FA",
        wireframe: true,
        transparent: true,
        opacity: 0.45,
      })
    );
    coreGroup.add(coreWire);

    const energyHeart = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.42, 0),
      glowCyanMat
    );
    coreGroup.add(energyHeart);

    const glyphGroup = new THREE.Group();
    const stem = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.86, 0.16), chromeMat);
    stem.position.set(0, 0, 0.72);
    glyphGroup.add(stem);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.13, 0.16), glowCyanMat);
    cap.position.set(-0.1, 0.34, 0.72);
    cap.rotation.z = 0.42;
    glyphGroup.add(cap);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.11, 0.16), chromeMat);
    foot.position.set(0, -0.4, 0.72);
    glyphGroup.add(foot);
    const backStem = stem.clone();
    backStem.position.z = -0.72;
    glyphGroup.add(backStem);
    coreGroup.add(glyphGroup);

    const glassShell = new THREE.Mesh(
      new THREE.SphereGeometry(1.06, 48, 32),
      glassShellMat
    );
    glassShell.renderOrder = 2;
    coreGroup.add(glassShell);
    flagshipRoot.add(coreGroup);

    const ringsGroup = new THREE.Group();
    ringsGroup.position.set(0, 2.05, 0);
    const ring1 = new THREE.Mesh(new THREE.TorusGeometry(1.36, 0.045, 24, 96), chromeMat);
    ring1.castShadow = !isSoftwareGl;
    ringsGroup.add(ring1);
    const ring1Accent = new THREE.Mesh(new THREE.TorusGeometry(1.36, 0.018, 12, 96), glowCyanMat);
    ring1Accent.position.z = 0.048;
    ring1.add(ring1Accent);

    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(1.66, 0.036, 20, 96), obsidianMat);
    ring2.castShadow = !isSoftwareGl;
    ringsGroup.add(ring2);
    const ring2Accent = new THREE.Mesh(new THREE.TorusGeometry(1.66, 0.014, 12, 96), blueAccentMat);
    ring2Accent.position.z = -0.04;
    ring2.add(ring2Accent);

    const ring3 = new THREE.Mesh(new THREE.TorusGeometry(1.98, 0.022, 16, 120), chromeMat);
    ringsGroup.add(ring3);

    const satGeo = new THREE.SphereGeometry(0.085, 16, 16);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      const sat = new THREE.Mesh(satGeo, i % 2 === 0 ? glowCyanMat : chromeMat);
      sat.position.set(Math.cos(a) * 1.66, Math.sin(a) * 1.66, 0);
      ring2.add(sat);
    }
    flagshipRoot.add(ringsGroup);

    const NODE_COUNT = 54;
    const nodeGeo = new THREE.OctahedronGeometry(0.055, 0);
    const nodeMat = new THREE.MeshStandardMaterial({
      color: "#60A5FA",
      emissive: "#2563EB",
      emissiveIntensity: 1.0,
      roughness: 0.2,
      metalness: 0.5,
    });
    const nodesMesh = new THREE.InstancedMesh(nodeGeo, nodeMat, NODE_COUNT);
    nodesMesh.frustumCulled = false;
    const nodeSeeds = Array.from({ length: NODE_COUNT }, (_, idx) => ({
      angle: (idx / NODE_COUNT) * Math.PI * 2 + (idx % 3) * 0.4,
      radius: 2.2 + (idx % 5) * 0.26,
      yOffset: ((idx % 7) - 3) * 0.28,
      speed: 0.28 + (idx % 4) * 0.11,
      s: 0.65 + (idx % 4) * 0.25,
    }));
    scene.add(nodesMesh);

    // ---------------- CUSTOM USER 3D MODEL GROUP ----------------
    const customGroup = new THREE.Group();
    customGroup.visible = false;
    scene.add(customGroup);

    const syncCustomModel = (model: Custom3DModel) => {
      transformControls.detach();
      selectionHelper.visible = false;
      disposeObject3D(customGroup);
      customGroup.clear();

      for (const part of model.parts) {
        const mesh = buildPartMesh(part, isSoftwareGl);
        mesh.userData.basePos = [...part.position];
        mesh.userData.baseRot = [
          THREE.MathUtils.degToRad(part.rotationDeg[0]),
          THREE.MathUtils.degToRad(part.rotationDeg[1]),
          THREE.MathUtils.degToRad(part.rotationDeg[2]),
        ];
        mesh.userData.baseScale = [...part.scale];
        customGroup.add(mesh);
      }

      // Compute centroid for radial exploded view
      _box3.setFromObject(customGroup);
      _box3.getCenter(_centroid);
    };

    const groundCustom = () => {
      const shift = groundGroupToFloor(customGroup);
      if (Math.abs(shift) > 0.001) {
        setCustomModel((prev) => ({
          ...prev,
          parts: prev.parts.map((p) => ({
            ...p,
            position: [
              p.position[0],
              Number((p.position[1] + shift).toFixed(3)),
              p.position[2],
            ],
          })),
        }));
      }
    };

    syncCustomModel(customModelRef.current);

    const capturePng = () => {
      const prevSel = selectionHelper.visible;
      const prevGizmo = gizmoHelper.visible;
      selectionHelper.visible = false;
      gizmoHelper.visible = false;
      renderer.render(scene, camera);
      const dataUrl = renderer.domElement.toDataURL("image/png");
      selectionHelper.visible = prevSel;
      gizmoHelper.visible = prevGizmo;
      const a = document.createElement("a");
      a.href = dataUrl;
      a.download = "one-gpt-3d-studio.png";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    };

    sceneApiRef.current = {
      renderer,
      scene,
      camera,
      customGroup,
      flagshipRoot,
      nodesMesh,
      syncCustomModel,
      groundCustom,
      capturePng,
      isDraggingGizmo: () => gizmoDragging,
    };

    // Raycaster for hover tooltip & direct part click-selection
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };
    let lastHoverTime = 0;

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerUp = (e: PointerEvent) => {
      if (gizmoDragging) return;
      const dx = e.clientX - pointerDownPos.x;
      const dy = e.clientY - pointerDownPos.y;
      if (Math.hypot(dx, dy) > 5) return; // drag orbit, not click
      if (stateRef.current.sceneMode !== "custom") return;

      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(customGroup.children, false);
      if (hits.length > 0) {
        const pid = hits[0].object.userData?.partId as string | undefined;
        if (pid) {
          setSelectedPartId(pid);
          setHoverInfo(`Đã chọn: ${hits[0].object.name}`);
          return;
        }
      }
      setSelectedPartId(null);
    };

    const onPointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - lastHoverTime < 60) return;
      lastHoverTime = now;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);

      if (stateRef.current.sceneMode === "custom") {
        const hits = raycaster.intersectObjects(customGroup.children, false);
        if (hits.length > 0) {
          setHoverInfo(`Bộ phận: ${hits[0].object.name} · Chạm để chỉnh sửa`);
        } else {
          setHoverInfo("Chạm vào bộ phận để chọn · Phím G/R/S đổi công cụ");
        }
        return;
      }

      const hits = raycaster.intersectObjects(
        [innerSphere, glassShell, ring1, ring2, baseDisc],
        false
      );
      if (hits.length > 0) {
        const obj = hits[0].object;
        if (obj === innerSphere || obj === glassShell) {
          setHoverInfo("Lõi Neural One GPT · Xử lý đa phương thức");
        } else if (obj === ring1 || obj === ring2) {
          setHoverInfo("Hệ vòng quỹ đạo đồng bộ · Gyro Matrix");
        } else {
          setHoverInfo("Đế năng lượng Titanium · One GPT Core");
        }
      } else {
        setHoverInfo("Kéo để xoay · Cuộn để phóng to · Phím H ẩn/hiện bảng");
      }
    };

    renderer.domElement.addEventListener("pointerdown", onPointerDown);
    renderer.domElement.addEventListener("pointerup", onPointerUp);
    renderer.domElement.addEventListener("pointermove", onPointerMove);

    const onResize = () => {
      if (!container) return;
      const w = Math.max(300, container.clientWidth);
      const h = Math.max(320, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener("resize", onResize);

    // Pre-warm shaders on hardware GPU
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Animation loop with software WebGL fence pacing
    let frameId = 0;
    let disposed = false;
    const timer = new THREE.Timer();
    timer.connect(document);

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.fenceSync !== "function") {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed) return;
      timer.update();
      const dt = Math.min(0.05, timer.getDelta());
      const t = timer.getElapsed();
      const st = stateRef.current;

      // Theme interpolation
      const isDark = st.lightingTheme === "dark";
      _bgTarget.set(isDark ? "#0B1120" : "#F1F5F9");
      (scene.background as THREE.Color).lerp(_bgTarget, 1 - Math.exp(-8 * dt));
      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.color.copy(scene.background as THREE.Color);
        scene.fog.density = isDark ? 0.04 : 0.025;
      }
      floorMat.map = isDark ? floorDarkTex : floorLightTex;
      floorMat.roughness = isDark ? 0.55 : 0.78;
      floorMat.metalness = isDark ? 0.25 : 0.06;
      hemiLight.intensity = isDark ? 0.8 : 1.15;
      keyLight.intensity = isDark ? 2.25 : 2.6;
      rimLight.intensity = isDark ? 2.0 : 1.2;
      shadowMat.opacity = isDark ? 0.52 : 0.26;

      const isCustom = st.sceneMode === "custom";
      flagshipRoot.visible = !isCustom;
      nodesMesh.visible = !isCustom && st.moduleMode !== "core";
      customGroup.visible = isCustom;
      coreLight.visible = !isCustom;

      if (!isCustom) {
        // Detach custom gizmo when viewing flagship
        if (transformControls.object) transformControls.detach();
        gizmoHelper.visible = false;
        selectionHelper.visible = false;

        pedestalGroup.visible = st.moduleMode === "full";
        ringsGroup.visible = st.moduleMode !== "core";

        const exp = st.explode;
        const floatY = Math.sin(t * 1.45) * 0.08;
        coreGroup.position.y = 2.05 + floatY + exp * 0.45;
        ringsGroup.position.y = 2.05 + floatY * 0.5;
        pedestalGroup.position.y = -exp * 0.32;
        glassShell.scale.setScalar(1 + exp * 0.55);
        coreWire.scale.setScalar(1 + exp * 0.3);
        glyphGroup.scale.setScalar(1 + exp * 0.22);

        const spinMult = st.autoSpin ? 1 : 0;
        coreGroup.rotation.y += dt * 0.38 * spinMult;
        energyHeart.rotation.x += dt * 0.9 * (st.autoSpin ? 1 : 0.25);
        energyHeart.rotation.y -= dt * 1.2 * (st.autoSpin ? 1 : 0.25);
        coreWire.rotation.z += dt * 0.2 * spinMult;

        ring1.rotation.x = Math.PI * 0.28 + t * 0.45 * (st.autoSpin ? 1 : 0.1);
        ring1.rotation.y = t * 0.32 * (st.autoSpin ? 1 : 0.1);
        ring1.scale.setScalar(1 + exp * 0.25);

        ring2.rotation.x = -Math.PI * 0.22 + t * 0.28 * (st.autoSpin ? 1 : 0.1);
        ring2.rotation.z = t * 0.5 * (st.autoSpin ? 1 : 0.1);
        ring2.scale.setScalar(1 + exp * 0.38);

        ring3.rotation.x = Math.PI * 0.48 + Math.sin(t * 0.6) * 0.22;
        ring3.rotation.y = -t * 0.22 * (st.autoSpin ? 1 : 0.1);
        ring3.scale.setScalar(1 + exp * 0.52);

        coreLight.intensity = 4.0 + Math.sin(t * 2.5) * 1.1;

        for (let i = 0; i < NODE_COUNT; i++) {
          const s = nodeSeeds[i];
          const a = s.angle + t * s.speed * (st.autoSpin ? 1 : 0.1);
          const r = s.radius + exp * 0.95;
          _pos.set(
            Math.cos(a) * r,
            2.05 + s.yOffset + Math.sin(t * 1.5 + i) * 0.14,
            Math.sin(a) * r
          );
          _euler.set(t * 0.8 + i, t * 0.6, 0);
          _quat.setFromEuler(_euler);
          const pulse = s.s * (0.88 + Math.sin(t * 2.2 + i * 0.7) * 0.18);
          _scale.setScalar(pulse);
          _mat4.compose(_pos, _quat, _scale);
          nodesMesh.setMatrixAt(i, _mat4);
        }
        nodesMesh.instanceMatrix.needsUpdate = true;
      } else {
        // Custom 3D model animation, explode, selection highlight & gizmo sync
        if (st.autoSpin && !gizmoDragging && !st.selectedPartId) {
          customGroup.rotation.y += dt * 0.42;
        } else if (st.selectedPartId) {
          customGroup.rotation.y = THREE.MathUtils.damp(
            customGroup.rotation.y,
            0,
            6,
            dt
          );
        }

        let selectedObj: THREE.Object3D | null = null;
        for (const child of customGroup.children) {
          const basePart = child.userData?.basePart as Custom3DPart | undefined;
          const basePos = child.userData?.basePos as [number, number, number] | undefined;
          const baseRot = child.userData?.baseRot as [number, number, number] | undefined;
          const baseScale = child.userData?.baseScale as [number, number, number] | undefined;

          if (!gizmoDragging && basePos && baseRot && baseScale && basePart) {
            const exp = st.explode;
            _dirVec.set(
              basePos[0] - _centroid.x,
              basePos[1] - _centroid.y,
              basePos[2] - _centroid.z
            );
            const motionFloat =
              basePart.motion === "float" ? Math.sin(t * 1.8) * 0.12 : 0;
            child.position.set(
              basePos[0] + _dirVec.x * exp * 1.15,
              basePos[1] + _dirVec.y * exp * 1.15 + motionFloat,
              basePos[2] + _dirVec.z * exp * 1.15
            );
            if (basePart.motion === "spinY") {
              child.rotation.set(baseRot[0], baseRot[1] + t * 1.1, baseRot[2]);
            } else if (basePart.motion === "spinX") {
              child.rotation.set(baseRot[0] + t * 0.95, baseRot[1], baseRot[2]);
            }
            if (basePart.motion === "pulse") {
              const p = 1 + Math.sin(t * 3.4) * 0.12;
              child.scale.set(baseScale[0] * p, baseScale[1] * p, baseScale[2] * p);
            }
          }

          if (st.selectedPartId && child.userData?.partId === st.selectedPartId) {
            selectedObj = child;
          }
        }

        if (selectedObj && st.explode < 0.02) {
          if (transformControls.object !== selectedObj) {
            transformControls.attach(selectedObj);
          }
          transformControls.setMode(st.gizmoMode);
          gizmoHelper.visible = true;
          selectionHelper.setFromObject(selectedObj);
          selectionHelper.visible = true;
        } else {
          if (transformControls.object) transformControls.detach();
          gizmoHelper.visible = false;
          if (selectedObj) {
            selectionHelper.setFromObject(selectedObj);
            selectionHelper.visible = true;
          } else {
            selectionHelper.visible = false;
          }
        }
      }

      // Smooth damped camera presets
      if (st.camMoving) {
        if (st.cameraPreset === "closeup") {
          _camGoal.set(0.3, 2.2, 4.1);
          _targetGoal.set(0, 1.75, 0);
        } else if (st.cameraPreset === "top") {
          _camGoal.set(0, 8.2, 2.3);
          _targetGoal.set(0, 1.1, 0);
        } else {
          _camGoal.set(0, 3.0, 7.6);
          _targetGoal.set(0, 1.6, 0);
        }
        const dampFactor = 1 - Math.exp(-6 * dt);
        camera.position.lerp(_camGoal, dampFactor);
        controls.target.lerp(_targetGoal, dampFactor);
        if (camera.position.distanceTo(_camGoal) < 0.03) {
          st.camMoving = false;
        }
      }

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      timer.dispose();
      window.removeEventListener("resize", onResize);
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      renderer.domElement.removeEventListener("pointerup", onPointerUp);
      renderer.domElement.removeEventListener("pointermove", onPointerMove);
      transformControls.dispose();
      controls.dispose();
      disposeObject3D(flagshipRoot);
      disposeObject3D(customGroup);
      floorGeo.dispose();
      floorMat.dispose();
      floorDarkTex.dispose();
      floorLightTex.dispose();
      shadowGeo.dispose();
      shadowMat.dispose();
      shadowTex.dispose();
      nodeGeo.dispose();
      nodeMat.dispose();
      selectionHelper.dispose();
      envTex.dispose();
      pmrem.dispose();
      renderer.dispose();
      sceneApiRef.current = null;
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  // AI Prompt-to-3D handler
  const handleGenerateAI3D = async (overridePrompt?: string) => {
    const promptText = (overridePrompt ?? aiPrompt).trim();
    if (!promptText || aiLoading) return;
    setAiLoading(true);
    setStatusNotice(null);
    try {
      const res = await fetch("/api/generate-3d", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: promptText, style: aiStyle }),
      });
      const data = (await res.json()) as {
        error?: string;
        model?: unknown;
        latencyMs?: number;
      };
      if (!res.ok || !data.model) {
        throw new Error(data.error || "Không thể tạo mô hình 3D lúc này.");
      }
      const cleanModel = sanitizeCustomModel(data.model);
      if (!cleanModel) {
        throw new Error("Dữ liệu mô hình 3D chưa hợp lệ.");
      }
      setCustomModel(cleanModel);
      setSceneMode("custom");
      setSelectedPartId(null);
      setExplode(0);
      setCameraPreset("hero");
      setAutoSpin(true);
      setSavedModels((prev) => {
        const next = [cleanModel, ...prev.filter((m) => m.id !== cleanModel.id)].slice(0, 12);
        saveSaved3DModels(next);
        return next;
      });
      showNotice(
        `Đã dựng "${cleanModel.name}" (${cleanModel.parts.length} chi tiết · ${((data.latencyMs || 0) / 1000).toFixed(1)}s)`
      );
    } catch (err) {
      showNotice(
        err instanceof Error ? err.message : "Lỗi khi gọi AI tạo 3D.",
        "error"
      );
    } finally {
      setAiLoading(false);
    }
  };

  const handleSaveCurrentModel = () => {
    const stamped: Custom3DModel = {
      ...customModel,
      id: customModel.id.startsWith("starter_") ? `saved_${Date.now()}` : customModel.id,
      createdAtMs: Date.now(),
    };
    setCustomModel(stamped);
    setSavedModels((prev) => {
      const next = [stamped, ...prev.filter((m) => m.id !== stamped.id)].slice(0, 12);
      saveSaved3DModels(next);
      return next;
    });
    showNotice(`Đã lưu "${stamped.name}" vào thư viện máy.`);
  };

  const handleDeleteSaved = (id: string) => {
    setSavedModels((prev) => {
      const next = prev.filter((m) => m.id !== id);
      saveSaved3DModels(next);
      return next;
    });
  };

  const handleImportJson = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const model = sanitizeCustomModel(parsed);
      if (!model) throw new Error("Tệp JSON không đúng định dạng mô hình 3D.");
      setCustomModel(model);
      setSceneMode("custom");
      setSelectedPartId(null);
      setExplode(0);
      showNotice(`Đã nhập "${model.name}" (${model.parts.length} bộ phận).`);
    } catch (err) {
      showNotice(err instanceof Error ? err.message : "Lỗi đọc tệp JSON.", "error");
    }
  };

  const handleExport = async (format: "glb" | "stl" | "obj" | "json" | "png") => {
    const api = sceneApiRef.current;
    if (!api) return;
    if (format === "png") {
      api.capturePng();
      showNotice("Đã chụp ảnh PNG từ góc nhìn hiện tại.");
      return;
    }
    const targetObj = sceneMode === "custom" ? api.customGroup : api.flagshipRoot;
    const exportName = sceneMode === "custom" ? customModel.name : "one-gpt-core";
    try {
      if (format === "json") {
        exportModelJSON(customModel, exportName);
      } else if (format === "glb") {
        await exportGroupToGLB(targetObj, exportName);
      } else if (format === "stl") {
        exportGroupToSTL(targetObj, exportName);
      } else if (format === "obj") {
        exportGroupToOBJ(targetObj, exportName);
      }
      showNotice(`Đã xuất mô hình sang định dạng .${format.toUpperCase()}`);
    } catch (err) {
      showNotice(err instanceof Error ? err.message : "Không thể xuất file 3D.", "error");
    }
  };

  const isDark = lightingTheme === "dark";
  const selectedPart =
    selectedPartId && customModel.parts.find((p) => p.id === selectedPartId);

  const surfaceCls = isDark
    ? "border-white/15 bg-slate-950/92 text-slate-100"
    : "border-[#CBD5E1] bg-white/95 text-[#0F172A] shadow-lg";
  const subtleBtnCls = isDark
    ? "bg-white/10 text-slate-200 hover:bg-white/20"
    : "bg-[#F1F5F9] text-[#334155] hover:bg-[#E2E8F0]";

  return (
    <div className="flex h-full flex-1 flex-col overflow-hidden bg-[#0B1120]">
      <div className="relative flex-1 overflow-hidden">
        {/* Isolated WebGL canvas mount */}
        <div ref={containerRef} className="h-full w-full" />

        {/* Minimal Top-Left Title Badge (opaque/rgba surface — no backdrop-blur over WebGL) */}
        <div className="pointer-events-none absolute top-3.5 left-3.5">
          <div className={`rounded-2xl border px-3.5 py-2 ${surfaceCls}`}>
            <div className="flex items-center gap-2">
              <Orbit className="h-4 w-4 text-[#3B82F6]" />
              <h2 className="font-display text-sm font-bold tracking-tight">
                {sceneMode === "custom" ? customModel.name : "Xưởng 3D One GPT"}
              </h2>
              <span
                className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                  isDark
                    ? "bg-[#1D4ED8]/35 text-[#93C5FD]"
                    : "bg-[#DBEAFE] text-[#1D4ED8]"
                }`}
              >
                {sceneMode === "custom"
                  ? `${customModel.parts.length} chi tiết`
                  : "Core"}
              </span>
            </div>
            <p
              className={`mt-0.5 text-[11px] ${
                isDark ? "text-slate-300" : "text-[#64748B]"
              }`}
            >
              {hoverInfo}
            </p>
          </div>
        </div>

        {/* Transient status toast (top-center, non-blocking) */}
        {statusNotice && (
          <div className="pointer-events-none absolute top-3.5 left-1/2 z-20 -translate-x-1/2">
            <div
              className={`rounded-xl border px-3.5 py-1.5 text-xs font-medium shadow-md ${
                statusNotice.kind === "error"
                  ? "border-rose-400/50 bg-rose-950/95 text-rose-100"
                  : isDark
                    ? "border-blue-400/40 bg-slate-900/95 text-blue-100"
                    : "border-[#93C5FD] bg-white text-[#1E3A8A]"
              }`}
            >
              {statusNotice.text}
            </div>
          </div>
        )}

        {/* Unified Collapsible Bottom Control Dock (Zero Mid-Viewport Occlusion) */}
        <div
          className="absolute bottom-3.5 left-1/2 z-10 flex w-[min(940px,94vw)] -translate-x-1/2 flex-col items-center"
        >
          {/* Dock toggle handle */}
          <button
            type="button"
            onClick={() => setDockOpen((v) => !v)}
            className={`mb-1.5 inline-flex items-center gap-1.5 rounded-t-xl border px-3 py-1 text-[11px] font-semibold transition-colors ${surfaceCls}`}
          >
            {dockOpen ? (
              <>
                <ChevronDown className="h-3.5 w-3.5" />
                Ẩn bảng điều khiển
              </>
            ) : (
              <>
                <ChevronUp className="h-3.5 w-3.5" />
                Mở xưởng tạo mô hình 3D
              </>
            )}
          </button>

          {dockOpen && (
            <div className={`w-full overflow-hidden rounded-2xl border ${surfaceCls}`}>
              {/* Top Mode & Tab Bar */}
              <div
                className={`flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2 ${
                  isDark ? "border-white/10" : "border-[#E2E8F0]"
                }`}
              >
                <div className="flex flex-wrap items-center gap-1">
                  {(
                    [
                      ["ai", "Tạo bằng AI", Sparkles],
                      ["build", "Lắp ghép 3D", Box],
                      ["view", "Xuất & Góc nhìn", Layers],
                    ] as Array<[DockTab, string, React.FC<{ className?: string }>]>
                  ).map(([id, label, Icon]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setDockTab(id)}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                        dockTab === id
                          ? "bg-[#2563EB] text-white"
                          : subtleBtnCls
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span>{label}</span>
                    </button>
                  ))}
                </div>

                {/* Quick scene switch + lighting */}
                <div className="flex items-center gap-1.5">
                  <div
                    className={`flex rounded-lg p-0.5 ${
                      isDark ? "bg-white/10" : "bg-[#E2E8F0]"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSceneMode("flagship")}
                      className={`rounded-md px-2 py-1 text-[11px] font-semibold transition-colors ${
                        sceneMode === "flagship"
                          ? "bg-[#0F172A] text-white"
                          : isDark
                            ? "text-slate-300"
                            : "text-[#475569]"
                      }`}
                    >
                      Lõi One GPT
                    </button>
                    <button
                      type="button"
                      onClick={() => setSceneMode("custom")}
                      className={`rounded-md px-2 py-1 text-[11px] font-semibold transition-colors ${
                        sceneMode === "custom"
                          ? "bg-[#0F172A] text-white"
                          : isDark
                            ? "text-slate-300"
                            : "text-[#475569]"
                      }`}
                    >
                      Mô hình của tôi
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setLightingTheme((t) => (t === "dark" ? "light" : "dark"))
                    }
                    title={isDark ? "Chuyển nền sáng" : "Chuyển nền tối"}
                    className={`rounded-lg p-1.5 transition-colors ${subtleBtnCls}`}
                  >
                    {isDark ? (
                      <Sun className="h-3.5 w-3.5" />
                    ) : (
                      <Moon className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              </div>

              {/* Tab Content */}
              <div className="max-h-[215px] overflow-y-auto px-3.5 py-2.5 text-xs">
                {dockTab === "ai" && (
                  <div className="space-y-2.5">
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        handleGenerateAI3D();
                      }}
                      className="flex flex-wrap items-center gap-2"
                    >
                      <input
                        type="text"
                        value={aiPrompt}
                        onChange={(e) => setAiPrompt(e.target.value)}
                        placeholder="Mô tả mô hình 3D bạn muốn tạo (vd: siêu xe tương lai, lâu đài pha lê, đèn bàn tối giản...)"
                        className={`min-w-[220px] flex-1 rounded-xl border px-3 py-2 text-xs outline-none ${
                          isDark
                            ? "border-white/15 bg-slate-900 text-white placeholder:text-slate-400 focus:border-blue-400"
                            : "border-[#CBD5E1] bg-white text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#2563EB]"
                        }`}
                      />
                      <select
                        value={aiStyle}
                        onChange={(e) => setAiStyle(e.target.value as AiStyle)}
                        className={`rounded-xl border px-2.5 py-2 text-xs font-medium outline-none ${
                          isDark
                            ? "border-white/15 bg-slate-900 text-slate-100"
                            : "border-[#CBD5E1] bg-[#F8FAFC] text-[#0F172A]"
                        }`}
                      >
                        <option value="balanced">Phong cách: Cân bằng</option>
                        <option value="cyberpunk">Cyberpunk Neon</option>
                        <option value="minimal">Kiến trúc tối giản</option>
                        <option value="gold">Vàng &amp; Obsidian</option>
                      </select>
                      <button
                        type="submit"
                        disabled={!aiPrompt.trim() || aiLoading}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1D4ED8] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {aiLoading ? (
                          <>
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            Đang dựng...
                          </>
                        ) : (
                          <>
                            <Sparkles className="h-3.5 w-3.5" />
                            Tạo mô hình
                          </>
                        )}
                      </button>
                    </form>

                    {/* Inspiration + Starter Blueprints */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-medium opacity-70">
                        Gợi ý nhanh:
                      </span>
                      {AI_3D_IDEAS.map((idea) => (
                        <button
                          key={idea}
                          type="button"
                          disabled={aiLoading}
                          onClick={() => {
                            setAiPrompt(idea);
                            handleGenerateAI3D(idea);
                          }}
                          className={`rounded-lg px-2 py-1 text-[11px] font-medium transition-colors ${subtleBtnCls}`}
                        >
                          {idea}
                        </button>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-medium opacity-70">
                        Mẫu có sẵn:
                      </span>
                      {STARTER_3D_MODELS.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => {
                            setCustomModel(m);
                            setSceneMode("custom");
                            setSelectedPartId(null);
                            setExplode(0);
                            showNotice(`Đã tải mẫu "${m.name}" — chuyển qua Lắp ghép 3D để tùy chỉnh!`);
                          }}
                          className={`rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors ${
                            sceneMode === "custom" && customModel.id === m.id
                              ? "border-blue-500 bg-[#2563EB]/20 text-[#60A5FA]"
                              : isDark
                                ? "border-white/10 bg-white/5 text-slate-200 hover:bg-white/15"
                                : "border-[#E2E8F0] bg-[#F8FAFC] text-[#334155] hover:bg-[#E2E8F0]"
                          }`}
                        >
                          {m.name}
                        </button>
                      ))}
                    </div>

                    {savedModels.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] font-medium opacity-70">
                          Đã lưu ({savedModels.length}):
                        </span>
                        {savedModels.map((m) => (
                          <div
                            key={m.id}
                            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] ${
                              isDark
                                ? "border-white/15 bg-slate-900"
                                : "border-[#CBD5E1] bg-[#F8FAFC]"
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setCustomModel(m);
                                setSceneMode("custom");
                                setSelectedPartId(null);
                                setExplode(0);
                              }}
                              className="font-medium hover:text-[#3B82F6]"
                            >
                              {m.name}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteSaved(m.id)}
                              title="Xóa bản lưu"
                              className="opacity-60 hover:text-rose-400 hover:opacity-100"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {dockTab === "build" && (
                  <div className="space-y-2.5">
                    {/* Add geometry toolbar */}
                    <div className="flex flex-wrap items-center gap-1">
                      <span className="mr-1 inline-flex items-center gap-1 text-[11px] font-semibold opacity-75">
                        <Plus className="h-3.5 w-3.5 text-[#3B82F6]" />
                        Thêm khối:
                      </span>
                      {VALID_GEOMETRY_TYPES.map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => handleAddPart(t)}
                          className={`rounded-lg px-2 py-1 text-[11px] font-medium transition-colors ${subtleBtnCls}`}
                        >
                          {GEOMETRY_LABELS_VI[t]}
                        </button>
                      ))}
                    </div>

                    {/* Parts chips + gizmo controls */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex max-w-[62%] items-center gap-1 overflow-x-auto pb-0.5">
                        {customModel.parts.map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => {
                              setSceneMode("custom");
                              setSelectedPartId(p.id);
                            }}
                            className={`inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
                              selectedPartId === p.id
                                ? "bg-[#2563EB] text-white"
                                : subtleBtnCls
                            }`}
                          >
                            <span
                              className="h-2.5 w-2.5 rounded-full border border-white/40"
                              style={{ backgroundColor: p.color }}
                            />
                            {p.name}
                          </button>
                        ))}
                      </div>

                      <div className="flex items-center gap-1">
                        {(
                          [
                            ["translate", "Di chuyển", Move3d],
                            ["rotate", "Xoay", Rotate3d],
                            ["scale", "Tỉ lệ", Scale3d],
                          ] as Array<[GizmoMode, string, React.FC<{ className?: string }>]>
                        ).map(([m, label, Icon]) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => setGizmoMode(m)}
                            title={label}
                            className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium transition-colors ${
                              gizmoMode === m
                                ? "bg-[#2563EB] text-white"
                                : subtleBtnCls
                            }`}
                          >
                            <Icon className="h-3.5 w-3.5" />
                            <span className="hidden sm:inline">{label}</span>
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() => {
                            setSceneMode("custom");
                            sceneApiRef.current?.groundCustom();
                            showNotice("Đã hạ toàn bộ mô hình sát mặt sàn.");
                          }}
                          className={`rounded-lg px-2 py-1 text-[11px] font-medium ${subtleBtnCls}`}
                        >
                          Sát sàn
                        </button>
                      </div>
                    </div>

                    {/* Selected part inspector */}
                    {selectedPart ? (
                      <div
                        className={`flex flex-wrap items-center gap-2.5 rounded-xl border px-3 py-2 ${
                          isDark
                            ? "border-white/10 bg-slate-900/90"
                            : "border-[#E2E8F0] bg-[#F8FAFC]"
                        }`}
                      >
                        <input
                          type="text"
                          value={selectedPart.name}
                          onChange={(e) =>
                            updateSelectedPart({ name: e.target.value.slice(0, 48) })
                          }
                          className={`w-32 rounded-lg border px-2 py-1 text-[11px] font-semibold outline-none ${
                            isDark
                              ? "border-white/15 bg-slate-950 text-white"
                              : "border-[#CBD5E1] bg-white text-[#0F172A]"
                          }`}
                        />

                        {/* Color swatches + picker */}
                        <div className="flex items-center gap-1">
                          <input
                            type="color"
                            value={selectedPart.color}
                            onChange={(e) =>
                              updateSelectedPart({
                                color: e.target.value.toUpperCase(),
                                ...(selectedPart.finish === "emissive"
                                  ? { emissive: e.target.value.toUpperCase() }
                                  : {}),
                              })
                            }
                            className="h-6 w-6 cursor-pointer rounded border-0 bg-transparent p-0"
                          />
                          {COLOR_SWATCHES.slice(0, 6).map((hex) => (
                            <button
                              key={hex}
                              type="button"
                              onClick={() =>
                                updateSelectedPart({
                                  color: hex,
                                  ...(selectedPart.finish === "emissive"
                                    ? { emissive: hex }
                                    : {}),
                                })
                              }
                              className="h-4 w-4 rounded-full border border-white/30"
                              style={{ backgroundColor: hex }}
                              title={hex}
                            />
                          ))}
                        </div>

                        {/* Finish select */}
                        <select
                          value={selectedPart.finish}
                          onChange={(e) => {
                            const finish = e.target.value as PartMaterialFinish;
                            const def = FINISH_DEFAULTS[finish];
                            updateSelectedPart({
                              finish,
                              roughness: def.roughness,
                              metalness: def.metalness,
                              emissiveIntensity: def.emissiveIntensity,
                              emissive: finish === "emissive" ? selectedPart.color : undefined,
                              opacity: def.opacity,
                            });
                          }}
                          className={`rounded-lg border px-2 py-1 text-[11px] outline-none ${
                            isDark
                              ? "border-white/15 bg-slate-950 text-slate-100"
                              : "border-[#CBD5E1] bg-white text-[#0F172A]"
                          }`}
                        >
                          {(Object.keys(FINISH_LABELS_VI) as PartMaterialFinish[]).map((f) => (
                            <option key={f} value={f}>
                              {FINISH_LABELS_VI[f]}
                            </option>
                          ))}
                        </select>

                        {/* Motion select */}
                        <select
                          value={selectedPart.motion || "none"}
                          onChange={(e) =>
                            updateSelectedPart({ motion: e.target.value as PartMotionType })
                          }
                          className={`rounded-lg border px-2 py-1 text-[11px] outline-none ${
                            isDark
                              ? "border-white/15 bg-slate-950 text-slate-100"
                              : "border-[#CBD5E1] bg-white text-[#0F172A]"
                          }`}
                        >
                          <option value="none">Đứng yên</option>
                          <option value="spinY">Xoay trục Y</option>
                          <option value="spinX">Xoay trục X</option>
                          <option value="float">Lơ lửng</option>
                          <option value="pulse">Nhịp sáng</option>
                        </select>

                        <div className="flex items-center gap-1 ml-auto">
                          <button
                            type="button"
                            onClick={handleDuplicateSelected}
                            title="Nhân bản bộ phận"
                            className={`rounded-lg p-1.5 ${subtleBtnCls}`}
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={handleDeleteSelected}
                            title="Xóa bộ phận"
                            className="rounded-lg bg-rose-500/20 p-1.5 text-rose-400 hover:bg-rose-500/30"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="text-[11px] opacity-70">
                        Chạm trực tiếp vào bất kỳ bộ phận nào trên mô hình (hoặc tên ở trên) để kéo, xoay, đổi màu, vật liệu và chuyển động.
                      </div>
                    )}
                  </div>
                )}

                {dockTab === "view" && (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    {/* Camera & Explode */}
                    <div className="flex flex-wrap items-center gap-2">
                      {(
                        [
                          ["hero", "Góc chuẩn"],
                          ["closeup", "Cận cảnh"],
                          ["top", "Trên cao"],
                        ] as Array<[CameraPreset, string]>
                      ).map(([id, label]) => (
                        <button
                          key={id}
                          type="button"
                          onClick={() => setCameraPreset(id)}
                          className={`rounded-lg px-2.5 py-1.5 text-[11px] font-medium ${
                            cameraPreset === id ? "bg-[#2563EB] text-white" : subtleBtnCls
                          }`}
                        >
                          {label}
                        </button>
                      ))}

                      {sceneMode === "flagship" && (
                        <>
                          <span className="mx-1 opacity-30">|</span>
                          {(
                            [
                              ["full", "Đầy đủ"],
                              ["rings", "Quỹ đạo"],
                              ["core", "Lõi AI"],
                            ] as Array<[ModuleMode, string]>
                          ).map(([id, label]) => (
                            <button
                              key={id}
                              type="button"
                              onClick={() => setModuleMode(id)}
                              className={`rounded-lg px-2.5 py-1.5 text-[11px] font-medium ${
                                moduleMode === id ? "bg-[#2563EB] text-white" : subtleBtnCls
                              }`}
                            >
                              {label}
                            </button>
                          ))}
                        </>
                      )}

                      <div className="flex items-center gap-2 pl-1">
                        <span className="text-[11px] opacity-75">Tách lớp</span>
                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.01}
                          value={explode}
                          onChange={(e) => setExplode(parseFloat(e.target.value))}
                          className="h-1.5 w-24 cursor-pointer appearance-none rounded-lg bg-slate-400/40 accent-[#2563EB]"
                        />
                        <span className="w-8 font-mono text-[11px] tabular-nums opacity-80">
                          {Math.round(explode * 100)}%
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => setAutoSpin((s) => !s)}
                        className={`rounded-lg px-2.5 py-1.5 text-[11px] font-medium ${
                          autoSpin ? "bg-[#2563EB] text-white" : subtleBtnCls
                        }`}
                      >
                        {autoSpin ? "Đang xoay" : "Tạm dừng"}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setCameraPreset("hero");
                          setModuleMode("full");
                          setExplode(0);
                          setAutoSpin(true);
                          setSelectedPartId(null);
                        }}
                        title="Đặt lại góc nhìn"
                        className={`rounded-lg p-1.5 ${subtleBtnCls}`}
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    {/* Save / Import / Export 3D files */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handleSaveCurrentModel}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#10B981]/20 px-2.5 py-1.5 text-[11px] font-semibold text-[#10B981] hover:bg-[#10B981]/30"
                      >
                        <Save className="h-3.5 w-3.5" />
                        Lưu
                      </button>
                      <button
                        type="button"
                        onClick={() => importInputRef.current?.click()}
                        className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-medium ${subtleBtnCls}`}
                      >
                        <Upload className="h-3.5 w-3.5" />
                        Nhập JSON
                      </button>
                      <input
                        ref={importInputRef}
                        type="file"
                        accept=".json"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) handleImportJson(f);
                          e.target.value = "";
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => handleExport("glb")}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#2563EB] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#1D4ED8]"
                      >
                        <Download className="h-3.5 w-3.5" />
                        GLB
                      </button>
                      <button
                        type="button"
                        onClick={() => handleExport("stl")}
                        className={`inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-medium ${subtleBtnCls}`}
                      >
                        STL
                      </button>
                      <button
                        type="button"
                        onClick={() => handleExport("obj")}
                        className={`inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-medium ${subtleBtnCls}`}
                      >
                        OBJ
                      </button>
                      <button
                        type="button"
                        onClick={() => handleExport("json")}
                        className={`inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-medium ${subtleBtnCls}`}
                      >
                        <FolderOpen className="h-3 w-3" />
                        JSON
                      </button>
                      <button
                        type="button"
                        onClick={() => handleExport("png")}
                        title="Chụp ảnh PNG"
                        className={`inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-medium ${subtleBtnCls}`}
                      >
                        <Camera className="h-3.5 w-3.5" />
                        PNG
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
