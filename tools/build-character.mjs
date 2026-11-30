// Builds the avatars that come with the Avatar module besides the Druplicon, from shapes in code:
//
// - Lulu (models/lulu.vrm): a round pink friend for everyone, everywhere: a big soft head, short pink
//   hair with one curl on top, a button nose, a wide open smile, a tiny round body and short legs. Her
//   name is easy to say in any language.
// - Lulu's versions for the spaces (models/lulu_<space>.vrm): the same friend dressed for a school
//   (glasses), a university (a graduation cap), a company (a jacket and a bow tie), an organization
//   (a volunteer's pin), a club (a sports cap and a whistle), a clinic (scrubs and a nurse's cap) and
//   a test team (a detective hat and a magnifying glass).
//
// All are original characters made for this module, licensed under the GPL like it: cartoon people on
// VRM humanoid bones (fingers included), with the same expressions as the Druplicon, so every move
// works with them. The options a definition may use (hair styles, hats, glasses, a whistle, a pin, a
// bigger head, shorter legs…) are kept for the characters of other modules: see the JSON form below.
//
//   npm install && npm run build:characters            (or: node tools/build-character.mjs cora)
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createKit, smooth, EXPRESSIONS } from './character-kit.mjs';

const MODELS_OUT = { dir: path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'models') };

// Lulu, the round pink friend for everyone, everywhere; the spaces dress her their own way.
const CHARACTERS_LULU = {
  name: 'Lulu',
  file: 'lulu.vrm',
  // A round pink friend for everyone, everywhere: a big soft head, short pink hair with one curl
  // on top, a button nose, a wide smile, a tiny round body and thin arms and legs. Her name is
  // easy to say in any language.
  C: { skin: 0xffc9d2, skinDeep: 0xf2a7b6, blush: 0xff7f9f, hair: 0xff8fab, hairDeep: 0xf06292, clip: 0,
    top: 0xffb3c1, collar: 0xffb3c1, skirt: 0, legs: 0xffc9d2, shoes: 0xff8fab,
    iris: 0x3a2433, pupil: 0x1a0f17, sclera: 0xffffff, brow: 0xd6668a, lips: 0xd6336c, mouth: 0x7a1f3d,
    nose: 0xf28aa6, outline: 0x5b3a4a },
  hair: 'pixie', glasses: false, beard: false, moustache: false, skirt: false, bowTie: false, blush: true,
  headScale: 1.45, legScale: 0.55, eyeScale: 1.3, smile: 2.2, nose: 2.2, openSmile: true, limbs: 0.62, baggy: 0.6,
  torso: [[0, 0.1, 0.09], [0.35, 0.124, 0.11], [0.68, 0.112, 0.098], [0.9, 0.08, 0.07], [1, 0.04, 0.035]],
};

const CHARACTERS = {
  lulu: CHARACTERS_LULU,
  ...luluVersions(),
};

/** Lulu dressed for each space: her face, hair and shape, with the space's clothes and tools. */
function luluVersions() {
  const v = (key, name, colors, extra) => [key, { ...CHARACTERS_LULU, name, file: `${key}.vrm`, C: { ...CHARACTERS_LULU.C, ...colors }, ...extra }];
  return Object.fromEntries([
    v('lulu_school', 'Lulu at school', { top: 0x3b82f6, collar: 0xffffff, legs: 0xffc9d2, shoes: 0x1e40af, glasses: 0x1e3a8a }, { glasses: true }),
    v('lulu_university', 'Lulu at university', { top: 0x6d28d9, collar: 0xffffff, lapel: 0x5b21b6, shoes: 0x3b0764, cap: 0x1d2029, tassel: 0xf59e0b, button: 0xf59e0b }, { cap: true, shirt: true }),
    v('lulu_company', 'Lulu at work', { top: 0x14b8a6, collar: 0xffffff, lapel: 0x0f766e, shoes: 0x134e4a, bowTie: 0x0f766e, button: 0xffffff }, { bowTie: true, shirt: true }),
    v('lulu_organization', 'Lulu the volunteer', { top: 0x22c55e, collar: 0xffffff, shoes: 0x166534, pin: 0x15803d }, { pin: true }),
    v('lulu_club', 'Lulu the coach', { top: 0xe11d48, collar: 0xffffff, shoes: 0xffffff, cap: 0xe11d48, tassel: 0xf4f4f5, button: 0xf4f4f5 }, { cap: 'sport', whistle: true }),
    v('lulu_clinic', 'Lulu the nurse', { top: 0x14b8a6, collar: 0x14b8a6, shoes: 0xffffff, cap: 0xffffff, tassel: 0xdc2626, button: 0xffffff }, { cap: 'nurse' }),
    v('lulu_test', 'Lulu the inspector', { top: 0xc8a26b, collar: 0xffffff, lapel: 0xa5814f, shoes: 0x4a2f1f, cap: 0x6b4f3a, tassel: 0x2e2018, button: 0x5a3a24 }, { cap: 'detective', magnifier: true, shirt: true }),
  ]);
}

async function build(key) {
  const P = CHARACTERS[key];
  const C = P.C;
  const K = createKit(C);
  const { B, bone, add, rigid, outline, disk, profile, sweep, chain } = K;
  const mat = (color, name, glow = 0.12) => new THREE.MeshStandardMaterial({ color: new THREE.Color(color).multiplyScalar(0.85), emissive: color, emissiveIntensity: glow, roughness: 0.9, metalness: 0, name });
  const OL = 0.0045;

  // ---- Skeleton (T-pose) ----------------------------------------------------------------------
  const HS = P.headScale || 1;                      // a bigger head for the round friends
  const HC = new THREE.Vector3(0, 1.0 + (HS - 1) * 0.17, 0); // the centre of the head
  const HR = { x: 0.165 * HS, y: 0.18 * HS, z: 0.155 * HS }; // its radii: a big cartoon head
  const SH = 0.765;                                 // the height of the arms
  const ARM = { shoulder: 0.125, elbow: 0.265, wrist: 0.385 };
  const LEG = { x: 0.064, hip: 0.43, knee: 0.245, ankle: 0.075, toes: [0.025, 0.075] };
  bone('hips', null, 0, 0.47, 0);
  bone('spine', B.hips, 0, 0.57, 0);
  bone('chest', B.spine, 0, 0.67, 0);
  bone('neck', B.chest, 0, 0.8, 0);
  bone('head', B.neck, 0, 0.88, 0);
  const KNUCKLE = ARM.wrist + 0.058;
  const FINGER = {
    Index: { z: 0.02, spread: 0.12, len: [0.02, 0.013, 0.011], r: 0.0082 },
    Middle: { z: 0.0068, spread: 0.03, len: [0.022, 0.014, 0.012], r: 0.0085 },
    Ring: { z: -0.0068, spread: -0.04, len: [0.02, 0.013, 0.011], r: 0.008 },
    Little: { z: -0.019, spread: -0.12, len: [0.016, 0.011, 0.01], r: 0.0072 },
  };
  const digit = (s, at, dir, len) => {
    const d = new THREE.Vector3(s * dir[0], dir[1], dir[2]).normalize();
    const j = [new THREE.Vector3(s * at[0], at[1], at[2])];
    for (const l of len) j.push(j[j.length - 1].clone().addScaledVector(d, l));
    return { d, j };
  };
  const fingerAt = (s, F) => digit(s, [KNUCKLE, SH, F.z], [1, 0, F.spread], F.len);
  const thumbAt = (s) => digit(s, [ARM.wrist + 0.016, SH - 0.004, 0.019], [0.55, -0.15, 0.8], [0.016, 0.013, 0.011]);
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
  const HUMAN = Object.keys(B);
  const springs = [];
  if (P.hair === 'long') {
    bone('hairBack0', B.head, 0, HC.y - 0.04, -0.15);
    bone('hairBack1', B.hairBack0, 0, 0.8, -0.17);
    bone('hairBack2', B.hairBack1, 0, 0.66, -0.16);
    springs.push({ name: 'Hair', joints: ['hairBack0', 'hairBack1', 'hairBack2'], stiffness: 1.2, gravityPower: 0.4, dragForce: 0.45, hitRadius: 0.03 });
  }
  // The cap sits on a bone of its own, so the stage can lift it off; its tassel hangs on springs.
  const CAP = { y: HC.y + HR.y * 0.8, board: 0.46 * (1 + (HS - 1) * 0.35), thick: 0.016 };
  // The cap: true or 'graduation' (with a tassel), 'sport' (a visor) or 'nurse' (a red cross).
  const CAP_STYLE = P.cap === true ? 'graduation' : (P.cap || '');
  if (CAP_STYLE) {
    bone('hat', B.head, 0, CAP.y, 0);
  }
  if (CAP_STYLE === 'graduation') {
    const corner = CAP.board / Math.SQRT2 * 0.98;
    bone('tassel0', B.hat, corner, CAP.y + 0.074 * HS, -0.01);
    bone('tassel1', B.tassel0, corner + 0.012, CAP.y + 0.02 * HS, -0.01);
    springs.push({ name: 'Tassel', joints: ['tassel0', 'tassel1'], stiffness: 0.9, gravityPower: 0.8, dragForce: 0.5, hitRadius: 0.01 });
  }

  // ---- The head -------------------------------------------------------------------------------
  const head = new THREE.SphereGeometry(1, 56, 40);
  head.scale(HR.x, HR.y, HR.z); head.translate(HC.x, HC.y, HC.z);
  const headW = rigid('head');
  add('Head', head, mat(C.skin, 'Skin', 0.2), headW);
  outline('HeadOutline', head, headW, OL);
  // Ears: small flattened balls at the sides.
  for (const s of [1, -1]) {
    const ear = new THREE.SphereGeometry(1, 20, 14);
    ear.scale(0.022, 0.034, 0.016); ear.translate(s * (HR.x - 0.004), HC.y - 0.025, -0.005);
    add(`Ear${s}`, ear, mat(C.skinDeep, 'SkinDeep', 0.2), headW);
  }

  /** A point on the front of the head at (x, y), just proud of it. */
  const onHead = (x, y, lift = 0.004) => {
    const k = 1 - (x / HR.x) ** 2 - ((y - HC.y) / HR.y) ** 2;
    return new THREE.Vector3(x, y, HC.z + HR.z * Math.sqrt(Math.max(0, k)) + lift);
  };

  // Eyes: big cartoon eyes, a white, an iris, a pupil and a glint. Blinks close them onto the lower
  // lid; the happy eye is a closed smile, an upturned arc.
  const EY = HC.y - 0.022 * HS; const EX = 0.06 * HS;
  const EYE = { w: 0.033 * (P.eyeScale || 1), h: 0.043 * (P.eyeScale || 1) };
  const ES = P.eyeScale || 1;
  for (const s of [1, -1]) {
    const white = ({ h = 1, dy = 0, arch = 0, w = 1, tilt = 0 } = {}) => (u, v) =>
      onHead(s * (EX + u * EYE.w * w), EY + dy + v * EYE.h * h + arch * (1 - u * u) * 0.012 + tilt * s * u * 0.01, 0.003);
    const shut = white({ h: 0.06, dy: -0.03 });
    disk(C.sclera, 40, white(), {
      blink: shut, ...(s === 1 ? { blinkLeft: shut } : {}),
      happy: white({ h: 0.12, dy: -0.006, arch: 1.4 }),
      surprised: white({ h: 1.12, w: 1.08 }),
      sad: white({ h: 0.8, dy: -0.006, tilt: -1 }),
      relaxed: white({ h: 0.55, dy: -0.012 }),
      angry: white({ h: 0.75, dy: -0.004, tilt: 1.2 }),
    });
    const ring = (r, lift, color, { ox = 0, oy = 0 } = {}) => {
      const at = ({ sx = 1, sy = 1, gx = 0, gy = 0, dy = 0 } = {}) => (u, v) =>
        onHead(s * EX + ox * s + gx + u * r[0] * sx, EY + oy + gy + dy + v * r[1] * sy, lift);
      const shutR = at({ sy: 0.04, dy: -0.03 - oy * 0.9 });
      disk(color, 28, at(), {
        blink: shutR, ...(s === 1 ? { blinkLeft: shutR } : {}),
        happy: at({ sy: 0.03, dy: -0.004 - oy * 0.9, sx: 0.8 }),
        surprised: at({ sx: 0.85, sy: 0.85 }),
        relaxed: at({ sy: 0.55, dy: -0.01 }),
        sad: at({ sy: 0.85, dy: -0.006 }),
        angry: at({ sy: 0.75, dy: -0.003 }),
        lookLeft: at({ gx: 0.011 }), lookRight: at({ gx: -0.011 }),
        lookUp: at({ gy: 0.01 }), lookDown: at({ gy: -0.01 }),
      }, 3);
    };
    ring([0.024 * ES, 0.03 * ES], 0.0045, C.iris);
    ring([0.012 * ES, 0.015 * ES], 0.0055, C.pupil);
    ring([0.0065 * ES * ES, 0.0065 * ES * ES], 0.0065, 0xffffff, { ox: -0.008 * ES, oy: 0.012 * ES });
    // Eyebrows: a soft arc above each eye.
    const BY = EY + EYE.h + 0.022;
    const brow = ({ dy = 0, tilt = 0, thick = 1 } = {}) => (u, v) =>
      onHead(s * (EX + u * 0.032), BY + dy + (1 - u * u) * 0.01 + tilt * u * 0.012 + v * (P.beard ? 0.0075 : 0.0045) * thick, 0.005);
    disk(C.brow, 24, brow(), {
      surprised: brow({ dy: 0.012 }), sad: brow({ tilt: -1, dy: 0.002 }), angry: brow({ tilt: 1.2, dy: -0.006 }),
      happy: brow({ dy: 0.004 }),
    });
    if (P.blush) {
      const cheek = (u, v) => onHead(s * (0.098 * HS + u * 0.022), HC.y - 0.072 * HS + v * 0.012 * (P.beard ? 0.7 : 1), 0.0025);
      disk(C.blush, 20, cheek, {});
    }
  }
  // The nose: a small soft shadow.
  const NOSE = P.nose || 1;
  disk(C.nose || C.skinDeep, 20, (u, v) => onHead(u * 0.011 * NOSE, HC.y - 0.068 * HS + v * 0.007 * NOSE, 0.004), {});
  // The mouth: lips that open into each vowel, with the inside of the mouth behind them.
  const MY = HC.y - (P.beard ? 0.112 : 0.104) * HS;
  const smile = (w, h, curve, top = 0.3) => (u, v) => onHead(u * w * HS, MY - curve * (1 - u * u) * 0.012 * HS + (v < 0 ? v * h : v * h * top) * HS, 0.0045);
  const MOUTH = {
    base: P.openSmile ? smile(0.04, 0.026, 0.9, 0.12) : smile(0.03, 0.005, 0.55 * (P.smile || 1), 0.8),
    aa: smile(0.026, 0.03, 0.3, 0.4), ih: smile(0.03, 0.016, 0.4, 0.35), ou: smile(0.014, 0.02, 0.1, 0.7),
    ee: smile(0.032, 0.013, 0.45, 0.3), oh: smile(0.018, 0.026, 0.15, 0.6),
    happy: smile(0.036, 0.012, 0.9, 0.75), surprised: smile(0.014, 0.024, 0, 0.8),
    sad: smile(0.024, 0.005, -0.6), relaxed: smile(0.03, 0.004, 0.5, 0.7), angry: smile(0.018, 0.005, -0.4),
  };
  disk(C.lips, 36, MOUTH.base, Object.fromEntries(Object.entries(MOUTH).filter(([k]) => k !== 'base')));
  const inner = (w, h, curve, top = 0.3) => (u, v) => onHead(u * w * 0.8 * HS, MY - curve * (1 - 0.64 * u * u) * 0.012 * HS + ((v < 0 ? v * h * 0.7 : v * h * top * 0.6) + h * 0.05) * HS, 0.0055);
  const closed = P.openSmile ? inner(0.036, 0.022, 0.9, 0.12) : () => onHead(0, MY - 0.004, 0.0055);
  disk(C.mouth, 28, closed, {
    aa: inner(0.026, 0.03, 0.3, 0.4), ih: inner(0.03, 0.016, 0.4, 0.35), ou: inner(0.014, 0.02, 0.1, 0.7),
    ee: inner(0.032, 0.013, 0.45, 0.3), oh: inner(0.018, 0.026, 0.15, 0.6), surprised: inner(0.014, 0.024, 0, 0.8),
  });
  K.face(headW);

  // ---- Hair -----------------------------------------------------------------------------------
  // A cap over the head: down to a hairline on the forehead at the front, lower at the sides and the
  // back. a is the angle round the head (0 at the front), phi from the crown.
  const cap = (scale, front, back, { bald = 0, wave = 0 } = {}) => {
    const pos = []; const index = []; const rows = 30; const cols = 64;
    for (let r = 0; r <= rows; r++) {
      for (let c = 0; c <= cols; c++) {
        const a = (c / cols) * Math.PI * 2;
        const lim = front + (back - front) * smooth(0.2, 1, (1 - Math.cos(a)) / 2) + wave * Math.abs(Math.sin(a * 4)) * (1 - smooth(0.25, 0.6, (1 - Math.cos(a)) / 2));
        const phi = bald + (r / rows) * (lim - bald);
        pos.push(HC.x + Math.sin(phi) * Math.sin(a) * HR.x * scale, HC.y + Math.cos(phi) * HR.y * scale, HC.z + Math.sin(phi) * Math.cos(a) * HR.z * scale);
      }
    }
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const a = r * (cols + 1) + c; const b = a + cols + 1; index.push(a, b, a + 1, b, b + 1, a + 1); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(index); g.computeVertexNormals();
    return g;
  };
  const hairMat = mat(C.hair, 'Hair', 0.18);
  if (P.hair === 'long') {
    // The cap, with a soft fringe swept to one side over the forehead.
    const top = cap(1.075, 0.62, 1.85);
    add('Hair', top, hairMat, headW);
    outline('HairOutline', top, headW, OL);
    const fringe = [];
    for (const [x0, len, bend] of [[-0.1, 0.08, 0.03], [-0.05, 0.095, 0.035], [0.0, 0.1, 0.03], [0.05, 0.09, 0.02], [0.1, 0.075, 0.01]]) {
      const y0 = HC.y + 0.14; const p0 = onHead(x0 * 0.9, y0, 0.012); const p1 = onHead(x0 + bend * 0.5, y0 - len * 0.55, 0.014); const p2 = onHead(x0 + bend, y0 - len, 0.008);
      fringe.push(sweep([p0.toArray(), p1.toArray(), p2.toArray()], profile([[0, 0.012, 0.03], [0.6, 0.01, 0.024], [1, 0.002, 0.006]]), { ref: [0, 0, 1], rows: 16, cols: 12, caps: [0.6, 0.4] }));
    }
    const fr = mergeGeometries(fringe);
    add('Fringe', fr, hairMat, headW);
    // Locks at the sides that frame the face, down to the chin.
    for (const s of [1, -1]) {
      const lock = sweep([[s * 0.15, HC.y + 0.06, 0.03], [s * 0.168, HC.y - 0.06, 0.03], [s * 0.16, HC.y - 0.17, 0.02], [s * 0.15, HC.y - 0.2, 0.015]],
        profile([[0, 0.02, 0.016], [0.6, 0.018, 0.012], [1, 0.006, 0.004]]), { ref: [0, 0, 1], rows: 24, cols: 14, caps: [0.6, 0.6] });
      add(`Lock${s}`, lock, hairMat, headW);
      outline(`Lock${s}Outline`, lock, headW, OL * 0.8);
    }
    // Long hair down the back, swaying on its spring bones.
    const backW = chain([['head', [0, HC.y + 0.1, -0.12]], ['hairBack0', [0, HC.y - 0.04, -0.15]], ['hairBack1', [0, 0.8, -0.17]], ['hairBack2', [0, 0.66, -0.16]], [null, [0, 0.57, -0.15]]], 0.05);
    const back = sweep([[0, HC.y + 0.12, -0.1], [0, HC.y - 0.04, -0.16], [0, 0.8, -0.175], [0, 0.66, -0.165], [0, 0.57, -0.15]],
      profile([[0, 0.15, 0.06], [0.3, 0.16, 0.05], [0.7, 0.13, 0.035], [1, 0.06, 0.012]]), { ref: [1, 0, 0], rows: 40, cols: 28, caps: [0.5, 0.5] });
    add('HairBack', back, mat(C.hairDeep, 'HairDeep', 0.18), backW);
    outline('HairBackOutline', back, backW, OL);
    // A hair clip, light blue, above the left temple.
    const clip = new THREE.SphereGeometry(1, 20, 14); clip.scale(0.022, 0.014, 0.01); clip.rotateZ(0.5);
    clip.translate(0.115, HC.y + 0.115, 0.1);
    add('Clip', clip, mat(C.clip, 'Clip', 0.4), headW);
  } else if (P.hair === 'pixie') {
    // Short soft hair: a cap down to the ears, a fringe over the forehead, and one curl on top.
    const top = cap(1.07, 0.98, 1.62, { wave: 0.16 });
    add('Hair', top, hairMat, headW);
    outline('HairOutline', top, headW, OL);
    const curl = sweep([[0, HC.y + HR.y * 0.98, 0.0], [0.01, HC.y + HR.y * 1.2, 0.01], [0.05, HC.y + HR.y * 1.3, 0.0], [0.07, HC.y + HR.y * 1.18, -0.01], [0.045, HC.y + HR.y * 1.12, -0.01]],
      profile([[0, 0.022, 0.02], [0.5, 0.016, 0.015], [1, 0.004, 0.004]]), { ref: [0, 0, 1], rows: 30, cols: 14, caps: [0.6, 0.6] });
    add('Curl', curl, hairMat, headW);
    outline('CurlOutline', curl, headW, OL * 0.8);
  } else {
    // A bald crown with fluffy white tufts at the sides and the back.
    const tufts = [];
    for (const [x, y, z, r] of [[0.16, HC.y + 0.02, -0.02, 0.06], [-0.16, HC.y + 0.02, -0.02, 0.06], [0.13, HC.y + 0.06, -0.09, 0.055], [-0.13, HC.y + 0.06, -0.09, 0.055], [0, HC.y + 0.04, -0.15, 0.065], [0.07, HC.y + 0.08, -0.13, 0.055], [-0.07, HC.y + 0.08, -0.13, 0.055], [0.17, HC.y - 0.04, -0.05, 0.045], [-0.17, HC.y - 0.04, -0.05, 0.045]]) {
      const t = new THREE.SphereGeometry(1, 18, 12); t.scale(r, r * 0.9, r * 0.85); t.translate(x, y, z); tufts.push(t);
    }
    const tg = mergeGeometries(tufts.map((g) => { g.deleteAttribute('uv'); return g; }));
    add('Tufts', tg, hairMat, headW);
    outline('TuftsOutline', tg, headW, OL);
  }
  if (P.hair === 'wild') {
    // Hair under the cap, and long wild locks out of the sides and the back, in two shades.
    const under = cap(1.035, 0.62, 1.75);
    add('Hair', under, mat(C.hairDeep, 'HairDeep', 0.15), headW);
    const locks = [[], []];
    // A full, fluffy mane: rounded clumps at the sides and the back, out from the head and down
    // to the shoulders, in a light and a dark shade.
    let n = 0;
    for (const [h, spread, r, ring] of [[0.07, 1.08, 0.05, 0], [0.02, 1.15, 0.06, 1], [-0.04, 1.18, 0.062, 0], [-0.1, 1.14, 0.058, 1], [-0.15, 1.04, 0.05, 0]]) {
      for (let a = 1.2 + ring * 0.14; a <= Math.PI * 2 - 1.2; a += 0.3) {
        n += 1;
        const y = HC.y + h + Math.sin(n * 1.3) * 0.012;
        const k = Math.max(0.55, Math.sqrt(Math.max(0, 1 - (h / HR.y) ** 2)));
        const out = spread + Math.sin(n * 2.1) * 0.06;
        const g = new THREE.SphereGeometry(1, 16, 12);
        const rr = r * (0.9 + 0.2 * Math.abs(Math.sin(n * 0.7)));
        g.scale(rr, rr * 1.1, rr * 0.9);
        g.translate(Math.sin(a) * HR.x * k * out, y, Math.cos(a) * HR.z * k * out - 0.01);
        g.deleteAttribute('uv');
        locks[n % 3 === 0 ? 0 : 1].push(g);
      }
    }
    locks.forEach((list, i) => {
      const g = mergeGeometries(list);
      add(`Locks${i}`, g, i ? mat(C.hair, 'Hair', 0.18) : mat(C.hairDeep, 'HairDeep', 0.15), headW);
      outline(`Locks${i}Outline`, g, headW, OL * 0.7);
    });
  }
  if (P.fullBeard) {
    // A full beard round the jaw, up to sideburns at the ears, below the lips at the front.
    const pos = []; const index = []; const rows = 22; const cols = 40;
    for (let r = 0; r <= rows; r++) {
      for (let c = 0; c <= cols; c++) {
        const a = -1.45 + (c / cols) * 2.9;
        const front = Math.cos(a);
        const yTop = (MY - 0.014) * front ** 2 + (HC.y - 0.005) * (1 - front ** 2);
        const yBottom = HC.y - HR.y * 0.92;
        const y = yTop + (yBottom - yTop) * (r / rows);
        const k = Math.sqrt(Math.max(0.04, 1 - ((y - HC.y) / HR.y) ** 2)) * 1.045;
        const chin = smooth(0.4, 1, r / rows) * front ** 3;
        pos.push(Math.sin(a) * HR.x * k, y - chin * 0.03, Math.cos(a) * HR.z * k + chin * 0.022);
      }
    }
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const i = r * (cols + 1) + c; const j = i + cols + 1; index.push(i, j, i + 1, j, j + 1, i + 1); }
    const beard = new THREE.BufferGeometry();
    beard.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); beard.setIndex(index); beard.computeVertexNormals();
    add('Beard', beard, new THREE.MeshStandardMaterial({ color: new THREE.Color(C.beard).multiplyScalar(0.85), emissive: C.beard, emissiveIntensity: 0.12, roughness: 1, metalness: 0, side: THREE.DoubleSide, name: 'Beard' }), headW);
  }
  if (P.moustache ?? P.hair === 'tufts') {
    // A bushy moustache.
    const mo = [];
    for (const s of [1, -1]) { const m = new THREE.SphereGeometry(1, 20, 14); m.scale(0.034, 0.016, 0.014); m.rotateZ(s * -0.25); m.translate(s * 0.026, HC.y - 0.087, 0); const p = onHead(s * 0.026, HC.y - 0.087, 0.004); m.translate(0, 0, p.z); mo.push(m); }
    const mg = mergeGeometries(mo);
    add('Moustache', mg, mat(C.moustache ?? C.hair, 'Moustache', 0.15), headW);
    outline('MoustacheOutline', mg, headW, OL * 0.8);
  }
  if (P.glasses) {
    // Round glasses: two rims, a bridge and the arms back to the ears.
    const parts = [];
    for (const s of [1, -1]) {
      const c = onHead(s * EX, EY, 0.016);
      const rim = new THREE.TorusGeometry(0.036, 0.0035, 10, 40); rim.translate(c.x, c.y, c.z); parts.push(rim);
      parts.push(sweep([[s * (EX + 0.035), EY + 0.004, c.z - 0.004], [s * (HR.x + 0.006), EY + 0.006, 0.02], [s * (HR.x + 0.004), EY - 0.004, -0.03]], profile([[0, 0.003, 0.003], [1, 0.003, 0.003]]), { rows: 12, cols: 8 }));
    }
    const b0 = onHead(0.026, EY + 0.01, 0.018); const b1 = onHead(0, EY + 0.016, 0.02);
    parts.push(sweep([[b0.x, b0.y, b0.z], [0, b1.y, b1.z], [-b0.x, b0.y, b0.z]], profile([[0, 0.003, 0.003], [1, 0.003, 0.003]]), { rows: 12, cols: 8 }));
    const gg = mergeGeometries(parts.map((g) => { if (g.attributes.uv) g.deleteAttribute('uv'); if (g.attributes.normal && !g.index) g.computeVertexNormals(); return g; }));
    add('Glasses', gg, mat(C.glasses, 'Glasses', 0.1), headW);
  }

  if (CAP_STYLE === 'sport') {
    // A sports cap: a round crown over the top of the head, a stiff visor at the front and a
    // button on top.
    const hatW = rigid('hat');
    const capMat = mat(C.cap, 'Cap', 0.12);
    const crown = new THREE.SphereGeometry(1, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2);
    crown.scale(HR.x * 1.05, HR.y * 0.78, HR.z * 1.05); crown.translate(0, CAP.y - 0.05 * HS, -0.004);
    const visor = new THREE.CylinderGeometry(HR.x * 0.95, HR.x * 0.95, 0.01, 40, 1, false, -Math.PI / 2, Math.PI);
    visor.scale(1, 1, 0.9); visor.rotateX(0.32); visor.translate(0, CAP.y - 0.045 * HS, HR.z * 0.55);
    const capGeo = mergeGeometries([crown, visor].map((g) => { if (g.attributes.uv) g.deleteAttribute('uv'); return g.index ? g.toNonIndexed() : g; }));
    capGeo.computeVertexNormals();
    add('Cap', capGeo, capMat, hatW);
    const button = new THREE.SphereGeometry(0.014, 16, 10); button.scale(1, 0.6, 1); button.translate(0, CAP.y - 0.05 * HS + HR.y * 0.78, -0.004);
    add('CapButton', button, mat(C.tassel || C.cap, 'CapButton', 0.2), hatW);
  }

  if (CAP_STYLE === 'detective') {
    // A detective's hat: a pinched crown, a wide brim all round and a dark band.
    const hatW = rigid('hat');
    const felt = mat(C.cap, 'Cap', 0.1);
    const crown = new THREE.CylinderGeometry(HR.x * 0.8, HR.x * 0.98, 0.11, 40, 1, false);
    crown.translate(0, CAP.y + 0.015 * HS, -0.004);
    const top = new THREE.SphereGeometry(1, 40, 12, 0, Math.PI * 2, 0, Math.PI / 2);
    top.scale(HR.x * 0.8, 0.018, HR.z * 0.78); top.translate(0, CAP.y + 0.07 * HS, -0.004);
    const brim = new THREE.CylinderGeometry(HR.x * 1.6, HR.x * 1.6, 0.01, 48, 1, false);
    brim.scale(1, 1, 0.92); brim.translate(0, CAP.y - 0.04 * HS, 0.004);
    const hatGeo = mergeGeometries([crown, top, brim].map((g) => { if (g.attributes.uv) g.deleteAttribute('uv'); return g.index ? g.toNonIndexed() : g; }));
    hatGeo.computeVertexNormals();
    add('Cap', hatGeo, felt, hatW);
    const band = new THREE.CylinderGeometry(HR.x * 0.985, HR.x * 0.985, 0.026, 40, 1, true);
    band.translate(0, CAP.y - 0.02 * HS, -0.004);
    add('CapBand', band, mat(C.tassel, 'CapBand', 0.2), hatW);
  }

  if (CAP_STYLE === 'nurse') {
    // A nurse's cap: a short white band over the front of the head, folded up, with a red cross.
    const hatW = rigid('hat');
    const band = new THREE.CylinderGeometry(HR.x * 0.86, HR.x * 0.96, 0.07, 40, 1, true, -Math.PI * 0.42, Math.PI * 0.84);
    band.rotateX(-0.25); band.translate(0, CAP.y + 0.0 * HS, 0.02);
    const top = new THREE.SphereGeometry(1, 32, 12, -Math.PI * 0.42, Math.PI * 0.84, 0, Math.PI / 2);
    top.scale(HR.x * 0.86, 0.02, HR.z * 0.8); top.rotateX(-0.25); top.translate(0, CAP.y + 0.035 * HS, 0.02);
    const capGeo = mergeGeometries([band, top].map((g) => { if (g.attributes.uv) g.deleteAttribute('uv'); return g.index ? g.toNonIndexed() : g; }));
    capGeo.computeVertexNormals();
    add('Cap', capGeo, mat(C.cap, 'Cap', 0.1), hatW);
    const cross = mat(C.tassel, 'Cross', 0.2);
    const z = HR.z * 0.96 + 0.03;
    for (const [w, h] of [[0.036, 0.012], [0.012, 0.036]]) {
      const bar = new THREE.BoxGeometry(w, h, 0.004); bar.rotateX(-0.25); bar.translate(0, CAP.y + 0.005 * HS, z);
      add(`Cross${w}`, bar, cross, hatW);
    }
  }

  if (CAP_STYLE === 'graduation') {
    // A big graduation cap: a skull cap over the crown, a wide square board on top, a button in the
    // middle, and a gold tassel on a cord that runs to a corner and hangs over the side.
    const hatW = rigid('hat');
    const capMat = mat(C.cap, 'Cap', 0.06);
    const skull = new THREE.CylinderGeometry(HR.x * 0.98, HR.x * 1.06, 0.085, 48, 1, true);
    skull.translate(0, CAP.y + 0.012 * HS, -0.004);
    const crown = new THREE.SphereGeometry(1, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2);
    crown.scale(HR.x * 0.98, 0.03, HR.z * 0.98); crown.translate(0, CAP.y + 0.054 * HS, -0.004);
    const board = new THREE.BoxGeometry(CAP.board, CAP.thick, CAP.board);
    board.rotateY(Math.PI / 4); board.rotateX(-0.06);
    board.translate(0, CAP.y + 0.064 * HS, -0.01);
    const capGeo = mergeGeometries([skull, crown, board].map((g) => { if (g.attributes.uv) g.deleteAttribute('uv'); return g.index ? g.toNonIndexed() : g; }));
    capGeo.computeVertexNormals();
    add('Cap', capGeo, capMat, hatW);
    // The button and the tassel, gold.
    const gold = mat(C.tassel, 'Tassel', 0.35);
    const button = new THREE.SphereGeometry(0.014, 16, 10); button.scale(1, 0.55, 1); button.translate(0, CAP.y + 0.074 * HS, -0.01);
    add('CapButton', button, gold, hatW);
    const half = CAP.board / Math.SQRT2;            // the board is turned 45 degrees: a corner points front
    const corner = [half * 0.98, CAP.y + 0.074 * HS, -0.01];
    const cord = sweep([[0, CAP.y + 0.076 * HS, -0.01], [half * 0.5, CAP.y + 0.078 * HS, -0.01], corner, [corner[0] + 0.012, CAP.y + 0.02 * HS, -0.01], [corner[0] + 0.014, CAP.y - 0.04 * HS, -0.01]],
      profile([[0, 0.0035, 0.0035], [1, 0.0035, 0.0035]]), { rows: 40, cols: 8 });
    const cordW = chain([['hat', [0, CAP.y + 0.076 * HS, -0.01]], ['tassel0', corner], ['tassel1', [corner[0] + 0.012, CAP.y + 0.02 * HS, -0.01]], [null, [corner[0] + 0.014, CAP.y - 0.04 * HS, -0.01]]], 0.01);
    add('TasselCord', cord, gold, cordW);
    const brush = new THREE.ConeGeometry(0.018, 0.07, 16, 1, false);
    brush.translate(corner[0] + 0.014, CAP.y - 0.06 * HS, -0.01);
    add('TasselBrush', brush, gold, rigid('tassel1'));
  }

  // ---- Neck and body --------------------------------------------------------------------------
  // The torso, from the hips (0) to the shoulders (1): half its width and depth. A definition may
  // give its own, rounder with a belly or slimmer; the limbs may be thicker (P.limbs).
  const TORSO = P.torso || [[0, 0.11, 0.08], [0.3, 0.098, 0.072], [0.62, 0.112, 0.078], [0.85, 0.118, 0.078], [1, 0.05, 0.04]];
  const LIMB = P.limbs || 1;
  if (P.whistle) {
    // A whistle on a cord round the neck, at the chest: a coach's sign.
    const front = (TORSO[3] ? TORSO[3][2] : 0.078) * Math.max(1, P.baggy || 1) + 0.012;
    const cordPath = [[-0.045, 0.79, 0.01], [-0.03, 0.72, front * 0.85], [0, 0.665, front], [0.03, 0.72, front * 0.85], [0.045, 0.79, 0.01]];
    const chestW = rigid('chest');
    add('WhistleCord', sweep(cordPath, profile([[0, 0.0028, 0.0028], [1, 0.0028, 0.0028]]), { rows: 30, cols: 8 }), mat(C.tassel, 'Cord', 0.3), chestW);
    const body = new THREE.CylinderGeometry(0.014, 0.014, 0.036, 20); body.rotateZ(Math.PI / 2); body.translate(0.012, 0.655, front + 0.008);
    add('Whistle', body, mat(0xc9ced6, 'Whistle', 0.7), chestW);
  }
  const neckW = chain([['chest', [0, 0.76, 0]], ['neck', [0, 0.8, 0]], ['head', [0, 0.88, 0]], [null, [0, 0.92, 0]]], 0.03);
  add('Neck', sweep([[0, 0.76, 0], [0, 0.84, 0], [0, 0.9, 0]], profile([[0, 0.036, 0.034], [1, 0.034, 0.032]]), { rows: 12, cols: 20 }), mat(C.skin, 'Skin', 0.2), neckW);
  const bodyW = chain([['hips', [0, 0.42, 0]], ['spine', [0, 0.57, 0]], ['chest', [0, 0.67, 0]], ['neck', [0, 0.8, 0]], [null, [0, 0.83, 0]]], 0.05);
  const torso = sweep([[0, 0.42, 0], [0, 0.52, 0], [0, 0.63, 0], [0, 0.74, 0], [0, 0.82, 0]],
    profile(TORSO), { ref: [1, 0, 0], rows: 40, cols: 32, caps: [0.6, 0.5] });
  add('Torso', torso, mat(C.top, 'Top'), bodyW);
  outline('TorsoOutline', torso, bodyW, OL);
  // The front of the torso at height y, for what is worn on it.
  const torsoR = profile(TORSO);
  const onChest = (x, y, lift = 0.003) => { const [ru, rw] = torsoR(Math.min(1, Math.max(0, (y - 0.42) / 0.4))); return new THREE.Vector3(x, y, rw * Math.sqrt(Math.max(0, 1 - (x / ru) ** 2)) + lift); };
  if (P.bowTie || P.shirt) {
    // A white shirt front in the jacket's V, and a red bow tie at the collar.
    const shirt = (u, v) => { const y = 0.79 - (1 - v) * 0.5 * 0.16; const half = 0.045 * ((y - 0.63) / 0.16); return onChest(u * Math.max(0.002, half), y, 0.004); };
    K.patch('Shirt', C.collar, 24, shirt, bodyW);
    // Gold buttons down the jacket, below the V.
    const buttons = [0.6, 0.545, 0.49].map((y) => { const b = new THREE.SphereGeometry(0.0085, 14, 10); const at = onChest(0, y, 0.006); b.scale(1, 1, 0.5); b.translate(at.x, at.y, at.z); b.deleteAttribute('uv'); return b; });
    add('Buttons', mergeGeometries(buttons), mat(C.button, 'Buttons', 0.35), bodyW);
    // The jacket's lapels, a shade darker, along each side of the V.
    for (const s of [1, -1]) {
      const lapel = (u, v) => { const y = 0.79 - (1 - v) * 0.5 * 0.16; const half = 0.045 * ((y - 0.63) / 0.16); const x = half + (u + 1) / 2 * (0.012 + 0.02 * ((y - 0.63) / 0.16)); return onChest(s * x, y, 0.0045); };
      K.patch(`Lapel${s}`, C.lapel, 16, lapel, bodyW);
    }
    const tie = [];
    if (P.bowTie) {
    for (const s of [1, -1]) { const w = new THREE.ConeGeometry(0.016, 0.03, 16); w.rotateZ(s * Math.PI / 2); w.translate(s * 0.016, 0.79, onChest(0, 0.79).z + 0.012); tie.push(w); }
    const knot = new THREE.SphereGeometry(0.008, 12, 10); knot.translate(0, 0.79, onChest(0, 0.79).z + 0.014); tie.push(knot);
    add('BowTie', mergeGeometries(tie.map((g) => { g.deleteAttribute('uv'); return g.index ? g : g; }).map((g) => (g.index ? g.toNonIndexed() : g))), mat(C.bowTie, 'BowTie', 0.2), rigid('chest'));
    }
  } else {
    // A white sailor-style collar.
    const collar = (u, v) => {
      const top = 0.808 - 0.012 * u * u;                        // along the neckline
      const bottom = 0.758 + 0.03 * (1 - Math.abs(u)) ** 2;     // two flaps, with a notch in the middle
      return onChest(u * 0.078, top + (bottom - top) * (1 - v) / 2, 0.004);
    };
    K.patch('Collar', C.collar, 28, collar, bodyW);
  }
  if (P.skirt) {
    const skirtW = (p) => [['hips', 1]];
    const skirt = sweep([[0, 0.53, 0], [0, 0.45, 0], [0, 0.36, 0]], profile([[0, 0.1, 0.076], [0.4, 0.14, 0.11], [1, 0.19, 0.16]]), { ref: [1, 0, 0], rows: 20, cols: 40, caps: [0, 0] });
    add('Skirt', skirt, mat(C.skirt, 'Skirt'), skirtW);
    outline('SkirtOutline', skirt, skirtW, OL);
  }
  if (P.pin) {
    const pinAt = onChest(0.045, 0.7, 0.006);
    const pin = new THREE.CylinderGeometry(0.022, 0.022, 0.006, 32); pin.rotateX(Math.PI / 2); pin.translate(pinAt.x, pinAt.y, pinAt.z);
    add('Pin', pin, mat(C.pin, 'Pin', 0.4), rigid('chest'));
    const heart = new THREE.Shape(); heart.moveTo(0, -0.008); heart.bezierCurveTo(-0.016, 0.002, -0.008, 0.014, 0, 0.005); heart.bezierCurveTo(0.008, 0.014, 0.016, 0.002, 0, -0.008);
    const hg = new THREE.ShapeGeometry(heart, 12); hg.translate(pinAt.x, pinAt.y, pinAt.z + 0.0035);
    add('PinHeart', hg, mat(0xffffff, 'PinHeart', 0.6), rigid('chest'));
  }
  // The faces are skinned to the head, drawn before the hair so the fringe sits on top.

  // ---- Arms, hands, legs and feet ---------------------------------------------------------------
  for (const [side, s] of [['left', 1], ['right', -1]]) {
    const X = (x) => s * x;
    const armW = chain([['chest', [X(0.06), SH, 0]], [`${side}UpperArm`, [X(ARM.shoulder), SH, 0]], [`${side}LowerArm`, [X(ARM.elbow), SH, 0]], [`${side}Hand`, [X(ARM.wrist), SH, 0]], [null, [X(ARM.wrist + 0.01), SH, 0]]], 0.03);
    const sleeve = sweep([[X(0.07), SH, 0], [X(ARM.shoulder), SH, 0], [X(ARM.elbow), SH, 0], [X(ARM.wrist - 0.006), SH, 0]],
      profile([[0, 0.044, 0.042], [0.3, 0.038, 0.036], [0.6, 0.032, 0.031], [1, 0.03, 0.029]].map(([t, a, b]) => [t, a * LIMB, b * LIMB])), { rows: 40, cols: 20, caps: [1, 0.3] });
    add(`${side}Sleeve`, sleeve, mat(C.top, 'Top'), armW);
    outline(`${side}SleeveOutline`, sleeve, armW, OL);
    const cuffW = chain([[`${side}LowerArm`, [X(ARM.wrist - 0.03), SH, 0]], [`${side}Hand`, [X(ARM.wrist), SH, 0]], [null, [X(ARM.wrist + 0.01), SH, 0]]], 0.012);
    add(`${side}Cuff`, sweep([[X(ARM.wrist - 0.016), SH, 0], [X(ARM.wrist - 0.002), SH, 0]], profile([[0, 0.032, 0.031], [1, 0.033, 0.032]]), { rows: 6, cols: 20, caps: [0.2, 0.2] }), mat(C.collar, 'Cuff', 0.3), cuffW);
    // The hand: a palm, four fingers and a thumb, in skin.
    const parts = [K.skin(sweep([[X(ARM.wrist - 0.01), SH, 0], [X(KNUCKLE + 0.003), SH, 0]], profile([[0, 0.021, 0.013], [0.5, 0.03, 0.015], [1, 0.029, 0.013]]), { rows: 20, cols: 20, caps: [0.6, 0.6] }), rigid(`${side}Hand`))];
    for (const [f, F] of Object.entries(FINGER)) {
      const { d, j } = fingerAt(s, F);
      const start = j[0].clone().addScaledVector(d, -0.014);
      const g = sweep([start, ...j].map((v) => v.toArray()), profile([[0, F.r * 1.05, F.r], [0.5, F.r, F.r * 0.95], [1, F.r * 0.9, F.r * 0.85]]), { rows: 22, cols: 12, caps: [0.5, 1] });
      parts.push(K.skin(g, chain([[`${side}Hand`, start.toArray()], [`${side}${f}Proximal`, j[0].toArray()], [`${side}${f}Intermediate`, j[1].toArray()], [`${side}${f}Distal`, j[2].toArray()], [null, j[3].toArray()]], 0.006)));
    }
    {
      const { d, j } = thumbAt(s);
      const start = j[0].clone().addScaledVector(d, -0.012);
      const g = sweep([start, ...j].map((v) => v.toArray()), profile([[0, 0.011, 0.011], [0.5, 0.0095, 0.0095], [1, 0.0088, 0.0085]]), { ref: [0, 1, 0], rows: 22, cols: 12, caps: [0.6, 1] });
      parts.push(K.skin(g, chain([[`${side}Hand`, start.toArray()], [`${side}ThumbMetacarpal`, j[0].toArray()], [`${side}ThumbProximal`, j[1].toArray()], [`${side}ThumbDistal`, j[2].toArray()], [null, j[3].toArray()]], 0.006)));
    }
    const hand = mergeGeometries(parts);
    add(`${side}Hand`, hand, mat(C.skin, 'Skin', 0.2), null);
    if (P.magnifier && side === 'right') {
      // A magnifying glass in the right hand: a handle past the fingers, a ring and a lens that
      // face the front, the tool the character tests with.
      const handW = rigid('rightHand');
      const handle = new THREE.CylinderGeometry(0.009, 0.011, 0.075, 16);
      handle.rotateZ(Math.PI / 2); handle.translate(X(KNUCKLE + 0.045), SH, 0.01);
      add('MagnifierHandle', handle, mat(C.button || 0x3b271a, 'MagnifierHandle', 0.3), handW);
      const ring = new THREE.TorusGeometry(0.045, 0.007, 12, 40);
      ring.translate(X(KNUCKLE + 0.13), SH, 0.01);
      add('MagnifierRing', ring, mat(C.tassel, 'MagnifierRing', 0.6), handW);
      const lens = new THREE.CircleGeometry(0.043, 40);
      lens.translate(X(KNUCKLE + 0.13), SH, 0.012);
      const glass = mat(0xbfe3ff, 'MagnifierLens', 0.05);
      glass.transparent = true; glass.opacity = 0.45;
      add('MagnifierLens', lens, glass, handW);
    }
    outline(`${side}HandOutline`, hand, null, OL * 0.6);
    // The leg, in trousers or leggings, into the shoe.
    const lx = X(LEG.x);
    const top = [lx, LEG.hip + 0.07, 0]; const end = [lx, 0.06, 0];
    const legW = chain([['hips', top], [`${side}UpperLeg`, [lx, LEG.hip, 0]], [`${side}LowerLeg`, [lx, LEG.knee, 0]], [`${side}Foot`, [lx, LEG.ankle, 0]], [null, end]], 0.035);
    const leg = sweep([top, [lx, LEG.hip, 0], [lx, LEG.knee, 0], [lx, LEG.ankle, 0], end], profile([[0, 0.05, 0.05], [0.3, 0.045, 0.045], [0.6, 0.036, 0.036], [1, 0.03, 0.03]].map(([t, a, b]) => [t, a * (P.baggy || 1), b * (P.baggy || 1)])), { rows: 40, cols: 20, caps: [1, 0.6] });
    add(`${side}Leg`, leg, mat(C.legs, 'Legs'), legW);
    outline(`${side}LegOutline`, leg, legW, OL);
    const footW = chain([[`${side}Foot`, [lx, 0.05, -0.04]], [`${side}Toes`, [lx, LEG.toes[0], LEG.toes[1]]], [null, [lx, 0.03, 0.14]]], 0.03);
    const shoe = sweep([[lx, 0.04, -0.05], [lx, 0.045, 0.0], [X(LEG.x + 0.004), 0.04, 0.07], [X(LEG.x + 0.006), 0.035, 0.12]],
      profile([[0, 0.036, 0.034], [0.3, 0.04, 0.04], [0.7, 0.044, 0.036], [1, 0.042, 0.032]]), { ref: [1, 0, 0], rows: 32, cols: 24, caps: [1, 1], clampY: 0.003 });
    add(`${side}Shoe`, shoe, mat(C.shoes, 'Shoes', P.hair === 'long' ? 0.3 : 0.1), footW);
    outline(`${side}ShoeOutline`, shoe, footW, OL);
  }

  // Shorter legs for the round friends: squeeze what lies between the ankles and the hips, and
  // lower all above by as much, bones and meshes alike, so the feet and the body keep their shape.
  let faceCenter = HC.y - 0.02;
  if (P.legScale && P.legScale !== 1) {
    const A = LEG.ankle; const H = 0.47; const k = P.legScale;
    const f = (y) => (y <= A ? y : y < H ? A + (y - A) * k : y - (H - A) * (1 - k));
    for (const m of K.meshes) {
      const pos = m.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) pos.setY(i, f(pos.getY(i)));
      pos.needsUpdate = true;
      m.geometry.computeBoundingBox(); m.geometry.computeBoundingSphere();
    }
    for (const b of Object.values(K.B)) b.userData.world.y = f(b.userData.world.y);
    for (const b of Object.values(K.B)) {
      const pw = b.parent && b.parent.userData.world ? b.parent.userData.world : new THREE.Vector3();
      b.position.set(b.userData.world.x - pw.x, b.userData.world.y - pw.y, b.userData.world.z - pw.z);
    }
    faceCenter = f(faceCenter);
  }
  const size = await K.writeVrm(path.join(MODELS_OUT.dir, P.file), {
    human: HUMAN,
    springs,
    faceCenter,
    meta: {
      name: P.name,
      authors: ['Drupal Avatar module contributors'],
      copyrightInformation: `${P.name}, an original character of the Drupal Avatar module, licensed under the GPL.`,
    },
  });
  console.log(`Wrote ${path.join(MODELS_OUT.dir, P.file)} (${(size / 1024).toFixed(0)} KB): ${K.meshes.length} meshes, ${HUMAN.length} humanoid bones, expressions ${EXPRESSIONS.length}`);
}

// node tools/build-character.mjs [name ...] | <definition.json> [--out <folder>]
// A definition of another module (a site's own character) is a JSON file with the same keys as
// the entries of CHARACTERS (colors as numbers or "#rrggbb"); --out says where its model goes.
const args = process.argv.slice(2);
const outAt = args.indexOf('--out');
if (outAt >= 0) { MODELS_OUT.dir = path.resolve(args[outAt + 1]); args.splice(outAt, 2); }
for (const arg of (args.length ? args : Object.keys(CHARACTERS))) {
  if (arg.endsWith('.json')) {
    const def = JSON.parse((await import('node:fs')).readFileSync(arg, 'utf8'));
    for (const [k, v] of Object.entries(def.C || {})) if (typeof v === 'string' && v.startsWith('#')) def.C[k] = parseInt(v.slice(1), 16);
    const key = path.basename(arg, '.json');
    CHARACTERS[key] = def;
    await build(key);
    continue;
  }
  if (!CHARACTERS[arg]) throw new Error(`No character ${arg}: ${Object.keys(CHARACTERS).join(', ')}`);
  await build(arg);
}
