// 소리 파일 없이 Web Audio로 만든 소리. 기본은 꺼짐, 켤 때 처음 만든다(브라우저 자동재생 규칙).
export function createAudio() {
  let ctx = null, master = null, analyser = null, waveGain = null, on = false;
  const level = new Uint8Array(64);

  function init() {
    if (ctx) return;
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);
    analyser = ctx.createAnalyser();
    analyser.fftSize = 128;

    // 파도: 갈색 잡음 → 저역 필터 → 천천히 오르내리는 음량
    const len = ctx.sampleRate * 4;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
      d[i] = last * 3.2;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 520;
    waveGain = ctx.createGain();
    waveGain.gain.value = 0.35;
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = 0.12;
    lfoGain.gain.value = 0.25;
    lfo.connect(lfoGain).connect(waveGain.gain);
    src.connect(lp).connect(waveGain);
    waveGain.connect(analyser);
    waveGain.connect(master);
    src.start();
    lfo.start();
  }

  function env(node, t, a, peak, dur) {
    node.gain.setValueAtTime(0.0001, t);
    node.gain.exponentialRampToValueAtTime(peak, t + a);
    node.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  }
  function tone(freq, dur, type = 'sine', peak = 0.2, delay = 0) {
    if (!on) return;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    env(g, t, 0.01, peak, dur);
    o.connect(g).connect(master);
    o.start(t);
    o.stop(t + dur + 0.05);
    return o;
  }
  function noise(dur, freq, peak = 0.2) {
    if (!on) return;
    const t = ctx.currentTime;
    const b = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * dur), ctx.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = b;
    f.type = 'bandpass';
    f.frequency.value = freq;
    env(g, t, 0.005, peak, dur);
    s.connect(f).connect(g).connect(master);
    s.start(t);
  }

  return {
    get on() { return on; },
    setOn(v) {
      on = v;
      if (v) {
        init();
        ctx.resume();
        master.gain.setTargetAtTime(0.9, ctx.currentTime, 0.3);
      } else if (ctx) {
        master.gain.setTargetAtTime(0, ctx.currentTime, 0.1);
      }
    },
    step() { noise(0.07, 900 + Math.random() * 400, 0.08); },
    letter() { noise(0.18, 2400, 0.12); tone(880, 0.12, 'triangle', 0.08, 0.05); },
    stamp() { tone(90, 0.25, 'sine', 0.5); noise(0.12, 300, 0.3); },
    chime() { [784, 988, 1175].forEach((f, i) => tone(f, 0.5, 'sine', 0.12, i * 0.12)); },
    paper() { noise(0.12, 3200, 0.06); },
    // 소리 반응: 파도 소리 크기(0~1)
    level() {
      if (!on || !analyser) return 0;
      analyser.getByteTimeDomainData(level);
      let sum = 0;
      for (const v of level) sum += Math.abs(v - 128);
      return Math.min(1, sum / level.length / 18);
    },
  };
}
