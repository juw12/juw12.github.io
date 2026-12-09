
const vm = require("vm");
const fs = require("fs");
const source = fs.readFileSync(process.argv[2], "utf8");

class El {
  constructor(tag) { this.tag = tag; this.attrs = {}; this.kids = []; this.parent = null; this.style = {}; this._text = null; }
  get children() { return this.kids.filter((k) => k instanceof El); }
  get className() { return this.attrs.class || ""; }
  set className(v) { this.attrs.class = v; }
  get target() { return this.attrs.target || ""; }
  set target(v) { this.attrs.target = v; }
  set rel(v) { this.attrs.rel = v; }
  set href(v) { this.attrs.href = v; }
  get href() { return this.attrs.href || ""; }
  set title(v) { this.attrs.title = v; }
  getAttribute(n) { return n in this.attrs ? this.attrs[n] : null; }
  setAttribute(n, v) { this.attrs[n] = String(v); }
  get textContent() { return this.kids.map((k) => (typeof k === "string" ? k : k.textContent)).join(""); }
  set textContent(v) { this.kids = [String(v)]; }
  append(...nodes) { nodes.forEach((n) => { if (n instanceof El) n.parent = this; this.kids.push(n); }); }
  appendChild(n) { this.append(n); return n; }
  after(...nodes) { const at = this.parent.kids.indexOf(this); nodes.forEach((n) => { if (n instanceof El) n.parent = this.parent; }); this.parent.kids.splice(at + 1, 0, ...nodes); }
  all(out = []) { this.children.forEach((k) => { out.push(k); k.all(out); }); return out; }
  html() { const a = Object.entries(this.attrs).map(([k, v]) => ` ${k}="${v}"`).join(""); return `<${this.tag}${a}>` + this.kids.map((k) => (typeof k === "string" ? k : k.html())).join("") + `</${this.tag}>`; }
}

async function run(label, { stored, anchors, scriptAttrs, lateAnchor, tall }) {
  const html = new El("html"); html.scrollHeight = tall ? 2400 : 800; const body = new El("body"); html.append(body);
  (anchors || []).forEach((spec) => { const a = new El("a"); a.attrs.href = "https://github.com/sponsors/juw12"; Object.assign(a.attrs, spec.attrs || {}); if (spec.icon) a.append(new El("svg")); else a.textContent = spec.text; body.append(a); });
  const store = stored ? { "juw12-pro": JSON.stringify(stored) } : {};
  const events = [];
  const pick = (selector) => {
    const every = body.all();
    if (selector.startsWith('a[href*="github.com/sponsors/juw12"]:not')) return every.filter((e) => e.tag === "a" && e.href.includes("github.com/sponsors/juw12") && e.getAttribute("data-juw12-pro") === null);
    if (selector === 'a[data-juw12-pro="link"]') return every.filter((e) => e.tag === "a" && e.getAttribute("data-juw12-pro") === "link");
    if (selector.startsWith("[data-juw12-pro='link']")) return every.filter((e) => ["link", "line"].includes(e.getAttribute("data-juw12-pro")));
    throw new Error("selector not in the stub: " + selector);
  };
  const document = {
    readyState: "complete", body, documentElement: html,
    currentScript: { getAttribute: (n) => (scriptAttrs || {})[n] ?? null },
    createElement: (tag) => new El(tag),
    querySelectorAll: pick, querySelector: (s) => pick(s)[0] || null,
    addEventListener: () => {}, dispatchEvent: (e) => events.push(e.detail && { active: e.detail.active, until: e.detail.until, waiting: e.detail.waiting }),
  };
  const sandbox = {
    document, location: { href: "https://juw12.github.io/kilat/", pathname: "/kilat/" },
    localStorage: { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; }, removeItem: (k) => { delete store[k]; } },
    innerHeight: 800, crypto: globalThis.crypto, fetch, TextEncoder, CustomEvent, Promise, JSON, Date, Array, String, Uint8Array, encodeURIComponent,
    setTimeout: (fn, ms) => setTimeout(fn, ms / 100), clearTimeout,
  };
  sandbox.window = sandbox;
  vm.runInNewContext(source, sandbox);
  if (lateAnchor) setTimeout(() => { const a = new El("a"); a.attrs.href = "https://github.com/sponsors/juw12"; a.textContent = "late"; body.append(a); sandbox.window.juw12Pro.refresh(); }, 200);
  await new Promise((r) => setTimeout(r, 6000));
  console.log("--- " + label);
  console.log("html data-pro=" + html.getAttribute("data-pro") + " | active=" + sandbox.window.juw12Pro.active + " until=" + sandbox.window.juw12Pro.until + " waiting=" + sandbox.window.juw12Pro.waiting);
  console.log(body.html());
  console.log("stored: " + (store["juw12-pro"] || "(nothing)").replace(/"asked":\d+/, '"asked":N'));
}

(async () => {
  await run("paid name, text link + icon link", { stored: { name: "juw12" }, anchors: [{ text: "Support", attrs: { class: "foot", target: "_blank" } }, { icon: true }] });
  await run("name that did not pay", { stored: { name: "someone-who-did-not-pay" }, anchors: [{ text: "Support this project", attrs: { style: "color:inherit" } }] });
  await run("no name, no support link, page scrolls: the line", { anchors: [], tall: true });
  await run("no name, no support link, full-screen app: nothing", { anchors: [] });
  await run("no name, page scrolls, line switched off", { anchors: [], tall: true, scriptAttrs: { "data-pro-line": "off" } });
  const hub = {}; 
})();
