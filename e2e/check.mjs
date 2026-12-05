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
  async quest() {
    const { browser, page, errors } = await open(base + '?webgl&weather=fireflies');
    await waitReady(page);
    await enter(page);
    await sleep(3800);
    await shot(page, 'idle-hint');
    await hold(page, 'w', 600);
    let q = await page.evaluate(() => window.__game.quest());
    ok('첫 발자국 업적', q.achievements.includes('firstStep'));
    // 소파에게 편지 받기
    await page.evaluate(() => window.__game.teleport(2.6, 27.4));
    await sleep(800);
    ok('소파 가까이', (await game(page)).nearest === 'npc');
    await page.keyboard.press('e');
    await sleep(400);
    await shot(page, 'talk');
    for (let i = 0; i < 3; i++) { await page.keyboard.press('e'); await sleep(250); }
    q = await page.evaluate(() => window.__game.quest());
    ok('편지 받음', q.hasLetters && q.achievements.includes('gotLetters'));
    await page.evaluate(() => window.__game.teleport(19.9, -5.6));
    await sleep(900);
    await shot(page, 'marker');
    // 네 곳 배달
    const stops = [[[-17.6, -11.2], 'lighthouse'], [[19.9, -5.6], 'cabins'], [[-16.4, 7.5], 'board'], [[3.4, 36], 'mailbox']];
    for (const [[x, z], letter] of stops) {
      await page.evaluate(([x, z]) => window.__game.teleport(x, z), [x, z]);
      await sleep(700);
      const label = await page.evaluate(() => document.querySelector('.label.show')?.textContent || '');
      ok(`${letter} 이름표에 배달 표시`, label.startsWith('✉'), label);
      await page.keyboard.press('e');
      await sleep(1300);
      q = await page.evaluate(() => window.__game.quest());
      ok(`${letter} 배달됨 + 패널`, q.delivered.includes(letter) && (await page.evaluate(() => !document.getElementById('panel').hidden)));
      if (letter === 'cabins') await shot(page, 'delivered');
      await page.keyboard.press('Escape');
      await sleep(300);
    }
    ok('첫 배달 업적', q.achievements.includes('firstDelivery'));
    // 우체국으로 돌아가 엔딩
    await page.evaluate(() => window.__game.teleport(2.6, 27.4));
    await sleep(700);
    await page.keyboard.press('e');
    for (let i = 0; i < 2; i++) { await sleep(300); await page.keyboard.press('e'); }
    await sleep(600);
    const title = await page.evaluate(() => document.getElementById('panel-title').textContent);
    ok('엔딩 엽서', title.includes('배달 끝'), title);
    await shot(page, 'ending');
    await page.keyboard.press('Escape');
    q = await page.evaluate(() => window.__game.quest());
    ok('배달 끝 업적', q.ended && q.achievements.includes('allDelivered'));
    // 공중전화
    await page.evaluate(() => window.__game.interact('payphone'));
    await sleep(300);
    // 끝나지 않는 잔교: 동쪽으로 달리기
    await page.evaluate(() => { window.__game.teleport(36, 10); window.__game.setYaw(-Math.PI / 2); });
    await sleep(600);
    await page.keyboard.down('Shift');
    await hold(page, 'w', 9000);
    await page.keyboard.up('Shift');
    const g = await game(page);
    q = await page.evaluate(() => window.__game.quest());
    ok('잔교를 계속 걸어도 잔교 위', g.player.x < 64 && g.player.x > 35 && Math.abs(g.player.z - 10) < 1.6, `x=${g.player.x.toFixed(1)} z=${g.player.z.toFixed(1)}`);
    ok('공중전화·잔교 업적', q.achievements.includes('payphone') && q.achievements.includes('endlessPier'), q.achievements.join(','));
    // 다시 방문: 답장
    const before = q.visits;
    await page.reload();
    await waitReady(page);
    await enter(page);
    q = await page.evaluate(() => window.__game.quest());
    ok('다시 오면 방문 횟수 +1', q.visits === before + 1, `${before} → ${q.visits}`);
    await page.evaluate(() => window.__game.teleport(3.4, 36));
    await sleep(700);
    await page.keyboard.press('e');
    await sleep(500);
    const body = await page.evaluate(() => document.getElementById('panel-body').textContent);
    ok('우체통에 답장', body.includes('답장'), body.slice(0, 60));
    await shot(page, 'reply');
    ok('오류 없음', errors.length === 0, errors.join(' | '));
    await browser.close();
  },
  async access() {
    // 1) 스크립트 없이도 읽히는 HTML
    const html = await (await fetch(base)).text();
    ok('HTML에 일반 페이지 내용이 미리 들어 있음', html.includes('대표 프로젝트') && html.includes('github.com/SOPA5') && !html.includes('<!--PLAIN-->'));
    // 2) 입장 화면 → 일반 페이지 → 3D로 돌아가기
    let { browser, page, errors } = await open(base + '?webgl');
    await waitReady(page);
    await page.click('#entry [data-action="plain"]');
    await sleep(300);
    let s = await page.evaluate(() => ({ mode: window.__game.mode, plainVisible: getComputedStyle(document.getElementById('plain')).width !== '1px', canvas: getComputedStyle(document.getElementById('scene')).display, links: document.querySelectorAll('#plain a[href^="http"]').length }));
    ok('일반 페이지로 전환', s.mode === 'plain' && s.plainVisible && s.canvas === 'none', JSON.stringify(s));
    ok('일반 페이지에 실제 링크', s.links >= 2, `${s.links}개`);
    await shot(page, 'plain');
    await page.click('#back-3d');
    await sleep(300);
    ok('3D로 돌아오기', (await page.evaluate(() => window.__game.mode)) === '3d');
    // 3) 품질 3단계 + 소리 켜기
    await enter(page);
    const qs = [];
    for (let i = 0; i < 3; i++) { await page.click('#btn-quality'); await sleep(500); qs.push(await page.evaluate(() => window.__game.quality)); }
    ok('품질 3단계 순환', new Set(qs).size === 3, qs.join('→'));
    await page.evaluate(() => window.__game.teleport(0, 12));
    if (qs.includes('high')) { while ((await page.evaluate(() => window.__game.quality)) !== 'high') await page.click('#btn-quality'); }
    await sleep(800);
    await shot(page, 'quality-high');
    await page.click('#btn-sound');
    await sleep(300);
    ok('소리 켜기 버튼', (await page.getAttribute('#btn-sound', 'aria-pressed')) === 'true');
    ok('오류 없음(데스크톱)', errors.length === 0, errors.join(' | '));
    await browser.close();

    // 4) ?plain 은 3D를 아예 불러오지 않음
    ({ browser, page, errors } = await open(base + '?plain'));
    await sleep(800);
    s = await page.evaluate(() => ({ mode: window.__game.mode, backend: window.__game.backend }));
    ok('?plain 은 3D 없이 글만', s.mode === 'plain' && !s.backend, JSON.stringify(s));
    await browser.close();

    // 5) 움직임 줄이기
    ({ browser, page, errors } = await open(base + '?webgl', { ctx: { reducedMotion: 'reduce' } }));
    await waitReady(page);
    await enter(page);
    await page.evaluate(() => window.__game.teleport(3.4, 36));
    await sleep(500);
    await page.keyboard.press('e');
    await sleep(300);
    s = await page.evaluate(() => ({ reduced: document.body.classList.contains('reduced'), filter: getComputedStyle(document.getElementById('panel')).filter }));
    ok('움직임 줄이기: 흔들림 효과 끔', s.reduced && s.filter === 'none', JSON.stringify(s));
    ok('오류 없음(움직임 줄이기)', errors.length === 0, errors.join(' | '));
    await browser.close();
  },
  async mobile() {
    const { browser, page, errors } = await open(base + '?webgl', { mobile: true });
    await waitReady(page);
    await shot(page, 'entry');
    await page.tap('#enter-quiet');
    await sleep(600);
    const vis = await page.evaluate(() => ({ touch: !document.getElementById('touch').hidden, stick: document.getElementById('stick').getBoundingClientRect().width }));
    ok('휴대폰: 조이스틱 보임', vis.touch && vis.stick > 80, JSON.stringify(vis));
    await sleep(3500);
    await shot(page, 'start');
    // 조이스틱을 위로 끌어 걷기
    const g0 = await game(page);
    const r = await page.evaluate(() => { const b = document.getElementById('stick').getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; });
    const cdp = await page.context().newCDPSession(page);
    const touchAt = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
    await touchAt('touchStart', r.x, r.y);
    for (let i = 1; i <= 6; i++) { await touchAt('touchMove', r.x, r.y - i * 8); await sleep(30); }
    await sleep(1500);
    await touchAt('touchEnd');
    const g1 = await game(page);
    ok('휴대폰: 조이스틱으로 걷기', g1.player.z < g0.player.z - 2, `${g0.player.z.toFixed(1)} → ${g1.player.z.toFixed(1)}`);
    // 소파 앞에서 "말 걸기" 버튼
    await page.evaluate(() => window.__game.teleport(2.6, 27.4));
    await sleep(800);
    const act = await page.evaluate(() => ({ hidden: document.getElementById('act').hidden, text: document.getElementById('act').textContent }));
    ok('휴대폰: 말 걸기 버튼', !act.hidden && act.text === '말 걸기', JSON.stringify(act));
    await page.tap('#act');
    await sleep(400);
    ok('휴대폰: 대화 상자 열림', await page.evaluate(() => !document.getElementById('talk').hidden));
    await shot(page, 'talk');
    for (let i = 0; i < 3; i++) { await page.tap('#talk-next'); await sleep(250); }
    await page.evaluate(() => window.__game.teleport(19.9, -5.6));
    await sleep(800);
    await page.tap('#act');
    await sleep(1300);
    ok('휴대폰: 배달 버튼으로 배달', (await page.evaluate(() => window.__game.quest().delivered)).includes('cabins'));
    await shot(page, 'panel');
    await page.tap('#panel [data-close]');
    await page.setViewportSize({ width: 844, height: 390 });
    await sleep(800);
    await shot(page, 'landscape');
    ok('오류 없음(휴대폰)', errors.length === 0, errors.join(' | '));
    await browser.close();
  },
};

await scenarios[scenario]();
for (const r of results) console.log(`${r.pass ? 'PASS' : 'FAIL'}  ${r.name}${r.info ? `  (${r.info})` : ''}`);
process.exit(results.every((r) => r.pass) ? 0 : 1);
