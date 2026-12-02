// 페이지 전체에 깔리는 배경: 글자 뒤에서 '코드'가 반투명하게 일렁인다.
//   밤(어두운 테마) → 회로 선을 따라 신호가 흐르고, 0과 1이 깜빡이며 떠다닌다.
//   낮(밝은 테마)   → 같은 코드를 아테네의 전장으로 옮겼다. 0은 방패(Ο), 1은 창(Ι). 회로 선은 나란히 겨눈 창의 대열이 된다.
// 글자 대비를 해치지 않도록 모든 획의 진하기에 상한을 두고, 획이 겹쳐도 더 진해지지 않게 '가장 진한 쪽만 남기는' 방식으로 칠한다.
(() => {
  const root = document.documentElement;
  const canvas = document.querySelector(".backdrop");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  // 진하기 상한(0~1): 바탕색에서 잉크색 쪽으로 얼마나 섞는지. 가장 진한 획 위에서도 본문 글자의 명도 대비 4.5:1이 유지되는 값이다.
  const LOOK = {
    dark: { bg: [10, 16, 16], ink: [72, 172, 236], hot: [150, 226, 255], line: 0.16, glyph: 0.21, pulse: 0.19 },
    light: { bg: [244, 239, 228], ink: [125, 79, 16], hot: [154, 61, 18], line: 0.13, glyph: 0.18, pulse: 0.16 },
  };
  const LEVELS = 14;                   // 글자의 진하기 단계
  const CELL = 14;                     // 글자 한 칸의 너비(px)
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const tone = (look, c, a) => `rgb(${Math.round(look.bg[0] + (c[0] - look.bg[0]) * a)},${Math.round(look.bg[1] + (c[1] - look.bg[1]) * a)},${Math.round(look.bg[2] + (c[2] - look.bg[2]) * a)})`;   // 바탕에 a만큼 섞은 불투명한 색
  const hash = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };

  let w = 0, h = 0, dpr = 1, theme = "dark", lines = [], rows = [], sprite = {}, frame = 0, origin = 0, lastPaint = 0;

  // ── 배치: 화면 크기에 맞춰 선과 글자 줄을 놓는다(같은 크기면 늘 같은 모양) ──
  function layout() {
    let seed = 20261202;
    const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    lines = []; rows = [];
    const buses = Math.round(clamp(w * h / 150000, 4, 10));
    for (let b = 0; b < buses; b++) {
      const dir = R() < 0.5 ? 1 : -1, x0 = dir > 0 ? -12 : w + 12, y0 = (0.06 + 0.88 * (b + R() * 0.8) / buses) * h;
      const count = 2 + Math.floor(R() * 4), gap = 11, run1 = (0.10 + R() * 0.30) * w, drop = (28 + R() * 96) * (R() < 0.5 ? -1 : 1), run2 = (0.08 + R() * 0.28) * w;
      const tilt = (R() - 0.5) * 0.36;                                    // 낮: 창 대열이 겨눈 각도
      for (let i = 0; i < count; i++) {
        const y = y0 + i * gap, s = drop > 0 ? -1 : 1, bend = x0 + dir * (run1 + s * i * gap * 0.414), end = bend + dir * (Math.abs(drop) + run2 - i * 16 - R() * 40);
        lines.push({
          circuit: [[x0, y], [bend, y], [bend + dir * Math.abs(drop), y + drop], [end, y + drop]],
          spear: [[x0, y + i * 3], [x0 + dir * (run1 + run2 * 0.7 - i * 22), y + i * 3 + dir * Math.tan(tilt) * (run1 + run2 * 0.7)]],
          ring: R() < 0.4, phase: R() * 10, pace: 0.05 + R() * 0.07,
        });
      }
    }
    const count = Math.round(clamp(w * h / 38000, 10, 44));
    for (let i = 0; i < count; i++) {
      rows.push({ x: R() * w, y: Math.round((0.04 + 0.92 * R()) * h), n: 6 + Math.floor(R() * 20), drift: (R() - 0.5) * 9, seed: R() * 1000, rate: 0.25 + R() * 0.9 });
    }
  }

  // ── 글자 그림을 진하기 단계별로 미리 만들어 둔다: 밤은 0과 1, 낮은 방패(Ο)와 창(Ι) ──
  function sprites() {
    const look = LOOK[theme], size = Math.ceil(18 * dpr);
    const make = paint => { const c = document.createElement("canvas"); c.width = c.height = size; const g = c.getContext("2d"); g.scale(dpr, dpr); paint(g); return c; };
    const digit = (ch, color) => make(g => { g.fillStyle = color; g.font = '600 14px ui-monospace, Consolas, "Courier New", monospace'; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(ch, 9, 9.5); });
    const shield = color => make(g => { g.strokeStyle = g.fillStyle = color; g.lineWidth = 1.5; g.beginPath(); g.arc(9, 9, 5.2, 0, 6.2832); g.stroke(); g.beginPath(); g.arc(9, 9, 1.5, 0, 6.2832); g.fill(); });
    const spear = color => make(g => { g.strokeStyle = g.fillStyle = color; g.lineWidth = 1.4; g.beginPath(); g.moveTo(9, 6.5); g.lineTo(9, 16); g.stroke(); g.beginPath(); g.moveTo(9, 1.5); g.lineTo(11.4, 6.2); g.lineTo(9, 8); g.lineTo(6.6, 6.2); g.closePath(); g.fill(); });
    sprite = { 0: [], 1: [] };
    for (let level = 0; level < LEVELS; level++) {
      const color = tone(look, look.ink, look.glyph * (level + 1) / LEVELS);
      sprite[0].push(theme === "dark" ? digit("0", color) : shield(color));
      sprite[1].push(theme === "dark" ? digit("1", color) : spear(color));
    }
  }

  const lengthOf = pts => { let d = 0; for (let i = 1; i < pts.length; i++) d += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return d; };
  function pointAt(pts, dist) {
    for (let i = 1; i < pts.length; i++) {
      const seg = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      if (dist <= seg || i === pts.length - 1) { const f = clamp(dist / seg); return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * f, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * f]; }
      dist -= seg;
    }
  }

  // ── 한 장면 그리기 ──
  function paint(t) {
    const look = LOOK[theme], night = theme === "dark";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = tone(look, look.bg, 0); ctx.fillRect(0, 0, w, h);
    if (!night) {                                                              // 낮: 오른쪽 위에서 드는 햇빛
      const sun = ctx.createRadialGradient(w * 0.8, -h * 0.1, 0, w * 0.8, -h * 0.1, Math.max(w, h) * 0.75);
      sun.addColorStop(0, "#fff8e6"); sun.addColorStop(0.72, "rgba(255,248,230,0)");
      ctx.fillStyle = sun; ctx.fillRect(0, 0, w, h);
    }
    ctx.globalCompositeOperation = night ? "lighten" : "darken";               // 겹친 곳은 더 진한 쪽만 남는다
    ctx.lineWidth = 1; ctx.lineJoin = "round";

    for (const line of lines) {
      const pts = night ? line.circuit : line.spear, end = pts[pts.length - 1], before = pts[pts.length - 2];
      const swell = 0.62 + 0.38 * Math.sin(t * 0.5 + line.phase);              // 선마다 다른 박자로 밝아졌다 어두워진다
      ctx.strokeStyle = ctx.fillStyle = tone(look, look.ink, look.line * swell);
      ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.stroke();
      if (night) {                                                             // 회로의 끝점: 점 또는 고리
        ctx.beginPath(); ctx.arc(end[0], end[1], line.ring ? 3.4 : 2.4, 0, 6.2832);
        if (line.ring) ctx.stroke(); else ctx.fill();
      } else {                                                                 // 창끝
        const a = Math.atan2(end[1] - before[1], end[0] - before[0]), c = Math.cos(a), s = Math.sin(a);
        ctx.beginPath(); ctx.moveTo(end[0] + c * 11, end[1] + s * 11); ctx.lineTo(end[0] - s * 3.2, end[1] + c * 3.2); ctx.lineTo(end[0] - c * 3, end[1] - s * 3); ctx.lineTo(end[0] + s * 3.2, end[1] - c * 3.2); ctx.closePath(); ctx.fill();
      }
      // 선을 따라 흐르는 신호(밤) 또는 창날에 스치는 빛(낮)
      const total = lengthOf(pts), k = (t * line.pace + line.phase) % 1.35;
      if (k < 1) {
        const p = pointAt(pts, k * total), glow = ctx.createRadialGradient(p[0], p[1], 0, p[0], p[1], night ? 13 : 9);
        const fade = Math.sin(k * Math.PI);
        glow.addColorStop(0, tone(look, look.hot, look.pulse * fade)); glow.addColorStop(1, tone(look, look.bg, 0));
        ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(p[0], p[1], night ? 13 : 9, 0, 6.2832); ctx.fill();
      }
    }

    // 코드: 물결이 지나가듯 진해졌다 옅어지고, 이따금 0과 1(방패와 창)이 뒤바뀐다
    for (const row of rows) {
      const span = row.n * CELL, x0 = ((row.x + row.drift * t) % (w + span) + (w + span)) % (w + span) - span;
      for (let i = 0; i < row.n; i++) {
        const x = x0 + i * CELL;
        if (x < -CELL || x > w) continue;
        const wave = 0.5 + 0.5 * Math.sin(x * 0.011 + row.y * 0.017 - t * 0.9 + Math.sin(row.y * 0.02 + t * 0.35) * 1.5);
        const tick = Math.floor(t * row.rate + hash(row.seed, i) * 7), bit = hash(row.seed + tick, i) > 0.5 ? 1 : 0;
        const edge = Math.min(1, i / 2.5, (row.n - 1 - i) / 2.5 + 0.25);          // 줄의 양 끝은 옅게
        const level = Math.min(LEVELS - 1, Math.floor((0.18 + 0.82 * wave) * clamp(edge, 0.2, 1) * LEVELS));
        ctx.drawImage(sprite[bit][level], x, row.y - 9 + Math.sin(t * 0.7 + row.seed + i * 0.35) * 2.5, 18, 18);   // 물 위에 뜬 듯 살짝 오르내린다
      }
    }
    ctx.globalCompositeOperation = "source-over";
  }

  // ── 재생 제어 ──
  function loop(now) {
    frame = requestAnimationFrame(loop);
    if (now - lastPaint < 30) return;                                          // 초당 30장이면 충분하다
    lastPaint = now;
    paint((now - origin) / 1000);
  }
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    w = window.innerWidth; h = window.innerHeight;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    layout();
  }
  function sync() {
    cancelAnimationFrame(frame); frame = 0;
    theme = root.dataset.theme === "light" ? "light" : "dark";
    sprites();
    if (root.dataset.motion === "on" && !document.hidden) { if (!origin) origin = performance.now() - 40000; frame = requestAnimationFrame(loop); }
    else paint(40);                                                            // 움직임을 줄이면 멈춘 한 장면만 깐다
  }
  let resizeTimer = 0;
  window.addEventListener("resize", () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(() => { resize(); sync(); }, 120); });
  document.addEventListener("visibilitychange", sync);
  new MutationObserver(sync).observe(root, { attributes: true, attributeFilter: ["data-motion", "data-theme"] });
  resize();
  sync();
})();
