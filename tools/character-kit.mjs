// Shared pieces of the character builders: a skeleton on VRM humanoid bones, skinning, tubes swept
// along paths, an outline as an inverted hull, a face whose morph targets are the expressions, and the
// VRM 1.0 export. build-character.mjs builds Cora and Professor Sage with it.
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';

// GLTFExporter reads its Blobs with FileReader, which Node does not have.
globalThis.FileReader ??= class {
  readAsArrayBuffer(blob) { blob.arrayBuffer().then((r) => { this.result = r; this.onloadend?.(); this.onload?.({ target: this }); }); }
  readAsDataURL(blob) { blob.arrayBuffer().then((r) => { this.result = `data:${blob.type};base64,${Buffer.from(r).toString('base64')}`; this.onloadend?.(); this.onload?.({ target: this }); }); }
};

export const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export const EXPRESSIONS = ['blink', 'blinkLeft', 'aa', 'ih', 'ou', 'ee', 'oh', 'happy', 'surprised', 'sad', 'relaxed', 'angry', 'lookLeft', 'lookRight', 'lookUp', 'lookDown'];

/** A fresh character: its bones, meshes and face parts, and the helpers bound to them. */
export function createKit(C) {
  const B = {};
  const root = new THREE.Bone(); root.name = 'Root'; root.userData.world = new THREE.Vector3();
  function bone(name, parent, x, y, z) {
    const b = new THREE.Bone();
    b.name = name;
    const pw = parent ? parent.userData.world : new THREE.Vector3();
    b.position.set(x - pw.x, y - pw.y, z - pw.z);
    b.userData.world = new THREE.Vector3(x, y, z);
    (parent || root).add(b);
    B[name] = b;
    return b;
  }
  let boneList = null;
  const idx = (n) => { if (!boneList) boneList = Object.values(B); const i = boneList.indexOf(B[n]); if (i < 0) throw new Error(`No bone ${n}`); return i; };
  const faceParts = [];
  const white = 0xffffff;
  const flat = (color, name, extra = {}) => new THREE.MeshBasicMaterial({ color, name, ...extra });

  /** Skin a geometry: weightsAt(position) returns [[boneName, weight], ...] (up to four). */
  function skin(geometry, weightsAt) {
    const pos = geometry.attributes.position;
    const si = new Uint16Array(pos.count * 4);
    const sw = new Float32Array(pos.count * 4);
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const w = weightsAt(v).slice(0, 4);
      const total = w.reduce((a, [, x]) => a + x, 0) || 1;
      w.forEach(([n, x], k) => { si[i * 4 + k] = idx(n); sw[i * 4 + k] = x / total; });
    }
    geometry.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
    geometry.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    return geometry;
  }

  const meshes = [];
  function add(name, geometry, material, weightsAt) {
    if (weightsAt) skin(geometry, weightsAt);   // null: the geometry is skinned already (merged parts)
    const m = new THREE.SkinnedMesh(geometry, material);
    m.name = name;
    meshes.push(m);
    return m;
  }
  const rigid = (n) => () => [[n, 1]];

  // The white outline round the logo, as an inverted hull: the same shape pushed out along its normals
  // and turned inside out (winding reversed), so only its far side draws, as a rim behind the edge. It
  // reads as the logo's white border on any background, needs no shader, and survives glTF as-is.
  // Normals are averaged by position first, or the seams of a lathe would open as cracks in the rim.
  function outline(name, geometry, weightsAt, thickness = 0.011, color = C.outline) {
    const g = geometry.clone();
    g.deleteAttribute('normal');
    g.computeVertexNormals();
    const pos = g.attributes.position; const nor = g.attributes.normal;
    const key = (i) => `${pos.getX(i).toFixed(4)},${pos.getY(i).toFixed(4)},${pos.getZ(i).toFixed(4)}`;
    const sum = new Map();
    for (let i = 0; i < pos.count; i++) {
      const k = key(i); const n = sum.get(k) || new THREE.Vector3();
      n.x += nor.getX(i); n.y += nor.getY(i); n.z += nor.getZ(i); sum.set(k, n);
    }
    const keys = Array.from({ length: pos.count }, (_, i) => key(i));
    for (let i = 0; i < pos.count; i++) {
      const n = sum.get(keys[i]).clone().normalize();
      pos.setXYZ(i, pos.getX(i) + n.x * thickness, pos.getY(i) + n.y * thickness, pos.getZ(i) + n.z * thickness);
    }
    const index = g.index.array;
    for (let i = 0; i < index.length; i += 3) { const t = index[i + 1]; index[i + 1] = index[i + 2]; index[i + 2] = t; }
    g.computeVertexNormals();
    return add(name, g, flat(color, 'Outline'), weightsAt);
  }


  // A disk on the face, in rings round its centre; `shape(u, v)` maps the unit disk (u, v) to a point on
  // the face. Rings, not a single fan: a fan's long triangles cut straight across a shape that bends (the
  // smile's raised corners), folding over and leaving holes the drop shows through.
  function disk(color, segs, shapeBase, shapes, rings = 6) {
    const verts = [[0, 0]];
    for (let r = 1; r <= rings; r++) {
      const k = r / rings;
      for (let i = 0; i < segs; i++) { const a = (i / segs) * Math.PI * 2; verts.push([k * Math.cos(a), k * Math.sin(a)]); }
    }
    const at = (r, i) => (r === 0 ? 0 : 1 + (r - 1) * segs + (i % segs));
    const tris = [];
    for (let i = 0; i < segs; i++) tris.push(0, at(1, i), at(1, i + 1));
    for (let r = 1; r < rings; r++) {
      for (let i = 0; i < segs; i++) tris.push(at(r, i), at(r + 1, i), at(r + 1, i + 1), at(r, i), at(r + 1, i + 1), at(r, i + 1));
    }
    faceParts.push({
      color,
      verts: verts.map(([u, v]) => shapeBase(u, v)),
      tris,
      shapes: Object.fromEntries(Object.entries(shapes).map(([k, f]) => [k, verts.map(([u, v]) => f(u, v))])),
    });
  }


  /** Radii along a tube from keys [[s, ru, rw], ...], s from 0 to 1, eased between the keys. */
  const profile = (keys) => (s) => {
    let i = 0;
    while (i < keys.length - 2 && s > keys[i + 1][0]) i++;
    const [s0, a0, b0] = keys[i]; const [s1, a1, b1] = keys[i + 1];
    const k = smooth(s0, s1, s);
    return [a0 + (a1 - a0) * k, b0 + (b1 - b0) * k];
  };

  /**
   * A tube through `points`. radius(s) gives its half-width along `ref` (ru) and across (rw). The ends
   * close as round caps as long as the radius there (`caps` scales them; under 1 is blunter). Rows bunch
   * at the ends, where the caps curve. clampY flattens anything below it (a sole).
   */
  function sweep(points, radius, { ref = [0, 0, 1], rows = 40, cols = 20, caps = [1, 1], clampY = null } = {}) {
    const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), false, 'centripetal');
    const L = curve.getLength();
    const r0 = radius(0); const r1 = radius(1);
    const capA = Math.min(0.45, (caps[0] * (r0[0] + r0[1])) / 2 / L);
    const capB = Math.min(0.45, (caps[1] * (r1[0] + r1[1])) / 2 / L);
    const refV = new THREE.Vector3(...ref);
    const pos = []; const index = [];
    for (let r = 0; r <= rows; r++) {
      const s = 0.5 - 0.5 * Math.cos((Math.PI * r) / rows);
      const c = curve.getPointAt(s);
      const t = curve.getTangentAt(s).normalize();
      const u = refV.clone().addScaledVector(t, -refV.dot(t)).normalize();
      const w = new THREE.Vector3().crossVectors(t, u);
      let k = 1;
      if (s < capA) k = Math.sqrt(Math.max(0, 1 - ((capA - s) / capA) ** 2));
      else if (s > 1 - capB) k = Math.sqrt(Math.max(0, 1 - ((s - 1 + capB) / capB) ** 2));
      const [ru, rw] = radius(s);
      for (let q = 0; q <= cols; q++) {
        const th = (q / cols) * Math.PI * 2;
        const p = c.clone().addScaledVector(u, Math.cos(th) * ru * k).addScaledVector(w, Math.sin(th) * rw * k);
        if (clampY !== null && p.y < clampY) p.y = clampY;
        pos.push(p.x, p.y, p.z);
      }
    }
    for (let r = 0; r < rows; r++) {
      for (let q = 0; q < cols; q++) {
        const a = r * (cols + 1) + q; const b = a + cols + 1;
        index.push(a, a + 1, b, b, a + 1, b + 1);
      }
    }
    // Which way the triangles wind depends on the path's direction; turn them to face outwards.
    const mid = Math.floor(rows / 2) * (cols + 1);
    const P = (i) => new THREE.Vector3(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
    const n = P(mid + 1).sub(P(mid)).cross(P(mid + cols + 1).sub(P(mid)));
    const sMid = 0.5 - 0.5 * Math.cos((Math.PI * Math.floor(rows / 2)) / rows);
    if (n.dot(P(mid).sub(curve.getPointAt(sMid))) < 0) {
      for (let i = 0; i < index.length; i += 3) { const x = index[i + 1]; index[i + 1] = index[i + 2]; index[i + 2] = x; }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(index);
    g.computeVertexNormals();
    return g;
  }

  /**
   * Weights along a chain of bones, joints [[bone, [x, y, z]], ..., [null, end]]: each point goes with
   * the bone of the nearest segment, and within `blend` metres of a joint the two bones share it, so a
   * bend folds smoothly instead of creasing.
   */
  function chain(joints, blend = 0.02) {
    const P = joints.map(([, p]) => new THREE.Vector3(...p));
    return (v) => {
      let best = 0; let bt = 0; let bd = Infinity;
      for (let i = 0; i < P.length - 1; i++) {
        const ab = P[i + 1].clone().sub(P[i]);
        const t = Math.min(1, Math.max(0, v.clone().sub(P[i]).dot(ab) / ab.lengthSq()));
        const d = v.distanceTo(P[i].clone().addScaledVector(ab, t));
        if (d < bd) { bd = d; best = i; bt = t; }
      }
      const len = P[best + 1].distanceTo(P[best]);
      const name = joints[best][0];
      const prev = best > 0 ? joints[best - 1][0] : null;
      const next = joints[best + 1][0];
      if (prev && bt * len < blend) { const k = 0.5 + 0.5 * smooth(0, blend, bt * len); return [[name, k], [prev, 1 - k]]; }
      if (next && (1 - bt) * len < blend) { const k = 0.5 + 0.5 * smooth(0, blend, (1 - bt) * len); return [[name, k], [next, 1 - k]]; }
      return [[name, 1]];
    };
  }

  /** The face parts in one mesh, with a morph target for each expression. */
  function face(weightsAt) {
    const pos = []; const col = []; const index = [];
    const morph = Object.fromEntries(EXPRESSIONS.map((k) => [k, []]));
    let off = 0;
    for (const part of faceParts) {
      const c = new THREE.Color(part.color);
      for (let i = 0; i < part.verts.length; i++) {
        const p = part.verts[i];
        pos.push(p.x, p.y, p.z);
        col.push(c.r, c.g, c.b);
        for (const k of EXPRESSIONS) {
          const q = part.shapes[k] ? part.shapes[k][i] : p;
          morph[k].push(q.x, q.y, q.z);
        }
      }
      index.push(...part.tris.map((t) => t + off));
      off += part.verts.length;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(index);
    g.computeVertexNormals();
    g.morphAttributes.position = EXPRESSIONS.map((k) => {
      const a = new THREE.Float32BufferAttribute(morph[k], 3); a.name = k; return a;
    });
    const m = add('Face', g, flat(0xffffff, 'Face', { vertexColors: true, side: THREE.DoubleSide }), weightsAt);
    m.morphTargetDictionary = Object.fromEntries(EXPRESSIONS.map((k, i) => [k, i]));
    m.morphTargetInfluences = EXPRESSIONS.map(() => 0);
    return m;
  }

  /**
   * Writes the VRM 1.0 file: the scene as glTF, then VRMC_vrm (meta, humanoid bones, expressions) and
   * VRMC_springBone written into its JSON chunk. human: the humanoid bone names; springs: [{name,
   * joints: [bone names], stiffness, gravityPower, dragForce, hitRadius}].
   */
  async function writeVrm(out, { human, springs = [], meta, faceCenter }) {
    const skeleton = new THREE.Skeleton(Object.values(B));
    const scene = new THREE.Scene();
    const armature = new THREE.Group();
    armature.name = 'Armature';
    armature.userData.faceCenter = faceCenter;
    armature.add(root);
    for (const m of meshes) { m.bind(skeleton, new THREE.Matrix4()); armature.add(m); }
    scene.add(armature);
    scene.updateMatrixWorld(true);
    for (const m of meshes) m.bind(skeleton);
    const glb = await new GLTFExporter().parseAsync(scene, { binary: true, onlyVisible: false });
    const buf = Buffer.from(glb);
    const jsonLen = buf.readUInt32LE(12);
    const json = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'));
    const bin = buf.subarray(20 + jsonLen);
    const nodeIndex = (name) => json.nodes.findIndex((n) => n.name === name);
    const faceNode = nodeIndex('Face');
    const faceMesh = json.meshes[json.nodes[faceNode].mesh];
    faceMesh.extras = { ...(faceMesh.extras || {}), targetNames: EXPRESSIONS };
    const bind = (k) => ({ morphTargetBinds: [{ node: faceNode, index: EXPRESSIONS.indexOf(k), weight: 1 }], isBinary: false });
    json.extensionsUsed = [...new Set([...(json.extensionsUsed || []), 'VRMC_vrm', 'VRMC_springBone'])];
    json.extensions = {
      ...(json.extensions || {}),
      VRMC_vrm: {
        specVersion: '1.0',
        meta: {
          version: '1.0',
          licenseUrl: 'https://vrm.dev/licenses/1.0/',
          avatarPermission: 'everyone',
          allowExcessivelyViolentUsage: false,
          allowExcessivelySexualUsage: false,
          commercialUsage: 'corporation',
          allowPoliticalOrReligiousUsage: false,
          allowAntisocialOrHateUsage: false,
          creditNotation: 'unnecessary',
          allowRedistribution: true,
          modification: 'allowModificationRedistribution',
          otherLicenseUrl: 'https://www.gnu.org/licenses/old-licenses/gpl-2.0.html',
          ...meta,
        },
        humanoid: { humanBones: Object.fromEntries(human.map((n) => [n, { node: nodeIndex(n) }])) },
        expressions: { preset: Object.fromEntries(EXPRESSIONS.map((k) => [k, bind(k)])) },
      },
      VRMC_springBone: {
        specVersion: '1.0',
        springs: springs.map((sp) => ({
          name: sp.name,
          joints: sp.joints.map((n) => ({ node: nodeIndex(n), hitRadius: sp.hitRadius ?? 0.02, stiffness: sp.stiffness ?? 1.5, gravityPower: sp.gravityPower ?? 0.3, gravityDir: [0, -1, 0], dragForce: sp.dragForce ?? 0.4 })),
        })),
      },
    };
    let jsonBuf = Buffer.from(JSON.stringify(json), 'utf8');
    const pad = (4 - (jsonBuf.length % 4)) % 4;
    jsonBuf = Buffer.concat([jsonBuf, Buffer.alloc(pad, 0x20)]);
    const header = Buffer.alloc(12);
    header.writeUInt32LE(0x46546c67, 0); header.writeUInt32LE(2, 4);
    header.writeUInt32LE(12 + 8 + jsonBuf.length + bin.length, 8);
    const jsonHead = Buffer.alloc(8);
    jsonHead.writeUInt32LE(jsonBuf.length, 0); jsonHead.writeUInt32LE(0x4e4f534a, 4);
    const fs = await import('node:fs'); const path = await import('node:path');
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, Buffer.concat([header, jsonHead, jsonBuf, bin]));
    return fs.statSync(out).size;
  }

  /** A flat patch on a surface (a collar, a shirt front), as its own mesh: disk() without morphs. */
  function patch(name, color, segs, shape, weightsAt, rings = 4) {
    disk(color, segs, shape, {}, rings);
    const part = faceParts.pop();
    const pos = []; part.verts.forEach((p) => pos.push(p.x, p.y, p.z));
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(part.tris);
    g.computeVertexNormals();
    return add(name, g, flat(color, name, { side: THREE.DoubleSide }), weightsAt);
  }

  return { B, root, bone, meshes, faceParts, skin, add, rigid, outline, disk, patch, profile, sweep, chain, flat, face, writeVrm };
}
