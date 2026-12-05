// 시간·자리별 화면 찍기(눈으로 확인용): node e2e/look.mjs [base]
// 결과: e2e/shots/look-*.png
import { createRequire } from 'node:module';
import path from 'node:path';
import { execSync } from 'node:child_process';
const require = createRequire(import.meta.url);
const pw = require(path.join(execSync('npm root -g').toString().trim(), 'playwright'));

const base = process.argv[2] || 'http://localhost:5199/';
const only = process.argv[3];
const views = [
  // [이름, 쿼리, x, z, yaw, pitch]
  ['dock-day', 't=14:00&q=high', 0, 47, 0],
  ['dock-sunset', 't=17:10&q=high', 0, 47, 0],
  ['dock-dusk', 't=17:35&q=high', 0, 47, 0],
  ['dock-night','t=02:00&q=high', 0, 47, 0],
  ['post-day', 't=11:00&q=high', 1, 31, 0.2],
  ['lighthouse-day', 't=15:00&q=high', -14, -6, 0.8],
  ['cabins-day', 't=10:00&q=high', 8, 4, -1.3],
  ['plaza-night', 't=21:00&q=high', 0, 13, 0],
  ['plaza-day', 't=12:00&q=high', 2, 12, 0.3],
  ['board-day', 't=13:00&q=mid', -13, 10, 1.2],
];
const browser = await pw.chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-webgpu', '--use-angle=d3d11', '--enable-gpu'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
for (const [name, q, x, z, yaw] of views) {
  if (only && !name.includes(only)) continue;
  await page.goto(`${base}?${q}&weather=clear`);
  await page.waitForFunction(() => window.__game?.ready, null, { timeout: 60000 });
  await page.click('#enter-quiet');
  await page.evaluate(([x, z, yaw]) => { window.__game.teleport(x, z); window.__game.setYaw(yaw); }, [x, z, yaw]);
  await page.waitForFunction(() => window.__game.extraLoaded, null, { timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `e2e/shots/look-${name}.png` });
  console.log(name, await page.evaluate(() => JSON.stringify({ sun: window.__game.sunAlt, night: window.__game.night, fps: Math.round(window.__game.fps) })));
}
console.log(errors.length ? `ERRORS:\n${[...new Set(errors)].join('\n')}` : '오류 없음');
await browser.close();
