// Rapier 물리: 땅·잔교·가장자리 벽·건물 충돌체, 밀리는 상자.
import RAPIER from '@dimforge/rapier3d-compat';
import { ISLAND_R, SAND_R, DOCK, ENDLESS } from './world.js';

export async function createPhysics() {
  await RAPIER.init();
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  const fixed = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());

  const invisible = new Set(); // 카메라가 무시하는 보이지 않는 벽
  const box = (x, y, z, hx, hy, hz, rotY = 0, hidden = false) => {
    const d = RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z);
    if (rotY) d.setRotation({ x: 0, y: Math.sin(rotY / 2), z: 0, w: Math.cos(rotY / 2) });
    const c = world.createCollider(d, fixed);
    if (hidden) invisible.add(c.handle);
    return c;
  };
  const cylinder = (x, y, z, halfH, r) => world.createCollider(RAPIER.ColliderDesc.cylinder(halfH, r).setTranslation(x, y, z), fixed);
  const sensor = (x, z, r) =>
    world.createCollider(RAPIER.ColliderDesc.cylinder(1.5, r).setTranslation(x, 1.5, z).setSensor(true), fixed);

  // 땅: 풀밭(윗면 0), 모래(윗면 -0.25), 잔교(윗면 0.025)
  cylinder(0, -0.5, 0, 0.5, ISLAND_R);
  cylinder(0, -0.85, 0, 0.6, SAND_R);
  box(DOCK.x, -0.1, (DOCK.z0 + DOCK.z1) / 2, DOCK.w / 2, 0.125, (DOCK.z1 - DOCK.z0) / 2);
  box((ENDLESS.x0 + ENDLESS.x1) / 2, -0.1, ENDLESS.z, (ENDLESS.x1 - ENDLESS.x0) / 2, 0.125, ENDLESS.w / 2);

  // 가장자리 벽(보이지 않음). 선착장·잔교 자리는 비워 둔다.
  const WALL_R = SAND_R - 1.4, N = 96;
  const segLen = ((2 * Math.PI * WALL_R) / N) * 1.08;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    const x = Math.cos(a) * WALL_R, z = Math.sin(a) * WALL_R;
    if (Math.abs(x) < DOCK.w / 2 + 0.6 && z > 0) continue;
    if (Math.abs(z - ENDLESS.z) < ENDLESS.w / 2 + 0.6 && x > 0) continue;
    box(x, 1, z, segLen / 2, 2, 0.3, -a + Math.PI / 2, true);
  }
  // 잔교 난간(보이지 않음)
  const dockLen = (DOCK.z1 - DOCK.z0) / 2, dockZ = (DOCK.z0 + DOCK.z1) / 2;
  box(DOCK.x - DOCK.w / 2 - 0.15, 1, dockZ, 0.15, 2, dockLen, 0, true);
  box(DOCK.x + DOCK.w / 2 + 0.15, 1, dockZ, 0.15, 2, dockLen, 0, true);
  box(DOCK.x, 1, DOCK.z1 + 0.15, DOCK.w / 2, 2, 0.15, 0, true);
  const pierLen = (ENDLESS.x1 - ENDLESS.x0) / 2, pierX = (ENDLESS.x0 + ENDLESS.x1) / 2;
  box(pierX, 1, ENDLESS.z - ENDLESS.w / 2 - 0.15, pierLen, 2, 0.15, 0, true);
  box(pierX, 1, ENDLESS.z + ENDLESS.w / 2 + 0.15, pierLen, 2, 0.15, 0, true);
  box(ENDLESS.x1 + 0.15, 1, ENDLESS.z, 0.15, 2, ENDLESS.w / 2, 0, true);

  // 밀리는 물건(상자·부표)
  const dynamics = [];
  const dynamicBox = (x, y, z, hx, hy, hz, mesh) => {
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(x, y, z).setLinearDamping(1.5).setAngularDamping(2));
    world.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz).setDensity(0.6).setFriction(0.8), body);
    dynamics.push({ body, mesh });
    return body;
  };

  let acc = 0;
  const STEP = 1 / 60;
  return {
    RAPIER,
    world,
    invisible,
    box,
    cylinder,
    sensor,
    dynamicBox,
    step(dt) {
      acc += Math.min(dt, 0.1);
      while (acc >= STEP) {
        world.step();
        acc -= STEP;
      }
      for (const { body, mesh } of dynamics) {
        const p = body.translation(), q = body.rotation();
        mesh.position.set(p.x, p.y, p.z);
        mesh.quaternion.set(q.x, q.y, q.z, q.w);
      }
    },
  };
}
