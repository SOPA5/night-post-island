import * as THREE from 'three/webgpu';
import { buildEnvironment } from './world.js';
import { createSky, moonPhase } from './sky.js';

const params = new URLSearchParams(location.search);
const $ = (id) => document.getElementById(id);
const state = (window.__game = { backend: null, ready: false });

async function start3D() {
  document.body.classList.add('mode-3d');
  $('ui').hidden = false;
  const canvas = $('scene');
  const renderer = new THREE.WebGPURenderer({ canvas, antialias: true, forceWebGL: params.has('webgl') });
  await renderer.init();
  state.backend = renderer.backend.isWebGPUBackend ? 'webgpu' : 'webgl';
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.setSize(innerWidth, innerHeight);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 1000);
  camera.position.set(0, 26, 78);
  camera.lookAt(0, 0, 10);

  const phase = moonPhase();
  const sky = createSky(scene, { phase, weather: 'clear', quality: 'mid', reducedMotion: false });
  const env = buildEnvironment(scene, { moonIllum: sky.illum, moonDir: sky.moonDir, quality: 'mid' });

  addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
  });

  const clock = new THREE.Clock();
  renderer.setAnimationLoop(() => {
    const t = clock.getElapsedTime();
    env.update(t, false);
    sky.update(t, camera);
    renderer.render(scene, camera);
  });
  state.ready = true;
  $('entry-status').textContent = '준비됐어요.';
}

start3D().catch((err) => {
  console.error(err);
  document.body.classList.remove('mode-3d');
  $('ui').hidden = true;
});
