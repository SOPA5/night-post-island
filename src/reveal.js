// 연필 스케치 → 수채 색칠이 아래에서 위로 번지듯 바뀌는 재질 (TSL: WebGPU·WebGL 둘 다 동작).
import * as THREE from 'three/webgpu';
import { Fn, texture, uv, uniform, mix, step, fract, sin, dot, vec2, float } from 'three/tsl';
import { drawSurface } from './textures.js';

export function revealMaterial(opts) {
  const sketch = drawSurface({ ...opts, painted: false });
  const paint = drawSurface({ ...opts, painted: true });
  const progress = uniform(0);
  // 노드를 두 곳(색·발광)에 재사용하면 셰이더 변수가 꼬여서, 쓸 때마다 새 그래프를 만든다
  const colorNode = Fn(() => {
    const u = uv();
    const grain = fract(sin(dot(u.mul(40.0), vec2(12.9898, 78.233))).mul(43758.5453));
    // 아래(uv.y=0)부터 위로 번진다
    const edge = u.y.add(grain.mul(0.15)).add(sin(u.x.mul(14.0)).mul(0.04)).add(float(0.02));
    return mix(texture(sketch, u), texture(paint, u), step(edge, progress.mul(1.5)));
  });
  const m = new THREE.MeshLambertNodeMaterial();
  m.colorNode = colorNode();
  m.emissiveNode = colorNode().rgb.mul(0.16); // 밤에도 그림이 읽히게
  m.userData.progress = progress;
  return m;
}

// 같은 물건의 재질들을 한꺼번에 칠하기
export function revealGroup(materials) {
  let value = 0, target = 0, locked = false;
  return {
    materials,
    set target(v) { if (!locked) target = v; },
    lock() { locked = true; target = 1; },
    get locked() { return locked; },
    get value() { return value; },
    update(dt, instant) {
      value = instant ? target : value + (target - value) * Math.min(1, dt * 3.2);
      for (const m of materials) m.userData.progress.value = value;
    },
  };
}
