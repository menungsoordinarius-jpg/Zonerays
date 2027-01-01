import * as THREE from 'three';

const BB_SCALE = 1 / 16;
const DEG2RAD = Math.PI / 180;
const FACE_NAMES = ['north', 'south', 'east', 'west', 'up', 'down'];

/**
 * Resolve texture reference from a Blockbench face (`0`, `"0"`, or texture UUID).
 */
function resolveTextureIndex(ref, textures) {
  if (ref === null || ref === undefined || ref === false) return -1;
  if (typeof ref === 'number' && Number.isInteger(ref)) {
    return ref >= 0 && ref < textures.length ? ref : -2;
  }
  if (typeof ref === 'string') {
    const trimmed = ref.trim();
    if (!trimmed) return -1;
    // Direct UUID or id match
    for (let i = 0; i < textures.length; i++) {
      const t = textures[i];
      if (!t) continue;
      if (t.uuid === trimmed || String(t.id ?? '') === trimmed) {
        return i;
      }
    }
    // Numeric string index
    if (/^\d+$/.test(trimmed)) {
      const idx = Number(trimmed);
      return idx >= 0 && idx < textures.length ? idx : -2;
    }
    // Hash reference like "#0"
    if (trimmed.startsWith('#')) {
      const key = trimmed.slice(1);
      if (/^\d+$/.test(key)) {
        const idx = Number(key);
        return idx >= 0 && idx < textures.length ? idx : -2;
      }
      for (let i = 0; i < textures.length; i++) {
        const t = textures[i];
        if (t && (t.name === key || t.uuid === key || String(t.id ?? '') === key)) {
          return i;
        }
      }
    }
    return -2; // Referenced but missing
  }
  return -2;
}

/**
 * Safely parse a Blockbench 3-tuple vector.
 */
function toVec3Array(value, fallback = [0, 0, 0]) {
  if (!Array.isArray(value) || value.length < 3) return fallback.slice();
  const x = Number(value[0]);
  const y = Number(value[1]);
  const z = Number(value[2]);
  return [
    Number.isFinite(x) ? x : fallback[0],
    Number.isFinite(y) ? y : fallback[1],
    Number.isFinite(z) ? z : fallback[2],
  ];
}

/**
 * Load a single base64 image data URL into a crisp NearestFilter Three.js texture.
 */
function loadImageTexture(source, name) {
  return new Promise((resolve) => {
    if (typeof source !== 'string' || !source.startsWith('data:image/')) {
      resolve(null);
      return;
    }
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      try {
        const texture = new THREE.Texture(img);
        texture.name = name || '';
        texture.magFilter = THREE.NearestFilter;
        texture.minFilter = THREE.NearestFilter;
        texture.generateMipmaps = false;
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.wrapS = THREE.ClampToEdgeWrapping;
        texture.wrapT = THREE.ClampToEdgeWrapping;
        texture.needsUpdate = true;
        resolve(texture);
      } catch (_err) {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = source;
  });
}

/**
 * Compute Box UV rectangle `[u1, v1, u2, v2]` in texture pixel units.
 */
function computeBoxFaceUv(faceName, uvOffset, sizeRaw, mirrorUv) {
  const u = Number(uvOffset?.[0]) || 0;
  const v = Number(uvOffset?.[1]) || 0;
  const w = Math.floor(Math.max(0, sizeRaw[0]));
  const h = Math.floor(Math.max(0, sizeRaw[1]));
  const d = Math.floor(Math.max(0, sizeRaw[2]));

  let rect;
  switch (faceName) {
    case 'up':
      rect = [u + d, v, u + d + w, v + d];
      break;
    case 'down':
      rect = [u + d + w, v + d, u + d + w + w, v];
      break;
    case 'east':
      rect = mirrorUv
        ? [u + d + w + d, v + d, u + d + w, v + d + h]
        : [u, v + d, u + d, v + d + h];
      break;
    case 'west':
      rect = mirrorUv
        ? [u + d, v + d, u, v + d + h]
        : [u + d + w, v + d, u + d + w + d, v + d + h];
      break;
    case 'north':
      rect = [u + d, v + d, u + d + w, v + d + h];
      break;
    case 'south':
      rect = [u + d + w + d, v + d, u + d + w + d + w, v + d + h];
      break;
    default:
      rect = [0, 0, w || 1, h || 1];
      break;
  }

  if (mirrorUv && faceName !== 'east' && faceName !== 'west') {
    rect = [rect[2], rect[1], rect[0], rect[3]];
  }
  return rect;
}

/**
 * Return outward-facing quad corners ordered `[TL, TR, BR, BL]` in local pivot space.
 */
function getFaceQuadCorners(faceName, x0, x1, y0, y1, z0, z1) {
  switch (faceName) {
    case 'north': // -Z
      return [
        [x1, y1, z0],
        [x0, y1, z0],
        [x0, y0, z0],
        [x1, y0, z0],
      ];
    case 'south': // +Z
      return [
        [x0, y1, z1],
        [x1, y1, z1],
        [x1, y0, z1],
        [x0, y0, z1],
      ];
    case 'east': // +X
      return [
        [x1, y1, z1],
        [x1, y1, z0],
        [x1, y0, z0],
        [x1, y0, z1],
      ];
    case 'west': // -X
      return [
        [x0, y1, z0],
        [x0, y1, z1],
        [x0, y0, z1],
        [x0, y0, z0],
      ];
    case 'up': // +Y
      return [
        [x0, y1, z0],
        [x1, y1, z0],
        [x1, y1, z1],
        [x0, y1, z1],
      ];
    case 'down': // -Y
      return [
        [x0, y0, z1],
        [x1, y0, z1],
        [x1, y0, z0],
        [x0, y0, z0],
      ];
    default:
      return null;
  }
}

function getFaceNormal(faceName) {
  switch (faceName) {
    case 'north': return [0, 0, -1];
    case 'south': return [0, 0, 1];
    case 'east': return [1, 0, 0];
    case 'west': return [-1, 0, 0];
    case 'up': return [0, 1, 0];
    case 'down': return [0, -1, 0];
    default: return [0, 1, 0];
  }
}

/**
 * Convert `[u1, v1, u2, v2]` and `rotation` (0/90/180/270 deg) into GL UV pairs for `[TL, TR, BR, BL]`.
 */
function buildFaceUvs(rect, rotationDeg, resW, resH) {
  const safeW = resW > 0 ? resW : 16;
  const safeH = resH > 0 ? resH : 16;
  const u1 = rect[0] / safeW;
  const v1 = 1 - rect[1] / safeH;
  const u2 = rect[2] / safeW;
  const v2 = 1 - rect[3] / safeH;

  const base = [
    [u1, v1], // TL
    [u2, v1], // TR
    [u2, v2], // BR
    [u1, v2], // BL
  ];

  const steps = ((Math.round((Number(rotationDeg) || 0) / 90) % 4) + 4) % 4;
  if (steps === 0) return base;

  return [
    base[(0 - steps + 4) % 4],
    base[(1 - steps + 4) % 4],
    base[(2 - steps + 4) % 4],
    base[(3 - steps + 4) % 4],
  ];
}

function createMaterialForTexture(texture, label) {
  return new THREE.MeshStandardMaterial({
    name: label || 'bbmodel_material',
    map: texture,
    color: 0xffffff,
    roughness: 0.9,
    metalness: 0.0,
    alphaTest: 0.1,
    transparent: false,
    side: THREE.DoubleSide,
  });
}

function createFallbackMaterial() {
  return new THREE.MeshStandardMaterial({
    name: 'bbmodel_fallback',
    color: 0xb0b7c3,
    roughness: 0.85,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
}

/**
 * Parse a cube's rotation & origin (supports modern `[rx, ry, rz]` and legacy `{ axis, angle, origin }`).
 */
function parseElementTransform(el) {
  let origin = toVec3Array(el.origin, [0, 0, 0]);
  let rotDeg = [0, 0, 0];

  if (Array.isArray(el.rotation)) {
    rotDeg = toVec3Array(el.rotation, [0, 0, 0]);
  } else if (el.rotation && typeof el.rotation === 'object') {
    if (Array.isArray(el.rotation.origin)) {
      origin = toVec3Array(el.rotation.origin, origin);
    }
    const angle = Number(el.rotation.angle) || 0;
    const axis = String(el.rotation.axis || '').toLowerCase();
    if (axis === 'x') rotDeg[0] = angle;
    else if (axis === 'y') rotDeg[1] = angle;
    else if (axis === 'z') rotDeg[2] = angle;
  }

  return { origin, rotDeg };
}

/**
 * Build a Three.js Mesh for a single Blockbench cube element.
 */
function buildCubeMesh(el, context) {
  const {
    parentOrigin,
    texturesMeta,
    textureMaterials,
    getFallbackMaterial,
    globalResW,
    globalResH,
    globalBoxUv,
    missingTexRefs,
  } = context;

  const fromRaw = toVec3Array(el.from, [0, 0, 0]);
  const toRaw = toVec3Array(el.to, [1, 1, 1]);
  const rawSize = [
    Math.abs(toRaw[0] - fromRaw[0]),
    Math.abs(toRaw[1] - fromRaw[1]),
    Math.abs(toRaw[2] - fromRaw[2]),
  ];
  const inflate = Number.isFinite(Number(el.inflate)) ? Number(el.inflate) : 0;

  const minX = Math.min(fromRaw[0], toRaw[0]) - inflate;
  const maxX = Math.max(fromRaw[0], toRaw[0]) + inflate;
  const minY = Math.min(fromRaw[1], toRaw[1]) - inflate;
  const maxY = Math.max(fromRaw[1], toRaw[1]) + inflate;
  const minZ = Math.min(fromRaw[2], toRaw[2]) - inflate;
  const maxZ = Math.max(fromRaw[2], toRaw[2]) + inflate;

  const { origin, rotDeg } = parseElementTransform(el);

  const x0 = (minX - origin[0]) * BB_SCALE;
  const x1 = (maxX - origin[0]) * BB_SCALE;
  const y0 = (minY - origin[1]) * BB_SCALE;
  const y1 = (maxY - origin[1]) * BB_SCALE;
  const z0 = (minZ - origin[2]) * BB_SCALE;
  const z1 = (maxZ - origin[2]) * BB_SCALE;

  const isBoxUv = el.box_uv !== undefined ? Boolean(el.box_uv) : globalBoxUv;
  const faces = el.faces && typeof el.faces === 'object' ? el.faces : {};
  const uvOffset = Array.isArray(el.uv_offset) ? el.uv_offset : [0, 0];
  const mirrorUv = Boolean(el.mirror_uv);

  // Bucket faces by resolved material slot key so each cube uses minimal draw groups
  const buckets = new Map();

  for (const faceName of FACE_NAMES) {
    const face = faces[faceName];
    if (face === null) continue;
    // Skip faces explicitly set to null texture (disabled face in Blockbench)
    if (face && face.texture === null) continue;

    let texRef = face ? face.texture : undefined;
    if (texRef === undefined) {
      if (isBoxUv && texturesMeta.length > 0) {
        texRef = 0;
      } else if (!face && texturesMeta.length > 0) {
        texRef = 0;
      }
    }

    const texIdx = resolveTextureIndex(texRef, texturesMeta);
    let slotKey = 'fallback';
    let mat = null;
    let resW = globalResW;
    let resH = globalResH;

    if (texIdx >= 0) {
      const meta = texturesMeta[texIdx];
      if (textureMaterials[texIdx]) {
        slotKey = `tex_${texIdx}`;
        mat = textureMaterials[texIdx];
      } else {
        slotKey = 'fallback';
        mat = getFallbackMaterial();
        missingTexRefs.add(meta?.name || `tekstur #${texIdx}`);
      }
      if (meta) {
        const uw = Number(meta.uv_width);
        const uh = Number(meta.uv_height);
        if (Number.isFinite(uw) && uw > 0) resW = uw;
        if (Number.isFinite(uh) && uh > 0) resH = uh;
      }
    } else if (texIdx === -2) {
      slotKey = 'fallback';
      mat = getFallbackMaterial();
      missingTexRefs.add(String(texRef));
    } else {
      // No texture assigned on this face
      slotKey = 'fallback';
      mat = getFallbackMaterial();
    }

    let uvRect;
    if (face && Array.isArray(face.uv) && face.uv.length >= 4) {
      uvRect = [
        Number(face.uv[0]) || 0,
        Number(face.uv[1]) || 0,
        Number(face.uv[2]) || 0,
        Number(face.uv[3]) || 0,
      ];
    } else if (isBoxUv) {
      uvRect = computeBoxFaceUv(faceName, uvOffset, rawSize, mirrorUv);
    } else {
      uvRect = [0, 0, resW, resH];
    }

    const uvRot = face ? face.rotation : 0;
    const corners = getFaceQuadCorners(faceName, x0, x1, y0, y1, z0, z1);
    const normal = getFaceNormal(faceName);
    const uvs = buildFaceUvs(uvRect, uvRot, resW, resH);
    if (!corners) continue;

    let bucket = buckets.get(slotKey);
    if (!bucket) {
      bucket = { material: mat, faces: [] };
      buckets.set(slotKey, bucket);
    }
    bucket.faces.push({ corners, normal, uvs });
  }

  if (buckets.size === 0) return null;

  const positions = [];
  const normals = [];
  const uvCoords = [];
  const indices = [];
  const materials = [];
  const groups = [];

  let vertCount = 0;
  let indexStart = 0;
  let matIdx = 0;

  for (const bucket of buckets.values()) {
    let bucketIndexCount = 0;
    for (const f of bucket.faces) {
      for (let i = 0; i < 4; i++) {
        positions.push(f.corners[i][0], f.corners[i][1], f.corners[i][2]);
        normals.push(f.normal[0], f.normal[1], f.normal[2]);
        uvCoords.push(f.uvs[i][0], f.uvs[i][1]);
      }
      indices.push(
        vertCount, vertCount + 3, vertCount + 2,
        vertCount, vertCount + 2, vertCount + 1,
      );
      vertCount += 4;
      bucketIndexCount += 6;
    }
    materials.push(bucket.material);
    groups.push({ start: indexStart, count: bucketIndexCount, materialIndex: matIdx });
    indexStart += bucketIndexCount;
    matIdx += 1;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvCoords, 2));
  geometry.setIndex(indices);

  let materialRef = materials[0];
  if (materials.length > 1) {
    materialRef = materials;
    for (const g of groups) {
      geometry.addGroup(g.start, g.count, g.materialIndex);
    }
  }

  const mesh = new THREE.Mesh(geometry, materialRef);
  mesh.name = typeof el.name === 'string' && el.name.trim() ? el.name.trim() : 'Cube';
  mesh.position.set(
    (origin[0] - parentOrigin[0]) * BB_SCALE,
    (origin[1] - parentOrigin[1]) * BB_SCALE,
    (origin[2] - parentOrigin[2]) * BB_SCALE,
  );
  mesh.rotation.order = 'ZYX';
  mesh.rotation.set(
    rotDeg[0] * DEG2RAD,
    rotDeg[1] * DEG2RAD,
    rotDeg[2] * DEG2RAD,
  );
  if (el.visibility === false) {
    mesh.visible = false;
  }
  return mesh;
}

/**
 * Parse a Blockbench `.bbmodel` JSON string into a Three.js scene group matching GLTFLoader output.
 */
export async function parseBbmodel(jsonText, fileName = 'model.bbmodel') {
  let data;
  try {
    data = JSON.parse(jsonText);
  } catch (_err) {
    throw new Error('File .bbmodel rusak atau bukan JSON yang valid.');
  }

  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('Format .bbmodel tidak valid.');
  }

  if (!Array.isArray(data.elements)) {
    throw new Error('File .bbmodel tidak memiliki daftar elements.');
  }

  const warnings = [];
  const globalResW = Number(data.resolution?.width) > 0 ? Number(data.resolution.width) : 16;
  const globalResH = Number(data.resolution?.height) > 0 ? Number(data.resolution.height) : 16;
  const globalBoxUv = Boolean(data.meta?.box_uv);

  const texturesMeta = Array.isArray(data.textures) ? data.textures : [];
  const textureMaterials = new Array(texturesMeta.length).fill(null);
  let loadedTextures = 0;
  let failedTextures = 0;

  if (texturesMeta.length === 0) {
    warnings.push('Tekstur tidak ditemukan dalam file .bbmodel.');
  } else {
    const loads = texturesMeta.map(async (texMeta, idx) => {
      if (!texMeta || typeof texMeta !== 'object') {
        failedTextures += 1;
        return;
      }
      const tex = await loadImageTexture(texMeta.source, texMeta.name || `texture_${idx}`);
      if (tex) {
        textureMaterials[idx] = createMaterialForTexture(tex, texMeta.name || `texture_${idx}`);
        loadedTextures += 1;
      } else {
        failedTextures += 1;
      }
    });
    await Promise.all(loads);
    if (loadedTextures === 0) {
      warnings.push('Semua tekstur gagal dimuat atau tidak berisi data base64.');
    } else if (failedTextures > 0) {
      warnings.push(`${failedTextures} tekstur gagal dimuat atau kosong.`);
    }
  }

  let sharedFallbackMat = null;
  const getFallbackMaterial = () => {
    if (!sharedFallbackMat) sharedFallbackMat = createFallbackMaterial();
    return sharedFallbackMat;
  };

  // Index elements by UUID (and remember order for orphaned elements)
  const elementsByUuid = new Map();
  let skippedMeshes = 0;
  let cubeCount = 0;

  for (const el of data.elements) {
    if (!el || typeof el !== 'object') continue;
    const type = typeof el.type === 'string' ? el.type.toLowerCase() : 'cube';
    if (type === 'mesh') {
      skippedMeshes += 1;
      continue;
    }
    if (type !== 'cube') {
      continue;
    }
    if (el.uuid) {
      elementsByUuid.set(el.uuid, el);
    }
  }

  const rootName =
    (typeof data.name === 'string' && data.name.trim()) ||
    fileName.replace(/\.bbmodel$/i, '') ||
    'BBModel';
  const rootGroup = new THREE.Group();
  rootGroup.name = rootName;

  const placedUuids = new Set();
  const missingTexRefs = new Set();

  const buildElementNode = (el, parentObj, parentOrigin) => {
    const mesh = buildCubeMesh(el, {
      parentOrigin,
      texturesMeta,
      textureMaterials,
      getFallbackMaterial,
      globalResW,
      globalResH,
      globalBoxUv,
      missingTexRefs,
    });
    if (mesh) {
      parentObj.add(mesh);
      cubeCount += 1;
    }
  };

  const buildOutlinerEntries = (entries, parentObj, parentOrigin) => {
    if (!Array.isArray(entries)) return;
    for (const entry of entries) {
      if (typeof entry === 'string') {
        const el = elementsByUuid.get(entry);
        if (el) {
          placedUuids.add(entry);
          buildElementNode(el, parentObj, parentOrigin);
        }
      } else if (entry && typeof entry === 'object') {
        const groupOrigin = toVec3Array(entry.origin, [0, 0, 0]);
        const groupRot = toVec3Array(entry.rotation, [0, 0, 0]);
        const group = new THREE.Group();
        group.name =
          typeof entry.name === 'string' && entry.name.trim() ? entry.name.trim() : 'Group';
        group.position.set(
          (groupOrigin[0] - parentOrigin[0]) * BB_SCALE,
          (groupOrigin[1] - parentOrigin[1]) * BB_SCALE,
          (groupOrigin[2] - parentOrigin[2]) * BB_SCALE,
        );
        group.rotation.order = 'ZYX';
        group.rotation.set(
          groupRot[0] * DEG2RAD,
          groupRot[1] * DEG2RAD,
          groupRot[2] * DEG2RAD,
        );
        if (entry.visibility === false) {
          group.visible = false;
        }
        parentObj.add(group);
        if (Array.isArray(entry.children)) {
          buildOutlinerEntries(entry.children, group, groupOrigin);
        }
      }
    }
  };

  if (Array.isArray(data.outliner)) {
    buildOutlinerEntries(data.outliner, rootGroup, [0, 0, 0]);
  }

  // Add any cube elements not listed in outliner directly under root
  for (const el of data.elements) {
    if (!el || typeof el !== 'object') continue;
    const type = typeof el.type === 'string' ? el.type.toLowerCase() : 'cube';
    if (type !== 'cube') continue;
    if (el.uuid && placedUuids.has(el.uuid)) continue;
    buildElementNode(el, rootGroup, [0, 0, 0]);
  }

  if (cubeCount === 0) {
    // Clean up any loaded textures before throwing
    for (const mat of textureMaterials) {
      if (mat?.map) mat.map.dispose();
      mat?.dispose();
    }
    sharedFallbackMat?.dispose();
    if (skippedMeshes > 0) {
      throw new Error(`Tidak ada elemen cube untuk dimuat (${skippedMeshes} elemen mesh dilewati).`);
    }
    throw new Error('File .bbmodel tidak memiliki elemen cube yang valid.');
  }

  if (skippedMeshes > 0) {
    warnings.push(`${skippedMeshes} elemen tipe mesh dilewati (belum didukung).`);
  }
  if (missingTexRefs.size > 0 && loadedTextures > 0) {
    warnings.push(`${missingTexRefs.size} referensi tekstur tidak ditemukan.`);
  }

  // Dispose unused materials/textures that were never attached to any mesh
  const usedMaterials = new Set();
  rootGroup.traverse((child) => {
    if (!child.isMesh || !child.material) return;
    const list = Array.isArray(child.material) ? child.material : [child.material];
    for (const m of list) usedMaterials.add(m);
  });
  for (const mat of textureMaterials) {
    if (mat && !usedMaterials.has(mat)) {
      if (mat.map) mat.map.dispose();
      mat.dispose();
    }
  }
  if (sharedFallbackMat && !usedMaterials.has(sharedFallbackMat)) {
    sharedFallbackMat.dispose();
  }

  return {
    scene: rootGroup,
    warnings,
    stats: {
      cubes: cubeCount,
      skippedMeshes,
      loadedTextures,
      missingTextures: failedTextures + missingTexRefs.size,
    },
  };
}
