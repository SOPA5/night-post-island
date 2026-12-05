// 3D 위에 겹치는 손그림 UI: 이름표, 설명 패널, 대화 상자, 알림, 배달 목록.
import * as THREE from 'three/webgpu';
import { esc } from './plain.js';

const $ = (id) => document.getElementById(id);

export function createUI({ onOpenChange }) {
  let returnFocus = null;
  let openDialog = null;

  function trapFocus(e) {
    if (!openDialog || e.key !== 'Tab') return;
    const f = [...openDialog.querySelectorAll('a[href], button:not([disabled])')].filter((el) => el.offsetParent !== null);
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { last.focus(); e.preventDefault(); }
    else if (!e.shiftKey && document.activeElement === last) { first.focus(); e.preventDefault(); }
  }
  addEventListener('keydown', (e) => {
    trapFocus(e);
    if (e.key === 'Escape' && openDialog) { e.preventDefault(); close(); }
  });

  function open(el) {
    if (openDialog && openDialog !== el) openDialog.hidden = true;
    returnFocus = document.activeElement;
    openDialog = el;
    el.hidden = false;
    onOpenChange(true);
    (el.querySelector('[data-close]') || el.querySelector('button, a'))?.focus({ preventScroll: true });
  }
  function close() {
    if (!openDialog) return;
    const el = openDialog;
    openDialog = null;
    el.hidden = true;
    onOpenChange(false);
    el.dispatchEvent(new Event('closed'));
    if (returnFocus && document.contains(returnFocus) && returnFocus !== document.body) returnFocus.focus({ preventScroll: true });
    else $('scene').focus?.();
  }
  document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', close));

  // 설명 패널
  function panel({ kicker = '', title, html, onClose }) {
    $('panel-kicker').textContent = kicker;
    $('panel-title').textContent = title;
    $('panel-body').innerHTML = html;
    if (onClose) $('panel').addEventListener('closed', onClose, { once: true });
    open($('panel'));
  }

  // 대화 상자(집배원 소파)
  function talk(lines, onDone) {
    let i = 0;
    const box = $('talk'), text = $('talk-text'), next = $('talk-next');
    const show = () => {
      text.textContent = lines[i];
      next.textContent = i < lines.length - 1 ? '다음 ▶' : '알겠어요';
    };
    box.hidden = false;
    onOpenChange(true);
    show();
    next.focus({ preventScroll: true });
    const advance = () => {
      i++;
      if (i < lines.length) return show();
      box.hidden = true;
      next.onclick = null;
      removeEventListener('keydown', key, true);
      onOpenChange(false);
      onDone?.();
    };
    const key = (e) => {
      if (['e', ' ', 'escape'].includes(e.key.toLowerCase()) || (e.key === 'Enter' && document.activeElement !== next)) {
        e.preventDefault();
        e.stopPropagation();
        if (e.key === 'Escape') { i = lines.length; }
        advance();
      }
    };
    next.onclick = advance;
    addEventListener('keydown', key, true);
  }

  let toastTimer;
  function toast(msg, ms = 2600) {
    const t = $('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), ms);
  }

  // 이름표: 물건마다 하나
  const labelEls = new Map();
  const v = new THREE.Vector3();
  function labels(items, camera, nearest, { touch, letterFor }) {
    for (const it of items) {
      if (it.tapOnly) continue;
      let el = labelEls.get(it.id);
      if (!el) {
        el = document.createElement('div');
        el.className = 'label';
        $('labels').appendChild(el);
        labelEls.set(it.id, el);
      }
      const show = it === nearest;
      const deliver = letterFor(it);
      el.classList.toggle('show', show);
      el.classList.toggle('stamp', !!deliver);
      if (show) {
        const key = touch ? '' : `<span class="key">E</span>`;
        el.innerHTML = `${deliver ? '✉ ' : ''}${esc(it.name)}${key}`;
        v.copy(it.anchor).project(camera);
        el.style.left = `${((v.x + 1) / 2) * innerWidth}px`;
        el.style.top = `${THREE.MathUtils.clamp(((1 - v.y) / 2) * innerHeight, 96, innerHeight - 140)}px`;
        el.style.visibility = v.z < 1 ? 'visible' : 'hidden';
      }
    }
  }

  return {
    panel,
    talk,
    toast,
    labels,
    open,
    close,
    get isOpen() { return !!openDialog || !$('talk').hidden; },
  };
}
