// 손그림 종이 인형(방문자·집배원 소파). 3D 섬 위에 2D 그림이 서 있는 모습.
import * as THREE from 'three/webgpu';
import { INK, mulberry32, pencilLine } from './textures.js';

const cache = new Map();

/** pose: stand | stepL | stepR | wave | tap */
export function dollTexture({ coat, cap, bag, pose = 'stand', carry = false, seed = 1 }) {
  const key = [coat, cap, bag, pose, carry, seed].join('|');
  if (cache.has(key)) return cache.get(key);
  const W = 128, H = 192;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const g = cv.getContext('2d');
  const r = mulberry32(seed);
  g.lineCap = g.lineJoin = 'round';
  g.strokeStyle = INK;
  g.lineWidth = 3.5;

  const fillShape = (fill, path) => {
    g.fillStyle = fill;
    g.beginPath();
    path();
    g.fill();
    g.stroke();
  };

  // 다리
  const legs = { stand: [0, 0], stepL: [-9, 7], stepR: [9, -7], wave: [0, 0], tap: [0, 4] }[pose];
  g.lineWidth = 7;
  g.strokeStyle = '#3a3330';
  pencilLine(g, 54, 140, 52 + legs[0], 182, r, 1);
  pencilLine(g, 74, 140, 76 + legs[1], 182, r, 1);
  g.lineWidth = 3.5;
  g.strokeStyle = INK;
  fillShape('#2b2622', () => g.ellipse(51 + legs[0], 184, 9, 5, 0, 0, Math.PI * 2));
  fillShape('#2b2622', () => g.ellipse(78 + legs[1], 184 - (pose === 'tap' ? 4 : 0), 9, 5, 0, 0, Math.PI * 2));

  // 가방끈 + 가방
  g.lineWidth = 5;
  g.strokeStyle = '#5a3b24';
  pencilLine(g, 44, 78, 88, 128, r, 1);
  g.lineWidth = 3.5;
  g.strokeStyle = INK;
  fillShape(bag, () => g.roundRect(78, 112, 30, 26, 5));

  // 몸(코트)
  fillShape(coat, () => {
    g.moveTo(42, 80);
    g.quadraticCurveTo(64, 70, 86, 80);
    g.lineTo(92, 146);
    g.quadraticCurveTo(64, 152, 36, 146);
    g.closePath();
  });
  // 단추
  g.fillStyle = INK;
  for (const y of [96, 112, 128]) { g.beginPath(); g.arc(64, y, 2.2, 0, Math.PI * 2); g.fill(); }

  // 팔
  g.lineWidth = 9;
  g.strokeStyle = coat;
  const armL = pose === 'wave' ? [24, 52] : [34, 132];
  pencilLine(g, 44, 86, armL[0], armL[1], r, 1);
  pencilLine(g, 84, 86, carry ? 96 : 94, carry ? 108 : 132, r, 1);
  g.lineWidth = 3.5;
  g.strokeStyle = INK;
  fillShape('#f2d3b3', () => g.arc(armL[0], armL[1], 5, 0, Math.PI * 2));
  if (carry) {
    // 손에 든 편지
    fillShape('#fbf6ea', () => g.rect(88, 98, 26, 18));
    g.beginPath(); g.moveTo(88, 98); g.lineTo(101, 108); g.lineTo(114, 98); g.stroke();
  } else {
    fillShape('#f2d3b3', () => g.arc(94, 132, 5, 0, Math.PI * 2));
  }

  // 머리
  fillShape('#f2d3b3', () => g.arc(64, 52, 25, 0, Math.PI * 2));
  g.fillStyle = INK;
  g.beginPath(); g.arc(55, 54, 2.6, 0, Math.PI * 2); g.arc(73, 54, 2.6, 0, Math.PI * 2); g.fill();
  g.fillStyle = 'rgba(220,110,90,0.45)';
  g.beginPath(); g.arc(50, 62, 4.5, 0, Math.PI * 2); g.arc(78, 62, 4.5, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.arc(64, 62, 6, 0.2 * Math.PI, 0.8 * Math.PI); g.stroke();

  // 모자(집배원 모자: 띠 + 챙)
  fillShape(cap, () => {
    g.moveTo(38, 42);
    g.quadraticCurveTo(64, 14, 90, 42);
    g.closePath();
  });
  fillShape('#2b2622', () => g.roundRect(34, 40, 60, 7, 3));

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  cache.set(key, tex);
  return tex;
}

export function createDoll(style, height = 1.8) {
  const mat = new THREE.MeshBasicMaterial({ map: dollTexture(style), transparent: true, alphaTest: 0.4, side: THREE.DoubleSide });
  const geo = new THREE.PlaneGeometry((height * 128) / 192, height);
  geo.translate(0, height / 2, 0);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  // 발밑 그림자
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.42, 20),
    new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.32, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  const group = new THREE.Group();
  group.add(mesh, shadow);
  return {
    group,
    mesh,
    setPose(pose, carry = false) {
      const t = dollTexture({ ...style, pose, carry });
      if (mat.map !== t) { mat.map = t; mat.needsUpdate = true; }
    },
    // 카메라를 바라보게(세로축만), 걷는 방향에 따라 좌우 뒤집기
    face(camera, flip) {
      const dx = camera.position.x - group.position.x, dz = camera.position.z - group.position.z;
      mesh.rotation.y = Math.atan2(dx, dz);
      mesh.scale.x = flip ? -1 : 1;
    },
  };
}

export const VISITOR = { coat: '#e9b949', cap: '#2f4a7a', bag: '#8a5a33', seed: 2 };
export const SOPA = { coat: '#2f4a7a', cap: '#b0361f', bag: '#8a5a33', seed: 5 };
