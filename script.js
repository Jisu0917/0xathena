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

// 움직임 스위치: 켜짐/꺼짐. 저장한 선택이 없으면 기기의 동작 설정을 따른다.
(function () {
  var button = document.getElementById("motionToggle");
  var system = window.matchMedia("(prefers-reduced-motion: reduce)");
  var preference = null;
  try { preference = localStorage.getItem("motion-off"); } catch (e) {}

  function render() {
    var reduced = preference === null ? system.matches : preference === "1";
    document.documentElement.setAttribute("data-motion", reduced ? "off" : "on");
    button.setAttribute("aria-checked", String(!reduced));
  }

  button.addEventListener("click", function () {
    preference = button.getAttribute("aria-checked") === "true" ? "1" : "0";
    try { localStorage.setItem("motion-off", preference); } catch (e) {}
    render();
  });
  system.addEventListener("change", render);
  render();
})();

(() => {
  const roles = document.querySelector(".case-switch");
  function showResult() {
    const developer = roles.querySelector("input:checked").value === "developer";
    document.querySelector(".case-member").hidden = developer;
    document.querySelector(".case-developer").hidden = !developer;
  }
  roles.addEventListener("change", showResult);
  window.addEventListener("pageshow", showResult);
  showResult();
})();
