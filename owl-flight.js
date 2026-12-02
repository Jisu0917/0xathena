(() => {
  const video = document.querySelector(".owl-flight");
  const root = document.documentElement;
  let visible = true;

  function syncPlayback() {
    if (root.dataset.motion !== "on" || document.hidden || !visible) {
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
