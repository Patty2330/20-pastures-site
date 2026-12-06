/* Order list and preview forms. No framework, no network requests.
   The order list lives only in this browser (localStorage "order-list").
   Nothing is sent from the site: the Text button opens the visitor's
   messages app with an sms: link and the order filled in. */
(function () {
  "use strict";

  var KEY = "order-list";

  function load() {
    try {
      var data = JSON.parse(window.localStorage.getItem(KEY) || "{}");
      if (!data || typeof data !== "object") return { items: {} };
      if (!data.items || typeof data.items !== "object") data.items = {};
      return data;
    } catch (e) {
      return { items: {} };
    }
  }

  var state = load();

  function save() {
    try {
      window.localStorage.setItem(KEY, JSON.stringify(state));
    } catch (e) {
      /* Private mode or storage off: the list lasts for this page only. */
    }
  }

  function clampQty(value) {
    var n = parseInt(value, 10);
    if (!isFinite(n) || n < 1) return 1;
    return n > 99 ? 99 : n;
  }

  function count() {
    return Object.keys(state.items).length;
  }

  function each(selector, fn) {
    var nodes = document.querySelectorAll(selector);
    for (var i = 0; i < nodes.length; i++) fn(nodes[i]);
  }

  function updateBadges() {
    var n = count();
    each("[data-order-count]", function (el) {
      el.textContent = String(n);
      el.hidden = n === 0;
    });
    each("[data-order-link]", function (el) {
      el.setAttribute("aria-label", n === 0 ? "Order list" : "Order list, " + n + (n === 1 ? " item" : " items"));
    });
    each("[data-order-add]", function (el) {
      var on = Object.prototype.hasOwnProperty.call(state.items, el.getAttribute("data-order-add"));
      el.firstChild.nodeValue = on ? "Remove from order list" : "Add to order list";
      el.classList.toggle("is-on", on);
      el.hidden = false;
    });
  }

  /* ---- Order list on the Shop page ---- */
  var form = document.querySelector("[data-order-form]");
  var builder = document.querySelector("[data-order-builder]");

  function names() {
    var map = {};
    each("[data-order-item]", function (box) {
      map[box.getAttribute("data-order-item")] = box.getAttribute("data-name");
    });
    return map;
  }

  function message() {
    var bizName = form ? form.getAttribute("data-biz-name") : "";
    var label = names();
    var lines = [];
    Object.keys(label).forEach(function (id) {
      if (Object.prototype.hasOwnProperty.call(state.items, id)) {
        lines.push("- " + label[id] + " x " + state.items[id]);
      }
    });
    var text = "Hi" + (bizName ? " " + bizName : "") + "! ";
    text += lines.length ? "I'd like to order:\n" + lines.join("\n") : "I have a question about ordering.";
    var note = (state.note || "").trim();
    var name = (state.name || "").trim();
    if (note) text += "\nNotes: " + note;
    if (name) text += "\nName: " + name;
    return text;
  }

  function render() {
    updateBadges();
    if (!form) return;
    each("[data-order-item]", function (box) {
      var id = box.getAttribute("data-order-item");
      var on = Object.prototype.hasOwnProperty.call(state.items, id);
      box.checked = on;
      var qty = form.querySelector('[data-order-qty="' + id + '"]');
      if (qty && on) qty.value = String(state.items[id]);
    });
    var noteField = form.querySelector("[data-order-note]");
    var nameField = form.querySelector("[data-order-name]");
    if (noteField && document.activeElement !== noteField) noteField.value = state.note || "";
    if (nameField && document.activeElement !== nameField) nameField.value = state.name || "";
    var text = message();
    each("[data-order-preview]", function (el) {
      el.textContent = text;
    });
    each("[data-order-send]", function (el) {
      el.setAttribute("href", el.getAttribute("data-sms") + "?&body=" + encodeURIComponent(text));
    });
  }

  function announce(text) {
    each("[data-order-status]", function (el) {
      el.textContent = text;
    });
  }

  if (form && builder) {
    builder.hidden = false;
    each("[data-order-fallback]", function (el) {
      el.hidden = true;
    });

    form.addEventListener("submit", function (event) {
      event.preventDefault();
    });

    form.addEventListener("input", function (event) {
      var t = event.target;
      if (t.hasAttribute("data-order-item")) {
        var id = t.getAttribute("data-order-item");
        if (t.checked) {
          var qty = form.querySelector('[data-order-qty="' + id + '"]');
          state.items[id] = clampQty(qty ? qty.value : 1);
        } else {
          delete state.items[id];
        }
      } else if (t.hasAttribute("data-order-qty")) {
        var qid = t.getAttribute("data-order-qty");
        if (t.value !== "") {
          state.items[qid] = clampQty(t.value);
        }
      } else if (t.hasAttribute("data-order-note")) {
        state.note = t.value.slice(0, 600);
      } else if (t.hasAttribute("data-order-name")) {
        state.name = t.value.slice(0, 80);
      }
      save();
      render();
    });

    // Typing a number ticks the product too.
    form.addEventListener("change", function (event) {
      var t = event.target;
      if (t.hasAttribute("data-order-qty")) {
        t.value = String(clampQty(t.value));
        state.items[t.getAttribute("data-order-qty")] = clampQty(t.value);
        save();
        render();
      }
    });

    each("[data-order-clear]", function (btn) {
      btn.addEventListener("click", function () {
        state = { items: {} };
        save();
        each("[data-order-qty]", function (q) {
          q.value = "1";
        });
        render();
        announce("Your order list is empty.");
      });
    });
  }

  each("[data-order-add]", function (btn) {
    btn.addEventListener("click", function () {
      var id = btn.getAttribute("data-order-add");
      var label = names()[id] || id;
      if (Object.prototype.hasOwnProperty.call(state.items, id)) {
        delete state.items[id];
        announce(label + " removed from your order list.");
      } else {
        state.items[id] = 1;
        announce(label + " added to your order list.");
      }
      save();
      render();
    });
  });

  // Keep other open tabs in step.
  window.addEventListener("storage", function (event) {
    if (event.key === KEY) {
      state = load();
      render();
    }
  });

  /* ---- Preview forms: never submit ---- */
  each("[data-preview-form]", function (f) {
    f.addEventListener("submit", function (event) {
      event.preventDefault();
    });
  });

  render();
})();
