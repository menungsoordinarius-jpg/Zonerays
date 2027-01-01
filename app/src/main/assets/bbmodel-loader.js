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

function createFlatMaterialForTexture(texture, label) {
  return new THREE.MeshStandardMaterial({
    name: label || 'bbmodel_mesh_material',
    map: texture,
    color: 0xffffff,
    roughness: 0.9,
    metalness: 0.0,
    alphaTest: 0.1,
    transparent: false,
    flatShading: true,
    side: THREE.DoubleSide,
  });
}

function createFlatFallbackMaterial() {
  return new THREE.MeshStandardMaterial({
    name: 'bbmodel_mesh_fallback',
    color: 0xb0b7c3,
    roughness: 0.85,
    metalness: 0.0,
    flatShading: true,
    side: THREE.DoubleSide,
  });
}

function vecSub(a, b) {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function vecCross(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

function vecDot(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function vecDist(a, b) {
  const dx = a[0] - b[0];
  const dy = a[1] - b[1];
  const dz = a[2] - b[2];
  return Math.hypot(dx, dy, dz);
}

function computeTriangleNormal(a, b, c) {
  const n = vecCross(vecSub(b, a), vecSub(c, a));
  const len = Math.hypot(n[0], n[1], n[2]);
  if (len < 1e-12) return [0, 1, 0];
  return [n[0] / len, n[1] / len, n[2] / len];
}

/**
 * Order 4 vertex IDs into a non-crossing cyclic quad order matching Blockbench's winding behavior.
 * Returned vertices can be safely triangulated as (0, 1, 2) and (0, 2, 3).
 */
function orderQuadVertexIds(ids, verticesMap) {
  const pts = ids.map((id) => toVec3Array(verticesMap[id], [0, 0, 0]));
  const candidates = [
    [0, 1, 2, 3],
    [0, 1, 3, 2],
    [0, 2, 1, 3],
  ];
  const eps = 1e-10;

  let bestOrder = candidates[0];
  let bestTier = -1;
  let bestPerimeter = Infinity;

  for (const order of candidates) {
    const a = pts[order[0]];
    const b = pts[order[1]];
    const c = pts[order[2]];
    const d = pts[order[3]];

    const diagAC = vecDot(
      vecCross(vecSub(b, a), vecSub(c, a)),
      vecCross(vecSub(c, a), vecSub(d, a)),
    );
    const diagBD = vecDot(
      vecCross(vecSub(c, b), vecSub(d, b)),
      vecCross(vecSub(d, b), vecSub(a, b)),
    );
    const perimeter =
      vecDist(a, b) + vecDist(b, c) + vecDist(c, d) + vecDist(d, a);

    let tier = 0;
    let rotated = order;
    if (diagAC >= -eps && diagBD >= -eps) {
      // Unique non-crossing convex quad ordering
      tier = 3;
    } else if (diagAC >= -eps) {
      // Valid non-overlapping triangulation along diagonal (0, 2)
      tier = 2;
    } else if (diagBD >= -eps) {
      // Valid non-overlapping triangulation along diagonal (1, 3) -> rotate start to index 1
      tier = 2;
      rotated = [order[1], order[2], order[3], order[0]];
    }

    if (tier > bestTier || (tier === bestTier && perimeter < bestPerimeter - 1e-9)) {
      bestTier = tier;
      bestPerimeter = perimeter;
      bestOrder = rotated;
    }
  }

  return bestOrder.map((idx) => ids[idx]);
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
 * Build a Three.js Mesh for a single Blockbench mesh element (`type: "mesh"`).
 */
function buildMeshElement(el, context) {
  const {
    parentOrigin,
    texturesMeta,
    getFlatTextureMaterial,
    getFlatFallbackMaterial,
    globalResW,
    globalResH,
    missingTexRefs,
  } = context;

  const verticesMap = el.vertices && typeof el.vertices === 'object' ? el.vertices : null;
  const facesMap = el.faces && typeof el.faces === 'object' ? el.faces : null;
  if (!verticesMap || !facesMap) return null;

  const { origin, rotDeg } = parseElementTransform(el);

  // Bucket emitted triangles by material slot key for clean multi-material draw groups
  const buckets = new Map();

  for (const face of Object.values(facesMap)) {
    if (!face || typeof face !== 'object' || !Array.isArray(face.vertices)) continue;

    // Keep only vertex IDs that exist in el.vertices
    const validIds = [];
    for (const vid of face.vertices) {
      if (vid === null || vid === undefined) continue;
      if (Object.prototype.hasOwnProperty.call(verticesMap, vid) && Array.isArray(verticesMap[vid])) {
        validIds.push(vid);
      }
    }

    // Skip faces with fewer than 3 vertices
    if (validIds.length < 3) continue;

    const texRef = face.texture;
    const texIdx = resolveTextureIndex(texRef, texturesMeta);
    let slotKey = 'fallback_flat';
    let mat = null;
    let resW = globalResW;
    let resH = globalResH;

    if (texIdx >= 0) {
      const meta = texturesMeta[texIdx];
      const flatTexMat = getFlatTextureMaterial(texIdx);
      if (flatTexMat) {
        slotKey = `tex_flat_${texIdx}`;
        mat = flatTexMat;
      } else {
        slotKey = 'fallback_flat';
        mat = getFlatFallbackMaterial();
        missingTexRefs.add(meta?.name || `tekstur #${texIdx}`);
      }
      if (meta) {
        const uw = Number(meta.uv_width);
        const uh = Number(meta.uv_height);
        if (Number.isFinite(uw) && uw > 0) resW = uw;
        if (Number.isFinite(uh) && uh > 0) resH = uh;
      }
    } else if (texIdx === -2) {
      slotKey = 'fallback_flat';
      mat = getFlatFallbackMaterial();
      missingTexRefs.add(String(texRef));
    } else {
      slotKey = 'fallback_flat';
      mat = getFlatFallbackMaterial();
    }

    const safeW = resW > 0 ? resW : 16;
    const safeH = resH > 0 ? resH : 16;
    const faceUv = face.uv && typeof face.uv === 'object' ? face.uv : null;

    const orderedIds =
      validIds.length === 4 ? orderQuadVertexIds(validIds, verticesMap) : validIds;

    const localPts = orderedIds.map((vid) => {
      const raw = toVec3Array(verticesMap[vid], [0, 0, 0]);
      return [raw[0] * BB_SCALE, raw[1] * BB_SCALE, raw[2] * BB_SCALE];
    });
    const localUvs = orderedIds.map((vid) => {
      const rawUv = faceUv ? faceUv[vid] : null;
      const uPx = Array.isArray(rawUv) && Number.isFinite(Number(rawUv[0])) ? Number(rawUv[0]) : 0;
      const vPx = Array.isArray(rawUv) && Number.isFinite(Number(rawUv[1])) ? Number(rawUv[1]) : 0;
      return [uPx / safeW, 1 - vPx / safeH];
    });

    let bucket = buckets.get(slotKey);
    if (!bucket) {
      bucket = { material: mat, triangles: [] };
      buckets.set(slotKey, bucket);
    }

    if (orderedIds.length === 3) {
      bucket.triangles.push({
        pts: [localPts[0], localPts[1], localPts[2]],
        uvs: [localUvs[0], localUvs[1], localUvs[2]],
      });
    } else if (orderedIds.length === 4) {
      bucket.triangles.push({
        pts: [localPts[0], localPts[1], localPts[2]],
        uvs: [localUvs[0], localUvs[1], localUvs[2]],
      });
      bucket.triangles.push({
        pts: [localPts[0], localPts[2], localPts[3]],
        uvs: [localUvs[0], localUvs[2], localUvs[3]],
      });
    } else {
      for (let i = 1; i < orderedIds.length - 1; i++) {
        bucket.triangles.push({
          pts: [localPts[0], localPts[i], localPts[i + 1]],
          uvs: [localUvs[0], localUvs[i], localUvs[i + 1]],
        });
      }
    }
  }

  if (buckets.size === 0) return null;

  const positions = [];
  const normals = [];
  const uvCoords = [];
  const materials = [];
  const groups = [];

  let vertStart = 0;
  let matIdx = 0;

  for (const bucket of buckets.values()) {
    let bucketVertCount = 0;
    for (const tri of bucket.triangles) {
      const n = computeTriangleNormal(tri.pts[0], tri.pts[1], tri.pts[2]);
      for (let i = 0; i < 3; i++) {
        positions.push(tri.pts[i][0], tri.pts[i][1], tri.pts[i][2]);
        normals.push(n[0], n[1], n[2]);
        uvCoords.push(tri.uvs[i][0], tri.uvs[i][1]);
      }
      bucketVertCount += 3;
    }
    materials.push(bucket.material);
    groups.push({ start: vertStart, count: bucketVertCount, materialIndex: matIdx });
    vertStart += bucketVertCount;
    matIdx += 1;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvCoords, 2));

  let materialRef = materials[0];
  if (materials.length > 1) {
    materialRef = materials;
    for (const g of groups) {
      geometry.addGroup(g.start, g.count, g.materialIndex);
    }
  }

  const mesh = new THREE.Mesh(geometry, materialRef);
  mesh.name = typeof el.name === 'string' && el.name.trim() ? el.name.trim() : 'Mesh';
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

  const meshFlatMaterials = new Array(texturesMeta.length).fill(null);
  const getFlatTextureMaterial = (idx) => {
    if (!textureMaterials[idx]?.map) return null;
    if (!meshFlatMaterials[idx]) {
      const meta = texturesMeta[idx];
      meshFlatMaterials[idx] = createFlatMaterialForTexture(
        textureMaterials[idx].map,
        meta?.name || `mesh_texture_${idx}`,
      );
    }
    return meshFlatMaterials[idx];
  };

  let sharedFallbackFlatMat = null;
  const getFlatFallbackMaterial = () => {
    if (!sharedFallbackFlatMat) sharedFallbackFlatMat = createFlatFallbackMaterial();
    return sharedFallbackFlatMat;
  };

  // Index elements by UUID (and remember order for orphaned elements)
  const elementsByUuid = new Map();
  let cubeCount = 0;
  let meshCount = 0;

  for (const el of data.elements) {
    if (!el || typeof el !== 'object') continue;
    const type = typeof el.type === 'string' ? el.type.toLowerCase() : 'cube';
    if (type !== 'cube' && type !== 'mesh') {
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
    const type = typeof el.type === 'string' ? el.type.toLowerCase() : 'cube';
    if (type === 'mesh') {
      const mesh = buildMeshElement(el, {
        parentOrigin,
        texturesMeta,
        getFlatTextureMaterial,
        getFlatFallbackMaterial,
        globalResW,
        globalResH,
        missingTexRefs,
      });
      if (mesh) {
        parentObj.add(mesh);
        meshCount += 1;
      }
      return;
    }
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

  // Add any cube or mesh elements not listed in outliner directly under root
  for (const el of data.elements) {
    if (!el || typeof el !== 'object') continue;
    const type = typeof el.type === 'string' ? el.type.toLowerCase() : 'cube';
    if (type !== 'cube' && type !== 'mesh') continue;
    if (el.uuid && placedUuids.has(el.uuid)) continue;
    buildElementNode(el, rootGroup, [0, 0, 0]);
  }

  if (cubeCount + meshCount === 0) {
    // Clean up any loaded textures/materials before throwing
    const disposedTextures = new Set();
    for (const mat of textureMaterials) {
      if (mat?.map && !disposedTextures.has(mat.map)) {
        disposedTextures.add(mat.map);
        mat.map.dispose();
      }
      mat?.dispose();
    }
    for (const mat of meshFlatMaterials) {
      mat?.dispose();
    }
    sharedFallbackMat?.dispose();
    sharedFallbackFlatMat?.dispose();
    throw new Error('File .bbmodel tidak memiliki elemen cube atau mesh yang valid.');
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
  const usedTextures = new Set();
  for (const m of usedMaterials) {
    if (m?.map) usedTextures.add(m.map);
  }
  const disposedTextures = new Set();
  for (const mat of textureMaterials) {
    if (mat && !usedMaterials.has(mat)) {
      if (mat.map && !usedTextures.has(mat.map) && !disposedTextures.has(mat.map)) {
        disposedTextures.add(mat.map);
        mat.map.dispose();
      }
      mat.dispose();
    }
  }
  for (const mat of meshFlatMaterials) {
    if (mat && !usedMaterials.has(mat)) {
      mat.dispose();
    }
  }
  if (sharedFallbackMat && !usedMaterials.has(sharedFallbackMat)) {
    sharedFallbackMat.dispose();
  }
  if (sharedFallbackFlatMat && !usedMaterials.has(sharedFallbackFlatMat)) {
    sharedFallbackFlatMat.dispose();
  }

  return {
    scene: rootGroup,
    warnings,
    stats: {
      cubes: cubeCount,
      meshes: meshCount,
      skippedMeshes: 0,
      loadedTextures,
      missingTextures: failedTextures + missingTexRefs.size,
    },
  };
}
