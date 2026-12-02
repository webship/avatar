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
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

// GLTFExporter reads its Blobs with FileReader, which Node does not have.
globalThis.FileReader ??= class {
  readAsArrayBuffer(blob) { blob.arrayBuffer().then((r) => { this.result = r; this.onloadend?.(); this.onload?.({ target: this }); }); }
  readAsDataURL(blob) { blob.arrayBuffer().then((r) => { this.result = `data:${blob.type};base64,${Buffer.from(r).toString('base64')}`; this.onloadend?.(); this.onload?.({ target: this }); }); }
};

// The drop friend's versions for the spaces: the colour of its little top, and what it wears.
const FRIENDS = {
  drop_friend: { name: 'Drop friend', body: 0x34ade2, wear: [] },
  drop_family: { name: 'Drop friend at home', body: 0xf4a261, wear: [] },
  drop_school: { name: 'Drop friend at school', body: 0x3b82f6, wear: ['pencil', 'book'] },
  drop_university: { name: 'Professor Drop', body: 0x6d28d9, wear: ['gradcap'], tipRise: 1.3 },
  drop_company: { name: 'Drop friend at work', body: 0x14b8a6, wear: ['bowtie'] },
  drop_organization: { name: 'Drop friend the volunteer', body: 0x22c55e, wear: ['pin'] },
  drop_club: { name: 'Drop friend the coach', body: 0xe11d48, wear: ['sportcap', 'whistle'] },
  drop_clinic: { name: 'Drop friend the nurse', body: 0x14b8a6, wear: ['nursecap'] },
  drop_test: { name: 'Drop friend the inspector', body: 0xc8a26b, wear: ['detective', 'magnifier'] },
};
// The girl drop friend: a pink drop, candy-pink limbs and eyelashes, in each space's outfit too:
// drop_girl and drop_<space>_girl.
// One colour from head to toe: the arms, legs and gloves follow the body; the shoes stay white.
// A soft pink from head to toe by default (#f6dde9): the body,
// arms, legs and gloves, much lighter than the candy-pink hair, with a rose outline and smile so the
// face and the shape still read on a light page. People may change the colours.
const GIRL = { drop: 0xf6dde9, meridian: 0xfbeef4, dropDeep: 0xf6dde9, glove: 0xf6dde9, gloveSeam: 0xe08aa6, outline: 0xe8a6c3, face: 0xe0649a, pupil: 0x4a1f35, blush: 0xff6b93 };
// Lit softly: the full colour, a little of it as glow, a soft matte surface.
const GIRL_LOOK = { colors: GIRL, glow: 0.28, lit: 1, rough: 0.85, tipRise: 0.45 };
// Candy-pink hair, the colour of the girls' drop family, deeper than the drop so the two read apart.
const LONG = { style: 'flowing', color: 0xef76a6, deep: 0xe0649a };
FRIENDS.drop_girl = { name: 'Drop girl', body: 0xef76a6, wear: ['lashes', 'hair'], hair: LONG, ...GIRL_LOOK };
// The pink Druplicon: the Druplicon exactly, only in the girls' colours.
// The Pink Druplicon keeps its pink: the Druplicon's shape, pink from head to toe.
const PINK = { drop: 0xf8bfc8, meridian: 0xfde3e8, dropDeep: 0xf8bfc8, glove: 0xf8bfc8, gloveSeam: 0xe08aa6, pupil: 0x4a1f35, blush: 0xff6b93 };
FRIENDS.drop_pink = { name: 'Pink Druplicon', wear: [], colors: PINK, glow: 0.32 };
// The boy with hair: short hair, the drop's tip a quiff.
FRIENDS.drop_boy_hair = { name: 'Drop boy with hair', wear: ['hair'], hair: { style: 'short', color: 0x3b2a20 } };
for (const [key, v] of Object.entries(FRIENDS)) {
  if (key === 'drop_friend' || key === 'drop_pink' || key.startsWith('drop_girl') || key.startsWith('drop_boy') || key.endsWith('_girl')) continue;
  const wear = [...v.wear, 'lashes', 'hair'];
  FRIENDS[`${key}_girl`] = { ...v, ...GIRL_LOOK, hair: LONG, name: v.name.replace('Drop friend', 'Drop girl').replace('Professor Drop', 'Professor Drop (girl)'), wear, colors: GIRL };
}
// --friend <name>: the drop friend, between the Druplicon and a cartoon friend: the same drop and
// infinity eyes as a big head on a small round body, thin soft arms and legs, rosy cheeks and an
// open smile. Its versions for the spaces are in FRIENDS.
const FRIEND_AT = process.argv.indexOf('--friend');
const FRIEND = FRIEND_AT >= 0 ? (process.argv[FRIEND_AT + 1] || 'drop_friend') : '';
// --list: the drop friends' keywords and names, one a line, for tools/build-friends.mjs and the docs.
if (process.argv.includes('--list')) {
  for (const [key, v] of Object.entries(FRIENDS)) console.log(`${key}\t${v.name}`);
  process.exit(0);
}
if (FRIEND && !FRIENDS[FRIEND]) throw new Error(`No drop friend ${FRIEND}: ${Object.keys(FRIENDS).join(', ')}`);
const VERSION = FRIENDS[FRIEND] || { body: 0, wear: [] };
// --out <dir>: where the model goes; by default this module's models folder. Another module
// (Avatar Space) builds the friends it ships into its own folder.
const OUT_AT = process.argv.indexOf('--out');
const OUT = path.join(OUT_AT >= 0 ? path.resolve(process.argv[OUT_AT + 1]) : path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'models'), `${FRIEND || 'druplicon'}.vrm`);

const C = {
  // A lighter, friendlier sky blue, after the inflatable Druplicon at DrupalCon 2015
  // (dri.es/album/miscellaneous-2015/druplicon-and-dries), rather than the logo's deep Drupal blue.
  drop: 0x34ade2,
  meridian: 0x9bd9f4,   // the faint lighter curves on the drop
  dropDeep: 0x2696cf,   // the arms and hands, a shade deeper so they read apart from the drop
  glove: 0xf6f8fb,      // white cartoon gloves and shoes, as on the Drupal bobblehead toy
  seam: 0xa9c4dc,       // their outline: white on white would vanish
  white: 0xffffff,      // eyes, nose, smile and the outline
  blush: 0xffa6c1,      // its rosy cheeks: a soft warm pink that sits well on the blue
  pupil: 0x063f6b,      // the pupils, a deep Drupal blue
  mouth: 0x08243f,      // inside the mouth when it opens, so speech reads at a distance
};
Object.assign(C, VERSION.colors || {});
// The body keeps a little light so it still reads as round in 3D, close to flat colour ("no lighting
// or skeuomorphic modelling", as the redesign asks). The page's studio light is bright and warm, so
// the lit colour is set darker and only a little glow is added: measured on the page, the middle of
// the drop then renders as Drupal blue (#0678be) instead of a pale sky blue.
const mat = (color, name) => new THREE.MeshStandardMaterial({ color: new THREE.Color(color).multiplyScalar(VERSION.lit || (VERSION.glow ? 0.7 : 0.78)), emissive: color, emissiveIntensity: VERSION.glow || 0.15, roughness: VERSION.rough || 1, metalness: 0, name });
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
const TIP = { rise: VERSION.tipRise || 1.62, bend: -0.03, curl: -0.015, droop: 0.02 };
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
const SPINE = [0.3 + LIFT, 0.38 + LIFT, 0.46 + LIFT, 0.52 + LIFT];
bone('hips', root, 0, SPINE[0], 0);
bone('spine', B.hips, 0, SPINE[1], 0);
bone('chest', B.spine, 0, SPINE[2], 0);
bone('neck', B.chest, 0, SPINE[3], 0);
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
// Flowing hair, built round a ball head (FH centre, FHR radius) and moved onto the drop's bulb.
const FH = new THREE.Vector3(0, 0.74, 0);
const FHR = 0.25;
const FLOW = { gap: Math.PI * 0.36, top: FH.y + 0.02, len: 0.58 };
FLOW.thetaStart = FLOW.gap;
FLOW.thetaLen = Math.PI * 2 - FLOW.gap * 2;
const flowRadius = (t) => FHR * 1.1 + 0.16 * Math.sin(Math.min(1, t * 1.25) * Math.PI * 0.5);
const flowPoint = (t, theta) => new THREE.Vector3(Math.sin(theta) * flowRadius(t), FLOW.top - t * FLOW.len, Math.cos(theta) * flowRadius(t) * 0.92 - 0.045);
const FLOW_CHAINS = 9;
const FLOW_JOINTS = [0.12, 0.42, 0.72, 1.0];
const flowTheta = (k) => FLOW.thetaStart + (k / (FLOW_CHAINS - 1)) * FLOW.thetaLen;
const FLOWK = R / FHR;
const flowMap = (v) => new THREE.Vector3((v.x - FH.x) * FLOWK, (v.y - FH.y) * FLOWK + DROP.y + 0.02, (v.z - FH.z) * FLOWK);
const flowUnmap = (v) => new THREE.Vector3(v.x / FLOWK + FH.x, (v.y - DROP.y - 0.02) / FLOWK + FH.y, v.z / FLOWK + FH.z);
const FLOWING = VERSION.hair && VERSION.hair.style === 'flowing';
if (FLOWING) {
  for (let k = 0; k < FLOW_CHAINS; k++) {
    let parent = B.head;
    FLOW_JOINTS.forEach((t, j) => { const q = flowMap(flowPoint(t, flowTheta(k))); parent = bone(`hair${k}_${j}`, parent, q.x, q.y, q.z); });
  }
}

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
function outline(name, geometry, weightsAt, thickness = 0.011, color = C.outline || C.white) {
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
  return add(name, g, flat(color, color === (C.outline || C.white) ? 'Outline' : 'Seam'), weightsAt);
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
      const y = DROP.y - 0.03 + s * R * Math.min(0.95, TIP.rise * 0.8);   // inside a short tip too
      const ring = y <= DROP.y ? R : ringAt(Math.min(1, (y - DROP.y) / (R * TIP.rise)));
      const c = tipCentre(Math.min(1, Math.max(0, (y - DROP.y) / (R * TIP.rise)))).x;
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
  disk(C.face || C.white, 24, nose(), { surprised: nose(0.004), happy: nose(0.003) });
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
disk(C.face || C.white, 40, MOUTH.base, Object.fromEntries(Object.entries(MOUTH).filter(([k]) => k !== 'base')));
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
// ---- What a drop friend wears ------------------------------------------------------------------
// Hats sit on the drop where it narrows into the tip, at the height where the drop is `r` round, so
// the tip pokes out of the top the way the logo's would. They move with the head.
const wear = new Set(VERSION.wear);
const headW = rigid('head');
// On flowing hair a hat sits on the ball of hair (its centre and radii, measured from the cap of
// hair), not on the drop under it: seat(r) is the height where the head is r wide.
const ON_HAIR = Boolean(VERSION.hair && VERSION.hair.style === 'flowing');
const HAIR_BALL = { y: (FH.y + 0.01 - FH.y) * FLOWK + DROP.y + 0.02, rx: FHR * 1.1 * FLOWK * 1.04, ry: FHR * 1.1 * 1.06 * FLOWK * 1.04 };
const OVER = ON_HAIR ? HAIR_BALL.rx / R : 1;
const seat = (r) => (ON_HAIR ? HAIR_BALL.y + HAIR_BALL.ry * Math.sqrt(Math.max(0, 1 - (r * OVER / HAIR_BALL.rx) ** 2)) : heightAt(r));
/** The height above the bulb where the drop is r wide (along the tip, s from 0 to 1). */
const heightAt = (r) => { let sAt = 0; for (let k = 0; k <= 200; k++) { const sk = k / 200; if (ringAt(sk) * BX >= r) sAt = sk; } return tipCentre(sAt).y; };
const solid = (color, name, glow = 0.2) => new THREE.MeshStandardMaterial({ color: new THREE.Color(color).multiplyScalar(0.85), emissive: color, emissiveIntensity: glow, roughness: 0.9, metalness: 0, name });
const flatGeo = (g) => { if (g.attributes.uv) g.deleteAttribute('uv'); return g.index ? g.toNonIndexed() : g; };
if (wear.has('heart')) {
  // A little pink heart on the tip of the drop, swaying with it.
  const heart = new THREE.Shape();
  heart.moveTo(0, -0.03); heart.bezierCurveTo(-0.055, 0.005, -0.03, 0.05, 0, 0.022); heart.bezierCurveTo(0.03, 0.05, 0.055, 0.005, 0, -0.03);
  const g = new THREE.ExtrudeGeometry(heart, { depth: 0.018, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 3, curveSegments: 16 });
  const at = tipCentre(1);
  g.translate(at.x, at.y + 0.035, -0.009);
  add('Heart', g, solid(0xff5c8a, 'Heart', 0.35), rigid('tip1'));
  outline('HeartOutline', mergeVertices(g.clone()), rigid('tip1'), 0.004, C.white);
}
/** A shell over the drop from the height lowAt(angle) up to the tip, `out` proud of it. */
function shell(lowAt, out = 0.014, rows = 36, cols = 64) {
  const top = tipCentre(1).y + 0.01; const pos = []; const idx = [];
  for (let r = 0; r <= rows; r++) {
    for (let c = 0; c <= cols; c++) {
      const a = (c / cols) * Math.PI * 2; const y0 = lowAt(a); const y = y0 + (top - y0) * Math.pow(r / rows, 0.85);
      let ring;
      if (y <= DROP.y) ring = Math.sqrt(Math.max(0, R * R - ((y - DROP.y) / BY) ** 2));
      else ring = ringAt(Math.min(1, (y - DROP.y) / (R * TIP.rise)));
      const tc = y > DROP.y ? tipCentre(Math.min(1, (y - DROP.y) / (R * TIP.rise))) : new THREE.Vector3(0, y, 0);
      ring = Math.max(0.004, ring + out * (1 - Math.pow(r / rows, 3)));
      pos.push(tc.x + Math.sin(a) * ring * BX, y, Math.cos(a) * ring * DZ);
    }
  }
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const a = r * (cols + 1) + c; const b = a + cols + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
if (wear.has('hair') && FLOWING) {
  const hairColor = VERSION.hair.color; const hairDeep = VERSION.hair.deep || new THREE.Color(hairColor).multiplyScalar(0.92).getHex();
  // Built round the ball head, then moved onto the drop; weighed by where each point was.
  const place = (name, g, material, weightsAt) => {
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) { const q = flowMap(new THREE.Vector3(pos.getX(i), pos.getY(i), pos.getZ(i))); pos.setXYZ(i, q.x, q.y, q.z); }
    g.computeVertexNormals();
    return add(name, g, material, (v) => weightsAt(flowUnmap(v)));
  };
  // Locks: the radius ripples round the head, so the hair reads as locks, not a shell.
  const ripple = (theta, y) => 1 + 0.036 * Math.sin(theta * 13 + y * 9) + 0.014 * Math.sin(theta * 29);
  const hairMat = (color, name) => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.22, roughness: 0.7, side: THREE.DoubleSide, name });
  {
    // The cap of hair over the top: heavy bangs across the forehead, down the sides to the fall.
    const RC = FHR * 1.1; const cols = 160; const rows = 48; const pos = []; const index = [];
    for (let c = 0; c <= cols; c++) {
      const theta = (c / cols) * Math.PI * 2; const a = Math.min(theta, Math.PI * 2 - theta);
      const curtain = Math.pow(smooth(1.25, 1.9, a), 0.9);
      const phiMax = 1.08 + 0.05 * smooth(0, 1.2, a) + (2.35 - 1.13) * curtain + (a < 1.3 ? 0.026 * Math.abs(Math.sin(theta * 15)) : 0);
      for (let r = 0; r <= rows; r++) {
        const phi = (r / rows) * phiMax; const rr = RC * ripple(theta, phi) * (1 + 0.05 * Math.sin(phi * 3));
        pos.push(Math.sin(phi) * Math.sin(theta) * rr, Math.cos(phi) * rr * 1.06, Math.sin(phi) * Math.cos(theta) * rr * 0.98);
      }
    }
    for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) { const a = c * (rows + 1) + r; const b = a + rows + 1; index.push(a, a + 1, b, b, a + 1, b + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(index);
    g.translate(FH.x, FH.y + 0.01, FH.z - 0.005);
    place('Hair', g, hairMat(hairColor, 'Hair'), () => [['head', 1]]);
  }
  {
    // The long fall: from the temples to the feet, round all but the face, widening as it goes.
    const rows = 48; const cols = 160; const { gap, thetaStart, thetaLen } = FLOW; const pos = []; const index = [];
    for (let r = 0; r <= rows; r++) {
      const t = r / rows; const y = FLOW.top - t * FLOW.len; const flare = flowRadius(t);
      for (let c = 0; c <= cols; c++) {
        const theta = thetaStart + (c / cols) * thetaLen; const edge = smooth(gap, gap + 0.6, Math.min(theta, Math.PI * 2 - theta));
        const rr = flare * (0.92 + 0.08 * edge) * ripple(theta, y) * (1 + 0.045 * t * Math.sin(theta * 7 + t * 5));
        const yy = r === rows ? y + 0.045 * Math.abs(Math.sin(theta * 9)) : y;
        pos.push(Math.sin(theta) * rr, yy, Math.cos(theta) * rr * 0.92 - 0.045);
      }
    }
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const a = r * (cols + 1) + c; const b = a + cols + 1; index.push(a, b, a + 1, b, b + 1, a + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(index);
    // Skinned to the two nearest chains round the head, and down each, so the fall swings and trails.
    place('HairFall', g, hairMat(hairDeep, 'HairFall'), (v) => {
      let theta = Math.atan2(v.x, (v.z + 0.045) / 0.92); if (theta < 0) theta += Math.PI * 2;
      const t = Math.min(1, Math.max(0, (FLOW.top - v.y) / FLOW.len));
      const f = Math.min(FLOW_CHAINS - 1 - 1e-6, Math.max(0, ((theta - FLOW.thetaStart) / FLOW.thetaLen) * (FLOW_CHAINS - 1)));
      const k0 = Math.floor(f); const a = f - k0;
      const along = (k) => {
        let j = -1; for (let q = 0; q < 3; q++) if (t >= FLOW_JOINTS[q] - 0.05) j = q;
        if (j < 0) return [['head', 1]];
        const w = smooth(FLOW_JOINTS[j] - 0.05, FLOW_JOINTS[j] + 0.05, t);
        return [[j === 0 ? 'head' : `hair${k}_${j - 1}`, 1 - w], [`hair${k}_${j}`, w]];
      };
      return [...along(k0).map(([b, w]) => [b, w * (1 - a)]), ...along(k0 + 1).map(([b, w]) => [b, w * a])];
    });
  }
}
if (wear.has('hair') && !FLOWING) {
  const H2 = VERSION.hair; const hairMat = solid(H2.color, 'Hair', 0.18);
  // The hairline: high on the forehead (above the eyes), lower at the sides and the back.
  const brow = EY + 0.085;
  const sides = EY + 0.02;
  const back = DROP.y - 0.02;
  const lowAt = (a) => { const f = (1 + Math.cos(a)) / 2; const w = smooth(0.55, 0.95, f); return brow * w + (Math.cos(a) < 0 ? back : sides) * (1 - w) + (Math.cos(a) < 0 ? 0 : (sides - back) * 0) ; };
  const g = shell(lowAt, 0.014);
  const hairW = dropWeights;
  add('Hair', g, hairMat, hairW);
  outline('HairOutline', g, hairW, 0.006);
}
if (wear.has('bow')) {
  // A candy-pink bow on the tip of the drop: two loops and a knot, swaying with it.
  const at = tipCentre(0.93); const bow = [];
  for (const s2 of [1, -1]) { const loop = new THREE.ConeGeometry(0.045, 0.08, 20); loop.rotateZ(s2 * Math.PI / 2); loop.scale(1, 1, 0.55); loop.translate(at.x + s2 * 0.045, at.y, at.z); bow.push(loop); }
  const knot = new THREE.SphereGeometry(0.022, 16, 12); knot.translate(at.x, at.y, at.z); bow.push(knot);
  const g = mergeGeometries(bow.map(flatGeo)); g.computeVertexNormals();
  add('Bow', g, solid(0xef76a6, 'Bow', 0.35), rigid('tip1'));
  outline('BowOutline', mergeVertices(g.clone()), rigid('tip1'), 0.004, C.white);
}
if (wear.has('lashes')) {
  // Three lashes at the round outer end of each eye: thick, tapering, curling outwards.
  const lash = solid(0x2b2230, 'Lashes', 0.1); const parts = [];
  for (const s2 of [1, -1]) {
    for (const [dx, dy, a, len] of [[0.148, 0.046, 0.45, 0.042], [0.166, 0.03, 0.85, 0.046], [0.176, 0.01, 1.2, 0.04]]) {
      const c = onFace(s2 * dx, EY + dy, 0.006);
      const dir = new THREE.Vector3(Math.sin(s2 * a), Math.cos(a), 0);
      const tip = c.clone().addScaledVector(dir, len);
      const mid = c.clone().lerp(tip, 0.5).add(new THREE.Vector3(s2 * 0.008, -0.004, 0.004));
      parts.push(sweep([c.toArray(), mid.toArray(), tip.toArray()], profile([[0, 0.0055, 0.0045], [1, 0.0015, 0.0015]]), { rows: 10, cols: 8, caps: [0.5, 1] }));
    }
  }
  add('Lashes', mergeGeometries(parts.map(flatGeo)), lash, headW);
}
if (wear.has('pencil')) {
  // A yellow pencil tucked by the tip of the drop, as a pupil keeps one behind an ear.
  const y = heightAt(0.17); const len = 0.2;
  const wood = new THREE.CylinderGeometry(0.014, 0.014, len, 6); const tipCone = new THREE.ConeGeometry(0.014, 0.035, 6);
  tipCone.translate(0, -len / 2 - 0.0175, 0);
  const rubber = new THREE.CylinderGeometry(0.0145, 0.0145, 0.025, 12); rubber.translate(0, len / 2 + 0.0125, 0);
  const place = (g) => { g.rotateZ(-1.0); g.translate(0.17, y - 0.01, 0.06); return g; };
  add('Pencil', place(wood), solid(0xffc83d, 'Pencil', 0.35), headW);
  add('PencilTip', place(tipCone), solid(0xf1d3a8, 'PencilTip', 0.3), headW);
  add('PencilRubber', place(rubber), solid(0xf28aa6, 'PencilRubber', 0.3), headW);
}
if (wear.has('glasses')) {
  // Round glasses over the infinity eyes.
  const frame = solid(0x1e3a8a, 'Glasses', 0.3);
  for (const s2 of [1, -1]) {
    const c = onFace(s2 * 0.085, EY, 0.022);
    const ring = new THREE.TorusGeometry(0.06, 0.007, 12, 48); ring.translate(c.x, c.y, c.z);
    add(`Glasses${s2}`, ring, frame, headW);
    const arm = new THREE.CylinderGeometry(0.005, 0.005, 0.12, 8); arm.rotateX(Math.PI / 2);
    arm.translate(s2 * 0.15, EY, c.z - 0.06);
    add(`GlassesArm${s2}`, arm, frame, headW);
  }
  const bridge = new THREE.TorusGeometry(0.022, 0.006, 8, 16, Math.PI); const bc = onFace(0, EY + 0.01, 0.024);
  bridge.translate(bc.x, bc.y, bc.z);
  add('GlassesBridge', bridge, frame, headW);
}
if (wear.has('gradcap')) {
  // A big graduation cap over the whole top of the drop (its tip is short here, under the cap): a
  // dome that hugs the head, a wide square board on top, and a gold tassel over the side.
  const top = ON_HAIR ? HAIR_BALL.y + HAIR_BALL.ry + 0.03 : tipCentre(1).y; const y0 = ON_HAIR ? seat(0.2) : heightAt(0.17); const capMat = solid(0x1d2029, 'Cap', 0.08);
  const rows = 30; const cols = 56; const pos = []; const idx = [];
  for (let r = 0; r <= rows; r++) {
    const y = y0 + (top + 0.025 - y0) * (r / rows);
    let ring = 0;
    if (ON_HAIR) ring = (HAIR_BALL.rx + 0.03) * Math.sqrt(Math.max(0, 1 - ((y - HAIR_BALL.y) / (HAIR_BALL.ry + 0.03)) ** 2)) + 0.012;
    else if (y <= DROP.y) ring = Math.sqrt(Math.max(0, R * R - ((y - DROP.y) / BY) ** 2));
    else ring = ringAt(Math.min(1, (y - DROP.y) / (R * TIP.rise)));
    if (!ON_HAIR) ring = Math.max(0.03, ring * 1.12 + 0.02);
    ring = Math.max(0.03, ring);
    for (let c = 0; c <= cols; c++) { const a = (c / cols) * Math.PI * 2; pos.push(Math.sin(a) * ring * (ON_HAIR ? 1 : BX), y, Math.cos(a) * ring * (ON_HAIR ? 0.97 : DZ)); }
  }
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const a = r * (cols + 1) + c; const b = a + cols + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const dome = new THREE.BufferGeometry(); dome.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); dome.setIndex(idx); dome.computeVertexNormals();
  const board = new THREE.BoxGeometry(0.82, 0.03, 0.82); board.rotateY(Math.PI / 4); board.rotateX(-0.06); board.translate(0, top + 0.04, 0);
  const capGeo = mergeGeometries([dome, board].map(flatGeo)); capGeo.computeVertexNormals();
  add('Cap', capGeo, capMat, headW);
  outline('CapOutline', mergeVertices(capGeo.clone()), headW, 0.005, C.white);
  const gold = solid(0xe3b23c, 'Tassel', 0.4);
  const corner = 0.82 / Math.SQRT2 * 0.97;
  const button = new THREE.SphereGeometry(0.028, 16, 10); button.scale(1, 0.5, 1); button.translate(0, top + 0.058, 0);
  const cord = new THREE.CylinderGeometry(0.006, 0.006, 0.2, 8); cord.translate(corner, top - 0.06, 0);
  const brush = new THREE.ConeGeometry(0.028, 0.1, 12); brush.translate(corner, top - 0.18, 0);
  add('Tassel', mergeGeometries([button, cord, brush].map(flatGeo)), gold, headW);
}
if (wear.has('sportcap')) {
  // A sports cap: a rounded crown that sits on the drop (the tip pokes out of a hole at its top), a
  // visor at the front and a button on top.
  // On hair the cap sits lower and closer, on the hair rather than above it, clear of the eyes.
  const y = ON_HAIR ? seat(0.27) + 0.05 : seat(0.25); const capMat = solid(0xe11d48, 'Cap', 0.15);
  const crown = new THREE.SphereGeometry(1, 48, 24, 0, Math.PI * 2, 0.32, Math.PI / 2 - 0.32);
  crown.scale(0.32 * OVER, 0.2 * OVER, 0.31 * OVER); crown.translate(0, y - 0.04, 0);
  const visor = new THREE.CylinderGeometry(0.27, 0.27, 0.016, 40, 1, false, -Math.PI / 2, Math.PI);
  visor.scale(OVER, 1, 0.8 * OVER); visor.rotateX(0.1); visor.translate(0, y - 0.045, 0.2 * OVER);
  const capGeo = mergeGeometries([crown, visor].map(flatGeo)); capGeo.computeVertexNormals();
  add('Cap', capGeo, capMat, headW);
  outline('CapOutline', mergeVertices(capGeo.clone()), headW, 0.005, C.white);
}
if (wear.has('nursecap')) {
  // A white nurse's cap at the front of the drop, with a teal plus.
  const y = seat(0.21);
  const band = new THREE.CylinderGeometry(0.22 * OVER, 0.26 * OVER, 0.13, 40, 1, true, -Math.PI * 0.45, Math.PI * 0.9); band.translate(0, y - 0.01, 0);
  add('Cap', band, solid(0xffffff, 'Cap', 0.45), headW);
  outline('CapOutline', band, headW, 0.004, C.seam);
  const red = solid(0x0d9488, 'Cross', 0.4);   // a teal plus: the red cross emblem is protected
  const front = 0.255 * OVER;
  const cy = y - 0.01;
  const v1 = new THREE.BoxGeometry(0.026, 0.08, 0.006); v1.translate(0, cy, front);
  const h1 = new THREE.BoxGeometry(0.08, 0.026, 0.006); h1.translate(0, cy, front);
  add('Cross', mergeGeometries([v1, h1].map(flatGeo)), red, headW);
}
if (wear.has('detective')) {
  // A detective hat: a crown round the drop, a dark band and a wide brim.
  const y = seat(0.21); const hat = solid(0x6b4f3a, 'Cap', 0.12);
  const crown = new THREE.CylinderGeometry(0.2 * OVER, 0.235 * OVER, 0.17, 48, 1, false); crown.translate(0, y + 0.04, 0);
  const brim = new THREE.CylinderGeometry(0.46 * OVER, 0.46 * OVER, 0.014, 56, 1, false); brim.scale(1, 1, 0.9); brim.translate(0, y - 0.04, 0);
  const capGeo = mergeGeometries([crown, brim].map(flatGeo)); capGeo.computeVertexNormals();
  add('Cap', capGeo, hat, headW);
  outline('CapOutline', mergeVertices(capGeo.clone()), headW, 0.005, C.white);
  const band = new THREE.CylinderGeometry(0.232 * OVER, 0.237 * OVER, 0.035, 48, 1, true); band.translate(0, y - 0.015, 0);
  add('CapBand', band, solid(0x2e2018, 'CapBand', 0.1), headW);
}
// On the little body: a bow tie at the neck, a pin, a whistle on a cord.
const BODY_Y = DROP.y - 0.25;   // the lower front of the drop, below the smile
const bodyFront = (x, y) => onFace(x, y, 0.006);
const chestW = dropWeights;
if (wear.has('bowtie')) {
  const at = bodyFront(0, BODY_Y + 0.055); const tie = [];
  for (const s2 of [1, -1]) { const w = new THREE.ConeGeometry(0.022, 0.04, 16); w.rotateZ(s2 * Math.PI / 2); w.translate(s2 * 0.022, at.y, at.z + 0.01); tie.push(w); }
  const knot = new THREE.SphereGeometry(0.011, 12, 10); knot.translate(0, at.y, at.z + 0.012); tie.push(knot);
  add('BowTie', mergeGeometries(tie.map(flatGeo)), solid(0x0f766e, 'BowTie', 0.25), chestW);
}
if (wear.has('pin')) {
  const at = bodyFront(0.05, BODY_Y + 0.04);
  const pin = new THREE.CylinderGeometry(0.026, 0.026, 0.007, 32); pin.rotateX(Math.PI / 2); pin.translate(at.x, at.y, at.z + 0.002);
  add('Pin', pin, solid(0x15803d, 'Pin', 0.4), chestW);
  const heart = new THREE.Shape(); heart.moveTo(0, -0.01); heart.bezierCurveTo(-0.02, 0.002, -0.01, 0.017, 0, 0.006); heart.bezierCurveTo(0.01, 0.017, 0.02, 0.002, 0, -0.01);
  const hg = new THREE.ShapeGeometry(heart, 12); hg.translate(at.x, at.y, at.z + 0.007);
  add('PinHeart', hg, solid(0xffffff, 'PinHeart', 0.6), chestW);
}
if (wear.has('whistle')) {
  const at = bodyFront(0, BODY_Y + 0.02);
  const cord = sweep([-0.1, -0.06, -0.025, 0, 0.025, 0.06, 0.1].map((x) => onFace(x, at.y + 0.075 * (Math.abs(x) / 0.1) ** 1.4, 0.006).toArray()), profile([[0, 0.003, 0.003], [1, 0.003, 0.003]]), { rows: 40, cols: 8 });
  add('WhistleCord', cord, solid(0xffffff, 'Cord', 0.4), chestW);
  const w = new THREE.CylinderGeometry(0.015, 0.015, 0.04, 20); w.rotateZ(Math.PI / 2); w.translate(0.012, at.y - 0.01, at.z + 0.012);
  add('Whistle', w, solid(0xc9ced6, 'Whistle', 0.6), chestW);
}

const skinned = (g, weightsAt) => skin(g, weightsAt);
const limb = mat(C.dropDeep, 'Limb');
const glove = new THREE.MeshStandardMaterial({ color: C.glove, emissive: C.glove, emissiveIntensity: 0.3, roughness: 0.9, metalness: 0, name: 'Glove' });
// The shoes stay white: their own material only when a version colours the gloves,
// so the Druplicon builds exactly as before.
const shoe = C.glove === 0xf6f8fb ? glove : new THREE.MeshStandardMaterial({ color: 0xf6f8fb, emissive: 0xf6f8fb, emissiveIntensity: 0.3, roughness: 0.9, metalness: 0, name: 'Shoe' });

for (const [side, s] of [['left', 1], ['right', -1]]) {
  const X = (x) => s * x;

  // The arm: soft and chubby, from inside the drop to inside the hand, rounder than a person's.
  const armJoints = [[`${side}UpperArm`, [X(ARM.shoulder), SH, 0]], [`${side}LowerArm`, [X(ARM.elbow), SH, 0]], [`${side}Hand`, [X(ARM.wrist), SH, 0]], [null, [X(ARM.wrist + 0.02), SH, 0]]];
  const armW = chain(armJoints, 0.035);
  const AK = 1;
  const arm = sweep([[X(0.19), SH, 0], [X(ARM.shoulder), SH, 0], [X(ARM.elbow), SH, 0], [X(ARM.wrist), SH, 0], [X(ARM.wrist + 0.02), SH, 0]],
    profile([[0, 0.04, 0.04], [0.3, 0.036, 0.035], [0.6, 0.032, 0.031], [0.9, 0.029, 0.028], [1, 0.029, 0.028]].map(([t, a, b]) => [t, a * AK, b * AK])),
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
  if (wear.has('book') && side === 'left') {
    // A book in the left hand, its cover in blue.
    const handW = rigid('leftHand');
    const cover = new THREE.BoxGeometry(0.12, 0.16, 0.03); cover.translate(X(KNUCKLES + 0.05), SH - 0.06, 0.05);
    add('Book', cover, solid(0x2563eb, 'Book', 0.3), handW);
    const pages = new THREE.BoxGeometry(0.11, 0.148, 0.022); pages.translate(X(KNUCKLES + 0.056), SH - 0.06, 0.05);
    add('BookPages', pages, solid(0xfdfbf5, 'BookPages', 0.5), handW);
  }
  if (wear.has('magnifier') && side === 'right') {
    // A magnifying glass in the right hand, the tool the inspector tests with.
    const handW = rigid('rightHand');
    const handle = new THREE.CylinderGeometry(0.014, 0.017, 0.12, 16); handle.rotateZ(Math.PI / 2); handle.translate(X(KNUCKLES + 0.06), SH, 0.02);
    add('MagnifierHandle', handle, solid(0x5a3a24, 'MagnifierHandle', 0.3), handW);
    const ring = new THREE.TorusGeometry(0.085, 0.013, 12, 48); ring.translate(X(KNUCKLES + 0.2), SH, 0.02);
    add('MagnifierRing', ring, solid(0xe3b23c, 'MagnifierRing', 0.5), handW);
    const lens = new THREE.CircleGeometry(0.08, 48); lens.translate(X(KNUCKLES + 0.2), SH, 0.022);
    const glass = solid(0xbfe3ff, 'MagnifierLens', 0.1); glass.transparent = true; glass.opacity = 0.45;
    add('MagnifierLens', lens, glass, handW);
  }
  outline(`${side}HandOutline`, gloveGeo, null, 0.005, C.gloveSeam || C.seam);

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
  add(`${side}Shoe`, shoeGeo, shoe, footW);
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
  },
  // Hair: soft, heavier, it swings as they move and settles.
  ...(FLOWING ? Array.from({ length: FLOW_CHAINS }, (_, k) => ({ name: `Hair${k}`, joints: FLOW_JOINTS.map((t, j) => ({ node: nodeIndex(`hair${k}_${j}`), hitRadius: 0.035, stiffness: 1.6, gravityPower: 0.55, gravityDir: [0, -1, 0], dragForce: 0.6 })) })) : []),
  ],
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
      name: FRIEND ? VERSION.name : 'Druplicon',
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
