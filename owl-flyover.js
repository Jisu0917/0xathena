// 배너 속 부엉이가 날아올라 화면 밖(보는 사람 쪽)으로 다가오는 연출.
// 그림 한 장을 격자 메시로 쪼개 실제 3D 좌표에서 날개를 접고, 원근 투영으로 그린다(WebGL2).
(() => {
  const canvas = document.querySelector(".owl-flyover");
  const replay = document.querySelector(".owl-replay");
  const hero = document.querySelector(".aegis");
  const page = document.querySelector(".page");
  const root = document.documentElement;
  if (!canvas || !hero || !replay) return;

  // ── 조절값 ───────────────────────────────────────────────
  const BODY_OPACITY = 0.62;   // 어두운 깃털의 불투명도(0 = 완전히 비침, 1 = 전혀 안 비침). 빛나는 회로선과 눈은 항상 또렷하다.
  const T_LIFT = 0.45;         // 배너 안에서 떠오르는 시간(초)
  const T_HIT = 3.55;          // 발톱이 화면에 닿는 시각
  const T_PASS = 0.6;          // 닿은 뒤 머리 위로 지나가는 시간
  const T_END = T_HIT + 3.1;   // 깃털이 다 떨어지는 시각
  const HIT_SCALE = 3.4;       // 닿는 순간의 배율(페이지 평면 대비)
  const FEATHERS = 14;

  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const smooth = x => { x = clamp(x); return x * x * (3 - 2 * x); };
  const enabled = () => root.dataset.motion === "on" && !document.hidden;

  // ── 셰이더 ───────────────────────────────────────────────
  const OWL_VS = `#version 300 es
  in vec2 aPos;                 // 그림 좌표: x -0.5~0.5, y -1/3~1/3 (아래가 +)
  uniform vec2 uView, uVanish;
  uniform vec3 uCenter;
  uniform float uD, uW, uPhase, uFlap, uFlare, uPitch, uRoll, uFlat;
  out vec2 vUv, vScr;
  void main() {
    vec2 p = aPos; float z = 0.0;
    // 날개: 어깨를 축으로 회전시키되 끝으로 갈수록 더 크게, 조금 늦게 따라오게 한다.
    float side = p.x < 0.0 ? -1.0 : 1.0;
    vec2 sh = vec2(side * 0.10, -0.045);
    float d = (p.x - sh.x) * side, e = p.y - sh.y;
    float tail = smoothstep(0.055, 0.105, p.y);            // 꼬리와 다리는 날개와 함께 움직이지 않는다
    float wgt = smoothstep(0.0, 0.11, d) * (1.0 - tail);
    float s = clamp(d / 0.40, 0.0, 1.0);
    float ph = uPhase - 1.15 * s;
    float th = wgt * mix(uFlap * (0.36 * sin(ph) - 0.07), 0.50, uFlare) * (0.5 + 0.8 * s);
    float c = cos(th), sn = sin(th);
    p = vec2(sh.x + side * (d * c + e * sn), sh.y + (e * c - d * sn));
    // 내려칠 때 날개 끝이 보는 사람 쪽으로 쓸려 나온다.
    z += wgt * pow(s, 1.3) * mix(uFlap * 0.11 * -cos(ph) + 0.02, 0.14, uFlare);
    // 제동 자세: 몸을 세워 발톱이 앞으로 나오고, 꼬리는 뒤로 빠진다.
    z += (min(p.y, 0.15) - 0.7 * max(p.y - 0.15, 0.0)) * sin(uPitch);
    p.y *= cos(uPitch);
    float cr = cos(uRoll), sr = sin(uRoll);
    p = vec2(p.x * cr - p.y * sr, p.x * sr + p.y * cr);
    vec3 world = uCenter + vec3(p, z) * uW;
    float persp = uD / max(uD - world.z, uD * 0.045);       // 카메라에 가까울수록 급격히 커진다
    vec2 scr = uFlat > 0.5 ? world.xy : uVanish + (world.xy - uVanish) * persp;
    vScr = scr;
    vUv = aPos * vec2(1.0, 1.5) + 0.5;
    gl_Position = vec4(scr.x / uView.x * 2.0 - 1.0, 1.0 - scr.y / uView.y * 2.0, 0.0, 1.0);
  }`;

  const OWL_FS = `#version 300 es
  precision highp float;
  uniform sampler2D uTex;
  uniform float uBlur, uAlpha, uBody, uNear, uTime, uMode, uEmerge;
  uniform vec4 uHero;
  in vec2 vUv, vScr; out vec4 o;
  void main() {
    vec4 t = texture(uTex, vUv, uBlur);                     // 미리 곱한 알파
    if (uMode > 0.5) {                                      // 페이지에 번지는 푸른 빛
      o = vec4(vec3(0.10, 0.55, 1.0) * t.a * uAlpha, 0.0);
      return;
    }
    vec3 col = t.a > 0.002 ? t.rgb / t.a : vec3(0.0);
    float lum = dot(col, vec3(0.299, 0.587, 0.114));
    float line = smoothstep(0.30, 0.70, lum);               // 밝은 회로선
    // 가슴에서 바깥으로 흐르는 빛
    float r = length((vUv - vec2(0.5, 0.53)) * vec2(1.5, 1.0));
    float pulse = pow(0.5 + 0.5 * sin(r * 34.0 - uTime * 5.5), 3.0);
    col += line * pulse * vec3(0.10, 0.30, 0.42) * (0.5 + uNear);
    // 다가올수록 눈이 타오른다
    vec2 q = (vUv - vec2(0.5005, 0.3685)) * vec2(1.5, 1.0);
    float eyes = exp(-dot(q - vec2(0.0655, 0.0), q - vec2(0.0655, 0.0)) / 0.00050)
               + exp(-dot(q + vec2(0.0655, 0.0), q + vec2(0.0655, 0.0)) / 0.00050);
    col += eyes * vec3(0.30, 0.85, 1.0) * (0.15 + 1.1 * uNear);
    // 멀리 있을 때는 대기에 묻힌다
    col = mix(col, vec3(0.04, 0.20, 0.42), 0.28 * (1.0 - uNear));
    float a = t.a * mix(uBody, 1.0, max(line, clamp(eyes, 0.0, 1.0)));
    // 페이지 뒤에 있는 동안은 배너 창 안에서만 보인다
    vec2 in0 = smoothstep(uHero.xy - 1.5, uHero.xy + 1.5, vScr);
    vec2 in1 = 1.0 - smoothstep(uHero.zw - 1.5, uHero.zw + 1.5, vScr);
    a *= mix(in0.x * in0.y * in1.x * in1.y, 1.0, uEmerge) * uAlpha;
    o = vec4(col * a, a);
  }`;

  const FX_VS = `#version 300 es
  in vec2 aQ; uniform vec2 uView; out vec2 vPx;
  void main() { vPx = (aQ * 0.5 + 0.5) * uView; vPx.y = uView.y - vPx.y; gl_Position = vec4(aQ, 0.0, 1.0); }`;

  // 화면을 어둡게 눌러 부엉이를 띄우고, 닿는 순간 퍼지는 고리를 그린다.
  const FX_FS = `#version 300 es
  precision highp float;
  uniform vec2 uView, uHit; uniform float uDim, uRing;
  in vec2 vPx; out vec4 o;
  void main() {
    float vig = smoothstep(0.15, 1.05, length((vPx - uView * 0.5) / (uView * 0.5)));
    float a = uDim * (0.30 + 0.55 * vig);
    vec4 c = vec4(vec3(0.008, 0.022, 0.05) * a, a);
    if (uRing >= 0.0) {
      float d = length(vPx - uHit), m = max(uView.x, uView.y);
      float fade = (1.0 - uRing) * (1.0 - uRing);
      float band = exp(-pow((d - uRing * m * 0.95) / (14.0 + 70.0 * uRing), 2.0));
      float core = exp(-d * d / (0.10 * m * m)) * fade * (1.0 - uRing);
      c.rgb += vec3(0.35, 0.85, 1.0) * (band * fade * 0.55 + core * 0.30);
    }
    o = c;
  }`;

  const FEATHER_VS = `#version 300 es
  in vec2 aQ; uniform vec2 uView, uPos, uSize; uniform float uRot;
  out vec2 vQ;
  void main() {
    vQ = aQ;
    vec2 p = aQ * uSize; float c = cos(uRot), s = sin(uRot);
    p = uPos + vec2(p.x * c - p.y * s, p.x * s + p.y * c);
    gl_Position = vec4(p.x / uView.x * 2.0 - 1.0, 1.0 - p.y / uView.y * 2.0, 0.0, 1.0);
  }`;

  const FEATHER_FS = `#version 300 es
  precision highp float;
  uniform float uA, uSoft; in vec2 vQ; out vec4 o;
  void main() {
    float x = abs(vQ.x), y = vQ.y;
    float prof = 0.92 * pow(max(0.0, 1.0 - y * y), 0.62) * (0.80 + 0.20 * y);
    float edge = 1.0 - smoothstep(prof - uSoft, prof, x);
    float shaft = 1.0 - smoothstep(0.0, 0.07, x);
    float barb = 0.5 + 0.5 * sin((y * 0.9 + x * 0.55) * 44.0);
    vec3 col = mix(vec3(0.05, 0.26, 0.62), vec3(0.16, 0.78, 1.0), smoothstep(0.15 * prof, prof, x));
    col += barb * 0.09 + shaft * vec3(0.55, 0.95, 1.0) * 0.8;
    float a = edge * uA;
    o = vec4(col * a, a);
  }`;

  // ── WebGL 준비(처음 날릴 때 한 번) ──────────────────────
  let gl = null, owlProg, fxProg, featherProg, owlVao, quadVao, indexCount = 0, texture = null;
  const owl = new Image();
  let frame = 0, loaded = false, introduced = false, failed = false;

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

  function setup() {
    gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: true });
    if (!gl) throw new Error("WebGL2 unavailable");
    owlProg = program(OWL_VS, OWL_FS);
    fxProg = program(FX_VS, FX_FS);
    featherProg = program(FEATHER_VS, FEATHER_FS);

    // 부엉이 격자
    const NX = 80, NY = 44, pos = [], idx = [];
    for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) pos.push(i / NX - 0.5, (j / NY - 0.5) * 2 / 3);
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
      const a = j * (NX + 1) + i, b = a + 1, c = a + NX + 1, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
    indexCount = idx.length;
    owlVao = gl.createVertexArray(); gl.bindVertexArray(owlVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(pos), gl.STATIC_DRAW);
    const aPos = gl.getAttribLocation(owlProg.p, "aPos");
    gl.enableVertexAttribArray(aPos); gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);

    // 화면 효과와 깃털이 함께 쓰는 사각형
    quadVao = gl.createVertexArray(); gl.bindVertexArray(quadVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    for (const prog of [fxProg, featherProg]) {
      const loc = gl.getAttribLocation(prog.p, "aQ");
      gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    }
    gl.bindVertexArray(null);

    texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, owl);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }

  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
    canvas.hidden = true;
    if (page) page.style.transform = "";
    if (gl) { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
  }

  function fly() {
    if (!enabled() || !loaded || failed) return;
    stop();
    if (!gl) {
      try { setup(); } catch (error) { failed = true; replay.hidden = true; return; }
    }
    introduced = true;

    const w = window.innerWidth, h = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.hidden = false;
    gl.viewport(0, 0, canvas.width, canvas.height);

    const rect = hero.getBoundingClientRect();
    const D = 0.95 * h;                                    // 카메라 거리: 작을수록 원근이 과장된다
    const W0 = Math.max(0.5 * w, 0.45 * h);                // 페이지 평면에서의 부엉이 폭
    const s0 = clamp(Math.min(rect.height * 0.75, w * 0.3) / W0, 0.12, 0.4);
    const geo = {
      w, h, D, W0,
      z0: D * (1 - 1 / s0), zHit: D * (1 - 1 / HIT_SCALE), zEnd: D * 0.952,
      ox: rect.left + rect.width * 0.57,
      oy: Math.max(rect.height * 0.2, rect.top + rect.height * 0.30),
      hitX: w * 0.5, hitY: h * 0.5,
    };
    const feathers = Array.from({ length: FEATHERS }, (_, i) => {
      const near = Math.random();
      return {
        x: w * (0.06 + 0.88 * ((i + Math.random()) / FEATHERS)),
        y: -h * (0.06 + 0.22 * Math.random()),
        delay: 0.08 + Math.random() * 0.75,
        fall: h * (0.30 + 0.34 * near),
        sway: 26 + 46 * Math.random(), swayRate: 1.1 + 1.3 * Math.random(), swayAt: Math.random() * 6.28,
        size: 26 + 54 * near, soft: 0.10 + 0.30 * near,
        rot: Math.random() * 6.28, spin: (Math.random() - 0.5) * 2.4,
        tumble: 1.4 + 2.2 * Math.random(), tumbleAt: Math.random() * 6.28,
      };
    });
    const start = performance.now();

    function draw(now) {
      const t = (now - start) / 1000;
      if (t >= T_END || !enabled()) { stop(); return; }

      // ── 비행 경로 ──
      const u = clamp((t - T_LIFT) / (T_HIT - T_LIFT));
      const after = Math.max(0, t - T_HIT), v = clamp(after / T_PASS);
      let z = geo.z0 + (geo.zHit - geo.z0) * u * (0.62 + 0.38 * u);   // 거의 등속으로 다가오면 화면에서는 끝에서 폭발적으로 커진다
      if (after > 0) z = geo.zHit + (geo.zEnd - geo.zHit) * (1 - (1 - v) * (1 - v));
      const scale = D / (D - z);
      const arc = Math.sin(u * Math.PI);
      const px = geo.ox + (geo.hitX - geo.ox) * smooth(u) - arc * w * 0.07;
      const py = geo.oy - smooth(t / T_LIFT) * h * 0.035 * (1 - smooth(u * 3))
               + (geo.hitY - geo.oy) * smooth(Math.pow(u, 1.15)) + arc * h * 0.045
               - h * 1.3 * v * v;
      const flare = smooth((t - (T_HIT - 0.62)) / 0.62);
      const phase = 6.2832 * 2.25 * t;
      const bob = Math.sin(phase + 1.3) * 0.012 * W0 * (1 - flare);
      // 화면 좌표의 중심점을 세계 좌표로 되돌린다
      const vx = w / 2, vy = h / 2, k = (D - z) / D;
      const center = [vx + (px - vx) * k, vy + (py + bob * scale - vy) * k, z];
      const alpha = smooth(t / 0.3) * (1 - smooth((v - 0.5) / 0.5));
      const near = smooth((scale - 0.55) / 2.4);
      const dim = 0.88 * smooth((scale - 0.6) / 1.9) * (1 - smooth((after - 0.2) / 0.75));

      // 닿는 순간 페이지가 밀렸다가 돌아온다
      if (page) {
        const push = 0.014 * near * (after > 0 ? Math.exp(-after * 5) : 1);
        const kick = after > 0 ? Math.exp(-after * 7) : 0;
        const sx = Math.sin(after * 58) * 7 * kick, sy = Math.cos(after * 47) * 5 * kick;
        page.style.transform = push > 0.0004 || kick > 0.01
          ? `translate(${sx.toFixed(2)}px, ${sy.toFixed(2)}px) scale(${(1 - push).toFixed(4)})` : "";
      }

      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);

      // 1) 화면 어둡게 + 충격 고리
      gl.useProgram(fxProg.p);
      gl.bindVertexArray(quadVao);
      gl.uniform2f(fxProg.u.uView, w, h);
      gl.uniform2f(fxProg.u.uHit, w * 0.5, h * 0.62);
      gl.uniform1f(fxProg.u.uDim, dim);
      gl.uniform1f(fxProg.u.uRing, after > 0 && after < 0.7 ? after / 0.7 : -1);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      // 2) 부엉이
      if (alpha > 0.002) {
        gl.useProgram(owlProg.p);
        gl.bindVertexArray(owlVao);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, texture);
        const U = owlProg.u;
        gl.uniform1i(U.uTex, 0);
        gl.uniform2f(U.uView, w, h);
        gl.uniform2f(U.uVanish, vx, vy);
        gl.uniform1f(U.uD, D);
        gl.uniform1f(U.uPhase, phase);
        gl.uniform1f(U.uFlap, 1 - 0.85 * flare + 0.7 * v);
        gl.uniform1f(U.uFlare, flare * (1 - 0.8 * v));
        gl.uniform1f(U.uPitch, 0.58 * flare * (1 - 0.5 * v));
        gl.uniform1f(U.uRoll, -0.11 * Math.sin(u * 6.2832) + 0.02 * Math.sin(t * 1.7));
        gl.uniform1f(U.uTime, t);
        gl.uniform1f(U.uNear, near);
        gl.uniform1f(U.uBody, Math.min(1, BODY_OPACITY + 0.3 * near));   // 코앞에서는 조금 더 실체감 있게
        gl.uniform4f(U.uHero, rect.left, rect.top, rect.right, rect.bottom);

        // 2-1) 페이지 위에 번지는 빛: 원근 없이 페이지 평면에 그려, 부엉이와 어긋나며 거리감을 만든다
        const lift = clamp(z / D, 0, 1), spill = smooth((z / D + 0.25) / 0.4) * alpha * (1 - 0.55 * lift) * (1 - v);
        if (spill > 0.01) {
          gl.uniform1f(U.uMode, 1);
          gl.uniform1f(U.uFlat, 1);
          gl.uniform1f(U.uEmerge, 1);
          gl.uniform1f(U.uW, W0 * (1.05 + 0.75 * lift));
          gl.uniform3f(U.uCenter, center[0], center[1] + 0.05 * z, 0);
          gl.uniform1f(U.uBlur, 5.4 + 2.2 * lift);
          gl.uniform1f(U.uAlpha, 0.26 * spill);
          gl.drawElements(gl.TRIANGLES, indexCount, gl.UNSIGNED_SHORT, 0);
        }

        // 2-2) 본체
        gl.uniform1f(U.uMode, 0);
        gl.uniform1f(U.uFlat, 0);
        gl.uniform1f(U.uEmerge, smooth(z / D + 1.25));
        gl.uniform1f(U.uW, W0);
        gl.uniform3f(U.uCenter, center[0], center[1], center[2]);
        gl.uniform1f(U.uBlur, Math.max(0, Math.log2(scale) - 1.35) * 0.95 + 1.3 * v);   // 코앞에서는 초점이 나간다
        gl.uniform1f(U.uAlpha, alpha);
        gl.drawElements(gl.TRIANGLES, indexCount, gl.UNSIGNED_SHORT, 0);
      }

      // 3) 지나간 자리에 떨어지는 깃털
      if (after > 0) {
        gl.useProgram(featherProg.p);
        gl.bindVertexArray(quadVao);
        gl.uniform2f(featherProg.u.uView, w, h);
        for (const f of feathers) {
          const ft = after - f.delay;
          if (ft <= 0) continue;
          const y = f.y + f.fall * ft * (0.75 + 0.25 * Math.min(1, ft));
          if (y > h + f.size * 2) continue;
          const fade = smooth(ft / 0.25) * (1 - smooth((t - (T_END - 0.7)) / 0.7));
          const turn = Math.cos(f.tumbleAt + ft * f.tumble);
          gl.uniform2f(featherProg.u.uPos, f.x + Math.sin(f.swayAt + ft * f.swayRate) * f.sway, y);
          gl.uniform2f(featherProg.u.uSize, f.size * 0.34 * (0.45 + 0.55 * Math.abs(turn)), f.size);
          gl.uniform1f(featherProg.u.uRot, f.rot + f.spin * ft + Math.sin(f.swayAt + ft * f.swayRate) * 0.5);
          gl.uniform1f(featherProg.u.uSoft, f.soft);
          gl.uniform1f(featherProg.u.uA, 0.85 * fade);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        }
      }
      gl.bindVertexArray(null);
      frame = requestAnimationFrame(draw);
    }
    frame = requestAnimationFrame(draw);
  }

  function sync() {
    replay.hidden = !enabled() || !loaded || failed;
    if (!enabled()) { stop(); return; }
    if (!owl.src) owl.src = "assets/owl-approach.webp";
    if (loaded && !introduced && hero.getBoundingClientRect().bottom > 0) fly();
  }
  owl.onload = () => { loaded = true; sync(); };
  replay.addEventListener("click", fly);
  canvas.addEventListener("webglcontextlost", event => { event.preventDefault(); stop(); gl = null; });
  document.addEventListener("visibilitychange", sync);
  window.addEventListener("pagehide", stop);
  window.addEventListener("resize", () => { if (frame) stop(); });
  new MutationObserver(sync).observe(root, { attributes: true, attributeFilter: ["data-motion"] });
  sync();
})();
