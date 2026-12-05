// 서울 실제 시각의 하늘: 물리 기반 하늘(SkyMesh) + 그 하늘로 만든 반사광,
// 해 또는 달이 비추는 방향광(그림자), 밤엔 별·달, 날씨(맑음·바다 안개·반딧불이).
import * as THREE from 'three/webgpu';
import { SkyMesh } from 'three/addons/objects/SkyMesh.js';
import { mulberry32 } from './textures.js';
import { moonIllumination, moonPhase, moonPosition, sunPosition, skyDir } from './sky-math.js';

export * from './sky-math.js';

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// 실제 달처럼 보이는 원판(바다·고원 무늬 + 위상 그림자)
function moonTexture(phase) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d'), R = 118, m = 128;
  const r = mulberry32(9);
  g.fillStyle = '#d9d6cc';
  g.beginPath(); g.arc(m, m, R, 0, Math.PI * 2); g.fill();
  g.save(); g.clip();
  for (let i = 0; i < 26; i++) {
    g.fillStyle = `rgba(120,118,112,${0.15 + r() * 0.3})`;
    g.beginPath(); g.arc(m + (r() - 0.5) * 180, m + (r() - 0.5) * 180, 10 + r() * 34, 0, Math.PI * 2); g.fill();
  }
  // 위상: 어두운 쪽을 덮는다
  const waxing = phase < 0.5, k = Math.cos(phase * Math.PI * 2);
  g.fillStyle = 'rgba(8,10,18,0.94)';
  g.beginPath();
  g.arc(m, m, R + 1, -Math.PI / 2, Math.PI / 2, waxing);
  g.ellipse(m, m, Math.abs(k) * (R + 1), R + 1, 0, Math.PI / 2, -Math.PI / 2, (k < 0) === waxing);
  g.fill();
  g.restore();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createSky(scene, renderer, { weather, reducedMotion, date = new Date() }) {
  const group = new THREE.Group();
  scene.add(group);

  // 하늘
  const sky = new SkyMesh();
  sky.scale.setScalar(1800);
  sky.cloudCoverage.value = weather === 'fog' ? 0.65 : 0.35;
  sky.cloudDensity.value = 0.45;
  group.add(sky);
  // 반사광용 작은 하늘(같은 해 위치)
  const envScene = new THREE.Scene();
  const envSky = new SkyMesh();
  envSky.scale.setScalar(50);
  envSky.showSunDisc.value = 0;
  envScene.add(envSky);
  const pmrem = new THREE.PMREMGenerator(renderer);
  let envRT = null;

  // 어스름 덮개: 해가 지평선 근처·아래일 때 물리 하늘의 윗부분이 초록·갈색으로 뜨는 걸 깊은 파랑으로 덮는다.
  // 꼭대기는 진하게, 지평선은 투명하게 해서 노을 띠와 밤하늘 배경이 비친다.
  const domeGeo = new THREE.SphereGeometry(1000, 32, 16);
  { const p = domeGeo.attributes.position, col = new Float32Array(p.count * 4);
    for (let i = 0; i < p.count; i++) col.set([1, 1, 1, smooth(0.02, 0.55, p.getY(i) / 1000)], i * 4);
    domeGeo.setAttribute('color', new THREE.BufferAttribute(col, 4)); }
  const domeMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.BackSide, fog: false });
  const dome = new THREE.Mesh(domeGeo, domeMat);
  dome.renderOrder = -1; // 별·달보다 먼저
  group.add(dome);

  // 별
  const N = 1400, starPos = new Float32Array(N * 3), rs = mulberry32(21);
  for (let i = 0; i < N; i++) {
    const a = rs() * Math.PI * 2, y = rs() * 0.98 + 0.02, h = Math.sqrt(1 - y * y);
    starPos.set([Math.cos(a) * h * 1500, y * 1500, Math.sin(a) * h * 1500], i * 3);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const starMat = new THREE.PointsMaterial({ color: '#fff8e8', size: 1.6, sizeAttenuation: false, transparent: true, depthWrite: false, fog: false });
  const stars = new THREE.Points(starGeo, starMat);
  group.add(stars);

  // 달
  const phase = moonPhase(date);
  const illum = moonIllumination(phase);
  const moon = new THREE.Mesh(
    new THREE.PlaneGeometry(70, 70),
    new THREE.MeshBasicMaterial({ map: moonTexture(phase), transparent: true, depthWrite: false, fog: false, toneMapped: false }),
  );
  group.add(moon);

  // 빛: 하늘빛(반구) + 해/달 방향광
  const hemi = new THREE.HemisphereLight('#cfe0ff', '#5a4b3a', 0.4);
  scene.add(hemi);
  const light = new THREE.DirectionalLight('#fff1d6', 3);
  light.shadow.bias = -0.0004;
  light.shadow.normalBias = 0.03;
  light.shadow.radius = 3;
  const sc = light.shadow.camera;
  sc.left = sc.bottom = -48; sc.right = sc.top = 48; sc.near = 1; sc.far = 260;
  scene.add(light, light.target);

  // 반딧불이(밤에만)
  let fireflies = null;
  if (weather === 'fireflies') {
    const n = reducedMotion ? 30 : 110, pos = new Float32Array(n * 3), base = [], r = mulberry32(11);
    for (let i = 0; i < n; i++) { const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 33; base.push([Math.cos(a) * d, 0.5 + r() * 2.5, Math.sin(a) * d, r() * 10]); }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    fireflies = new THREE.Points(geo, new THREE.PointsMaterial({ color: '#d9ff7a', size: 0.09, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    fireflies.userData.base = base;
    group.add(fireflies);
  }

  const nightSky = new THREE.Color('#0a1222'), twilightSky = new THREE.Color();
  const state = { sunAlt: 0, moonAlt: 0, night: 0, sunDir: new THREE.Vector3(), moonDir: new THREE.Vector3(), date };
  const lightDir = new THREE.Vector3(0, 1, 0);
  let shadowsOn = false;

  function setTime(d) {
    state.date = d;
    const sp = sunPosition(d), mp = moonPosition(d);
    state.sunAlt = sp.alt;
    state.sunAz = sp.az;
    state.moonAlt = mp.alt;
    state.sunDir.set(...skyDir(sp));
    state.moonDir.set(...skyDir(mp));
    const day = smooth(-6, 6, sp.alt); // 0 밤 ~ 1 낮
    state.night = 1 - day;
    sky.sunPosition.value.copy(state.sunDir);
    envSky.sunPosition.value.copy(state.sunDir);
    // 노을빛: 해가 낮을수록 대기가 탁하고 붉게
    const low = 1 - smooth(0, 25, sp.alt);
    sky.turbidity.value = envSky.turbidity.value = (weather === 'fog' ? 9 : 3) + low * 4;
    sky.rayleigh.value = envSky.rayleigh.value = 1.2 + low * 1.8;

    // 방향광: 낮엔 해, 밤엔 달(달이 떠 있을 때)
    const useSun = sp.alt > -3;
    if (useSun) {
      light.color.set('#ffd2a0').lerp(new THREE.Color('#fff6ea'), smooth(2, 35, sp.alt));
      light.intensity = 3.4 * smooth(-3, 8, sp.alt) * (weather === 'fog' ? 0.55 : 1);
    } else {
      light.color.set('#9db4ff');
      light.intensity = mp.alt > 0 ? 0.12 + illum * 0.5 : 0.05;
    }
    lightDir.copy(useSun ? state.sunDir : state.moonDir);
    if (lightDir.y < 0.08) lightDir.y = 0.08; // 지평선 밑에서 비추지 않게
    lightDir.normalize();
    light.castShadow = shadowsOn && (useSun ? sp.alt > 0.5 : mp.alt > 5);
    hemi.color.set(useSun ? '#cfe0ff' : '#4a5d99');
    hemi.groundColor.set(useSun ? '#6b5a45' : '#1a1c2a');
    hemi.intensity = 0.24 + day * 0.24;
    renderer.toneMappingExposure = 0.9 + state.night * 0.9;
    // 깊은 밤엔 물리 하늘이 새까매서, 남색 밤하늘로 바꾼다(어스름까지는 물리 하늘)
    sky.visible = sp.alt > -3;
    const deep = smooth(-1, -12, sp.alt); // 0 해 질 무렵 ~ 1 깊은 밤
    domeMat.opacity = smooth(7, -2, sp.alt) * (weather === 'fog' ? 0.6 : 1);
    domeMat.color.set('#1c3263').lerp(new THREE.Color('#040914'), deep);
    dome.visible = domeMat.opacity > 0.01;
    scene.background = twilightSky.set('#3b4b70').lerp(nightSky, deep);

    // 별·달 보이기
    starMat.opacity = smooth(-4, -12, sp.alt) * (weather === 'fog' ? 0.25 : 1);
    stars.visible = starMat.opacity > 0.01;
    moon.visible = mp.alt > -2;
    moon.material.opacity = 0.35 + 0.65 * state.night;
    if (fireflies) fireflies.visible = state.night > 0.6;

    // 안개: 하늘 지평선 색과 맞춘다
    const fogDay = new THREE.Color(weather === 'fog' ? '#c9d2d8' : '#b9cde0');
    const fogColor = new THREE.Color(weather === 'fog' ? '#2b3448' : '#0d1424').lerp(fogDay, day).lerp(new THREE.Color('#e8a878'), low * day * 0.35);
    scene.fog = weather === 'fog' ? new THREE.Fog(fogColor, 12, 110) : new THREE.Fog(fogColor, 120, 900);
    scene.environmentIntensity = 0.12 + day * 0.43; // 하늘빛이 너무 세면 그림자가 옅어진다

    // 반사광 다시 만들기
    envRT?.dispose();
    envRT = pmrem.fromScene(envScene);
    scene.environment = envRT.texture;
  }
  setTime(date);

  return {
    state,
    illum,
    phase,
    light,
    setTime,
    setShadows(on, size) {
      shadowsOn = on;
      if (light.shadow.mapSize.x !== size) {
        light.shadow.mapSize.set(size, size);
        light.shadow.map?.dispose();
        light.shadow.map = null;
      }
      setTime(state.date);
    },
    update(t, camera) {
      sky.position.copy(camera.position);
      stars.position.copy(camera.position);
      dome.position.copy(camera.position);
      moon.position.copy(camera.position).addScaledVector(state.moonDir, 1200);
      moon.lookAt(camera.position);
      light.target.position.set(0, 0, 0);
      light.position.copy(lightDir).multiplyScalar(130);
      if (fireflies?.visible) {
        const p = fireflies.geometry.attributes.position, sp = reducedMotion ? 0.1 : 0.5;
        fireflies.userData.base.forEach(([x, y, z, o], i) => p.setXYZ(i, x + Math.sin(t * sp + o) * 0.6, y + Math.sin(t * sp * 1.3 + o * 2) * 0.3, z + Math.cos(t * sp * 0.8 + o) * 0.6));
        p.needsUpdate = true;
        fireflies.material.opacity = reducedMotion ? 0.8 : 0.55 + Math.sin(t * 2) * 0.35;
      }
    },
  };
}
