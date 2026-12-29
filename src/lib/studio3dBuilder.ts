import * as THREE from "three";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import { STLExporter } from "three/addons/exporters/STLExporter.js";
import { OBJExporter } from "three/addons/exporters/OBJExporter.js";
import { Custom3DPart, PartGeometryType } from "./studio3dTypes";

export function createPartGeometry(type: PartGeometryType): THREE.BufferGeometry {
  switch (type) {
    case "box":
      return new THREE.BoxGeometry(1, 1, 1, 1, 1, 1);
    case "sphere":
      return new THREE.SphereGeometry(0.5, 32, 24);
    case "cylinder":
      return new THREE.CylinderGeometry(0.5, 0.5, 1, 32);
    case "cone":
      return new THREE.ConeGeometry(0.5, 1, 32);
    case "pyramid":
      return new THREE.ConeGeometry(0.5, 1, 4);
    case "torus":
      return new THREE.TorusGeometry(0.5, 0.14, 18, 56);
    case "ring":
      return new THREE.RingGeometry(0.32, 0.5, 48);
    case "capsule":
      return new THREE.CapsuleGeometry(0.26, 0.48, 8, 20);
    case "octahedron":
      return new THREE.OctahedronGeometry(0.5, 0);
    case "icosahedron":
      return new THREE.IcosahedronGeometry(0.5, 1);
    case "dodecahedron":
      return new THREE.DodecahedronGeometry(0.5, 0);
    case "torusKnot":
      return new THREE.TorusKnotGeometry(0.38, 0.11, 80, 14);
    default:
      return new THREE.BoxGeometry(1, 1, 1);
  }
}

export function createPartMaterial(
  part: Custom3DPart,
  isSoftwareGl: boolean
): THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial {
  const doubleSided = part.type === "ring";

  if (part.finish === "glass") {
    return new THREE.MeshPhysicalMaterial({
      color: part.color,
      roughness: Math.max(0.04, part.roughness),
      metalness: Math.min(0.2, part.metalness),
      transparent: true,
      opacity: isSoftwareGl ? Math.min(0.55, part.opacity ?? 0.38) : Math.min(0.85, part.opacity ?? 0.42),
      transmission: isSoftwareGl ? 0 : 0.78,
      thickness: 0.45,
      ior: 1.48,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      depthWrite: false,
      side: doubleSided ? THREE.DoubleSide : THREE.FrontSide,
    });
  }

  if (part.finish === "glossy") {
    return new THREE.MeshPhysicalMaterial({
      color: part.color,
      roughness: Math.max(0.08, part.roughness),
      metalness: part.metalness,
      clearcoat: 0.9,
      clearcoatRoughness: 0.12,
      side: doubleSided ? THREE.DoubleSide : THREE.FrontSide,
    });
  }

  if (part.finish === "emissive") {
    return new THREE.MeshStandardMaterial({
      color: part.color,
      emissive: part.emissive || part.color,
      emissiveIntensity: part.emissiveIntensity ?? 1.4,
      roughness: part.roughness,
      metalness: part.metalness,
      side: doubleSided ? THREE.DoubleSide : THREE.FrontSide,
    });
  }

  return new THREE.MeshStandardMaterial({
    color: part.color,
    roughness: part.roughness,
    metalness: part.metalness,
    side: doubleSided ? THREE.DoubleSide : THREE.FrontSide,
  });
}

export function buildPartMesh(
  part: Custom3DPart,
  isSoftwareGl: boolean
): THREE.Mesh {
  const geo = createPartGeometry(part.type);
  const mat = createPartMaterial(part, isSoftwareGl);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = part.name;
  mesh.userData = { partId: part.id, basePart: part };
  mesh.position.set(part.position[0], part.position[1], part.position[2]);
  mesh.rotation.set(
    THREE.MathUtils.degToRad(part.rotationDeg[0]),
    THREE.MathUtils.degToRad(part.rotationDeg[1]),
    THREE.MathUtils.degToRad(part.rotationDeg[2])
  );
  mesh.scale.set(part.scale[0], part.scale[1], part.scale[2]);
  mesh.castShadow = !isSoftwareGl && part.finish !== "glass";
  mesh.receiveShadow = !isSoftwareGl;
  return mesh;
}

export function disposeObject3D(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry?.dispose();
      if (Array.isArray(obj.material)) {
        obj.material.forEach((m) => m.dispose());
      } else {
        obj.material?.dispose();
      }
    }
  });
}

export function groundGroupToFloor(group: THREE.Group): number {
  group.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(group);
  if (!Number.isFinite(box.min.y)) return 0;
  const shiftY = -box.min.y;
  group.children.forEach((child) => {
    child.position.y += shiftY;
  });
  group.updateMatrixWorld(true);
  return shiftY;
}

export function sanitizeExportFileName(name: string, ext: string): string {
  const clean = name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .replace(/[^a-zA-Z0-9-_]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase();
  return `${clean || "one-gpt-model"}.${ext}`;
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export async function exportGroupToGLB(
  group: THREE.Object3D,
  name: string
): Promise<void> {
  const exporter = new GLTFExporter();
  const buffer = await new Promise<ArrayBuffer>((resolve, reject) => {
    exporter.parse(
      group,
      (result) => {
        if (result instanceof ArrayBuffer) resolve(result);
        else reject(new Error("Không thể đóng gói GLB nhị phân."));
      },
      (err) => reject(err),
      { binary: true }
    );
  });
  triggerDownload(
    new Blob([buffer], { type: "model/gltf-binary" }),
    sanitizeExportFileName(name, "glb")
  );
}

export function exportGroupToSTL(group: THREE.Object3D, name: string): void {
  const exporter = new STLExporter();
  const result = exporter.parse(group, { binary: true });
  const blob =
    result instanceof DataView
      ? new Blob([result.buffer.slice(result.byteOffset, result.byteOffset + result.byteLength) as ArrayBuffer], {
          type: "model/stl",
        })
      : new Blob([String(result)], { type: "text/plain" });
  triggerDownload(blob, sanitizeExportFileName(name, "stl"));
}

export function exportGroupToOBJ(group: THREE.Object3D, name: string): void {
  const exporter = new OBJExporter();
  const text = exporter.parse(group);
  triggerDownload(
    new Blob([text], { type: "text/plain;charset=utf-8" }),
    sanitizeExportFileName(name, "obj")
  );
}

export function exportModelJSON(data: unknown, name: string): void {
  const text = JSON.stringify(data, null, 2);
  triggerDownload(
    new Blob([text], { type: "application/json;charset=utf-8" }),
    sanitizeExportFileName(name, "json")
  );
}
