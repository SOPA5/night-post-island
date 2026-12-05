// 첫 10초 안내(분필 화살표·발밑 WASD), 배달 우표 표시, 날아가는 편지, 종이배.
import * as THREE from 'three/webgpu';
import { canvasTexture, mulberry32, INK, PAPER } from './textures.js';
import { lambert } from './world.js';

const HAND = "'Gaegu', cursive";

function chalk(w, h, draw) {
  const tex = canvasTexture(w, h, (g) => {
    g.strokeStyle = g.fillStyle = 'rgba(245,240,225,0.95)';
    g.lineCap = g.lineJoin = 'round';
    draw(g, w, h);
    // 분필 결: 군데군데 지우기
    const r = mulberry32(4);
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < w * h * 0.004; i++) g.fillRect(r() * w, r() * h, 2, 1);
  });
  return new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0 });
}

function floorDecal(mat, w, h, x, z, rotY = 0) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.rotation.x = -Math.PI / 2;
  m.rotation.z = rotY;
  m.position.set(x, 0.05, z);
  m.renderOrder = 2;
  return m;
}

export function createGuides(scene, { touch, reducedMotion, spawn }) {
  // 선착장 분필 화살표 3개(북쪽 = 우체국)
  const arrowMat = [0, 1, 2].map(() =>
    chalk(128, 192, (g) => {
      g.lineWidth = 12;
      g.beginPath(); g.moveTo(64, 180); g.lineTo(64, 40); g.stroke();
      g.beginPath(); g.moveTo(22, 80); g.lineTo(64, 20); g.lineTo(106, 80); g.stroke();
    }),
  );
  const arrows = arrowMat.map((m, i) => floorDecal(m, 1.1, 1.6, spawn.x, spawn.z - 3 - i * 3));
  // 발밑 WASD(PC) / 조이스틱 안내(휴대폰)
  const keysMat = chalk(512, 256, (g, w) => {
    g.lineWidth = 6;
    g.font = `700 64px ${HAND}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    if (touch) {
      g.fillText('왼쪽 아래 동그라미를', w / 2, 80);
      g.fillText('끌어서 걸어요', w / 2, 170);
      return;
    }
    const key = (x, y, t) => { g.strokeRect(x - 42, y - 42, 84, 84); g.fillText(t, x, y + 4); };
    key(256, 60, 'W'); key(160, 160, 'A'); key(256, 160, 'S'); key(352, 160, 'D');
  });
  const keys = floorDecal(keysMat, 2.6, 1.3, spawn.x, spawn.z + 1.4);
  scene.add(...arrows, keys);

  let done = false, fade = 1;
  return {
    hideAll() { done = true; },
    get done() { return done; },
    update(t, dt, { idleTime, entered, playerPos }) {
      if (done) fade = Math.max(0, fade - dt * 1.5);
      const blink = (i) => (reducedMotion ? 0.8 : 0.35 + 0.6 * Math.max(0, Math.sin(t * 3 - i * 0.9)));
      arrowMat.forEach((m, i) => (m.opacity = entered ? blink(i) * fade : 0));
      const showKeys = entered && !done && idleTime > 3;
      keysMat.opacity += ((showKeys ? 0.9 : 0) - keysMat.opacity) * Math.min(1, dt * 4);
      keysMat.opacity *= done ? fade : 1;
      keys.position.set(playerPos.x, 0.05, playerPos.z + 1.2);
      if (fade === 0) { arrows.forEach((a) => (a.visible = false)); keys.visible = false; }
    },
  };
}

const stampTex = () =>
  canvasTexture(128, 150, (g) => {
    g.fillStyle = '#f4c26b';
    g.fillRect(10, 10, 108, 130);
    // 우표 톱니
    g.globalCompositeOperation = 'destination-out';
    for (let x = 10; x <= 118; x += 13.5) { g.beginPath(); g.arc(x, 10, 5, 0, 7); g.arc(x, 140, 5, 0, 7); g.fill(); }
    for (let y = 10; y <= 140; y += 13) { g.beginPath(); g.arc(10, y, 5, 0, 7); g.arc(118, y, 5, 0, 7); g.fill(); }
    g.globalCompositeOperation = 'source-over';
    g.strokeStyle = INK; g.lineWidth = 4;
    g.strokeRect(24, 24, 80, 102);
    g.fillStyle = PAPER; g.fillRect(34, 50, 60, 42); g.strokeRect(34, 50, 60, 42);
    g.beginPath(); g.moveTo(34, 50); g.lineTo(64, 74); g.lineTo(94, 50); g.stroke();
  });

export function createMarkers(scene, items, { reducedMotion }) {
  const mat = new THREE.MeshBasicMaterial({ map: stampTex(), transparent: true, alphaTest: 0.3, side: THREE.DoubleSide, depthTest: false });
  const markers = items
    .filter((it) => it.letter)
    .map((it) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 1), mat);
      m.renderOrder = 5;
      m.visible = false;
      scene.add(m);
      return { it, m };
    });
  return {
    update(t, camera, canDeliver) {
      for (const { it, m } of markers) {
        m.visible = canDeliver(it.letter);
        if (!m.visible) continue;
        m.position.copy(it.anchor);
        m.position.y += 1.4 + (reducedMotion ? 0 : Math.sin(t * 2 + it.anchor.x) * 0.2);
        m.lookAt(camera.position);
      }
    },
  };
}

// 편지가 포물선을 그리며 날아가 꽂힌다
export function createEnvelopeFlight(scene) {
  const tex = canvasTexture(96, 64, (g) => {
    g.fillStyle = '#fbf6ea'; g.fillRect(2, 2, 92, 60);
    g.strokeStyle = INK; g.lineWidth = 4; g.strokeRect(2, 2, 92, 60);
    g.beginPath(); g.moveTo(2, 2); g.lineTo(48, 38); g.lineTo(94, 2); g.stroke();
    g.fillStyle = '#c23b22'; g.beginPath(); g.arc(48, 38, 7, 0, 7); g.fill();
  });
  const env = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.4), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }));
  env.visible = false;
  scene.add(env);
  let fly = null;
  return {
    send(from, to, { reducedMotion, onArrive }) {
      if (reducedMotion) return onArrive();
      fly = { from: from.clone().add(new THREE.Vector3(0, 1.3, 0)), to: to.clone(), t: 0, onArrive };
      env.visible = true;
    },
    update(dt, camera) {
      if (!fly) return;
      fly.t = Math.min(1, fly.t + dt / 0.7);
      env.position.lerpVectors(fly.from, fly.to, fly.t);
      env.position.y += Math.sin(fly.t * Math.PI) * 1.6;
      env.lookAt(camera.position);
      env.rotation.z = fly.t * 6;
      if (fly.t >= 1) {
        env.visible = false;
        const cb = fly.onArrive;
        fly = null;
        cb();
      }
    },
    get busy() { return !!fly; },
  };
}

// 선착장 끝에 떠 있는 종이배
export function createPaperBoat(scene, x, z) {
  const paper = lambert({ color: '#efe6d2', kind: 'plain', seed: 77, glow: 0.3 });
  paper.side = THREE.DoubleSide;
  const g = new THREE.Group();
  const hull = new THREE.Shape([new THREE.Vector2(-1.6, 0.6), new THREE.Vector2(1.6, 0.6), new THREE.Vector2(1, -0.2), new THREE.Vector2(-1, -0.2)]);
  for (const s of [-1, 1]) {
    const side = new THREE.Mesh(new THREE.ShapeGeometry(hull), paper);
    side.position.z = s * 0.45;
    side.rotation.x = s * 0.35;
    g.add(side);
  }
  const sail = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(-0.9, 0.5), new THREE.Vector2(0.9, 0.5), new THREE.Vector2(0, 1.9)])), paper);
  g.add(sail);
  g.position.set(x, -0.45, z);
  g.rotation.y = Math.PI / 2;
  scene.add(g);
  return {
    update(t, reducedMotion) {
      if (reducedMotion) return;
      g.position.y = -0.45 + Math.sin(t * 1.3) * 0.06;
      g.rotation.z = Math.sin(t * 0.9) * 0.05;
    },
  };
}
