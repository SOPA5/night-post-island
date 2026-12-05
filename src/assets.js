// 실물 자원 불러오기: Poly Haven(CC0) 모델(.glb, meshopt+webp)과 사진 질감(webp).
import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const BASE = import.meta.env.BASE_URL;
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const texLoader = new THREE.TextureLoader();
const models = {}, maps = {}, pending = [];

export function loadModel(id) {
  models[id] ??= loader.loadAsync(`${BASE}models/${id}.glb`).then((g) => {
    g.scene.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = o.receiveShadow = true;
      if (o.material.map) o.material.map.anisotropy = 4;
    });
    return g.scene;
  });
  return models[id];
}

// 모델을 원하는 높이(또는 크기)로 맞춰 바닥에 세운 복제본
const box = new THREE.Box3(), size = new THREE.Vector3();
export async function placeModel(id, { height, width, at = [0, 0, 0], rotY = 0, parent }) {
  const src = await loadModel(id);
  const m = src.clone(true);
  box.setFromObject(m);
  box.getSize(size);
  const s = height ? height / size.y : width / Math.max(size.x, size.z);
  m.scale.setScalar(s);
  const g = new THREE.Group();
  m.position.set(-((box.min.x + box.max.x) / 2) * s, -box.min.y * s, -((box.min.z + box.max.z) / 2) * s);
  g.add(m);
  g.position.set(...at);
  g.rotation.y = rotY;
  parent?.add(g);
  g.userData.size = size.clone().multiplyScalar(s);
  return g;
}

function map(id, kind, srgb) {
  const key = `${id}_${kind}`;
  if (!maps[key]) {
    let done;
    pending.push(new Promise((r) => (done = r)));
    const t = texLoader.load(`${BASE}textures/${key}.webp`, done, undefined, done);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    maps[key] = t;
  }
  return maps[key];
}
const rep = (t, r) => {
  if (r[0] === 1 && r[1] === 1) return t;
  const c = t.clone();
  c.repeat.set(r[0], r[1]);
  return c;
};

// 사진 질감 PBR 재질. arm = AO(R)·거칠기(G)·금속(B)
export function pbr(id, { repeat = [1, 1], color = '#ffffff', ...extra } = {}) {
  const arm = rep(map(id, 'arm'), repeat);
  return new THREE.MeshStandardMaterial({
    map: rep(map(id, 'diff', true), repeat),
    normalMap: rep(map(id, 'nor'), repeat),
    aoMap: arm,
    roughnessMap: arm,
    metalnessMap: arm,
    metalness: 1,
    color,
    ...extra,
  });
}

// 지금까지 요청한 질감이 다 받아졌는지(첫 화면 준비 판정용)
export const texturesReady = () => Promise.all(pending);
