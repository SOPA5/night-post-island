import * as THREE from 'three/webgpu';
import { buildEnvironment, ENDLESS } from './world.js';
import { createSky, moonPhase, moonName, pickWeather, WEATHERS, WEATHER_NAMES } from './sky.js';
import { createPhysics } from './physics.js';
import { createPlayer } from './player.js';
import { createInput } from './input.js';
import { SPAWN, PLAZA, LAYOUT, addColliders } from './places.js';
import { buildPlaces } from './buildings.js';
import { createUI } from './ui.js';
import { aboutPanel, projectPanel, talksPanel, contactPanel, signPanel, endingPanel } from './panels.js';
import { createQuest, ACHIEVEMENTS, LETTERS } from './quest.js';
import { createGuides, createMarkers, createEnvelopeFlight, createPaperBoat } from './guides.js';
import { createAudio } from './audio.js';
import { content } from './content.js';
import { esc } from './plain.js';

const params = new URLSearchParams(location.search);
const $ = (id) => document.getElementById(id);
const state = (window.__game = { backend: null, ready: false, entered: false, player: { x: 0, y: 0, z: 0 }, nearest: null });
const touch = matchMedia('(pointer: coarse)').matches;
if (touch) document.body.classList.add('touch');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches || params.has('still');
if (reducedMotion) document.body.classList.add('reduced');

// 품질 3단계: 해상도 상한 · 그림자 · 입자
const QUALITY = {
  low: { name: '낮음', ratio: 1, shadow: false, particles: false },
  mid: { name: '보통', ratio: 1.5, shadow: false, particles: true },
  high: { name: '높음', ratio: 2, shadow: true, particles: true },
};
const QKEY = 'night-post-island:quality';
const savedQuality = (() => { try { return localStorage.getItem(QKEY); } catch { return null; } })();
const autoQuality = () => (touch || (navigator.deviceMemory ?? 8) <= 4 || (navigator.hardwareConcurrency ?? 8) <= 4 ? 'low' : 'mid');

// ---------- 일반 페이지 ↔ 3D ----------
const view = { renderer: null, loop: null, input: null, ui: null };
function showPlain(note) {
  document.body.classList.remove('mode-3d');
  document.body.classList.add('mode-plain');
  $('ui').hidden = true;
  view.renderer?.setAnimationLoop(null); // 3D를 멈춰 배터리·자원 아끼기
  view.input?.setEnabled(false);
  $('back-3d').hidden = !(state.ready || params.has('plain'));
  if (note) {
    let p = $('plain-note');
    if (!p) { p = document.createElement('p'); p.id = 'plain-note'; p.className = 'plain-meta'; $('plain').querySelector('.plain-bar').after(p); }
    p.textContent = note;
  }
  state.mode = 'plain';
  scrollTo(0, 0);
  $('plain').focus({ preventScroll: true });
}
function show3D() {
  if (params.has('plain')) { location.search = ''; return; }
  document.body.classList.add('mode-3d');
  document.body.classList.remove('mode-plain');
  $('ui').hidden = false;
  view.renderer?.setAnimationLoop(view.loop);
  view.input?.setEnabled(state.entered && !view.ui?.isOpen);
  state.mode = '3d';
  $('scene').focus?.();
}
document.querySelectorAll('[data-action="plain"]').forEach((el) => el.addEventListener('click', (e) => { e.preventDefault(); showPlain(); }));
$('back-3d').addEventListener('click', show3D);

async function start3D() {
  document.body.classList.add('mode-3d');
  $('ui').hidden = false;
  state.mode = '3d';
  const quest = createQuest();
  const visit = quest.visit();
  const weather = WEATHERS.includes(params.get('weather')) ? params.get('weather') : pickWeather(quest.saved.lastWeather);
  quest.setWeather(weather);
  if (quest.saved.sound) {
    // 지난번에 소리를 켰다면 그 버튼을 먼저 보여 준다
    $('enter-sound').classList.add('btn-main');
    $('enter-quiet').classList.remove('btn-main');
    $('enter-sound').after($('enter-quiet'));
  }

  const canvas = $('scene');
  const renderer = new THREE.WebGPURenderer({ canvas, antialias: true, forceWebGL: params.has('webgl') });
  await renderer.init();
  view.renderer = renderer;
  state.backend = renderer.backend.isWebGPUBackend ? 'webgpu' : 'webgl';
  renderer.shadowMap.enabled = true;
  renderer.setSize(innerWidth, innerHeight);
  let quality = QUALITY[params.get('q')] ? params.get('q') : QUALITY[savedQuality] ? savedQuality : autoQuality();
  let userPickedQuality = !!savedQuality || params.has('q');

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 1000);
  camera.position.set(0, 26, 78);
  camera.lookAt(0, 0, 10);

  const phase = moonPhase();
  const sky = createSky(scene, { phase, weather, quality, reducedMotion });
  const env = buildEnvironment(scene, { moonIllum: sky.illum, moonDir: sky.moonDir, quality });
  function applyQuality(q) {
    quality = q;
    const Q = QUALITY[q];
    renderer.setPixelRatio(Math.min(devicePixelRatio, Q.ratio));
    renderer.setSize(innerWidth, innerHeight);
    env.moonLight.castShadow = Q.shadow;
    sky.setParticles(Q.particles);
    $('quality-name').textContent = Q.name;
    state.quality = q;
  }
  applyQuality(quality);
  state.weather = weather;
  state.moon = moonName(phase);

  $('entry-status').textContent = '손글씨 펜을 꺼내는 중…';
  await Promise.race([document.fonts.load("700 40px 'Gaegu'"), new Promise((r) => setTimeout(r, 2500))]);

  $('entry-status').textContent = '물리 엔진을 깨우는 중…';
  const physics = await createPhysics();
  addColliders(physics);
  const places = buildPlaces(scene, physics, { reducedMotion });
  places.setNight(visit.visits);
  places.setFlag(visit.replyPending);
  const player = createPlayer(scene, physics, camera, SPAWN);
  const input = createInput(canvas, $('stick'), $('stick-knob'));
  input.setEnabled(false);
  view.input = input;
  const guides = createGuides(scene, { touch, reducedMotion, spawn: SPAWN });
  const markers = createMarkers(scene, places.items, { reducedMotion });
  const flight = createEnvelopeFlight(scene);
  const boat = createPaperBoat(scene, SPAWN.x - 3.6, SPAWN.z - 2);
  const audio = createAudio();
  const ui = createUI({ onOpenChange: (open) => input.setEnabled(!open && state.entered) });
  view.ui = ui;

  // ---------- 업적·배달 목록 ----------
  function unlock(id) {
    if (!quest.unlock(id)) return;
    ui.toast(`업적 달성 · ${ACHIEVEMENTS[id]}`);
    audio.chime();
    renderChecklist();
  }
  function renderChecklist() {
    const n = quest.night;
    const box = $('checklist');
    box.hidden = !(n.hasLetters || n.endedTonight);
    if (box.hidden) return;
    box.innerHTML = `<h2>오늘 밤 배달 (${n.delivered.size}/${LETTERS.length})</h2>
      <ol>${LETTERS.map((l) => `<li class="${n.delivered.has(l) ? 'done' : ''}">${esc(content.letters[l])}</li>`).join('')}</ol>
      <p style="margin:6px 0 0">${quest.allDelivered && !n.endedTonight ? '→ 우체국 소파에게 돌아가요' : `업적 ${quest.unlockedCount}/${Object.keys(ACHIEVEMENTS).length}`}</p>`;
  }
  state.quest = () => ({ hasLetters: quest.night.hasLetters, delivered: [...quest.night.delivered], ended: quest.night.endedTonight, achievements: Object.keys(quest.saved.achievements), visits: quest.saved.visits });

  // ---------- 상호작용 ----------
  const itemById = Object.fromEntries(places.items.map((it) => [it.id, it]));
  const cabins = places.items.filter((it) => it.letter === 'cabins');
  const lookAtPlace = (x, z) => (player.cam.yaw = Math.atan2(-(x - player.pos.x), -(z - player.pos.z)));
  const signPlaces = [
    { id: 'lighthouse', label: '등대 · 소개', at: LAYOUT.lighthouse },
    { id: 'cabins', label: '오두막 거리 · 프로젝트', at: LAYOUT.cabins[1] },
    { id: 'board', label: '게시판 · 강의와 글', at: LAYOUT.board },
    { id: 'mailbox', label: '우체통 · 연락처', at: LAYOUT.mailbox },
    { id: 'post', label: '우체국', at: LAYOUT.postOffice },
  ];

  function infoPanel(it) {
    switch (it.kind) {
      case 'about': return aboutPanel();
      case 'project': return projectPanel(it.index);
      case 'talks': return talksPanel();
      case 'contact': {
        const reply = quest.takeReply(content.replies);
        if (reply) places.setFlag(false);
        return contactPanel(reply);
      }
    }
  }
  const showPanel = (p, id) => {
    state.panel = id;
    audio.paper();
    ui.panel({ ...p, onClose: () => (state.panel = null) });
  };

  function deliver(it) {
    flight.send(player.pos, it.anchor, {
      reducedMotion,
      onArrive: () => {
        const res = quest.deliver(it.letter);
        if (!res) return;
        audio.letter();
        (it.letter === 'cabins' ? cabins : [it]).forEach((c) => c.reveal.lock());
        renderChecklist();
        if (res.first) unlock('firstDelivery');
        showPanel(infoPanel(it), it.id);
        ui.toast(res.all ? '편지를 다 배달했어요! 우체국 소파에게 돌아가요' : `배달 완료 (${res.count}/${LETTERS.length})`, 3200);
      },
    });
  }

  function talkToSopa() {
    const n = quest.night;
    if (!n.hasLetters && !n.endedTonight) {
      ui.talk(content.lines.greet, () => {
        quest.takeLetters();
        audio.paper();
        unlock('gotLetters');
        renderChecklist();
        ui.toast('편지 4통을 받았어요. 우표가 뜬 곳으로!');
      });
    } else if (!quest.allDelivered) {
      ui.talk(content.lines.waiting);
    } else if (!n.endedTonight) {
      ui.talk(content.lines.done, () => {
        audio.stamp();
        quest.finishNight();
        unlock('allDelivered');
        renderChecklist();
        showPanel(endingPanel(['등대 꼭대기 갈매기에게 — 소개', '오두막 거리에 — 대표 프로젝트', '바닷가 게시판에 — 강의와 글', '선착장 우체통에 — 연락처']), 'ending');
      });
    } else {
      ui.talk(content.lines.after);
    }
  }

  function interact(it, { near = true } = {}) {
    if (!it || ui.isOpen || flight.busy) return;
    if (it.letter && near && quest.canDeliver(it.letter)) return deliver(it);
    switch (it.kind) {
      case 'npc': return talkToSopa();
      case 'seagull':
        ui.toast('갈매기: 꾸룩… (편지를 베고 다시 잠듦)');
        return unlock('seagull');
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
      default: return showPanel(infoPanel(it), it.id);
    }
  }
  state.interact = (id) => interact(itemById[id]);

  input.on('interact', () => state.entered && interact(state.nearestItem));
  $('act').addEventListener('click', () => interact(state.nearestItem));
  const ray = new THREE.Raycaster();
  const pickables = places.items.flatMap((it) => it.pick || []);
  input.on('tap', (x, y) => {
    if (!state.entered || ui.isOpen) return;
    ray.setFromCamera(new THREE.Vector2((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1), camera);
    const hit = ray.intersectObjects(pickables, false)[0];
    if (!hit || hit.distance > 45) return;
    const it = itemById[hit.object.userData.interactId];
    interact(it, { near: it === state.nearestItem });
  });

  state.teleport = (x, z) => player.teleport(x, z);
  state.setYaw = (y) => (player.cam.yaw = y);

  // ---------- 입장·HUD ----------
  function setSound(on) {
    audio.setOn(on);
    quest.setSound(on);
    $('btn-sound').setAttribute('aria-pressed', String(on));
    $('btn-sound').querySelector('.sr').textContent = on ? '소리 끄기' : '소리 켜기';
    state.sound = on;
  }
  function enter(withSound) {
    $('entry').hidden = true;
    $('hud').hidden = false;
    if (touch) $('touch').hidden = false;
    state.entered = true;
    input.setEnabled(true);
    setSound(withSound);
    $('night-note').textContent = `${state.moon} · ${WEATHER_NAMES[weather]} · ${visit.visits === 1 ? '첫 번째 밤' : `${visit.visits}번째 밤`}`;
    if (visit.replyPending) setTimeout(() => ui.toast('우체통 깃발이 올라가 있어요. 답장이 왔나 봐요!', 3500), 1500);
    renderChecklist();
  }
  $('enter-quiet').onclick = () => enter(false);
  $('enter-sound').onclick = () => enter(true);
  $('btn-sound').onclick = () => setSound(!audio.on);
  $('btn-quality').onclick = () => {
    const order = ['low', 'mid', 'high'];
    applyQuality(order[(order.indexOf(quality) + 1) % 3]);
    userPickedQuality = true;
    try { localStorage.setItem(QKEY, quality); } catch { /* 저장 불가 */ }
    ui.toast(`그림 품질: ${QUALITY[quality].name}`);
  };
  $('btn-lost').onclick = () => player.teleport(PLAZA.x, PLAZA.z + 2);
  $('btn-help').onclick = () => {
    const list = Object.entries(ACHIEVEMENTS).map(([k, v]) => `${quest.saved.achievements[k] ? '★' : '☆'} ${v}`).join(' · ');
    let p = $('help').querySelector('.ach');
    if (!p) { p = document.createElement('p'); p.className = 'ach'; $('help').querySelector('table').after(p); }
    p.textContent = `업적: ${list}`;
    ui.open($('help'));
  };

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

  // ---------- 매 프레임 ----------
  let last = performance.now(), t = 0, idleTime = 0, stepTimer = 0, wraps = 0, slowTime = 0;
  const gullPos = new THREE.Vector3();
  view.loop = () => {
    const now = performance.now();
    const raw = (now - last) / 1000;
    const dt = Math.min(raw, 0.1);
    last = now;
    t += dt;
    state.fps = state.fps ? state.fps * 0.95 + (1 / Math.max(dt, 1e-3)) * 0.05 : 30;
    // 계속 느리면(초당 22프레임 미만이 5초) 품질을 한 단계 자동으로 낮춘다. 직접 고른 품질은 존중
    if (state.entered && !userPickedQuality && quality !== 'low' && raw < 1) {
      slowTime = state.fps < 22 ? slowTime + dt : 0;
      if (slowTime > 5) {
        applyQuality(quality === 'high' ? 'mid' : 'low');
        slowTime = 0;
        ui.toast(`화면이 느려서 품질을 '${QUALITY[quality].name}'으로 낮췄어요`);
      }
    }

    const axis = input.axis();
    const carry = quest.night.hasLetters && !quest.allDelivered;
    physics.step(dt);
    player.update(dt, axis, input.takeLook(), { carry, reducedMotion, fidget: state.entered && !guides.done });

    // 첫 발자국
    if (state.entered && !guides.done && Math.hypot(player.pos.x - SPAWN.x, player.pos.z - SPAWN.z) > 1.5) {
      guides.hideAll();
      unlock('firstStep');
    }
    idleTime = player.moving ? 0 : idleTime + dt;
    if (player.moving) {
      stepTimer -= dt;
      if (stepTimer <= 0) { audio.step(); stepTimer = axis.run ? 0.26 : 0.38; }
    }

    // 끝나지 않는 잔교
    if (player.pos.x > ENDLESS.wrapAt && Math.abs(player.pos.z - ENDLESS.z) < 2) {
      player.shift(-ENDLESS.wrapBy, 0);
      if (++wraps === 3) { unlock('endlessPier'); ui.toast('어? 아까 그 판자 같은데…'); }
    }

    const nearest = state.entered ? findNearest() : null;
    state.nearestItem = nearest;
    state.nearest = nearest?.id ?? null;
    for (const it of places.items) if (!it.reveal.locked) it.reveal.target = it === nearest ? 1 : 0;
    let glance = 0;
    if (nearest && !reducedMotion) {
      let diff = Math.atan2(-(nearest.anchor.x - player.pos.x), -(nearest.anchor.z - player.pos.z)) - player.cam.yaw;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      glance = THREE.MathUtils.clamp(diff * 0.3, -0.3, 0.3);
    }
    player.cam.glanceYaw += (glance - player.cam.glanceYaw) * Math.min(1, dt * 2);

    // 소파: 다음에 갈 곳일 때 손 흔들기
    const n = quest.night;
    const waving = state.entered && ((!n.hasLetters && !n.endedTonight && guides.done) || (quest.allDelivered && !n.endedTonight));
    places.sopa.setPose(waving && (reducedMotion || Math.sin(t * 6) > 0) ? 'wave' : 'stand');
    places.sopa.face(camera, false);
    places.gull.getWorldPosition(gullPos);
    places.gull.lookAt(camera.position.x, gullPos.y, camera.position.z);

    places.update(t, dt);
    // 소리 반응: 파도 소리에 맞춰 등대 불빛이 맥박친다
    const lvl = audio.level();
    places.lhLight.intensity += lvl * 30;
    places.beamPivot.children[0].material.opacity = 0.13 + lvl * 0.15;

    guides.update(t, dt, { idleTime, entered: state.entered, playerPos: player.pos });
    if (touch) $('stick').classList.toggle('pulse', state.entered && !guides.done && !reducedMotion);
    markers.update(t, camera, (l) => quest.canDeliver(l));
    flight.update(dt, camera);
    boat.update(t, reducedMotion);
    const deliverable = (it) => it.letter && quest.canDeliver(it.letter);
    ui.labels(places.items, camera, ui.isOpen ? null : nearest, { touch, letterFor: deliverable });
    $('act').hidden = !nearest || ui.isOpen;
    if (touch) $('touch').hidden = !state.entered || ui.isOpen; // 창이 열리면 조이스틱이 버튼을 가리지 않게
    if (nearest) $('act').textContent = deliverable(nearest) ? '배달' : nearest.kind === 'npc' ? '말 걸기' : '보기';

    state.player = { x: player.pos.x, y: player.pos.y, z: player.pos.z };
    env.update(t, reducedMotion);
    sky.update(t, camera);
    renderer.render(scene, camera);
  };
  state.ready = true;
  if (state.mode === 'plain') $('back-3d').hidden = false; // 로딩 중에 일반 페이지로 간 경우
  else renderer.setAnimationLoop(view.loop);

  $('entry-status').textContent = `${state.moon} · ${WEATHER_NAMES[weather]}. 준비됐어요.`;
  $('enter-quiet').disabled = $('enter-sound').disabled = false;
  $(quest.saved.sound ? 'enter-sound' : 'enter-quiet').focus({ preventScroll: true });
}

if (params.has('plain')) {
  showPlain();
} else {
  start3D().catch((err) => {
    console.error(err);
    showPlain('이 기기에서는 3D 섬을 켤 수 없어서 같은 내용을 글로 보여 드려요.');
    $('back-3d').hidden = true;
  });
}
