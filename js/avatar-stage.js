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

// One hand to a target, and the props some moves show.
const REACH = {
  mouth: [1.8, -1.5, 1.0, 0.3],
  eyes: [1.65, -1.5, 1.0, -0.6],
  heart: [1.8, 0.15, 1.0, -0.6],
};
/**
 * One hand (right or left) to a target, by e (0..1); the left mirrors the right.
 * @param p
 * @param side
 * @param target
 * @param e
 */
function reach(p, side, target, e) {
  const [uy, uz, ly, lz] = REACH[target];
  const m = side === 'right' ? 1 : -1;
  p.add(`${side}UpperArm`, 0, m * uy * e, m * uz * e);
  p.add(`${side}LowerArm`, 0, m * ly * e, m * lz * e);
}

// ---- Props: little things that appear above the head during a gesture --------------------------

const propTextures = {};
function propTexture(kind) {
  if (propTextures[kind]) return propTextures[kind];
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d');
  g.lineJoin = 'round';
  g.lineCap = 'round';
  const outline = (fill) => {
    g.fillStyle = fill;
    g.fill();
    g.lineWidth = 7;
    g.strokeStyle = '#3a2030';
    g.stroke();
  };
  if (kind === 'bulb') {
    const glow = g.createRadialGradient(64, 54, 10, 64, 54, 62);
    glow.addColorStop(0, 'rgba(255,240,140,.9)');
    glow.addColorStop(1, 'rgba(255,240,140,0)');
    g.fillStyle = glow;
    g.fillRect(0, 0, 128, 128);
    g.beginPath();
    g.arc(64, 54, 30, Math.PI * 0.8, Math.PI * 2.2);
    g.lineTo(76, 92);
    g.lineTo(52, 92);
    g.closePath();
    outline('#ffe24d');
    g.beginPath();
    g.rect(50, 92, 28, 16);
    outline('#b9c2cc');
  } else if (kind === 'heart') {
    g.beginPath();
    g.moveTo(64, 108);
    g.bezierCurveTo(10, 72, 18, 20, 64, 42);
    g.bezierCurveTo(110, 20, 118, 72, 64, 108);
    outline('#ff4d7d');
  } else if (kind === 'star') {
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? 22 : 54;
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      g.lineTo(64 + r * Math.cos(a), 66 + r * Math.sin(a));
    }
    g.closePath();
    outline('#ffd23d');
  } else if (kind === 'note') {
    g.beginPath();
    g.ellipse(46, 96, 20, 15, -0.4, 0, Math.PI * 2);
    outline('#7a5cff');
    g.fillStyle = '#3a2030';
    g.fillRect(60, 22, 9, 76);
    g.beginPath();
    g.moveTo(64, 22);
    g.quadraticCurveTo(100, 34, 92, 64);
    g.lineWidth = 9;
    g.strokeStyle = '#3a2030';
    g.stroke();
  } else if (kind === 'thumb') {
    g.beginPath();
    g.roundRect(30, 56, 62, 54, 14);
    outline('#ffcf5a');
    g.beginPath();
    g.roundRect(38, 14, 24, 52, 12);
    outline('#ffcf5a');
    g.strokeStyle = '#3a2030';
    g.lineWidth = 4;
    [72, 86, 100].forEach((y) => {
      g.beginPath();
      g.moveTo(62, y);
      g.lineTo(90, y);
      g.stroke();
    });
  } else if (kind === 'cup') {
    g.beginPath();
    g.moveTo(30, 40);
    g.lineTo(90, 40);
    g.lineTo(82, 110);
    g.lineTo(38, 110);
    g.closePath();
    outline('#ffffff');
    g.beginPath();
    g.arc(94, 70, 16, -Math.PI / 2, Math.PI / 2);
    g.lineWidth = 9;
    g.strokeStyle = '#3a2030';
    g.stroke();
    g.fillStyle = '#c47a3a';
    g.fillRect(36, 46, 48, 10);
    g.strokeStyle = '#bbb';
    g.lineWidth = 4;
    [48, 64, 78].forEach((x) => {
      g.beginPath();
      g.moveTo(x, 34);
      g.quadraticCurveTo(x - 8, 22, x, 10);
      g.stroke();
    });
  } else if (kind === 'shh') {
    g.font = 'bold 54px sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineWidth = 8;
    g.strokeStyle = '#3a2030';
    g.strokeText('شش', 64, 54);
    g.fillStyle = '#5aa9ff';
    g.fillText('شش', 64, 54);
    g.font = 'bold 34px sans-serif';
    g.strokeText('shh', 64, 98);
    g.fillText('shh', 64, 98);
  } else if (kind === 'book') {
    g.beginPath();
    g.moveTo(10, 40);
    g.quadraticCurveTo(38, 28, 64, 42);
    g.lineTo(64, 104);
    g.quadraticCurveTo(38, 90, 10, 102);
    g.closePath();
    outline('#4f9dff');
    g.beginPath();
    g.moveTo(118, 40);
    g.quadraticCurveTo(90, 28, 64, 42);
    g.lineTo(64, 104);
    g.quadraticCurveTo(90, 90, 118, 102);
    g.closePath();
    outline('#ff7aa8');
    g.strokeStyle = '#ffffffaa';
    g.lineWidth = 3;
    [56, 66, 76].forEach((y) => {
      g.beginPath();
      g.moveTo(20, y);
      g.lineTo(54, y + 4);
      g.stroke();
      g.beginPath();
      g.moveTo(108, y);
      g.lineTo(74, y + 4);
      g.stroke();
    });
  } else if (kind === 'chalk') {
    // A stick of chalk held at an angle, with a little dust where it touches the board.
    g.save();
    g.translate(64, 64);
    g.rotate(-0.75);
    g.beginPath();
    g.roundRect(-10, -50, 20, 84, 6);
    outline('#fffdf5');
    g.beginPath();
    g.rect(-10, -50, 20, 16);
    g.fillStyle = '#ffe066';
    g.fill();
    g.restore();
    g.fillStyle = '#ffffffcc';
    [
      [20, 112, 5],
      [34, 120, 3.5],
      [10, 120, 3],
      [44, 108, 3],
    ].forEach(([x, y, r]) => {
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
    });
  } else if (kind === 'magnifier') {
    g.beginPath();
    g.moveTo(74, 74);
    g.lineTo(112, 112);
    g.lineWidth = 18;
    g.strokeStyle = '#8a5a2b';
    g.stroke();
    g.beginPath();
    g.arc(52, 52, 34, 0, Math.PI * 2);
    g.fillStyle = 'rgba(190,230,255,.55)';
    g.fill();
    g.lineWidth = 10;
    g.strokeStyle = '#3a2030';
    g.stroke();
    g.beginPath();
    g.arc(42, 42, 10, Math.PI, Math.PI * 1.5);
    g.lineWidth = 5;
    g.strokeStyle = '#fff';
    g.stroke();
  } else if (kind === 'telescope') {
    g.save();
    g.translate(64, 64);
    g.rotate(-0.6);
    g.beginPath();
    g.rect(-56, -12, 70, 24);
    outline('#3d6fd8');
    g.beginPath();
    g.rect(14, -17, 42, 34);
    outline('#f2c14e');
    g.beginPath();
    g.rect(-62, -9, 8, 18);
    outline('#222');
    g.restore();
  } else if (kind === 'globe') {
    g.beginPath();
    g.arc(64, 60, 44, 0, Math.PI * 2);
    outline('#4fb3ff');
    g.fillStyle = '#5cc46a';
    [
      [48, 44, 16, 11],
      [78, 70, 18, 13],
      [70, 38, 9, 7],
      [44, 78, 10, 8],
    ].forEach(([x, y, rx, ry]) => {
      g.beginPath();
      g.ellipse(x, y, rx, ry, 0.4, 0, Math.PI * 2);
      g.fill();
    });
    g.beginPath();
    g.moveTo(40, 112);
    g.lineTo(88, 112);
    g.lineWidth = 8;
    g.strokeStyle = '#8a5a2b';
    g.stroke();
  } else if (kind === 'rocket') {
    g.beginPath();
    g.moveTo(64, 8);
    g.quadraticCurveTo(92, 40, 84, 88);
    g.lineTo(44, 88);
    g.quadraticCurveTo(36, 40, 64, 8);
    outline('#f0f0f6');
    g.beginPath();
    g.arc(64, 46, 10, 0, Math.PI * 2);
    outline('#4fb3ff');
    g.beginPath();
    g.moveTo(44, 70);
    g.lineTo(26, 96);
    g.lineTo(46, 88);
    outline('#ff4d6d');
    g.beginPath();
    g.moveTo(84, 70);
    g.lineTo(102, 96);
    g.lineTo(82, 88);
    outline('#ff4d6d');
    g.beginPath();
    g.moveTo(52, 90);
    g.quadraticCurveTo(64, 126, 76, 90);
    outline('#ffb12b');
  } else if (kind === 'atom') {
    g.lineWidth = 6;
    g.strokeStyle = '#7a5cff';
    [0, Math.PI / 3, -Math.PI / 3].forEach((a) => {
      g.beginPath();
      g.ellipse(64, 64, 52, 18, a, 0, Math.PI * 2);
      g.stroke();
    });
    g.beginPath();
    g.arc(64, 64, 11, 0, Math.PI * 2);
    outline('#ff4d6d');
  } else if (kind === 'swirl') {
    g.beginPath();
    for (let i = 0; i < 140; i++) {
      const a = i * 0.16;
      const r = 4 + i * 0.36;
      g.lineTo(64 + r * Math.cos(a), 64 + r * Math.sin(a));
    }
    g.lineWidth = 9;
    g.strokeStyle = '#7a5cff';
    g.stroke();
  } else if (kind === 'puff') {
    g.beginPath();
    [
      [44, 70, 24],
      [70, 58, 28],
      [88, 78, 22],
      [60, 84, 22],
    ].forEach(([x, y, r]) => {
      g.moveTo(x + r, y);
      g.arc(x, y, r, 0, Math.PI * 2);
    });
    outline('#e7e7ee');
  } else {
    const text = { zzz: 'Z', question: '?', exclaim: '!' }[kind] || '?';
    const color =
      { zzz: '#5aa9ff', question: '#a05cff', exclaim: '#ff4d4d' }[kind] ||
      '#333';
    g.font = 'bold 104px sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineWidth = 10;
    g.strokeStyle = '#3a2030';
    g.strokeText(text, 64, 70);
    g.fillStyle = color;
    g.fillText(text, 64, 70);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  propTextures[kind] = tex;
  return tex;
}

// A prop held in a hand: at the hand, a little in front; a launched one flies up and away.
function heldPlace(prop, t) {
  const fade = envelope(t, 0.12, 0.2);
  if (prop.launch) {
    const k = Math.max(0, (t - 0.4) / 0.6);
    return {
      x: 0,
      y: (prop.lift || 0.05) + k * k * 1.6,
      z: 0.08,
      s: 0.2,
      o: fade,
    };
  }
  return { x: 0, y: prop.lift || 0.04, z: 0.12, s: 0.22, o: fade };
}

// Where the i-th of n props is at time t (0..1), relative to the side of the head at brow height
// (above the head would be off the top of a full-body view), and how big and how visible it is.
function propPlace(kind, t, i, n) {
  const fade = envelope(t, 0.15, 0.25);
  const phase = i / n;
  if (kind === 'zzz' || kind === 'heart' || kind === 'note') {
    const k = (t * 1.6 + phase) % 1;
    const side = kind === 'zzz' || i % 2 ? 1 : -1;
    return {
      x: side * (0.3 + 0.12 * k),
      y: -0.05 + 0.3 * k,
      z: 0.05,
      s: kind === 'zzz' ? 0.08 + 0.1 * k : 0.12,
      o: fade * Math.sin(Math.PI * k),
    };
  }
  if (kind === 'puff') {
    const k = (t * 2 + phase) % 1;
    return {
      x: (i % 2 ? 1 : -1) * (0.22 + 0.08 * k),
      y: 0.15 + 0.25 * k,
      z: 0.05,
      s: 0.08 + 0.1 * k,
      o: envelope(t, 0.1, 0.25) * Math.sin(Math.PI * k),
    };
  }
  if (kind === 'star' || kind === 'swirl') {
    const a = phase * Math.PI * 2 + t * Math.PI * (kind === 'swirl' ? 6 : 3);
    return {
      x: Math.cos(a) * 0.36,
      y: -0.05 + 0.1 * Math.sin(a * 2),
      z: Math.sin(a) * 0.36,
      s: 0.09,
      o: fade,
    };
  }
  // bulb, question, exclaim: one, just above the head, bobbing.
  return {
    x: 0.34,
    y: 0.02 + 0.03 * Math.sin(t * Math.PI * 6),
    z: 0.05,
    s: 0.16 * (0.6 + 0.4 * Math.min(1, t * 6)),
    o: fade,
  };
}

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
  // More body moves, and the props some of them show.
  cheer: {
    duration: 2.2,
    pose(t, p, o) {
      const e = envelope(t, 0.15, 0.2);
      const pump = Math.sin(t * Math.PI * 8) * 0.15 * e;
      p.add('leftUpperArm', 0, 0, 2.3 * e + pump);
      p.add('rightUpperArm', 0, 0, -2.3 * e - pump);
      p.add('leftLowerArm', 0, 0, 0.3 * e);
      p.add('rightLowerArm', 0, 0, -0.3 * e);
      p.add('head', -0.15 * e, 0, 0);
      o.hipsY += Math.abs(Math.sin(t * Math.PI * 4)) * 0.06 * e;
    },
  },
  dance: {
    duration: 5,
    pose(t, p, o) {
      const e = envelope(t, 0.08, 0.1);
      const beat = t * Math.PI * 10;
      o.hipsX += Math.sin(beat) * 0.06 * e;
      o.hipsY += Math.abs(Math.sin(beat)) * 0.04 * e - 0.03 * e;
      p.add(
        'hips',
        0,
        Math.sin(beat / 2) * 0.25 * e,
        Math.sin(beat) * 0.08 * e,
      );
      p.add('spine', 0, 0, -Math.sin(beat) * 0.12 * e);
      p.add('chest', 0, -Math.sin(beat / 2) * 0.15 * e, 0);
      p.add('head', 0, 0, Math.sin(beat) * 0.12 * e);
      p.add('leftUpperArm', 0, -0.4 * e, 0.6 * e + Math.sin(beat) * 0.5 * e);
      p.add('rightUpperArm', 0, 0.4 * e, -0.6 * e + Math.sin(beat) * 0.5 * e);
      p.add('leftLowerArm', 0, -1.2 * e, 0);
      p.add('rightLowerArm', 0, 1.2 * e, 0);
      p.add('leftUpperLeg', 0, 0, Math.max(0, Math.sin(beat)) * 0.15 * e);
      p.add('rightUpperLeg', 0, 0, -Math.max(0, -Math.sin(beat)) * 0.15 * e);
    },
  },
  draw: {
    duration: 1.3,
    pose(t, p) {
      const e = envelope(t, 0.14, 0.2);
      const s = Math.sin(t * Math.PI * 7);
      p.add('rightUpperArm', 0, 0.85 * e, -1.15 * e);
      p.add(
        'rightLowerArm',
        0,
        (-0.3 + 0.3 * s) * e,
        0.12 * Math.cos(t * Math.PI * 7) * e,
      );
      p.add('rightHand', 0.35 * s * e, 0, 0);
      p.add('head', 0.04 * e, -0.2 * e + 0.05 * s * e, 0.05 * e);
      p.add('spine', 0.05 * e, -0.08 * e, 0);
    },
    face: (t) => ({ happy: 0.25 * envelope(t) }),
    prop: { kind: 'chalk', n: 1, anchor: 'rhand' },
  },
  // drawbig: a wide sweep of the whole arm (a backdrop, a big shape, a picture going on).,
  drawbig: {
    duration: 1.8,
    pose(t, p) {
      const e = envelope(t, 0.12, 0.2);
      const sw = Math.sin(t * Math.PI * 3);
      p.add('rightUpperArm', 0, (0.45 + 0.45 * sw) * e, -1.25 * e);
      p.add('rightLowerArm', 0, (-0.15 + 0.2 * sw) * e, 0);
      p.add('leftUpperArm', 0, -0.2 * e, 0.35 * e);
      p.add('head', 0.03 * e, (-0.15 - 0.15 * sw) * e, 0.04 * e);
      p.add('spine', 0.08 * e, -0.16 * sw * e, 0);
    },
    face: (t) => ({ happy: 0.3 * envelope(t) }),
    prop: { kind: 'chalk', n: 1, anchor: 'rhand' },
  },
  // dab: quick taps (a dot, a star, a tick).,
  dab: {
    duration: 0.9,
    pose(t, p) {
      const e = envelope(t, 0.12, 0.2);
      const d = Math.abs(Math.sin(t * Math.PI * 4));
      p.add('rightUpperArm', 0, 0.9 * e, -1.1 * e);
      p.add('rightLowerArm', 0, (-0.1 - 0.35 * d) * e, 0);
      p.add('head', 0.04 * e, -0.15 * e, 0);
    },
    prop: { kind: 'chalk', n: 1, anchor: 'rhand' },
  },
  // ---- Moves from the show (from its frames: episodes 2, 13, 14, 22, 26, 27, 28, 45) ---------------
  // Her hair-arms flung out wide like wings, mouth wide open: astonished (episode 22).,
  wings: {
    duration: 2.2,
    pose(t, p, o) {
      const e = envelope(t, 0.12, 0.25);
      const flap = Math.sin(t * Math.PI * 6) * 0.15;
      p.add('leftUpperArm', 0, -0.2 * e, (1.0 + flap) * e);
      p.add('rightUpperArm', 0, 0.2 * e, (-1.0 - flap) * e);
      p.add('leftLowerArm', 0, 0, 0.3 * e);
      p.add('rightLowerArm', 0, 0, -0.3 * e);
      p.add('head', -0.12 * e, 0, 0);
      o.hipsY += 0.05 * e;
      o.mouth = Math.max(o.mouth || 0, 0.8 * e);
    },
    face: (t) => ({ surprised: 0.9 * envelope(t, 0.1, 0.2), happy: 0 }),
  },
  // One hair-arm shooting out to catch something far away, then pulling it back (episodes 2, 14).,
  grab: {
    duration: 1.8,
    pose(t, p, o) {
      // Up, held, and down: the smaller of the rise and the fall.
      const out = Math.min(
        ease(Math.min(1, t / 0.35)),
        1 - ease(Math.min(1, Math.max(0, (t - 0.55) / 0.45))),
      );
      p.add('rightUpperArm', 0, 1.35 * out, -1.2 * out);
      p.add('rightLowerArm', 0, -0.1 * out, 0);
      p.add('rightHand', 0, 0, t > 0.35 && t < 0.6 ? -0.6 : 0);
      p.add('spine', 0.15 * out, -0.25 * out, 0);
      p.add('head', 0, -0.25 * out, 0);
      o.hipsZ += 0.06 * out;
    },
    face: (t) => ({ surprised: t < 0.4 ? 0.5 : 0, happy: t > 0.6 ? 0.8 : 0.2 }),
  },
  // Holding something up in both hair-hands to show it (episode 45, a telephone and a computer).,
  holdup: {
    duration: 2.6,
    pose(t, p, o) {
      const e = envelope(t, 0.2, 0.25);
      p.add('leftUpperArm', 0, -0.6 * e, 1.6 * e);
      p.add('rightUpperArm', 0, 0.6 * e, -1.6 * e);
      p.add('leftLowerArm', 0, -0.5 * e, 0);
      p.add('rightLowerArm', 0, 0.5 * e, 0);
      p.add('head', -0.15 * e, 0, 0);
      o.hipsY += 0.03 * Math.sin(t * Math.PI * 2) * e;
    },
    face: (t) => ({ happy: 0.8 * envelope(t) }),
    prop: { kind: 'globe', n: 1, anchor: 'hands' },
  },
  // Turning golden and shining, with stars round her (episode 27).,
  shine: {
    duration: 3.2,
    pose(t, p, o) {
      const e = envelope(t, 0.25, 0.3);
      p.add('leftUpperArm', 0, -0.2 * e, 1.3 * e);
      p.add('rightUpperArm', 0, 0.2 * e, -1.3 * e);
      p.add('head', -0.1 * e, 0, 0);
      o.hipsY += 0.08 * e;
    },
    face: (t) => ({ happy: 1 * envelope(t), relaxed: 0.5 * envelope(t) }),
    glow: (t) => envelope(t, 0.25, 0.3),
    prop: { kind: 'star', n: 4 },
  },
  // Dangling like a little mop, as if lifted by a hand, legs swinging (episodes 26, 28).,
  dangle: {
    duration: 2.6,
    pose(t, p, o) {
      const e = envelope(t, 0.2, 0.25);
      const sw = Math.sin(t * Math.PI * 4) * e;
      p.add('leftUpperArm', 0, 0, 2.3 * e);
      p.add('rightUpperArm', 0, 0, -2.3 * e);
      p.add('leftUpperLeg', 0.25 * sw, 0, 0);
      p.add('rightUpperLeg', -0.25 * sw, 0, 0);
      p.add('leftLowerLeg', 0.3 * e, 0, 0);
      p.add('rightLowerLeg', 0.3 * e, 0, 0);
      p.add('hips', 0, 0, 0.12 * sw);
      p.add('head', 0.1 * e, 0, -0.05 * sw);
      o.hipsY += 0.18 * e;
    },
    face: (t) => ({ happy: 0.6, surprised: 0.3 * envelope(t) }),
  },
  // A great shout, one eye squeezed shut, mouth as wide as it goes (episode 13).,
  shout: {
    duration: 1.6,
    pose(t, p, o) {
      const e = envelope(t, 0.12, 0.3);
      p.add('head', -0.22 * e, 0, 0.08 * e);
      p.add('spine', -0.1 * e, 0, 0);
      p.add('leftUpperArm', 0, 0, 0.5 * e);
      p.add('rightUpperArm', 0, 0, -0.5 * e);
      o.mouth = Math.max(o.mouth || 0, 1 * e);
    },
    face: (t) => ({
      blinkLeft: envelope(t, 0.1, 0.25),
      angry: 0.3 * envelope(t),
      happy: 0,
    }),
  },
  // Not pleased: eyes half shut, mouth a flat line, a little huff (episode 45).,
  grumpy: {
    duration: 2.4,
    pose(t, p, o) {
      const e = envelope(t, 0.2, 0.25);
      p.add('head', 0.08 * e, 0.15 * e, -0.08 * e);
      p.add('leftUpperArm', 0, -0.4 * e, 0.3 * e);
      p.add('rightUpperArm', 0, 0.4 * e, -0.3 * e);
      o.hipsY -= 0.02 * e;
    },
    face: (t) => ({
      relaxed: 0.9 * envelope(t),
      angry: 0.4 * envelope(t),
      happy: 0,
    }),
  },
  // Working a window with her hand, like a touch screen in the air.
  // Scrolling down: the right hand rises, presses, and draws upward, as a finger drags a page up.,
  swipedown: {
    duration: 1.3,
    pose(t, p) {
      const e = envelope(t, 0.2, 0.25);
      const drag = Math.min(1, Math.max(0, (t - 0.3) / 0.5));
      p.add('rightUpperArm', 0, 1.0 * e, (-0.5 - 0.7 * ease(drag)) * e);
      p.add('rightLowerArm', 0, 0.6 * e, 0);
      p.add('head', -0.08 * e, -0.15 * e, 0);
    },
  },
  // Scrolling up: the same hand starts high and draws downward.,
  swipeup: {
    duration: 1.3,
    pose(t, p) {
      const e = envelope(t, 0.2, 0.25);
      const drag = Math.min(1, Math.max(0, (t - 0.3) / 0.5));
      p.add('rightUpperArm', 0, 1.0 * e, (-1.2 + 0.7 * ease(drag)) * e);
      p.add('rightLowerArm', 0, 0.6 * e, 0);
      p.add('head', 0.06 * e, -0.15 * e, 0);
    },
  },
  // A tap: one finger forward, a quick press, back.,
  tap: {
    duration: 0.9,
    pose(t, p) {
      const e = envelope(t, 0.25, 0.3);
      const press = Math.sin(
        Math.min(1, Math.max(0, (t - 0.3) / 0.35)) * Math.PI,
      );
      p.add('rightUpperArm', 0, (1.1 + 0.25 * press) * e, -0.9 * e);
      p.add('rightLowerArm', 0, (0.3 - 0.25 * press) * e, 0);
      p.add('head', 0.05 * press, 0, 0);
    },
  },
  // Making something bigger: both hands together in front, then spread wide, as on a touch screen.,
  widen: {
    duration: 1.4,
    pose(t, p) {
      const e = envelope(t, 0.15, 0.25);
      const open = ease(Math.min(1, Math.max(0, (t - 0.3) / 0.5)));
      p.add('leftUpperArm', 0, (-1.2 + 0.7 * open) * e, (0.5 + 0.5 * open) * e);
      p.add(
        'rightUpperArm',
        0,
        (1.2 - 0.7 * open) * e,
        (-0.5 - 0.5 * open) * e,
      );
    },
    face: () => ({ happy: 0.6 }),
  },
  // Making something smaller: hands wide apart, then together.,
  narrow: {
    duration: 1.4,
    pose(t, p) {
      const e = envelope(t, 0.15, 0.25);
      const close = ease(Math.min(1, Math.max(0, (t - 0.3) / 0.5)));
      p.add(
        'leftUpperArm',
        0,
        (-0.5 - 0.7 * close) * e,
        (1.0 - 0.5 * close) * e,
      );
      p.add(
        'rightUpperArm',
        0,
        (0.5 + 0.7 * close) * e,
        (-1.0 + 0.5 * close) * e,
      );
    },
  },
  // Both hands thrust forward, as if pushing something away: how she sends a screen off the stage.,
  push: {
    duration: 1.4,
    pose(t, p, o) {
      const wind = t < 0.35 ? envelope(t / 0.35, 0.6, 0) : 0;
      const shove = t >= 0.3 ? envelope((t - 0.3) / 0.7, 0.15, 0.55) : 0;
      p.add(
        'leftUpperArm',
        0,
        -1.25 * shove - 0.5 * wind,
        0.35 * shove + 0.2 * wind,
      );
      p.add(
        'rightUpperArm',
        0,
        1.25 * shove + 0.5 * wind,
        -0.35 * shove - 0.2 * wind,
      );
      p.add('leftLowerArm', 0, -1.1 * wind, 0);
      p.add('rightLowerArm', 0, 1.1 * wind, 0);
      p.add('spine', -0.12 * wind + 0.2 * shove, 0, 0);
      p.add('head', 0.08 * shove, 0, 0);
      o.hipsZ += 0.12 * shove - 0.05 * wind;
    },
    face: (t) => ({ happy: 0.5, surprised: t > 0.35 && t < 0.6 ? 0.4 : 0 }),
  },
  jump: {
    duration: 1.2,
    pose(t, p, o) {
      const crouch = t < 0.25 ? envelope(t / 0.25, 0.5, 0.5) : 0;
      const air =
        t >= 0.25 && t < 0.75 ? Math.sin(((t - 0.25) / 0.5) * Math.PI) : 0;
      o.hipsY += air * 0.25 - crouch * 0.08;
      p.add('leftUpperLeg', -0.6 * crouch, 0, 0);
      p.add('rightUpperLeg', -0.6 * crouch, 0, 0);
      p.add('leftLowerLeg', 1.0 * crouch, 0, 0);
      p.add('rightLowerLeg', 1.0 * crouch, 0, 0);
      p.add('leftUpperArm', 0, 0, 1.4 * air);
      p.add('rightUpperArm', 0, 0, -1.4 * air);
    },
  },
  sad: {
    duration: 3,
    pose(t, p, o) {
      const e = envelope(t, 0.25, 0.3);
      p.add('head', 0.35 * e, 0, 0.06 * e);
      p.add('neck', 0.1 * e, 0, 0);
      p.add('spine', 0.12 * e, 0, 0);
      p.add('leftShoulder', 0, 0, -0.12 * e);
      p.add('rightShoulder', 0, 0, 0.12 * e);
      p.add('leftUpperArm', 0, -0.15 * e, -0.1 * e);
      p.add('rightUpperArm', 0, 0.15 * e, 0.1 * e);
      o.hipsY -= 0.03 * e;
    },
    face: (t) => ({ sad: envelope(t, 0.2, 0.3), happy: 0 }),
  },
  laugh: {
    duration: 2.2,
    pose(t, p, o) {
      const e = envelope(t, 0.1, 0.2);
      const bounce = Math.abs(Math.sin(t * Math.PI * 9));
      p.add('head', (-0.22 + 0.06 * bounce) * e, 0, 0);
      p.add('chest', -0.08 * e, 0, 0);
      p.add('leftShoulder', 0, 0, 0.12 * bounce * e);
      p.add('rightShoulder', 0, 0, -0.12 * bounce * e);
      p.add('leftUpperArm', 0, -0.55 * e, 0.2 * e);
      p.add('rightUpperArm', 0, 0.55 * e, -0.2 * e);
      p.add('leftLowerArm', 0, -1.3 * e, 0);
      p.add('rightLowerArm', 0, 1.3 * e, 0);
      o.hipsY += 0.02 * bounce * e;
      o.mouth = Math.max(o.mouth || 0, (0.55 + 0.4 * bounce) * e);
    },
    face: (t) => ({ happy: envelope(t, 0.08, 0.2) }),
  },
  sleep: {
    duration: 6,
    pose(t, p, o) {
      const e = envelope(t, 0.12, 0.12);
      const breath = Math.sin(t * Math.PI * 2 * 1.5);
      p.add('head', 0.38 * e, 0, 0.22 * e);
      p.add('neck', 0.1 * e, 0, 0);
      p.add('spine', 0.1 * e, 0, 0);
      p.add('chest', 0.04 * breath * e, 0, 0);
      p.add('leftUpperArm', 0, 0, -0.15 * e);
      p.add('rightUpperArm', 0, 0, 0.15 * e);
      o.hipsY -= 0.03 * e;
    },
    face: (t) => ({
      blink: envelope(t, 0.06, 0.08),
      relaxed: envelope(t, 0.1, 0.1),
      happy: 0,
    }),
    prop: { kind: 'zzz', n: 3 },
  },
  fly: {
    duration: 4.5,
    pose(t, p, o) {
      const e = envelope(t, 0.12, 0.18);
      const a = t * Math.PI * 2;
      // Wide enough to read as flying, narrow enough to stay in the frame.
      o.hipsX += Math.sin(a) * 0.26 * e;
      o.hipsZ += Math.sin(2 * a) * 0.15 * e;
      o.hipsY += (0.12 + 0.06 * Math.sin(3 * a)) * e;
      p.add('hips', 0.25 * e, Math.cos(a) * 0.9 * e, -Math.cos(a) * 0.35 * e);
      p.add('leftUpperArm', 0, 0, (0.9 + Math.sin(a * 4) * 0.15) * e);
      p.add('rightUpperArm', 0, 0, -(0.9 + Math.sin(a * 4) * 0.15) * e);
      p.add('leftUpperLeg', 0.4 * e, 0, 0);
      p.add('rightUpperLeg', 0.4 * e, 0, 0);
    },
    face: (t) => ({ happy: 0.6 * envelope(t) }),
  },
  swim: {
    // The show's own flying pose: lying along the air across the screen, arms ahead, paddling.
    duration: 4,
    pose(t, p, o) {
      const e = envelope(t, 0.15, 0.2);
      const stroke = Math.sin(t * Math.PI * 2 * 3);
      p.add('hips', 0, 0, 1.25 * e);
      p.add('head', -0.15 * e, 0, -0.95 * e);
      p.add('leftUpperArm', 0, 0, (1.9 + 0.4 * stroke) * e);
      p.add('rightUpperArm', 0, 0, -(1.9 - 0.4 * stroke) * e);
      p.add('leftUpperLeg', 0, 0, 0.1 * e);
      p.add('rightUpperLeg', 0, 0, -0.1 * e);
      o.hipsY += 0.35 * e;
      o.hipsX += (Math.sin(t * Math.PI * 2) * 0.25 - 0.15) * e;
    },
    face: (t) => ({ happy: 0.7 * envelope(t) }),
  },
  spin: {
    duration: 1.6,
    pose(t, p, o) {
      const lift = Math.sin(Math.PI * t);
      p.add('hips', 0, Math.PI * 2 * ease(t), 0);
      p.add('leftUpperArm', 0, 0, 0.8 * lift);
      p.add('rightUpperArm', 0, 0, -0.8 * lift);
      o.hipsY += 0.08 * lift;
    },
    face: (t) => ({ happy: Math.sin(Math.PI * t) }),
    prop: { kind: 'star', n: 3 },
  },
  flip: {
    duration: 1.5,
    pose(t, p, o) {
      const crouch = t < 0.2 ? envelope(t / 0.2, 0.5, 0.5) : 0;
      const k = Math.min(1, Math.max(0, (t - 0.2) / 0.6));
      const air = t >= 0.2 && t < 0.8 ? Math.sin(k * Math.PI) : 0;
      p.add('hips', -Math.PI * 2 * ease(k), 0, 0);
      p.add('leftUpperArm', 0, 0, 1.6 * air);
      p.add('rightUpperArm', 0, 0, -1.6 * air);
      p.add('leftUpperLeg', -0.6 * crouch, 0, 0);
      p.add('rightUpperLeg', -0.6 * crouch, 0, 0);
      o.hipsY += air * 0.62 - crouch * 0.06;
    },
    face: (t) => ({ surprised: 0.5 * Math.sin(Math.PI * t), happy: 0.5 }),
  },
  look: {
    duration: 3,
    pose(t, p) {
      const e = envelope(t, 0.1, 0.2);
      const yaw = Math.sin(t * Math.PI * 2) * 0.75 * e;
      p.add('head', 0, yaw, 0);
      p.add('neck', 0, 0.3 * yaw, 0);
      p.add('chest', 0, 0.15 * yaw, 0);
      p.add('rightUpperArm', 0, 0.7 * e, -1.6 * e);
      p.add('rightLowerArm', 0, 1.9 * e, 0);
    },
    face: (t) => ({ surprised: 0.2 * envelope(t) }),
  },
  love: {
    duration: 2.6,
    pose(t, p, o) {
      const e = envelope(t, 0.2, 0.25);
      p.add('leftUpperArm', 0, -0.75 * e, 0.45 * e);
      p.add('rightUpperArm', 0, 0.75 * e, -0.45 * e);
      p.add('leftLowerArm', 0, -1.5 * e, 0);
      p.add('rightLowerArm', 0, 1.5 * e, 0);
      p.add('head', 0, 0, 0.15 * Math.sin(t * Math.PI * 2) * e);
      p.add('hips', 0, 0, 0.05 * Math.sin(t * Math.PI * 2) * e);
      o.hipsY += 0.02 * e;
    },
    face: (t) => ({ happy: envelope(t), relaxed: 0.3 * envelope(t) }),
    prop: { kind: 'heart', n: 3 },
  },
  peekaboo: {
    duration: 2.8,
    pose(t, p, o) {
      // Hands up over the eyes, held, and away: the smaller of the two.
      const cover = Math.min(
        ease(Math.min(1, t / 0.15)),
        1 - ease(Math.min(1, Math.max(0, (t - 0.6) / 0.12))),
      );
      const open = t > 0.6 ? envelope((t - 0.6) / 0.4, 0.15, 0.4) : 0;
      p.add('leftUpperArm', 0, -1.1 * cover, 1.25 * cover + 1.6 * open);
      p.add('rightUpperArm', 0, 1.1 * cover, -1.25 * cover - 1.6 * open);
      p.add('leftLowerArm', 0, -1.9 * cover, 0);
      p.add('rightLowerArm', 0, 1.9 * cover, 0);
      p.add('head', 0.1 * cover, 0, 0);
      o.hipsY += 0.05 * open;
    },
    face: (t) => ({
      happy: t > 0.6 ? 1 : 0.3,
      blink: t > 0.1 && t < 0.6 ? 0.9 : 0,
    }),
  },
  dizzy: {
    duration: 3,
    pose(t, p, o) {
      const e = envelope(t, 0.12, 0.25);
      const a = t * Math.PI * 2 * 3;
      p.add('head', 0.15 * Math.sin(a) * e, 0, 0.25 * Math.cos(a) * e);
      p.add('neck', 0.06 * Math.sin(a) * e, 0, 0.08 * Math.cos(a) * e);
      p.add('hips', 0, 0, 0.12 * Math.sin(a * 0.5) * e);
      p.add('leftUpperArm', 0, 0, 0.25 * Math.sin(a * 1.3) * e);
      p.add('rightUpperArm', 0, 0, -0.25 * Math.sin(a * 1.3 + 1) * e);
      o.hipsX += 0.06 * Math.sin(a * 0.5) * e;
    },
    face: (t) => ({
      surprised: 0.3 * envelope(t),
      relaxed: 0.5 * envelope(t),
      happy: 0,
    }),
    prop: { kind: 'swirl', n: 3 },
  },
  yawn: {
    duration: 2.8,
    pose(t, p, o) {
      const y = envelope(t, 0.3, 0.3);
      p.add('leftUpperArm', 0, 0, 1.6 * y);
      p.add('rightUpperArm', 0, 0, -1.6 * y);
      p.add('leftLowerArm', 0, 0, 0.8 * y);
      p.add('rightLowerArm', 0, 0, -0.8 * y);
      p.add('head', -0.25 * y, 0, 0.05 * y);
      p.add('chest', -0.1 * y, 0, 0);
      o.mouth = Math.max(o.mouth || 0, 0.95 * y);
    },
    face: (t) => ({
      blink: 0.85 * envelope(t, 0.3, 0.3),
      relaxed: 0.6 * envelope(t),
      happy: 0,
    }),
  },
  shy: {
    duration: 2.8,
    pose(t, p) {
      const e = envelope(t, 0.2, 0.25);
      // Hands to her cheeks.
      reach(p, 'right', 'eyes', e * 0.9);
      reach(p, 'left', 'eyes', e * 0.9);
      p.add('head', 0.25 * e, 0, 0.15 * Math.sin(t * Math.PI * 2) * e);
      p.add('hips', 0, 0.2 * Math.sin(t * Math.PI * 2) * e, 0);
    },
    face: (t) => ({ happy: 0.6 * envelope(t), relaxed: 0.5 * envelope(t) }),
    prop: { kind: 'heart', n: 1 },
  },
  angry: {
    // Hands on hips, a stamp, a pout, and steam.
    duration: 2.4,
    pose(t, p, o) {
      const e = envelope(t, 0.15, 0.25);
      p.add('leftUpperArm', 0, 0.3 * e, 0.6 * e);
      p.add('rightUpperArm', 0, -0.3 * e, -0.6 * e);
      p.add('leftLowerArm', 0, 1.6 * e, 0);
      p.add('rightLowerArm', 0, -1.6 * e, 0);
      p.add('head', 0.1 * e, 0, 0);
      p.add('spine', 0.1 * e, 0, 0);
      o.hipsY += 0.03 * Math.abs(Math.sin(t * Math.PI * 6)) * e;
    },
    face: (t) => ({ angry: envelope(t, 0.12, 0.25), happy: 0 }),
    prop: { kind: 'puff', n: 2 },
  },
  proud: {
    duration: 2.4,
    pose(t, p) {
      const e = envelope(t, 0.2, 0.25);
      p.add('leftUpperArm', 0, 0.3 * e, 0.6 * e);
      p.add('rightUpperArm', 0, -0.3 * e, -0.6 * e);
      p.add('leftLowerArm', 0, 1.6 * e, 0);
      p.add('rightLowerArm', 0, -1.6 * e, 0);
      p.add('head', -0.25 * e, 0, 0);
      p.add('chest', -0.15 * e, 0, 0);
    },
    face: (t) => ({ happy: 0.7 * envelope(t), relaxed: 0.5 * envelope(t) }),
    prop: { kind: 'star', n: 1 },
  },
  read: {
    duration: 5,
    pose(t, p) {
      const e = envelope(t, 0.15, 0.15);
      p.add('leftUpperArm', 0, -0.8 * e, 0.5 * e);
      p.add('rightUpperArm', 0, 0.8 * e, -0.5 * e);
      p.add('leftLowerArm', 0, -1.3 * e, 0);
      p.add('rightLowerArm', 0, 1.3 * e, 0);
      p.add('head', 0.25 * e, 0.12 * Math.sin(t * Math.PI * 4) * e, 0);
    },
    face: (t) => ({ relaxed: 0.4 * envelope(t), happy: 0.4 }),
    prop: { kind: 'book', n: 1, anchor: 'hands' },
  },
  magnify: {
    duration: 4,
    pose(t, p) {
      const e = envelope(t, 0.15, 0.2);
      p.add('rightUpperArm', 0, 0.6 * e, -1.4 * e);
      p.add('rightLowerArm', 0, 1.2 * e, 0);
      p.add('head', 0.1 * e, 0.35 * Math.sin(t * Math.PI * 2) * e, 0);
      p.add('spine', 0.1 * e, 0, 0);
    },
    face: (t) => ({ surprised: 0.3 * envelope(t) }),
    prop: { kind: 'magnifier', n: 1, anchor: 'rhand' },
  },
  telescope: {
    duration: 4,
    pose(t, p) {
      const e = envelope(t, 0.15, 0.2);
      p.add('rightUpperArm', 0, 0.5 * e, -1.5 * e);
      p.add('rightLowerArm', 0, 1.6 * e, 0);
      p.add('leftUpperArm', 0, -0.7 * e, 1.2 * e);
      p.add('leftLowerArm', 0, -1.6 * e, 0);
      p.add('head', -0.35 * e, 0.1 * Math.sin(t * Math.PI * 2) * e, 0);
    },
    face: (t) => ({ surprised: 0.4 * envelope(t), happy: 0.3 }),
    prop: { kind: 'telescope', n: 1, anchor: 'rhand' },
  },
  globe: {
    duration: 4,
    pose(t, p) {
      const e = envelope(t, 0.15, 0.2);
      p.add('leftUpperArm', 0, -0.9 * e, 0.8 * e);
      p.add('rightUpperArm', 0, 0.9 * e, -0.8 * e);
      p.add('leftLowerArm', 0, -1.2 * e, 0);
      p.add('rightLowerArm', 0, 1.2 * e, 0);
      p.add('head', 0.15 * e, 0, 0.1 * Math.sin(t * Math.PI * 2) * e);
    },
    face: (t) => ({ happy: 0.7 * envelope(t) }),
    prop: { kind: 'globe', n: 1, anchor: 'hands', spin: true },
  },
  rocket: {
    duration: 3,
    pose(t, p, o) {
      const throwUp = ease(Math.min(1, t / 0.45));
      const e = envelope(t, 0.1, 0.25);
      p.add('rightUpperArm', 0, 0.3 * e, -2.4 * throwUp * e);
      p.add('head', -0.35 * throwUp * e, 0, 0);
      o.hipsY += 0.04 * Math.sin(Math.min(1, t / 0.45) * Math.PI);
    },
    face: (t) => ({ happy: 0.8 * envelope(t), surprised: 0.4 * envelope(t) }),
    prop: { kind: 'rocket', n: 1, anchor: 'rhand', launch: true },
  },
  atom: {
    duration: 4,
    pose(t, p) {
      const e = envelope(t, 0.15, 0.2);
      p.add('leftUpperArm', 0, -0.7 * e, 0.6 * e);
      p.add('rightUpperArm', 0, 0.7 * e, -0.6 * e);
      p.add('leftLowerArm', 0, -1.1 * e, 0);
      p.add('rightLowerArm', 0, 1.1 * e, 0);
      p.add('head', 0.15 * e, 0, 0);
    },
    face: (t) => ({ surprised: 0.3 * envelope(t), happy: 0.5 }),
    prop: { kind: 'atom', n: 1, anchor: 'hands', spin: true, lift: 0.1 },
  },
  kiss: {
    duration: 2,
    pose(t, p, o) {
      const e = envelope(t, 0.15, 0.2);
      const out = ease(Math.max(0, Math.min(1, (t - 0.4) / 0.25)));
      p.add('rightUpperArm', 0, 0.7 * e, (-1.2 - 0.4 * out) * e);
      p.add('rightLowerArm', 0, (2.0 - 1.4 * out) * e, 0);
      p.add('head', 0, 0, 0.12 * e);
      o.mouth = Math.max(o.mouth || 0, 0.25 * (1 - out) * e);
    },
    face: (t) => ({
      happy: 0.8 * envelope(t),
      blinkLeft: t > 0.45 && t < 0.75 ? 1 : 0,
    }),
    prop: { kind: 'heart', n: 2, anchor: 'rhand', launch: true },
  },
  hug: {
    duration: 2.8,
    pose(t, p) {
      const open = envelope(t, 0.15, 0.6) * (t < 0.45 ? 1 : 0.3);
      const close = t > 0.4 ? envelope((t - 0.4) / 0.6, 0.2, 0.3) : 0;
      p.add('leftUpperArm', 0, -1.2 * close, 1.0 * open + 0.6 * close);
      p.add('rightUpperArm', 0, 1.2 * close, -1.0 * open - 0.6 * close);
      p.add('leftLowerArm', 0, -1.4 * close, 0);
      p.add('rightLowerArm', 0, 1.4 * close, 0);
      p.add('head', 0.1 * close, 0, 0.15 * close);
    },
    face: (t) => ({ happy: envelope(t), relaxed: 0.5 * envelope(t) }),
    prop: { kind: 'heart', n: 3 },
  },
  hop: {
    duration: 1.6,
    pose(t, p, o) {
      const e = envelope(t, 0.05, 0.15);
      const h = Math.abs(Math.sin(t * Math.PI * 3));
      o.hipsY += h * 0.12 * e;
      p.add('leftUpperLeg', -0.3 * (1 - h) * e, 0, 0);
      p.add('rightUpperLeg', -0.3 * (1 - h) * e, 0, 0);
      p.add('leftUpperArm', 0, 0, 0.5 * h * e);
      p.add('rightUpperArm', 0, 0, -0.5 * h * e);
    },
    face: (t) => ({ happy: 0.8 * envelope(t) }),
  },
  sit: {
    // Sitting on the air, knees up, hands on knees, as she perches in the show.
    duration: 5,
    pose(t, p, o) {
      const e = envelope(t, 0.15, 0.15);
      o.hipsY -= 0.1 * e;
      p.add('leftUpperLeg', -1.3 * e, 0, 0.1 * e);
      p.add('rightUpperLeg', -1.3 * e, 0, -0.1 * e);
      p.add('leftLowerLeg', 1.3 * e, 0, 0);
      p.add('rightLowerLeg', 1.3 * e, 0, 0);
      p.add('leftUpperArm', 0, -0.5 * e, 0.1 * e);
      p.add('rightUpperArm', 0, 0.5 * e, -0.1 * e);
      p.add('head', 0, 0, 0.1 * Math.sin(t * Math.PI * 2) * e);
    },
    face: (t) => ({ relaxed: 0.5 * envelope(t), happy: 0.5 }),
  },
  chinhands: {
    // Sitting on the air, both hands cupping her cheeks, listening hard, head tipping side to side.
    duration: 5,
    pose(t, p, o) {
      const e = envelope(t, 0.15, 0.15);
      o.hipsY -= 0.08 * e;
      p.add('leftUpperLeg', -1.2 * e, 0, 0.05 * e);
      p.add('rightUpperLeg', -1.2 * e, 0, -0.05 * e);
      p.add(
        'leftLowerLeg',
        1.0 * e + 0.15 * Math.sin(t * Math.PI * 6) * e,
        0,
        0,
      );
      p.add(
        'rightLowerLeg',
        1.0 * e - 0.15 * Math.sin(t * Math.PI * 6) * e,
        0,
        0,
      );
      p.add('leftUpperArm', -0.6 * e, -0.3 * e, 0.9 * e);
      p.add('rightUpperArm', -0.6 * e, 0.3 * e, -0.9 * e);
      p.add('leftLowerArm', 0, -2.0 * e, 0);
      p.add('rightLowerArm', 0, 2.0 * e, 0);
      p.add('spine', 0.15 * e, 0, 0);
      p.add('head', 0.08 * e, 0, 0.12 * Math.sin(t * Math.PI * 2) * e);
    },
    face: (t) => ({ relaxed: 0.6 * envelope(t), happy: 0.3 }),
  },
  perch: {
    // Perched with crossed legs, leaning back on one hand, a wink and a sideways grin: the cheeky one.
    duration: 3.5,
    pose(t, p, o) {
      const e = envelope(t, 0.15, 0.2);
      o.hipsY -= 0.1 * e;
      p.add('leftUpperLeg', -1.3 * e, 0, -0.35 * e);
      p.add('rightUpperLeg', -1.1 * e, 0, 0.25 * e);
      p.add('leftLowerLeg', 1.2 * e, 0, 0);
      p.add('rightLowerLeg', 0.9 * e, 0, 0);
      p.add('rightUpperArm', 0.4 * e, 0, -0.5 * e);
      p.add('leftUpperArm', 0, -0.6 * e, 0.4 * e);
      p.add('leftLowerArm', 0, -0.8 * e, 0);
      p.add('spine', -0.15 * e, 0.15 * e, 0);
      p.add('head', 0, -0.15 * e, 0.18 * e);
    },
    face: (t) => ({
      happy: 0.9 * envelope(t),
      blinkLeft: envelope(t, 0.3, 0.25),
    }),
  },
  curl: {
    // Startled into a little ball in the air: knees up, hands over her head, then she uncurls.
    duration: 2.2,
    pose(t, p, o) {
      const e = envelope(t, 0.1, 0.35);
      const shake = Math.sin(t * Math.PI * 18) * 0.04 * e;
      o.hipsY += 0.06 * e;
      p.add('leftUpperLeg', -1.7 * e, 0, 0);
      p.add('rightUpperLeg', -1.7 * e, 0, 0);
      p.add('leftLowerLeg', 2.0 * e, 0, 0);
      p.add('rightLowerLeg', 2.0 * e, 0, 0);
      p.add('leftUpperArm', -0.4 * e, 0, -1.6 * e);
      p.add('rightUpperArm', -0.4 * e, 0, 1.6 * e);
      p.add('leftLowerArm', 0, -1.5 * e, 0);
      p.add('rightLowerArm', 0, 1.5 * e, 0);
      p.add('spine', 0.4 * e, shake, 0);
      p.add('head', 0.3 * e, 0, shake);
    },
    face: (t) => ({ surprised: envelope(t, 0.08, 0.35) }),
    prop: { kind: 'exclaim', n: 1 },
  },
  tiptoe: {
    duration: 4,
    pose(t, p, o) {
      const e = envelope(t, 0.12, 0.15);
      const step = Math.sin(t * Math.PI * 2 * 3);
      p.add('leftUpperLeg', -0.3 * Math.max(0, step) * e, 0, 0);
      p.add('rightUpperLeg', -0.3 * Math.max(0, -step) * e, 0, 0);
      p.add('leftLowerLeg', 0.5 * Math.max(0, step) * e, 0, 0);
      p.add('rightLowerLeg', 0.5 * Math.max(0, -step) * e, 0, 0);
      p.add('leftUpperArm', 0, -0.5 * e, 0.3 * e);
      p.add('rightUpperArm', 0, 0.5 * e, -0.3 * e);
      p.add('leftLowerArm', 0, -1.6 * e, 0);
      p.add('rightLowerArm', 0, 1.6 * e, 0);
      p.add('spine', 0.15 * e, 0, 0);
      p.add('head', 0, 0.3 * Math.sin(t * Math.PI * 4) * e, 0);
      o.hipsX += Math.sin(t * Math.PI) * 0.3 * e;
      o.hipsY += 0.02 * Math.abs(step) * e;
    },
    face: (t) => ({ surprised: 0.2 * envelope(t), happy: 0.4 }),
  },
  wink: {
    duration: 1.4,
    pose(t, p) {
      const e = envelope(t, 0.2, 0.3);
      p.add('head', 0, 0, 0.15 * e);
      p.add('rightUpperArm', 0, 0.9 * e, -0.9 * e);
      p.add('rightLowerArm', 0, 0.3 * e, 0);
    },
    face: (t) => ({
      happy: 0.8 * envelope(t),
      blinkLeft: envelope(t, 0.15, 0.3),
    }),
    prop: { kind: 'star', n: 1 },
  },
  sneeze: {
    // The build-up (head back, mouth open, eyes closing), then the sneeze into her hands.
    duration: 1.9,
    pose(t, p, o) {
      const up = t < 0.55 ? ease(t / 0.55) : 0;
      const k = t >= 0.55 ? envelope((t - 0.55) / 0.45, 0.08, 0.6) : 0;
      p.add('head', -0.25 * up + 0.4 * k, 0, 0);
      p.add('spine', -0.05 * up + 0.25 * k, 0, 0);
      reach(p, 'right', 'mouth', k);
      reach(p, 'left', 'mouth', k);
      o.mouth = Math.max(o.mouth || 0, 0.6 * up);
      o.hipsY += 0.03 * k;
    },
    face: (t) => ({
      surprised: t < 0.55 ? 0.5 * ease(t / 0.55) : 0,
      blink: t > 0.4 && t < 0.75 ? 1 : 0,
    }),
    prop: { kind: 'puff', n: 2 },
  },
  cough: {
    duration: 1.6,
    pose(t, p, o) {
      const e = envelope(t, 0.15, 0.2);
      const jerk = Math.abs(Math.sin(t * Math.PI * 6)) * e;
      reach(p, 'right', 'mouth', e);
      p.add('chest', 0.12 * jerk, 0, 0);
      p.add('head', 0.1 * jerk, 0, 0);
      o.mouth = Math.max(o.mouth || 0, 0.3 * jerk);
    },
    face: (t) => ({ relaxed: 0.3 * envelope(t), sad: 0.2 * envelope(t) }),
  },
  hiccup: {
    duration: 2.2,
    pose(t, p, o) {
      const hic = [0.2, 0.55, 0.85].reduce(
        (m, c) => Math.max(m, Math.exp(-((t - c) ** 2) / 0.0012)),
        0,
      );
      p.add('leftShoulder', 0, 0, 0.2 * hic);
      p.add('rightShoulder', 0, 0, -0.2 * hic);
      p.add('head', -0.1 * hic, 0, 0);
      o.hipsY += 0.07 * hic;
    },
    face: (t) => ({
      surprised: [0.2, 0.55, 0.85].reduce(
        (m, c) => Math.max(m, Math.exp(-((t - c) ** 2) / 0.002)),
        0,
      ),
    }),
  },
  sniffle: {
    // A sniff, and a wipe of the nose with the back of her hand.
    duration: 2.2,
    pose(t, p) {
      const e = envelope(t, 0.15, 0.2);
      const wipe = Math.sin(Math.max(0, t - 0.3) * Math.PI * 4) * 0.25 * e;
      reach(p, 'right', 'mouth', e);
      p.add('rightUpperArm', 0, wipe, 0);
      p.add('head', -0.08 * e, 0, 0.05 * e);
    },
    face: (t) => ({
      sad: 0.4 * envelope(t),
      blink: t > 0.15 && t < 0.3 ? 0.6 : 0,
    }),
  },
  giggle: {
    duration: 1.8,
    pose(t, p, o) {
      const e = envelope(t, 0.1, 0.2);
      const shake = Math.sin(t * Math.PI * 16) * e;
      reach(p, 'right', 'mouth', e);
      reach(p, 'left', 'mouth', e);
      p.add('leftShoulder', 0, 0, 0.08 * shake);
      p.add('rightShoulder', 0, 0, -0.08 * shake);
      p.add('head', 0.1 * e, 0, 0.12 * e);
      o.mouth = Math.max(o.mouth || 0, (0.3 + 0.2 * Math.abs(shake)) * e);
    },
    face: (t) => ({ happy: envelope(t, 0.08, 0.2) }),
  },
  sigh: {
    duration: 2.6,
    pose(t, p) {
      const inhale =
        t < 0.35 ? ease(t / 0.35) : 1 - ease(Math.min(1, (t - 0.35) / 0.35));
      const slump = t > 0.35 ? envelope((t - 0.35) / 0.65, 0.3, 0.3) : 0;
      p.add('leftShoulder', 0, 0, 0.2 * inhale - 0.08 * slump);
      p.add('rightShoulder', 0, 0, -0.2 * inhale + 0.08 * slump);
      p.add('chest', -0.08 * inhale + 0.06 * slump, 0, 0);
      p.add('head', -0.1 * inhale + 0.2 * slump, 0, 0);
    },
    face: (t) => ({
      relaxed: 0.6 * envelope(t),
      sad: 0.3 * envelope(t),
      happy: 0,
    }),
    prop: { kind: 'puff', n: 1 },
  },
  shiver: {
    // Cold: arms wrapped round herself, a fast tremble.
    duration: 2.2,
    pose(t, p, o) {
      const e = envelope(t, 0.12, 0.2);
      const tr = Math.sin(t * 90) * e;
      reach(p, 'right', 'heart', e);
      reach(p, 'left', 'heart', e);
      p.add('hips', 0, 0, 0.04 * tr);
      p.add('head', 0.08 * e, 0, 0.03 * tr);
      o.hipsX += 0.01 * tr;
    },
    face: (t) => ({
      sad: 0.3 * envelope(t),
      surprised: 0.2 * envelope(t),
      happy: 0,
    }),
  },
  stretch: {
    duration: 2.8,
    pose(t, p, o) {
      const e = envelope(t, 0.3, 0.3);
      p.add('leftUpperArm', 0, 0, 2.6 * e);
      p.add('rightUpperArm', 0, 0, -2.6 * e);
      p.add('spine', -0.15 * e, 0, 0);
      p.add('head', -0.15 * e, 0, 0);
      o.hipsY += 0.03 * e;
      o.mouth = Math.max(o.mouth || 0, 0.25 * e);
    },
    face: (t) => ({
      relaxed: 0.6 * envelope(t),
      blink: 0.5 * envelope(t, 0.4, 0.4),
    }),
  },
  drowsy: {
    // Heavy eyelids, the head sinking, a start, sinking again.
    duration: 4,
    pose(t, p, o) {
      const e = envelope(t, 0.1, 0.15);
      const sink =
        t < 0.7 ? ease(t / 0.7) : 0.4 * ease(Math.min(1, (t - 0.75) / 0.25));
      p.add('head', 0.35 * sink * e, 0, 0.12 * sink * e);
      p.add('spine', 0.08 * sink * e, 0, 0);
      o.hipsY -= 0.02 * sink * e;
    },
    face: (t) => ({
      blink: t > 0.7 && t < 0.76 ? 0 : 0.6 * envelope(t),
      relaxed: 0.7 * envelope(t),
      happy: 0,
    }),
  },
  rubeyes: {
    duration: 2.2,
    pose(t, p) {
      const e = envelope(t, 0.15, 0.2);
      const rub = Math.sin(t * Math.PI * 10) * 0.12 * e;
      reach(p, 'right', 'eyes', e);
      reach(p, 'left', 'eyes', e);
      p.add('rightLowerArm', 0, rub, 0);
      p.add('leftLowerArm', 0, rub, 0);
      p.add('head', 0.08 * e, 0, 0);
    },
    face: (t) => ({
      blink: envelope(t, 0.1, 0.15),
      relaxed: 0.4 * envelope(t),
    }),
  },
  scratch: {
    duration: 2.2,
    pose(t, p) {
      const e = envelope(t, 0.15, 0.2);
      p.add('rightUpperArm', 0, 0.3 * e, -2.2 * e);
      p.add('rightLowerArm', 0, 0, -1.6 * e);
      p.add('rightHand', Math.sin(t * Math.PI * 14) * 0.3 * e, 0, 0);
      p.add('head', 0, 0, 0.15 * e);
    },
    face: (t) => ({
      relaxed: 0.3 * envelope(t),
      surprised: 0.15 * envelope(t),
    }),
  },
  raiseright: {
    duration: 2,
    pose(t, p) {
      const e = envelope(t, 0.15, 0.25);
      p.add('rightUpperArm', 0, 0.1 * e, -2.7 * e);
      p.add('head', -0.06 * e, 0, -0.05 * e);
    },
    face: (t) => ({ happy: 0.5 * envelope(t) }),
  },
  raiseleft: {
    duration: 2,
    pose(t, p) {
      const e = envelope(t, 0.15, 0.25);
      p.add('leftUpperArm', 0, -0.1 * e, 2.7 * e);
      p.add('head', -0.06 * e, 0, 0.05 * e);
    },
    face: (t) => ({ happy: 0.5 * envelope(t) }),
  },
  hips: {
    duration: 2.4,
    pose(t, p) {
      const e = envelope(t, 0.2, 0.25);
      p.add('leftUpperArm', 0, 0.3 * e, 0.6 * e);
      p.add('rightUpperArm', 0, -0.3 * e, -0.6 * e);
      p.add('leftLowerArm', 0, 1.6 * e, 0);
      p.add('rightLowerArm', 0, -1.6 * e, 0);
      p.add('head', -0.05 * e, 0, 0.08 * e);
    },
    face: (t) => ({ happy: 0.4 * envelope(t) }),
  },
  crossarms: {
    duration: 3,
    pose(t, p) {
      const e = envelope(t, 0.2, 0.2);
      p.add('leftUpperArm', 0, -1.0 * e, 0.45 * e);
      p.add('rightUpperArm', 0, 1.0 * e, -0.35 * e);
      p.add('leftLowerArm', 0, -2.1 * e, 0);
      p.add('rightLowerArm', 0, 2.0 * e, 0);
      p.add('spine', -0.06 * e, 0, 0);
      p.add('head', 0, 0.12 * e, 0.06 * e);
    },
    face: (t) => ({ relaxed: 0.3 * envelope(t), happy: 0.1 }),
  },
  handheart: {
    duration: 2.6,
    pose(t, p) {
      const e = envelope(t, 0.2, 0.25);
      reach(p, 'right', 'heart', e);
      p.add('head', 0.1 * e, 0, 0.1 * e);
    },
    face: (t) => ({ relaxed: 0.5 * envelope(t), happy: 0.6 * envelope(t) }),
    prop: { kind: 'heart', n: 1 },
  },
  hush: {
    duration: 2.2,
    pose(t, p, o) {
      const e = envelope(t, 0.15, 0.2);
      reach(p, 'right', 'mouth', e);
      p.add('head', 0.1 * e, 0, 0);
      p.add('spine', 0.08 * e, 0, 0);
      o.mouth = 0;
    },
    face: (t) => ({ surprised: 0.3 * envelope(t), happy: 0 }),
    prop: { kind: 'shh', n: 1 },
  },
  sip: {
    duration: 3,
    pose(t, p) {
      const e = envelope(t, 0.15, 0.2);
      const drink =
        t > 0.25 && t < 0.75 ? envelope((t - 0.25) / 0.5, 0.25, 0.25) : 0;
      // The cup held in front, then up to her mouth for the sip.
      reach(p, 'right', 'heart', e * (1 - drink));
      reach(p, 'right', 'mouth', drink);
      p.add('head', -0.15 * drink, 0, 0);
    },
    face: (t) => ({
      relaxed: t < 0.75 ? 0.5 * envelope(t) : 0,
      happy: t > 0.75 ? 0.8 : 0.2,
      blink: t > 0.35 && t < 0.65 ? 0.7 : 0,
    }),
    prop: { kind: 'cup', n: 1, anchor: 'rhand' },
  },
  salute: {
    duration: 2,
    pose(t, p) {
      const e = envelope(t, 0.15, 0.25);
      p.add('rightUpperArm', 0, 0.1 * e, -1.7 * e);
      p.add('rightLowerArm', 0, 0, -1.9 * e);
      p.add('spine', -0.05 * e, 0, 0);
      p.add('head', -0.05 * e, 0, 0);
    },
    face: (t) => ({ happy: 0.5 * envelope(t) }),
  },
};
['wave', 'cheer', 'dance', 'jump'].forEach((name) => {
  GESTURES[name].face =
    GESTURES[name].face || ((t) => ({ happy: 0.8 * envelope(t) }));
});
GESTURES.cheer.prop = { kind: 'star', n: 4 };
GESTURES.dance.prop = { kind: 'note', n: 3 };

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
  const hipsBase = hips ? hips.position.clone() : new THREE.Vector3();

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
  // Parts a person may hide: what the character wears or carries (a hat, its
  // plus, hair, lashes, a book), never the drop itself, its face, hands or feet.
  const BODY =
    /^(drop|meridian|dropdeep|glove|shoe|limb|arm|leg|body|skin|eye|pupil|blush|mouth|nose|tip|tongue|tooth)/i;
  // A thing is shown or hidden whole: "Cap" with its "Cap band", "Magnifier"
  // with its handle, ring and lens (the first word of each part's name).
  const thing = (part) => (part.match(/^[A-Z]?[a-z]+/) || [part])[0];
  const hideable = () => [
    ...new Set([...parts.keys()].filter((part) => !BODY.test(part)).map(thing)),
  ];
  // Shows or hides a part, with its outline: every mesh with its material or
  // named after it ("Cap", "CapOutline").
  const setShown = (part, shown) => {
    if (!hideable().includes(part)) {
      return;
    }
    const materials = [...parts.entries()]
      .filter(([name]) => thing(name) === part)
      .flatMap(([, list]) => list.map((entry) => entry.material));
    const prefix = part.replace(/\s+/g, '').toLowerCase();
    vrm.scene.traverse((object) => {
      if (!object.isMesh) {
        return;
      }
      const own = []
        .concat(object.material || [])
        .some((m) => materials.includes(m));
      if (own || String(object.name).toLowerCase().startsWith(prefix)) {
        object.visible = Boolean(shown);
      }
    });
  };
  (options.hidden || []).forEach((part) => setShown(part, false));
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

  // The props of the move that plays: little pictures by the head or in a hand.
  const propGroup = new THREE.Group();
  scene.add(propGroup);
  const raw = (name) =>
    vrm.humanoid.getRawBoneNode
      ? vrm.humanoid.getRawBoneNode(name)
      : vrm.humanoid.getNormalizedBoneNode(name);
  const headNode = raw('head');
  const headTop = Math.min(
    0.35,
    Math.max(
      0.12,
      box.max.y -
        (headNode
          ? headNode.getWorldPosition(new THREE.Vector3()).y
          : box.max.y),
    ),
  );
  const dropProps = (playing) => {
    if (playing && playing.sprites) {
      playing.sprites.forEach((sprite) => {
        propGroup.remove(sprite);
        sprite.material.dispose();
      });
      playing.sprites = [];
    }
  };
  function placeProps(o) {
    if (!current || !current.sprites || !current.sprites.length) {
      return;
    }
    const { def } = current;
    const k = Math.min(1, Math.max(0, (time - current.start) / def.duration));
    const head = new THREE.Vector3();
    if (headNode) {
      headNode.getWorldPosition(head);
    }
    head.y += headTop * 0.55 * o.scale;
    const rh = new THREE.Vector3();
    const lh = new THREE.Vector3();
    const right = raw('rightHand');
    const left = raw('leftHand');
    if (right) {
      right.getWorldPosition(rh);
    }
    if (left) {
      left.getWorldPosition(lh);
    }
    const both = rh.clone().add(lh).multiplyScalar(0.5);
    let anchor = null;
    if (def.prop.anchor === 'rhand') {
      anchor = rh;
    } else if (def.prop.anchor === 'hands') {
      anchor = both;
    }
    current.sprites.forEach((sprite, i) => {
      const pl =
        anchor && !(def.prop.kind === 'heart' && !def.prop.launch)
          ? heldPlace(def.prop, k)
          : propPlace(def.prop.kind, k, i, current.sprites.length);
      const base = anchor || head;
      const stagger = anchor && def.prop.launch ? i * 0.12 : 0;
      // Held in both hands, a prop sits just under them: on a drop the hands
      // meet in front of the face, and the face must stay in view.
      const cradle =
        def.prop.anchor === 'hands' && !def.prop.launch ? 0.28 * o.scale : 0;
      sprite.position.set(
        base.x + pl.x + stagger,
        base.y + pl.y - stagger - cradle,
        base.z + pl.z,
      );
      sprite.scale.setScalar(pl.s);
      sprite.material.opacity = pl.o;
      if (def.prop.spin) {
        sprite.material.rotation = time * 1.5;
      }
    });
  }

  function next() {
    const item = queue.shift();
    const def = typeof item === 'string' ? known(item) : item;
    dropProps(current);
    current = def ? { def, start: time, sprites: [] } : null;
    if (def && def.prop) {
      for (let i = 0; i < def.prop.n; i++) {
        // Drawn over everything, so a prop behind the head is not lost.
        const sprite = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: propTexture(def.prop.kind),
            transparent: true,
            depthWrite: false,
            depthTest: false,
          }),
        );
        sprite.renderOrder = 10;
        propGroup.add(sprite);
        current.sprites.push(sprite);
      }
    }
    // Which move plays, for people who build moves and for tests.
    canvas.dataset.playing =
      (item && (typeof item === 'string' ? item : item.name)) || '';
  }

  function update(dt) {
    time += dt;
    const p = new Pose();
    const o = { hipsX: 0, hipsY: 0, hipsZ: 0, scale: 1, hat: 0, mouth: 0 };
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
      hips.position.set(
        hipsBase.x + o.hipsX,
        hipsY + o.hipsY,
        hipsBase.z + o.hipsZ,
      );
    }
    vrm.scene.scale.setScalar(o.scale);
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
        expressions.setValue(
          k,
          k === 'aa' && !talking ? Math.max(mouth[k], o.mouth) : mouth[k],
        );
      });
    }
    vrm.update(dt);
    placeProps(o);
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
    setShown,
    hideableParts() {
      return hideable();
    },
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
      dropProps(current);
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
