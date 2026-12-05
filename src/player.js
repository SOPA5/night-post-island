// 방문자: Rapier 캐릭터 컨트롤러로 걷고, 3인칭 카메라가 따라간다.
import * as THREE from 'three/webgpu';
import { createDoll, VISITOR } from './doll.js';

const HALF = 0.45, RADIUS = 0.35, FOOT = HALF + RADIUS; // 캡슐 중심 ↔ 발바닥
const WALK = 4.2, RUN = 7.2;

export function createPlayer(scene, physics, camera, spawn) {
  const { RAPIER, world } = physics;
  const body = world.createRigidBody(
    RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(spawn.x, FOOT + 0.05, spawn.z),
  );
  const collider = world.createCollider(RAPIER.ColliderDesc.capsule(HALF, RADIUS), body);
  const ctrl = world.createCharacterController(0.02);
  ctrl.setUp({ x: 0, y: 1, z: 0 });
  ctrl.setMaxSlopeClimbAngle((50 * Math.PI) / 180);
  ctrl.setMinSlopeSlideAngle((60 * Math.PI) / 180);
  ctrl.enableAutostep(0.4, 0.2, true);
  ctrl.enableSnapToGround(0.4);
  ctrl.setApplyImpulsesToDynamicBodies(true);

  const doll = createDoll(VISITOR);
  scene.add(doll.group);

  const cam = { yaw: spawn.yaw ?? 0, pitch: 0.42, dist: 8.5, glanceYaw: 0 };
  let vy = 0, flip = false, stepT = 0, moving = false, idleT = 0;  const pos = new THREE.Vector3();
  const target = new THREE.Vector3();

  function update(dt, axis, look, opts) {
    // 둘러보기
    cam.yaw -= look.dx * 0.005;
    cam.pitch = THREE.MathUtils.clamp(cam.pitch + look.dy * 0.003, 0.18, 0.95);

    const f = new THREE.Vector3(-Math.sin(cam.yaw), 0, -Math.cos(cam.yaw));
    const rgt = new THREE.Vector3(Math.cos(cam.yaw), 0, -Math.sin(cam.yaw));
    const speed = axis.run ? RUN : WALK;
    const move = f.multiplyScalar(axis.y).add(rgt.multiplyScalar(axis.x)).multiplyScalar(speed * dt);
    moving = move.lengthSq() > 1e-6;

    vy = ctrl.computedGrounded() ? -1 : vy - 20 * dt;
    move.y = vy * dt;
    ctrl.computeColliderMovement(collider, move);
    const m = ctrl.computedMovement();
    const p = body.translation();    body.setNextKinematicTranslation({ x: p.x + m.x, y: p.y + m.y, z: p.z + m.z });

    // 혹시 떨어지면 광장으로
    if (p.y < -6) teleport(0, 8);

    pos.set(p.x + m.x, p.y + m.y - FOOT, p.z + m.z);
    doll.group.position.copy(pos);

    // 걷는 그림, 가만히 있으면 발 동동
    if (moving) {
      idleT = 0;
      stepT += dt * (axis.run ? 11 : 7);
      if (Math.abs(axis.x) > 0.1) flip = axis.x < 0; // 화면 기준 왼쪽으로 가면 뒤집기
      doll.setPose(Math.sin(stepT) > 0 ? 'stepL' : 'stepR', opts.carry);
      doll.mesh.position.y = opts.reducedMotion ? 0 : Math.abs(Math.sin(stepT)) * 0.06;
    } else {
      idleT += dt;
      const tapping = opts.fidget && idleT > 3 && Math.sin(idleT * 8) > 0;
      doll.setPose(tapping ? 'tap' : 'stand', opts.carry);
      doll.mesh.position.y = 0;
    }

    // 카메라: 다가간 물건 쪽으로 살짝 고개 돌리기
    const yaw = cam.yaw + cam.glanceYaw;
    target.set(pos.x, pos.y + 1.2, pos.z);
    const h = Math.cos(cam.pitch) * cam.dist;
    const desired = new THREE.Vector3(target.x + Math.sin(yaw) * h, target.y + Math.sin(cam.pitch) * cam.dist, target.z + Math.cos(yaw) * h);
    // 카메라가 건물 안으로 파고들지 않게: 캐릭터 → 카메라 방향으로 광선을 쏴서 막히면 당긴다
    const dir = desired.clone().sub(target);
    const len = dir.length();
    dir.divideScalar(len);
    const hit = world.castRay(new RAPIER.Ray(target, dir), len, true, undefined, undefined, collider, body, (c) => !physics.invisible.has(c.handle) && !c.isSensor());
    if (hit) desired.copy(target).addScaledVector(dir, Math.max(1.2, hit.timeOfImpact - 0.35));
    const k = opts.reducedMotion ? 1 : 1 - Math.pow(0.0005, dt);
    camera.position.lerp(desired, k);
    camera.lookAt(target);
    doll.face(camera, flip);
  }

  function teleport(x, z) {
    body.setTranslation({ x, y: FOOT + 0.3, z }, true);
    body.setNextKinematicTranslation({ x, y: FOOT + 0.3, z });
    vy = 0;
  }
  // 끝나지 않는 잔교: 같은 무늬만큼 뒤로 옮기고 카메라도 같이 옮긴다
  function shift(dx, dz) {
    const p = body.translation();
    body.setTranslation({ x: p.x + dx, y: p.y, z: p.z + dz }, true);
    body.setNextKinematicTranslation({ x: p.x + dx, y: p.y, z: p.z + dz });
    camera.position.x += dx;
    camera.position.z += dz;
  }

  return {
    update,
    teleport,
    shift,
    cam,
    pos,
    doll,
    get moving() { return moving; },
  };
}
