/* The twenty evenings of a hero nobody believes in, and the show of the day.
   A level is a list of small scenes (patterns). What a banana is worth is worked out from what a normal player has at that place. */
(function () {
  "use strict";
  const NILO = window.NILO, { KINDS, nice, through } = NILO.rules;

  const WORLDS = [
    { name: "THE TOWN", look: "day" }, { name: "MONSTER NIGHT", look: "night" }, { name: "COMPLIMENT DAY", look: "love" }, { name: "THE KING'S LAW", look: "law" },
  ];
  /* boss = the picture, who = what stands on the badge. aim: how much a normal run has at the end, compared with the boss.
     new = the thing that is met here for the first time. The spoken words are in sound/lines.json (in1, won1 ...). */
  const LEVELS = [
    { boss: "post", who: "A POST", believers: 60, aim: 1.55, count: 6 },
    { boss: "sheep", who: "A SHEEP", believers: 300, aim: 1.30, count: 9, fresh: "both" },
    { boss: "vex", who: "VEX", believers: 3000, aim: 1.15, count: 10, fresh: "washing" },
    { boss: "barrel", who: "A BARREL", believers: 8000, aim: 1.08, count: 11, fresh: "bucket" },
    { boss: "captain", who: "THE CAPTAIN", believers: 12000, aim: 0.85, count: 12, fresh: "fans" },
    { boss: "stone", who: "A FAMOUS STONE", believers: 20000, aim: 1.00, count: 12, fresh: "sheep" },
    { boss: "vex", who: "VEX, AWAKE", believers: 30000, aim: 0.95, count: 12, fresh: "trough" },
    { boss: "captain", who: "THE CAPTAIN, AGAIN", believers: 40000, aim: 0.88, count: 13, fresh: "words" },
    { boss: "sheep", who: "THE SHEEP, TRAINED", believers: 50000, aim: 0.85, count: 13, fresh: "shoes" },
    { boss: "monster", who: "THE MONSTER", believers: 60000, aim: 0.68, count: 14, fresh: "slide" },
    { boss: "vex", who: "VEX, VERY NICE", believers: 100000, aim: 0.80, count: 14, fresh: "crowd" },
    { boss: "golden", who: "MY STATUE", believers: 150000, aim: 0.72, count: 14, fresh: "medal" },
    { boss: "captain", who: "THE CAPTAIN, HUGGING", believers: 220000, aim: 0.70, count: 15, fresh: "granny" },
    { boss: "post", who: "THE POST, FAMOUS", believers: 300000, aim: 0.66, count: 15, fresh: "drift" },
    { boss: "heart", who: "LOVE ITSELF", believers: 500000, aim: 0.55, count: 16, fresh: "wall" },
    { boss: "sign", who: "A SIGN", believers: 600000, aim: 0.62, count: 15, fresh: "signs" },
    { boss: "crown", who: "AN EMPTY CROWN", believers: 700000, aim: 0.58, count: 16, fresh: "trap" },
    { boss: "captain", who: "THE CAPTAIN, NOT LAUGHING", believers: 800000, aim: 0.56, count: 16, fresh: "words" },
    { boss: "king", who: "THE KING", believers: 1000000, aim: 0.50, count: 17, fresh: "medal" },
    { boss: "king vex", who: "KING VEX", believers: 2000000, aim: 0.44, count: 18, fresh: "crowd" },
  ];
  const FREE = 10; // the first two worlds are free

  /* Two gates with words: the silly one is the good one. */
  const CHOICES = [["TRIP", "TROPHY"], ["WET\nPANTS", "NICE\nHAIR"], ["DANCE\nBADLY", "BE\nCOOL"], ["LOSE", "WIN"], ["LOUD\nBURP", "SMELL\nNICE"], ["CLOWN", "KING"], ["PIE IN\nFACE", "KISS ON\nCHEEK"], ["GOOSE", "DOVE"],
    ["FALL IN\nMUD", "FALL IN\nLOVE"], ["BIG\nSHOES", "BIG\nHEART"], ["SILLY\nHAT", "GOLD\nMEDAL"], ["SOAP", "HOPE"], ["SING\nBADLY", "SAY\nPLEASE"], ["LAUGH", "LIKE"], ["SCREAM", "SMILE"], ["OOPS", "BRAVO"]];

  /** The same numbers for the same seed, on every machine. */
  function dice(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  const PATTERNS = {
    choice(p) { const s = p.side(); p.noses(s * 1.35, 0, 3); p.gag(s * 1.35, 5.4); p.bad(-s * 1.35, 5.4); return 7; },
    trap(p) { const s = p.side(); p.noses(-s * 1.3, 0, 3); p.bad(-s * 1.3, 5); p.gag(s * 1.5, 6.4); return 8; },
    chain(p) { const s = p.side(); for (let k = 0; k < 3; k++) { const x = (k % 2 ? -s : s) * 1.35; p.gag(x, 1 + k * 8); if (k) p.bad(-x, 1 + k * 8); } return 18; },
    wall(p) { const lanes = [-1.95, -0.65, 0.65, 1.95], gap = p.pick(lanes); lanes.forEach((x) => { if (x !== gap) p.put("heart", x, 3); }); p.gag(gap, 5.4); return 7; },
    pair(p) { p.gag(-1.35, 1); p.gag(1.35, 1); p.put("heart", 0, 1.2); return 4; },
    fans(p) { const s = p.side(); p.put("fan", s * 1.0, 9, { runs: 2.5 }); p.noses(-s * 1.5, 2, 3); p.gag(-s * 1.5, 7); return 11; },
    crowd(p) { const s = p.side(); p.put("fan", s * 1.7, 8, { runs: 2.4 }); p.put("fan", -s * 0.4, 12, { runs: 2.4 }); p.gag(-s * 1.7, 8); p.gag(s * 1.5, 16); return 18; },
    slide(p) { p.put("heart", 0, 4, { sway: { wide: 1.9, rate: 1.7, from: p.random() * 6 } }); p.gag(0, 8); p.noses(0, 5, 2); return 10; },
    drift(p) { const s = p.side(); p.put("bouquet", 0, 2, { sway: { wide: 1.8, rate: 1.9, from: 0 } }); p.put("heart", 0, 6, { sway: { wide: 1.8, rate: 1.9, from: 2.2 } }); p.gag(s * 1.4, 9); p.gag(-s * 1.4, 9); return 11; },
    washing(p) { p.noses(p.side() * 0.8, 0, 3); p.put("washing", 0, 5); return 8; },
    sheep(p) { const x = p.side() * 0.9; p.put("sheep", x, 1); p.noses(x, 5, 9, 1.5); [8, 13, 18].forEach((y) => { p.put("heart", x, y); p.put("heart", x + (x > 0 ? -1.3 : 1.3), y); }); return 24; },
    bucket(p) { const x = p.side() * 1.0; p.put("bucket", x, 1); [-1.95, -0.65, 0.65, 1.95].forEach((lane) => p.put("heart", lane, 10)); p.noses(x, 5, 6, 1.4); p.gag(-x, 15); return 18; },
    medal(p) { const s = p.side(); p.noses(0, 0, 4); p.put("medal", 0, 6); p.gag(s * 1.75, 6.4); return 9; },
    stall(p) { const s = p.side(); p.put("stall", s * 1.45, 3); p.bad(-s * 1.3, 3); return 6; },
    trough(p) { const s = p.side(); p.put("trough", s * 1.15, 3); p.bad(-s * 1.5, 3); return 6; },
    barrels(p) { p.put("barrel", -1.75, 2); p.put("barrel", 1.75, 2); p.bad(0, 2); p.noses(p.side() * 1.75, -2, 2); return 5; },
    shoes(p) { const s = p.side(); p.put("shoes", s * 1.1, 1); p.gag(-s * 1.1, 8); p.gag(s * 1.1, 16); p.bad(-s * 1.1, 16); return 18; },
    granny(p) { const s = p.side(); p.put("granny", 0, 5, { sway: { wide: 1.3, rate: 0.9, from: 0 } }); p.gag(s * 1.75, 7.5); p.gag(-s * 1.75, 7.5); return 9; },
    signs(p) { const s = p.side(); p.put("sign", s * 1.6, 2); p.put("sign", s * 0.2, 2); p.bad(-s * 1.4, 2); return 5; },
    mara(p) { const s = p.side(); p.put("mara", s * 2.05, 4); p.noses(-s * 1.2, 0, 3); p.gag(-s * 1.2, 5); return 8; },
    math(p) { const s = p.side(); p.gates(3, s, p.random() < 0.5 ? ["+", 0.42] : ["x", 2], p.random() < 0.5 ? ["-", 0.34] : ["/", 2]); return 5; },
    both(p) { const s = p.side(); p.gates(3, s, ["x", 2], ["+", p.random() < 0.5 ? 0.62 : 1.5]); return 5; },
    words(p) { const s = p.side(), pair = p.words(); p.gates(3, s, ["x", 2, pair[0]], ["/", 2, pair[1]]); return 5; },
    moving(p) { const s = p.side(); p.gates(4, s, ["x", 2], ["-", 0.36], { slide: { wide: 1.35, rate: 1.5, from: p.random() * 6 } }); return 7; },
  };
  /* What can happen where, and how often. */
  const MIX = [
    { gags: ["banana", "rake", "pie"], bad: ["heart"], scenes: { choice: 3, chain: 3, pair: 1, wall: 1, washing: 1, bucket: 1, fans: 1.5, stall: 1 }, gates: { math: 3, both: 2 } },
    { gags: ["banana", "rake", "stone", "barrel"], bad: ["heart", "bouquet"], scenes: { choice: 2, chain: 3, barrels: 2, trough: 2, sheep: 1.4, stall: 1, bucket: 1, slide: 1.4, washing: 0.8, shoes: 1, fans: 1.2 }, gates: { math: 2, both: 2, moving: 1.4, words: 1 } },
    { gags: ["banana", "rake", "pie", "stone"], bad: ["heart", "bouquet"], scenes: { choice: 1, chain: 2, wall: 3, crowd: 2.4, granny: 2, medal: 2, drift: 2, fans: 1.4, sheep: 1.2, bucket: 1.2, shoes: 0.8, washing: 0.7 }, gates: { words: 3, math: 1, both: 1, moving: 1 } },
    { gags: ["banana", "rake", "pie", "barrel", "sign"], bad: ["heart", "bouquet", "medal"], scenes: { chain: 3, signs: 2.4, trap: 2, medal: 1.6, crowd: 1.6, wall: 1.6, trough: 1.4, granny: 1, drift: 1.4, sheep: 1, bucket: 1, shoes: 1, washing: 0.6 }, gates: { words: 3, both: 1.4, moving: 2 } },
  ];

  /** Lays the scenes behind each other. start = laughs at the beginning. Returns the things on the road and what a normal player has at the end. */
  function lay(spec, start, plan) {
    const random = dice(spec.seed), items = [], mix = MIX[spec.world], used = [];
    let y = 17, have = start;
    const p = {
      random, pick: (list) => list[Math.floor(random() * list.length)], side: () => (random() < 0.5 ? -1 : 1),
      put(kind, x, dy, more) {
        const fact = KINDS[kind], n = fact.gag ? nice(have * fact.gag) : fact.love ? have * fact.love : 0;
        items.push({ kind, x, y: y + dy, n, ...more });
        if (fact.gag) p.gain += n * 0.8;
      },
      gag(x, dy) { p.put(p.pick(mix.gags), x, dy); }, bad(x, dy) { p.put(p.pick(mix.bad), x, dy); },
      noses(x, dy, count, apart = 1.25) { for (let i = 0; i < count; i++) items.push({ kind: "nose", x, y: y + dy + i * apart, n: 0 }); },
      words() { let pair; do { pair = p.pick(CHOICES); } while (used.includes(pair) && used.length < CHOICES.length); used.push(pair); return pair; },
      gates(dy, side, good, bad, more) {
        const make = ([sign, amount, word], isGood) => { const n = sign === "+" || sign === "-" ? nice(have * amount) : amount, op = { sign, n, good: isGood }; op.text = word || (sign === "x" ? "×" : sign === "/" ? "÷" : sign === "-" ? "−" : "+") + n.toLocaleString("en-US"); if (word) op.word = true; return op; };
        const a = make(good, true), b = make(bad, bad[0] === "+"); // two good gates: the better one has to be worked out
        items.push({ kind: "gates", x: 0, y: y + dy, left: side < 0 ? a : b, right: side < 0 ? b : a, ...more });
        have = Math.max(1, 0.8 * Math.max(through(a, have), through(b, have)) + 0.2 * Math.min(through(a, have), through(b, have)));
      },
      gain: 0,
    };
    plan(p, (scene) => {
      p.gain = 0; const long = typeof scene === "function" ? scene(p) : PATTERNS[scene](p);
      have += p.gain * (scene === "pair" || scene === "barrels" || scene === "granny" || scene === "signs" || scene === "drift" ? 0.55 : 1); // only one of two can be hit
      y += long + (spec.apart || 5);
    });
    items.sort((a, b) => a.y - b.y);
    return { items, length: y + 6, have };
  }

  /** The first level is laid by hand: every scene teaches one thing. */
  function firstPlan(p, scene) {
    scene(() => { p.noses(0, -4, 4); p.put("banana", 0, 3); return 5; });
    scene(() => { p.noses(-1.35, 0, 3); p.put("rake", -1.35, 5); p.put("heart", 1.35, 5); return 6; });
    scene(() => { p.gates(3, 1, ["+", 0.6], ["-", 0.4]); return 5; });
    scene(() => { p.put("heart", -1.35, 2); p.noses(1.35, 0, 2); p.put("pie", 1.35, 4); return 5; });
    scene(() => { p.put("banana", -1.35, 1); p.put("rake", 1.35, 8.5); p.put("heart", -1.35, 8.5); return 10; });
    scene(() => { p.gates(3, -1, ["x", 2], ["-", 0.4]); return 5; });
  }
  function weighted(p, table, last) {
    const names = Object.keys(table).filter((name) => name !== last); let sum = names.reduce((all, name) => all + table[name], 0) * p.random();
    for (const name of names) { sum -= table[name]; if (sum <= 0) return name; }
    return names[names.length - 1];
  }
  const planOf = (spec) => (p, scene) => {
    const mix = MIX[spec.world], known = spec.number ? new Set(LEVELS.slice(0, spec.number).map((one) => one.fresh).concat(["choice", "chain", "pair", "math", "stall", "barrels", "bucket"])) : null;
    const allow = (table) => Object.fromEntries(Object.entries(table).filter(([name]) => !known || known.has(name) || spec.world > 1));
    const scenes = allow(mix.scenes), gates = allow(mix.gates), mara = Math.round(spec.count * 0.55), isGate = Boolean(PATTERNS[spec.fresh] && (MIX.some((one) => one.gates[spec.fresh])));
    let last = "";
    for (let i = 0; i < spec.count; i++) {
      let name;
      if (i === 1 && spec.fresh && !isGate) name = spec.fresh;
      else if (i === 2 && isGate) name = spec.fresh;
      else if (i === spec.count - 1 || i % 4 === 2) name = weighted(p, gates, last);
      else if (i === mara && (spec.number || 2) > 1) { scene("mara"); name = weighted(p, scenes, last); } else name = weighted(p, scenes, last);
      scene(name); last = name;
    }
  };

  function make(spec) {
    const plan = spec.number === 1 ? firstPlan : planOf(spec), trial = lay(spec, 1000, plan);
    const start = Math.max(3, nice(spec.believers * spec.aim / (trial.have / 1000))), made = lay(spec, start, plan);
    return { ...spec, items: made.items, length: made.length, start, normal: made.have };
  }
  /** Level 1 to 20, and after that one encore after the other. */
  function level(number) {
    if (number > LEVELS.length) { // encores: the bosses come back, stronger every time
      const more = number - LEVELS.length, back = LEVELS[4 + (more * 7) % 16];
      return make({ ...back, number, world: more % 4, seed: 7000 + number * 131, believers: nice(2e6 * Math.pow(1.3, more)), aim: 0.42, count: 18, fresh: null, speed: 1.18, beat: 5, apart: 5, encore: more });
    }
    const one = LEVELS[number - 1], world = Math.floor((number - 1) / 5);
    return make({ ...one, number, world, seed: 7000 + number * 131 + (one.more || 0), speed: 1 + Math.min(0.16, (number - 1) * 0.0085), beat: 3.1 + number * 0.09, apart: number < 4 ? 6 : 5 });
  }
  /** One road for everybody, a new one every day. */
  function daily(day) { // "2026-12-24"
    const seed = Number(day.replace(/-/g, "")), random = dice(seed), bosses = LEVELS.filter((one, i) => i >= 4), boss = bosses[Math.floor(random() * bosses.length)];
    return make({ ...boss, number: 0, world: Math.floor(random() * 4), seed, believers: 100000, aim: 1.25, count: 16, fresh: null, speed: 1.1, beat: 4, apart: 5, daily: day });
  }

  NILO.levels = { WORLDS, LEVELS, FREE, count: LEVELS.length, level, daily, CHOICES, PATTERNS, dice };
})();
