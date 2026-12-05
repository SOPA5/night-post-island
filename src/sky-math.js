// 해·달 위치와 달 모양, 날씨 고르기 (그리기와 분리해서 테스트할 수 있게)
// 섬은 서울 하늘을 따른다: 위도 37.5665°N, 경도 126.978°E
export const LAT = 37.5665, LON = 126.978;
const rad = Math.PI / 180, deg = 180 / Math.PI;
const SYNODIC = 29.530588853;
const NEW_MOON_REF = Date.UTC(2000, 0, 6, 18, 14); // 기준 삭(2000-01-06 18:14 UTC)

// 0 = 삭, 0.5 = 보름, 1 = 다음 삭
export function moonPhase(date = new Date()) {
  const days = (date.getTime() - NEW_MOON_REF) / 86400000;
  return (((days / SYNODIC) % 1) + 1) % 1;
}
// 밝게 보이는 비율 0~1
export const moonIllumination = (phase) => (1 - Math.cos(phase * Math.PI * 2)) / 2;

export function moonName(phase) {
  const names = ['그믐달 사이 새 달', '초승달', '상현달', '차오르는 달', '보름달', '기우는 달', '하현달', '그믐달'];
  return names[Math.round(phase * 8) % 8];
}

// 해 위치: NOAA 일사 계산식(햇빛 시뮬레이터와 같은 식). alt·az는 도, az는 북쪽에서 시계 방향
export function sunPosition(date = new Date()) {
  const jd = date.getTime() / 86400000 + 2440587.5;
  const T = (jd - 2451545) / 36525;
  const L0 = ((280.46646 + T * (36000.76983 + T * 0.0003032)) % 360 + 360) % 360;
  const M = 357.52911 + T * (35999.05029 - 0.0001537 * T);
  const e = 0.016708634 - T * (0.000042037 + 0.0000001267 * T);
  const C = Math.sin(M * rad) * (1.914602 - T * (0.004817 + 0.000014 * T))
          + Math.sin(2 * M * rad) * (0.019993 - 0.000101 * T) + Math.sin(3 * M * rad) * 0.000289;
  const omega = 125.04 - 1934.136 * T;
  const lambda = L0 + C - 0.00569 - 0.00478 * Math.sin(omega * rad);
  const eps0 = 23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60;
  const eps = eps0 + 0.00256 * Math.cos(omega * rad);
  const decl = Math.asin(Math.sin(eps * rad) * Math.sin(lambda * rad));
  const y = Math.tan((eps * rad) / 2) ** 2;
  const eot = 4 * deg * (y * Math.sin(2 * L0 * rad) - 2 * e * Math.sin(M * rad)
            + 4 * e * y * Math.sin(M * rad) * Math.cos(2 * L0 * rad)
            - 0.5 * y * y * Math.sin(4 * L0 * rad) - 1.25 * e * e * Math.sin(2 * M * rad));
  const utcMin = ((date.getTime() / 60000) % 1440 + 1440) % 1440;
  const tst = ((utcMin + eot + 4 * LON) % 1440 + 1440) % 1440;
  const ha = (tst / 4 - 180) * rad, lat = LAT * rad;
  const cosZ = Math.sin(lat) * Math.sin(decl) + Math.cos(lat) * Math.cos(decl) * Math.cos(ha);
  const alt = 90 - Math.acos(Math.min(1, Math.max(-1, cosZ))) * deg;
  const az = (Math.atan2(Math.sin(ha), Math.cos(ha) * Math.sin(lat) - Math.tan(decl) * Math.cos(lat)) * deg + 180 + 360) % 360;
  return { alt, az };
}

// 달 위치: 저정밀 식(약 1° 오차) — 하늘에 그릴 위치로는 충분
export function moonPosition(date = new Date()) {
  const d = date.getTime() / 86400000 - 0.5 + 2440588 - 2451545;
  const e = rad * 23.4397;
  const L = rad * (218.316 + 13.176396 * d), M = rad * (134.963 + 13.064993 * d), F = rad * (93.272 + 13.22935 * d);
  const l = L + rad * 6.289 * Math.sin(M), b = rad * 5.128 * Math.sin(F);
  const ra = Math.atan2(Math.sin(l) * Math.cos(e) - Math.tan(b) * Math.sin(e), Math.cos(l));
  const dec = Math.asin(Math.sin(b) * Math.cos(e) + Math.cos(b) * Math.sin(e) * Math.sin(l));
  const H = rad * (280.16 + 360.9856235 * d) + rad * LON - ra, phi = rad * LAT;
  const alt = Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(H)) * deg;
  const az = (Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(phi) - Math.tan(dec) * Math.cos(phi)) * deg + 180 + 360) % 360;
  return { alt, az };
}

// 하늘 방향(도) → 섬 좌표 단위 벡터. 섬은 -z = 북쪽, +x = 동쪽
export const skyDir = ({ alt, az }) => [Math.sin(az * rad) * Math.cos(alt * rad), Math.sin(alt * rad), -Math.cos(az * rad) * Math.cos(alt * rad)];

export function dayPart(sunAlt, sunAz = 270) {
  if (sunAlt > 12) return '낮';
  if (sunAlt > -1) return sunAz < 180 ? '해 뜰 녘' : '해 질 녘'; // 해가 동쪽이면 아침
  if (sunAlt > -8) return '어스름';
  return '밤';
}

export const WEATHERS = ['clear', 'fog', 'fireflies'];
export const WEATHER_NAMES = { clear: '맑음', fog: '바다 안개', fireflies: '반딧불이' };
export function pickWeather(last, rnd = Math.random) {
  const options = WEATHERS.filter((w) => w !== last);
  return options[Math.floor(rnd() * options.length)];
}

// 테스트·확인용: ?t=18:30 이면 오늘 그 시각(서울)
export function seoulDate(hhmm, base = new Date()) {
  const m = /^(\d{1,2}):?(\d{2})$/.exec(hhmm ?? '');
  if (!m) return base;
  const kst = new Date(base.getTime() + 9 * 3600000);
  return new Date(Date.UTC(kst.getUTCFullYear(), kst.getUTCMonth(), kst.getUTCDate(), +m[1] - 9, +m[2]));
}
