/**
 * @file
 * The avatar's 3D stage: a VRM model with idle life, gestures and a mouth
 * that follows its speech.
 *
 * Loaded by avatar.js with import(). "three", the glTF loader and
 * "@pixiv/three-vrm" come from the page's import map (see AvatarBuilder).
 */

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm';

// The bones a pose may turn. Normalized bones: the avatar faces +Z and its
// left is +X, so the two sides mirror on Y and Z.
const BONES = [
  'hips',
  'spine',
  'chest',
  'upperChest',
  'neck',
  'head',
  'leftShoulder',
  'leftUpperArm',
  'leftLowerArm',
  'leftHand',
  'rightShoulder',
  'rightUpperArm',
  'rightLowerArm',
  'rightHand',
  'leftUpperLeg',
  'leftLowerLeg',
  'rightUpperLeg',
  'rightLowerLeg',
];
// Fingers, for a model that has them (the Druplicon does; a model without
// them simply skips these).
const DIGITS = {
  Thumb: ['Metacarpal', 'Proximal', 'Distal'],
  Index: ['Proximal', 'Intermediate', 'Distal'],
  Middle: ['Proximal', 'Intermediate', 'Distal'],
  Ring: ['Proximal', 'Intermediate', 'Distal'],
  Little: ['Proximal', 'Intermediate', 'Distal'],
};
['left', 'right'].forEach((side) => {
  Object.entries(DIGITS).forEach(([finger, joints]) => {
    joints.forEach((joint) => BONES.push(`${side}${finger}${joint}`));
  });
});

// Arms down from the T-pose, elbows soft.
const REST = {
  leftUpperArm: { z: -1.2, y: 0.05 },
  rightUpperArm: { z: 1.2, y: -0.05 },
  leftLowerArm: { y: -0.25 },
  rightLowerArm: { y: 0.25 },
  leftHand: { z: -0.1 },
  rightHand: { z: 0.1 },
};
// A fully closed finger, joint by joint (radians).
const CLOSE = {
  Thumb: [0.35, 0.7, 0.8],
  Index: [1.45, 1.6, 1.0],
  Middle: [1.5, 1.65, 1.0],
  Ring: [1.5, 1.65, 1.0],
  Little: [1.5, 1.6, 1.0],
};
// A relaxed hand: each finger a little more curled than the one before it.
const RELAXED = {
  Thumb: 0.25,
  Index: 0.12,
  Middle: 0.16,
  Ring: 0.2,
  Little: 0.24,
};

function curl(p, side, finger, k) {
  const m = side === 'left' ? -1 : 1;
  DIGITS[finger].forEach((joint, i) => {
    const a = CLOSE[finger][i] * k;
    if (finger === 'Thumb') {
      p.add(`${side}Thumb${joint}`, a, 0, 0);
    } else {
      p.add(`${side}${finger}${joint}`, 0, 0, m * a);
    }
  });
}
['left', 'right'].forEach((side) => {
  Object.keys(DIGITS).forEach((finger) => {
    const probe = {
      add: (bone, x, y, z) => {
        REST[bone] = { x, y, z };
      },
    };
    curl(probe, side, finger, RELAXED[finger]);
  });
});

// Hand shapes on top of the relaxed hand, by e (0..1).
const SHAPES = {
  open: {
    Thumb: -0.25,
    Index: -0.12,
    Middle: -0.16,
    Ring: -0.2,
    Little: -0.24,
  },
  point: { Thumb: 0.35, Index: -0.12, Middle: 0.7, Ring: 0.75, Little: 0.75 },
  fist: { Thumb: 0.5, Index: 0.85, Middle: 0.85, Ring: 0.8, Little: 0.76 },
  thumbsup: {
    Thumb: -0.45,
    Index: 0.85,
    Middle: 0.85,
    Ring: 0.8,
    Little: 0.76,
  },
  peace: { Thumb: 0.45, Index: -0.12, Middle: -0.16, Ring: 0.75, Little: 0.75 },
};
function hand(p, side, shape, e) {
  Object.entries(SHAPES[shape] || {}).forEach(([finger, k]) =>
    curl(p, side, finger, k * e),
  );
}

const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
// 0 -> 1 -> 0 over a gesture, with the hold in the middle.
const envelope = (t, inn = 0.2, out = 0.2) => {
  if (t < inn) {
    return ease(t / inn);
  }
  if (t > 1 - out) {
    return ease((1 - t) / out);
  }
  return 1;
};

// Each gesture adds rotations (radians) to bones for t in [0, 1]; face()
// returns expression weights.
/* eslint-disable no-mixed-operators */
export const GESTURES = {
  wave: {
    duration: 2.4,
    pose(t, p) {
      const e = envelope(t, 0.18, 0.2);
      p.add('rightUpperArm', 0, -0.25 * e, -1.4 * e);
      p.add(
        'rightLowerArm',
        0,
        0.3 * e,
        -1.2 * e + Math.sin(t * Math.PI * 10) * 0.35 * e,
      );
      p.add('rightHand', 0, 0, Math.sin(t * Math.PI * 10 + 0.6) * 0.2 * e);
      p.add('head', 0, -0.12 * e, 0.08 * e);
      p.add('spine', 0, 0, 0.05 * e);
      hand(p, 'right', 'open', e);
    },
  },
  bye: {
    duration: 2.6,
    pose(t, p) {
      const e = envelope(t, 0.15, 0.2);
      const w = Math.sin(t * Math.PI * 10) * 0.35 * e;
      p.add('leftUpperArm', 0, 0.25 * e, 1.4 * e);
      p.add('rightUpperArm', 0, -0.25 * e, -1.4 * e);
      p.add('leftLowerArm', 0, -0.3 * e, 1.0 * e + w);
      p.add('rightLowerArm', 0, 0.3 * e, -1.0 * e - w);
      hand(p, 'left', 'open', e);
      hand(p, 'right', 'open', e);
      p.add('head', 0.1 * e, 0, 0.12 * Math.sin(t * Math.PI * 2) * e);
    },
    face: (t) => ({ happy: envelope(t) }),
  },
  nod: {
    duration: 1.4,
    pose(t, p) {
      const e = envelope(t, 0.1, 0.25);
      p.add('head', Math.max(0, Math.sin(t * Math.PI * 4)) * 0.28 * e, 0, 0);
      p.add('neck', Math.max(0, Math.sin(t * Math.PI * 4)) * 0.1 * e, 0, 0);
    },
  },
  shake: {
    duration: 1.5,
    pose(t, p) {
      const e = envelope(t, 0.12, 0.25);
      p.add('head', 0.05 * e, Math.sin(t * Math.PI * 6) * 0.35 * e, 0);
    },
  },
  bow: {
    duration: 2.2,
    pose(t, p) {
      const e = envelope(t, 0.3, 0.35);
      p.add('spine', 0.35 * e, 0, 0);
      p.add('chest', 0.2 * e, 0, 0);
      p.add('head', 0.2 * e, 0, 0);
      p.add('leftUpperArm', 0, -0.25 * e, 0.1 * e);
      p.add('rightUpperArm', 0, 0.25 * e, -0.1 * e);
    },
  },
  think: {
    duration: 3,
    pose(t, p) {
      const e = envelope(t, 0.2, 0.2);
      p.add('rightUpperArm', 0, 0.9 * e, -0.25 * e);
      p.add('rightLowerArm', 0, 1.9 * e, -0.2 * e);
      p.add('rightHand', 0, 0, -0.3 * e);
      p.add(
        'head',
        -0.15 * e,
        -0.15 * e,
        0.12 * e + Math.sin(t * Math.PI * 3) * 0.03 * e,
      );
      p.add('spine', 0, 0, -0.04 * e);
    },
  },
  shrug: {
    duration: 1.8,
    pose(t, p) {
      const e = envelope(t, 0.25, 0.3);
      p.add('leftShoulder', 0, 0, 0.3 * e);
      p.add('rightShoulder', 0, 0, -0.3 * e);
      p.add('leftUpperArm', 0, -0.2 * e, 0.45 * e);
      p.add('rightUpperArm', 0, 0.2 * e, -0.45 * e);
      p.add('leftLowerArm', 0, -1.3 * e, 0.2 * e);
      p.add('rightLowerArm', 0, 1.3 * e, -0.2 * e);
      p.add('leftHand', -0.6 * e, 0, 0);
      p.add('rightHand', -0.6 * e, 0, 0);
      p.add('head', 0, 0, 0.18 * e);
    },
  },
  idea: {
    duration: 2.2,
    pose(t, p, o) {
      const e = envelope(t, 0.15, 0.25);
      p.add('rightUpperArm', 0, 0.1 * e, -2.6 * e);
      p.add('rightLowerArm', 0, 0, -0.3 * e);
      p.add('head', -0.2 * e, 0, 0.08 * e);
      o.hipsY += 0.03 * e;
    },
    face: (t) => ({ happy: 0.8 * envelope(t), surprised: 0.25 * envelope(t) }),
  },
  explain: {
    duration: 4,
    pose(t, p) {
      const e = envelope(t, 0.12, 0.2);
      const a = t * Math.PI * 2 * 2;
      p.add('leftUpperArm', 0, -0.5 * e, 0.35 * e);
      p.add('rightUpperArm', 0, 0.5 * e, -0.35 * e);
      p.add('leftLowerArm', 0, -(1.0 + 0.35 * Math.sin(a)) * e, 0);
      p.add('rightLowerArm', 0, (1.0 + 0.35 * Math.sin(a + Math.PI)) * e, 0);
      hand(p, 'left', 'open', 0.6 * e);
      hand(p, 'right', 'open', 0.6 * e);
      p.add('head', 0.06 * Math.sin(a * 1.5) * e, 0, 0);
      p.add('chest', 0, 0.1 * Math.sin(a / 2) * e, 0);
    },
    face: (t) => ({ happy: 0.4 * envelope(t) }),
  },
  point: {
    duration: 2,
    pose(t, p) {
      const e = envelope(t, 0.2, 0.25);
      p.add('rightUpperArm', 0, 1.1 * e, -1.0 * e);
      p.add('rightLowerArm', 0, -0.2 * e, 0);
      p.add('head', 0, -0.1 * e, 0);
      hand(p, 'right', 'point', e);
    },
  },
  appear: {
    // Popping out of the screen: from nothing, turning, with a little overshoot.
    duration: 1.4,
    pose(t, p, o) {
      const c1 = 1.70158;
      const c3 = c1 + 1;
      o.scale = Math.max(0.01, 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2);
      p.add('hips', 0, (1 - t) * Math.PI, 0);
      o.hipsY += (1 - t) * 0.3;
    },
    face: () => ({ happy: 1 }),
  },
  surprised: {
    duration: 1.6,
    pose(t, p, o) {
      const e = envelope(t, 0.08, 0.35);
      p.add('leftUpperArm', 0, -0.5 * e, 1.5 * e);
      p.add('rightUpperArm', 0, 0.5 * e, -1.5 * e);
      p.add('leftLowerArm', 0, -1.4 * e, 0);
      p.add('rightLowerArm', 0, 1.4 * e, 0);
      p.add('spine', -0.12 * e, 0, 0);
      p.add('head', -0.12 * e, 0, 0);
      o.hipsZ -= 0.06 * e;
      o.hipsY += 0.05 * e * Math.min(1, t / 0.12);
    },
    face: (t) => ({ surprised: envelope(t, 0.06, 0.35) }),
  },
  confused: {
    duration: 2.6,
    pose(t, p) {
      const e = envelope(t, 0.2, 0.25);
      p.add('head', 0, -0.1 * e, 0.28 * e);
      p.add('rightUpperArm', 0, 0.6 * e, -1.9 * e);
      p.add('rightLowerArm', 0, 2.0 * e, 0);
      p.add('rightHand', Math.sin(t * 30) * 0.3 * e, 0, 0);
    },
    face: (t) => ({ relaxed: 0.3 * envelope(t), sad: 0.2 * envelope(t) }),
  },
  clap: {
    duration: 2,
    pose(t, p) {
      const e = envelope(t, 0.15, 0.2);
      const c = (Math.sin(t * Math.PI * 12) * 0.5 + 0.5) * e;
      p.add('leftUpperArm', 0, -0.9 * e - 0.15 * c, 0.55 * e);
      p.add('rightUpperArm', 0, 0.9 * e + 0.15 * c, -0.55 * e);
      p.add('leftLowerArm', 0, -0.9 * e, 0);
      p.add('rightLowerArm', 0, 0.9 * e, 0);
    },
    face: () => ({ happy: 0.8 }),
  },
  thumbsup: {
    duration: 1.8,
    pose(t, p) {
      const e = envelope(t, 0.15, 0.25);
      p.add('rightUpperArm', 0, 0.9 * e, -0.6 * e);
      p.add('rightLowerArm', 0, 0, -1.2 * e);
      p.add('head', 0, 0, 0.1 * e);
      hand(p, 'right', 'thumbsup', e);
    },
    face: (t) => ({
      happy: 0.8 * envelope(t),
      blinkLeft: t > 0.4 && t < 0.6 ? 1 : 0,
    }),
  },
  listen: {
    // A hand cupped behind an ear, head tilted to it.
    duration: 3,
    pose(t, p) {
      const e = envelope(t, 0.15, 0.2);
      p.add('rightUpperArm', 0, 0.3 * e, -1.3 * e);
      p.add('rightLowerArm', 0, 0, -1.6 * e);
      p.add('head', 0, -0.2 * e, -0.25 * e);
    },
    face: (t) => ({ surprised: 0.2 * envelope(t) }),
  },
  hatoff: {
    // The hand goes up to the head, lifts the hat (an avatar with a "hat"
    // node, such as the graduation cap of Lulu at university), tips it, and puts it back. An
    // avatar without a hat raises its hand to its head as a greeting.
    duration: 3.2,
    pose(t, p, o) {
      const e = envelope(t, 0.22, 0.22);
      p.add('rightUpperArm', 0, 0.55 * e, -2.0 * e);
      p.add('rightLowerArm', 0, 0.1 * e, -1.45 * e);
      hand(p, 'right', 'fist', e * 0.6);
      const lift = Math.max(0, (envelope(t, 0.3, 0.3) - 0.35) / 0.65);
      o.hat = lift;
      p.add('head', 0.12 * lift, 0, 0.05 * lift);
      p.add('spine', 0.06 * lift, 0, 0);
    },
    face: (t) => ({ happy: envelope(t) }),
  },
};
/* eslint-enable no-mixed-operators */

/**
 * Turns a move made of keyframes into a gesture the stage can play.
 *
 * The move is data, never code (an avatar_move config entity): a duration in
 * seconds and keyframes, each at a point of the move (0 to 1) with the bones
 * it turns (radians round x, y and z), the expressions it shows (0 to 1) and
 * the shapes of the hands. The move starts and ends at rest, and eases from
 * keyframe to keyframe.
 *
 * @param {object} def
 *   The move: duration and keyframes.
 *
 * @return {object}
 *   A gesture: duration, pose(t, p) and face(t).
 */
export function keyframeMove(def) {
  const frames = [{ at: 0 }]
    .concat(
      (def.keyframes || [])
        .filter((f) => f && f.at > 0 && f.at < 1)
        .sort((a, b) => a.at - b.at),
    )
    .concat([{ at: 1 }]);
  const between = (t) => {
    let i = 0;
    while (i < frames.length - 2 && t > frames[i + 1].at) {
      i += 1;
    }
    const a = frames[i];
    const b = frames[i + 1];
    const k = ease(Math.min(1, Math.max(0, (t - a.at) / (b.at - a.at || 1))));
    return [a, b, k];
  };
  const mix = (x, y, k) => x + (y - x) * k;
  return {
    duration: Math.min(10, Math.max(0.5, Number(def.duration) || 2)),
    pose(t, p) {
      const [a, b, k] = between(t);
      const bonesA = a.bones || {};
      const bonesB = b.bones || {};
      new Set(Object.keys(bonesA).concat(Object.keys(bonesB))).forEach(
        (name) => {
          const x = bonesA[name] || [0, 0, 0];
          const y = bonesB[name] || [0, 0, 0];
          p.add(
            name,
            mix(x[0], y[0], k),
            mix(x[1], y[1], k),
            mix(x[2], y[2], k),
          );
        },
      );
      ['left', 'right'].forEach((side) => {
        const from = (a.hands || {})[side];
        const to = (b.hands || {})[side];
        if (from) {
          hand(p, side, from, 1 - k);
        }
        if (to) {
          hand(p, side, to, k);
        }
      });
    },
    face(t) {
      const [a, b, k] = between(t);
      const faceA = a.face || {};
      const faceB = b.face || {};
      const out = {};
      new Set(Object.keys(faceA).concat(Object.keys(faceB))).forEach((name) => {
        out[name] = mix(faceA[name] || 0, faceB[name] || 0, k);
      });
      return out;
    },
  };
}

const MOUTH = ['aa', 'ih', 'ou', 'ee', 'oh'];
const MOODS = ['happy', 'surprised', 'relaxed', 'sad', 'angry'];

class Pose {
  constructor() {
    this.r = {};
  }

  add(bone, x, y, z) {
    const v = this.r[bone] || (this.r[bone] = { x: 0, y: 0, z: 0 });
    v.x += x;
    v.y += y;
    v.z += z;
  }
}

/**
 * Draws an avatar on a canvas.
 *
 * @param {HTMLCanvasElement} canvas
 *   The canvas.
 * @param {object} options
 *   model: the URL of a VRM file; moves: FALSE keeps it still but for its
 *   mouth and eyes; customMoves: moves of the site by machine name, each a
 *   duration and keyframes (see keyframeMove()).
 *
 * @return {Promise<object>}
 *   The stage: gesture(name), preview(move), hat(on), talking(on),
 *   mouth(shape), listening(on), dispose().
 */
export async function createStage(canvas, options) {
  const moves = options.moves !== false;
  const renderer = new THREE.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(28, 1, 0.05, 30);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8899aa, 1.8));
  const sun = new THREE.DirectionalLight(0xffffff, 1.3);
  sun.position.set(1, 2, 3);
  scene.add(sun);

  const loader = new GLTFLoader();
  loader.register((parser) => new VRMLoaderPlugin(parser));
  const gltf = await loader.loadAsync(options.model);
  const { vrm } = gltf.userData;
  if (!vrm) {
    renderer.dispose();
    throw new Error('The model is not a VRM file.');
  }
  if (VRMUtils.removeUnnecessaryVertices) {
    VRMUtils.removeUnnecessaryVertices(gltf.scene);
  }
  if (VRMUtils.combineSkeletons) {
    VRMUtils.combineSkeletons(gltf.scene);
  }
  VRMUtils.rotateVRM0(vrm);
  vrm.scene.traverse((object) => {
    object.frustumCulled = false;
  });
  scene.add(vrm.scene);

  // Frame the model from its bounding box: the upper two thirds of a tall
  // figure, all of a short one, and never wider than the stage.
  const bone = (name) => vrm.humanoid.getNormalizedBoneNode(name);
  vrm.scene.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(vrm.scene);
  const size = box.getSize(new THREE.Vector3());
  const top = box.max.y + size.y * 0.04;
  const bottom = box.min.y + size.y * (size.y > size.x * 2.2 ? 0.32 : 0.02);
  const centre = (top + bottom) / 2;
  const frame = () => {
    const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const byHeight = (top - bottom) / (2 * tan);
    const byWidth = (size.x * 1.15) / (2 * tan * camera.aspect);
    const distance = Math.max(byHeight, byWidth) + size.z / 2;
    camera.position.set(0, centre, (box.max.z + box.min.z) / 2 + distance);
    camera.lookAt(0, centre, 0);
  };
  frame();
  if (vrm.lookAt) {
    vrm.lookAt.target = camera;
  }
  const hips = bone('hips');
  const hipsY = hips ? hips.position.y : 0;

  // Colors: the model's materials in parts, by name (every hair material is
  // one part, "Hair"), each with its color as it came, to go back to.
  // Outlines, seams and the face (drawn in vertex colors) are not parts.
  const parts = new Map();
  const partOf = (material) => {
    const name = String(material.name || '');
    if (
      !material.color ||
      material.vertexColors ||
      /outline|seam|^face$/i.test(name)
    ) {
      return '';
    }
    if (/hair/i.test(name)) {
      return 'Hair';
    }
    return (
      name
        .replace(/[_.-]?\d+$/, '')
        .replace(/[_.-]+/g, ' ')
        .trim()
        .slice(0, 24) || 'Body'
    );
  };
  vrm.scene.traverse((object) => {
    [].concat(object.material || []).forEach((material) => {
      const part = partOf(material);
      if (!part) {
        return;
      }
      const list = parts.get(part) || [];
      if (!list.some((entry) => entry.material === material)) {
        list.push({
          material,
          color: material.color.clone(),
          emissive: material.emissive ? material.emissive.clone() : null,
        });
      }
      parts.set(part, list);
    });
  });
  const lum = (c) => 0.3 * c.r + 0.59 * c.g + 0.11 * c.b;
  // Colors a part (#rrggbb); anything else puts it back as the model came.
  // Each material of the part keeps how much lighter or deeper it was than
  // the first, so a hair fall stays deeper than the top of the hair.
  const setColor = (part, hex) => {
    const list = parts.get(part) || [];
    const ok = /^#[0-9a-f]{6}$/i.test(String(hex || ''));
    list.forEach((entry) => {
      if (!ok) {
        entry.material.color.copy(entry.color);
        if (entry.emissive) {
          entry.material.emissive.copy(entry.emissive);
        }
        return;
      }
      const color = new THREE.Color(hex);
      const k = Math.min(
        1.4,
        lum(entry.color) / Math.max(0.05, lum(list[0].color)),
      );
      // A part lit by its own glow (most of the Druplicon's) takes the color
      // as its glow, with a deeper color under it.
      const glow = entry.emissive && lum(entry.emissive) > 0;
      entry.material.color.copy(color).multiplyScalar(k * (glow ? 0.8 : 1));
      if (glow) {
        entry.material.emissive.copy(color).multiplyScalar(k);
      }
    });
  };
  Object.entries(options.colors || {}).forEach(([part, hex]) =>
    setColor(part, hex),
  );
  // A hat on a node of its own (the graduation cap of Lulu at university): gestures may lift it,
  // and hat(false) takes it off.
  const hatNode = vrm.scene.getObjectByName('hat');
  const hatRest = hatNode
    ? { position: hatNode.position.clone(), rotation: hatNode.rotation.clone() }
    : null;
  let hatOn = true;

  const custom = {};
  Object.entries(options.customMoves || {}).forEach(([name, def]) => {
    custom[name] = keyframeMove(def);
  });
  const known = (name) => GESTURES[name] || custom[name];
  const queue = [];
  let current = null;
  let time = 0;
  let talking = false;
  let flying = 0;
  let flyingTarget = 0;
  let lastShape = -10;
  let blinkIn = 2 + Math.random() * 3;
  let blink = 0;
  const mouth = Object.fromEntries(MOUTH.map((k) => [k, 0]));
  const target = Object.fromEntries(MOUTH.map((k) => [k, 0]));
  const mood = Object.fromEntries(MOODS.map((k) => [k, 0]));

  function next() {
    const item = queue.shift();
    const def = typeof item === 'string' ? known(item) : item;
    current = def ? { def, start: time } : null;
    // Which move plays, for people who build moves and for tests.
    canvas.dataset.playing =
      (item && (typeof item === 'string' ? item : item.name)) || '';
  }

  function update(dt) {
    time += dt;
    const p = new Pose();
    const o = { hipsY: 0, hat: 0 };
    Object.entries(REST).forEach(([name, r]) =>
      p.add(name, r.x || 0, r.y || 0, r.z || 0),
    );
    if (moves) {
      // Breathing and a slow sway.
      p.add(
        'spine',
        Math.sin(time * 1.2) * 0.012,
        Math.sin(time * 0.5) * 0.02,
        0,
      );
      p.add('chest', Math.sin(time * 1.2 + 0.5) * 0.018, 0, 0);
      p.add(
        'head',
        Math.sin(time * 0.7) * 0.025,
        Math.sin(time * 0.45) * 0.04,
        Math.sin(time * 0.6) * 0.015,
      );
    }
    flying += (flyingTarget - flying) * Math.min(1, dt * 4);
    if (flying > 0.01) {
      // Flying: arms out like wings, legs trailing, a bob in the air.
      const f = flying;
      p.add('leftUpperArm', 0, 0, 0.95 * f);
      p.add('rightUpperArm', 0, 0, -0.95 * f);
      p.add('leftLowerArm', 0, 0.2 * f, Math.sin(time * 6) * 0.15 * f);
      p.add('rightLowerArm', 0, -0.2 * f, -Math.sin(time * 6) * 0.15 * f);
      p.add('spine', 0.25 * f, 0, 0);
      p.add('leftUpperLeg', 0.35 * f, 0, 0);
      p.add('rightUpperLeg', 0.45 * f, 0, 0);
      o.hipsY += Math.sin(time * 3) * 0.02 * f;
    }
    let face = {};
    if (!current && queue.length) {
      next();
    }
    if (current) {
      const k = (time - current.start) / current.def.duration;
      if (k >= 1) {
        next();
      } else {
        current.def.pose(k, p, o, { ease, envelope, hand });
        face = current.def.face ? current.def.face(k) : {};
      }
    }
    BONES.forEach((name) => {
      const node = bone(name);
      if (node) {
        const r = p.r[name];
        node.rotation.set(r ? r.x : 0, r ? r.y : 0, r ? r.z : 0);
      }
    });
    if (hips) {
      hips.position.y = hipsY + o.hipsY;
    }
    if (hatNode) {
      const lift = o.hat || 0;
      hatNode.position.set(
        hatRest.position.x - 0.02 * lift,
        hatRest.position.y + 0.05 * lift,
        hatRest.position.z + 0.02 * lift,
      );
      hatNode.rotation.set(
        hatRest.rotation.x - 0.12 * lift,
        hatRest.rotation.y,
        hatRest.rotation.z + 0.2 * lift,
      );
      hatNode.scale.setScalar(hatOn ? 1 : 0.0001);
    }

    const expressions = vrm.expressionManager;
    if (expressions) {
      blinkIn -= dt;
      if (blinkIn <= 0) {
        blink = 0.16;
        blinkIn = 2.5 + Math.random() * 4;
      }
      blink = Math.max(0, blink - dt);
      const closing = blink > 0 ? Math.sin((blink / 0.16) * Math.PI) : 0;
      expressions.setValue('blink', Math.max(closing, face.blink || 0));
      if (face.blinkLeft !== undefined) {
        expressions.setValue('blinkLeft', face.blinkLeft);
      }
      MOODS.forEach((k) => {
        mood[k] += ((face[k] || 0) - mood[k]) * Math.min(1, dt * 8);
        expressions.setValue(k, mood[k]);
      });
      // With no word timing from the voice, a soft open and close.
      if (talking && time - lastShape > 0.35) {
        target.aa = 0.2 + 0.3 * Math.abs(Math.sin(time * 11));
      }
      MOUTH.forEach((k) => {
        mouth[k] += (target[k] - mouth[k]) * Math.min(1, dt * 18);
        target[k] *= talking ? 0.86 : 0.6;
        expressions.setValue(k, mouth[k]);
      });
    }
    vrm.update(dt);
    renderer.render(scene, camera);
  }

  const timer = new THREE.Timer();
  let running = false;
  const run = (on) => {
    if (on === running) {
      return;
    }
    running = on;
    renderer.setAnimationLoop(
      on
        ? (timestamp) => {
            timer.update(timestamp);
            update(Math.min(timer.getDelta(), 0.1));
          }
        : null,
    );
  };

  const resize = () => {
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(1, Math.round(rect.width));
    const height = Math.max(1, Math.round(rect.height));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    frame();
    if (!running) {
      update(0);
    }
  };
  const resizer = new ResizeObserver(resize);
  resizer.observe(canvas);
  // Draw only while the avatar is on screen.
  const watcher = new IntersectionObserver((entries) =>
    run(entries.some((e) => e.isIntersecting)),
  );
  watcher.observe(canvas);
  resize();
  run(true);

  return {
    setColor,
    colorParts() {
      // The parts and the color each shows now, as #rrggbb.
      return [...parts.entries()].map(([part, list]) => {
        const { material } = list[0];
        const glow = material.emissive && lum(material.emissive) > 0;
        return {
          part,
          hex: `#${(glow ? material.emissive : material.color).getHexString()}`,
        };
      });
    },
    gesture(name) {
      if (!moves || !known(name)) {
        return;
      }
      if (queue.length < 2) {
        queue.push(name);
      }
    },
    hat(on) {
      hatOn = on !== false;
      return Boolean(hatNode);
    },
    preview(move) {
      // A move that is not saved yet, played at once: the studio's preview.
      queue.length = 0;
      current = null;
      queue.push({ ...keyframeMove(move || {}), name: 'preview' });
    },
    talking(on) {
      talking = Boolean(on);
      if (!talking) {
        MOUTH.forEach((k) => {
          target[k] = 0;
        });
      }
    },
    mouth(shape) {
      if (MOUTH.includes(shape)) {
        target[shape] = 0.65 + Math.random() * 0.35;
        lastShape = time;
      }
    },
    flying(on) {
      flyingTarget = on && moves ? 1 : 0;
    },
    listening(on) {
      if (on) {
        this.gesture('listen');
      }
    },
    dispose() {
      run(false);
      resizer.disconnect();
      watcher.disconnect();
      VRMUtils.deepDispose(vrm.scene);
      renderer.dispose();
    },
  };
}
