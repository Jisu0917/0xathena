// 배경 음악: 음원 파일 없이 브라우저에서 직접 소리를 합성한다(Web Audio).
// 한 곡을 두 가지 편성으로 연주한다. 조성(D 도리아), 빠르기, 화성 진행은 같고 악기만 다르다.
//   낮(밝은 테마)   → 리라를 뜯는 소리, 낮게 깔리는 지속음, 틀북
//   밤(어두운 테마) → 신시사이저 패드, 메아리치는 아르페지오, 낮은 베이스
// 소리는 버튼을 눌렀을 때만 나고, 테마를 바꾸면 편성이 자연스럽게 넘어간다.
(() => {
  const root = document.documentElement;
  const button = document.getElementById("musicToggle");

  const BPM = 72, STEP = 60 / BPM / 2;                 // 8분음표 한 칸의 길이(초)
  const midi = n => 440 * Math.pow(2, (n - 69) / 12);
  // 여덟 마디 진행: Dm · Dm · C · G · Dm · F · C · Am   (각 화음의 구성음을 MIDI 번호로)
  const CHORDS = [[50, 53, 57], [50, 53, 57], [48, 52, 55], [43, 47, 50], [50, 53, 57], [53, 57, 60], [48, 52, 55], [45, 48, 52]];
  const PENTA = [62, 65, 67, 69, 72, 74, 77, 79];       // 가락에 쓰는 음(D 단조 5음 음계)
  const ARP = [0, 2, 1, 2, 3, 2, 1, 2];                 // 한 마디 동안 화음을 훑는 순서(3은 한 옥타브 위의 밑음)
  // 짧은 가락들: [몇 번째 칸, 음계에서 몇 번째 음]
  const PHRASES = [[[0, 3], [3, 4], [4, 3], [6, 1]], [[1, 0], [2, 1], [4, 3], [7, 2]], [[0, 4], [2, 3], [3, 1], [6, 0]], [[2, 2], [4, 3], [5, 4], [6, 5]], [[0, 5], [3, 4], [6, 3]], []];

  // 음악 하나를 주어진 오디오 컨텍스트 위에 세운다. until(시각)까지의 음을 미리 예약해 두는 방식이라 끊김이 없다.
  function build(ctx, theme) {
    const sr = ctx.sampleRate, t0 = ctx.currentTime + 0.12;
    const master = ctx.createGain(); master.gain.value = 0.0001;
    const squash = ctx.createDynamicsCompressor(); squash.threshold.value = -16; squash.ratio.value = 4; squash.attack.value = 0.01; squash.release.value = 0.3;
    const rumble = ctx.createBiquadFilter(); rumble.type = "highpass"; rumble.frequency.value = 32;      // 들리지 않는 저음과 치우침을 걸러 낸다
    master.connect(rumble); rumble.connect(squash); squash.connect(ctx.destination);

    // 잔향: 잦아드는 잡음으로 만든 공간 울림
    const reverb = ctx.createConvolver(), tail = Math.floor(sr * 3.0), ir = ctx.createBuffer(2, tail, sr);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < tail; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / tail, 2.6); }
    reverb.buffer = ir;
    const wet = ctx.createGain(); wet.gain.value = 0.34; reverb.connect(wet); wet.connect(master);
    const bus = {};
    for (const name of ["light", "dark"]) { const g = ctx.createGain(); g.gain.value = name === theme ? 1 : 0.0001; g.connect(master); g.connect(reverb); bus[name] = g; }
    // 밤의 아르페지오에 붙는 메아리
    const echo = ctx.createDelay(1.5), feedback = ctx.createGain(), echoOut = ctx.createGain();
    echo.delayTime.value = STEP * 1.5; feedback.gain.value = 0.36; echoOut.gain.value = 0.5;
    echo.connect(feedback); feedback.connect(echo); echo.connect(echoOut); echoOut.connect(bus.dark);

    // 리라: 줄을 뜯는 소리(카플러스-스트롱)를 음높이별로 미리 만들어 둔다
    const plucks = {};
    function pluck(note) {
      if (plucks[note]) return plucks[note];
      const n = Math.max(2, Math.round(sr / midi(note))), len = Math.floor(sr * 2.6), buf = ctx.createBuffer(1, len, sr), d = buf.getChannelData(0);
      let prev = 0;
      for (let i = 0; i < n; i++) { const white = Math.random() * 2 - 1; prev = prev * 0.45 + white * 0.55; d[i] = prev; }   // 살짝 부드럽게 깎은 잡음으로 줄을 튕긴다
      const ring = 3.2 - 1.5 * Math.min(1, Math.max(0, (note - 60) / 30)), keep = Math.pow(10, -3 / (midi(note) * ring));   // 높은 줄일수록 조금 빨리 잦아든다
      for (let i = n; i < len; i++) d[i] = (d[i - n] + d[i - n + 1]) * 0.5 * keep;
      for (let i = 0; i < 64; i++) d[i] *= i / 64;
      return (plucks[note] = buf);
    }
    function lyre(note, when, level) {
      const src = ctx.createBufferSource(), g = ctx.createGain(), pan = ctx.createStereoPanner();
      src.buffer = pluck(note); g.gain.value = level; pan.pan.value = (note - 62) / 30 + (Math.random() - 0.5) * 0.3;
      src.connect(g); g.connect(pan); pan.connect(bus.light); src.start(when);
    }
    // 한 음을 내는 발진기(음색, 시작·지속·사라짐, 선택적으로 필터)
    function tone(type, freq, when, attack, hold, release, level, out, cutoff, detune) {
      const osc = ctx.createOscillator(), g = ctx.createGain();
      osc.type = type; osc.frequency.value = freq; if (detune) osc.detune.value = detune;
      g.gain.setValueAtTime(0.0001, when); g.gain.linearRampToValueAtTime(level, when + attack);
      g.gain.setValueAtTime(level, when + attack + hold); g.gain.exponentialRampToValueAtTime(0.0001, when + attack + hold + release);
      if (cutoff) { const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = cutoff; f.Q.value = 0.7; osc.connect(f); f.connect(g); } else osc.connect(g);
      g.connect(out); osc.start(when); osc.stop(when + attack + hold + release + 0.05);
      return osc;
    }
    // 북: 음높이가 떨어지는 낮은 울림에 잡음을 살짝 얹는다
    const noise = ctx.createBuffer(1, sr, sr); { const d = noise.getChannelData(0); for (let i = 0; i < sr; i++) d[i] = Math.random() * 2 - 1; }
    function drum(when, level, top, out) {
      const osc = ctx.createOscillator(), g = ctx.createGain();
      osc.frequency.setValueAtTime(top, when); osc.frequency.exponentialRampToValueAtTime(top * 0.45, when + 0.16);
      g.gain.setValueAtTime(level, when); g.gain.exponentialRampToValueAtTime(0.0001, when + 0.38);
      osc.connect(g); g.connect(out); osc.start(when); osc.stop(when + 0.42);
    }
    function tick(when, level, freq, out) {
      const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      src.buffer = noise; f.type = "bandpass"; f.frequency.value = freq; f.Q.value = 1.4;
      g.gain.setValueAtTime(level, when); g.gain.exponentialRampToValueAtTime(0.0001, when + 0.07);
      src.connect(f); f.connect(g); g.connect(out); src.start(when, Math.random() * 0.5, 0.09);
    }

    let step = 0, phrase = PHRASES[0], current = theme;
    function schedule(until) {
      while (t0 + step * STEP < until) {
        const when = t0 + step * STEP, bar = Math.floor(step / 8) % 8, pos = step % 8, chord = CHORDS[bar], humane = (Math.random() - 0.5) * 0.012;
        if (pos === 0) phrase = PHRASES[Math.floor(Math.random() * PHRASES.length)];
        const tones = [chord[0], chord[1], chord[2], chord[0] + 12];
        const sung = phrase.find(p => p[0] === pos);
        if (current === "light") {
          // 낮: 리라가 화음을 훑고, 그 위에 가락을 얹는다
          if (Math.random() > 0.14) lyre(tones[ARP[pos]] + 12, when + humane, pos % 2 ? 0.20 : 0.30);
          if (sung) lyre(PENTA[sung[1]] + 12, when + humane + 0.01, 0.34);
          if (pos === 0) {                                        // 낮게 깔리는 지속음(밑음과 5도)
            tone("triangle", midi(chord[0] - 12), when, 0.5, STEP * 6, 1.4, 0.10, bus.light);
            tone("sine", midi(chord[0] - 5), when, 0.8, STEP * 5, 1.6, 0.05, bus.light);
            drum(when, 0.30, 92, bus.light);
          }
          if (pos === 4) drum(when, 0.16, 110, bus.light);
          if (pos === 3 || pos === 6) tick(when, 0.035, 5200, bus.light);
        } else {
          // 밤: 패드가 화음을 깔고, 같은 가락이 메아리 속에서 깜빡인다
          if (pos === 0) {
            for (const n of chord) for (const detune of [-9, 8]) tone("sawtooth", midi(n + 12), when, 1.2, STEP * 5.6, 2.2, 0.050, bus.dark, 900 + 500 * Math.sin(step * 0.21), detune);
            tone("sine", midi(chord[0] - 12), when, 0.04, STEP * 4, 1.8, 0.13, bus.dark);
            drum(when, 0.17, 120, bus.dark);
          }
          if (Math.random() > 0.22) tone("triangle", midi(tones[ARP[pos]] + 24), when + humane, 0.004, 0.03, 0.22, pos % 2 ? 0.06 : 0.09, echo, 3200);
          if (sung) tone("square", midi(PENTA[sung[1]] + 12), when + humane, 0.006, 0.05, 0.5, 0.030, echo, 1800);
          if (pos % 2 === 1) tick(when, 0.018, 7600, bus.dark);
          if (pos === 4) drum(when, 0.10, 100, bus.dark);
          if (Math.random() > 0.93) tone("sine", midi(PENTA[Math.floor(Math.random() * 5)] + 24), when, 0.004, 0.02, 0.6, 0.022, echo);   // 이따금 튀는 신호음
        }
        step++;
      }
    }
    return {
      schedule,
      fade(level, seconds) { const now = ctx.currentTime; master.gain.cancelScheduledValues(now); master.gain.setValueAtTime(Math.max(0.0001, master.gain.value), now); master.gain.exponentialRampToValueAtTime(Math.max(0.0001, level), now + seconds); },
      setTheme(next) {
        if (next === current) return;
        const now = ctx.currentTime;
        for (const name of ["light", "dark"]) { const g = bus[name].gain; g.cancelScheduledValues(now); g.setValueAtTime(Math.max(0.0001, g.value), now); if (name === next) g.linearRampToValueAtTime(1, now + 0.7); else g.exponentialRampToValueAtTime(0.0001, now + 1.8); }   // 새 편성은 곧바로 올라오고, 앞의 편성은 여운을 남기며 빠진다
        current = next;
      },
    };
  }
  window.AegisMusic = { build };          // 검사용으로도 쓴다
  if (!button) return;

  // ── 재생 제어 ──
  const VOLUME = 0.6;
  let ctx = null, music = null, timer = 0, on = false;
  const theme = () => (root.dataset.theme === "light" ? "light" : "dark");
  function render() {
    button.setAttribute("aria-pressed", String(on));
    button.setAttribute("aria-label", on ? "배경 음악 끄기" : "배경 음악 켜기");
    button.title = on ? "배경 음악 끄기" : "배경 음악 켜기";
  }
  function start() {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    if (!ctx) { ctx = new AudioContext(); music = build(ctx, theme()); }
    ctx.resume();
    music.setTheme(theme());
    music.schedule(ctx.currentTime + 0.6);
    music.fade(VOLUME, 1.8);
    clearInterval(timer);
    timer = setInterval(() => { if (ctx.state === "running") music.schedule(ctx.currentTime + 0.6); }, 120);
    on = true; render();
  }
  function stop() {
    if (!ctx) return;
    clearInterval(timer); timer = 0;
    music.fade(0.0001, 0.7);
    setTimeout(() => { if (!on && ctx) ctx.suspend(); }, 800);
    on = false; render();
  }
  button.addEventListener("click", () => (on ? stop() : start()));
  new MutationObserver(() => { if (music) music.setTheme(theme()); }).observe(root, { attributes: true, attributeFilter: ["data-theme"] });
  document.addEventListener("visibilitychange", () => { if (!ctx || !on) return; if (document.hidden) ctx.suspend(); else ctx.resume(); });
  render();
})();
