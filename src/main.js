import * as THREE from 'three/webgpu';
import { buildEnvironment, ENDLESS } from './world.js';
import { createSky, moonPhase } from './sky.js';
import { createPhysics } from './physics.js';
import { createPlayer } from './player.js';
import { createInput } from './input.js';
import { SPAWN, PLAZA, addColliders } from './places.js';

const params = new URLSearchParams(location.search);
const $ = (id) => document.getElementById(id);
const state = (window.__game = { backend: null, ready: false, entered: false, player: { x: 0, y: 0, z: 0 } });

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

  $('entry-status').textContent = '물리 엔진을 깨우는 중…';
  const physics = await createPhysics();
  addColliders(physics);
  const player = createPlayer(scene, physics, camera, SPAWN);
  const input = createInput(canvas, $('stick'), $('stick-knob'));
  input.setEnabled(false);

  state.teleport = (x, z) => player.teleport(x, z);

  function enter(withSound) {
    $('entry').hidden = true;
    $('hud').hidden = false;
    input.setEnabled(true);
    state.entered = true;
    state.sound = withSound;
  }
  $('enter-quiet').onclick = () => enter(false);
  $('enter-sound').onclick = () => enter(true);
  $('btn-lost').onclick = () => player.teleport(PLAZA.x, PLAZA.z + 2);

  addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
  });

  let last = performance.now(), t = 0;
  renderer.setAnimationLoop(() => {
    const now = performance.now();
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    t += dt;
    state.fps = state.fps ? state.fps * 0.95 + (1 / Math.max(dt, 1e-3)) * 0.05 : 30;

    physics.step(dt);
    player.update(dt, input.axis(), input.takeLook(), { carry: false, reducedMotion: false, fidget: state.entered });

    // 끝나지 않는 잔교
    if (player.pos.x > ENDLESS.wrapAt && Math.abs(player.pos.z - ENDLESS.z) < 2) player.shift(-ENDLESS.wrapBy, 0);

    state.player = { x: player.pos.x, y: player.pos.y, z: player.pos.z };
    env.update(t, false);
    sky.update(t, camera);
    renderer.render(scene, camera);
  });

  $('entry-status').textContent = '준비됐어요.';
  $('enter-quiet').disabled = $('enter-sound').disabled = false;
  state.ready = true;
}

start3D().catch((err) => {
  console.error(err);
  document.body.classList.remove('mode-3d');
  $('ui').hidden = true;
});
