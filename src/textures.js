// 이미지 파일 없이 Canvas로 그린 손그림 질감: 종이 결, 연필 해칭, 수채 번짐.
import * as THREE from 'three/webgpu';

export const PAPER = '#efe6d2';
export const INK = '#2b2622';

export function mulberry32(a) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const cache = new Map();

function shade(hex, f) {
  const c = new THREE.Color(hex);
  c.offsetHSL(0, 0, f);
  return `#${c.getHexString()}`;
}

// 흔들리는 연필 선
export function pencilLine(g, x1, y1, x2, y2, r, wobble = 1.2) {
  const steps = Math.max(2, Math.round(Math.hypot(x2 - x1, y2 - y1) / 12));
  g.beginPath();
  g.moveTo(x1 + (r() - 0.5) * wobble, y1 + (r() - 0.5) * wobble);
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    g.lineTo(x1 + (x2 - x1) * t + (r() - 0.5) * wobble, y1 + (y2 - y1) * t + (r() - 0.5) * wobble);
  }
  g.stroke();
}

/**
 * kind: plain | wood | brick | roof | grass | sand | water | stone | plank
 * painted=false 이면 종이+연필 스케치, true 이면 같은 선 위에 수채 색.
 */
export function drawSurface({ color = '#c98b5a', kind = 'plain', painted = true, seed = 1, size = 256, outline = true }) {
  const key = [color, kind, painted, seed, size, outline].join('|');
  if (cache.has(key)) return cache.get(key);
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const g = cv.getContext('2d');
  const r = mulberry32(seed * 9973 + kind.length * 31);
  const S = size;

  g.fillStyle = painted ? color : PAPER;
  g.fillRect(0, 0, S, S);

  if (painted) {
    // 수채 번짐
    for (let i = 0; i < 40; i++) {
      g.globalAlpha = 0.08 + r() * 0.08;
      g.fillStyle = shade(color, (r() - 0.5) * 0.16);
      g.beginPath();
      g.arc(r() * S, r() * S, S * (0.08 + r() * 0.25), 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;
  }

  // 종이 결
  for (let i = 0; i < S * 3; i++) {
    g.fillStyle = r() < 0.5 ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.08)';
    g.fillRect(r() * S, r() * S, 1 + r() * 1.5, 1);
  }

  g.strokeStyle = painted ? shade(color, -0.32) : INK;
  g.lineCap = 'round';
  const ink = (a, w = 1.2) => {
    g.globalAlpha = a;
    g.lineWidth = w;
  };

  if (kind === 'wood' || kind === 'plank') {
    const rows = kind === 'plank' ? 4 : 6;
    for (let i = 1; i < rows; i++) {
      ink(0.55, 1.6);
      pencilLine(g, 0, (i * S) / rows, S, (i * S) / rows, r);
    }
    for (let i = 0; i < 30; i++) {
      ink(0.18, 1);
      const y = r() * S, x = r() * S;
      pencilLine(g, x, y, x + 20 + r() * 40, y + (r() - 0.5) * 3, r, 0.6);
    }
  } else if (kind === 'brick' || kind === 'stone') {
    const rows = kind === 'brick' ? 8 : 5;
    const h = S / rows;
    for (let i = 0; i < rows; i++) {
      ink(0.45, 1.3);
      pencilLine(g, 0, i * h, S, i * h, r);
      const cols = kind === 'brick' ? 4 : 3;
      const off = i % 2 ? S / cols / 2 : 0;
      for (let j = 0; j <= cols; j++) {
        const x = off + (j * S) / cols + (kind === 'stone' ? (r() - 0.5) * 18 : 0);
        pencilLine(g, x, i * h, x, (i + 1) * h, r);
      }
    }
  } else if (kind === 'roof') {
    const rows = 7;
    for (let i = 0; i < rows; i++) {
      ink(0.5, 1.4);
      const y = ((i + 0.8) * S) / rows;
      for (let x = 0; x < S; x += S / 6) {
        g.beginPath();
        g.arc(x + S / 12, y - 4, S / 12, 0.1 * Math.PI, 0.9 * Math.PI);
        g.stroke();
      }
    }
  } else if (kind === 'grass') {
    for (let i = 0; i < 160; i++) {
      ink(0.25 + r() * 0.2, 1.2);
      const x = r() * S, y = r() * S;
      pencilLine(g, x, y, x - 3, y - 7, r, 0.4);
      pencilLine(g, x, y, x + 3, y - 8, r, 0.4);
    }
  } else if (kind === 'sand') {
    for (let i = 0; i < 400; i++) {
      ink(0.25, 1);
      const x = r() * S, y = r() * S;
      g.beginPath();
      g.arc(x, y, 0.8, 0, Math.PI * 2);
      g.stroke();
    }
  } else if (kind === 'stripe') {
    // 등대 줄무늬: 흰 띠 2개
    for (const y0 of [0.2, 0.6]) {
      g.globalAlpha = painted ? 0.9 : 0.25;
      g.fillStyle = painted ? '#f3ecdd' : INK;
      if (painted) g.fillRect(0, y0 * S, S, 0.2 * S);
      else for (let x = -S; x < S; x += 7) pencilLine(g, x, y0 * S + 0.2 * S, x + 0.2 * S, y0 * S, r, 0.6);
      ink(0.6, 1.6);
      pencilLine(g, 0, y0 * S, S, y0 * S, r);
      pencilLine(g, 0, (y0 + 0.2) * S, S, (y0 + 0.2) * S, r);
    }
  } else if (kind === 'water') {
    for (let i = 0; i < 26; i++) {
      ink(0.25 + r() * 0.25, 1.6);
      const x = r() * S, y = r() * S, w = 14 + r() * 22;
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(x + w / 2, y - 6, x + w, y);
      g.stroke();
    }
  }

  // 연필 해칭(그림자 느낌)
  for (let i = 0; i < 26; i++) {
    ink(painted ? 0.06 : 0.14, 1);
    const x = r() * S * 1.4 - S * 0.2, y = r() * S;
    pencilLine(g, x, y, x + 26, y - 26, r, 0.8);
  }

  if (outline) {
    ink(painted ? 0.7 : 0.85, 2.4);
    const m = 3;
    pencilLine(g, m, m, S - m, m, r, 2);
    pencilLine(g, S - m, m, S - m, S - m, r, 2);
    pencilLine(g, S - m, S - m, m, S - m, r, 2);
    pencilLine(g, m, S - m, m, m, r, 2);
  }
  g.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  cache.set(key, tex);
  return tex;
}

// 글씨·그림을 직접 그리는 작은 캔버스 텍스처
export function canvasTexture(w, h, draw) {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  draw(cv.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
