// 밤하늘: 실제 날짜로 계산한 달 모양, 방문마다 바뀌는 날씨(맑음·안개·반딧불이).
import * as THREE from 'three/webgpu';
import { canvasTexture, mulberry32 } from './textures.js';

const SYNODIC = 29.530588853;
const NEW_MOON_REF = Date.UTC(2000, 0, 6, 18, 14); // 기준 삭(2000-01-06 18:14 UTC)

// 0 = 삭, 0.5 = 보름, 1 = 다음 삭
export function moonPhase(date = new Date()) {
  const days = (date.getTime() - NEW_MOON_REF) / 86400000;
  return (((days / SYNODIC) % 1) + 1) % 1;
}
// 밝게 보이는 비율 0~1
export const moonIllumination = (phase) => (1 - Math.cos(phase * Math.PI * 2)) / 2;

export const WEATHERS = ['clear', 'fog', 'fireflies'];
export const WEATHER_NAMES = { clear: '맑음', fog: '안개', fireflies: '반딧불이' };
export function pickWeather(last, rnd = Math.random) {
  const options = WEATHERS.filter((w) => w !== last);
  return options[Math.floor(rnd() * options.length)];
}

function drawMoon(phase) {
  return canvasTexture(256, 256, (g, w) => {
    const R = w * 0.42, c = w / 2;
    g.clearRect(0, 0, w, w);
    // 은은한 빛무리
    const halo = g.createRadialGradient(c, c, R * 0.8, c, c, w / 2);
    halo.addColorStop(0, 'rgba(255,240,200,0.35)');
    halo.addColorStop(1, 'rgba(255,240,200,0)');
    g.fillStyle = halo;
    g.fillRect(0, 0, w, w);
    // 어두운 원판
    g.fillStyle = 'rgba(60,70,110,0.55)';
    g.beginPath();
    g.arc(c, c, R, 0, Math.PI * 2);
    g.fill();
    // 밝은 부분: 반원 + 타원(위상에 따라)
    const waxing = phase < 0.5;
    const k = Math.cos(phase * Math.PI * 2); // 1 삭 → -1 보름
    g.fillStyle = '#fff3cf';
    g.beginPath();
    g.arc(c, c, R, -Math.PI / 2, Math.PI / 2, !waxing);
    g.ellipse(c, c, Math.abs(k) * R, R, 0, Math.PI / 2, -Math.PI / 2, (k > 0) === waxing);
    g.fill();
    // 손그림 테두리
    g.strokeStyle = 'rgba(40,36,30,0.6)';
    g.lineWidth = 3;
    g.beginPath();
    g.arc(c + 1, c - 1, R, 0, Math.PI * 2);
    g.stroke();
  });
}

function drawSkyGradient(starCount, seed) {
  return canvasTexture(64, 512, (g, w, h) => {
    const grd = g.createLinearGradient(0, 0, 0, h);
    grd.addColorStop(0, '#0c1030');
    grd.addColorStop(0.45, '#1d2453');
    grd.addColorStop(0.5, '#3b3f72');
    grd.addColorStop(0.53, '#141a3c');
    grd.addColorStop(1, '#0a0d24');
    g.fillStyle = grd;
    g.fillRect(0, 0, w, h);
    const r = mulberry32(seed);
    for (let i = 0; i < starCount; i++) {
      g.fillStyle = `rgba(255,245,220,${0.4 + r() * 0.6})`;
      g.fillRect(r() * w, r() * h * 0.46, 1, 1);
    }
  });
}

export function createSky(scene, { phase, weather, quality, reducedMotion }) {
  const illum = moonIllumination(phase);
  const group = new THREE.Group();
  scene.add(group);

  // 하늘 돔
  const skyTex = drawSkyGradient(weather === 'clear' ? 260 : 90, 7);
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(450, 32, 16),
    new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false, depthWrite: false }),
  );
  group.add(dome);

  // 달
  const moonDir = new THREE.Vector3(-0.35, 0.42, -1).normalize();
  const moon = new THREE.Mesh(
    new THREE.PlaneGeometry(60, 60),
    new THREE.MeshBasicMaterial({ map: drawMoon(phase), transparent: true, fog: false, depthWrite: false }),
  );
  moon.position.copy(moonDir).multiplyScalar(380);
  group.add(moon);

  // 바다 위 달빛 길 (밝기 = 달 모양)
  const pathTex = canvasTexture(64, 256, (g, w, h) => {
    const grd = g.createLinearGradient(0, 0, 0, h);
    grd.addColorStop(0, 'rgba(255,236,180,0)');
    grd.addColorStop(0.3, 'rgba(255,236,180,0.5)');
    grd.addColorStop(1, 'rgba(255,236,180,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, w, h);
    const r = mulberry32(3);
    g.fillStyle = 'rgba(10,14,40,0.6)';
    for (let i = 0; i < 160; i++) g.fillRect(r() * w, r() * h, 6 + r() * 20, 2);
  });
  const moonPath = new THREE.Mesh(
    new THREE.PlaneGeometry(26, 300),
    new THREE.MeshBasicMaterial({
      map: pathTex,
      transparent: true,
      opacity: 0.25 + illum * 0.6,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    }),
  );
  moonPath.rotation.x = -Math.PI / 2;
  moonPath.rotation.z = Math.atan2(moonDir.x, -moonDir.z);
  moonPath.position.set(moonDir.x * 170, -0.55, moonDir.z * 170);
  group.add(moonPath);

  // 날씨
  if (weather === 'fog') scene.fog = new THREE.Fog('#2a3160', 25, 120);
  else scene.fog = new THREE.Fog('#141a3c', 140, 420);

  let fireflies = null;
  if (weather === 'fireflies' && quality !== 'low') {
    const n = reducedMotion ? 30 : 120;
    const pos = new Float32Array(n * 3);
    const base = [];
    const r = mulberry32(11);
    for (let i = 0; i < n; i++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 34;
      base.push([Math.cos(a) * d, 0.6 + r() * 3, Math.sin(a) * d, r() * 10]);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    fireflies = new THREE.Points(
      geo,
      new THREE.PointsMaterial({ color: '#ffe68a', size: 0.22, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    fireflies.userData.base = base;
    group.add(fireflies);
  }

  return {
    moonDir,
    illum,
    update(t, camera) {
      dome.position.copy(camera.position);
      moon.position.copy(camera.position).addScaledVector(moonDir, 380);
      moon.lookAt(camera.position);
      if (fireflies) {
        const p = fireflies.geometry.attributes.position;
        const speed = reducedMotion ? 0.1 : 0.5;
        fireflies.userData.base.forEach(([x, y, z, o], i) => {
          p.setXYZ(i, x + Math.sin(t * speed + o) * 0.6, y + Math.sin(t * speed * 1.3 + o * 2) * 0.3, z + Math.cos(t * speed * 0.8 + o) * 0.6);
        });
        p.needsUpdate = true;
        fireflies.material.opacity = reducedMotion ? 0.8 : 0.6 + Math.sin(t * 2) * 0.3;
      }
    },
  };
}
