(() => {
  const video = document.querySelector(".owl-flight");
  const root = document.documentElement;
  const portrait = document.querySelector(".athena-avatar");
  const still = portrait.getAttribute("src");
  let visible = true;

  function syncPlayback() {
    const playing = root.dataset.motion === "on" && !document.hidden && visible;
    const source = playing ? portrait.dataset.motionSrc : still;
    if (portrait.getAttribute("src") !== source) portrait.setAttribute("src", source);
    if (!playing) {
      video.pause();
      return;
    }
    if (!video.hasAttribute("src")) video.src = video.dataset.src;
    video.play().catch(() => video.classList.remove("is-playing"));
  }

  video.addEventListener("playing", () => video.classList.add("is-playing"));
  video.addEventListener("pause", () => video.classList.remove("is-playing"));
  new MutationObserver(syncPlayback).observe(root, { attributes: true, attributeFilter: ["data-motion"] });
  document.addEventListener("visibilitychange", syncPlayback);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    syncPlayback();
  }).observe(video);
  syncPlayback();
})();
