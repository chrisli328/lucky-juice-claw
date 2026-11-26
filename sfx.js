// Lucky Juice Claw sound and buzz. Every sound is made in the browser with Web Audio (no sound files).
// Round 9: every tap, upgrade, buy, grab and coin gets a sound.
// Pitches come from one major pentatonic scale, so rising runs (coins in a row, combo, levels) always sound in key.
// Silent with ?manual=1 (screen checks and the video recorder drive time by hand).
(() => {
  'use strict';
  const MANUAL = new URLSearchParams(location.search).get('manual') === '1';
  const KEY = 'lucky-juice-claw-sound';
  let on = localStorage.getItem(KEY) !== 'off';
  let ac = null, out = null, noiseBuf = null;
  const lastAt = {};
  const PENTA = [0, 2, 4, 7, 9];
  const note = (i) => 523.25 * Math.pow(2, (12 * Math.floor(i / 5) + PENTA[((i % 5) + 5) % 5]) / 12); // i 0 = C5

  function audio() {
    if (ac || MANUAL) return ac;
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
    ac = new AC();
    const comp = ac.createDynamicsCompressor(); comp.threshold.value = -16; comp.knee.value = 12; comp.ratio.value = 4;
    out = ac.createGain(); out.gain.value = 0.6; out.connect(comp); comp.connect(ac.destination);
    return ac;
  }
  // the first touch unlocks sound (phones only allow it after a tap)
  addEventListener('pointerdown', () => { const a = audio(); if (a && a.state === 'suspended') a.resume(); }, { capture: true });

  function tone(f, dur, o = {}) {
    const t = ac.currentTime + (o.at || 0), osc = ac.createOscillator(), g = ac.createGain();
    osc.type = o.type || 'sine'; osc.frequency.setValueAtTime(f, t);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + dur * (o.glide || 1));
    const v = o.vol == null ? 0.25 : o.vol;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + (o.attack || 0.004));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g); g.connect(out); osc.start(t); osc.stop(t + dur + 0.03);
  }
  function noise(dur, o = {}) {
    const t = ac.currentTime + (o.at || 0);
    if (!noiseBuf) { noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const s = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = noiseBuf; fl.type = o.filter || 'bandpass'; fl.Q.value = o.q || 1;
    fl.frequency.setValueAtTime(o.f || 2000, t); if (o.f2) fl.frequency.exponentialRampToValueAtTime(o.f2, t + dur);
    const v = o.vol == null ? 0.15 : o.vol;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + (o.attack || 0.003)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(fl); fl.connect(g); g.connect(out); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.03);
  }
  const sparkle = (n, at, base, vol) => { for (let k = 0; k < n; k++) tone(note(base + k * 2 + (k % 2)) * 2, 0.16, { at: at + k * 0.045, vol: vol || 0.05, type: 'sine' }); };

  let coinRun = 0, coinT = 0, popRun = 0, popT = 0;
  const S = {
    tap() { tone(620, 0.07, { to: 1050, vol: 0.16 }); noise(0.025, { f: 3500, q: 0.7, vol: 0.04 }); },
    deny() { tone(260, 0.09, { type: 'triangle', to: 190, vol: 0.2 }); tone(210, 0.13, { type: 'triangle', to: 150, at: 0.1, vol: 0.2 }); },
    open() { noise(0.13, { f: 500, f2: 2600, q: 0.8, vol: 0.06 }); tone(480, 0.1, { to: 760, vol: 0.06 }); },
    close() { noise(0.1, { f: 2200, f2: 600, q: 0.8, vol: 0.05 }); },
    toggle(isOn) { tone(isOn ? 660 : 990, 0.08, { to: isOn ? 990 : 660, vol: 0.14, type: 'triangle' }); tone(isOn ? 1320 : 495, 0.1, { at: 0.07, vol: 0.1, type: 'triangle' }); },
    coin(big) { // rising run while coins keep landing
      const now = ac.currentTime; coinRun = now - coinT < 0.6 ? Math.min(coinRun + 1, 9) : 0; coinT = now;
      const f = note(4 + coinRun) * 2;
      tone(f, 0.07, { type: 'square', vol: big ? 0.045 : 0.03 }); tone(f * 1.335, 0.16, { at: 0.05, type: 'square', vol: big ? 0.04 : 0.025 });
      tone(f * 1.335, 0.22, { at: 0.05, vol: big ? 0.08 : 0.05 });
    },
    spend() { noise(0.05, { f: 5000, q: 1.5, vol: 0.08 }); tone(1568, 0.08, { type: 'triangle', vol: 0.1 }); tone(2093, 0.2, { at: 0.06, type: 'triangle', vol: 0.12 }); },
    upgrade(lv) { // three notes up, higher with each level, then a sparkle
      const b = 2 + ((lv || 1) % 7);
      [0, 1, 2].forEach((k) => { tone(note(b + k * 2), 0.14, { at: k * 0.06, type: 'triangle', vol: 0.16 }); tone(note(b + k * 2) * 2, 0.12, { at: k * 0.06, vol: 0.05 }); });
      tone(note(b + 6), 0.35, { at: 0.18, type: 'triangle', vol: 0.14 }); sparkle(3, 0.22, b + 5);
    },
    multiUp(n) { for (let k = 0; k < Math.min(n, 8); k++) tone(note(3 + k), 0.12, { at: k * 0.055, type: 'triangle', vol: 0.15 }); tone(note(3 + Math.min(n, 8) + 2), 0.4, { at: Math.min(n, 8) * 0.055, type: 'triangle', vol: 0.15 }); sparkle(4, Math.min(n, 8) * 0.055 + 0.05, 10); },
    shing() { noise(0.28, { filter: 'highpass', f: 2500, f2: 7000, vol: 0.09 }); tone(1800, 0.3, { to: 2600, vol: 0.05, type: 'sine' }); },
    mech() { tone(150, 0.08, { type: 'square', to: 110, vol: 0.07 }); noise(0.06, { f: 1800, q: 3, vol: 0.12 }); tone(220, 0.08, { at: 0.09, type: 'square', to: 160, vol: 0.06 }); noise(0.06, { at: 0.09, f: 2400, q: 3, vol: 0.1 }); },
    levelUp() {
      [0, 2, 4, 5].forEach((k, j) => { tone(note(k + 5), 0.16, { at: j * 0.085, type: 'square', vol: 0.05 }); tone(note(k + 5), 0.18, { at: j * 0.085, type: 'triangle', vol: 0.14 }); });
      [10, 12, 14].forEach((k) => tone(note(k), 0.9, { at: 0.34, type: 'triangle', vol: 0.09, attack: 0.02 }));
      noise(0.9, { at: 0.34, filter: 'highpass', f: 6000, vol: 0.04, attack: 0.05 }); sparkle(6, 0.4, 12, 0.04);
    },
    plant() { tone(190, 0.2, { to: 70, vol: 0.32 }); noise(0.12, { filter: 'lowpass', f: 900, vol: 0.12 }); tone(note(9), 0.16, { at: 0.08, vol: 0.07, type: 'triangle' }); },
    unlock() { tone(320, 0.05, { type: 'square', vol: 0.07 }); noise(0.04, { f: 3000, q: 4, vol: 0.1 }); tone(520, 0.06, { at: 0.06, type: 'square', vol: 0.06 }); },
    pick() { tone(400, 0.14, { to: 1100, vol: 0.14 }); noise(0.16, { f: 900, f2: 3200, vol: 0.05 }); },
    whoosh() { noise(0.25, { f: 700, f2: 3200, q: 0.7, vol: 0.05 }); },
    drop() { tone(900, 0.12, { to: 420, vol: 0.07, type: 'triangle' }); }, // claw starts down
    clank() { noise(0.07, { f: 2600, q: 3, vol: 0.16 }); tone(190, 0.08, { type: 'square', to: 120, vol: 0.07 }); },
    catchN(n) { for (let k = 0; k < Math.min(n, 6); k++) tone(note(5 + k), 0.09, { at: k * 0.06, to: note(5 + k) * 1.4, vol: 0.14 }); },
    miss() { tone(440, 0.28, { type: 'triangle', to: 190, vol: 0.14 }); },
    slip() { tone(700, 0.18, { to: 300, vol: 0.08, type: 'triangle' }); },
    juice() { noise(0.09, { filter: 'lowpass', f: 1400, f2: 300, vol: 0.09 }); tone(260, 0.07, { to: 420, vol: 0.05 }); },
    chop() { const now = ac.currentTime; popRun = now - popT < 1.2 ? popRun + 1 : 0; popT = now; tone(note(popRun % 5) * 0.5, 0.06, { vol: 0.045, to: note(popRun % 5) * 0.75 }); },
    seed(rar) { const n = 2 + (rar || 0); for (let k = 0; k < n; k++) tone(note(4 + k * 2), 0.14, { at: k * 0.07, type: 'triangle', vol: 0.12 }); if (rar >= 2) sparkle(rar + 2, n * 0.07, 12, 0.05); },
    bagIn() { tone(note(7), 0.08, { vol: 0.1, to: note(9) }); },
    ticket() { tone(note(9) * 2, 0.06, { vol: 0.035 }); },
    combo(n) { tone(note(4 + n), 0.1, { type: 'square', vol: 0.04 }); tone(note(4 + n) * 1.5, 0.18, { at: 0.06, type: 'triangle', vol: 0.1 }); },
    gold() { S.levelUp(); },
  };
  // a minimum gap per sound, so a busy screen does not turn into noise
  const GAP = { deny: 0.15, open: 0.08, chop: 0.07, coin: 0.045, juice: 0.06, tap: 0.03, ticket: 0.2, bagIn: 0.05, slip: 0.08 };

  window.SFX = {
    play(name, arg) {
      if (!on || !audio() || ac.state !== 'running' || !S[name]) return;
      const now = ac.currentTime;
      if (GAP[name] && lastAt[name] != null && now - lastAt[name] < GAP[name]) return;
      lastAt[name] = now;
      try { S[name](arg); } catch (e) { /* a sound never breaks the game */ }
    },
    buzz(ms) { if (on && !MANUAL && navigator.vibrate) try { navigator.vibrate(ms); } catch (e) { /* not on this phone */ } },
    get on() { return on; },
    set on(v) { on = !!v; localStorage.setItem(KEY, on ? 'on' : 'off'); },
  };
})();
