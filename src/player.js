// 방문자: Rapier 캐릭터 컨트롤러로 걷고, 1인칭(눈높이) 카메라로 본다.
// 편지를 들고 있으면 화면 오른쪽 아래에 편지 묶음이 보인다.
import * as THREE from 'three/webgpu';

const HALF = 0.45, RADIUS = 0.35, FOOT = HALF + RADIUS; // 캡슐 중심 ↔ 발바닥
const EYE = 1.62;
const WALK = 3.6, RUN = 6.4;

function letterBundle() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 160;
  const g = c.getContext('2d');
  g.fillStyle = '#f4efe3'; g.fillRect(0, 0, 256, 160);
  g.strokeStyle = 'rgba(80,60,40,0.35)'; g.lineWidth = 3;
  g.beginPath(); g.moveTo(0, 0); g.lineTo(128, 92); g.lineTo(256, 0); g.stroke();
  g.fillStyle = '#9e2a20'; g.beginPath(); g.arc(128, 92, 14, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#d9a441'; g.fillRect(200, 112, 40, 36); // 우표
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const paper = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85 });
  const edge = new THREE.MeshStandardMaterial({ color: '#e9e2d2', roughness: 0.9 });
  const group = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const env = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.004, 0.14), [edge, edge, paper, edge, edge, edge]);
    env.position.set(i * 0.006, i * 0.006, -i * 0.004);
    env.rotation.y = (i - 1.5) * 0.06;
    group.add(env);
  }
  const string = new THREE.Mesh(new THREE.BoxGeometry(0.235, 0.03, 0.012), new THREE.MeshStandardMaterial({ color: '#8a6a45', roughness: 1 }));
  string.position.y = 0.012;
  group.add(string);
  group.rotation.set(1.1, -0.35, 0.15);
  group.position.set(0.24, -0.22, -0.45);
  return group;
}

export function createPlayer(scene, physics, camera, spawn) {
  const { RAPIER, world } = physics;
  const body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(spawn.x, FOOT + 0.05, spawn.z));
  const collider = world.createCollider(RAPIER.ColliderDesc.capsule(HALF, RADIUS), body);
  const ctrl = world.createCharacterController(0.02);
  ctrl.setUp({ x: 0, y: 1, z: 0 });
  ctrl.setMaxSlopeClimbAngle((50 * Math.PI) / 180);
  ctrl.setMinSlopeSlideAngle((60 * Math.PI) / 180);
  ctrl.enableAutostep(0.4, 0.2, true);
  ctrl.enableSnapToGround(0.4);
  ctrl.setApplyImpulsesToDynamicBodies(true);

  scene.add(camera); // 손에 든 편지가 카메라를 따라오게
  const hand = letterBundle();
  hand.visible = false;
  camera.add(hand);

  const cam = { yaw: spawn.yaw ?? 0, pitch: -0.05 };
  let vy = 0, stepT = 0, moving = false, bob = 0;
  const pos = new THREE.Vector3();
  const f = new THREE.Vector3(), rgt = new THREE.Vector3();

  function update(dt, axis, look, opts) {
    // 둘러보기: 끄는 방향으로 고개를 돌린다
    cam.yaw -= look.dx * 0.0042;
    cam.pitch = THREE.MathUtils.clamp(cam.pitch - look.dy * 0.0036, -1.2, 1.2);

    f.set(-Math.sin(cam.yaw), 0, -Math.cos(cam.yaw));
    rgt.set(Math.cos(cam.yaw), 0, -Math.sin(cam.yaw));
    const speed = axis.run ? RUN : WALK;
    const move = f.clone().multiplyScalar(axis.y).add(rgt.clone().multiplyScalar(axis.x)).multiplyScalar(speed * dt);
    moving = move.lengthSq() > 1e-6;

    vy = ctrl.computedGrounded() ? -1 : vy - 20 * dt;
    move.y = vy * dt;
    ctrl.computeColliderMovement(collider, move);
    const m = ctrl.computedMovement();
    const p = body.translation();
    body.setNextKinematicTranslation({ x: p.x + m.x, y: p.y + m.y, z: p.z + m.z });
    if (p.y < -6) teleport(0, 8); // 혹시 떨어지면 광장으로

    pos.set(p.x + m.x, p.y + m.y - FOOT, p.z + m.z);

    // 걸을 때 고개가 살짝 오르내림(움직임 줄이기면 끔)
    if (moving && !opts.reducedMotion) { stepT += dt * (axis.run ? 11 : 8); bob = Math.sin(stepT) * 0.035; }
    else bob *= 0.85;
    camera.position.set(pos.x, pos.y + EYE + bob, pos.z);
    camera.rotation.set(cam.pitch, cam.yaw, 0, 'YXZ');

    hand.visible = !!opts.carry;
    if (hand.visible && !opts.reducedMotion) hand.position.y = -0.22 + Math.abs(bob) * 0.4;
  }

  function teleport(x, z) {
    body.setTranslation({ x, y: FOOT + 0.3, z }, true);
    body.setNextKinematicTranslation({ x, y: FOOT + 0.3, z });
    vy = 0;
  }
  // 끝나지 않는 잔교: 같은 무늬만큼 뒤로 옮긴다
  function shift(dx, dz) {
    const p = body.translation();
    body.setTranslation({ x: p.x + dx, y: p.y, z: p.z + dz }, true);
    body.setNextKinematicTranslation({ x: p.x + dx, y: p.y, z: p.z + dz });
    camera.position.x += dx;
    camera.position.z += dz;
  }

  return { update, teleport, shift, cam, pos, get moving() { return moving; } };
}
