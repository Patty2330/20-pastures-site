/* Header light / dark toggle. No framework, no dependencies.
   The inline script in _includes/theme-head.html sets html[data-theme] before
   paint. This file wires the button, saves the visitor's choice, and keeps
   the button label and theme-color meta in step. */
(function () {
  "use strict";

  var KEY = "theme";
  var root = document.documentElement;
  var media = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;

  function saved() {
    try {
      var t = window.localStorage.getItem(KEY);
      return t === "light" || t === "dark" ? t : null;
    } catch (e) {
      return null;
    }
  }

  function system() {
    return media && media.matches ? "dark" : "light";
  }

  function current() {
    var t = root.getAttribute("data-theme");
    return t === "dark" || t === "light" ? t : system();
  }

  function apply(theme) {
    root.setAttribute("data-theme", theme);
    var metas = document.querySelectorAll('meta[name="theme-color"]');
    for (var i = 0; i < metas.length; i++) {
      var color = metas[i].getAttribute("data-" + theme);
      if (color) metas[i].setAttribute("content", color);
    }
    var label = theme === "dark" ? "Switch to light mode" : "Switch to dark mode";
    var buttons = document.querySelectorAll("[data-theme-toggle]");
    for (var j = 0; j < buttons.length; j++) {
      buttons[j].setAttribute("aria-label", label);
    }
  }

  function toggle() {
    var next = current() === "dark" ? "light" : "dark";
    try {
      window.localStorage.setItem(KEY, next);
    } catch (e) {
      /* Private mode or storage off: the choice lasts for this page only. */
    }
    apply(next);
  }

  var buttons = document.querySelectorAll("[data-theme-toggle]");
  for (var i = 0; i < buttons.length; i++) {
    buttons[i].addEventListener("click", toggle);
  }
  apply(saved() || current());

  // Follow the system setting until the visitor picks one.
  if (media) {
    var onChange = function () {
      if (!saved()) apply(system());
    };
    if (media.addEventListener) media.addEventListener("change", onChange);
    else if (media.addListener) media.addListener(onChange);
  }

  // Keep other open tabs of the site in step.
  window.addEventListener("storage", function (event) {
    if (event.key === KEY) apply(saved() || system());
  });
})();
