// 테마 전환: 어두운 테마(현대의 킬체인) ↔ 밝은 테마(고대 아레나). 선택은 이 브라우저에만 기억한다.
(() => {
  const root = document.documentElement;
  const button = document.getElementById("themeToggle");
  if (!button) return;

  function render() {
    const light = root.dataset.theme === "light";
    button.setAttribute("aria-pressed", String(light));
    button.setAttribute("aria-label", light ? "어두운 테마(킬체인)로 바꾸기" : "밝은 테마(아레나)로 바꾸기");
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", light ? "#f4efe4" : "#0a1010");
  }

  function apply(theme) {
    root.dataset.theme = theme;
    try { localStorage.setItem("theme", theme); } catch (e) {}
    render();
  }

  button.addEventListener("click", () => {
    const next = root.dataset.theme === "light" ? "dark" : "light";
    const still = root.dataset.motion !== "on" || !document.startViewTransition;
    if (still) { apply(next); return; }
    // 버튼에서 원이 퍼져 나가며 낮과 밤이 뒤집힌다
    const rect = button.getBoundingClientRect();
    const x = rect.left + rect.width / 2, y = rect.top + rect.height / 2;
    const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    root.classList.add("theme-switching");
    const transition = document.startViewTransition(() => apply(next));
    transition.ready.then(() => {
      root.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
        { duration: 620, easing: "cubic-bezier(.2,.7,.2,1)", pseudoElement: "::view-transition-new(root)" }
      );
    }).catch(() => {});
    transition.finished.finally(() => root.classList.remove("theme-switching"));
  });
  render();
})();
