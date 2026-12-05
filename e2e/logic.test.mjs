// 퀘스트·달·날씨 규칙 자체 검사: node e2e/logic.test.mjs
import assert from 'node:assert/strict';
import { createQuest, LETTERS } from '../src/quest.js';

const mem = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };

// 첫 방문: 답장 없음, 편지 받기 전엔 배달 불가
const s = mem();
let q = createQuest(s);
assert.deepEqual(q.visit(), { visits: 1, isReturn: false, replyPending: false });
assert.equal(q.canDeliver('board'), false);
assert.equal(q.finishNight(), false);
assert.equal(q.takeLetters(), true);
assert.equal(q.takeLetters(), false);
// 같은 곳 두 번 배달 불가, 마지막에 all
assert.deepEqual(q.deliver('board'), { first: true, all: false, count: 1 });
assert.equal(q.deliver('board'), null);
assert.equal(q.deliver('nowhere'), null);
for (const l of LETTERS) q.deliver(l); // board는 이미 배달됨 → null, 나머지 셋 배달
assert.equal(q.allDelivered, true);
assert.equal(q.finishNight(), true);
assert.equal(q.finishNight(), false);
// 업적은 한 번만
assert.equal(q.unlock('firstStep'), true);
assert.equal(q.unlock('firstStep'), false);
assert.equal(q.unlock('bogus'), false);
assert.equal(q.unlockedCount, 1);

// 다시 방문: 답장이 기다리고, 지난번과 다른 답장
q = createQuest(s);
assert.deepEqual(q.visit(), { visits: 2, isReturn: true, replyPending: true });
const replies = ['a', 'b', 'c'];
const r1 = q.takeReply(replies, () => 0);
assert.equal(r1, 'a');
assert.equal(q.takeReply(replies, () => 0), null, '한 번 꺼내면 끝');
q = createQuest(s);
q.visit();
assert.equal(q.takeReply(replies, () => 0), 'b', '지난번(a)과 다른 답장');
assert.equal(q.unlockedCount, 1, '업적은 방문을 넘어 유지');

// 저장 불가 환경에서도 동작
const broken = { getItem() { throw new Error('x'); }, setItem() { throw new Error('x'); } };
q = createQuest(broken);
assert.equal(q.visit().visits, 1);

// 달 모양: 알려진 보름(2026-01-03 10:03 UTC)과 삭(2026-01-18 19:52 UTC)
const { moonPhase, moonIllumination, pickWeather, WEATHERS } = await import('../src/sky-math.js');
assert.ok(moonIllumination(moonPhase(new Date(Date.UTC(2026, 0, 3, 10, 3)))) > 0.97, '보름');
assert.ok(moonIllumination(moonPhase(new Date(Date.UTC(2026, 0, 18, 19, 52)))) < 0.03, '삭');
// 날씨는 직전과 겹치지 않음
for (const last of WEATHERS) for (let i = 0; i < 20; i++) assert.notEqual(pickWeather(last), last);

console.log('logic tests: all passed');
