// 인트로: 지금 테마에 맞는 장면을 전체 화면으로 한 번 재생한다.
//   어두운 테마 → 킬체인(stage-cyber.js),  밝은 테마 → 아레나(stage-arena.js)
// 장면은 1280×600 크기로 만들어져 있어서, 화면에 맞게 키우고 위아래는 영화처럼 띠로 닫는다.
(() => {
  const root = document.documentElement;
  const layer = document.querySelector(".intro-layer");
  const frameBox = document.querySelector(".intro-frame");
  const veil = document.querySelector(".intro-veil");
  const titleCard = document.querySelector(".intro-title");
  const skip = document.querySelector(".intro-skip:not(.intro-sound)");
  const replay = document.querySelector(".intro-replay");
  if (!layer || !frameBox || !replay || !skip || !window.AegisScenes) return;

  // 페이지가 열리자마자 인트로가 화면을 덮으면 첫 화면의 소개·활동·근거가 가려진다.
  // 그래서 기본은 '버튼을 눌렀을 때만' 재생하고, 주소 끝에 ?intro 를 붙인 경우에만 자동으로 재생한다.
  const AUTOPLAY = new URLSearchParams(location.search).has("intro");

  // 장면 속 시간을 빨리 감았다가 마지막 장면에서 제 속도로 늦춘다: [빠르기, 여기까지(장면 시간)] 순서대로
  const PLANS = {
    dark: { scene: "cyber", pace: [[2.5, 14.9], [1.0, 16.25]] },    // 사슬이 끊기는 도장까지
    light: { scene: "arena", pace: [[1.7, 9.7], [1.0, 11.7]] },     // 방패가 버티고 '니케'가 뜰 때까지
  };
  const TITLE = 1.7, OUT = 0.55;       // 문구가 떠 있는 시간, 사라지는 시간

  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const smooth = x => { x = clamp(x); return x * x * (3 - 2 * x); };
  const enabled = () => root.dataset.motion === "on" && !document.hidden;

  const scenes = {};                   // 테마별로 한 번만 만든다
  let frame = 0, running = false, introduced = false;

  const soundButton = document.querySelector(".intro-sound");
  let generation = 0, fadeTimer = 0, started = 0;
  let ctx, bus, soundWanted = false, activeScene;
  function stopAudio() {
    if (bus) { bus.disconnect(); bus = null; }
    soundWanted = false;
  }
  function cue(offset, freq, end, duration, volume, type = "sine") {
    const t = ctx.currentTime + offset;
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(end, t + duration);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(volume, t + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(gain); gain.connect(bus);
    osc.start(t); osc.stop(t + duration + 0.02);
  }
  function scheduleSound() {
    if (!soundWanted || !ctx || ctx.state !== "running" || !started) return;
    if (bus) bus.disconnect();
    bus = ctx.createGain(); bus.gain.value = 0.7; bus.connect(ctx.destination);
    const elapsed = (performance.now() - started) / 1000;
    const events = activeScene === "arena"
      ? [[0,150,55,.8,.45],[1.1,480,180,.45,.18,"triangle"],[2.4,900,260,.3,.22,"triangle"],[3.8,130,48,.7,.5],[5.5,1100,330,.6,.25,"triangle"],[6.1,180,48,1,.45],[7.1,392,392,1.5,.16],[7.3,587,587,1.4,.13]]
      : [[0,220,65,.8,.3,"triangle"],[.7,880,440,.2,.18,"square"],[1.5,660,330,.2,.18,"square"],[2.5,110,55,.7,.4],[3.4,1200,600,.25,.16,"triangle"],[4.6,880,220,.4,.2,"triangle"],[5.9,160,42,.9,.5],[6.8,523,523,1.2,.15],[7,784,784,1.2,.12]];
    for (const [at,...args] of events) if (at >= elapsed - .15) cue(Math.max(0,at-elapsed),...args);
    soundButton.textContent = "효과음 끄기";
  }
  function startAudio() {
    const token = generation;
    soundWanted = true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) throw Error("Web Audio unavailable");
      if (!ctx) ctx = new AC();
      ctx.resume().then(() => {
        if (token === generation && soundWanted) scheduleSound();
      }).catch(() => {
        if (token === generation) { stopAudio(); soundButton.textContent = "효과음 다시 시도"; }
      });
    } catch (_) { stopAudio(); soundButton.textContent = "효과음 다시 시도"; }
  }
  soundButton.addEventListener("click", () => {
    if (soundWanted) { stopAudio(); soundButton.textContent = "효과음 켜기"; }
    else startAudio();
  });

  function finish(instant) {
    generation++;
    clearTimeout(fadeTimer);
    stopAudio();
    soundButton.hidden = true;
    started = 0;
    cancelAnimationFrame(frame);
    frame = 0;
    if (!running && layer.hidden) return;
    running = false;
    root.classList.remove("intro-running");
    skip.hidden = true;
    const done = () => { layer.hidden = true; layer.classList.remove("is-leaving"); layer.style.opacity = ""; titleCard.style.opacity = "0"; veil.style.opacity = "0"; };
    if (instant) done(); else { layer.classList.add("is-leaving"); fadeTimer = setTimeout(done, 260); }
  }

  function play(withSound = false) {
    if (!enabled()) return;
    finish(true);
    const theme = root.dataset.theme === "light" ? "light" : "dark", plan = PLANS[theme];
    const host = frameBox.querySelector(`[data-intro="${plan.scene}"]`);
    const token = generation;
    activeScene = plan.scene;
    soundButton.textContent = "효과음 켜기";
    soundButton.hidden = false;
    // Start inside the trusted click, before scene initialization.
    if (withSound) startAudio();
    if (!scenes[plan.scene]) scenes[plan.scene] = window.AegisScenes[plan.scene](host);
    const scene = scenes[plan.scene];
    frameBox.querySelectorAll("[data-intro]").forEach(el => { el.hidden = el !== host; });

    // 화면에 맞추기: 가로를 채우되, 세로로 긴 화면에서는 장면이 너무 작아지지 않게 가운데를 크게 보여 준다
    const w = window.innerWidth, h = window.innerHeight;
    const scale = Math.max(Math.min(w / 1280, h / 600), 0.45 * h / 600);
    frameBox.style.width = 1280 * scale + "px"; frameBox.style.height = 600 * scale + "px";
    frameBox.style.left = (w - 1280 * scale) / 2 + "px"; frameBox.style.top = (h - 600 * scale) / 2 + "px";
    frameBox.style.setProperty("--intro-scale", String(scale));
    if (scene.resize) scene.resize(scale);

    introduced = true; running = true;
    replay.classList.remove("is-fresh");
    layer.dataset.scene = plan.scene;
    layer.hidden = false; layer.classList.remove("is-leaving");
    layer.style.opacity = "0";
    root.classList.add("intro-running");
    skip.hidden = false;
    titleCard.style.opacity = "0"; veil.style.opacity = "0";

    // 재생 시간 → 장면 시간
    let sceneEnd = 0, playEnd = 0;
    const marks = plan.pace.map(([speed, until]) => { const from = sceneEnd, at = playEnd; playEnd += (until - sceneEnd) / speed; sceneEnd = until; return { speed, from, until, at }; });
    const sceneTime = t => { for (const m of marks) if (t < m.at + (m.until - m.from) / m.speed) return m.from + (t - m.at) * m.speed; return sceneEnd; };
    const total = playEnd + TITLE + OUT;
    const text = Array.from(titleCard.dataset.text), glyphs = "ΑΒΓΔΘΛΞΠΣΦΨΩ0123456789ABCDEF#%&";

    scene.whenReady(() => {
      if (!running || token !== generation) return;
      const start = performance.now();
      started = start;
      scheduleSound();
      const draw = now => {
        const t = (now - start) / 1000;
        if (t >= total || !enabled()) { finish(t >= total); return; }
        const position = sceneTime(t);
        scene.render(position);
        layer.style.opacity = String(smooth(t / 0.35) * (1 - smooth((t - (total - OUT)) / OUT)));
        // 장면이 끝나면 가려 두고, 문구가 암호 풀리듯 왼쪽부터 제 글자가 된다
        const tt = t - playEnd;
        veil.style.opacity = String(0.78 * smooth(tt / 0.4));
        if (tt > 0) {
          const solved = (tt - 0.1) / 0.7 * text.length;
          titleCard.textContent = text.map((ch, i) => i < solved || ch === " " || ch === "," || ch === "." ? ch : glyphs[(Math.random() * glyphs.length) | 0]).join("");
          titleCard.style.opacity = String(smooth(tt / 0.3));
        }
        frame = requestAnimationFrame(draw);
      };
      frame = requestAnimationFrame(draw);
    });
  }

  function sync() {
    replay.hidden = !enabled();
    if (!enabled()) { finish(true); return; }
    if (AUTOPLAY && !introduced && window.scrollY < 40) play();
  }

  replay.addEventListener("click", () => play(true));
  skip.addEventListener("click", () => finish(false));
  document.addEventListener("keydown", event => { if (event.key === "Escape" && running) finish(false); });
  window.addEventListener("wheel", () => { if (running) finish(false); }, { passive: true });
  window.addEventListener("touchmove", () => { if (running) finish(false); }, { passive: true });
  document.addEventListener("visibilitychange", sync);
  window.addEventListener("pagehide", () => finish(true));
  window.addEventListener("resize", () => { if (running) finish(true); });
  new MutationObserver(() => { if (running) finish(true); sync(); }).observe(root, { attributes: true, attributeFilter: ["data-motion", "data-theme"] });
  sync();
})();
