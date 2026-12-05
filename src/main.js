import * as THREE from 'three/webgpu';
import { buildEnvironment, ENDLESS } from './world.js';
import { createSky, moonPhase } from './sky.js';
import { createPhysics } from './physics.js';
import { createPlayer } from './player.js';
import { createInput } from './input.js';
import { SPAWN, PLAZA, LAYOUT, addColliders } from './places.js';
import { buildPlaces } from './buildings.js';
import { createUI } from './ui.js';
import { aboutPanel, projectPanel, talksPanel, contactPanel, signPanel } from './panels.js';

const params = new URLSearchParams(location.search);
const $ = (id) => document.getElementById(id);
const state = (window.__game = { backend: null, ready: false, entered: false, player: { x: 0, y: 0, z: 0 }, nearest: null, panel: null });
const touch = matchMedia('(pointer: coarse)').matches;
if (touch) document.body.classList.add('touch');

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

  $('entry-status').textContent = '손글씨 펜을 꺼내는 중…';
  await Promise.race([document.fonts.load("700 40px 'Gaegu'"), new Promise((r) => setTimeout(r, 2500))]);

  $('entry-status').textContent = '물리 엔진을 깨우는 중…';
  const physics = await createPhysics();
  addColliders(physics);
  const places = buildPlaces(scene, physics, { reducedMotion: false });
  const player = createPlayer(scene, physics, camera, SPAWN);
  const input = createInput(canvas, $('stick'), $('stick-knob'));
  input.setEnabled(false);

  const ui = createUI({ onOpenChange: (open) => input.setEnabled(!open && state.entered) });

  // ---------- 상호작용 ----------
  const itemById = Object.fromEntries(places.items.map((it) => [it.id, it]));
  const lookAtPlace = (x, z) => {
    player.cam.yaw = Math.atan2(-(x - player.pos.x), -(z - player.pos.z));
  };
  const signPlaces = [
    { id: 'lighthouse', label: '등대 · 소개', at: LAYOUT.lighthouse },
    { id: 'cabins', label: '오두막 거리 · 프로젝트', at: LAYOUT.cabins[1] },
    { id: 'board', label: '게시판 · 강의와 글', at: LAYOUT.board },
    { id: 'mailbox', label: '우체통 · 연락처', at: LAYOUT.mailbox },
    { id: 'post', label: '우체국', at: LAYOUT.postOffice },
  ];

  function showPanel(p, id) {
    state.panel = id;
    ui.panel({ ...p, onClose: () => (state.panel = null) });
  }

  function interact(it) {
    if (!it || ui.isOpen) return;
    switch (it.kind) {
      case 'about': return showPanel(aboutPanel(), it.id);
      case 'project': return showPanel(projectPanel(it.index), it.id);
      case 'talks': return showPanel(talksPanel(), it.id);
      case 'contact': return showPanel(contactPanel(null), it.id);
      case 'sign': {
        showPanel(signPanel(signPlaces), it.id);
        $('panel-body').querySelectorAll('[data-look]').forEach((b) =>
          b.addEventListener('click', () => {
            const p = signPlaces.find((s) => s.id === b.dataset.look);
            ui.close();
            lookAtPlace(p.at.x, p.at.z);
          }),
        );
        return;
      }
      case 'npc': return ui.talk(['오늘 밤은 바쁘네요. 천천히 둘러봐요.']);
      case 'seagull': return ui.toast('갈매기: 꾸룩… (다시 잠듦)');
    }
  }
  state.interact = (id) => interact(itemById[id]);

  input.on('interact', () => state.entered && interact(state.nearestItem));
  $('act').addEventListener('click', () => interact(state.nearestItem));

  // 화면을 짧게 누르면 그 물건
  const ray = new THREE.Raycaster();
  const pickables = places.items.flatMap((it) => it.pick || []);
  input.on('tap', (x, y) => {
    if (!state.entered || ui.isOpen) return;
    ray.setFromCamera(new THREE.Vector2((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1), camera);
    const hit = ray.intersectObjects(pickables, false)[0];
    if (hit && hit.distance < 40) interact(itemById[hit.object.userData.interactId]);
  });

  state.teleport = (x, z) => player.teleport(x, z);

  function enter(withSound) {
    $('entry').hidden = true;
    $('hud').hidden = false;
    if (touch) $('touch').hidden = false;
    state.entered = true;
    input.setEnabled(true);
    state.sound = withSound;
    canvas.focus?.();
  }
  $('enter-quiet').onclick = () => enter(false);
  $('enter-sound').onclick = () => enter(true);
  $('btn-lost').onclick = () => player.teleport(PLAZA.x, PLAZA.z + 2);
  $('btn-help').onclick = () => ui.open($('help'));

  addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
  });

  function findNearest() {
    let best = null, bd = Infinity;
    for (const it of places.items) {
      if (it.tapOnly) continue;
      const d = Math.hypot(it.anchor.x - player.pos.x, it.anchor.z - player.pos.z);
      if (d < it.radius && d < bd) { best = it; bd = d; }
    }
    return best;
  }

  let last = performance.now(), t = 0;
  renderer.setAnimationLoop(() => {
    const now = performance.now();
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    t += dt;
    state.fps = state.fps ? state.fps * 0.95 + (1 / Math.max(dt, 1e-3)) * 0.05 : 30;

    physics.step(dt);
    player.update(dt, input.axis(), input.takeLook(), { carry: false, reducedMotion: false, fidget: state.entered });
    if (player.pos.x > ENDLESS.wrapAt && Math.abs(player.pos.z - ENDLESS.z) < 2) player.shift(-ENDLESS.wrapBy, 0);

    const nearest = state.entered ? findNearest() : null;
    state.nearestItem = nearest;
    state.nearest = nearest?.id ?? null;
    for (const it of places.items) if (!it.reveal.locked) it.reveal.target = it === nearest ? 1 : 0;
    // 다가간 물건 쪽으로 카메라가 살짝 고개를 돌림
    let glance = 0;
    if (nearest) {
      let diff = Math.atan2(-(nearest.anchor.x - player.pos.x), -(nearest.anchor.z - player.pos.z)) - player.cam.yaw;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      glance = THREE.MathUtils.clamp(diff * 0.3, -0.3, 0.3);
    }
    player.cam.glanceYaw += (glance - player.cam.glanceYaw) * Math.min(1, dt * 2);

    places.sopa.face(camera, false);
    places.gull.lookAt(camera.position.x, places.gull.getWorldPosition(new THREE.Vector3()).y, camera.position.z);
    places.update(t, dt);
    ui.labels(places.items, camera, ui.isOpen ? null : nearest, { touch, letterFor: () => false });
    $('act').hidden = !nearest || ui.isOpen;
    if (nearest) $('act').textContent = '보기';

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
