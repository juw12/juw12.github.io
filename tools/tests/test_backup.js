
const assert = require("assert");
const B = require(process.argv[2]);

class Store {
  constructor(items, limit) { this.items = new Map(Object.entries(items || {})); this.limit = limit || Infinity; }
  get length() { return this.items.size; }
  key(i) { return Array.from(this.items.keys())[i] ?? null; }
  getItem(k) { return this.items.has(k) ? this.items.get(k) : null; }
  removeItem(k) { this.items.delete(k); }
  setItem(k, v) {
    let used = 0;
    this.items.forEach((value, key) => { if (key !== k) used += key.length + value.length; });
    if (used + k.length + String(v).length > this.limit) { const e = new Error("QuotaExceededError"); e.name = "QuotaExceededError"; throw e; }
    this.items.set(k, String(v));
  }
  dump() { return Object.fromEntries(Array.from(this.items.entries()).sort()); }
}

const phone = () => new Store({
  "mise.save.v1": JSON.stringify({ day: 12, coins: 340 }),
  "teduh.save.v1": JSON.stringify({ island: "north", crops: [1, 2, 3] }),
  "teduh.settings.v1": JSON.stringify({ lang: "id" }),
  "tagalong.v1": JSON.stringify({ trips: [{ name: "Batam", bills: [12.5, 40] }] }),
  "tagalong.photo.1": "data:image/png;base64,AAAA",
  "kilat-theme": "dark",
  "cairn.theme": "light",
  "cairn.session": JSON.stringify({ token: "ghp_abcdefghijklmnopqrstuvwxyz0123" }),
  "retrace.llm": JSON.stringify({ apiKey: "sk-abcdefghijklmnop", model: "x" }),
  "telisik.settings.v1": JSON.stringify({ openai_api_key: "abcdefgh12345678" }),
  "telisik.history.v1": "[]",
  "telisik.cache.v1": "x".repeat(5000),
  "rrc:repo": "cached",
  "juw12-pro": JSON.stringify({ name: "someone", until: "2027-01-01" }),
  "__probe": "1",
  "stall:v2": "a maker's list",
});

let passed = 0;
const test = (name, run) => { run(); passed += 1; console.log("ok  " + name); };

test("items are sorted to their app, unknown ones to Other, Other last", () => {
  const found = B.collect(phone());
  const names = found.rows.map((r) => r.name);
  assert.deepStrictEqual(names, ["Cairn", "EarlyStar", "Kilat", "Mise", "Retrace", "Tagalong", "Teduh", "Telisik", "Other juw12 apps"]);
  const by = Object.fromEntries(found.rows.map((r) => [r.id, r]));
  assert.strictEqual(by.teduh.count, 2);
  assert.strictEqual(by.tagalong.count, 2);
  assert.deepStrictEqual(Object.keys(by.other.keys), ["stall:v2"]);
});

test("keys, tokens and passwords stay out; so do caches, the pass and test items", () => {
  const made = B.make(phone(), new Date("2026-12-09T02:00:00Z"));
  const text = JSON.stringify(made);
  for (const secret of ["ghp_abcdefghijklmnopqrstuvwxyz0123", "sk-abcdefghijklmnop", "abcdefgh12345678", "someone", "cached"]) {
    assert.ok(!text.includes(secret), secret + " is in the backup");
  }
  assert.ok(!("juw12-pro" in (made.apps.other || { keys: {} }).keys));
  assert.ok(!made.apps.retrace, "an app with only a secret is not in the file");
  assert.deepStrictEqual(Object.keys(made.apps.telisik.keys), ["telisik.history.v1"]);
  const found = B.collect(phone());
  assert.strictEqual(found.secrets, 3);
  assert.strictEqual(made.format, "juw12-backup");
  assert.strictEqual(made.made, "2026-12-09T02:00:00.000Z");
});

test("round trip: a backup from one browser put into an empty one gives the same saves", () => {
  const old = phone();
  const file = JSON.stringify(B.make(old, new Date()));
  const fresh = new Store({});
  const backup = B.read(file);
  const result = B.restore(backup, backup.rows.map((r) => r.id), fresh);
  assert.strictEqual(result.ok, true);
  assert.strictEqual(fresh.getItem("mise.save.v1"), old.getItem("mise.save.v1"));
  assert.strictEqual(fresh.getItem("tagalong.photo.1"), old.getItem("tagalong.photo.1"));
  assert.strictEqual(fresh.getItem("stall:v2"), "a maker's list");
  assert.strictEqual(fresh.getItem("cairn.session"), null);
  assert.strictEqual(fresh.length, result.written);
  assert.deepStrictEqual(B.make(fresh, new Date(0)).apps, B.make(old, new Date(0)).apps);
});

test("restore replaces only the ticked apps and never touches a key or the pass", () => {
  const file = JSON.stringify(B.make(phone(), new Date()));
  const here = new Store({
    "mise.save.v1": JSON.stringify({ day: 1 }),
    "teduh.save.v1": JSON.stringify({ island: "mine" }),
    "teduh.old-slot": "gone after restore",
    "cairn.session": "my-own-token",
    "juw12-pro": "mine",
    "vow.v1": "untouched",
  });
  const backup = B.read(file);
  const plan = Object.fromEntries(B.plan(backup, here).map((r) => [r.id, r.here]));
  assert.strictEqual(plan.teduh, 2);
  assert.strictEqual(plan.mise, 1);
  assert.strictEqual(plan.tagalong, 0);
  const result = B.restore(backup, ["teduh", "cairn"], here);
  assert.strictEqual(result.ok, true);
  assert.strictEqual(JSON.parse(here.getItem("teduh.save.v1")).island, "north");
  assert.strictEqual(here.getItem("teduh.old-slot"), null);
  assert.strictEqual(JSON.parse(here.getItem("mise.save.v1")).day, 1, "Mise was not ticked");
  assert.strictEqual(here.getItem("cairn.session"), "my-own-token");
  assert.strictEqual(here.getItem("cairn.theme"), "light");
  assert.strictEqual(here.getItem("juw12-pro"), "mine");
  assert.strictEqual(here.getItem("vow.v1"), "untouched");
});

test("a full store: nothing is changed and the result says so", () => {
  const file = JSON.stringify(B.make(phone(), new Date()));
  const start = { "teduh.save.v1": "small", "mise.save.v1": "keep", "vow.v1": "y".repeat(60) };
  const here = new Store(start, 120);
  const backup = B.read(file);
  const result = B.restore(backup, ["teduh", "tagalong", "mise"], here);
  assert.strictEqual(result.ok, false);
  assert.deepStrictEqual(here.dump(), start);
});

test("a made-up file cannot write the pass, a key, or another app's items", () => {
  const crafted = JSON.stringify({
    format: "juw12-backup", version: 1, made: "x",
    apps: {
      mise: { keys: { "mise.save.v1": "fine", "juw12-pro": "{\"name\":\"x\",\"until\":\"2099-01-01\"}", "teduh.save.v1": "wrong app", "mise.n": 5 } },
      cairn: { keys: { "cairn.session": "stolen", "cairn.theme": "{\"token\":\"abcdefghijkl\"}" } },
      other: { keys: { "juw12-pro": "x", "__probe": "x" } },
      nosuch: { keys: { "a": "b" } },
    },
  });
  const backup = B.read(crafted);
  assert.deepStrictEqual(backup.rows.map((r) => [r.id, Object.keys(r.keys)]), [["mise", ["mise.save.v1"]]]);
  assert.strictEqual(backup.dropped, 8);
});

test("files that are not a backup get a plain sentence", () => {
  const sentences = [];
  for (const bad of ["", "hello", "[]", "{}", JSON.stringify({ format: "juw12-backup", version: 2, apps: {} }), JSON.stringify({ format: "juw12-backup", version: 1, apps: { mise: { keys: {} } } })]) {
    try { B.read(bad); assert.fail("accepted: " + bad); } catch (e) { assert.ok(e.plain, String(e)); sentences.push(e.message); }
  }
  assert.strictEqual(new Set(sentences).size >= 4, true);
});

test("sizes and file names read well", () => {
  assert.strictEqual(B.sizeText(532), "532 characters");
  assert.strictEqual(B.sizeText(15340), "15.3 KB");
  assert.strictEqual(B.sizeText(2300000), "2.3 MB");
  assert.strictEqual(B.fileName(new Date("2026-12-09T02:00:00Z")), "juw12-backup-2026-12-09.json");
  assert.strictEqual(B.fileName(new Date("2026-12-09T02:00:00Z"), true), "juw12-before-restore-2026-12-09.json");
});

console.log(passed + " passed");
