/* juw12 backup: everything the juw12 apps saved in this browser, in one file.

   All apps on juw12.github.io keep their saves in the same browser store (localStorage of this site).
   This file reads that store, sorts the items by app, makes one JSON file of them and can put such a
   file back. It sends nothing anywhere.

   Left out on purpose: items that may hold a key, token or password, and caches an app fetches again.
   Used by https://juw12.github.io/pro/ . Works in node too (module.exports) so it can be tested.
*/
(function (root) {
  "use strict";

  var FORMAT = "juw12-backup";
  var VERSION = 1;
  var MAX_FILE = 12 * 1024 * 1024;

  /* Which app an item belongs to: by the start of its name. */
  var APPS = [
    { id: "cairn", name: "Cairn", starts: ["cairn."] },
    { id: "goalie", name: "Goalie and Steward", starts: ["scopeguard-"] },
    { id: "earlystar", name: "EarlyStar", starts: ["rr:", "rrc:"] },
    { id: "buddy", name: "Buddy", starts: ["buddy-"] },
    { id: "retrace", name: "Retrace", starts: ["retrace.", "retrace-"] },
    { id: "telisik", name: "Telisik", starts: ["telisik.", "sumber."] },
    { id: "kilat", name: "Kilat", starts: ["kilat-"] },
    { id: "scentvec", name: "scentvec", starts: ["scentvec-"] },
    { id: "jepret", name: "Jepret", starts: ["jepret-"] },
    { id: "ruang", name: "Ruang", starts: ["ruang:"] },
    { id: "tagalong", name: "Tagalong", starts: ["tagalong."] },
    { id: "nudge", name: "Nudge", starts: ["nudge:"] },
    { id: "meetline", name: "Meetline", starts: ["meetline:", "meetline-"] },
    { id: "vow", name: "Vow", starts: ["vow."] },
    { id: "lahap", name: "Lahap", starts: ["lahap:"] },
    { id: "morrow", name: "Morrow", starts: ["lv-", "mp-"] },
    { id: "batam-uncle-says", name: "Batam Uncle Says", starts: ["bus_"] },
    { id: "mlbb-blame", name: "Who Threw?", starts: ["mlbb-analyzer-"] },
    { id: "teduh", name: "Teduh", starts: ["teduh."] },
    { id: "neon-coast", name: "Neon Coast", starts: ["neon-coast-"] },
    { id: "mise", name: "Mise", starts: ["mise."] },
    { id: "riak", name: "Riak", starts: ["riak."] },
    { id: "bilas", name: "Bilas", starts: ["bilas."] },
    { id: "nongkrong", name: "Nongkrong", starts: ["nk:"] },
    { id: "hoki", name: "Hoki", starts: ["hoki."] },
  ];
  var OTHER = { id: "other", name: "Other juw12 apps", starts: [] };

  /* Never read or written: the pass itself and test items. */
  var NEVER = ["juw12-pro", "__probe", "bilas.test", "lahap:probe"];
  /* Fetched again by the app, so not worth carrying. */
  var CACHE = ["rrc:", "retrace-tree:", "telisik.cache.", "telisik.backoff."];
  var SECRET_NAME = /(token|secret|session|passw|credential|api[-_.]?key|\.llm$|prooflogin)/i;
  var SECRET_VALUE = /"[a-z_]*(?:api[-_]?key|token|secret|password)[a-z_]*"\s*:\s*"[^"]{8,}"|(?:ghp_|gho_|github_pat_|sk-|xox[bp]-)[A-Za-z0-9_-]{10,}/i;

  function startsWithAny(key, list) {
    for (var i = 0; i < list.length; i += 1) {
      if (key.indexOf(list[i]) === 0) return true;
    }
    return false;
  }

  function appOf(key) {
    for (var i = 0; i < APPS.length; i += 1) {
      if (startsWithAny(key, APPS[i].starts)) return APPS[i];
    }
    return OTHER;
  }

  function appById(id) {
    for (var i = 0; i < APPS.length; i += 1) {
      if (APPS[i].id === id) return APPS[i];
    }
    return id === OTHER.id ? OTHER : null;
  }

  /* "" = goes in the backup; otherwise the reason it stays out. */
  function whyOut(key, value) {
    if (NEVER.indexOf(key) !== -1) return "never";
    if (startsWithAny(key, CACHE)) return "cache";
    if (SECRET_NAME.test(key) || SECRET_VALUE.test(String(value || ""))) return "secret";
    return "";
  }

  function keysOf(storage) {
    var keys = [];
    for (var i = 0; i < storage.length; i += 1) {
      var key = storage.key(i);
      if (typeof key === "string") keys.push(key);
    }
    return keys.sort();
  }

  /* What is saved here, by app. Sizes are in characters of name plus value. */
  function collect(storage) {
    var apps = {};
    var order = [];
    var total = 0;
    var kept = 0;
    var secrets = 0;
    keysOf(storage).forEach(function (key) {
      var value = storage.getItem(key);
      if (typeof value !== "string") return;
      var size = key.length + value.length;
      total += size;
      var why = whyOut(key, value);
      if (why === "never") return;
      var app = appOf(key);
      if (!apps[app.id]) {
        apps[app.id] = { id: app.id, name: app.name, keys: {}, count: 0, size: 0, secret: 0, cache: 0 };
        order.push(app.id);
      }
      var row = apps[app.id];
      if (why) {
        row[why] += 1;
        if (why === "secret") secrets += 1;
        return;
      }
      row.keys[key] = value;
      row.count += 1;
      row.size += size;
      kept += 1;
    });
    var rows = order
      .map(function (id) {
        return apps[id];
      })
      .sort(function (a, b) {
        if ((a.id === OTHER.id) !== (b.id === OTHER.id)) return a.id === OTHER.id ? 1 : -1;
        return a.name.toLowerCase() < b.name.toLowerCase() ? -1 : 1;
      });
    return { rows: rows, total: total, kept: kept, secrets: secrets };
  }

  /* The backup itself: a plain object, written as JSON. `only` = app ids, or nothing for all. */
  function make(storage, now, only) {
    var found = collect(storage);
    var apps = {};
    found.rows.forEach(function (row) {
      if (only && only.indexOf(row.id) === -1) return;
      if (!row.count) return;
      apps[row.id] = { name: row.name, keys: row.keys };
    });
    return {
      format: FORMAT,
      version: VERSION,
      made: (now || new Date()).toISOString(),
      site: "https://juw12.github.io",
      note: "Saved data of the juw12 apps from one browser. Put it back at https://juw12.github.io/pro/",
      apps: apps,
    };
  }

  function fail(message) {
    var error = new Error(message);
    error.plain = true;
    throw error;
  }

  /* Read a backup file. Throws an Error with a plain sentence when the file is not one. Items that
     do not belong where the file says, or that this page never writes, are dropped and counted. */
  function read(text) {
    if (typeof text !== "string" || !text.trim()) fail("This file is empty.");
    if (text.length > MAX_FILE) fail("This file is too big to be a backup from this page.");
    var data;
    try {
      data = JSON.parse(text);
    } catch (error) {
      fail("This is not a backup file from this page (it is not JSON).");
    }
    if (!data || data.format !== FORMAT || typeof data.apps !== "object" || !data.apps || Array.isArray(data.apps)) {
      fail("This is not a backup file from this page.");
    }
    if (data.version !== VERSION) fail("This backup was made by a newer page. Load this page again and try once more.");
    var rows = [];
    var dropped = 0;
    Object.keys(data.apps).forEach(function (id) {
      var app = appById(id);
      var entry = data.apps[id];
      if (!app || !entry || typeof entry.keys !== "object" || !entry.keys || Array.isArray(entry.keys)) {
        dropped += 1;
        return;
      }
      var keys = {};
      var count = 0;
      var size = 0;
      Object.keys(entry.keys).forEach(function (key) {
        var value = entry.keys[key];
        if (typeof value !== "string" || appOf(key).id !== app.id || whyOut(key, value)) {
          dropped += 1;
          return;
        }
        keys[key] = value;
        count += 1;
        size += key.length + value.length;
      });
      if (count) rows.push({ id: app.id, name: app.name, keys: keys, count: count, size: size });
    });
    if (!rows.length) fail("This backup holds nothing this page can put back.");
    return { made: typeof data.made === "string" ? data.made : "", rows: rows, dropped: dropped };
  }

  /* The items of one app that a restore replaces: its own, but never a left-out one. */
  function ownKeys(storage, id) {
    return keysOf(storage).filter(function (key) {
      return appOf(key).id === id && !whyOut(key, storage.getItem(key));
    });
  }

  /* For the list before a restore: how much of each app is saved here now. */
  function plan(backup, storage) {
    return backup.rows.map(function (row) {
      return { id: row.id, name: row.name, count: row.count, size: row.size, here: ownKeys(storage, row.id).length };
    });
  }

  /* Put the chosen apps back. An app's own items are replaced by the ones in the file. If the
     browser refuses an item (store full), everything is put back as it was and ok is false. */
  function restore(backup, ids, storage) {
    var before = {};
    var chosen = backup.rows.filter(function (row) {
      return ids.indexOf(row.id) !== -1;
    });
    chosen.forEach(function (row) {
      ownKeys(storage, row.id).forEach(function (key) {
        before[key] = storage.getItem(key);
      });
    });
    var written = 0;
    var removed = 0;
    try {
      Object.keys(before).forEach(function (key) {
        storage.removeItem(key);
        removed += 1;
      });
      chosen.forEach(function (row) {
        Object.keys(row.keys).forEach(function (key) {
          storage.setItem(key, row.keys[key]);
          written += 1;
        });
      });
    } catch (error) {
      chosen.forEach(function (row) {
        Object.keys(row.keys).forEach(function (key) {
          try {
            storage.removeItem(key);
          } catch (ignore) {
            /* keep going: the old items matter more */
          }
        });
      });
      Object.keys(before).forEach(function (key) {
        try {
          storage.setItem(key, before[key]);
        } catch (ignore) {
          /* cannot happen for an item that was here a moment ago */
        }
      });
      return { ok: false, written: 0, removed: 0, apps: 0 };
    }
    return { ok: true, written: written, removed: removed, apps: chosen.length };
  }

  function sizeText(chars) {
    if (chars < 1000) return chars + " characters";
    if (chars < 1000000) return Math.round(chars / 100) / 10 + " KB";
    return Math.round(chars / 100000) / 10 + " MB";
  }

  function fileName(now, before) {
    var day = (now || new Date()).toISOString().slice(0, 10);
    return (before ? "juw12-before-restore-" : "juw12-backup-") + day + ".json";
  }

  var api = {
    APPS: APPS,
    appOf: appOf,
    whyOut: whyOut,
    collect: collect,
    make: make,
    read: read,
    plan: plan,
    restore: restore,
    sizeText: sizeText,
    fileName: fileName,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.juw12Backup = api;
})(typeof self !== "undefined" ? self : this);
