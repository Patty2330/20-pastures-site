/* Order list and preview forms. No framework, no network requests.
   The order list lives only in this browser (localStorage "order-list").
   Nothing is sent or paid from the site: online ordering is coming soon,
   so the list is only a plan the visitor keeps for themselves. */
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
  delete state.name;

  function save() {
    try {
      window.localStorage.setItem(KEY, JSON.stringify(state));
    } catch (e) {
      /* Private mode or storage off: the list lasts for this page only. */
    }
  }

  /* Quantities are whole numbers from 1 to 99. The field is type="text"
     (inputmode="numeric") so the script sees exactly what was typed: a
     number field hides a typed "." and reads "1.5" as 15. A whole number
     (with or without a sign) is clamped to 1..99. Anything else is not a
     quantity: a decimal, "," or ".", letters, a lone "-", or blank. */
  function parseQty(value) {
    var text = String(value).trim();
    if (!/^[-+]?[0-9]+$/.test(text)) return null;
    var n = parseInt(text, 10);
    return n < 1 ? 1 : n > 99 ? 99 : n;
  }

  /* An entry runs from the first keystroke in a quantity field until the
     visitor leaves the field. While it runs, a whole number updates the list
     and ticks the product; anything else shows the list as it was when the
     entry began. Leaving the field keeps the number, or puts the last valid
     one back (1 before any), so a bad entry never changes the list. */
  var lastQty = {}; // last kept number for each product
  var entry = {}; // product -> { on, qty } as the current entry began

  function typedQty(field) {
    var id = field.getAttribute("data-order-qty");
    if (!entry[id]) {
      entry[id] = { on: Object.prototype.hasOwnProperty.call(state.items, id), qty: lastQty[id] || 1 };
    }
    var n = parseQty(field.value);
    if (n !== null) state.items[id] = n;
    else if (entry[id].on) state.items[id] = entry[id].qty;
    else delete state.items[id];
    return n;
  }

  function leaveQty(field) {
    var id = field.getAttribute("data-order-qty");
    var n = typedQty(field);
    lastQty[id] = n !== null ? n : entry[id].qty;
    delete entry[id];
    field.value = String(lastQty[id]);
    save();
    render();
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
    var label = names();
    var lines = [];
    Object.keys(label).forEach(function (id) {
      if (Object.prototype.hasOwnProperty.call(state.items, id)) {
        lines.push("- " + label[id] + " x " + state.items[id]);
      }
    });
    var text = lines.length ? lines.join("\n") : "Nothing ticked yet.";
    var note = (state.note || "").trim();
    if (note) text += "\nNotes: " + note;
    return text;
  }

  function render() {
    if (form) {
      // Drop items saved for products that are no longer on the Shop page,
      // and keep saved quantities whole numbers from 1 to 99.
      var known = names();
      Object.keys(state.items).forEach(function (id) {
        if (!Object.prototype.hasOwnProperty.call(known, id)) delete state.items[id];
        else state.items[id] = parseQty(state.items[id]) || 1;
      });
    }
    updateBadges();
    if (!form) return;
    each("[data-order-item]", function (box) {
      var id = box.getAttribute("data-order-item");
      var on = Object.prototype.hasOwnProperty.call(state.items, id);
      box.checked = on;
      var qty = form.querySelector('[data-order-qty="' + id + '"]');
      // Mid-entry, leave the visitor's text alone; leaving the field
      // settles it (see leaveQty).
      if (!qty || entry[id]) return;
      if (on) {
        lastQty[id] = state.items[id];
        qty.value = String(state.items[id]);
      }
    });
    var noteField = form.querySelector("[data-order-note]");
    if (noteField && document.activeElement !== noteField) noteField.value = state.note || "";
    var text = message();
    each("[data-order-preview]", function (el) {
      el.textContent = text;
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
          var n = qty ? parseQty(qty.value) : null;
          state.items[id] = n !== null ? n : (lastQty[id] || 1);
        } else {
          delete state.items[id];
        }
      } else if (t.hasAttribute("data-order-qty")) {
        // Typing a number ticks the product too.
        typedQty(t);
      } else if (t.hasAttribute("data-order-note")) {
        state.note = t.value.slice(0, 600);
      }
      save();
      render();
    });

    // Leaving a quantity field keeps a whole number (clamped to 1..99) or
    // puts the last valid number back and leaves the list as it was.
    form.addEventListener("change", function (event) {
      if (event.target.hasAttribute("data-order-qty")) leaveQty(event.target);
    });

    // No "change" fires when the text ends as it began (typed, then undone).
    form.addEventListener("focusout", function (event) {
      var t = event.target;
      if (t.hasAttribute("data-order-qty") && entry[t.getAttribute("data-order-qty")]) leaveQty(t);
    });

    each("[data-order-clear]", function (btn) {
      btn.addEventListener("click", function () {
        state = { items: {} };
        lastQty = {};
        entry = {};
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
