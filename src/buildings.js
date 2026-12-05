// 섬의 건물과 물건: 도형 + 손그림 질감. 정보가 담긴 물건은 스케치 → 색칠 재질을 쓴다.
import * as THREE from 'three/webgpu';
import { lambert, lamp } from './world.js';
import { revealMaterial, revealGroup } from './reveal.js';
import { canvasTexture, INK, PAPER, mulberry32, pencilLine } from './textures.js';
import { createDoll, SOPA } from './doll.js';
import { LAYOUT, PLAZA } from './places.js';
import { content } from './content.js';

const HAND = "'Gaegu', 'Nanum Pen Script', cursive";

function normalizeUV(geo) {
  geo.computeBoundingBox();
  const b = geo.boundingBox, uv = geo.attributes.uv, p = geo.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (p.getX(i) - b.min.x) / (b.max.x - b.min.x), (p.getY(i) - b.min.y) / (b.max.y - b.min.y));
  return geo;
}

// 손글씨 표지판 텍스처
export function signTexture(text, { w = 512, h = 160, bg = PAPER, color = INK, size = 76, arrow = false, seed = 1 } = {}) {
  return canvasTexture(w, h, (g) => {
    const r = mulberry32(seed);
    g.fillStyle = bg;
    if (arrow) {
      g.beginPath();
      g.moveTo(8, 12); g.lineTo(w - h * 0.45, 8); g.lineTo(w - 6, h / 2); g.lineTo(w - h * 0.45, h - 8); g.lineTo(10, h - 12);
      g.closePath();
      g.fill();
      g.strokeStyle = INK; g.lineWidth = 6; g.stroke();
    } else {
      g.fillRect(0, 0, w, h);
      g.strokeStyle = INK; g.lineWidth = 6;
      pencilLine(g, 6, 6, w - 6, 6, r, 3); pencilLine(g, w - 6, 6, w - 6, h - 6, r, 3);
      pencilLine(g, w - 6, h - 6, 6, h - 6, r, 3); pencilLine(g, 6, h - 6, 6, 6, r, 3);
    }
    g.fillStyle = color;
    g.font = `700 ${size}px ${HAND}`;
    g.textAlign = arrow ? 'left' : 'center';
    g.textBaseline = 'middle';
    g.fillText(text, arrow ? 26 : w / 2, h / 2 + 4, w - (arrow ? h * 0.6 : 30));
  });
}

const glowWindow = () =>
  new THREE.MeshBasicMaterial({
    map: canvasTexture(128, 128, (g) => {
      g.fillStyle = '#ffcf7a'; g.fillRect(0, 0, 128, 128);
      const grd = g.createRadialGradient(64, 70, 10, 64, 64, 90);
      grd.addColorStop(0, 'rgba(255,250,220,0.9)'); grd.addColorStop(1, 'rgba(230,140,50,0.4)');
      g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
      g.strokeStyle = INK; g.lineWidth = 9; g.strokeRect(4, 4, 120, 120);
      g.lineWidth = 6; g.beginPath(); g.moveTo(64, 4); g.lineTo(64, 124); g.moveTo(4, 64); g.lineTo(124, 64); g.stroke();
    }),
  });

// 박공지붕 집
function house({ w, h, d, wall, roof, seed }) {
  const g = new THREE.Group();
  const wallMat = revealMaterial({ color: wall, kind: seed % 2 ? 'wood' : 'brick', seed });
  const roofMat = revealMaterial({ color: roof, kind: 'roof', seed: seed + 1 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
  body.position.y = h / 2;
  body.castShadow = body.receiveShadow = true;
  g.add(body);
  const roofH = w * 0.32;
  const tri = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, roofH)]);
  for (const z of [d / 2, -d / 2]) {
    const gable = new THREE.Mesh(normalizeUV(new THREE.ShapeGeometry(tri)), wallMat);
    gable.position.set(0, h, z);
    if (z < 0) gable.rotation.y = Math.PI;
    g.add(gable);
  }
  const half = w / 2 + 0.35;
  const len = Math.hypot(half, roofH + 0.15);
  const ang = Math.atan2(roofH + 0.15, half);
  for (const s of [-1, 1]) {
    const panel = new THREE.Mesh(new THREE.BoxGeometry(len, 0.22, d + 0.7), roofMat);
    panel.position.set((s * half) / 2, h + roofH / 2, 0);
    panel.rotation.z = -s * ang;
    panel.castShadow = true;
    g.add(panel);
  }
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.9, 0.12), lambert({ color: '#5b3d28', kind: 'wood', seed: seed + 2 }));
  door.position.set(0, 0.95, d / 2 + 0.05);
  g.add(door);
  const winMat = glowWindow();
  for (const x of [-w / 2 + 1.1, w / 2 - 1.1]) {
    const win = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), winMat);
    win.position.set(x, h * 0.58, d / 2 + 0.02);
    g.add(win);
  }
  return { group: g, materials: [wallMat, roofMat], pick: [body], roofTop: h + roofH };
}

function tree(scene, physics, x, z, s = 1, seed = 1) {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18 * s, 0.26 * s, 1.6 * s, 6), lambert({ color: '#5b4632', kind: 'wood', seed }));
  trunk.position.y = 0.8 * s;
  g.add(trunk);
  const leaf = lambert({ color: ['#2f5a46', '#3c6b4c', '#2c4f52'][seed % 3], kind: 'grass', seed, outline: false });
  for (let i = 0; i < 3; i++) {
    const c = new THREE.Mesh(new THREE.ConeGeometry((1.5 - i * 0.35) * s, 1.6 * s, 7), leaf);
    c.position.y = (1.8 + i * 0.85) * s;
    c.castShadow = true;
    g.add(c);
  }
  g.position.set(x, 0, z);
  g.rotation.y = seed;
  scene.add(g);
  physics.cylinder(x, 1, z, 1, 0.3 * s);
}

export function buildPlaces(scene, physics, { reducedMotion }) {
  const L = LAYOUT;
  const lampAt = (s, x, z, o) => { physics.cylinder(x, 1.5, z, 1.5, 0.15); return lamp(s, x, z, o); };
  const items = [];
  const add = (it) => {
    it.reveal = revealGroup(it.materials || []);
    for (const m of it.pick || []) m.userData.interactId = it.id;
    items.push(it);
    return it;
  };

  // ---------- 우체국 ----------
  const po = house({ w: L.postOffice.w, h: 4, d: L.postOffice.d, wall: '#e3c99d', roof: '#b0361f', seed: 21 });
  po.group.position.set(L.postOffice.x, 0, L.postOffice.z);
  scene.add(po.group);
  po.materials.forEach((m) => (m.userData.progress.value = 1)); // 우체국은 처음부터 색칠됨
  const poSign = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 1.06), new THREE.MeshBasicMaterial({ map: signTexture('우체국', { seed: 3 }) }));
  poSign.position.set(L.postOffice.x, 4.75, L.postOffice.z + L.postOffice.d / 2 + 0.06);
  scene.add(poSign);
  // 우체국 벽 게시판: "오늘은 N번째 밤"
  const nightBoard = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.9), new THREE.MeshBasicMaterial({ map: signTexture('첫 번째 밤', { w: 384, h: 192, size: 54 }) }));
  nightBoard.position.set(L.postOffice.x + 2.6, 2.6, L.postOffice.z + L.postOffice.d / 2 + 0.03);
  scene.add(nightBoard);
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.6, 0.7), lambert({ color: '#7a5a48', kind: 'brick', seed: 22 }));
  chimney.position.set(L.postOffice.x - 2.4, 6, L.postOffice.z - 1);
  scene.add(chimney);
  lampAt(scene, L.postOffice.x - 2.2, L.postOffice.z + 4.2, { intensity: 22, distance: 16 });

  // 집배원 소파
  const sopa = createDoll(SOPA);
  sopa.group.position.set(L.sopa.x, 0, L.sopa.z);
  scene.add(sopa.group);
  sopa.mesh.userData.interactId = 'npc';
  add({ id: 'npc', kind: 'npc', name: '집배원 소파', anchor: new THREE.Vector3(L.sopa.x, 2.3, L.sopa.z), radius: 3.2, pick: [sopa.mesh] });

  // ---------- 등대 (소개) ----------
  const lh = new THREE.Group();
  const towerMat = revealMaterial({ color: '#b0361f', kind: 'stripe', seed: 31 });
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.8, L.lighthouse.r, 10, 28), towerMat);
  tower.position.y = 5;
  tower.castShadow = true;
  lh.add(tower);
  const deck = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.3, 0.3, 24), lambert({ color: '#3d342c', kind: 'wood', seed: 32 }));
  deck.position.y = 10.1;
  lh.add(deck);
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.3, 1.7, 16), new THREE.MeshBasicMaterial({ color: '#ffe7a3', transparent: true, opacity: 0.92 }));
  glass.position.y = 11.1;
  lh.add(glass);
  const capMat = revealMaterial({ color: '#7a2a1c', kind: 'roof', seed: 33 });
  const cap = new THREE.Mesh(new THREE.ConeGeometry(1.9, 1.6, 20), capMat);
  cap.position.y = 12.75;
  lh.add(cap);
  const lhDoor = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.9, 0.3), lambert({ color: '#4a3424', kind: 'wood', seed: 34 }));
  lhDoor.position.set(0, 0.95, L.lighthouse.r - 0.05);
  lh.add(lhDoor);
  const beam = new THREE.Mesh(
    new THREE.ConeGeometry(3.2, 22, 20, 1, true),
    new THREE.MeshBasicMaterial({ color: '#fff0b8', transparent: true, opacity: 0.13, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }),
  );
  beam.geometry.translate(0, -11, 0);
  beam.rotation.z = Math.PI / 2;
  const beamPivot = new THREE.Group();
  beamPivot.position.y = 11.1;
  beamPivot.add(beam);
  lh.add(beamPivot);
  const lhLight = new THREE.PointLight('#ffd98a', 40, 30, 1.4);
  lhLight.position.y = 11.1;
  lh.add(lhLight);
  // 늘 졸린 갈매기
  const gull = new THREE.Mesh(
    new THREE.PlaneGeometry(1.2, 0.9),
    new THREE.MeshBasicMaterial({
      transparent: true, alphaTest: 0.4, side: THREE.DoubleSide,
      map: canvasTexture(128, 96, (g) => {
        g.lineWidth = 4; g.strokeStyle = INK; g.fillStyle = '#f7f3ea';
        g.beginPath(); g.ellipse(60, 58, 34, 24, 0, 0, Math.PI * 2); g.fill(); g.stroke();
        g.beginPath(); g.arc(88, 36, 16, 0, Math.PI * 2); g.fill(); g.stroke();
        g.fillStyle = '#f4a63a'; g.beginPath(); g.moveTo(102, 38); g.lineTo(124, 42); g.lineTo(102, 46); g.fill(); g.stroke();
        g.beginPath(); g.moveTo(84, 34); g.lineTo(94, 34); g.stroke(); // 졸린 눈
        g.strokeStyle = '#9aa3ad'; g.beginPath(); g.moveTo(40, 52); g.quadraticCurveTo(60, 40, 78, 56); g.stroke();
        g.strokeStyle = INK; g.beginPath(); g.moveTo(52, 82); g.lineTo(50, 94); g.moveTo(68, 82); g.lineTo(70, 94); g.stroke();
      }),
    }),
  );
  gull.position.set(0.4, 10.75, 2.1);
  gull.userData.interactId = 'seagull';
  lh.add(gull);
  lh.position.set(L.lighthouse.x, 0, L.lighthouse.z);
  lh.rotation.y = Math.atan2(PLAZA.x - L.lighthouse.x, PLAZA.z - L.lighthouse.z);
  scene.add(lh);
  const lhFront = new THREE.Vector3(Math.sin(lh.rotation.y), 0, Math.cos(lh.rotation.y));
  add({
    id: 'lighthouse', kind: 'about', letter: 'lighthouse', name: '등대 · 소파 소개',
    anchor: new THREE.Vector3(L.lighthouse.x, 3.4, L.lighthouse.z).addScaledVector(lhFront, L.lighthouse.r + 0.6),
    radius: 5.2, materials: [towerMat, capMat], pick: [tower, lhDoor],
  });
  add({ id: 'seagull', kind: 'seagull', name: '졸린 갈매기', anchor: new THREE.Vector3(), radius: 0, pick: [gull], tapOnly: true });

  // ---------- 오두막 3채 (프로젝트) ----------
  const cabinColors = [['#c98b5a', '#4f6b45'], ['#8fa3b8', '#7a4a3a'], ['#c2a36e', '#3f5570']];
  L.cabins.forEach((c, i) => {
    const hs = house({ w: c.w, h: 3, d: c.d, wall: cabinColors[i][0], roof: cabinColors[i][1], seed: 41 + i * 3 });
    hs.group.position.set(c.x, 0, c.z);
    hs.group.rotation.y = c.rot;
    scene.add(hs.group);
    // 앞에 세운 번호 이젤
    const easel = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.9), new THREE.MeshBasicMaterial({ map: signTexture(`${'①②③'[i]}`, { w: 192, h: 160, size: 110, seed: i }), side: THREE.DoubleSide }));
    const front = new THREE.Vector3(Math.sin(c.rot), 0, Math.cos(c.rot));
    const side = new THREE.Vector3(Math.cos(c.rot), 0, -Math.sin(c.rot));
    easel.position.set(c.x, 1, c.z).addScaledVector(front, c.d / 2 + 1.2).addScaledVector(side, 1.6);
    easel.rotation.y = c.rot;
    easel.rotation.x = -0.15;
    scene.add(easel);
    const p = content.projects[i];
    add({
      id: `cabin${i}`, kind: 'project', index: i, letter: 'cabins', name: p ? `오두막 ${i + 1} · ${p.title}` : `오두막 ${i + 1}`,
      anchor: new THREE.Vector3(c.x, 2.4, c.z).addScaledVector(front, c.d / 2 + 0.9),
      radius: 4.6, materials: hs.materials, pick: hs.pick,
    });
  });
  lampAt(scene, 19.5, -2.5, { intensity: 18, distance: 16 });
  lampAt(scene, 18, -13.5, { intensity: 14, distance: 14 });

  // ---------- 바닷가 게시판 (강의와 글) ----------
  const bd = L.board;
  const bg = new THREE.Group();
  const boardMat = revealMaterial({ color: '#8a6a48', kind: 'wood', seed: 51 });
  const board = new THREE.Mesh(new THREE.BoxGeometry(bd.w, 2, 0.16), boardMat);
  board.position.y = 1.9;
  bg.add(board);
  for (const x of [-bd.w / 2 + 0.2, bd.w / 2 - 0.2]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 2.9, 6), lambert({ color: '#4a3828', kind: 'wood', seed: 52 }));
    post.position.set(x, 1.45, -0.12);
    bg.add(post);
  }
  const notes = new THREE.Mesh(
    new THREE.PlaneGeometry(bd.w - 0.3, 1.7),
    new THREE.MeshBasicMaterial({
      transparent: true,
      map: canvasTexture(640, 300, (g) => {
        const r = mulberry32(5);
        const list = content.talks.slice(0, 3);
        const slots = Math.max(list.length, 3);
        for (let i = 0; i < slots; i++) {
          const x = 20 + i * 205, y = 24 + (i % 2) * 20;
          g.save(); g.translate(x + 90, y + 110); g.rotate((r() - 0.5) * 0.12); g.translate(-90, -110);
          g.fillStyle = ['#fbf3dc', '#f1e2b8', '#e8eedf'][i % 3]; g.fillRect(0, 0, 180, 220);
          g.strokeStyle = INK; g.lineWidth = 3; g.strokeRect(0, 0, 180, 220);
          g.fillStyle = '#b0361f'; g.beginPath(); g.arc(90, 12, 8, 0, Math.PI * 2); g.fill();
          g.fillStyle = INK; g.font = `700 30px ${HAND}`;
          const t = list[i];
          if (t) {
            g.fillText(t.kind, 14, 52);
            g.font = `400 26px ${HAND}`;
            const words = t.title.split(' ');
            let line = '', ly = 90;
            for (const wd of words) { if (g.measureText(line + wd).width > 150) { g.fillText(line, 14, ly); line = ''; ly += 30; } line += wd + ' '; }
            g.fillText(line, 14, ly);
            g.font = `400 22px ${HAND}`; g.fillText(t.date, 14, 205);
          } else {
            g.font = `400 26px ${HAND}`; g.fillText('곧 붙일', 14, 90); g.fillText('글 자리', 14, 120);
          }
          g.restore();
        }
      }),
    }),
  );
  notes.position.set(0, 1.9, 0.1);
  bg.add(notes);
  bg.position.set(bd.x, 0, bd.z);
  bg.rotation.y = bd.rot;
  scene.add(bg);
  // 책 수레
  const cart = new THREE.Group();
  const cartBox = new THREE.Mesh(new THREE.BoxGeometry(L.cart.w, 0.6, L.cart.d), lambert({ color: '#9a7350', kind: 'wood', seed: 53 }));
  cartBox.position.y = 0.7;
  cart.add(cartBox);
  for (const x of [-0.55, 0.55]) {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.1, 12), lambert({ color: '#3d342c', kind: 'plain', seed: 54 }));
    wheel.rotation.x = Math.PI / 2;
    wheel.position.set(x, 0.32, L.cart.d / 2 + 0.06);
    cart.add(wheel);
  }
  ['#b0361f', '#2f4a7a', '#e9b949', '#4f6b45', '#7a4a3a'].forEach((col, i) => {
    const book = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.42, 0.6), lambert({ color: col, kind: 'plain', seed: 60 + i }));
    book.position.set(-0.55 + i * 0.27, 1.21, 0);
    book.rotation.z = (i % 2 ? 1 : -1) * 0.08;
    cart.add(book);
  });
  cart.position.set(L.cart.x, 0, L.cart.z);
  cart.rotation.y = L.cart.rot;
  scene.add(cart);
  const bdFront = new THREE.Vector3(Math.sin(bd.rot), 0, Math.cos(bd.rot));
  add({
    id: 'board', kind: 'talks', letter: 'board', name: '게시판 · 강의와 글',
    anchor: new THREE.Vector3(bd.x, 3.3, bd.z).addScaledVector(bdFront, 0.6),
    radius: 4.4, materials: [boardMat], pick: [board, notes],
  });
  lampAt(scene, bd.x + 2.6, bd.z + 2.2, { intensity: 16, distance: 14 });

  // ---------- 우체통 (연락처) ----------
  const mb = L.mailbox;
  const mg = new THREE.Group();
  const mbMat = revealMaterial({ color: '#c23b22', kind: 'plain', seed: 71 });
  const mbBody = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.1, 0.7), mbMat);
  mbBody.position.y = 0.95;
  const mbTop = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.7, 16, 1, false, 0, Math.PI), mbMat);
  mbTop.rotation.z = Math.PI / 2;
  mbTop.rotation.y = Math.PI / 2;
  mbTop.position.y = 1.5;
  const slot = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.06, 0.02), new THREE.MeshBasicMaterial({ color: '#1a1512' }));
  slot.position.set(0, 1.25, 0.36);
  const flag = new THREE.Group();
  const flagPole = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.6, 0.05), lambert({ color: '#3d342c', kind: 'plain', seed: 72 }));
  flagPole.position.y = 0.3;
  const flagCloth = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.22, 0.3), new THREE.MeshLambertMaterial({ color: '#f4c26b', emissive: '#f4c26b', emissiveIntensity: 0.3 }));
  flagCloth.position.set(0, 0.5, 0.15);
  flag.add(flagPole, flagCloth);
  flag.position.set(0.42, 0.9, 0);
  flag.rotation.x = Math.PI / 2; // 내려간 상태
  mg.add(mbBody, mbTop, slot, flag);
  mg.position.set(mb.x, 0, mb.z);
  mg.rotation.y = mb.rot;
  scene.add(mg);
  add({ id: 'mailbox', kind: 'contact', letter: 'mailbox', name: '우체통 · 연락처', anchor: new THREE.Vector3(mb.x, 2.3, mb.z), radius: 3, materials: [mbMat], pick: [mbBody, mbTop] });
  lampAt(scene, -2.6, 36.5, { intensity: 14, distance: 13 });

  // ---------- 광장 이정표 ----------
  const sp = new THREE.Group();
  const spPost = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 3.4, 7), lambert({ color: '#5b4632', kind: 'wood', seed: 81 }));
  spPost.position.y = 1.7;
  sp.add(spPost);
  const arrows = [
    ['등대', L.lighthouse],
    ['오두막 거리', L.cabins[1]],
    ['게시판', L.board],
    ['우체국·우체통', L.postOffice],
  ];
  const pick = [spPost];
  arrows.forEach(([label, to], i) => {
    const a = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.5), new THREE.MeshBasicMaterial({ map: signTexture(label, { arrow: true, w: 448, h: 120, size: 60, seed: 90 + i }), side: THREE.DoubleSide, transparent: true, alphaTest: 0.3 }));
    a.geometry.translate(0.9, 0, 0);
    a.position.y = 3 - i * 0.55;
    a.rotation.y = Math.atan2(-(to.z - PLAZA.z), to.x - PLAZA.x);
    sp.add(a);
    pick.push(a);
  });
  sp.position.set(PLAZA.x, 0, PLAZA.z);
  scene.add(sp);
  add({ id: 'sign', kind: 'sign', name: '이정표', anchor: new THREE.Vector3(PLAZA.x, 3.7, PLAZA.z), radius: 3.2, pick });
  lampAt(scene, PLAZA.x + 3.6, PLAZA.z - 2.6, { intensity: 16, distance: 14 });

  // ---------- 끝나지 않는 잔교 등불(8m 간격 = 되돌리는 거리) ----------
  for (let x = 40; x <= 72; x += 8) {
    const l = lamp(scene, x, 10 - 1.25, { height: 1.8, intensity: 0, distance: 1 });
    l.children.filter((c) => c.isPointLight).forEach((c) => l.remove(c));
  }

  // ---------- 나무·바위·상자 ----------
  [[-8, 18, 1.1], [9, 15, 1], [-12, 28, 0.9], [11, 28, 1.2], [-28, 4, 1.2], [-26, -26, 1], [-6, -24, 1.3], [5, -30, 1], [28, 16, 0.9], [30, -16, 1.1], [-31, 16, 0.8], [-10, -6, 0.9], [27, 4, 0.8]].forEach(
    ([x, z, s], i) => tree(scene, physics, x, z, s, i + 1),
  );
  const rockMat = lambert({ color: '#6f6a66', kind: 'stone', seed: 91 });
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + 0.3;
    const rk = new THREE.Mesh(new THREE.DodecahedronGeometry(0.7 + (i % 3) * 0.3), rockMat);
    rk.position.set(Math.cos(a) * 38.5, -0.3, Math.sin(a) * 38.5);
    rk.rotation.set(i, i * 2, 0);
    if (Math.abs(rk.position.x) < 4 && rk.position.z > 0) continue;
    if (Math.abs(rk.position.z - 10) < 4 && rk.position.x > 0) continue;
    scene.add(rk);
  }
  const crateMat = lambert({ color: '#a77b4f', kind: 'wood', seed: 95 });
  [[-4, 30.5], [-4.2, 31.6], [-3.1, 31], [4.5, 8.5], [5.2, 9.3]].forEach(([x, z], i) => {
    const s = 0.32 + (i % 2) * 0.08;
    const crate = new THREE.Mesh(new THREE.BoxGeometry(s * 2, s * 2, s * 2), crateMat);
    crate.castShadow = true;
    scene.add(crate);
    physics.dynamicBox(x, s + 0.05 + (i === 2 ? 0.7 : 0), z, s, s, s, crate);
  });

  return {
    items,
    sopa,
    gull,
    setNight(n) {
      nightBoard.material.map = signTexture(n === 1 ? '첫 번째 밤' : `${n}번째 밤`, { w: 384, h: 192, size: 54 });
      nightBoard.material.needsUpdate = true;
    },
    setFlag(up) { flag.rotation.x = up ? 0 : Math.PI / 2; },
    update(t, dt) {
      if (!reducedMotion) beamPivot.rotation.y = t * 0.6;
      lhLight.intensity = 34 + Math.sin(t * 2) * 4;
      for (const it of items) it.reveal.update(dt, reducedMotion);
    },
    beamPivot,
    lhLight,
  };
}
