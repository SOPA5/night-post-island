// 섬의 땅·모래사장·바다·잔교·가로등. 좌표: +z = 남쪽, -z = 북쪽, +x = 동쪽. 풀밭 윗면 y=0.
import * as THREE from 'three/webgpu';
import { pbr, placeModel } from './assets.js';

export const ISLAND_R = 36;
export const SAND_R = 40;
export const DOCK = { x: 0, z0: 35, z1: 52, w: 4 }; // 남쪽 선착장
export const ENDLESS = { z: 10, x0: 35, x1: 75, w: 3, wrapAt: 62, wrapBy: 8 }; // 동쪽 끝나지 않는 잔교

// 가장자리가 부드럽게 사라지는 알파 지도(길·풀 경계용)
function softAlpha(kind) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grd = kind === 'radial' ? g.createRadialGradient(64, 64, 30, 64, 64, 64) : g.createLinearGradient(0, 0, 128, 0);
  if (kind === 'radial') { grd.addColorStop(0, '#fff'); grd.addColorStop(1, '#000'); }
  else { grd.addColorStop(0, '#000'); grd.addColorStop(0.22, '#fff'); grd.addColorStop(0.78, '#fff'); grd.addColorStop(1, '#000'); }
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

function pier(scene, { length, width, at, rotY }) {
  const g = new THREE.Group();
  const deck = new THREE.Mesh(new THREE.BoxGeometry(width, 0.22, length), pbr('weathered_planks', { repeat: [width / 2, length / 2] }));
  deck.position.y = -0.09;
  deck.castShadow = deck.receiveShadow = true;
  g.add(deck);
  const postMat = pbr('dark_wooden_planks', { repeat: [0.3, 1] });
  const postGeo = new THREE.CylinderGeometry(0.15, 0.17, 2.6, 10);
  for (let z = -length / 2 + 0.6; z <= length / 2; z += 3) {
    for (const x of [-width / 2 - 0.05, width / 2 + 0.05]) {
      const p = new THREE.Mesh(postGeo, postMat);
      p.position.set(x, -0.75, z);
      p.castShadow = true;
      g.add(p);
    }
  }
  for (const x of [-width / 2, width / 2]) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.28, length), postMat);
    beam.position.set(x, -0.25, 0);
    g.add(beam);
  }
  g.position.copy(at);
  g.rotation.y = rotY;
  scene.add(g);
  return g;
}

export function buildEnvironment(scene) {
  // 바다: 하늘을 비추는 매끈한 물 + 흐르는 물결 법선
  const waterNormals = new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}textures/waternormals.jpg`);
  waterNormals.wrapS = waterNormals.wrapT = THREE.RepeatWrapping;
  waterNormals.repeat.set(60, 60);
  const sea = new THREE.Mesh(
    new THREE.CircleGeometry(900, 64),
    new THREE.MeshStandardMaterial({ color: '#0d3442', roughness: 0.06, metalness: 0, normalMap: waterNormals, normalScale: new THREE.Vector2(0.45, 0.45), envMapIntensity: 2.2, transparent: true, opacity: 0.93 }),
  );
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = -0.6;
  sea.receiveShadow = true;
  scene.add(sea);

  // 모래사장: 풀밭 가장자리에서 물속으로 완만하게
  const profile = [[32.5, -0.04], [36.5, -0.18], [39.5, -0.5], [43, -1.1], [48, -2.2]].map(([r, y]) => new THREE.Vector2(r, y));
  const sand = new THREE.Mesh(new THREE.LatheGeometry(profile, 128), pbr('coast_sand_01', { repeat: [70, 3], side: THREE.DoubleSide }));
  sand.receiveShadow = true;
  scene.add(sand);

  // 풀밭 + 모래와 섞이는 가장자리
  const grass = new THREE.Mesh(new THREE.CircleGeometry(34, 96), pbr('leafy_grass', { repeat: [22, 22], color: '#c2d9a0' }));
  grass.rotation.x = -Math.PI / 2;
  grass.receiveShadow = true;
  scene.add(grass);
  // 가장자리 고리: 바깥으로 갈수록 투명. 알파는 반지름 방향 u, 풀 질감은 둘레를 따라 반복
  const edgeGeo = new THREE.RingGeometry(33.5, 37, 160, 1);
  { const p = edgeGeo.attributes.position, uv = edgeGeo.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      const r = Math.hypot(p.getX(i), p.getY(i)), a = Math.atan2(p.getY(i), p.getX(i));
      uv.setXY(i, 0.5 + ((r - 33.5) / 3.5) * 0.5, (a / (Math.PI * 2)) * 70);
    } }
  const edgeMat = pbr('leafy_grass', { repeat: [1, 1], color: '#c2d9a0', alphaMap: softAlpha('linear'), transparent: true, depthWrite: false });
  const edge = new THREE.Mesh(edgeGeo, edgeMat);
  edge.rotation.x = -Math.PI / 2;
  edge.position.y = 0.004;
  edge.receiveShadow = true;
  edge.renderOrder = 1;
  scene.add(edge);

  // 흙길: 선착장 → 우체국 → 광장 (가장자리가 풀 속으로 사라짐)
  // 질감마다 반복이 따로라서 알파는 1번, 흙 질감은 길이 방향으로 반복된다
  const path = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 31), pbr('stony_dirt_path', { repeat: [1.2, 10], alphaMap: softAlpha('linear'), transparent: true, depthWrite: false }));
  path.rotation.x = -Math.PI / 2;
  path.position.set(0, 0.012, 21);
  path.receiveShadow = true;
  path.renderOrder = 2;
  scene.add(path);
  const plaza = new THREE.Mesh(new THREE.CircleGeometry(7, 48), pbr('stony_dirt_path', { repeat: [4, 4], alphaMap: softAlpha('radial'), transparent: true, depthWrite: false }));
  plaza.rotation.x = -Math.PI / 2;
  plaza.position.set(0, 0.014, 6);
  plaza.receiveShadow = true;
  plaza.renderOrder = 2;
  scene.add(plaza);

  pier(scene, { length: DOCK.z1 - DOCK.z0 + 2, width: DOCK.w, at: new THREE.Vector3(DOCK.x, 0, (DOCK.z0 + DOCK.z1) / 2 - 1), rotY: 0 });
  pier(scene, { length: ENDLESS.x1 - ENDLESS.x0 + 2, width: ENDLESS.w, at: new THREE.Vector3((ENDLESS.x0 + ENDLESS.x1) / 2 - 1, 0, ENDLESS.z), rotY: Math.PI / 2 });

  return {
    sea,
    update(t, reducedMotion) {
      if (!reducedMotion) waterNormals.offset.set(Math.sin(t * 0.03) * 0.3, t * 0.012);
    },
  };
}

// 가로등: 실물 모델 + 밤에만 켜지는 따뜻한 빛
export const lamps = [];
export function lamp(scene, x, z, { height = 3.2, intensity = 9, distance = 14, rotY = 0 } = {}) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  scene.add(g);
  const light = new THREE.PointLight('#ffb866', 0, distance, 1.8);
  light.position.y = height - 0.35;
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 8), new THREE.MeshBasicMaterial({ color: '#ffe2a8' }));
  bulb.position.y = height - 0.35;
  bulb.visible = false;
  g.add(light, bulb);
  lamps.push({ light, bulb, intensity });
  const ready = placeModel('street_lamp_01', { height, rotY, parent: g }).catch(() => null);
  return { group: g, ready };
}
export function setLamps(night) {
  for (const l of lamps) {
    l.light.intensity = l.intensity * night;
    l.bulb.visible = night > 0.3;
  }
}
