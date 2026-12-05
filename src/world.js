// 섬의 땅·바다·잔교·조명. 좌표: +z = 남쪽(처음 카메라 쪽), 섬 중심 (0,0), 풀밭 윗면 y=0.
import * as THREE from 'three/webgpu';
import { drawSurface } from './textures.js';

export const ISLAND_R = 36;
export const SAND_R = 40;
export const DOCK = { x: 0, z0: 35, z1: 52, w: 4 }; // 남쪽 선착장
export const ENDLESS = { z: 10, x0: 35, x1: 75, w: 3, wrapAt: 62, wrapBy: 8 }; // 동쪽 끝나지 않는 잔교

export function lambert(opts) {
  const tex = drawSurface(opts);
  let map = tex;
  if (opts.repeat) {
    map = tex.clone();
    map.repeat.set(opts.repeat[0], opts.repeat[1]);
    map.needsUpdate = true;
  }
  // 은은한 자체 발광: 밤에도 손그림이 읽히게
  return new THREE.MeshLambertMaterial({ map, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: opts.glow ?? 0.14 });
}

function plankPier(scene, { length, width, at, rotY }) {
  const g = new THREE.Group();
  const deck = new THREE.Mesh(
    new THREE.BoxGeometry(width, 0.25, length),
    lambert({ color: '#9a7350', kind: 'plank', seed: 5, repeat: [1, length / 2] }),
  );
  deck.position.y = -0.1;
  deck.receiveShadow = true;
  g.add(deck);
  const postMat = lambert({ color: '#5b4632', kind: 'wood', seed: 6 });
  const postGeo = new THREE.CylinderGeometry(0.16, 0.18, 2.4, 6);
  for (let z = -length / 2 + 1; z <= length / 2; z += 4) {
    for (const x of [-width / 2 + 0.2, width / 2 - 0.2]) {
      const p = new THREE.Mesh(postGeo, postMat);
      p.position.set(x, -0.9, z);
      g.add(p);
    }
  }
  g.position.copy(at);
  g.rotation.y = rotY;
  scene.add(g);
  return g;
}

export function buildEnvironment(scene, { moonIllum = 0.5, moonDir, quality }) {
  // 바다
  const waterTex = drawSurface({ color: '#1d2a5e', kind: 'water', seed: 2, outline: false }).clone();
  waterTex.repeat.set(70, 70);
  waterTex.needsUpdate = true;
  const sea = new THREE.Mesh(new THREE.CircleGeometry(420, 48), new THREE.MeshLambertMaterial({ map: waterTex }));
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = -0.6;
  scene.add(sea);

  // 모래 테두리와 풀밭 (원기둥 재질 순서: 옆면, 윗면, 아랫면)
  const cliff = lambert({ color: '#6b5a4a', kind: 'stone', seed: 3, repeat: [24, 1] });
  const sand = new THREE.Mesh(new THREE.CylinderGeometry(SAND_R, SAND_R + 3, 1.2, 72), [
    lambert({ color: '#b59a6e', kind: 'sand', seed: 4, repeat: [30, 1] }),
    lambert({ color: '#d6bf8f', kind: 'sand', seed: 4, repeat: [8, 8], outline: false }),
    cliff,
  ]);
  sand.position.y = -0.85;
  sand.receiveShadow = true;
  scene.add(sand);

  const grass = new THREE.Mesh(new THREE.CylinderGeometry(ISLAND_R, ISLAND_R + 1, 1, 72), [
    cliff,
    lambert({ color: '#3f6b4a', kind: 'grass', seed: 8, repeat: [7, 7], outline: false }),
    cliff,
  ]);
  grass.position.y = -0.5;
  grass.receiveShadow = true;
  scene.add(grass);

  // 흙길: 선착장 → 우체국 → 광장
  const pathMat = lambert({ color: '#a88a62', kind: 'sand', seed: 9, outline: false, repeat: [1, 6] });
  const path = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 30), pathMat);
  path.rotation.x = -Math.PI / 2;
  path.position.set(0, 0.012, 21);
  path.receiveShadow = true;
  scene.add(path);
  const plaza = new THREE.Mesh(new THREE.CircleGeometry(6, 32), pathMat);
  plaza.rotation.x = -Math.PI / 2;
  plaza.position.set(0, 0.014, 6);
  plaza.receiveShadow = true;
  scene.add(plaza);

  // 잔교 두 개
  plankPier(scene, { length: DOCK.z1 - DOCK.z0, width: DOCK.w, at: new THREE.Vector3(DOCK.x, 0, (DOCK.z0 + DOCK.z1) / 2), rotY: 0 });
  plankPier(scene, { length: ENDLESS.x1 - ENDLESS.x0, width: ENDLESS.w, at: new THREE.Vector3((ENDLESS.x0 + ENDLESS.x1) / 2, 0, ENDLESS.z), rotY: Math.PI / 2 });

  // 조명: 차가운 밤 + 따뜻한 등불
  scene.add(new THREE.HemisphereLight('#6d7fc4', '#1b1d36', 1.15));
  const moonLight = new THREE.DirectionalLight('#c7d6ff', 0.35 + moonIllum * 0.75);
  moonLight.position.copy(moonDir).multiplyScalar(60);
  moonLight.target.position.set(0, 0, 0);
  // 그림자는 품질 '높음'에서만(품질을 바꾸면 켜고 끔)
  moonLight.castShadow = quality === 'high';
  moonLight.shadow.mapSize.set(2048, 2048);
  const s = moonLight.shadow.camera;
  s.left = s.bottom = -45;
  s.right = s.top = 45;
  s.near = 1;
  s.far = 160;
  scene.add(moonLight, moonLight.target);

  return {
    sea,
    moonLight,
    update(t, reducedMotion) {
      if (!reducedMotion) waterTex.offset.set(Math.sin(t * 0.05) * 0.4, t * 0.02);
    },
  };
}

// 따뜻한 등불(점광원 + 빛나는 갓)
export function lamp(scene, x, z, { height = 2.6, intensity = 14, distance = 12, color = '#ffb35c' } = {}) {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, height, 6), lambert({ color: '#3d342c', kind: 'wood', seed: 12 }));
  pole.position.y = height / 2;
  const glow = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.5, 0.42), new THREE.MeshBasicMaterial({ color: '#ffd38a' }));
  glow.position.y = height + 0.15;
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.3, 4), lambert({ color: '#2f2a26', kind: 'plain', seed: 13 }));
  cap.position.y = height + 0.55;
  cap.rotation.y = Math.PI / 4;
  const light = new THREE.PointLight(color, intensity, distance, 1.6);
  light.position.y = height + 0.1;
  g.add(pole, glow, cap, light);
  g.position.set(x, 0, z);
  scene.add(g);
  return g;
}
