// 섬의 장소 배치. 충돌체와 그림이 같은 숫자를 쓴다.
export const SPAWN = { x: 0, z: 47, yaw: 0 };
export const PLAZA = { x: 0, z: 6 };

const face = (x, z, tx = PLAZA.x, tz = PLAZA.z) => Math.atan2(tx - x, tz - z); // 정면(+z)이 광장을 보게

export const LAYOUT = {
  postOffice: { x: 0, z: 22, w: 9, d: 6, rot: 0 },
  sopa: { x: 2.6, z: 25.6 }, // 우체국 창구(소파는 창구 안에 있다)
  phone: { x: -6.4, z: 26.5, rot: Math.PI / 2 },
  lighthouse: { x: -21, z: -15, r: 2.6 },
  cabins: [
    { x: 17, z: 3, w: 5, d: 4.2 },
    { x: 23, z: -8, w: 5, d: 4.2 },
    { x: 15, z: -19, w: 5, d: 4.2 },
  ].map((c) => ({ ...c, rot: face(c.x, c.z) })),
  board: { x: -18, z: 7, w: 3.6, d: 0.5 },
  cart: { x: -15.5, z: 10.2, w: 1.6, d: 0.9 },
  mailbox: { x: 3.4, z: 34, w: 0.8, d: 0.8 },
  signpost: { x: PLAZA.x, z: PLAZA.z, r: 0.3 },
};
LAYOUT.board.rot = face(LAYOUT.board.x, LAYOUT.board.z);
LAYOUT.cart.rot = LAYOUT.board.rot;
LAYOUT.mailbox.rot = -Math.PI / 2;

export function addColliders(physics) {
  const L = LAYOUT;
  const po = L.postOffice;
  physics.box(po.x, 3.45, po.z, po.w / 2, 3.45, po.d / 2, po.rot); // 지붕까지(카메라도 막힘)
  physics.cylinder(L.lighthouse.x, 5, L.lighthouse.z, 5, L.lighthouse.r);
  for (const c of L.cabins) physics.box(c.x, 2.3, c.z, c.w / 2, 2.3, c.d / 2, c.rot);
  physics.box(L.board.x, 1.2, L.board.z, L.board.w / 2, 1.2, 0.25, L.board.rot);
  physics.box(L.cart.x, 0.6, L.cart.z, L.cart.w / 2, 0.6, L.cart.d / 2, L.cart.rot);
  physics.box(L.mailbox.x, 0.8, L.mailbox.z, 0.4, 0.8, 0.4);
  physics.cylinder(L.signpost.x, 1.4, L.signpost.z, 1.4, L.signpost.r);
}
