// Builds models/druplicon.vrm: Druplicon, the Drupal drop, as the avatar that comes with the Avatar module. Built from
// shapes in code after the Drupal 8 redesign notes (drupal.org/node/2057767): a blue drop whose tip
// sweeps up and to one side ("speed"), white infinity eyes made of two drops meeting in the middle, a
// small nose and a happy smile, flat colour with no lighting, a white outline for separation, and the
// features close together so it reads young and friendly. The logo has no limbs; this one has arms and
// legs shaped like a person's (shoulders, elbows, wrists, hips, knees, calves and ankles), hands with a
// thumb and four fingers of three joints each, and feet with five toes, all on VRM humanoid bones so the
// page can bend every finger.
//
// Druplicon is licensed under the GPL (drupal.org/druplicon); Drupal is a registered trademark of
// Dries Buytaert. This model is not an official Drupal asset.
//
// The output is a VRM 1.0 file: a three.js scene exported as glTF, with the VRMC_vrm extension
// (meta, humanoid bones, expressions) written into the JSON chunk afterwards.
//
//   npm install && npm run build:druplicon
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// GLTFExporter reads its Blobs with FileReader, which Node does not have.
globalThis.FileReader ??= class {
  readAsArrayBuffer(blob) { blob.arrayBuffer().then((r) => { this.result = r; this.onloadend?.(); this.onload?.({ target: this }); }); }
  readAsDataURL(blob) { blob.arrayBuffer().then((r) => { this.result = `data:${blob.type};base64,${Buffer.from(r).toString('base64')}`; this.onloadend?.(); this.onload?.({ target: this }); }); }
};

const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'models', 'druplicon.vrm');

const C = {
  // A lighter, friendlier sky blue, after the inflatable Druplicon at DrupalCon 2015
  // (dri.es/album/miscellaneous-2015/druplicon-and-dries), rather than the logo's deep Drupal blue.
  drop: 0x34ade2,
  meridian: 0x9bd9f4,   // the faint lighter curves on the drop
  dropDeep: 0x2696cf,   // the arms and hands, a shade deeper so they read apart from the drop
  glove: 0xf6f8fb,      // white cartoon gloves and shoes, as on the Drupal bobblehead toy
  seam: 0xa9c4dc,       // their outline: white on white would vanish
  white: 0xffffff,      // eyes, nose, smile and the outline
  pupil: 0x063f6b,      // the pupils, a deep Drupal blue
  mouth: 0x08243f,      // inside the mouth when it opens, so speech reads at a distance
};
// The body keeps a little light so it still reads as round in 3D, close to flat colour ("no lighting
// or skeuomorphic modelling", as the redesign asks). The page's studio light is bright and warm, so
// the lit colour is set darker and only a little glow is added: measured on the page, the middle of
// the drop then renders as Drupal blue (#0678be) instead of a pale sky blue.
const mat = (color, name) => new THREE.MeshStandardMaterial({ color: new THREE.Color(color).multiplyScalar(0.78), emissive: color, emissiveIntensity: 0.15, roughness: 1, metalness: 0, name });
// Truly flat (glTF KHR_materials_unlit): the face and the outline, exactly their colour from any side.
const flat = (color, name, extra = {}) => new THREE.MeshBasicMaterial({ color, name, ...extra });

// ---- Skeleton (T-pose, every rotation identity, as VRM requires) ------------------------------
// About 1.3 m from the feet to the tip of the drop: slim legs a little shorter than the drop is tall,
// as the costume stands.

const B = {};
function bone(name, parent, x, y, z) {
  const b = new THREE.Bone();
  b.name = name;
  const pw = parent ? parent.userData.world : new THREE.Vector3();
  b.position.set(x - pw.x, y - pw.y, z - pw.z);
  b.userData.world = new THREE.Vector3(x, y, z);
  if (parent) parent.add(b);
  B[name] = b;
  return b;
}
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// The drop: a round bulb of radius R centred at DROP, tapering into the tip above.
const LIFT = 0.15;   // the drop stands on short sturdy legs, as the bobblehead does
const DROP = new THREE.Vector3(0, 0.56 + LIFT, 0);
const R = 0.3;
const BX = 1.05;   // the bulb a little wider than tall: the logo is a plump drop, not a ball with a spike
const DZ = 0.9;    // and a little flatter front to back, as a logo made solid would be
const BY = 0.97;   // the bottom of the bulb very slightly flattened, so it sits rather than balances
// The tip, in R: how high it rises above the centre, how far it sweeps sideways, and the curl at its
// end (more sideways, a little less up). Negative sideways: in this app the character's +X is on the
// VIEWER'S LEFT, and the logo's tip sweeps to the viewer's right.
// Straight up from the centre, as the inflatable stands, rather than the logo's sideways sweep.
const TIP = { rise: 1.62, bend: -0.03, curl: -0.015, droop: 0.02 };
// How the drop narrows from the bulb to the tip: flat at the bulb (so the join is smooth), then a
// clean concave taper to a fine point.
const TAPER = 1.45;
const ringAt = (s) => R * Math.pow(1 - s, TAPER) * (1 + TAPER * s);
const tipCentre = (s) => new THREE.Vector3(
  R * (TIP.bend * Math.pow(s, 2.2) + TIP.curl * Math.pow(smooth(0.55, 1, s), 2)),
  DROP.y + R * (TIP.rise * s - TIP.droop * Math.pow(smooth(0.7, 1, s), 2)),
  0,
);

// The limbs, in the character's left half (+X); the right mirrors them. SH is the height of the arms.
// Soft cartoon limbs, friendly rather than realistic, after the Drupal bobblehead toy
// (youtube.com/watch?v=ubA5ioet_S8): slim blue arms, white cartoon gloves with a thumb and three fingers,
// sturdy blue legs and big round white shoes.
const SH = DROP.y - 0.08;
const ARM = { shoulder: 0.27, elbow: 0.39, wrist: 0.5 };
// The hand, laid out at a wrist at x 0.56 and scaled up by HS round the real wrist: a cartoon's hands
// are big and soft, so they read from across a room.
const HS = 1.5;
const H = (x) => ARM.wrist + (x - 0.56) * HS;
const KNUCKLES = H(0.622);
// Three plump fingers along the arm (palm down in the T-pose, so they sit front to back), each with
// its base, its sideways fan, its three bone lengths and its thickness. The index is by the thumb.
const FINGER = {
  Index: { x: 0.62, z: 0.017, spread: 0.1, len: [0.019, 0.013, 0.012], r: 0.0118 },
  Middle: { x: 0.623, z: 0, spread: 0, len: [0.021, 0.014, 0.013], r: 0.0122 },
  Ring: { x: 0.619, z: -0.017, spread: -0.1, len: [0.018, 0.012, 0.011], r: 0.0115 },
};
// The thumb starts low in the palm by the wrist and points forward and a little down.
const THUMB = { at: [0.566, -0.003, 0.012], dir: [0.6, -0.2, 0.8], len: [0.022, 0.017, 0.014], r: 0.0128 };
const LIFT_LEG = { x: 0.085, hip: 0.45, knee: 0.27, ankle: 0.1, toes: [0.03, 0.1] };
const LEG = LIFT_LEG;
/** A finger's (or the thumb's) direction and joints on side s: base, two knuckles and the tip. */
function digit(s, at, dir, len) {
  const d = new THREE.Vector3(s * dir[0], dir[1], dir[2]).normalize();
  const j = [new THREE.Vector3(s * at[0], at[1], at[2])];
  for (const l of len) j.push(j[j.length - 1].clone().addScaledVector(d, l));
  return { d, j };
}
const fingerAt = (s, F) => digit(s, [H(F.x), SH, F.z * HS], [1, 0, F.spread], F.len.map((l) => l * HS));
const thumbAt = (s) => digit(s, [H(THUMB.at[0]), SH + THUMB.at[1] * HS, THUMB.at[2] * HS], THUMB.dir, THUMB.len.map((l) => l * HS));

const root = new THREE.Bone(); root.name = 'Root'; root.userData.world = new THREE.Vector3();
bone('hips', root, 0, 0.3 + LIFT, 0);
bone('spine', B.hips, 0, 0.38 + LIFT, 0);
bone('chest', B.spine, 0, 0.46 + LIFT, 0);
bone('neck', B.chest, 0, 0.52 + LIFT, 0);
bone('head', B.neck, 0, DROP.y, 0);
for (const [side, s] of [['left', 1], ['right', -1]]) {
  bone(`${side}UpperArm`, B.chest, s * ARM.shoulder, SH, 0);
  bone(`${side}LowerArm`, B[`${side}UpperArm`], s * ARM.elbow, SH, 0);
  bone(`${side}Hand`, B[`${side}LowerArm`], s * ARM.wrist, SH, 0);
  for (const [f, F] of Object.entries(FINGER)) {
    const { j } = fingerAt(s, F);
    bone(`${side}${f}Proximal`, B[`${side}Hand`], ...j[0].toArray());
    bone(`${side}${f}Intermediate`, B[`${side}${f}Proximal`], ...j[1].toArray());
    bone(`${side}${f}Distal`, B[`${side}${f}Intermediate`], ...j[2].toArray());
  }
  const { j: t } = thumbAt(s);
  bone(`${side}ThumbMetacarpal`, B[`${side}Hand`], ...t[0].toArray());
  bone(`${side}ThumbProximal`, B[`${side}ThumbMetacarpal`], ...t[1].toArray());
  bone(`${side}ThumbDistal`, B[`${side}ThumbProximal`], ...t[2].toArray());
  bone(`${side}UpperLeg`, B.hips, s * LEG.x, LEG.hip, 0);
  bone(`${side}LowerLeg`, B[`${side}UpperLeg`], s * LEG.x, LEG.knee, 0);
  bone(`${side}Foot`, B[`${side}LowerLeg`], s * LEG.x, LEG.ankle, 0);
  bone(`${side}Toes`, B[`${side}Foot`], s * LEG.x, LEG.toes[0], LEG.toes[1]);
}
// The humanoid bones end here; the rest are spring joints along the tip, so it sways as it moves.
const HUMAN = Object.keys(B);
bone('tip0', B.head, ...tipCentre(0.55).toArray());
bone('tip1', B.tip0, ...tipCentre(0.85).toArray());

const boneList = Object.values(B);
const skeleton = new THREE.Skeleton(boneList);
const idx = (n) => boneList.indexOf(B[n]);

// ---- Skinning helpers -------------------------------------------------------------------------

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
function outline(name, geometry, weightsAt, thickness = 0.011, color = C.white) {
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
  return add(name, g, flat(color, color === C.white ? 'Outline' : 'Seam'), weightsAt);
}

// ---- The drop ---------------------------------------------------------------------------------
// v from the bottom (0) to the tip (1), theta round it. The lower half is the bulb; above the
// equator the ring narrows to nothing as the centre line rises and sweeps sideways into the tip. Each
// ring of the tip stands square to the centre line, so the curl stays round instead of shearing flat.
function lathe(rows, cols, ringScale = 1) {
  const pos = []; const index = [];
  for (let r = 0; r <= rows; r++) {
    const v = r / rows;
    let centre; let ring; let side = new THREE.Vector3(1, 0, 0);
    if (v <= 0.5) {
      const phi = v * Math.PI;                         // 0 at the bottom, pi/2 at the equator
      centre = new THREE.Vector3(0, DROP.y - Math.cos(phi) * R * BY, 0);
      ring = Math.sin(phi) * R;
    } else {
      const s = (v - 0.5) / 0.5;                       // 0 at the equator, 1 at the tip
      centre = tipCentre(s);
      ring = ringAt(s);
      const t = tipCentre(Math.min(1, s + 0.002)).sub(tipCentre(Math.max(0, s - 0.002))).normalize();
      side = new THREE.Vector3(t.y, -t.x, 0).normalize();
    }
    ring *= ringScale;
    for (let c = 0; c <= cols; c++) {
      const theta = (c / cols) * Math.PI * 2;
      const a = Math.sin(theta) * ring * BX; const d = Math.cos(theta) * ring * DZ;
      pos.push(centre.x + side.x * a, centre.y + side.y * a, centre.z + d);
    }
  }
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const a = r * (cols + 1) + c; const b = a + cols + 1;
      index.push(a, a + 1, b, b, a + 1, b + 1);   // counter-clockwise from outside: the surface faces out
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}
const tipY0 = tipCentre(0.45).y; const tipY1 = tipCentre(0.75).y;
const dropWeights = (p) => {
  // The bottom of the drop goes with the hips, the middle with the chest, the top with the head,
  // and the tip with its spring joints.
  if (p.y < DROP.y - 0.12) return [['hips', 1 - smooth(DROP.y - 0.3, DROP.y - 0.12, p.y)], ['chest', smooth(DROP.y - 0.3, DROP.y - 0.12, p.y)]];
  if (p.y < tipY0) return [['chest', 1 - smooth(DROP.y - 0.12, DROP.y, p.y)], ['head', smooth(DROP.y - 0.12, DROP.y, p.y)]];
  const w = smooth(tipY0, tipY1, p.y);
  return [['head', 1 - w], ['tip0', w * (1 - smooth(tipY1, tipY1 + 0.08, p.y))], ['tip1', w * smooth(tipY1, tipY1 + 0.08, p.y)]];
};
{
  const g = lathe(88, 72);
  add('Drop', g, mat(C.drop, 'Drop'), dropWeights);
  outline('DropOutline', g, dropWeights, 0.012);
}

// The front of the drop at (x, y), pushed just proud of the surface. Below the equator it is the bulb;
// above, the ring of the taper at that height (the face only reaches a little way up it).
function onFace(x, y, lift = 0.004) {
  let ring;
  if (y <= DROP.y) { const dy = (y - DROP.y) / BY; ring = Math.sqrt(Math.max(0, R * R - dy * dy)); } else ring = ringAt(Math.min(1, (y - DROP.y) / (R * TIP.rise)));
  const u = x / BX;
  const z = DROP.z + Math.sqrt(Math.max(0, ring * ring - u * u)) * DZ + lift;
  return new THREE.Vector3(x, y, z);
}

// The faint lighter meridians of the logo: two thin crescents on the drop's upper half, following its
// curve towards the tip. Painted just proud of the surface, on the tip's side, where the logo has its light.
{
  const pos = []; const index = [];
  const segs = 40;
  for (const [x0, w0] of [[-0.14, 0.016], [-0.21, 0.012]]) {
    const base = pos.length / 3;
    for (let i = 0; i <= segs; i++) {
      const s = i / segs;                              // 0 low on the bulb, 1 up towards the tip
      const y = DROP.y - 0.03 + s * R * 0.95;
      const ring = y <= DROP.y ? R : ringAt((y - DROP.y) / (R * TIP.rise));
      const c = tipCentre(Math.max(0, (y - DROP.y) / (R * TIP.rise))).x;
      const along = c + (x0 / R) * ring * BX * (1 - 0.15 * s);   // keeps its place across the narrowing drop
      const w = w0 * Math.sin(Math.PI * Math.min(1, s * 1.15));   // thin at both ends
      for (const dx of [-w, w]) {
        const px = along + dx;
        const u = (px - c) / BX;
        const z = Math.sqrt(Math.max(0, ring * ring - u * u)) * DZ + 0.003;
        pos.push(px, y, z);
      }
    }
    for (let i = 0; i < segs; i++) { const a = base + i * 2; index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  add('Meridians', g, flat(C.meridian, 'Meridian', { side: THREE.DoubleSide }), dropWeights);
}

// ---- The face: eyes, nose and smile in one mesh, so its morph targets are the expressions -------
const faceParts = [];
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

// The infinity eyes: two teardrops whose points meet in the middle of the face, together an infinity
// sign, each tilted so its round outer end sits a little higher, as in the logo. For the eye on side
// s, angle t = 0 is the point (at the centre line) and t = pi the round outer end.
const EY = DROP.y + 0.012;
const EYE = { w: 0.08, h: 0.074, tilt: 0.14 };
// The whole infinity sign leans a little, rising towards the side the tip sweeps to, as in the logo.
const LEAN = -0.05;
// Where an eye point lands on the face, from its place along the eye (a) and across it (b).
const eyePoint = (s, a, b, tilt, dx, dy, lift) => {
  const x0 = s * (a * Math.cos(tilt) - b * Math.sin(tilt) - 0.003);   // the two points just overlap
  const y0 = a * Math.sin(tilt) + b * Math.cos(tilt);
  return onFace(x0 * Math.cos(LEAN) - y0 * Math.sin(LEAN) + dx, EY + dy + x0 * Math.sin(LEAN) + y0 * Math.cos(LEAN), lift);
};
// The pupils: a deep blue oval in each loop of the infinity, a little in from the middle, as in the
// logo. Without them the white loops read as a moustache rather than eyes. The gaze moves the pupils,
// not the whole eye. Closing shapes squash a pupil into the eye's own closed line.
const PUPIL = { a: 0.074, b: -0.006, ra: 0.021, rb: 0.026 };
for (const s of [1, -1]) {
  const eye = ({ w = EYE.w, h = EYE.h, dy = 0, dx = 0, arch = 0, tilt = EYE.tilt } = {}) => (u, v) => {
    const t = Math.atan2(v, u);
    const a = w * (1 - u);                                       // along the eye: 0 at the point, 2w at the round end
    let b = h * v * Math.abs(Math.sin(t / 2));                  // a true teardrop: round end, sharp point
    b += arch * Math.sin((a / (2 * w)) * Math.PI) * 0.022;       // a smiling eye bends up into an arc
    return eyePoint(s, a, b, tilt, dx, dy, 0.006);
  };
  const shut = eye({ h: 0.007, dy: -0.004 });
  disk(C.white, 48, eye(), {
    blink: shut,
    ...(s === 1 ? { blinkLeft: shut } : {}),
    happy: eye({ h: 0.03, dy: 0.004, arch: 1 }),
    surprised: eye({ w: 0.083, h: 0.094, tilt: 0.14 }),
    sad: eye({ h: 0.056, dy: -0.006, tilt: -0.05 }),
    relaxed: eye({ h: 0.036, dy: -0.004 }),
    angry: eye({ h: 0.05, dy: -0.004, tilt: 0.36 }),
    lookLeft: eye({ dx: 0.003 }),
    lookRight: eye({ dx: -0.003 }),
    lookUp: eye({ dy: 0.003 }),
    lookDown: eye({ dy: -0.003 }),
  });
  // sx/sy scale the pupil, ga/gb move it along and across the eye, dx/dy move it on the face.
  const pupil = ({ sx = 1, sy = 1, ga = 0, gb = 0, dx = 0, dy = 0, tilt = EYE.tilt } = {}) => (u, v) =>
    eyePoint(s, PUPIL.a + ga + u * PUPIL.ra * sx, PUPIL.b + gb + v * PUPIL.rb * sy, tilt, dx, dy, 0.0072);
  // Shut: flat on the closed line. The resting smile adds a little of "happy" on top of a blink, so the
  // two together must still come to (almost) nothing, never to a pupil turned inside out.
  const pShut = pupil({ sx: 0.9, sy: 0.05, gb: 0.006, dy: -0.004 });
  disk(C.pupil, 28, pupil(), {
    blink: pShut,
    ...(s === 1 ? { blinkLeft: pShut } : {}),
    happy: pupil({ sx: 0.75, sy: 0.4, gb: 0.022, dy: 0.004 }),
    surprised: pupil({ sx: 0.8, sy: 0.8, gb: 0.004 }),
    sad: pupil({ sy: 0.85, dy: -0.008, tilt: -0.05 }),
    relaxed: pupil({ sy: 0.55, dy: -0.006 }),
    angry: pupil({ sy: 0.8, dy: -0.006, tilt: 0.36 }),
    lookLeft: pupil({ dx: 0.017 }),
    lookRight: pupil({ dx: -0.017 }),
    lookUp: pupil({ dy: 0.014 }),
    lookDown: pupil({ dy: -0.012 }),
  }, 3);
}

// The nose: a small arc just under where the eyes meet, its middle curving up.
{
  const NY = DROP.y - 0.058;
  // A soft arch, wider than it is tall, as on the inflatable.
  const nose = (lift = 0) => (u, v) => onFace(u * 0.036, NY + lift + 0.016 * (1 - u * u) + v * 0.0055 * Math.sqrt(1 - u * u), 0.006);
  disk(C.white, 24, nose(), { surprised: nose(0.004), happy: nose(0.003) });
}

// The smile: the logo's white crescent, pointed at the corners and fullest in the middle. Each vowel
// opens it into its own shape, and a dark mouth appears inside so speech reads from across a room.
const MY = DROP.y - 0.112;
const smile = (w, h, curve, top = 0.3) => (u, v) => {
  const bend = curve * (1 - u * u) * 0.04;                      // corners up
  return onFace(u * w, MY - bend + (v < 0 ? v * h : v * h * top), 0.006);
};
const MOUTH = {
  base: smile(0.122, 0.016, 1.15, 0.7),   // a wide, thin, gentle smile, as on the inflatable
  aa: smile(0.088, 0.085, 0.55, 0.4),
  ih: smile(0.1, 0.042, 0.8, 0.35),
  ou: smile(0.046, 0.055, 0.15, 0.7),
  ee: smile(0.108, 0.036, 0.9, 0.3),
  oh: smile(0.058, 0.07, 0.25, 0.6),
  happy: smile(0.126, 0.028, 1.3, 0.75),
  surprised: smile(0.042, 0.06, 0, 0.8),
  sad: smile(0.07, 0.016, -0.7),
  relaxed: smile(0.112, 0.013, 1.05, 0.7),
  angry: smile(0.05, 0.016, -0.4),
};
disk(C.white, 40, MOUTH.base, Object.fromEntries(Object.entries(MOUTH).filter(([k]) => k !== 'base')));
// Inside the mouth: closed it is a line with no area (invisible); open, it fills the upper part of the
// opening and leaves a white rim below and at the corners.
const inner = (w, h, curve, top = 0.3) => (u, v) => {
  const bend = curve * (1 - 0.64 * u * u) * 0.04;              // the white's bend at the same x, so the dark stays inside it
  return onFace(u * w * 0.8, MY - bend + (v < 0 ? v * h * 0.68 : v * h * top * 0.6) + h * 0.06, 0.0075);
};
const closed = () => onFace(0, MY - 0.03, 0.0075);   // every point in one place: no area at all
disk(C.mouth, 32, closed, {
  aa: inner(0.088, 0.085, 0.55, 0.4),
  ih: inner(0.1, 0.042, 0.8, 0.35),
  ou: inner(0.046, 0.055, 0.15, 0.7),
  ee: inner(0.108, 0.036, 0.9, 0.3),
  oh: inner(0.058, 0.07, 0.25, 0.6),
  surprised: inner(0.042, 0.06, 0, 0.8),
});

const EXPRESSIONS = ['blink', 'blinkLeft', 'aa', 'ih', 'ou', 'ee', 'oh', 'happy', 'surprised', 'sad', 'relaxed', 'angry', 'lookLeft', 'lookRight', 'lookUp', 'lookDown'];
{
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
        const q = part.shapes[k] ? part.shapes[k][i] : p;   // a part an expression does not move stays put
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
  // Skinned like the drop under it, not rigidly to the head: the smile sits low, where the drop bends
  // with the chest and hips, and a face carried by the head alone sank into the body whenever the
  // body turned under it (half the smile vanished in a three-quarter view).
  const face = add('Face', g, flat(0xffffff, 'Face', { vertexColors: true, side: THREE.DoubleSide }), dropWeights);
  face.morphTargetDictionary = Object.fromEntries(EXPRESSIONS.map((k, i) => [k, i]));
  face.morphTargetInfluences = EXPRESSIONS.map(() => 0);
}

// ---- Arms, hands, legs and feet ---------------------------------------------------------------
// Every limb is a tube swept along a path, round or oval, its thickness changing along it the way a
// person's does: full at the shoulder and the thigh, narrow at the elbow, the knee, the wrist and the
// ankle, with a forearm and a calf in between.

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
const skinned = (g, weightsAt) => skin(g, weightsAt);
const limb = mat(C.dropDeep, 'Limb');
const glove = new THREE.MeshStandardMaterial({ color: C.glove, emissive: C.glove, emissiveIntensity: 0.3, roughness: 0.9, metalness: 0, name: 'Glove' });

for (const [side, s] of [['left', 1], ['right', -1]]) {
  const X = (x) => s * x;

  // The arm: soft and chubby, from inside the drop to inside the hand, rounder than a person's.
  const armJoints = [[`${side}UpperArm`, [X(ARM.shoulder), SH, 0]], [`${side}LowerArm`, [X(ARM.elbow), SH, 0]], [`${side}Hand`, [X(ARM.wrist), SH, 0]], [null, [X(ARM.wrist + 0.02), SH, 0]]];
  const armW = chain(armJoints, 0.035);
  const arm = sweep([[X(0.19), SH, 0], [X(ARM.shoulder), SH, 0], [X(ARM.elbow), SH, 0], [X(ARM.wrist), SH, 0], [X(ARM.wrist + 0.02), SH, 0]],
    profile([[0, 0.04, 0.04], [0.3, 0.036, 0.035], [0.6, 0.032, 0.031], [0.9, 0.029, 0.028], [1, 0.029, 0.028]]),
    { rows: 48, cols: 24, caps: [1, 0.6] });
  add(`${side}Arm`, arm, limb, armW);
  outline(`${side}ArmOutline`, arm, armW, 0.007);

  // The hand: a round, puffy palm, three plump fingers with round tips, and a thumb.
  const parts = [skinned(sweep([[X(ARM.wrist - 0.015), SH, 0], [X(KNUCKLES + 0.004), SH, 0]],
    profile([[0, 0.034, 0.03], [0.45, 0.05, 0.034], [0.85, 0.052, 0.03], [1, 0.048, 0.028]]),
    { rows: 28, cols: 28, caps: [0.7, 0.6] }), rigid(`${side}Hand`))];
  for (const [f, F] of Object.entries(FINGER)) {
    const { d, j } = fingerAt(s, F);
    const start = j[0].clone().addScaledVector(d, -0.02);
    const g = sweep([start, ...j].map((v) => v.toArray()),
      profile([[0, F.r * HS * 1.05, F.r * HS], [0.5, F.r * HS, F.r * HS * 0.95], [1, F.r * HS * 0.95, F.r * HS * 0.9]]), { rows: 28, cols: 16, caps: [0.5, 1] });
    parts.push(skinned(g, chain([[`${side}Hand`, start.toArray()], [`${side}${f}Proximal`, j[0].toArray()], [`${side}${f}Intermediate`, j[1].toArray()], [`${side}${f}Distal`, j[2].toArray()], [null, j[3].toArray()]], 0.008)));
  }
  {
    const { d, j } = thumbAt(s);
    const start = j[0].clone().addScaledVector(d, -0.018);
    const g = sweep([start, ...j].map((v) => v.toArray()),
      profile([[0, THUMB.r * HS * 1.15, THUMB.r * HS * 1.15], [0.5, THUMB.r * HS, THUMB.r * HS], [1, THUMB.r * HS * 0.95, THUMB.r * HS * 0.9]]), { ref: [0, 1, 0], rows: 28, cols: 16, caps: [0.6, 1] });
    parts.push(skinned(g, chain([[`${side}Hand`, start.toArray()], [`${side}ThumbMetacarpal`, j[0].toArray()], [`${side}ThumbProximal`, j[1].toArray()], [`${side}ThumbDistal`, j[2].toArray()], [null, j[3].toArray()]], 0.008)));
  }
  const hand = mergeGeometries(parts);
  // The glove's cuff: a short flared ring round the wrist.
  const cuff = sweep([[X(ARM.wrist - 0.03), SH, 0], [X(ARM.wrist + 0.005), SH, 0]],
    profile([[0, 0.034, 0.032], [0.6, 0.045, 0.042], [1, 0.047, 0.044]]), { rows: 12, cols: 28, caps: [0.25, 0.25] });
  const gloveGeo = mergeGeometries([hand, skinned(cuff, chain([[`${side}LowerArm`, [X(ARM.wrist - 0.04), SH, 0]], [`${side}Hand`, [X(ARM.wrist), SH, 0]], [null, [X(ARM.wrist + 0.01), SH, 0]]], 0.015))]);
  add(`${side}Hand`, gloveGeo, glove, null);
  outline(`${side}HandOutline`, gloveGeo, null, 0.005, C.seam);

  // The leg: blue like the body, sturdy and straight, into the top of the shoe.
  const lx = X(LEG.x);
  const top = [lx, LEG.hip + 0.11, 0]; const end = [lx, 0.07, 0];
  const legW = chain([['hips', top], [`${side}UpperLeg`, [lx, LEG.hip, 0]], [`${side}LowerLeg`, [lx, LEG.knee, 0]], [`${side}Foot`, [lx, LEG.ankle, 0]], [null, end]], 0.04);
  const leg = sweep([top, [lx, LEG.hip, 0], [lx, LEG.knee, 0], [lx, LEG.ankle, 0], end],
    profile([[0, 0.062, 0.06], [0.3, 0.056, 0.054], [0.6, 0.049, 0.047], [1, 0.044, 0.042]]),
    { rows: 48, cols: 24, caps: [1, 0.6] });
  add(`${side}Leg`, leg, limb, legW);
  outline(`${side}LegOutline`, leg, legW, 0.006);

  // The shoe: a big round white cartoon shoe, a round heel, a bulb of a toe, flat underneath.
  const footW = chain([[`${side}Foot`, [lx, 0.06, -0.05]], [`${side}Toes`, [lx, LEG.toes[0], LEG.toes[1]]], [null, [lx, 0.04, 0.2]]], 0.035);
  const shoeGeo = sweep([[lx, 0.05, -0.07], [lx, 0.06, 0.0], [X(LEG.x + 0.008), 0.055, 0.1], [X(LEG.x + 0.012), 0.05, 0.19]],
    profile([[0, 0.052, 0.05], [0.3, 0.056, 0.058], [0.65, 0.068, 0.052], [0.85, 0.074, 0.052], [1, 0.07, 0.048]]),
    { ref: [1, 0, 0], rows: 44, cols: 32, caps: [1, 1], clampY: 0.004 });
  add(`${side}Shoe`, shoeGeo, glove, footW);
  outline(`${side}ShoeOutline`, shoeGeo, footW, 0.006, C.seam);
}

// ---- Export -----------------------------------------------------------------------------------

const scene = new THREE.Scene();
const armature = new THREE.Group();
armature.name = 'Armature';
// Where the face is, for the page's close shots: on a drop the face sits low and the tip rises far
// above it, so framing the top half of the model frames the tip. Exported as glTF extras.
armature.userData.faceCenter = DROP.y - 0.03;
armature.add(root);
for (const m of meshes) { m.bind(skeleton, new THREE.Matrix4()); armature.add(m); }
scene.add(armature);
scene.updateMatrixWorld(true);
for (const m of meshes) m.bind(skeleton);

const glb = await new GLTFExporter().parseAsync(scene, { binary: true, onlyVisible: false });
const buf = Buffer.from(glb);

// Split the GLB, add VRMC_vrm and VRMC_springBone to its JSON, and put it back together.
const jsonLen = buf.readUInt32LE(12);
const json = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'));
const bin = buf.subarray(20 + jsonLen);
const nodeIndex = (name) => json.nodes.findIndex((n) => n.name === name);
const humanBones = Object.fromEntries(HUMAN.map((n) => [n, { node: nodeIndex(n) }]));
const springBone = {
  specVersion: '1.0',
  springs: [{
    name: 'Tip',
    // Springy, a little droop: the tip of a drop in motion.
    joints: ['tip0', 'tip1'].map((n) => ({ node: nodeIndex(n), hitRadius: 0.02, stiffness: 2.4, gravityPower: 0.15, gravityDir: [0, -1, 0], dragForce: 0.35 })),
  }],
};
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
      name: 'Druplicon',
      version: '1.0',
      authors: ['Drupal Avatar module contributors'],
      copyrightInformation: 'Druplicon, the Drupal drop, is licensed under the GPL (drupal.org/druplicon). Drupal is a registered trademark of Dries Buytaert.',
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
    },
    humanoid: { humanBones },
    expressions: { preset: Object.fromEntries(EXPRESSIONS.map((k) => [k, bind(k)])) },
  },
  VRMC_springBone: springBone,
};
let jsonBuf = Buffer.from(JSON.stringify(json), 'utf8');
const pad = (4 - (jsonBuf.length % 4)) % 4;
jsonBuf = Buffer.concat([jsonBuf, Buffer.alloc(pad, 0x20)]);
const header = Buffer.alloc(12);
header.writeUInt32LE(0x46546c67, 0); header.writeUInt32LE(2, 4);
header.writeUInt32LE(12 + 8 + jsonBuf.length + bin.length, 8);
const jsonHead = Buffer.alloc(8);
jsonHead.writeUInt32LE(jsonBuf.length, 0); jsonHead.writeUInt32LE(0x4e4f534a, 4);
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, Buffer.concat([header, jsonHead, jsonBuf, bin]));
console.log(`Wrote ${OUT} (${(fs.statSync(OUT).size / 1024).toFixed(0)} KB): ${meshes.length} meshes, ${HUMAN.length} humanoid bones, expressions ${EXPRESSIONS.join(' ')}`);
