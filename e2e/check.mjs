// 실제 브라우저로 섬을 열어 보고 상태·오류·캡처를 남기는 확인 스크립트.
// 사용: node e2e/check.mjs <시나리오> [주소]   (playwright 전역 설치 필요: NODE_PATH=$(npm root -g))
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const require = createRequire(import.meta.url);
let pw;
try { pw = require('playwright'); } catch {
  pw = require(path.join(execSync('npm root -g').toString().trim(), 'playwright'));
}

const scenario = process.argv[2] || 'boot';
const base = process.argv[3] || 'http://localhost:5199/';
const outDir = path.join(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1')), 'shots');
fs.mkdirSync(outDir, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const ok = (name, cond, info = '') => { results.push({ name, pass: !!cond, info }); };

async function open(url, opts = {}) {
  const browser = await pw.chromium.launch({ channel: 'chrome', args: process.env.SLOW ? ['--use-angle=swiftshader'] : ['--enable-unsafe-webgpu', '--use-angle=d3d11', '--enable-gpu'] });
  const ctx = await browser.newContext(opts.mobile ? { ...pw.devices['iPhone 13'] } : { viewport: { width: 1280, height: 760 }, ...(opts.ctx || {}) });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(url, { waitUntil: 'load' });
  return { browser, page, errors };
}
const game = (page) => page.evaluate(() => JSON.parse(JSON.stringify(window.__game || {})));
const waitReady = (page) => page.waitForFunction(() => window.__game?.ready, null, { timeout: 60000 });
const shot = (page, name) => page.screenshot({ path: path.join(outDir, `${scenario}-${name}.png`) });
async function hold(page, key, ms) { await page.keyboard.down(key); await sleep(ms); await page.keyboard.up(key); }
async function enter(page) { await page.click('#enter-quiet'); await sleep(600); }

const scenarios = {
  async boot() {
    for (const q of ['', '?webgl']) {
      const { browser, page, errors } = await open(base + q);
      await waitReady(page);
      await sleep(1500);
      const g = await game(page);
      ok(`boot${q} 렌더러`, g.backend, g.backend);
      ok(`boot${q} 오류 없음`, errors.length === 0, errors.join(' | '));
      await shot(page, q ? 'webgl' : 'default');
      await browser.close();
    }
  },
  async walk() {
    const { browser, page, errors } = await open(base + '?webgl');
    await waitReady(page);
    await enter(page);
    const g0 = await game(page);
    await hold(page, 'w', 1500);
    const g1 = await game(page);
    console.log('fps', g1.fps?.toFixed(1));
    ok('앞으로 걷기(북쪽, z 감소)', g1.player.z < g0.player.z - 2, `${g0.player.z.toFixed(2)} → ${g1.player.z.toFixed(2)}`);
    ok('땅 위에 서 있음', Math.abs(g1.player.y) < 1.2, g1.player.y.toFixed(2));
    await shot(page, 'walk');
    // 우체국 벽으로 계속 걸어도 통과하지 않아야 함
    await hold(page, 'w', 6000);
    const g2 = await game(page);
    ok('우체국 벽에서 막힘', g2.player.z > 24, g2.player.z.toFixed(2));
    // 서쪽 바다 쪽으로 오래 걸어도 섬 밖으로 못 나감
    await page.evaluate(() => window.__game.teleport(0, -4));
    await hold(page, 'a', 9000);
    const g3 = await game(page);
    const r = Math.hypot(g3.player.x, g3.player.z);
    ok('섬 가장자리에서 막힘', r < 40, `r=${r.toFixed(2)}`);
    await shot(page, 'edge');
    ok('오류 없음', errors.length === 0, errors.join(' | '));
    await browser.close();
  },
  async places() {
    const { browser, page, errors } = await open(base + '?webgl');
    await waitReady(page);
    await enter(page);
    await shot(page, 'start');
    // [이동할 곳, 기대하는 가까운 물건, 패널 제목에 들어갈 글, 링크 수 최소]
    const stops = [
      [[-17.6, -11.2], 'lighthouse', '소파', 0],
      [[15.2, 6.6], 'cabin0', '한양 1800', 0],
      [[19.9, -5.6], 'cabin1', '3D 월드', 1],
      [[13.6, -14.5], 'cabin2', '몽 팀', 0],
      [[-16.4, 7.5], 'board', '강의와 글', 1],
      [[3.4, 36], 'mailbox', '연락처', 1],
      [[0, 8.6], 'sign', '이정표', 0],
    ];
    for (const [[x, z], id, title, minLinks] of stops) {
      await page.evaluate(([x, z]) => window.__game.teleport(x, z), [x, z]);
      await sleep(700);
      const g = await game(page);
      ok(`${id} 가까이 가면 이름표`, g.nearest === id, `nearest=${g.nearest}`);
      await page.keyboard.press('e');
      await sleep(400);
      const panel = await page.evaluate(() => ({
        open: !document.getElementById('panel').hidden,
        title: document.getElementById('panel-title').textContent,
        links: document.querySelectorAll('#panel-body a[href^="http"], #panel-body a[href^="mailto"]').length,
      }));
      ok(`${id} E로 패널 열림`, panel.open && panel.title.includes(title), panel.title);
      ok(`${id} 실제 링크 ${minLinks}개 이상`, panel.links >= minLinks, `${panel.links}개`);
      if (id === 'cabin1' || id === 'lighthouse') await shot(page, `panel-${id}`);
      await page.keyboard.press('Escape');
      await sleep(300);
      ok(`${id} Esc로 닫힘`, await page.evaluate(() => document.getElementById('panel').hidden));
    }
    await page.evaluate(() => window.__game.teleport(19.9, -5.6));
    await sleep(1500);
    await shot(page, 'label');
    ok('오류 없음', errors.length === 0, errors.join(' | '));
    await browser.close();
  },
};

await scenarios[scenario]();
for (const r of results) console.log(`${r.pass ? 'PASS' : 'FAIL'}  ${r.name}${r.info ? `  (${r.info})` : ''}`);
process.exit(results.every((r) => r.pass) ? 0 : 1);
