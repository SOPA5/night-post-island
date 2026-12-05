// 키보드(WASD·방향키), 마우스·손가락 끌기(둘러보기), 화면 조이스틱.
export function createInput(canvas, stick, knob) {
  const keys = new Set();
  const look = { dx: 0, dy: 0 };
  const joy = { x: 0, y: 0, active: false };
  const listeners = { tap: [], interact: [], any: [] };
  const emit = (name, ...a) => listeners[name].forEach((f) => f(...a));
  let enabled = true;

  const typing = (e) => e.target.closest?.('input, textarea, [contenteditable]');
  addEventListener('keydown', (e) => {
    if (!enabled || typing(e)) return;
    const k = e.key.toLowerCase();
    if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift'].includes(k)) {
      keys.add(k);
      if (k.startsWith('arrow')) e.preventDefault();
      emit('any');
    }
    // 버튼에 포커스가 있으면 Enter는 그 버튼 몫
    if ((k === 'e' || (k === 'enter' && !e.target.closest('button, a'))) && !e.repeat) emit('interact');
  });
  addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  addEventListener('blur', () => keys.clear());

  // 끌어서 둘러보기 + 짧게 누르면 물건 고르기
  let drag = null;
  canvas.addEventListener('pointerdown', (e) => {
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now() };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag || drag.id !== e.pointerId) return;
    look.dx += e.clientX - drag.x;
    look.dy += e.clientY - drag.y;
    drag.x = e.clientX;
    drag.y = e.clientY;
  });
  const end = (e) => {
    if (!drag || drag.id !== e.pointerId) return;
    const moved = Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy);
    if (moved < 8 && performance.now() - drag.t < 400) emit('tap', e.clientX, e.clientY);
    drag = null;
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', () => (drag = null));

  // 조이스틱
  let stickId = null;
  const R = 46;
  const moveStick = (e) => {
    const r = stick.getBoundingClientRect();
    let x = e.clientX - (r.left + r.width / 2), y = e.clientY - (r.top + r.height / 2);
    const len = Math.hypot(x, y);
    if (len > R) { x = (x / len) * R; y = (y / len) * R; }
    knob.style.transform = `translate(${x}px, ${y}px)`;
    joy.x = x / R;
    joy.y = -y / R;
  };
  stick.addEventListener('pointerdown', (e) => {
    stickId = e.pointerId;
    stick.setPointerCapture(e.pointerId);
    joy.active = true;
    moveStick(e);
    emit('any');
  });
  stick.addEventListener('pointermove', (e) => e.pointerId === stickId && moveStick(e));
  const stickEnd = (e) => {
    if (e.pointerId !== stickId) return;
    stickId = null;
    joy.x = joy.y = 0;
    joy.active = false;
    knob.style.transform = '';
  };
  stick.addEventListener('pointerup', stickEnd);
  stick.addEventListener('pointercancel', stickEnd);

  return {
    on: (name, f) => listeners[name].push(f),
    setEnabled(v) { enabled = v; if (!v) { keys.clear(); joy.x = joy.y = 0; } },
    // 이동 축: x 오른쪽, y 앞
    axis() {
      if (!enabled) return { x: 0, y: 0, run: false };
      let x = 0, y = 0;
      if (keys.has('w') || keys.has('arrowup')) y += 1;
      if (keys.has('s') || keys.has('arrowdown')) y -= 1;
      if (keys.has('d') || keys.has('arrowright')) x += 1;
      if (keys.has('a') || keys.has('arrowleft')) x -= 1;
      let run = keys.has('shift');
      if (joy.active) {
        x = joy.x;
        y = joy.y;
        run = Math.hypot(x, y) > 0.92;
      }
      const len = Math.hypot(x, y);
      if (len > 1) { x /= len; y /= len; }
      return { x, y, run };
    },
    takeLook() {
      const l = { dx: look.dx, dy: look.dy };
      look.dx = look.dy = 0;
      return l;
    },
  };
}
