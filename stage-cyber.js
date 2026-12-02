// 킬체인 무대(어두운 테마): 허가된 실습망에서 공격 7단계가 진행되고, 관제와 AI 에이전트가 6단계에서 끊어 낸 뒤 재검증까지 한다.
// 모든 장면을 시각 t의 함수로 그려서, 어느 시점이든 같은 화면이 나온다.
(() => {
  const root = document.documentElement;
  const host = document.querySelector('[data-stage="cyber"]');
  if (!host) return;
  const frameBox = host.closest(".stage-frame");

  const LOOP = 23.5, STILL = 19.8;   // 한 바퀴 길이, 움직임을 줄였을 때 보여 줄 장면
  const CUT = 12.9;                  // 사슬이 끊기는 시각

  // ── 망 구성 ──
  const NODES = {
    kali: [90, 318, "ATTACKER", "kali · 203.0.113.7", "M-13 -9h26v18h-26zM-8 -3l5 4-5 4M0 6h8"],
    net: [250, 318, "INTERNET", "", "M0 -14a14 14 0 1 0 0 28a14 14 0 1 0 0 -28M-14 0h28M0 -14c-7 6-7 22 0 28M0 -14c7 6 7 22 0 28"],
    fw: [400, 318, "FIREWALL", "WAF · IPS", "M0 -15l13 5v9c0 8-6 13-13 16c-7-3-13-8-13-16v-9zM-6 0l4 4l8-8"],
    web: [560, 318, "WEB", "web01 · DMZ", "M-14 -11h28v22h-28zM-14 -5h28M-10 -8h1M-6 -8h1"],
    app: [720, 318, "APP", "app01", "M-13 -13h26v8h-26zM-13 -3h26v8h-26zM-13 7h26v6h-26zM-9 -9h1M-9 1h1"],
    db: [880, 318, "DB", "db01", "M-12 -9c0-6 24-6 24 0v18c0 6-24 6-24 0zM-12 -9c0 6 24 6 24 0M-12 0c0 6 24 6 24 0"],
    siem: [560, 96, "SOC · MSSP", "SIEM 관제", "M-15 0c6-10 24-10 30 0c-6 10-24 10-30 0M0 -4a4 4 0 1 0 0 8a4 4 0 1 0 0 -8"],
    ai: [760, 96, "AI AGENT", "분류 · 대응 제안", "M0 -15l13 7.5v15l-13 7.5l-13-7.5v-15zM0 -6v12M-5 -3l10 6M5 -3l-10 6"],
  };
  const pt = name => [NODES[name][0], NODES[name][1]];

  // ── 터미널 창 ──  줄: [창이 열린 뒤 몇 초, 종류, 글]  (종류 cmd는 프롬프트 뒤에 한 글자씩 친다)
  const P1 = '<span class="p1">┌──(</span><span class="p2">kali㉿kali</span><span class="p1">)-[~]</span>\n<span class="p1">└─$</span> ';
  const WINDOWS = [
    { id: "recon", cls: "red", title: "kali@kali: ~  —  nmap", x: 20, y: 24, w: 404, open: 0.6, close: 15.0, prompt: P1, lines: [
      [0.15, "cmd", "nmap -sV -Pn 10.10.20.5"],
      [1.0, "out", "PORT     STATE     SERVICE  VERSION"],
      [1.15, "ok", "22/tcp   open      ssh      OpenSSH 8.9"],
      [1.3, "ok", "80/tcp   open      http     nginx 1.24"],
      [1.45, "dim", "3306/tcp filtered  mysql"],
    ] },
    { id: "whatweb", cls: "red", title: "kali@kali: ~  —  whatweb", x: 440, y: 424, w: 344, open: 1.5, close: 4.7, prompt: P1, lines: [
      [0.12, "cmd", "whatweb 10.10.20.5"],
      [0.75, "out", "nginx[1.24], PHP[8.2], Title[Shop]"],
    ] },
    { id: "gobuster", cls: "red", title: "kali@kali: ~  —  gobuster", x: 596, y: 448, w: 330, open: 2.2, close: 7.7, prompt: P1, lines: [
      [0.12, "cmd", "gobuster dir -u http://10.10.20.5"],
      [0.9, "dim", "/admin   (Status: 403)"],
      [1.05, "ok", "/item    (Status: 200)"],
      [1.2, "ok", "/login   (Status: 200)"],
    ] },
    { id: "msf", cls: "red", title: "kali@kali: ~  —  msfconsole", x: 30, y: 398, w: 372, open: 3.0, close: 15.1, prompt: P1, lines: [
      [0.15, "cmd", "msfconsole -q"],
      [0.8, "out", "msf6 > use exploit/multi/handler"],
      [1.05, "out", "msf6 > set LPORT 4444"],
      [1.35, "info", "[*] Started reverse TCP handler"],
    ] },
    { id: "sqlmap", cls: "red", title: "kali@kali: ~  —  sqlmap", x: 292, y: 444, w: 430, open: 5.0, close: 15.2, prompt: P1, lines: [
      [0.15, "cmd", 'sqlmap -u "http://10.10.20.5/item?id=1" --batch'],
      [1.0, "dim", "[INFO] testing 'AND boolean-based blind'"],
      [1.3, "warn", "[INFO] GET parameter 'id' is injectable"],
      [1.6, "out", "back-end DBMS: MySQL >= 8.0"],
    ] },
    { id: "shell", cls: "red", title: "www-data@web01: /var/www", x: 618, y: 404, w: 318, open: 8.0, close: 15.3, prompt: "", lines: [
      [0.1, "cmd0", "www-data@web01:~$ id"],
      [0.55, "out", "uid=33(www-data) gid=33(www-data)"],
      [0.85, "cmd0", "www-data@web01:~$ ssh svc@app01"],
      [1.35, "cmd0", "svc@app01:~$ ./upd &"],
    ] },
    { id: "c2", cls: "red", title: "kali@kali: ~  —  meterpreter", x: 96, y: 132, w: 392, open: 9.6, close: 15.4, prompt: "", lines: [
      [0.1, "info", "[*] Sending stage (3045380 bytes)"],
      [0.45, "ok", "[*] Meterpreter session 1 opened"],
      [0.6, "dim", "    10.10.20.8:51822 → 203.0.113.7:4444"],
      [1.0, "cmd0", "meterpreter > sysinfo"],
      [CUT + 0.35 - 9.6, "bad", "[-] Session 1 closed. Reason: Died"],
    ] },
    { id: "exfil", cls: "red", title: "kali@kali: ~  —  zsh", x: 420, y: 472, w: 440, open: 13.7, close: 15.5, prompt: P1, lines: [
      [0.15, "cmd", "mysqldump -h db01 -u app shop > loot.sql"],
      [0.95, "bad", "ERROR 2003 (HY000): Can't connect to 'db01'"],
      [1.2, "bad", "ping app01: 100% packet loss"],
    ] },
    { id: "siem", cls: "blue", title: "SOC · SIEM alerts", x: 950, y: 200, w: 312, open: 2.3, close: 21.6, prompt: "", lines: [
      [0.2, "dim", "[low ] T1046 port scan  203.0.113.7"],
      [6.4 - 2.3, "warn", "[high] T1190 SQLi on /item   (WAF)"],
      [8.9 - 2.3, "warn", "[med ] T1021 web01 → app01 ssh"],
      [10.7 - 2.3, "bad", "[crit] T1071 beacon :4444  app01"],
      [CUT + 0.2 - 2.3, "ok", "[done] app01 isolated · rule #88"],
    ] },
    { id: "ai", cls: "ai", title: "AI AGENT · triage", x: 950, y: 20, w: 312, open: 6.9, close: 21.6, prompt: "", lines: [
      [0.15, "aiq", "▸ 2 alerts, same source → 1 case"],
      [0.6, "aiq", "▸ kill chain 4/7   confidence 0.91"],
      [1.0, "dim", "  suggest: virtual patch, watch egress"],
      [11.2 - 6.9, "aiq", "▸ kill chain 6/7   confidence 0.97"],
      [11.65 - 6.9, "dim", "  next likely: DB exfiltration"],
      [12.05 - 6.9, "info", "  plan: isolate app01 + block C2"],
      [12.45 - 6.9, "ok", "? analyst approval ......... APPROVED"],
    ] },
    { id: "edr", cls: "blue", title: "EDR · app01", x: 964, y: 340, w: 298, open: 10.5, close: 21.6, prompt: "", lines: [
      [0.15, "out", "proc ./upd   parent sshd   unsigned"],
      [0.55, "bad", "net  → 203.0.113.7:4444   every 5s"],
      [CUT + 0.25 - 10.5, "ok", "host contained (network isolation)"],
    ] },
    { id: "rule", cls: "blue", title: "firewall · rule push", x: 932, y: 452, w: 330, open: 12.7, close: 21.6, prompt: "", lines: [
      [0.15, "info", "+ #88 deny 10.10.20.8 → 203.0.113.7"],
      [0.5, "info", "+ #89 deny any → db01:3306 (non-app)"],
      [0.85, "ok", "applied in 0.4s"],
    ] },
    { id: "report", cls: "white", title: "report.md  —  0xATHENA", x: 300, y: 150, w: 548, open: 16.2, close: 22.4, prompt: "", lines: [
      [0.15, "gold", "# Finding   SQL injection on /item (id)"],
      [0.6, "out", "impact      web01 → app01 → C2   (stopped at 6/7)"],
      [1.0, "out", "fix         parameterized query · WAF rule · egress filter"],
      [1.4, "dim", "detected    SIEM T1190, EDR T1071, AI triage 0.97"],
      [3.3, "ok", "retest      same attack .............. BLOCKED ✔"],
    ] },
  ];

  // ── 선 위를 흐르는 신호 ──  [경로(노드 이름들), 출발 시각, 걸리는 시간, 색, 개수, 간격, 막히는 지점(0~1)]
  const RED = "#ff5b5b", CYAN = "#4fd8ff", VIOLET = "#b39dff";
  const PULSES = [
    [["kali", "net", "fw", "web"], 0.9, 0.9, RED, 4, 0.22, 1],
    [["kali", "net", "fw"], 1.3, 0.7, RED, 2, 0.3, 1, true],             // 3306은 방화벽에서 걸러진다
    [["fw", "siem"], 2.3, 0.5, CYAN, 3, 0.15, 1],
    [["kali", "net", "fw", "web"], 4.5, 0.8, RED, 5, 0.25, 1],
    [["web", "siem"], 6.2, 0.45, CYAN, 3, 0.15, 1],
    [["siem", "ai"], 6.8, 0.4, CYAN, 2, 0.15, 1],
    [["web", "app"], 8.5, 0.4, RED, 3, 0.15, 1],
    [["app", "siem"], 8.9, 0.5, CYAN, 2, 0.15, 1],
    [["app", "web", "fw", "net", "kali"], 9.9, 1.0, RED, 6, 0.5, 1],     // 밖으로 나가는 C2 신호
    [["app", "siem"], 10.6, 0.5, CYAN, 3, 0.15, 1],
    [["siem", "ai"], 11.0, 0.4, CYAN, 3, 0.12, 1],
    [["ai", "fw"], 12.5, 0.4, VIOLET, 3, 0.1, 1],
    [["ai", "app"], 12.5, 0.35, VIOLET, 3, 0.1, 1],
    [["app", "web", "fw"], 13.0, 0.6, RED, 2, 0.4, 0.99, true],          // 끊긴 뒤의 신호는 방화벽에서 죽는다
    [["app", "db"], 14.4, 0.5, RED, 3, 0.2, 0.45, true],                 // DB로 가는 길도 막혔다
    [["kali", "net", "fw"], 19.2, 0.7, RED, 3, 0.2, 1, true],            // 재검증: 같은 공격
  ];
  const CHAIN = [["RECON", 0.9], ["WEAPON", 3.2], ["DELIVERY", 4.5], ["EXPLOIT", 6.4], ["INSTALL", 8.9], ["C2", 10.0], ["ACTIONS", 99]];

  // ── 화면 만들기 ──
  const NS = "http://www.w3.org/2000/svg";
  const svgEl = (tag, attrs, parent) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; };
  const line = (a, b) => `M${pt(a)[0]} ${pt(a)[1]}L${pt(b)[0]} ${pt(b)[1]}`;

  host.innerHTML = '<div class="cy"><svg viewBox="0 0 1280 600"></svg><div class="cy-chain"></div><div class="cy-scope">SCOPE 10.10.20.0/24 · AUTHORIZED LAB TEST</div><div class="cy-windows"></div><div class="cy-stamp" hidden></div></div>';
  const svg = host.querySelector("svg"), chainBox = host.querySelector(".cy-chain"), winBox = host.querySelector(".cy-windows"), stamp = host.querySelector(".cy-stamp");

  [["kali", "net"], ["net", "fw"], ["fw", "web"], ["web", "app"], ["app", "db"]].forEach(([a, b]) => svgEl("path", { class: "cy-link", d: line(a, b) }, svg));
  [["fw", "siem"], ["web", "siem"], ["app", "siem"], ["db", "siem"], ["siem", "ai"]].forEach(([a, b]) => svgEl("path", { class: "cy-log", d: line(a, b) }, svg));
  const c2 = svgEl("path", { class: "cy-c2", d: "M720 290C640 210 250 210 100 286", opacity: 0 }, svg);
  const c2Tag = svgEl("text", { class: "cy-tag", x: 330, y: 222, fill: "#ff8f8f", opacity: 0 }, svg); c2Tag.textContent = "C2  :4444";
  const pulseLayer = svgEl("g", {}, svg);
  const nodeEl = {};
  for (const name in NODES) {
    const [x, y, title, sub, icon] = NODES[name];
    const g = svgEl("g", { class: "cy-node" + (name === "kali" ? " is-attacker" : ""), transform: `translate(${x} ${y})` }, svg);
    svgEl("rect", { x: -29, y: -29, width: 58, height: 58, rx: 10 }, g);
    svgEl("path", { d: icon }, g);
    svgEl("text", { y: 48 }, g).textContent = title;
    if (sub) svgEl("text", { class: "sub", y: 62 }, g).textContent = sub;
    nodeEl[name] = g;
  }
  const ring = svgEl("circle", { class: "cy-ring", cx: 720, cy: 318, r: 44, opacity: 0 }, svg);
  const ringTag = svgEl("text", { class: "cy-tag", x: 720, y: 262, fill: CYAN, opacity: 0 }, svg); ringTag.textContent = "ISOLATED";
  const webTag = svgEl("text", { class: "cy-tag", x: 560, y: 274, fill: "#ff8f8f", opacity: 0 }, svg); webTag.textContent = "SQLi";
  const dbTag = svgEl("text", { class: "cy-tag", x: 880, y: 274, fill: "#7fe0a0", opacity: 0 }, svg); dbTag.textContent = "PROTECTED";
  const cross = (x, y) => { const g = svgEl("g", { class: "cy-x", transform: `translate(${x} ${y})`, opacity: 0 }, svg); svgEl("path", { d: "M-9 -9L9 9M9 -9L-9 9" }, g); return g; };
  const xC2 = cross(410, 222), xDb = cross(800, 318), xFw = cross(362, 318);
  const dots = Array.from({ length: 40 }, () => svgEl("circle", { r: 4, opacity: 0 }, pulseLayer));

  const chainEl = CHAIN.map(([name]) => { const s = document.createElement("span"); s.textContent = name; chainBox.appendChild(s); return s; });
  const winEl = WINDOWS.map((w, i) => {
    const el = document.createElement("div");
    el.className = "cy-term " + w.cls;
    el.style.cssText = `left:${w.x}px;top:${w.y}px;width:${w.w}px;z-index:${i + 2};`;
    el.innerHTML = `<header><i></i><i></i><i></i><b></b></header><pre></pre>`;
    el.querySelector("b").textContent = w.title;
    winBox.appendChild(el);
    return { el, pre: el.querySelector("pre"), last: "", tilt: ((i * 37) % 7 - 3) * 0.35 };
  });

  const esc = s => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const along = (path, k) => {                         // 꺾인 경로 위의 k(0~1) 지점
    const seg = [], n = path.length - 1; let total = 0;
    for (let i = 0; i < n; i++) { const a = pt(path[i]), b = pt(path[i + 1]), l = Math.hypot(b[0] - a[0], b[1] - a[1]); seg.push(l); total += l; }
    let d = k * total;
    for (let i = 0; i < n; i++) { if (d <= seg[i] || i === n - 1) { const a = pt(path[i]), b = pt(path[i + 1]), f = clamp(d / seg[i]); return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]; } d -= seg[i]; }
  };

  function render(t) {
    // 창
    WINDOWS.forEach((w, i) => {
      const v = winEl[i], age = t - w.open, left = w.close - t;
      if (age < 0 || left < 0) { if (v.el.style.display !== "none") v.el.style.display = "none"; return; }
      v.el.style.display = "";
      const pop = clamp(age / 0.16), out = clamp(left / 0.14);
      const bounce = 1 + 0.07 * Math.sin(pop * Math.PI);                       // 툭 튀어나오듯 열린다
      const glitch = out < 1 && w.cls === "red" ? (Math.sin(t * 190 + i) * 9) : 0;   // 닫힐 때는 화면이 찢기듯
      v.el.style.transform = `translate(${glitch}px, ${(1 - pop) * 14}px) rotate(${v.tilt * (1 - pop * 0.6)}deg) scale(${(0.86 + 0.14 * pop) * bounce * (0.9 + 0.1 * out)})`;
      const newest = WINDOWS.every((o, j) => j === i || t < o.open || t >= o.close || o.open <= w.open);
      v.el.style.opacity = String(pop * out * (newest || w.cls !== "red" ? 1 : 0.86));
      let html = w.prompt;
      for (const [at, kind, text] of w.lines) {
        const a = age - at;
        if (a < 0) break;
        if (kind === "cmd" || kind === "cmd0") {
          const n = Math.floor(a * 42), part = esc(text.slice(0, n)) + (n < text.length ? "▮" : "");
          html += `<span class="cmd">${part}</span>\n`;
        } else html += `<span class="${kind}">${esc(text)}</span>\n`;
      }
      if (v.last !== html) { v.last = html; v.pre.innerHTML = html; }
    });

    // 신호
    let used = 0;
    for (const [path, t0, dur, color, count, gap, stop, dies] of PULSES) {
      for (let n = 0; n < count && used < dots.length; n++) {
        const k = (t - t0 - n * gap) / dur;
        if (k < 0 || k > 1) continue;
        const d = dots[used++], [x, y] = along(path, Math.min(k, 1) * stop);
        d.setAttribute("cx", x); d.setAttribute("cy", y); d.setAttribute("fill", color);
        d.setAttribute("opacity", dies ? 1 - k * k : Math.min(1, (1 - k) * 6));
        d.setAttribute("r", color === RED ? 4.2 : 3.4);
      }
    }
    for (let i = used; i < dots.length; i++) if (dots[i].getAttribute("opacity") !== "0") dots[i].setAttribute("opacity", 0);

    // 노드 상태
    const cut = t >= CUT;
    const state = { kali: "", net: "", fw: cut ? "is-blue" : (t > 1.3 && t < 2.2 ? "is-blue" : ""), web: t >= 6.3 ? "is-red" : "", app: cut ? "is-blue" : t >= 8.9 ? "is-red" : "", db: t >= 14.6 ? "is-blue" : "", siem: t >= 2.3 ? "is-blue" : "", ai: t >= 6.9 ? "is-blue" : "" };
    for (const name in state) { const cls = "cy-node " + (name === "kali" ? "is-attacker " : "") + state[name]; if (nodeEl[name].getAttribute("class") !== cls) nodeEl[name].setAttribute("class", cls); }
    c2.setAttribute("opacity", t >= 9.9 && !cut ? 0.9 : cut ? Math.max(0, 0.9 - (t - CUT) * 2.2) * (Math.sin(t * 60) > 0 ? 1 : 0.4) : 0);
    c2.setAttribute("stroke-dashoffset", (-t * 36).toFixed(1));
    c2Tag.setAttribute("opacity", t >= 9.9 && t < CUT + 0.3 ? 1 : 0);
    ring.setAttribute("opacity", cut ? 1 : 0); ring.setAttribute("stroke-dashoffset", (t * 14).toFixed(1));
    ringTag.setAttribute("opacity", cut ? 1 : 0);
    webTag.setAttribute("opacity", t >= 6.3 ? 1 : 0);
    dbTag.setAttribute("opacity", t >= 14.6 ? 1 : 0);
    const mark = (el, at) => { const a = clamp((t - at) / 0.18); el.setAttribute("opacity", a); el.setAttribute("transform", el.getAttribute("transform").replace(/ scale\([^)]*\)|$/, ` scale(${(1.9 - 0.9 * a).toFixed(2)})`)); };
    mark(xC2, CUT); mark(xDb, 14.65); mark(xFw, 19.75);

    // 킬체인 진행 표시
    CHAIN.forEach(([name, at], i) => {
      let cls = t >= at ? "on" : "", label = name;
      if (i === 5 && cut) { cls = "cut"; label = "C2 ✕ CUT"; }
      if (i === 6 && t >= 14.65) { cls = "void"; label = "ACTIONS"; }
      if (chainEl[i].className !== cls) chainEl[i].className = cls;
      if (chainEl[i].textContent !== label) chainEl[i].textContent = label;
    });

    // 도장
    const s1 = t >= 15.05 && t < 16.3, s2 = t >= 19.9 && t < 22.3;
    stamp.hidden = !(s1 || s2);
    if (s1 || s2) {
      const a = clamp((t - (s1 ? 15.05 : 19.9)) / 0.14);
      stamp.textContent = s1 ? "CHAIN BROKEN · 6/7" : "RETEST · BLOCKED";
      stamp.style.transform = `translate(-50%, -50%) rotate(-4deg) scale(${(1.7 - 0.7 * a).toFixed(3)})`;
      stamp.style.opacity = String(a);
      stamp.style.top = s1 ? "300px" : "424px";
    }
    host.firstElementChild.style.opacity = String(clamp((LOOP - t) / 0.5) * clamp(t / 0.4 + 0.25));
  }

  // ── 재생 제어: 어두운 테마이고, 움직임이 켜져 있고, 화면에 보일 때만 돈다 ──
  let frame = 0, visible = false, origin = 0;
  const active = () => root.dataset.theme !== "light" && root.dataset.motion === "on" && visible && !document.hidden;
  function loop(now) {
    render(((now - origin) / 1000) % LOOP);
    frame = requestAnimationFrame(loop);
  }
  function sync() {
    frameBox.style.setProperty("--stage-scale", String(frameBox.clientWidth / 1280));
    cancelAnimationFrame(frame); frame = 0;
    if (root.dataset.theme === "light") return;
    if (active()) { origin = performance.now(); frame = requestAnimationFrame(loop); }
    else if (root.dataset.motion !== "on") { render(STILL); host.firstElementChild.style.opacity = "1"; }
  }
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); }, { threshold: 0.15 }).observe(frameBox);
  new MutationObserver(sync).observe(root, { attributes: true, attributeFilter: ["data-motion", "data-theme"] });
  new ResizeObserver(() => frameBox.style.setProperty("--stage-scale", String(frameBox.clientWidth / 1280))).observe(frameBox);
  document.addEventListener("visibilitychange", sync);
  render(STILL);
  sync();
})();
