// 움직임이 켜져 있고 초상이 화면에 보일 때만 눈을 깜빡이는 그림으로 바꾼다.
(() => {
  const root = document.documentElement;
  const portrait = document.querySelector(".athena-avatar");
  if (!portrait || !portrait.dataset.motionSrc) return;
  const still = portrait.getAttribute("src");
  let visible = true;

  function sync() {
    const moving = root.dataset.motion === "on" && !document.hidden && visible;
    const source = moving ? portrait.dataset.motionSrc : still;
    if (portrait.getAttribute("src") !== source) portrait.setAttribute("src", source);
  }

  new MutationObserver(sync).observe(root, { attributes: true, attributeFilter: ["data-motion"] });
  document.addEventListener("visibilitychange", sync);
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); }).observe(portrait);
  sync();
})();
