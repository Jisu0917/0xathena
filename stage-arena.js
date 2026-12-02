// 아레나 무대(밝은 테마): 한낮의 원형 경기장에서 창이 날아들고 청동 방패가 받아낸다.
// 배경은 SVG로 그리고, 방패와 창은 WebGL2에서 실제 3D 좌표로 움직인다. 장면은 시각 t의 함수다.
(() => {
  const root = document.documentElement;
  const host = document.querySelector('[data-stage="arena"]');
  if (!host) return;
  const frameBox = host.closest(".stage-frame");
  const W = 1280, H = 600, D = 570, VX = 640, VY = 320;
  const LOOP = 14.2, STILL = 11.2;
  const SPEAR_HALF = [1719 / 1254 / 2, 132 / 1254 / 2];

  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const smooth = x => { x = clamp(x); return x * x * (3 - 2 * x); };
  const mix = (a, b, t) => a + (b - a) * t;
  const toWorld = (sx, sy, z) => [VX + (sx - VX) * (D - z) / D, VY + (sy - VY) * (D - z) / D, z];

  // ── 배경 그림 ──
  function backdrop() {
    let rnd = 7; const rand = () => (rnd = (rnd * 16807) % 2147483647) / 2147483647;
    const rays = Array.from({ length: 20 }, (_, i) => { const a = i * 0.31416, b = a + 0.045 + (i % 3) * 0.012, r = 420 + (i % 4) * 70; return `<path d="M1045 112L${(1045 + Math.cos(a) * r).toFixed(1)} ${(112 + Math.sin(a) * r).toFixed(1)}L${(1045 + Math.cos(b) * r).toFixed(1)} ${(112 + Math.sin(b) * r).toFixed(1)}Z"/>`; }).join("");
    // 관중석: 타원을 따라 층을 쌓고, 아래 벽에 아치를 뚫는다
    let tiers = "", crowd = "", arches = "";
    const band = (ry0, ry1, fill) => `<path d="M-140 ${392}A780 ${ry0} 0 0 1 1420 392L1420 ${392 + 1}A780 ${ry1} 0 0 0 -140 ${392 + 1}Z" fill="${fill}"/>`;
    [[196, 170, "#e9dfc8"], [170, 146, "#dfd3b8"], [146, 124, "#e6dbc3"], [124, 104, "#d6c8ab"]].forEach(([a, b, f]) => { tiers += band(a, b, f); });
    for (let i = 0; i < 420; i++) {
      const th = Math.PI * (1.08 + 0.84 * rand()), ry = 108 + 84 * rand(), x = 640 + 780 * Math.cos(th), y = 392 + ry * Math.sin(th);
      crowd += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(1.6 + rand() * 1.2).toFixed(1)}" fill="${["#b5532b", "#f7f1e3", "#2f6f8f", "#8a6a2f", "#d9b25f"][i % 5]}" opacity="${(0.35 + rand() * 0.4).toFixed(2)}"/>`;
    }
    for (let i = 0; i <= 30; i++) {
      const th = Math.PI * (1.06 + 0.88 * i / 30), x = 640 + 780 * Math.cos(th), y = 392 + 96 * Math.sin(th), sx = Math.max(0.35, Math.abs(Math.sin(th)));
      arches += `<path transform="translate(${x.toFixed(1)} ${(y + 22).toFixed(1)}) scale(${sx.toFixed(2)} 1)" d="M-7 0V-13a7 7 0 0 1 14 0V0Z"/>`;
    }
    const temple = (() => {
      let cols = "";
      for (let i = 0; i < 8; i++) cols += `<rect x="${318 + i * 19.4}" y="212" width="6.5" height="42"/>`;
      return `<g fill="#f7f0e1" stroke="#b9a37c" stroke-width="0.9"><path d="M306 212L387 184L468 212Z"/><rect x="308" y="206" width="158" height="7"/>${cols}<rect x="306" y="254" width="162" height="5"/><rect x="300" y="259" width="174" height="5"/></g>`;
    })();
    const column = x => {
      let flutes = "";
      for (let i = 1; i < 7; i++) flutes += `<path d="M${x + i * 11} 86V600" stroke="#bfae8c" stroke-width="1.2" opacity="0.7"/>`;
      return `<g><rect x="${x}" y="84" width="77" height="520" fill="url(#arCol)"/>${flutes}<path d="M${x - 8} 84h93l-7 -16h-79z" fill="#f3ead6" stroke="#b9a37c"/><rect x="${x - 15}" y="52" width="107" height="17" fill="#f7f0e1" stroke="#b9a37c"/></g>`;
    };
    let meander = "";
    for (let x = 0; x < W; x += 32) meander += `M${x} 23h15v-14h14v10h-7v-5`;
    return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">
      <defs>
        <linearGradient id="arSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8fc6e8"/><stop offset="0.42" stop-color="#cfe6ee"/><stop offset="0.66" stop-color="#f6ebcb"/></linearGradient>
        <radialGradient id="arSun"><stop offset="0" stop-color="#fffdf0"/><stop offset="0.28" stop-color="#fff3b8" stop-opacity="0.85"/><stop offset="1" stop-color="#fff3b8" stop-opacity="0"/></radialGradient>
        <linearGradient id="arSand" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f2e2b9"/><stop offset="1" stop-color="#d9bc82"/></linearGradient>
        <linearGradient id="arCol" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#c9b996"/><stop offset="0.42" stop-color="#fffaf0"/><stop offset="1" stop-color="#bfae8a"/></linearGradient>
      </defs>
      <rect width="${W}" height="${H}" fill="url(#arSky)"/>
      <g class="ar-rays" fill="#fffbe0" opacity="0.26">${rays}</g>
      <circle cx="1045" cy="112" r="170" fill="url(#arSun)"/><circle cx="1045" cy="112" r="44" fill="#fffdf0"/>
      <g fill="#ffffff" opacity="0.75"><ellipse cx="240" cy="96" rx="92" ry="15"/><ellipse cx="300" cy="84" rx="56" ry="13"/><ellipse cx="760" cy="150" rx="110" ry="13"/><ellipse cx="700" cy="140" rx="48" ry="11"/></g>
      <path d="M0 262C180 214 300 236 420 230C600 222 760 262 960 232C1100 212 1200 226 1280 216V330H0Z" fill="#b7d2cc"/>
      <path d="M0 284C220 250 420 276 640 262C860 248 1060 276 1280 250V340H0Z" fill="#a5c4b6"/>
      ${temple}
      ${tiers}
      <g>${crowd}</g>
      <path d="M-140 392A780 104 0 0 1 1420 392L1420 430A780 104 0 0 0 -140 430Z" fill="#cdbd9a"/>
      <g fill="#7d6a48" opacity="0.6">${arches}</g>
      <ellipse cx="640" cy="640" rx="900" ry="318" fill="url(#arSand)"/>
      <g fill="none" stroke="#c4a76d" opacity="0.45"><ellipse cx="640" cy="640" rx="720" ry="236"/><ellipse cx="640" cy="640" rx="500" ry="150"/></g>
      <path class="ar-owl" d="M-15 0q7.5 -10 15 0q7.5 -10 15 0" fill="none" stroke="#48606c" stroke-width="2.4" stroke-linecap="round" opacity="0.8"/>
      ${column(34)}${column(1169)}
      <rect width="${W}" height="30" fill="#efe4cc"/><path d="${meander}" fill="none" stroke="#8a5f1e" stroke-width="1.6"/><path d="M0 30.5H${W}" stroke="#a98447"/>
    </svg>`;
  }

  // ── 셰이더(방패와 창은 인트로와 같은 방식: 그림의 밝기 변화를 요철로 보고 햇빛을 다시 비춘다) ──
  const CAMERA = `
  uniform vec2 uView, uVanish; uniform float uD;
  vec4 toClip(vec3 world) {
    float persp = uD / max(uD - world.z, uD * 0.06);
    vec2 scr = uVanish + (world.xy - uVanish) * persp;
    return vec4(scr.x / uView.x * 2.0 - 1.0, 1.0 - scr.y / uView.y * 2.0, 0.0, 1.0);
  }`;
  const SPRITE_VS = `#version 300 es
  in vec2 aQ; uniform vec3 uPos; uniform vec2 uHalf; uniform mat3 uR; uniform float uZ; out vec2 vUv;
  ${CAMERA}
  void main() { gl_Position = toClip(uPos + uR * vec3(aQ * uHalf, uZ)); vUv = aQ * 0.5 + 0.5; }`;
  const SPRITE_FS = `#version 300 es
  precision highp float;
  uniform sampler2D uTex; uniform vec2 uTexel; uniform mat3 uR; uniform vec3 uLight; uniform float uShade, uAlpha, uHeat, uCut;
  in vec2 vUv; out vec4 o;
  const vec3 LUM = vec3(0.299, 0.587, 0.114);
  void main() {
    vec4 t = texture(uTex, vUv);
    if (t.a < 0.004) discard;
    vec3 base = t.rgb / t.a; float l0 = dot(base, LUM);
    float lx = dot(texture(uTex, vUv + vec2(uTexel.x, 0.0)).rgb - texture(uTex, vUv - vec2(uTexel.x, 0.0)).rgb, LUM);
    float ly = dot(texture(uTex, vUv + vec2(0.0, uTexel.y)).rgb - texture(uTex, vUv - vec2(0.0, uTexel.y)).rgb, LUM);
    vec3 n = normalize(uR * vec3(-lx * 5.0, -ly * 5.0, 1.0));
    float diff = max(dot(n, uLight), 0.0);
    float spec = pow(max(dot(n, normalize(uLight + vec3(0.0, 0.0, 1.0))), 0.0), 22.0);
    vec3 col = base * (0.58 + 0.72 * diff) + vec3(1.0, 0.93, 0.72) * spec * (0.25 + l0) * 0.85;   // 한낮의 햇빛
    col = col * uShade + uHeat * vec3(1.0, 0.92, 0.70) * (0.35 + l0);
    float a = (uCut > 0.5 ? step(0.5, t.a) : t.a) * uAlpha;
    o = vec4(col * a, a);
  }`;
  // 그림자, 먼지, 섬광을 그리는 부드러운 얼룩
  const BLOB_VS = `#version 300 es
  in vec2 aQ; uniform vec2 uView, uAt, uSize; out vec2 vQ;
  void main() { vQ = aQ; vec2 p = uAt + aQ * uSize; gl_Position = vec4(p.x / uView.x * 2.0 - 1.0, 1.0 - p.y / uView.y * 2.0, 0.0, 1.0); }`;
  const BLOB_FS = `#version 300 es
  precision highp float;
  uniform vec4 uColor; uniform float uMode; in vec2 vQ; out vec4 o;
  void main() {
    float r = length(vQ), a;
    if (uMode < 0.5) a = 1.0 - smoothstep(0.25, 1.0, r);                               // 얼룩
    else if (uMode < 1.5) {                                                            // 네 갈래 섬광
      float star = max(exp(-abs(vQ.x) * 26.0) * exp(-abs(vQ.y) * 3.2), exp(-abs(vQ.y) * 26.0) * exp(-abs(vQ.x) * 3.2));
      a = clamp(star * 1.6 + exp(-r * r * 9.0), 0.0, 1.0);
    } else a = exp(-pow((r - 0.8) / 0.09, 2.0));                                        // 퍼지는 고리
    a *= uColor.a;
    o = vec4(uColor.rgb * a, a);
  }`;
  const SPARK_VS = `#version 300 es
  in vec2 aP; in vec4 aC; uniform vec2 uView; out vec4 vC;
  void main() { vC = aC; gl_Position = vec4(aP.x / uView.x * 2.0 - 1.0, 1.0 - aP.y / uView.y * 2.0, 0.0, 1.0); }`;
  const SPARK_FS = `#version 300 es
  precision highp float; in vec4 vC; out vec4 o; void main() { o = vC; }`;

  // ── 전투의 흐름 ──  창 네 자루: 던진 시각, 날아오는 시간, 출발점(화면 x, y, 깊이), 맞는 자리, 방패의 막는 자세, 튕겨 꽂히는 자리
  const REST = { x: 430, y: 322, z: 0, rx: 0, ry: 0.45, rz: 0 };
  const THROWS = [
    { t0: 0.9, fly: 0.62, from: [1440, 96, -0.9 * D], hit: [486, 298, 0.03 * D], arc: 70, guard: { x: 436, y: 304, z: 0, rx: 0.10, ry: 0.55, rz: 0 }, plant: [262, 506, -0.30 * D, 1.86] },
    { t0: 3.4, fly: 0.50, from: [1420, 452, -0.25 * D], hit: [482, 372, 0.03 * D], arc: 14, guard: { x: 432, y: 352, z: 0, rx: -0.28, ry: 0.50, rz: 0.05 }, plant: [872, 552, 0.12 * D, 1.30] },
    { t0: 5.8, fly: 0.70, from: [1010, -190, -0.55 * D], hit: [452, 262, 0.03 * D], arc: -40, guard: { x: 428, y: 276, z: 0, rx: 0.62, ry: 0.30, rz: -0.06 }, plant: [150, 494, -0.42 * D, 1.72] },
    { t0: 8.0, fly: 0.56, from: [1440, 300, -0.1 * D], hit: [676, 316, 0.40 * D], arc: 10, guard: { x: 606, y: 318, z: 0.40 * D, rx: 0, ry: 0.14, rz: 0 }, plant: null },
  ];
  THROWS.forEach(th => { th.hitT = th.t0 + th.fly; });
  const TABLEAU = { x: 640, y: 318, z: 0.14 * D, rx: 0, ry: 0, rz: 0 };

  function shieldPose(t) {
    const p = { ...REST };
    for (const th of THROWS) {
      const w = smooth((t - (th.hitT - 0.40)) / 0.32) * (1 - smooth((t - (th.hitT + 0.40)) / 0.55));
      for (const k in p) p[k] += (th.guard[k] - REST[k]) * w;
      const a = t - th.hitT;
      if (a > 0) { const r = Math.exp(-a * 6) * Math.cos(a * 17); p.x -= 24 * r; p.ry += 0.32 * r; p.rz += 0.07 * r; }
    }
    const w = smooth((t - 9.0) / 0.8);
    for (const k in p) p[k] += (TABLEAU[k] - p[k]) * w;
    p.y += Math.sin(t * 1.9) * 4; p.ry += Math.sin(t * 1.3) * 0.05 + w * Math.sin(t * 1.1) * 0.10;
    return p;
  }

  // 창의 진행 방향(3D)에 창끝을 맞추고, 넓은 면은 되도록 보는 사람을 향하게 한다
  function aim(v) {
    const n = Math.hypot(v[0], v[1], v[2]) || 1, X = [v[0] / n, v[1] / n, v[2] / n];
    let Z = [-X[0] * X[2], -X[1] * X[2], 1 - X[2] * X[2]]; const zn = Math.hypot(Z[0], Z[1], Z[2]) || 1; Z = Z.map(c => c / zn);
    const Y = [Z[1] * X[2] - Z[2] * X[1], Z[2] * X[0] - Z[0] * X[2], Z[0] * X[1] - Z[1] * X[0]];
    return [...X, ...Y, ...Z];
  }
  function rotation(ax, ay, az) {
    const cx = Math.cos(ax), sx = Math.sin(ax), cy = Math.cos(ay), sy = Math.sin(ay), cz = Math.cos(az), sz = Math.sin(az);
    return [cy * cz, sx * sy * cz + cx * sz, -cx * sy * cz + sx * sz, -cy * sz, -sx * sy * sz + cx * cz, cx * sy * sz + sx * cz, sy, -sx * cy, cx * cy];
  }

  function spearState(th, t, size) {
    const a = t - th.t0;
    if (a < 0) return null;
    const half = [SPEAR_HALF[0] * size, SPEAR_HALF[1] * size];
    const o = toWorld(...th.from), h = toWorld(...th.hit);
    const at = u => [mix(o[0], h[0], u), mix(o[1], h[1], u) - th.arc * 4 * u * (1 - u), mix(o[2], h[2], u)];
    if (a < th.fly) {
      const u = a / th.fly, p = at(u), q = at(u + 0.01), dir = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], R = aim(dir);
      const c = [p[0] - R[0] * half[0] * 0.92, p[1] - R[1] * half[0] * 0.92, p[2] - R[2] * half[0] * 0.92];   // 창끝이 경로 위에 오도록
      return { pos: c, R, half, front: true, flying: true, tip: p };
    }
    const b = a - th.fly;
    if (!th.plant) {                                               // 마지막 창은 방패에 받아쳐져 날아간다
      const k = b / 0.7; if (k > 1) return null;
      return { pos: [h[0] + 520 * k, h[1] - 560 * k + 300 * k * k, h[2] + 60 * k], R: rotation(0.6 * k, 0.9 * k, Math.PI - 9.5 * k), half, front: true, alpha: 1 - smooth((k - 0.6) / 0.4) };
    }
    const [gx, gy, gz, ang] = th.plant, dur = 0.85, k = clamp(b / dur), e = 1 - Math.pow(1 - k, 2.2);
    const base = toWorld(gx, gy, gz), dir = [Math.cos(ang), Math.sin(ang)];
    const rest = [base[0] - dir[0] * half[0] * 0.70, base[1] - dir[1] * half[0] * 0.70, base[2]];   // 창끝이 모래에 박힌 자리
    const pos = [mix(h[0], rest[0], e), mix(h[1], rest[1], e) - 190 * 4 * k * (1 - k) * (1 - k * 0.4), mix(h[2], rest[2], e)];
    const spin = mix(Math.PI + 0.3, ang + Math.PI * 4, e), wob = k >= 1 ? Math.exp(-(b - dur) * 5) * Math.sin((b - dur) * 26) * 0.07 : 0;
    return { pos, R: rotation(0.5 * Math.sin(k * Math.PI), 0.7 * Math.sin(k * Math.PI * 2) * (1 - k), spin + wob), half, front: k < 0.4 || gz > 0, planted: k >= 1, ground: gy, base: [gx, gy] };
  }

  // ── WebGL ──
  let gl = null, P = {}, quad = null, sparkVao = null, sparkBuffer = null, canvas = null, caption = null, owlPath = null, failed = false, built = false;
  const images = { shield: new Image(), spear: new Image() };
  let ready = false, requested = false;

  function program(vs, fs) {
    const make = (type, src) => { const sh = gl.createShader(type); gl.shaderSource(sh, src); gl.compileShader(sh); if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh)); return sh; };
    const p = gl.createProgram(); gl.attachShader(p, make(gl.VERTEX_SHADER, vs)); gl.attachShader(p, make(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const name = gl.getActiveUniform(p, i).name; u[name] = gl.getUniformLocation(p, name); }
    return { p, u };
  }
  function texture(image, unit) {
    const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }

  function build() {
    if (built) return;
    built = true;
    host.innerHTML = `<div class="ar">${backdrop()}<canvas></canvas><p class="ar-caption">ΝΙΚΗ<small>니케 · 승리</small></p></div>`;
    canvas = host.querySelector("canvas"); caption = host.querySelector(".ar-caption"); owlPath = host.querySelector(".ar-owl");
    caption.style.opacity = "0";
  }

  function setup() {
    gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: true });
    if (!gl) throw new Error("WebGL2 unavailable");
    P.sprite = program(SPRITE_VS, SPRITE_FS); P.blob = program(BLOB_VS, BLOB_FS); P.spark = program(SPARK_VS, SPARK_FS);
    quad = gl.createVertexArray(); gl.bindVertexArray(quad);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    for (const prog of [P.sprite, P.blob]) { const loc = gl.getAttribLocation(prog.p, "aQ"); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0); }
    sparkVao = gl.createVertexArray(); gl.bindVertexArray(sparkVao);
    sparkBuffer = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, sparkBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, 240 * 36 * 4, gl.DYNAMIC_DRAW);
    const aP = gl.getAttribLocation(P.spark.p, "aP"), aC = gl.getAttribLocation(P.spark.p, "aC");
    gl.enableVertexAttribArray(aP); gl.vertexAttribPointer(aP, 2, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(aC); gl.vertexAttribPointer(aC, 4, gl.FLOAT, false, 24, 8);
    gl.bindVertexArray(null);
    texture(images.shield, 0); texture(images.spear, 1);
    gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }

  function resize() {
    const scale = frameBox.clientWidth / W;
    frameBox.style.setProperty("--stage-scale", String(scale));
    if (!canvas) return;
    const k = scale * Math.min(window.devicePixelRatio || 1, 2), cw = Math.max(2, Math.round(W * k)), ch = Math.max(2, Math.round(H * k));
    if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
  }

  // 불티는 결정적으로 만든다: 같은 시각에는 언제나 같은 모양
  const chips = THROWS.map((th, n) => Array.from({ length: 46 }, (_, i) => {
    const r = x => { const s = Math.sin((n * 131 + i * 17 + x) * 12.9898) * 43758.5453; return s - Math.floor(s); };
    const ang = (r(1) - 0.5) * 4.4 + (n === 3 ? 0 : 0.2), sp = 180 + r(2) * r(2) * 900;
    return { vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 140, life: 0.3 + r(3) * 0.7, w: 0.8 + r(4) * 1.6, bright: r(5) > 0.5 };
  }));

  function render(t) {
    if (!gl) return;
    const fade = smooth(t / 0.45) * (1 - smooth((t - (LOOP - 0.9)) / 0.7));
    const size = 244, light = (() => { const v = [0.46, -0.60, 0.65], n = Math.hypot(...v); return v.map(x => x / n); })();
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);

    const sp = shieldPose(t), spos = toWorld(sp.x, sp.y, sp.z), sR = rotation(sp.rx, sp.ry, sp.rz);
    const spears = THROWS.map(th => spearState(th, t, size));
    const blob = (x, y, w, h, color, mode) => {
      gl.useProgram(P.blob.p); gl.bindVertexArray(quad);
      gl.uniform2f(P.blob.u.uView, W, H); gl.uniform2f(P.blob.u.uAt, x, y); gl.uniform2f(P.blob.u.uSize, w, h);
      gl.uniform4f(P.blob.u.uColor, color[0], color[1], color[2], color[3] * fade); gl.uniform1f(P.blob.u.uMode, mode || 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };
    const sprite = (unit, tex, world, half, R, layers, thick, alpha, heat) => {
      gl.useProgram(P.sprite.p); gl.bindVertexArray(quad);
      const U = P.sprite.u;
      gl.uniform2f(U.uView, W, H); gl.uniform2f(U.uVanish, VX, VY); gl.uniform1f(U.uD, D);
      gl.uniform3f(U.uLight, light[0], light[1], light[2]);
      gl.uniform1i(U.uTex, unit); gl.uniform2f(U.uTexel, 1.6 / tex[0], 1.6 / tex[1]);
      gl.uniform3f(U.uPos, world[0], world[1], world[2]); gl.uniform2f(U.uHalf, half[0], half[1]);
      gl.uniformMatrix3fv(U.uR, false, R); gl.uniform1f(U.uHeat, heat || 0);
      for (let i = 0; i < layers; i++) {
        const back = layers > 1 ? 1 - i / (layers - 1) : 0;
        gl.uniform1f(U.uZ, -thick * back); gl.uniform1f(U.uShade, back > 0 ? 0.36 + 0.30 * (1 - back) : 1);
        gl.uniform1f(U.uCut, back > 0 ? 1 : 0); gl.uniform1f(U.uAlpha, alpha * fade);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
    };

    // 1) 모래 위의 그림자
    const lift = clamp(sp.z / D);
    blob(sp.x + 26 + 70 * lift, 512 + 40 * lift, 150 + 60 * lift, 22 + 8 * lift, [0.22, 0.15, 0.05, 0.30]);
    spears.forEach(s => {
      if (!s) return;
      if (s.planted) blob(s.base[0] + 34, s.base[1] + 4, 60, 8, [0.22, 0.15, 0.05, 0.26]);
      else if (s.flying) { const k = D / (D - s.pos[2]), sx = VX + (s.pos[0] - VX) * k, h = clamp((520 - (VY + (s.pos[1] - VY) * k)) / 420); blob(sx + 30, 524, 120 * k * (1 - 0.5 * h), 9, [0.22, 0.15, 0.05, 0.22 * (1 - 0.7 * h)]); }
    });

    // 2) 뒤쪽 창 → 방패 → 앞쪽 창.  꽂힌 창은 모래 아래 부분을 잘라 낸다.
    const drawSpear = s => {
      if (s.planted || (s.ground && !s.flying)) {
        gl.enable(gl.SCISSOR_TEST);
        const px = canvas.height / H, cut = s.planted ? s.ground : H;
        gl.scissor(0, Math.round((H - cut) * px), canvas.width, canvas.height);
      }
      sprite(1, [1719, 132], s.pos, s.half, s.R, 3, 0.008 * size, s.alpha === undefined ? 1 : s.alpha, 0);
      gl.disable(gl.SCISSOR_TEST);
      if (s.planted) blob(s.base[0], s.base[1] + 1, 34, 7, [0.80, 0.67, 0.42, 0.95]);          // 꽂힌 자리에 쌓인 모래
    };
    spears.forEach(s => { if (s && !s.front) drawSpear(s); });
    let heat = 0;
    THROWS.forEach(th => { const a = t - th.hitT; if (a > 0) heat = Math.max(heat, 0.5 * Math.exp(-a * 7)); });
    sprite(0, [1024, 1024], spos, [size / 2, size / 2], sR, 9, 0.045 * size, 1, heat);
    spears.forEach(s => { if (s && s.front) drawSpear(s); });

    // 3) 맞는 순간: 섬광, 퍼지는 먼지 고리, 튀는 청동 조각
    const verts = [];
    THROWS.forEach((th, n) => {
      const a = t - th.hitT;
      if (a <= 0 || a > 1.1) return;
      const k = D / (D - th.hit[2]), hx = th.hit[0], hy = th.hit[1], big = n === 3 ? 1.7 : 1;
      if (a < 0.30) blob(hx, hy, 150 * big * (0.5 + a * 3), 150 * big * (0.5 + a * 3), [1, 0.98, 0.86, 1 - a / 0.30], 1);
      if (a < 0.55) blob(hx, hy, (40 + 420 * a) * big, (40 + 420 * a) * big, [0.72, 0.55, 0.28, 0.55 * (1 - a / 0.55)], 2);
      if (a < 0.9) blob(hx - 20, hy + 20, 60 + 150 * a, 44 + 90 * a, [0.86, 0.76, 0.55, 0.40 * (1 - a / 0.9)]);
      for (const c of chips[n]) {
        const q = a / c.life; if (q >= 1) continue;
        const drag = (1 - Math.exp(-a * 2.2)) / 2.2, x = hx + c.vx * drag * big, y = hy + c.vy * drag * big + 520 * a * a;
        const vx = c.vx * Math.exp(-a * 2.2), vy = c.vy * Math.exp(-a * 2.2) + 1040 * a, sp2 = Math.hypot(vx, vy) || 1;
        const nx = -vy / sp2 * c.w, ny = vx / sp2 * c.w, tx = x - vx * 0.045, ty = y - vy * 0.045, al = (1 - q) * fade;
        const col = c.bright ? [1.0 * al, 0.96 * al, 0.80 * al, al] : [0.42 * al, 0.25 * al, 0.05 * al, al];
        for (const [px, py, aa] of [[x + nx, y + ny, 1], [x - nx, y - ny, 1], [tx, ty, 0], [x + nx, y + ny, 1], [tx, ty, 0], [x - nx, y - ny, 1]]) verts.push(px, py, col[0] * aa, col[1] * aa, col[2] * aa, col[3] * aa);
      }
      void k;
    });
    if (verts.length) {
      const buf = new Float32Array(verts.slice(0, 240 * 36));
      gl.useProgram(P.spark.p); gl.bindVertexArray(sparkVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, sparkBuffer); gl.bufferSubData(gl.ARRAY_BUFFER, 0, buf);
      gl.uniform2f(P.spark.u.uView, W, H);
      gl.drawArrays(gl.TRIANGLES, 0, buf.length / 6);
    }
    gl.bindVertexArray(null);

    caption.style.opacity = String(smooth((t - 9.9) / 0.6) * (1 - smooth((t - (LOOP - 1.3)) / 0.5)));
    owlPath.setAttribute("transform", `translate(${(-80 + ((t * 46) % 1500)).toFixed(1)} ${(150 + Math.sin(t * 0.9) * 14).toFixed(1)}) scale(1 ${(0.75 + 0.5 * Math.sin(t * 6)).toFixed(2)})`);
  }

  // ── 재생 제어: 밝은 테마이고, 움직임이 켜져 있고, 화면에 보일 때만 돈다 ──
  let frame = 0, visible = false, origin = 0;
  function loop(now) { render(((now - origin) / 1000) % LOOP); frame = requestAnimationFrame(loop); }
  function sync() {
    cancelAnimationFrame(frame); frame = 0;
    if (root.dataset.theme !== "light") return;
    build(); resize();
    if (!requested) {
      requested = true; let left = 2;
      const done = () => { if (--left === 0) { ready = true; sync(); } };
      images.shield.onload = images.spear.onload = done;
      images.shield.src = "assets/aegis-shield.webp"; images.spear.src = "assets/aegis-spear.webp";
    }
    if (!ready || failed) return;
    if (!gl) { try { setup(); } catch (error) { failed = true; console.warn("아레나 장면을 건너뜁니다:", error.message); return; } }
    if (root.dataset.motion === "on" && visible && !document.hidden) { origin = performance.now(); frame = requestAnimationFrame(loop); }
    else render(STILL);
  }
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); }, { threshold: 0.15 }).observe(frameBox);
  new MutationObserver(sync).observe(root, { attributes: true, attributeFilter: ["data-motion", "data-theme"] });
  new ResizeObserver(() => { resize(); if (gl && !frame && root.dataset.theme === "light") render(STILL); }).observe(frameBox);
  document.addEventListener("visibilitychange", sync);
  sync();
})();
