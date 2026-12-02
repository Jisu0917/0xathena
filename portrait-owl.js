// 초상 카드 뒤의 회로 부엉이가 천천히 날갯짓을 한다(어두운 테마).
// 배경 그림을 격자로 나누고, 날개에 해당하는 격자점만 어깨를 축으로 돌려서 접었다 편다. 몸통과 풍경은 그대로 둔다.
(() => {
  const root = document.documentElement;
  const canvas = document.querySelector(".owl-wings");
  if (!canvas) return;
  const card = canvas.closest(".portrait-card");

  const IMAGE = [1560, 520];                 // assets/athena-network.webp
  const WINDOW = [655, 5, 500, 480];         // 카드에 보이는 그림 영역(x, y, 너비, 높이). style.css의 배경 위치와 같은 구도다
  const BEAT = 5.2;                          // 날갯짓 한 번에 걸리는 시간(초)

  const VS = `
  attribute vec2 aPos;                        // 그림 위의 화소 좌표
  uniform vec4 uWindow; uniform vec2 uImage; uniform float uPhase;
  varying vec2 vUv; varying float vLift;
  void main() {
    vec2 p = aPos;
    float side = p.x < 905.0 ? -1.0 : 1.0;
    vec2 sh = vec2(905.0 + side * 47.0, 108.0);                     // 어깨
    float d = (p.x - sh.x) * side, e = p.y - sh.y;                  // 어깨에서 바깥쪽으로, 아래쪽으로
    float wgt = smoothstep(0.0, 70.0, d) * (1.0 - smoothstep(175.0, 250.0, p.y));   // 날개만 움직이고 몸통·꼬리·풍경은 가만히
    float s = clamp(d / 380.0, 0.0, 1.0);
    float beat = sin(uPhase - 1.1 * s);                             // 날개 끝은 조금 늦게 따라온다
    float th = wgt * (0.20 * beat - 0.05) * (0.5 + 0.8 * s);
    float c = cos(th), sn = sin(th);
    p = vec2(sh.x + side * (d * c + e * sn), sh.y + (e * c - d * sn));
    p.y += sin(uPhase + 1.4) * 1.6 * (1.0 - smoothstep(230.0, 300.0, aPos.y));          // 몸이 살짝 오르내린다
    vUv = aPos / uImage;
    vLift = wgt * beat;
    vec2 q = (p - uWindow.xy) / uWindow.zw;
    gl_Position = vec4(q.x * 2.0 - 1.0, 1.0 - q.y * 2.0, 0.0, 1.0);
  }`;
  const FS = `
  precision mediump float;
  uniform sampler2D uTex; varying vec2 vUv; varying float vLift;
  void main() {
    vec3 col = texture2D(uTex, vUv).rgb;
    col *= 1.0 - 0.10 * vLift;                                      // 내려칠 때 날개가 조금 밝아진다
    gl_FragColor = vec4(col, 1.0);
  }`;

  let gl = null, program = null, uPhase = null, count = 0, ready = false, failed = false, frame = 0, visible = true, origin = 0, lastPaint = 0;
  const image = new Image();

  function setup() {
    gl = canvas.getContext("webgl", { alpha: false, antialias: true }) || canvas.getContext("experimental-webgl");
    if (!gl) throw new Error("WebGL unavailable");
    const make = (type, src) => { const sh = gl.createShader(type); gl.shaderSource(sh, src); gl.compileShader(sh); if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh)); return sh; };
    program = gl.createProgram();
    gl.attachShader(program, make(gl.VERTEX_SHADER, VS)); gl.attachShader(program, make(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    // 그림 전체를 덮는 격자(날개가 카드 밖에서 안으로 들어오기도 하므로 보이는 영역보다 넓게 잡는다)
    const NX = 104, NY = 36, pos = [], idx = [];
    for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) pos.push(i / NX * IMAGE[0], j / NY * IMAGE[1]);
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const a = j * (NX + 1) + i, b = a + 1, c = a + NX + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
    count = idx.length;
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(pos), gl.STATIC_DRAW);
    const aPos = gl.getAttribLocation(program, "aPos"); gl.enableVertexAttribArray(aPos); gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, image);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.uniform4f(gl.getUniformLocation(program, "uWindow"), WINDOW[0], WINDOW[1], WINDOW[2], WINDOW[3]);
    gl.uniform2f(gl.getUniformLocation(program, "uImage"), IMAGE[0], IMAGE[1]);
    uPhase = gl.getUniformLocation(program, "uPhase");
  }

  function paint(t) {
    const k = Math.min(window.devicePixelRatio || 1, 2), cw = Math.max(2, Math.round(card.clientWidth * k)), ch = Math.max(2, Math.round(card.clientHeight * k));
    if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
    gl.viewport(0, 0, cw, ch);
    gl.uniform1f(uPhase, t / BEAT * 6.2832);
    gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, 0);
  }
  function loop(now) {
    frame = requestAnimationFrame(loop);
    if (now - lastPaint < 30) return;
    lastPaint = now;
    paint((now - origin) / 1000);
  }

  // 어두운 테마이고, 움직임이 켜져 있고, 카드가 화면에 보일 때만 돈다. 그 밖에는 멈춘 배경 그림이 보인다.
  function sync() {
    cancelAnimationFrame(frame); frame = 0;
    const on = root.dataset.theme !== "light" && root.dataset.motion === "on" && visible && !document.hidden && !failed;
    if (on && !image.src) { image.onload = () => { ready = true; sync(); }; image.src = "assets/athena-network.webp"; }
    if (on && ready && !gl) { try { setup(); } catch (error) { failed = true; console.warn("부엉이 날갯짓을 건너뜁니다:", error.message); } }
    const show = on && ready && !failed;
    canvas.hidden = !show;
    if (show) { if (!origin) origin = performance.now(); frame = requestAnimationFrame(loop); }
  }
  canvas.addEventListener("webglcontextlost", event => { event.preventDefault(); failed = true; sync(); });
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); }).observe(card);
  new MutationObserver(sync).observe(root, { attributes: true, attributeFilter: ["data-motion", "data-theme"] });
  document.addEventListener("visibilitychange", sync);
  sync();
})();
