// 장점 버튼: 누른 항목의 근거를 펼치고, 나머지는 접는다.
// <button> 요소라서 마우스 클릭, Enter, Space 모두 같은 click 이벤트로 들어온다.
(function () {
  var triggers = Array.prototype.slice.call(document.querySelectorAll(".trigger"));

  function setOpen(trigger, open) {
    trigger.setAttribute("aria-expanded", open ? "true" : "false");
    document.getElementById(trigger.getAttribute("aria-controls")).hidden = !open;
  }

  triggers.forEach(function (trigger) {
    trigger.addEventListener("click", function () {
      var wasOpen = trigger.getAttribute("aria-expanded") === "true";
      triggers.forEach(function (t) { setOpen(t, false); });
      setOpen(trigger, !wasOpen);
    });
  });
})();

// 움직임 줄이기 버튼: 펼침 애니메이션을 끈다. 선택은 이 브라우저에만 기억한다.
(function () {
  var button = document.getElementById("motionToggle");
  var KEY = "motion-off";

  function apply(off) {
    if (off) document.documentElement.setAttribute("data-motion", "off");
    else document.documentElement.removeAttribute("data-motion");
    button.setAttribute("aria-pressed", off ? "true" : "false");
    button.textContent = off ? "움직임 꺼짐" : "움직임 줄이기";
  }

  var saved = false;
  try { saved = localStorage.getItem(KEY) === "1"; } catch (e) {}
  apply(saved);

  button.addEventListener("click", function () {
    var off = button.getAttribute("aria-pressed") !== "true";
    apply(off);
    try { localStorage.setItem(KEY, off ? "1" : "0"); } catch (e) {}
  });
})();
