/* juw12 Pro pass: one small script for every app on juw12.github.io.

   What it does
   1. Reads the GitHub name saved in this browser and asks a public list whether the pass is on.
      The list (https://juw12.github.io/cairn/pro-keys.json) holds hashes and end days, no names.
      Nothing is sent anywhere; the name stays in this browser.
   2. Puts a small "Pro" link beside the page's Support link, or one quiet line at the end of the
      page when there is no Support link and the page is one that scrolls (never on a full-screen
      app or game). Switch the line off with data-pro-line="off" on the tag.
   3. Tells the app: <html data-pro="on|off">, window.juw12Pro and the event "juw12pro".

   Use in an app:  <script src="https://juw12.github.io/pro/pro.js" defer></script>
                   document.addEventListener("juw12pro", (e) => { if (e.detail.active) { ... } });
*/
(function () {
  "use strict";
  if (window.juw12Pro) return;

  var LIST = "https://juw12.github.io/cairn/pro-keys.json";
  var HUB = "https://juw12.github.io/pro/";
  var STORE = "juw12-pro";
  var HOUR = 3600 * 1000;
  var tag = document.currentScript;
  var lineOff = !!(tag && tag.getAttribute("data-pro-line") === "off");
  var onHub = location.href.indexOf(HUB) === 0;

  function read() {
    try {
      return JSON.parse(localStorage.getItem(STORE) || "{}") || {};
    } catch (error) {
      return {};
    }
  }

  function write(state) {
    try {
      localStorage.setItem(STORE, JSON.stringify(state));
    } catch (error) {
      /* private mode: the pass then lasts for this page only */
    }
  }

  function today() {
    return new Date().toISOString().slice(0, 10);
  }

  function isOn(state) {
    return !!(state.name && state.until && state.until >= today());
  }

  function clean(name) {
    return String(name || "").replace(/\s+/g, "").replace(/^@+/, "").toLowerCase();
  }

  function hash(name) {
    var bytes = new TextEncoder().encode("cairn-pro:" + name);
    return crypto.subtle.digest("SHA-256", bytes).then(function (buffer) {
      return Array.prototype.map
        .call(new Uint8Array(buffer), function (byte) {
          return ("0" + byte.toString(16)).slice(-2);
        })
        .join("");
    });
  }

  var state = read();

  function ask() {
    if (!state.name) return Promise.resolve(api());
    return Promise.all([
      hash(state.name),
      fetch(LIST, { cache: "no-store" }).then(function (response) {
        return response.json();
      }),
    ])
      .then(function (found) {
        var until = (found[1].keys || {})[found[0]] || "";
        state = { name: state.name, until: until, asked: Date.now() };
        write(state);
      })
      .catch(function () {
        /* offline or blocked: keep what this browser already knows */
      })
      .then(function () {
        apply();
        return api();
      });
  }

  function api() {
    var pass = window.juw12Pro;
    pass.active = isOn(state);
    pass.name = state.name || "";
    pass.until = state.until || "";
    pass.waiting = !!(state.name && !isOn(state));
    return pass;
  }

  function slug() {
    var parts = location.pathname.split("/").filter(Boolean);
    return (parts[0] === "p" ? parts[1] : parts[0]) || "";
  }

  function proLink(like) {
    var link = document.createElement("a");
    link.href = HUB + "?from=" + encodeURIComponent(slug());
    link.title = "One pass for every juw12 app";
    link.setAttribute("data-juw12-pro", "link");
    if (like) {
      if (like.className) link.className = like.className;
      if (like.getAttribute("style")) link.setAttribute("style", like.getAttribute("style"));
      if (like.target) {
        link.target = like.target;
        link.rel = "noopener";
      }
    }
    return link;
  }

  function mark() {
    if (onHub || !document.body) return;
    var anchors = document.querySelectorAll('a[href*="github.com/sponsors/juw12"]:not([data-juw12-pro])');
    Array.prototype.forEach.call(anchors, function (anchor) {
      anchor.setAttribute("data-juw12-pro", "seen");
      if (anchor.children.length || !anchor.textContent.trim()) return; /* an icon button: leave its layout */
      anchor.after(" \u00b7 ", proLink(anchor));
    });
    Array.prototype.forEach.call(document.querySelectorAll('a[data-juw12-pro="link"]'), function (link) {
      var text = isOn(state) ? "Pro \u2713" : "Pro";
      if (link.getAttribute("data-juw12-text")) text = isOn(state) ? "Pro pass \u2713" : "Pro pass";
      if (link.textContent !== text) link.textContent = text;
    });
  }

  function line() {
    if (onHub || lineOff || !document.body) return;
    if (document.querySelector("[data-juw12-pro='link'], [data-juw12-pro='line']")) return;
    /* a full-screen app or game has no page to scroll: a footer line would only add a scroll bar */
    if (document.documentElement.scrollHeight <= window.innerHeight + 40) return;
    var row = document.createElement("p");
    row.setAttribute("data-juw12-pro", "line");
    row.style.cssText = "margin:24px auto 16px;padding:0 16px;text-align:center;font:13px/1.5 system-ui,sans-serif;opacity:.75";
    var link = proLink(null);
    link.setAttribute("data-juw12-text", "long");
    link.style.color = "inherit";
    row.append("Free to use. ", link, " \u00b7 one pass for every juw12 app");
    document.body.appendChild(row);
    mark();
  }

  function apply() {
    document.documentElement.setAttribute("data-pro", isOn(state) ? "on" : "off");
    mark();
    document.dispatchEvent(new CustomEvent("juw12pro", { detail: api() }));
  }

  window.juw12Pro = {
    hub: HUB,
    active: false,
    name: "",
    until: "",
    waiting: false,
    /* save a GitHub name in this browser and ask the list; resolves with this object */
    set: function (name) {
      state = { name: clean(name), until: "", asked: 0 };
      write(state);
      return ask();
    },
    clear: function () {
      state = {};
      write(state);
      apply();
    },
    refresh: ask,
  };

  function start() {
    apply();
    var age = Date.now() - (state.asked || 0);
    if (state.name && age > (isOn(state) ? 6 * HOUR : HOUR / 6)) ask();
    setTimeout(line, 4000);
    if (window.MutationObserver && !onHub) {
      var timer = 0;
      var watcher = new MutationObserver(function () {
        clearTimeout(timer);
        timer = setTimeout(mark, 500);
      });
      watcher.observe(document.body, { childList: true, subtree: true });
      setTimeout(function () {
        watcher.disconnect();
      }, 120000);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }
})();
