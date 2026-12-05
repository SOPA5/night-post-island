// 섬의 건물과 물건: 사진 질감(PBR) 재질 + Poly Haven 실물 모델.
import * as THREE from 'three/webgpu';
import { lamp, ENDLESS, DOCK } from './world.js';
import { pbr, placeModel, loadModel } from './assets.js';
import { LAYOUT, PLAZA } from './places.js';
import { content } from './content.js';

export const SIGN_FONT = "'Gowun Batang', 'Noto Serif KR', 'Batang', serif";

// 글자만 있는 투명 판(간판 글씨·분필 글씨·종이 쪽지)
function textTexture(lines, { w = 512, h = 160, color = '#f3ead6', size = 64, bg = null, font = SIGN_FONT, weight = 700 } = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); }
  g.fillStyle = color;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const list = Array.isArray(lines) ? lines : [lines];
  list.forEach((ln, i) => {
    const s = i === 0 ? size : size * 0.55;
    g.font = `${i === 0 ? weight : 400} ${s}px ${font}`;
    g.fillText(ln, w / 2, h / 2 + (i - (list.length - 1) / 2) * size * 0.95, w - 24);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
const decal = (tex, w, h) => new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));

const metal = (color, rough = 0.45) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0.8 });
const paint = (color, rough = 0.55) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0 });
const shade = (m, cast = true) => { m.castShadow = cast; m.receiveShadow = true; return m; };

// 밤이면 안쪽 불빛이 비치는 창유리(낮엔 하늘을 비춘다)
const windowGlass = new THREE.MeshStandardMaterial({ color: '#1d2a33', roughness: 0.04, metalness: 0.2, emissive: '#ffb45e', emissiveIntensity: 0 });
const trimMat = paint('#efe9de', 0.6);

function normalizeUV(geo) {
  geo.computeBoundingBox();
  const b = geo.boundingBox, uv = geo.attributes.uv, p = geo.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (p.getX(i) - b.min.x) / (b.max.x - b.min.x), (p.getY(i) - b.min.y) / (b.max.y - b.min.y));
  return geo;
}

// 창문: 틀 + 유리 + 십자 창살 + 창턱. 벽 바깥면 기준 로컬 좌표
function windowAt(parent, x, y, z, rotY = 0, w = 1, h = 1.15) {
  const g = new THREE.Group();
  const frame = shade(new THREE.Mesh(new THREE.BoxGeometry(w + 0.16, h + 0.16, 0.08), trimMat), false);
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(w, h), windowGlass);
  glass.position.z = 0.045;
  const barV = new THREE.Mesh(new THREE.BoxGeometry(0.05, h, 0.04), trimMat);
  const barH = new THREE.Mesh(new THREE.BoxGeometry(w, 0.05, 0.04), trimMat);
  barV.position.z = barH.position.z = 0.06;
  const sill = shade(new THREE.Mesh(new THREE.BoxGeometry(w + 0.3, 0.07, 0.18), trimMat));
  sill.position.set(0, -h / 2 - 0.1, 0.07);
  g.add(frame, glass, barV, barH, sill);
  g.position.set(x, y, z);
  g.rotation.y = rotY;
  parent.add(g);
  return g;
}

function door(parent, x, z, mat) {
  const g = new THREE.Group();
  const d = shade(new THREE.Mesh(new THREE.BoxGeometry(1.0, 2.1, 0.08), mat));
  d.position.y = 1.05;
  const frame = [
    [0.08, 2.25, -0.58, 1.12], [0.08, 2.25, 0.58, 1.12], [1.24, 0.1, 0, 2.2],
  ].map(([fw, fh, fx, fy]) => { const m = new THREE.Mesh(new THREE.BoxGeometry(fw, fh, 0.12), trimMat); m.position.set(fx, fy, 0); return m; });
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 8), metal('#b08d57', 0.3));
  knob.position.set(0.36, 1.0, 0.07);
  const step = shade(new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.14, 0.6), pbr('cliff_side', { repeat: [1, 0.4] })));
  step.position.set(0, 0.07, 0.32);
  g.add(d, ...frame, knob, step);
  g.position.set(x, 0, z);
  parent.add(g);
  return g;
}

// 박공지붕 집: 벽(앞뒤/옆 반복을 따로) + 기와/슬레이트 지붕 + 기초석 + 용마루
function house({ w, h, d, wall, wallColor = '#ffffff', roof, roofColor = '#ffffff', tile = 2.4 }) {
  const g = new THREE.Group();
  const fb = pbr(wall, { color: wallColor, repeat: [w / tile, h / tile] });
  const sd = pbr(wall, { color: wallColor, repeat: [d / tile, h / tile] });
  const body = shade(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [sd, sd, fb, fb, fb, fb]));
  body.position.y = h / 2;
  g.add(body);
  const base = shade(new THREE.Mesh(new THREE.BoxGeometry(w + 0.16, 0.4, d + 0.16), pbr('cliff_side', { repeat: [w / 2, 0.3] })));
  base.position.y = 0.18;
  g.add(base);
  const roofH = w * 0.3;
  const tri = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, roofH)]);
  const gableMat = pbr(wall, { color: wallColor, repeat: [w / tile, roofH / tile] });
  for (const z of [d / 2, -d / 2]) {
    const gable = shade(new THREE.Mesh(normalizeUV(new THREE.ShapeGeometry(tri)), gableMat));
    gable.position.set(0, h, z);
    if (z < 0) gable.rotation.y = Math.PI;
    g.add(gable);
  }
  const half = w / 2 + 0.4;
  const len = Math.hypot(half, roofH + 0.14);
  const ang = Math.atan2(roofH + 0.14, half);
  const roofMat = pbr(roof, { color: roofColor, repeat: [len / 1.6, (d + 0.8) / 1.6] });
  for (const s of [-1, 1]) {
    const panel = shade(new THREE.Mesh(new THREE.BoxGeometry(len, 0.14, d + 0.8), roofMat));
    panel.position.set((s * half) / 2, h + roofH / 2 + 0.02, 0);
    panel.rotation.z = -s * ang;
    g.add(panel);
  }
  const ridge = shade(new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, d + 0.85, 10), roofMat));
  ridge.rotation.x = Math.PI / 2;
  ridge.position.y = h + roofH + 0.12;
  g.add(ridge);
  return { group: g, pick: [body], roofTop: h + roofH };
}

export function buildPlaces(scene, physics, { reducedMotion }) {
  const L = LAYOUT;
  const items = [];
  const add = (it) => { for (const m of it.pick || []) m.userData.interactId = it.id; items.push(it); return it; };
  const pickTag = (obj, id) => obj.traverse((o) => { if (o.isMesh) o.userData.interactId = id; });
  const lampAt = (x, z, o) => { physics.cylinder(x, 1.5, z, 1.5, 0.15); return lamp(scene, x, z, o); };
  const loads = []; // 첫 화면 전에 기다릴 모델
  const later = []; // 들어간 뒤에 불러올 모델
  const bobbers = [];
  const nightLights = []; // { light, base }
  const glows = []; // { mat, base }

  // ---------- 우체국 ----------
  const P = L.postOffice;
  const po = house({ w: P.w, h: 4, d: P.d, wall: 'white_plaster_rough_01', wallColor: '#f6f1e7', roof: 'clay_roof_tiles_02' });
  const pg = po.group;
  pg.position.set(P.x, 0, P.z);
  scene.add(pg);
  const front = P.d / 2;
  // 처마 밑 빨간 띠(우체국 표시)
  const band = shade(new THREE.Mesh(new THREE.BoxGeometry(P.w + 0.04, 0.32, P.d + 0.04), paint('#b3261e', 0.5)), false);
  band.position.y = 3.72;
  pg.add(band);
  door(pg, -1.2, front + 0.02, pbr('dark_wooden_planks', { repeat: [0.6, 1.2] }));
  windowAt(pg, -3.3, 2.1, front + 0.03);
  windowAt(pg, -P.w / 2 - 0.03, 2.1, 0, -Math.PI / 2);
  windowAt(pg, P.w / 2 + 0.03, 2.1, 0, Math.PI / 2);
  windowAt(pg, 2, 2.1, -front - 0.03, Math.PI);
  windowAt(pg, -2, 2.1, -front - 0.03, Math.PI);
  // 간판
  const signBoard = shade(new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.8, 0.1), pbr('dark_wooden_planks', { repeat: [1.5, 0.4] })));
  signBoard.position.set(0, 4.45, front + 0.1);
  pg.add(signBoard);
  const signText = decal(textTexture(['섬 우체국', 'ISLAND POST OFFICE'], { w: 720, h: 160, size: 78 }), 3.4, 0.76);
  signText.position.set(0, 4.45, front + 0.16);
  pg.add(signText);
  // 창구: 소파가 안에 있다. 밝은 창 + 바깥 선반 + 종 + 엽서
  const counterX = L.sopa.x - P.x;
  const svc = windowAt(pg, counterX, 1.75, front + 0.03, 0, 1.5, 1.0);
  const svcGlow = new THREE.MeshStandardMaterial({ color: '#2a2016', emissive: '#ffcf8a', emissiveIntensity: 0.25, roughness: 0.3 });
  svc.children[1].material = svcGlow;
  glows.push({ mat: svcGlow, base: 0.25, night: 2.2 });
  const shelf = shade(new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.07, 0.45), pbr('dark_wooden_planks', { repeat: [1, 0.3] })));
  shelf.position.set(counterX, 1.1, front + 0.25);
  pg.add(shelf);
  const bell = new THREE.Group();
  const bellDome = new THREE.Mesh(new THREE.SphereGeometry(0.07, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), metal('#c9a35a', 0.25));
  const bellBase = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.015, 16), metal('#3a3a3a', 0.5));
  bell.add(bellDome, bellBase);
  bell.position.set(counterX + 0.55, 1.14, front + 0.3);
  pg.add(bell);
  const svcSign = decal(textTexture('창구', { w: 256, h: 96, size: 64, color: '#2b2621', bg: '#f1e9d8' }), 0.5, 0.19);
  svcSign.material.transparent = false;
  svcSign.position.set(counterX, 2.45, front + 0.05);
  pg.add(svcSign);
  loads.push(placeModel('postcard_set_01', { width: 0.32, at: [counterX - 0.35, 1.135, front + 0.25], rotY: 0.3, parent: pg }));
  loads.push(placeModel('wicker_basket_01', { width: 0.6, at: [counterX + 1.3, 0, front + 0.45], parent: pg }));
  // 방문 횟수 칠판
  const board = shade(new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.7, 0.05), paint('#23302a', 0.9)));
  board.position.set(-3.3, 0.95, front + 0.05);
  const boardFrame = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.8, 0.03), pbr('dark_wooden_planks'));
  boardFrame.position.set(-3.3, 0.95, front + 0.025);
  pg.add(boardFrame, board);
  const visitsText = decal(textTexture('첫 번째 방문', { w: 384, h: 256, size: 64, color: '#ecebe4', font: "'Gaegu', 'Gowun Batang', serif", weight: 400 }), 0.95, 0.63);
  visitsText.position.set(-3.3, 0.95, front + 0.08);
  pg.add(visitsText);
  // 문 옆 등불
  const lanternLight = new THREE.PointLight('#ffb35c', 0, 9, 1.6);
  lanternLight.position.set(-0.2, 2.45, front + 0.45);
  pg.add(lanternLight);
  nightLights.push({ light: lanternLight, base: 6 });
  loads.push(placeModel('Lantern_01', { height: 0.45, at: [-0.2, 2.25, front + 0.35], parent: pg }));
  const chimney = shade(new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.8, 0.7), pbr('cliff_side', { repeat: [0.5, 1] })));
  chimney.position.set(-2.6, 5.6, -0.8);
  pg.add(chimney);
  lampAt(P.x - 2.4, P.z + 5.2);
  add({ id: 'npc', kind: 'npc', name: '우체국 창구 · 소파', anchor: new THREE.Vector3(L.sopa.x, 2.2, P.z + front + 0.6), radius: 3.4, pick: [shelf, svc.children[1], svcSign] });

  // ---------- 등대 (소개) ----------
  const LH = L.lighthouse, H = 11;
  const lh = new THREE.Group();
  const white = pbr('white_plaster_rough_01', { color: '#f7f4ee', repeat: [5, 2] });
  const red = pbr('white_plaster_rough_01', { color: '#b23126', repeat: [5, 2] });
  const rAt = (y) => LH.r - (LH.r - 1.75) * (y / H);
  const bands = [[0, 2.6, white], [2.6, 4.6, red], [4.6, 7, white], [7, 9, red], [9, H, white]];
  const pick = [];
  for (const [y0, y1, m] of bands) {
    const seg = shade(new THREE.Mesh(new THREE.CylinderGeometry(rAt(y1), rAt(y0), y1 - y0, 48), m));
    seg.position.y = (y0 + y1) / 2;
    lh.add(seg);
    pick.push(seg);
  }
  const iron = metal('#2a2e33', 0.5);
  const gallery = shade(new THREE.Mesh(new THREE.CylinderGeometry(2.35, 2.2, 0.28, 40), iron));
  gallery.position.y = H + 0.14;
  lh.add(gallery);
  const rail = new THREE.Mesh(new THREE.TorusGeometry(2.25, 0.035, 6, 48), iron);
  rail.rotation.x = Math.PI / 2;
  rail.position.y = H + 1.15;
  lh.add(rail);
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.9, 5), iron);
    post.position.set(Math.cos(a) * 2.25, H + 0.72, Math.sin(a) * 2.25);
    lh.add(post);
  }
  const lanternGlass = new THREE.MeshStandardMaterial({ color: '#d9ecf2', roughness: 0.03, metalness: 0.1, transparent: true, opacity: 0.32, emissive: '#ffd27a', emissiveIntensity: 0 });
  const lantern = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.25, 1.7, 24, 1, true), lanternGlass);
  lantern.position.y = H + 1.13;
  lh.add(lantern);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.7, 0.06), iron);
    bar.position.set(Math.cos(a) * 1.26, H + 1.13, Math.sin(a) * 1.26);
    lh.add(bar);
  }
  const lampCore = new THREE.Mesh(new THREE.SphereGeometry(0.35, 16, 12), new THREE.MeshStandardMaterial({ color: '#ffe7b0', emissive: '#ffd27a', emissiveIntensity: 0.2 }));
  lampCore.position.y = H + 1.1;
  lh.add(lampCore);
  glows.push({ mat: lampCore.material, base: 0.2, night: 6 }, { mat: lanternGlass, base: 0, night: 1.2 });
  const dome = shade(new THREE.Mesh(new THREE.SphereGeometry(1.45, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2), metal('#8f2a22', 0.4)));
  dome.position.y = H + 1.98;
  lh.add(dome);
  const vent = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 8), metal('#2a2e33', 0.4));
  vent.position.y = H + 3.5;
  lh.add(vent);
  door(lh, 0, LH.r - 0.02, pbr('dark_wooden_planks', { repeat: [0.6, 1.2] }));
  windowAt(lh, 0, 5.6, rAt(5.6) + 0.02, 0, 0.5, 0.75);
  windowAt(lh, 0, 8.4, rAt(8.4) + 0.02, 0, 0.5, 0.75);
  // 불빛 줄기: 등대에서 멀어질수록 옅어지게(끝이 딱 잘린 원뿔처럼 보이지 않게)
  const fade = document.createElement('canvas');
  fade.width = 4; fade.height = 128;
  { const g = fade.getContext('2d'), grd = g.createLinearGradient(0, 0, 0, 128);
    grd.addColorStop(0, '#fff'); grd.addColorStop(0.35, '#777'); grd.addColorStop(1, '#000');
    g.fillStyle = grd; g.fillRect(0, 0, 4, 128); }
  const beamMat = new THREE.MeshBasicMaterial({ color: '#fff0c4', alphaMap: new THREE.CanvasTexture(fade), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false, toneMapped: false });
  const beam = new THREE.Mesh(new THREE.ConeGeometry(3, 26, 24, 1, true), beamMat);
  beam.geometry.translate(0, -13, 0);
  beam.rotation.z = Math.PI / 2;
  const beamPivot = new THREE.Group();
  beamPivot.position.y = H + 1.1;
  beamPivot.add(beam);
  lh.add(beamPivot);
  const lhLight = new THREE.PointLight('#ffd98a', 0, 34, 1.4);
  lhLight.position.y = H + 1.1;
  lh.add(lhLight);
  lh.position.set(LH.x, 0, LH.z);
  lh.rotation.y = Math.atan2(PLAZA.x - LH.x, PLAZA.z - LH.z);
  scene.add(lh);
  loads.push(placeModel('rock_moss_set_01', { width: 3, at: [LH.x + 3.2, 0, LH.z - 2.2], rotY: 1, parent: scene }));
  const lhFront = new THREE.Vector3(Math.sin(lh.rotation.y), 0, Math.cos(lh.rotation.y));
  add({
    id: 'lighthouse', kind: 'about', letter: 'lighthouse', name: '등대 · 소파 소개',
    anchor: new THREE.Vector3(LH.x, 3.2, LH.z).addScaledVector(lhFront, LH.r + 0.6), radius: 5.2, pick,
  });

  // ---------- 오두막 3채 (프로젝트) ----------
  const tints = ['#e3cfb2', '#b9c8d4', '#e6dcc0'];
  L.cabins.forEach((c, i) => {
    const hs = house({ w: c.w, h: 3, d: c.d, wall: 'weathered_plank_siding', wallColor: tints[i], roof: 'roof_slates_02', tile: 2 });
    hs.group.position.set(c.x, 0, c.z);
    hs.group.rotation.y = c.rot;
    scene.add(hs.group);
    door(hs.group, 0.9, c.d / 2 + 0.02, pbr('dark_wooden_planks', { repeat: [0.6, 1.2] }));
    windowAt(hs.group, -1.2, 1.7, c.d / 2 + 0.03);
    windowAt(hs.group, c.w / 2 + 0.03, 1.7, 0, Math.PI / 2, 0.9, 1);
    // 앞마당 안내판: 번호 + 프로젝트 이름
    const p = content.projects[i];
    const frontV = new THREE.Vector3(Math.sin(c.rot), 0, Math.cos(c.rot));
    const side = new THREE.Vector3(Math.cos(c.rot), 0, -Math.sin(c.rot));
    const stand = new THREE.Group();
    const postMat = pbr('dark_wooden_planks', { repeat: [0.2, 1] });
    for (const x of [-0.5, 0.5]) { const post = shade(new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.3, 0.08), postMat)); post.position.set(x, 0.65, 0); stand.add(post); }
    const plaque = shade(new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.62, 0.05), paint('#efe6d2', 0.85)));
    plaque.position.y = 1.05;
    const plaqueText = decal(textTexture([`${i + 1}`, p ? p.title : '준비 중'], { w: 512, h: 264, size: 120, color: '#2b2621' }), 1.12, 0.58);
    plaqueText.position.set(0, 1.05, 0.03);
    stand.add(plaque, plaqueText);
    stand.position.set(c.x, 0, c.z).addScaledVector(frontV, c.d / 2 + 1.3).addScaledVector(side, -1.7);
    stand.rotation.y = c.rot;
    scene.add(stand);
    physics.box(stand.position.x, 0.6, stand.position.z, 0.6, 0.6, 0.1, c.rot);
    add({
      id: `cabin${i}`, kind: 'project', index: i, letter: 'cabins', name: p ? `오두막 ${i + 1} · ${p.title}` : `오두막 ${i + 1}`,
      anchor: new THREE.Vector3(c.x, 2.4, c.z).addScaledVector(frontV, c.d / 2 + 0.9), radius: 4.6, pick: [...hs.pick, plaque],
    });
  });
  lampAt(19.5, -2.5);
  lampAt(18, -13.5);

  // ---------- 바닷가 게시판 (강의와 글) ----------
  const bd = L.board;
  const bg = new THREE.Group();
  const darkWood = pbr('dark_wooden_planks', { repeat: [0.3, 1.2] });
  const back = shade(new THREE.Mesh(new THREE.BoxGeometry(bd.w, 1.8, 0.08), pbr('weathered_planks', { repeat: [1.6, 0.9] })));
  back.position.y = 1.85;
  bg.add(back);
  for (const x of [-bd.w / 2 - 0.06, bd.w / 2 + 0.06]) { const post = shade(new THREE.Mesh(new THREE.BoxGeometry(0.14, 3.1, 0.14), darkWood)); post.position.set(x, 1.55, 0); bg.add(post); }
  const cap = shade(new THREE.Mesh(new THREE.BoxGeometry(bd.w + 0.6, 0.08, 0.55), darkWood));
  cap.position.set(0, 3.05, 0.1);
  cap.rotation.x = 0.18;
  bg.add(cap);
  // 종이 쪽지들(빛을 받는 종이 재질)
  const notesTex = (() => {
    const c = document.createElement('canvas');
    c.width = 900; c.height = 420;
    const g = c.getContext('2d');
    const list = content.talks.slice(0, 3);
    for (let i = 0; i < 3; i++) {
      const x = 30 + i * 290, y = 30 + (i % 2) * 24, t = list[i];
      g.save(); g.translate(x + 120, y + 170); g.rotate([-0.04, 0.03, -0.02][i]); g.translate(-120, -170);
      g.fillStyle = ['#f6f1e4', '#efe5cc', '#eef0e6'][i]; g.fillRect(0, 0, 240, 340);
      g.fillStyle = 'rgba(0,0,0,0.08)'; g.fillRect(0, 334, 240, 6);
      g.fillStyle = '#b3261e'; g.beginPath(); g.arc(120, 16, 9, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#2b2621';
      if (t) {
        g.font = `700 30px ${SIGN_FONT}`; g.fillText(t.kind, 18, 64);
        g.font = `400 26px ${SIGN_FONT}`;
        let line = '', ly = 110;
        for (const wd of t.title.split(' ')) { if (g.measureText(line + wd).width > 200) { g.fillText(line, 18, ly); line = ''; ly += 34; } line += wd + ' '; }
        g.fillText(line, 18, ly);
        g.font = `400 22px ${SIGN_FONT}`; g.fillText(t.date, 18, 316);
      } else {
        g.font = `400 26px ${SIGN_FONT}`; g.fillText('곧 붙일 글 자리', 18, 110);
      }
      g.restore();
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  })();
  const notes = new THREE.Mesh(new THREE.PlaneGeometry(bd.w - 0.3, 1.6), new THREE.MeshStandardMaterial({ map: notesTex, transparent: true, roughness: 0.9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  notes.position.set(0, 1.85, 0.05);
  bg.add(notes);
  bg.position.set(bd.x, 0, bd.z);
  bg.rotation.y = bd.rot;
  scene.add(bg);
  loads.push(placeModel('standing_chalkboard_01', { height: 1.25, at: [L.cart.x, 0, L.cart.z], rotY: L.cart.rot, parent: scene }));
  const bdFront = new THREE.Vector3(Math.sin(bd.rot), 0, Math.cos(bd.rot));
  add({ id: 'board', kind: 'talks', letter: 'board', name: '게시판 · 강의와 글', anchor: new THREE.Vector3(bd.x, 3.3, bd.z).addScaledVector(bdFront, 0.6), radius: 4.4, pick: [back, notes] });
  lampAt(bd.x + 2.6, bd.z + 2.2);

  // ---------- 우체통 (연락처) ----------
  const mb = L.mailbox;
  const mg = new THREE.Group();
  const redPaint = new THREE.MeshStandardMaterial({ color: '#c4161c', roughness: 0.32, metalness: 0.25 });
  const plinth = shade(new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.12, 0.62), pbr('cliff_side', { repeat: [0.4, 0.2] })));
  plinth.position.y = 0.06;
  const mbBody = shade(new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.95, 0.5), redPaint));
  mbBody.position.y = 0.6;
  const mbTop = shade(new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.5, 24, 1, false, 0, Math.PI), redPaint));
  mbTop.rotation.z = Math.PI / 2;
  mbTop.rotation.y = Math.PI / 2;
  mbTop.position.y = 1.075;
  const slot = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.045, 0.02), paint('#111', 0.6));
  slot.position.set(0, 0.92, 0.255);
  const label = decal(textTexture('우체통', { w: 256, h: 96, size: 70, color: '#fbf6ec' }), 0.42, 0.16);
  label.position.set(0, 0.7, 0.252);
  const flag = new THREE.Group();
  const flagPole = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.5, 0.04), metal('#2a2e33'));
  flagPole.position.y = 0.25;
  const flagCloth = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.18, 0.26), paint('#f2b640', 0.5));
  flagCloth.position.set(0, 0.42, 0.13);
  flag.add(flagPole, flagCloth);
  flag.position.set(0.33, 0.6, 0);
  flag.rotation.x = Math.PI / 2; // 내려간 상태
  mg.add(plinth, mbBody, mbTop, slot, label, flag);
  mg.position.set(mb.x, 0, mb.z);
  mg.rotation.y = mb.rot;
  scene.add(mg);
  add({ id: 'mailbox', kind: 'contact', letter: 'mailbox', name: '우체통 · 연락처', anchor: new THREE.Vector3(mb.x, 2.0, mb.z), radius: 3, pick: [mbBody, mbTop] });
  lampAt(-2.6, 36.5);

  // ---------- 광장 이정표 ----------
  const sp = new THREE.Group();
  const spPost = shade(new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 3.3, 10), pbr('dark_wooden_planks', { repeat: [0.3, 1.5] })));
  spPost.position.y = 1.65;
  sp.add(spPost);
  const arrowShape = new THREE.Shape([[0, -0.17], [1.55, -0.17], [1.8, 0], [1.55, 0.17], [0, 0.17]].map(([x, y]) => new THREE.Vector2(x, y)));
  const arrowGeo = new THREE.ExtrudeGeometry(arrowShape, { depth: 0.05, bevelEnabled: false });
  arrowGeo.translate(0.1, 0, -0.025);
  const arrowMat = pbr('weathered_planks', { repeat: [0.6, 0.6] });
  const spPick = [spPost];
  [['등대', L.lighthouse], ['오두막 거리', L.cabins[1]], ['게시판', L.board], ['우체국 · 우체통', P]].forEach(([text, to], i) => {
    const a = new THREE.Group();
    const board = shade(new THREE.Mesh(arrowGeo, arrowMat));
    a.add(board);
    const tex = textTexture(text, { w: 512, h: 96, size: 62, color: '#f6efe0' }); // 흰 페인트 글씨
    for (const s of [1, -1]) {
      const t = decal(tex, 1.45, 0.27);
      t.position.set(0.85, 0, 0.03 * s);
      if (s < 0) t.rotation.y = Math.PI;
      a.add(t);
    }
    a.position.y = 3 - i * 0.48;
    a.rotation.y = Math.atan2(-(to.z - PLAZA.z), to.x - PLAZA.x);
    sp.add(a);
    spPick.push(board);
  });
  sp.position.set(PLAZA.x, 0, PLAZA.z);
  scene.add(sp);
  add({ id: 'sign', kind: 'sign', name: '이정표', anchor: new THREE.Vector3(PLAZA.x, 3.5, PLAZA.z), radius: 3.2, pick: spPick });
  lampAt(PLAZA.x + 3.6, PLAZA.z - 2.6);
  loads.push(placeModel('painted_wooden_bench', { width: 1.6, at: [PLAZA.x - 4.4, 0, PLAZA.z + 1.2], rotY: Math.PI / 2, parent: scene }));
  physics.box(PLAZA.x - 4.4, 0.45, PLAZA.z + 1.2, 0.3, 0.45, 0.8);

  // ---------- 끝나지 않는 잔교 가로등(8m 간격 = 되돌리는 거리) ----------
  for (let x = 40; x <= 72; x += 8) lamp(scene, x, 10 - 1.4, { height: 2.8, intensity: 4, distance: 9 });

  // ---------- 나무·덤불·바위 ----------
  const treeSpots = [[-8, 17, 7, 1], [9, 15, 6, 2], [-12, 29, 6.5, 2], [11, 29, 7.5, 1], [-28, 4, 8, 1], [-26, -26, 7, 2], [-6, -24, 8.5, 1], [5, -30, 7, 2], [28, 16, 6, 1], [30, -16, 7.5, 2], [-31, 16, 6, 2], [-10, -6, 6.5, 1], [27, 4, 6, 2]];
  treeSpots.forEach(([x, z, h, k], i) => {
    loads.push(placeModel(`island_tree_0${k}`, { height: h, at: [x, 0, z], rotY: i * 1.7, parent: scene }));
    physics.cylinder(x, 1.5, z, 1.5, 0.35);
  });
  [[-5.8, 23], [5.6, 20], [-6, 26.5], [14, 6], [21, -4], [-16, 9], [-24, -12], [13, -16], [-3, -2], [6, 3]].forEach(([x, z], i) =>
    loads.push(placeModel('shrub_01', { height: 0.9 + (i % 3) * 0.3, at: [x, 0, z], rotY: i, parent: scene })),
  );
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + 0.2, r = 38.6 + (i % 3) * 0.8;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (Math.abs(x) < 5 && z > 0) continue; // 선착장 자리
    if (Math.abs(z - ENDLESS.z) < 5 && x > 0) continue; // 잔교 자리
    loads.push(placeModel('coast_rocks_01', { width: 3 + (i % 4), at: [x, -0.7, z], rotY: i * 2.3, parent: scene }));
  }

  // ---------- 밀리는 상자·통 ----------
  loadModel('wooden_crate_01').then(() =>
    [[-4, 30.5], [-4.3, 31.8], [4.5, 8.5], [5.3, 9.4]].forEach(([x, z], i) =>
      placeModel('wooden_crate_01', { height: 0.62 + (i % 2) * 0.12, parent: scene }).then((m) => {
        const s = m.userData.size;
        physics.dynamicBox(x, s.y / 2 + 0.05, z, s.x / 2, s.y / 2, s.z / 2, m);
        m.children[0].position.y -= s.y / 2; // 물리 몸통 중심 = 상자 중심
      }),
    ),
  );
  [[2.6, 37.5], [3.3, 38.2]].forEach(([x, z], i) => {
    loads.push(placeModel('Barrel_01', { height: 0.95, at: [x, 0, z], rotY: i, parent: scene }));
    physics.cylinder(x, 0.5, z, 0.5, 0.33);
  });
  loads.push(placeModel('lifebuoy', { width: 0.75, at: [DOCK.x + 1.3, 0.02, 47], parent: scene }));

  // ---------- 들어간 뒤에 불러오는 것(첫 화면 용량 밖) ----------
  later.push(() => placeModel('ship_pinnace', { width: 5.5, at: [-4.2, -0.75, 45], rotY: 0.08, parent: scene }).then((m) => bobbers.push({ m, y: -0.75, k: 0.9 })));
  later.push(() => placeModel('ocean_buoy', { height: 2.2, at: [9, -1.3, 52], parent: scene }).then((m) => bobbers.push({ m, y: -1.3, k: 1.3 })));
  later.push(() => placeModel('lateral_sea_marker', { height: 3.2, at: [-11, -1.4, 57], parent: scene }).then((m) => bobbers.push({ m, y: -1.4, k: 1.1 })));
  later.push(() => placeModel('boulder_01', { width: 2.6, at: [-30, -0.3, -10], rotY: 0.6, parent: scene }));
  // 공중전화(엉뚱한 볼거리): 모델은 나중에 오지만 자리·충돌·상호작용은 처음부터
  const phoneAt = L.phone;
  physics.box(phoneAt.x, 1, phoneAt.z, 0.4, 1, 0.35);
  const phoneItem = add({ id: 'payphone', kind: 'phone', name: '공중전화', anchor: new THREE.Vector3(phoneAt.x, 2.3, phoneAt.z), radius: 2.4, pick: [] });
  later.push(() => placeModel('korean_public_payphone_01', { height: 2.0, at: [phoneAt.x, 0, phoneAt.z], rotY: phoneAt.rot, parent: scene }).then((m) => {
    pickTag(m, 'payphone');
    m.traverse((o) => o.isMesh && phoneItem.pick.push(o));
  }));

  let darkness = 0;
  return {
    items,
    ready: Promise.allSettled(loads),
    loadLater: () => Promise.allSettled(later.map((f) => f())),
    setVisits(n) {
      visitsText.material.map = textTexture(n === 1 ? '첫 번째 방문' : `${n}번째 방문`, { w: 384, h: 256, size: 64, color: '#ecebe4', font: "'Gaegu', 'Gowun Batang', serif", weight: 400 });
      visitsText.material.needsUpdate = true;
    },
    setFlag(up) { flag.rotation.x = up ? 0 : Math.PI / 2; },
    // 0 낮 ~ 1 밤: 창문·등대·등불
    setDarkness(n) {
      darkness = n;
      windowGlass.emissiveIntensity = n * 1.6;
      for (const { mat, base, night } of glows) mat.emissiveIntensity = base + (night - base) * n;
      for (const { light, base } of nightLights) light.intensity = base * n;
      beamMat.opacity = 0.09 * n;
      beam.visible = n > 0.15;
    },
    update(t) {
      if (!reducedMotion) beamPivot.rotation.y = t * 0.6;
      lhLight.intensity = darkness * (34 + Math.sin(t * 2) * 4);
      if (!reducedMotion) for (const b of bobbers) { b.m.position.y = b.y + Math.sin(t * b.k) * 0.08; b.m.rotation.z = Math.sin(t * b.k * 0.8) * 0.04; }
    },
    beamPivot,
    lhLight,
  };
}

