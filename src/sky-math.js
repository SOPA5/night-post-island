// 달 모양·날씨 계산(그리기와 분리해서 테스트할 수 있게)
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

export const WEATHERS = ['clear', 'fog', 'fireflies'];
export const WEATHER_NAMES = { clear: '별 많은 맑은 밤', fog: '안개 낀 밤', fireflies: '반딧불이 뜬 밤' };
export function pickWeather(last, rnd = Math.random) {
  const options = WEATHERS.filter((w) => w !== last);
  return options[Math.floor(rnd() * options.length)];
}
