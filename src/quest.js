// 편지 배달 퀘스트와 업적. 진행은 이 기기의 localStorage에만 저장한다.
export const LETTERS = ['lighthouse', 'cabins', 'board', 'mailbox'];
export const ACHIEVEMENTS = {
  firstStep: '첫 발자국',
  gotLetters: '편지 받기',
  firstDelivery: '첫 배달',
  allDelivered: '오늘 배달 끝',
  payphone: '공중전화 걸어 보기',
  endlessPier: '끝나지 않는 잔교',
};
const KEY = 'night-post-island:v1';

const memoryStorage = () => {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) };
};

export function createQuest(storage) {
  let store = storage;
  try {
    store ??= globalThis.localStorage;
    store.setItem(`${KEY}:t`, '1');
  } catch {
    store = memoryStorage(); // 사생활 보호 모드 등 저장 불가
  }
  let saved = { visits: 0, ended: false, lastWeather: null, lastReply: -1, replyPending: false, achievements: {}, sound: false };
  try { Object.assign(saved, JSON.parse(store.getItem(KEY) || '{}')); } catch { /* 깨진 값은 무시 */ }
  const save = () => { try { store.setItem(KEY, JSON.stringify(saved)); } catch { /* 저장 실패는 무시 */ } };

  const night = { hasLetters: false, delivered: new Set(), endedTonight: false };

  return {
    get saved() { return saved; },
    get night() { return night; },
    // 방문 시작: 엔딩을 본 사람이 다시 오면 답장이 기다린다
    visit() {
      if (saved.ended && saved.visits > 0) saved.replyPending = true;
      saved.visits += 1;
      save();
      return { visits: saved.visits, isReturn: saved.visits > 1, replyPending: saved.replyPending };
    },
    setWeather(w) { saved.lastWeather = w; save(); },
    setSound(on) { saved.sound = !!on; save(); },
    takeLetters() {
      if (night.hasLetters || night.endedTonight) return false;
      night.hasLetters = true;
      return true;
    },
    canDeliver(letter) { return night.hasLetters && LETTERS.includes(letter) && !night.delivered.has(letter); },
    deliver(letter) {
      if (!this.canDeliver(letter)) return null;
      night.delivered.add(letter);
      return { first: night.delivered.size === 1, all: night.delivered.size === LETTERS.length, count: night.delivered.size };
    },
    get allDelivered() { return night.delivered.size === LETTERS.length; },
    finishNight() {
      if (!this.allDelivered || night.endedTonight) return false;
      night.endedTonight = true;
      saved.ended = true;
      save();
      return true;
    },
    unlock(id) {
      if (!ACHIEVEMENTS[id] || saved.achievements[id]) return false;
      saved.achievements[id] = Date.now();
      save();
      return true;
    },
    get unlockedCount() { return Object.keys(saved.achievements).filter((k) => ACHIEVEMENTS[k]).length; },
    // 지난번과 다른 답장 하나를 꺼낸다(꺼내면 기다리던 답장은 사라짐)
    takeReply(replies, rnd = Math.random) {
      if (!saved.replyPending || !replies.length) return null;
      let i = Math.floor(rnd() * replies.length);
      if (replies.length > 1 && i === saved.lastReply) i = (i + 1) % replies.length;
      saved.lastReply = i;
      saved.replyPending = false;
      save();
      return replies[i];
    },
  };
}
