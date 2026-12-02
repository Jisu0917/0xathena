// AEGIS 인트로: 창과 방패가 부딪쳐 문장이 되고, 그 문장에서 데이터로 짜인 부엉이가 깨어나 화면 밖으로 날아든다.
// 그림 석 장(방패, 창, 부엉이)을 WebGL2에서 실제 3D 좌표로 움직이고 원근 투영한다. 외부 라이브러리는 쓰지 않는다.
(() => {
  const root = document.documentElement;
  const layer = document.querySelector(".intro-layer");
  const canvas = document.querySelector(".aegis-intro");
  const hud = document.querySelector(".intro-hud");
  const titleCard = document.querySelector(".intro-title");
  const skip = document.querySelector(".intro-skip");
  const replay = document.querySelector(".intro-replay");
  const page = document.querySelector(".page");
  const seal = document.querySelector(".athena-seal");
  if (!layer || !canvas || !replay || !skip) return;

  // ── 조절값 ───────────────────────────────────────────────
  // 페이지가 열리자마자 인트로가 화면을 덮으면 첫 화면의 소개·활동·근거가 가려진다.
  // 그래서 기본은 '버튼을 눌렀을 때만' 재생하고, 주소 끝에 ?intro 를 붙인 경우에만 자동으로 재생한다.
  const AUTOPLAY = new URLSearchParams(location.search).has("intro");
  const BODY_OPACITY = 0.40;   // 부엉이 어두운 깃털의 불투명도(낮을수록 더 비친다). 회로선과 눈은 항상 또렷하다.
  const PARTICLES = 22000;     // 부엉이를 이루는 데이터 입자 수
  const TC = 1.25;             // 창과 방패가 부딪치는 시각(초)
  const HIT_STOP = 0.10;       // 부딪친 순간 멈춰 서는 시간
  const T_SET = 2.30;          // 문장으로 맞물리는 시각
  const TF0 = 2.10, TF1 = 3.55;      // 입자가 부엉이로 모이는 구간
  const SCAN0 = 3.00, SCAN1 = 3.78;  // 주사선이 지나가며 형체가 굳는 구간
  const UNF0 = 3.15, UNF1 = 4.10;    // 날개를 펼치는 구간
  const TL = 4.55, TH = 5.75;        // 돌진 시작, 화면에 닿는 시각
  const TITLE0 = 5.95, TITLE1 = 7.45;
  const END = 7.80;
  const HIT_SCALE = 3.3;

  // 문장 그림(1254px 기준)에서 잰 창의 자리
  const SPEAR = { angle: -0.8021, dx: 25 / 1254, dy: -5 / 1254, half: [1719 / 1254 / 2, 132 / 1254 / 2] };

  const TERMINAL = [
    [0.12, "> ./aegis --init"],
    [0.42, "[ aspis ] bronze shield ........ loaded"],
    [0.72, "[ dory  ] bronze spear ......... loaded"],
    [TC + 0.02, "[ clash ] integrity check ...... PASS"],
    [TF0 + 0.05, "> summon glaux --from aegis"],
    [SCAN0, "[ glaux ] assembling " + PARTICLES.toLocaleString("en-US") + " nodes"],
    [UNF1 - 0.1, "[ glaux ] online"],
    [TL - 0.08, "> target --viewer"],
    [TH, "[ contact ]"],
  ];

  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const smooth = x => { x = clamp(x); return x * x * (3 - 2 * x); };
  const mix = (a, b, t) => a + (b - a) * t;
  const outCubic = x => 1 - Math.pow(1 - clamp(x), 3);
  const outBack = x => { x = clamp(x); const c = 1.55; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };
  const enabled = () => root.dataset.motion === "on" && !document.hidden;

  // ── 셰이더 ───────────────────────────────────────────────
  const CAMERA = `
  uniform vec2 uView, uVanish; uniform float uD;
  vec4 toClip(vec3 world, out float persp) {
    persp = uD / max(uD - world.z, uD * 0.045);              // 카메라에 가까울수록 급격히 커진다
    vec2 scr = uVanish + (world.xy - uVanish) * persp;
    return vec4(scr.x / uView.x * 2.0 - 1.0, 1.0 - scr.y / uView.y * 2.0, 0.0, 1.0);
  }`;

  // 부엉이 그림 좌표(x -0.5~0.5, y -1/3~1/3)를 날갯짓이 반영된 3D 좌표로 바꾼다. 메시와 입자가 함께 쓴다.
  const OWL_POSE = `
  uniform vec3 uCenter;
  uniform float uW, uPhase, uFlap, uFlare, uPitch, uRoll, uFold;
  vec3 owlWorld(vec2 a) {
    vec2 p = a; float z = 0.0;
    float side = p.x < 0.0 ? -1.0 : 1.0;
    vec2 sh = vec2(side * 0.10, -0.045);                      // 어깨
    float d = (p.x - sh.x) * side, e = p.y - sh.y;
    float tail = smoothstep(0.055, 0.105, p.y);               // 꼬리와 다리는 날개와 함께 움직이지 않는다
    float wgt = smoothstep(0.0, 0.11, d) * (1.0 - tail);
    float s = clamp(d / 0.40, 0.0, 1.0);
    float ph = uPhase - 1.15 * s;                             // 날개 끝은 조금 늦게 따라온다
    float th = wgt * (mix(uFlap * (0.38 * sin(ph) - 0.07), 0.50, uFlare) * (0.5 + 0.8 * s) - uFold * (0.50 + 0.70 * s));
    float c = cos(th), sn = sin(th);
    p = vec2(sh.x + side * (d * c + e * sn), sh.y + (e * c - d * sn));
    z += wgt * pow(s, 1.3) * (mix(uFlap * 0.12 * -cos(ph) + 0.02, 0.14, uFlare) + uFold * 0.10);
    z += (min(p.y, 0.15) - 0.7 * max(p.y - 0.15, 0.0)) * sin(uPitch);   // 몸을 세우면 발톱이 앞으로 나온다
    p.y *= cos(uPitch);
    float cr = cos(uRoll), sr = sin(uRoll);
    p = vec2(p.x * cr - p.y * sr, p.x * sr + p.y * cr);
    return uCenter + vec3(p, z) * uW;
  }`;

  const OWL_VS = `#version 300 es
  in vec2 aPos; out vec2 vUv;
  ${CAMERA} ${OWL_POSE}
  void main() { float k; gl_Position = toClip(owlWorld(aPos), k); vUv = aPos * vec2(1.0, 1.5) + 0.5; }`;

  const OWL_FS = `#version 300 es
  precision highp float;
  uniform sampler2D uTex;
  uniform float uBlur, uAlpha, uBody, uNear, uTime, uScan, uEyes, uDpr;
  in vec2 vUv; out vec4 o;
  void main() {
    vec4 t = texture(uTex, vUv, uBlur);
    vec3 col = t.a > 0.002 ? t.rgb / t.a : vec3(0.0);
    float lum = dot(col, vec3(0.299, 0.587, 0.114));
    float line = smoothstep(0.30, 0.70, lum);                 // 밝은 회로선
    float r = length((vUv - vec2(0.5, 0.53)) * vec2(1.5, 1.0));
    float pulse = pow(0.5 + 0.5 * sin(r * 34.0 - uTime * 5.5), 3.0);
    col += line * pulse * vec3(0.10, 0.32, 0.46) * (0.6 + uNear);
    vec2 q = (vUv - vec2(0.5005, 0.3685)) * vec2(1.5, 1.0);
    float eyes = exp(-dot(q - vec2(0.0655, 0.0), q - vec2(0.0655, 0.0)) / 0.00050)
               + exp(-dot(q + vec2(0.0655, 0.0), q + vec2(0.0655, 0.0)) / 0.00050);
    col += eyes * vec3(0.30, 0.85, 1.0) * uEyes;
    float a = t.a * mix(uBody, 1.0, max(line, clamp(eyes * uEyes, 0.0, 1.0)));
    a *= 0.90 + 0.10 * sin(gl_FragCoord.y / uDpr * 2.2 + uTime * 9.0);     // 홀로그램 주사선
    // 위에서 아래로 훑는 주사선이 지나간 곳만 형체가 굳는다
    float edge = exp(-pow((vUv.y - uScan) / 0.010, 2.0));
    a *= 1.0 - smoothstep(uScan - 0.004, uScan + 0.004, vUv.y);
    a = a * uAlpha;
    o = vec4(col * a, a) + vec4(vec3(0.45, 0.95, 1.0) * edge * t.a * uAlpha, 0.0);
  }`;

  const POINT_VS = `#version 300 es
  in vec2 aUv; in vec4 aSeed; in vec3 aCol;
  uniform float uForm, uBurst, uTime, uPt, uDpr, uPAlpha;
  uniform vec3 uSrc;
  out vec3 vCol; out float vSize, vGlyph, vA;
  ${CAMERA} ${OWL_POSE}
  void main() {
    vec3 target = owlWorld(aUv);
    // 문장에서 솟아 소용돌이치며 제자리를 찾아간다
    float k = clamp((uForm * 1.75 - aSeed.x * 0.75), 0.0, 1.0);
    k = k * k * (3.0 - 2.0 * k);
    float ang = aSeed.y * 6.2832 + k * 5.5 + uTime * 0.6;
    vec3 swirl = vec3(cos(ang), -0.35, sin(ang)) * uW * (0.10 + 0.32 * aSeed.z) * sin(k * 3.1416);
    vec3 start = uSrc + vec3((aSeed.y - 0.5), (aSeed.w - 0.5), 0.0) * uW * 0.10;
    vec3 world = mix(start, target, k) + swirl;
    world.xy += (1.0 - uBurst) * k * vec2(sin(uTime * 3.0 + aSeed.x * 40.0), cos(uTime * 2.6 + aSeed.y * 40.0)) * uW * 0.0016;
    // 닿는 순간 산산이 흩어져 카메라를 스쳐 지나간다
    float b = uBurst;
    vec3 vel = vec3((aSeed.x - 0.5) * 2.6, (aSeed.y - 0.5) * 1.9 - 0.15, 0.0) * uW * 0.8 + vec3(0.0, 0.0, (0.10 + aSeed.z * aSeed.z * 1.5) * uD);
    world += vel * (1.0 - exp(-b * 2.6)) + vec3(0.0, 1.0, 0.0) * uW * 0.9 * b * b;
    float persp;
    gl_Position = toClip(world, persp);
    if (world.z > uD * 0.93) gl_Position = vec4(3.0, 3.0, 0.0, 1.0);
    vSize = min(uPt * persp * (0.55 + 0.9 * aSeed.w) * uDpr, 44.0 * uDpr);
    gl_PointSize = max(vSize, 1.0);
    vGlyph = mod(floor(aSeed.y * 16.0 + floor(uTime * (2.0 + 7.0 * aSeed.z))), 16.0);
    vCol = aCol;
    vA = uPAlpha * smoothstep(0.0, 0.08, k) * (0.55 + 0.45 * sin(uTime * 7.0 + aSeed.x * 60.0) * 0.5 + 0.2);
  }`;

  const POINT_FS = `#version 300 es
  precision highp float;
  uniform sampler2D uAtlas; uniform float uDpr;
  in vec3 vCol; in float vSize, vGlyph, vA; out vec4 o;
  void main() {
    vec2 pc = gl_PointCoord;
    float dotA = 1.0 - smoothstep(0.15, 0.5, length(pc - 0.5));
    // 충분히 크게 보이는 입자는 16진수 글자로 그린다
    float gx = (pc.x - 0.5) * 1.5 + 0.5;
    float glyph = gx > 0.0 && gx < 1.0 ? texture(uAtlas, vec2((vGlyph + gx) / 16.0, pc.y)).a : 0.0;
    float a = mix(dotA, glyph, smoothstep(7.0, 12.0, vSize / uDpr)) * vA;
    o = vec4((vCol * 1.15 + 0.12) * a, a * 0.35);
  }`;

  const SPRITE_VS = `#version 300 es
  in vec2 aQ; uniform vec3 uPos; uniform vec2 uHalf; uniform mat3 uR; uniform float uZ;
  out vec2 vUv;
  ${CAMERA}
  void main() {
    float k; gl_Position = toClip(uPos + uR * vec3(aQ * uHalf, uZ), k);
    vUv = aQ * vec2(0.5, 0.5) + 0.5;
  }`;

  // 그림의 밝기 변화를 요철로 보고 다시 빛을 비춰, 돌 때마다 청동 표면의 광택이 움직이게 한다.
  const SPRITE_FS = `#version 300 es
  precision highp float;
  uniform sampler2D uTex; uniform vec2 uTexel; uniform mat3 uR; uniform vec3 uLight;
  uniform float uShade, uAlpha, uHeat, uCharge, uTime, uCut, uBlur;
  in vec2 vUv; out vec4 o;
  const vec3 LUM = vec3(0.299, 0.587, 0.114);
  void main() {
    vec4 t = texture(uTex, vUv, uBlur);
    if (t.a < 0.004) discard;
    vec3 base = t.rgb / t.a;
    float l0 = dot(base, LUM);
    float lx = dot(texture(uTex, vUv + vec2(uTexel.x, 0.0)).rgb - texture(uTex, vUv - vec2(uTexel.x, 0.0)).rgb, LUM);
    float ly = dot(texture(uTex, vUv + vec2(0.0, uTexel.y)).rgb - texture(uTex, vUv - vec2(0.0, uTexel.y)).rgb, LUM);
    vec3 n = normalize(uR * vec3(-lx * 5.0, -ly * 5.0, 1.0));
    float diff = max(dot(n, uLight), 0.0);
    float spec = pow(max(dot(n, normalize(uLight + vec3(0.0, 0.0, 1.0))), 0.0), 26.0);
    vec3 col = base * (0.46 + 0.82 * diff) + vec3(1.0, 0.86, 0.58) * spec * (0.20 + l0) * 0.75;
    col *= uShade;
    col += uHeat * vec3(1.0, 0.70, 0.36) * (0.30 + l0);
    float edge = smoothstep(0.30, 1.0, length(vec2(lx, ly)) * 6.0);
    col += uCharge * vec3(0.10, 0.62, 0.95) * edge * (0.55 + 0.45 * sin(vUv.y * 30.0 + vUv.x * 7.0 - uTime * 6.0));
    float a = (uCut > 0.5 ? step(0.5, t.a) : t.a) * uAlpha;
    o = vec4(col * a, a);
  }`;

  const FX_VS = `#version 300 es
  in vec2 aQ; uniform vec2 uView; out vec2 vPx;
  void main() { vPx = (aQ * 0.5 + 0.5) * uView; vPx.y = uView.y - vPx.y; gl_Position = vec4(aQ, 0.0, 1.0); }`;

  const FX_FS = `#version 300 es
  precision highp float;
  uniform int uPass;
  uniform vec2 uView, uRayC;
  uniform float uTime, uDim, uRain, uRay, uBars;
  uniform sampler2D uAtlas;
  uniform vec4 uRingA, uRingB, uFlash;   // 고리: xy 중심, z 진행(음수면 없음), w 색(0 청동, 1 푸른빛)
  uniform vec3 uReticle;                 // 반지름, 세기, 회전
  in vec2 vPx; out vec4 o;
  float hash(float n) { return fract(sin(n * 127.1) * 43758.5453); }
  float hash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash2(i), hash2(i + vec2(1, 0)), f.x), mix(hash2(i + vec2(0, 1)), hash2(i + vec2(1, 1)), f.x), f.y);
  }
  vec3 ring(vec4 r, float m) {
    if (r.z < 0.0) return vec3(0.0);
    float d = length(vPx - r.xy), fade = (1.0 - r.z) * (1.0 - r.z);
    float band = exp(-pow((d - r.z * m * 0.9) / (10.0 + 60.0 * r.z), 2.0));
    float core = exp(-d * d / (0.05 * m * m)) * fade * (1.0 - r.z);
    return mix(vec3(1.0, 0.78, 0.45), vec3(0.35, 0.85, 1.0), r.w) * (band * fade * 0.6 + core * 0.5);
  }
  void main() {
    float m = max(uView.x, uView.y);
    vec2 c = (vPx - uView * 0.5) / (uView * 0.5);
    if (uPass == 0) {
      // 무대를 어둡게 깔고, 가장자리에 코드 비를 내리고, 부엉이 뒤로 빛줄기를 편다.
      float a = uDim * (0.91 + 0.09 * smoothstep(0.1, 1.15, length(c)));
      vec3 rgb = vec3(0.006, 0.013, 0.028) * a;
      if (uRain > 0.001) {
        vec2 cell = vec2(13.0, 19.0);
        float col = floor(vPx.x / cell.x), row = floor(vPx.y / cell.y);
        float rows = uView.y / cell.y;
        float head = fract(hash(col * 7.13) + uTime * (0.10 + 0.22 * hash(col * 1.37))) * (rows + 26.0) - 6.0;
        float dist = head - row;
        float trail = dist >= 0.0 ? exp(-dist * 0.17) : 0.0;
        float g = floor(hash2(vec2(col, row + floor(uTime * 3.0 + hash(col) * 5.0))) * 16.0);
        vec2 uv = fract(vPx / cell);
        float glyph = textureLod(uAtlas, vec2((g + clamp((uv.x - 0.06) / 0.88, 0.0, 1.0)) / 16.0, uv.y), 1.0).a;   // 칸 경계에서 흐린 단계가 잡히지 않게 고정
        float side = smoothstep(0.30, 0.98, abs(c.x));                 // 가운데 무대는 비운다
        vec3 tint = mix(vec3(0.08, 0.62, 0.86), vec3(0.75, 1.0, 1.0), step(dist, 0.5) * step(0.0, dist));
        rgb += tint * glyph * trail * uRain * (0.07 + 0.55 * side);
      }
      if (uRay > 0.001) {
        vec2 d = vPx - uRayC; float len = length(d) / m; vec2 dir = d / max(length(d), 1.0);
        float n = noise(dir * 5.0 + uTime * 0.22) * noise(dir * 13.0 - uTime * 0.31 + 7.0);
        float rays = pow(n, 1.35) * exp(-len * 2.7) * 3.4 + exp(-len * len * 22.0) * 0.40;
        rgb += vec3(0.08, 0.50, 1.0) * rays * uRay;
      }
      o = vec4(rgb, a);
      return;
    }
    vec3 rgb = ring(uRingA, m) + ring(uRingB, m);
    rgb += uFlash.rgb * uFlash.a * (1.0 - 0.45 * length(c));
    if (uReticle.y > 0.001) {                                           // 보는 사람을 겨누는 조준환
      vec2 d = vPx - uView * 0.5; float len = length(d);
      float ang = atan(d.y, d.x) + uReticle.z;
      float band = exp(-pow((len - uReticle.x) / 1.4, 2.0)) * step(0.12, fract(ang / 1.5708 + 0.06));
      float tick = exp(-pow((len - uReticle.x * 1.09) / (uReticle.x * 0.045), 2.0)) * smoothstep(0.985, 1.0, abs(cos(ang * 2.0)));
      rgb += vec3(0.35, 0.90, 1.0) * (band + tick) * uReticle.y;
    }
    float bar = step(vPx.y, uBars) + step(uView.y - uBars, vPx.y);     // 영화처럼 위아래를 닫는다
    o = mix(vec4(rgb, 0.0), vec4(0.0, 0.0, 0.0, 1.0), clamp(bar, 0.0, 1.0));
  }`;

  const SPARK_VS = `#version 300 es
  in vec2 aP; in vec4 aC; uniform vec2 uView; out vec4 vC;
  void main() { vC = aC; gl_Position = vec4(aP.x / uView.x * 2.0 - 1.0, 1.0 - aP.y / uView.y * 2.0, 0.0, 1.0); }`;
  const SPARK_FS = `#version 300 es
  precision highp float; in vec4 vC; out vec4 o; void main() { o = vC; }`;

  // ── WebGL 준비 ───────────────────────────────────────────
  let gl = null, P = {}, vao = {}, tex = {}, owlIndexCount = 0, sparkBuffer = null;
  const images = { owl: new Image(), shield: new Image(), spear: new Image() };
  let frame = 0, ready = false, introduced = false, failed = false, running = false, requested = false;

  function program(vs, fs) {
    const make = (type, src) => {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src); gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));
      return sh;
    };
    const p = gl.createProgram();
    gl.attachShader(p, make(gl.VERTEX_SHADER, vs));
    gl.attachShader(p, make(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {};
    for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) {
      const name = gl.getActiveUniform(p, i).name;
      u[name] = gl.getUniformLocation(p, name);
    }
    return { p, u };
  }

  function texture(source, unit) {
    const t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }

  function attribute(prog, name, size, stride, offset) {
    const loc = gl.getAttribLocation(prog.p, name);
    if (loc < 0) return;
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride * 4, offset * 4);
  }

  function setup() {
    gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: true });
    if (!gl) throw new Error("WebGL2 unavailable");
    P.owl = program(OWL_VS, OWL_FS);
    P.point = program(POINT_VS, POINT_FS);
    P.sprite = program(SPRITE_VS, SPRITE_FS);
    P.fx = program(FX_VS, FX_FS);
    P.spark = program(SPARK_VS, SPARK_FS);

    // 부엉이 격자
    const NX = 80, NY = 44, pos = [], idx = [];
    for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) pos.push(i / NX - 0.5, (j / NY - 0.5) * 2 / 3);
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
      const a = j * (NX + 1) + i, b = a + 1, c = a + NX + 1, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
    owlIndexCount = idx.length;
    vao.owl = gl.createVertexArray(); gl.bindVertexArray(vao.owl);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(pos), gl.STATIC_DRAW);
    attribute(P.owl, "aPos", 2, 2, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);

    // 부엉이 그림에서 밝은 곳 위주로 입자 자리를 뽑는다
    const sw = 384, shh = 256, probe = document.createElement("canvas");
    probe.width = sw; probe.height = shh;
    const pc = probe.getContext("2d", { willReadFrequently: true });
    pc.drawImage(images.owl, 0, 0, sw, shh);
    const px = pc.getImageData(0, 0, sw, shh).data, data = new Float32Array(PARTICLES * 9);
    for (let n = 0, guard = 0; n < PARTICLES && guard < PARTICLES * 400; guard++) {
      const x = Math.random() * sw, y = Math.random() * shh, i = ((y | 0) * sw + (x | 0)) * 4;
      const a = px[i + 3] / 255, lum = (0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]) / 255;
      if (Math.random() > a * (0.10 + 0.90 * Math.pow(lum, 1.6))) continue;
      const o = n++ * 9;
      data[o] = x / sw - 0.5; data[o + 1] = (y / shh - 0.5) * 2 / 3;
      data[o + 2] = Math.random(); data[o + 3] = Math.random(); data[o + 4] = Math.random(); data[o + 5] = Math.random();
      data[o + 6] = px[i] / 255; data[o + 7] = px[i + 1] / 255; data[o + 8] = px[i + 2] / 255;
    }
    vao.point = gl.createVertexArray(); gl.bindVertexArray(vao.point);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    attribute(P.point, "aUv", 2, 9, 0); attribute(P.point, "aSeed", 4, 9, 2); attribute(P.point, "aCol", 3, 9, 6);

    // 사각형 하나를 방패, 창, 화면 효과가 함께 쓴다
    vao.quad = gl.createVertexArray(); gl.bindVertexArray(vao.quad);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    attribute(P.sprite, "aQ", 2, 2, 0); attribute(P.fx, "aQ", 2, 2, 0);

    vao.spark = gl.createVertexArray(); gl.bindVertexArray(vao.spark);
    sparkBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, sparkBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, 260 * 6 * 6 * 4, gl.DYNAMIC_DRAW);
    attribute(P.spark, "aP", 2, 6, 0); attribute(P.spark, "aC", 4, 6, 2);
    gl.bindVertexArray(null);

    // 16진수 글자판
    const atlas = document.createElement("canvas");
    atlas.width = 16 * 32; atlas.height = 48;
    const ac = atlas.getContext("2d");
    ac.fillStyle = "#fff"; ac.textAlign = "center"; ac.textBaseline = "middle";
    ac.font = "700 40px ui-monospace, Consolas, 'Courier New', monospace";
    "0123456789ABCDEF".split("").forEach((ch, i) => ac.fillText(ch, i * 32 + 16, 26));

    tex.owl = texture(images.owl, 0);
    tex.shield = texture(images.shield, 1);
    tex.spear = texture(images.spear, 2);
    tex.atlas = texture(atlas, 3);

    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }

  // x, y, z 순서로 도는 회전 행렬(열 우선). 화면 좌표라 y는 아래가 +, z는 보는 사람 쪽이 +.
  function rotation(ax, ay, az) {
    const cx = Math.cos(ax), sx = Math.sin(ax), cy = Math.cos(ay), sy = Math.sin(ay), cz = Math.cos(az), sz = Math.sin(az);
    return [
      cy * cz, sx * sy * cz + cx * sz, -cx * sy * cz + sx * sz,
      -cy * sz, -sx * sy * sz + cx * cz, cx * sy * sz + sx * cz,
      sy, -sx * cy, cx * cy,
    ];
  }
  const apply = (m, v) => [m[0] * v[0] + m[3] * v[1] + m[6] * v[2], m[1] * v[0] + m[4] * v[1] + m[7] * v[2], m[2] * v[0] + m[5] * v[1] + m[8] * v[2]];
  const multiply = (a, b) => { const o = []; for (let c = 0; c < 3; c++) { const v = apply(a, [b[c * 3], b[c * 3 + 1], b[c * 3 + 2]]); o.push(v[0], v[1], v[2]); } return o; };

  function finish(instant) {
    cancelAnimationFrame(frame);
    frame = 0;
    if (!running && layer.hidden) return;
    running = false;
    root.classList.remove("intro-running");
    skip.hidden = true;
    if (page) page.style.transform = "";
    if (seal) seal.style.opacity = "";
    canvas.style.transform = "";
    const done = () => {
      layer.hidden = true; layer.classList.remove("is-leaving");
      hud.textContent = ""; titleCard.style.opacity = "0";
      if (gl) { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
    };
    if (instant) done(); else { layer.classList.add("is-leaving"); setTimeout(done, 260); }
  }

  function play() {
    if (!enabled() || !ready || failed) return;
    finish(true);
    if (!gl) {
      try { setup(); } catch (error) { failed = true; replay.hidden = true; console.warn("인트로를 건너뜁니다:", error.message); return; }
    }
    introduced = true; running = true;
    replay.textContent = "인트로 다시 보기";
    replay.classList.remove("is-fresh");
    window.scrollTo(0, 0);

    const w = window.innerWidth, h = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
    layer.hidden = false; layer.classList.remove("is-leaving");
    root.classList.add("intro-running");
    skip.hidden = false;

    const D = 0.95 * h, vx = w / 2, vy = h / 2;
    const toWorld = (sx, sy, z) => [vx + (sx - vx) * (D - z) / D, vy + (sy - vy) * (D - z) / D, z];
    const E1 = Math.min(0.50 * h, 0.62 * w), E2 = E1 * 0.62;          // 문장 크기: 충돌 때, 부엉이 아래에 놓일 때
    const Wp = Math.min(Math.max(0.60 * w, Math.min(0.95 * w, 520)), 1.12 * h);   // 부엉이 폭
    const owlAt = [w * 0.5, h * 0.385], crestAt = [w * 0.5, h * 0.715], clashAt = [w * 0.5 - 0.02 * E1, h * 0.52];
    const zHit = D * (1 - 1 / HIT_SCALE);
    const rect = seal ? seal.getBoundingClientRect() : null;
    const home = rect && rect.width > 8 && rect.bottom > 0 && rect.top < h
      ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2, size: rect.width } : null;
    const light = (() => { const v = [-0.38, -0.56, 0.74], n = Math.hypot(...v); return v.map(x => x / n); })();
    const unit = h / 768;
    let sparks = [], sparked = false, last = 0;
    const titleText = Array.from(titleCard.dataset.text || titleCard.textContent);
    const glyphs = "ΑΒΓΔΘΛΞΠΣΦΨΩ0123456789ABCDEF#%&";
    const start = performance.now();

    function sprite(texUnit, size, world, half, R, layers, thick, opt) {
      const U = P.sprite.u;
      gl.uniform1i(U.uTex, texUnit);
      gl.uniform2f(U.uTexel, 1.6 / size[0], 1.6 / size[1]);
      gl.uniform3f(U.uPos, world[0], world[1], world[2]);
      gl.uniform2f(U.uHalf, half[0], half[1]);
      gl.uniformMatrix3fv(U.uR, false, R);
      gl.uniform1f(U.uHeat, opt.heat || 0);
      gl.uniform1f(U.uCharge, opt.charge || 0);
      gl.uniform1f(U.uBlur, opt.blur || 0);
      for (let i = 0; i < layers; i++) {
        const back = layers > 1 ? 1 - i / (layers - 1) : 0;           // 뒤쪽 겹부터 그려 두께를 만든다
        gl.uniform1f(U.uZ, -thick * back);
        gl.uniform1f(U.uShade, back > 0 ? 0.26 + 0.30 * (1 - back) : 1);
        gl.uniform1f(U.uCut, back > 0 ? 1 : 0);
        gl.uniform1f(U.uAlpha, opt.alpha === undefined ? 1 : opt.alpha);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
    }

    function draw(now) {
      const t = (now - start) / 1000;
      if (t >= END || !enabled()) { finish(t >= END); return; }
      const dt = Math.min(0.05, Math.max(0, t - last)); last = t;

      // ── 1막: 창과 방패 ──
      const ts = t < TC ? t : t < TC + HIT_STOP ? TC : t - HIT_STOP;   // 부딪친 순간 잠깐 멈춘다
      const u1 = clamp((ts - 0.30) / (TC - 0.30));
      const after = Math.max(0, ts - TC), lock = clamp(after / (T_SET - HIT_STOP - TC));
      const contact = [clashAt[0] + 0.10 * E1, h * 0.50];
      // 부엉이가 나타나면 문장은 아래로 내려가 받침이 되고, 돌진할 때 페이지의 제자리로 돌아간다
      const settle = smooth((t - (T_SET - 0.15)) / 0.85);
      let crest = { x: mix(clashAt[0] + 0.02 * E1, crestAt[0], settle), y: mix(clashAt[1], crestAt[1], settle), size: mix(E1, E2, settle), alpha: 1 };
      const goHome = outCubic((t - (TL - 0.25)) / 0.95);
      if (goHome > 0) {
        if (home) { crest.x = mix(crest.x, home.x, goHome); crest.y = mix(crest.y, home.y, goHome); crest.size = mix(crest.size, home.size, goHome); crest.alpha = 1 - smooth((goHome - 0.9) / 0.1); }
        else crest.alpha = 1 - smooth(goHome / 0.6);
      }
      const sway = settle * Math.sin((t - T_SET) * 1.7) * 0.10 * (1 - goHome);

      // 방패: 왼쪽 먼 곳에서 비스듬히 날아와 정면을 향하고, 맞은 뒤 뒤로 젖혀졌다 돌아온다
      const recoil = Math.exp(-after * 5.0) * Math.cos(after * 15.0) * (after > 0 ? 1 : 0);
      const sIn = Math.pow(u1, 1.7);
      const shieldPos = after > 0
        ? toWorld(crest.x - 0.02 * crest.size - recoil * 0.055 * w, crest.y, -0.03 * D * recoil)
        : toWorld(mix(-0.30 * w, clashAt[0], sIn), mix(h * 0.44, clashAt[1], sIn), mix(-1.1 * D, 0, sIn));
      const shieldRot = after > 0
        ? rotation(0.10 * recoil, 0.42 * recoil + sway, 0.05 * recoil)
        : rotation(0.35 * (1 - u1), -1.22 * Math.pow(1 - u1, 0.8) - 0.20, -0.55 * (1 - u1));
      const crestRot = rotation(0, sway, 0);

      // 창: 오른쪽에서 창끝을 앞세워 찌르고, 튕겨 올라 한 바퀴 돌며 방패 뒤 제자리에 꽂힌다
      const pIn = Math.pow(u1, 2.3);
      const reach = SPEAR.half[0] * E1;
      const flip = outCubic(lock), slot = outBack(lock);
      const spearEnd = [crest.x + (SPEAR.dx - 0.02) * crest.size, crest.y + SPEAR.dy * crest.size];
      const spearScreen = after > 0
        ? [mix(contact[0] + reach, spearEnd[0], slot) + Math.sin(lock * Math.PI) * 0.05 * w, mix(contact[1], spearEnd[1], slot) - Math.sin(lock * Math.PI) * 0.16 * h]
        : [mix(w * 1.25 + reach, contact[0] + reach, pIn), mix(h * 0.46, contact[1], pIn)];
      const spearZ = after > 0 ? mix(0.02 * D, -0.07 * crest.size, smooth(lock * 1.6)) + Math.sin(lock * Math.PI) * 0.10 * D : mix(-0.5 * D, 0.02 * D, pIn);
      const spearAngle = after > 0 ? mix(Math.PI, Math.PI * 4 + SPEAR.angle, flip) : Math.PI + 0.05 * (1 - u1);
      const spearRot = multiply(crestRot, rotation(after > 0 ? 0.5 * Math.sin(lock * Math.PI) : 0, after > 0 ? 0.6 * Math.sin(lock * Math.PI * 2) * (1 - lock) : 0.25 * (1 - u1), spearAngle));
      const spearPos = toWorld(spearScreen[0], spearScreen[1], spearZ);
      const spearHalf = [SPEAR.half[0] * (after > 0 ? mix(E1, crest.size, lock) : E1), SPEAR.half[1] * (after > 0 ? mix(E1, crest.size, lock) : E1)];
      const spearBehind = after > 0 && lock > 0.42;

      // 불꽃
      if (!sparked && t >= TC) {
        sparked = true;
        for (let i = 0; i < 230; i++) {
          const ang = (Math.random() - 0.5) * 3.7 + (Math.random() < 0.25 ? Math.PI : 0), sp = (220 + Math.random() ** 1.6 * 1500) * unit;
          sparks.push({ x: contact[0], y: contact[1], vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 160 * unit, life: 0, max: 0.35 + Math.random() * 0.95, width: (0.45 + Math.random() * 1.0) * unit });
        }
      }
      const live = [];
      for (const s of sparks) {
        s.life += dt; if (s.life >= s.max) continue;
        s.vy += 1150 * unit * dt; s.vx *= 1 - 1.4 * dt; s.vy *= 1 - 1.0 * dt;
        s.x += s.vx * dt; s.y += s.vy * dt; live.push(s);
      }
      sparks = live;

      // ── 2막: 부엉이 ──
      const tp = Math.min(t, TH);                                      // 닿은 뒤에는 그 순간의 자세로 흩어진다
      const u = clamp((tp - TL) / (TH - TL)), wind = smooth((tp - (TL - 0.32)) / 0.32) * (1 - smooth(u * 5));
      const z = wind * -0.11 * D + zHit * Math.pow(u, 2.15);           // 뒤로 움찔했다가 점점 빠르게 덮쳐 온다
      const scale = D / (D - z), near = smooth((scale - 1) / 2.1);
      const flare = smooth((u - 0.74) / 0.26);
      const owlScreen = [owlAt[0] - Math.sin(u * Math.PI) * 0.035 * w, mix(owlAt[1] - wind * 0.03 * h, h * 0.50, smooth(u)) + Math.sin(t * 2.1) * 0.006 * h * (1 - u)];
      const launch = smooth((tp - (TL - 0.32)) / 0.32);
      // 숨 고르던 날갯짓이 가장 가까운 '날개를 든 자세'로 이어지게 해서, 돌진 직전에 파닥거리지 않게 한다
      const idleEnd = (TL - 0.32) * 2.8, raised = Math.PI / 2 + 6.2832 * Math.round((idleEnd - Math.PI / 2) / 6.2832);
      const owl = {
        center: toWorld(owlScreen[0], owlScreen[1], z),
        phase: tp < TL - 0.32 ? tp * 2.8 : mix(idleEnd, raised, launch) + 6.2832 * 1.78 * Math.max(0, tp - TL),
        flap: mix(0.24, 1 - 0.8 * flare, launch),
        flare, pitch: 0.55 * flare, roll: 0.09 * Math.sin(u * 6.2832),
        fold: Math.max(-0.10, 1 - outBack((t - UNF0) / (UNF1 - UNF0))),
      };
      const formed = clamp((t - TF0) / (TF1 - TF0)), scan = mix(0.04, 1.02, clamp((t - SCAN0) / (SCAN1 - SCAN0)));
      const hit = Math.max(0, t - TH), burst = Math.min(1.3, hit / 1.0);
      const owlAlpha = t < SCAN0 ? 0 : 1 - smooth(hit / 0.16);
      const awake = smooth((t - (UNF1 - 0.35)) / 0.5);                 // 눈에 불이 들어온다

      // ── 화면 전체 ──
      const dimIn = smooth(t / 0.45), dimOut = 1 - smooth((t - (END - 0.65)) / 0.6);
      const dim = 0.955 * dimIn * dimOut;
      if (seal) seal.style.opacity = goHome >= 0.9 ? "" : String(1 - dimIn);     // 페이지의 문장은 인트로의 문장이 돌아올 때까지 비워 둔다
      const impact = Math.max(0, t - TC), kick = (t >= TC ? Math.exp(-impact * 7) : 0) + (hit > 0 ? 1.25 * Math.exp(-hit * 6) : 0);
      const shake = [Math.sin(t * 61) * 9 * kick * unit, Math.cos(t * 49) * 7 * kick * unit];
      canvas.style.transform = kick > 0.01 ? `translate(${shake[0].toFixed(2)}px, ${shake[1].toFixed(2)}px) scale(1.035)` : "";
      if (page) page.style.transform = kick > 0.01 ? `translate(${(shake[0] * 0.6).toFixed(2)}px, ${(shake[1] * 0.6).toFixed(2)}px)` : "";

      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);

      // 1) 무대
      gl.useProgram(P.fx.p); gl.bindVertexArray(vao.quad);
      const F = P.fx.u;
      gl.uniform1i(F.uPass, 0);
      gl.uniform2f(F.uView, w, h);
      gl.uniform1f(F.uTime, t);
      gl.uniform1f(F.uDim, dim);
      gl.uniform1f(F.uRain, dimIn * (1 - smooth((t - TITLE0) / 0.9)));
      gl.uniform1i(F.uAtlas, 3);
      gl.uniform2f(F.uRayC, owlScreen[0], owlScreen[1] - 0.02 * h);
      gl.uniform1f(F.uRay, (0.25 * smooth((t - SCAN0) / 0.8) + 0.85 * awake) * (1 - 0.45 * smooth(u * 1.4)) * (1 - smooth(hit / 0.35)));
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      // 2) 문장 뒤에 꽂힌 창 → 부엉이 → 방패 → (아직 앞에 있는) 창
      const heat = t >= TC ? 0.48 * Math.exp(-impact * 4.5) : 0;
      const charge = smooth((t - (TF0 - 0.1)) / 0.7) * mix(1, 0.22, smooth((t - SCAN1) / 0.6)) * (1 - goHome);
      const drawSpear = () => {
        if (crest.alpha <= 0.002) return;
        gl.useProgram(P.sprite.p); gl.bindVertexArray(vao.quad);
        const U = P.sprite.u;
        gl.uniform2f(U.uView, w, h); gl.uniform2f(U.uVanish, vx, vy); gl.uniform1f(U.uD, D);
        gl.uniform3f(U.uLight, light[0], light[1], light[2]); gl.uniform1f(U.uTime, t);
        if (ts < TC && u1 > 0.3) {                                      // 찌르는 속도감: 잔상
          for (const [back, a] of [[0.16, 0.10], [0.08, 0.22]]) {
            const p2 = Math.pow(clamp(u1 - back), 2.3);
            sprite(2, [1719, 132], toWorld(mix(w * 1.25 + reach, contact[0] + reach, p2), mix(h * 0.46, contact[1], p2), mix(-0.5 * D, 0.02 * D, p2)), spearHalf, spearRot, 1, 0, { alpha: a, blur: 1.5 });
          }
        }
        sprite(2, [1719, 132], spearPos, spearHalf, spearRot, 3, 0.008 * crest.size, { alpha: crest.alpha, heat: heat * 0.9, charge: charge * 0.6 });
      };
      const drawShield = () => {
        if (crest.alpha <= 0.002) return;
        gl.useProgram(P.sprite.p); gl.bindVertexArray(vao.quad);
        const U = P.sprite.u;
        gl.uniform2f(U.uView, w, h); gl.uniform2f(U.uVanish, vx, vy); gl.uniform1f(U.uD, D);
        gl.uniform3f(U.uLight, light[0] + 0.25 * Math.sin(t * 1.3), light[1], light[2]); gl.uniform1f(U.uTime, t);
        const size = after > 0 ? crest.size : E1;
        sprite(1, [1024, 1024], shieldPos, [size / 2, size / 2], shieldRot, 9, 0.045 * size, { alpha: crest.alpha, heat, charge });
      };
      if (t > 0.28 && spearBehind) drawSpear();

      if (t >= TF0 && hit < 1.3) {
        const setPose = prog => {
          const U = prog.u;
          gl.uniform2f(U.uView, w, h); gl.uniform2f(U.uVanish, vx, vy); gl.uniform1f(U.uD, D);
          gl.uniform3f(U.uCenter, owl.center[0], owl.center[1], owl.center[2]);
          gl.uniform1f(U.uW, Wp); gl.uniform1f(U.uPhase, owl.phase); gl.uniform1f(U.uFlap, owl.flap);
          gl.uniform1f(U.uFlare, owl.flare); gl.uniform1f(U.uPitch, owl.pitch); gl.uniform1f(U.uRoll, owl.roll); gl.uniform1f(U.uFold, owl.fold);
        };
        if (owlAlpha > 0.002) {
          gl.useProgram(P.owl.p); gl.bindVertexArray(vao.owl);
          setPose(P.owl);
          const U = P.owl.u;
          gl.uniform1i(U.uTex, 0);
          gl.uniform1f(U.uBlur, Math.max(0, Math.log2(scale) - 1.3) * 0.9);
          gl.uniform1f(U.uAlpha, owlAlpha);
          gl.uniform1f(U.uBody, Math.min(1, BODY_OPACITY + 0.42 * near));   // 코앞에서는 실체감 있게
          gl.uniform1f(U.uNear, near); gl.uniform1f(U.uTime, t); gl.uniform1f(U.uScan, scan);
          gl.uniform1f(U.uEyes, 0.12 + 0.75 * awake + 0.9 * near); gl.uniform1f(U.uDpr, dpr);
          gl.drawElements(gl.TRIANGLES, owlIndexCount, gl.UNSIGNED_SHORT, 0);
        }
        gl.useProgram(P.point.p); gl.bindVertexArray(vao.point);
        setPose(P.point);
        const U = P.point.u, src = toWorld(crest.x, crest.y - 0.10 * crest.size, 0.02 * D);
        gl.uniform1i(U.uAtlas, 3);
        gl.uniform3f(U.uSrc, src[0], src[1], src[2]);
        gl.uniform1f(U.uForm, formed); gl.uniform1f(U.uBurst, burst); gl.uniform1f(U.uTime, t);
        gl.uniform1f(U.uPt, 2.3 * unit + 1.0); gl.uniform1f(U.uDpr, dpr);
        gl.uniform1f(U.uPAlpha, hit > 0 ? 0.72 * (1 - smooth((burst - 0.75) / 0.5)) : mix(1, 0.42, smooth((t - SCAN0) / 0.9)) * (1 - 0.45 * near));
        gl.drawArrays(gl.POINTS, 0, PARTICLES);
      }

      if (t > 0.28) { drawShield(); if (!spearBehind) drawSpear(); }

      // 3) 불꽃
      if (sparks.length) {
        const buf = new Float32Array(sparks.length * 36); let o = 0;
        for (const s of sparks) {
          const k = s.life / s.max, sp = Math.hypot(s.vx, s.vy) || 1, nx = -s.vy / sp * s.width, ny = s.vx / sp * s.width;
          const tx = s.x - s.vx * 0.06, ty = s.y - s.vy * 0.06, e = (1 - k) * (1 - k) * 1.5;
          const c = [e, e * mix(0.95, 0.42, k), e * mix(0.78, 0.10, k), 0];
          const c0 = [0, 0, 0, 0];
          const v = [[s.x + nx, s.y + ny, c], [s.x - nx, s.y - ny, c], [tx, ty, c0], [s.x + nx, s.y + ny, c], [tx, ty, c0], [s.x - nx, s.y - ny, c]];
          for (const [x, y, col] of v) { buf[o++] = x; buf[o++] = y; buf[o++] = col[0]; buf[o++] = col[1]; buf[o++] = col[2]; buf[o++] = col[3]; }
        }
        gl.useProgram(P.spark.p); gl.bindVertexArray(vao.spark);
        gl.bindBuffer(gl.ARRAY_BUFFER, sparkBuffer);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, buf.subarray(0, Math.min(buf.length, 260 * 36)));
        gl.uniform2f(P.spark.u.uView, w, h);
        gl.drawArrays(gl.TRIANGLES, 0, Math.min(sparks.length, 260) * 6);
      }

      // 4) 충격 고리, 섬광, 조준환, 위아래 띠
      gl.useProgram(P.fx.p); gl.bindVertexArray(vao.quad);
      gl.uniform1i(F.uPass, 1);
      gl.uniform4f(F.uRingA, contact[0], contact[1], t >= TC && impact < 0.8 ? impact / 0.8 : -1, 0);
      gl.uniform4f(F.uRingB, w * 0.5, h * 0.60, hit > 0 && hit < 0.9 ? hit / 0.9 : -1, 1);
      const flashWarm = t >= TC ? 0.24 * Math.exp(-impact * 9) : 0, flashCool = hit > 0 ? 0.30 * Math.exp(-hit * 7) : 0;
      gl.uniform4f(F.uFlash, flashWarm > flashCool ? 1.0 : 0.45, flashWarm > flashCool ? 0.80 : 0.85, flashWarm > flashCool ? 0.52 : 1.0, Math.max(flashWarm, flashCool));
      gl.uniform3f(F.uReticle, mix(0.46, 0.10, Math.pow(u, 1.5)) * h, 0.55 * smooth((t - (TL - 0.1)) / 0.25) * (1 - smooth(hit / 0.12)), t * 0.9);
      gl.uniform1f(F.uBars, 0.072 * h * dimIn * dimOut);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.bindVertexArray(null);

      // ── 글자 ──
      let text = "";
      for (const [at, line] of TERMINAL) {
        if (t < at) break;
        const n = Math.floor((t - at) * 95);
        text += line.slice(0, n) + (n < line.length ? "▮" : "") + "\n";
      }
      if (hud.textContent !== text) hud.textContent = text;
      hud.style.opacity = String(dimIn * (1 - smooth((t - TITLE0) / 0.4)));
      const tt = t - TITLE0;
      if (tt > 0) {
        const solved = (tt - 0.1) / 0.75 * titleText.length;                 // 암호가 풀리듯 왼쪽부터 제 글자가 된다
        titleCard.textContent = titleText.map((ch, i) => i < solved || ch === " " || ch === "," || ch === "." ? ch : glyphs[(Math.random() * glyphs.length) | 0]).join("");
        titleCard.style.opacity = String(smooth(tt / 0.3) * (1 - smooth((t - (TITLE1 - 0.4)) / 0.4)));
      } else titleCard.style.opacity = "0";

      frame = requestAnimationFrame(draw);
    }
    frame = requestAnimationFrame(draw);
  }

  function sync() {
    replay.hidden = !enabled() || !ready || failed;
    if (!enabled()) { finish(true); return; }
    if (!requested) {
      requested = true;
      let left = 3;
      const loaded = () => { if (--left === 0) { ready = true; sync(); } };
      images.owl.onload = images.shield.onload = images.spear.onload = loaded;
      images.owl.src = "assets/owl-approach.webp";
      images.shield.src = "assets/aegis-shield.webp";
      images.spear.src = "assets/aegis-spear.webp";
    }
    if (AUTOPLAY && ready && !introduced && window.scrollY < 40) play();
  }

  replay.addEventListener("click", play);
  skip.addEventListener("click", () => finish(false));
  document.addEventListener("keydown", event => { if (event.key === "Escape" && running) finish(false); });
  window.addEventListener("wheel", () => { if (running) finish(false); }, { passive: true });
  window.addEventListener("touchmove", () => { if (running) finish(false); }, { passive: true });
  canvas.addEventListener("webglcontextlost", event => { event.preventDefault(); finish(true); gl = null; failed = true; });
  document.addEventListener("visibilitychange", sync);
  window.addEventListener("pagehide", () => finish(true));
  window.addEventListener("resize", () => { if (running) finish(true); });
  new MutationObserver(sync).observe(root, { attributes: true, attributeFilter: ["data-motion"] });
  sync();
})();
