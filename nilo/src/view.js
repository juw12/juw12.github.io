/* Everything that is seen: streets, crowd, slapstick, bosses, words and the camera. It looks at the run, it never changes it. */
(function () {
  "use strict";
  const NILO = window.NILO, G = NILO.gl, W = NILO.words, R = NILO.rules;
  const { place, times, spotOf } = G, clamp = R.clamp, TAU = Math.PI * 2;
  const mix = (a, b, t) => a + (b - a) * t, mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)], soft = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }, backOut = (t) => { t = clamp(t, 0, 1) - 1; return 1 + 2.7 * t * t * t + 1.7 * t * t; };
  const number = (n) => Math.round(n).toLocaleString("en-US");

  // ------------------------------------------------------------------ four streets
  const LOOKS = {
    day: { sun: [-0.42, -0.36, 0.83], sunC: [1.42, 1.24, 0.98], sky: [0.46, 0.60, 0.92], ground: [0.44, 0.36, 0.36], rimC: [1.0, 0.85, 0.62], rim: 1.1, fogC: [0.55, 0.74, 0.98], fog: 0.011, fogFrom: 22, fogMost: 0.8, lamp: 0.55, top: [0.07, 0.30, 0.88], low: [0.50, 0.78, 1.0], road: [1.04, 1.0, 0.97], side: [0.34, 0.62, 0.24], stars: 0 },
    night: { sun: [-0.45, -0.30, 0.80], sunC: [0.62, 0.62, 1.12], sky: [0.34, 0.27, 0.70], ground: [0.34, 0.18, 0.36], rimC: [1.0, 0.62, 0.40], rim: 1.5, fogC: [0.34, 0.17, 0.52], fog: 0.014, fogFrom: 18, fogMost: 0.85, lamp: 1.25, top: [0.030, 0.018, 0.15], low: [0.36, 0.16, 0.52], road: [0.82, 0.76, 1.06], side: [0.12, 0.26, 0.24], stars: 1 },
    love: { sun: [-0.40, -0.40, 0.82], sunC: [1.42, 1.18, 1.06], sky: [0.64, 0.55, 0.90], ground: [0.52, 0.36, 0.42], rimC: [1.0, 0.72, 0.86], rim: 1.2, fogC: [0.99, 0.66, 0.84], fog: 0.013, fogFrom: 20, fogMost: 0.85, lamp: 0.55, top: [0.20, 0.36, 0.92], low: [1.0, 0.68, 0.86], road: [1.10, 0.96, 1.0], side: [0.46, 0.64, 0.30], stars: 0 },
    law: { sun: [-0.62, -0.30, 0.52], sunC: [1.72, 1.02, 0.60], sky: [0.50, 0.42, 0.78], ground: [0.50, 0.30, 0.34], rimC: [1.0, 0.66, 0.38], rim: 1.5, fogC: [1.0, 0.56, 0.38], fog: 0.013, fogFrom: 20, fogMost: 0.86, lamp: 0.9, top: [0.16, 0.13, 0.52], low: [1.0, 0.54, 0.32], road: [1.02, 0.92, 0.92], side: [0.44, 0.48, 0.22], stars: 0.25 },
  };
  const PEOPLE = ["miller", "rosa", "farmer", "lily", "elder", "tim", "nadia", "smith"];
  const WEAR = { // bone, place on it
    "jester hat": ["head", place(0, 0.02, 0.54, 0, 1.16)], bonnet: ["head", place(0, 0, 0)], hair: ["head", place(0, 0, 0)], wool: ["head", place(0, 0, 0)], helm: ["head", place(0, 0, 0.18)], crown: ["head", place(0, 0.02, 0.50, 0, 0.86)],
    dress: ["chest", place(0, 0, 0, 0, 1.06)], pie: ["head", place(0, -0.255, 0.245, 0, 1.25)], bucket: ["head", place(0, 0, 0.56, 0, 1.18, 180)],
  };
  const FACE = NILO.pack.faces, BROWN = [0.26, 0.12, 0.05, 0];

  /* What the people think of him. Under the King's law they bite their lips. */
  const THINK = { laugh: [FACE.laugh, FACE.joy, FACE.laugh, FACE.mock], amused: [FACE.grin, FACE.happy, FACE.joy, FACE.smirk], love: [FACE.soft, FACE.happy, FACE.cheer, FACE.pray], hold: [[2, 11], [4, 10], [2, 10], [4, 11]] };
  /** Somebody of the street with a face. */
  function person(name, m, face, blush = 0, shadow = true) { const own = NILO.pack.meshes[name].look; G.add(name, m, [face[0], face[1], 0, 0], [own.iris[0], own.iris[1], own.iris[2], own.fem], [0, 1, own.blush + blush, own.size], shadow); }

  let run = null, level = null, look = LOOKS.day, clock = 0, seedBase = 1, crowd = [], houses = [], mood = { joy: 0, love: 0 }, gear = { costume: "none" }, facecam = null, calm = false, taught = {};
  let flyers = [], pops = [], bits = [], dust = [], tosses = [], posts = [], shake = 0, hold = 0, slow = 0, wilt = 0, grow = 0, badgeKick = 0, badgeBad = 0, dressed = 0, pieTime = 0, bucketTime = 0, bossKick = 0, statue = -1, runClock = 0;
  const hero = { posed: {}, m: null, head: [0, 0, 1.4], hand: null, yaw: 0, lean: 0, size: 1, sway: 0, swayV: 0, last: null, lastAct: null, fade: 0, mode: "stand", modeTime: 0 };
  const boss = { posed: {}, state: "proud", time: 0, spin: 0, y: 0, z: 0, x: 0 };
  const shot = { name: "face", time: 9, long: 1, from: [0, -4, 1.6], to: [0, 0, 1.4], fov: 40, was: null };
  const head = { spot: [0, 0, 1.4], ahead: [0, -1, 0] };

  const chance = (n) => { const x = Math.sin(n * 127.1 + seedBase * 311.7) * 43758.5453; return x - Math.floor(x); };

  // ------------------------------------------------------------------ building a street
  function begin(newRun, options = {}) {
    run = newRun; level = run.level; seedBase = (level.seed || 1) % 977; look = LOOKS[NILO.levels.WORLDS[level.world].look]; Object.assign(G.light, look); calm = Boolean(options.calm); taught = options.taught || {};
    crowd = []; houses = []; flyers = []; pops = []; bits = []; dust = []; tosses = []; posts = []; shake = hold = slow = wilt = grow = badgeKick = badgeBad = dressed = pieTime = bucketTime = bossKick = 0; statue = -1; runClock = 0;
    mood.joy = 0.4; mood.love = 0; hero.size = R.sizeOf(run); hero.sway = hero.swayV = 0; hero.last = null; hero.lastAct = null; hero.fade = 0;
    W.fresh();
    const end = level.length, last = end + 8 + R.FIRST + R.NEXT * 11 + 46;
    for (let i = 0, y = -16; y < last; i++, y += 7.3) for (const side of [-1, 1]) {
      if (side > 0 && y > end - 4 && y < end + 19) continue; // here the camera stands
      const n = i * 2 + (side > 0 ? 1 : 0); houses.push({ name: "house" + Math.floor(chance(n) * 5), m: place(side * (7.5 + chance(n + 50) * 0.5), y + 3.6, 0, side < 0 ? 90 : -90), y: y + 3.6 });
      if (chance(n + 9) < 0.55) houses.push({ name: level.world === 2 ? "tree2" : chance(n + 3) < 0.25 ? "tree2" : "tree", m: place(side * (5.1 + chance(n) * 0.2), y + 0.1, 0, chance(n) * 360, 0.62 + chance(n + 4) * 0.2), y });
      if (level.world === 1 && i % 2 === (side > 0 ? 0 : 1)) houses.push({ name: "lamp", m: place(side * 3.25, y, 0), y, lamp: [side * 3.25, y, 3.55] });
      if (level.world === 3 && i % 2 === (side > 0 ? 0 : 1)) houses.push({ name: "banner", m: place(side * 4.9, y + 0.4, 0, 0, 1), y });
    }
    const gap = small() ? 1.75 : 1.25;
    for (let i = 0, y = -6; y < end + 24; i++, y += gap) for (const side of [-1, 1]) {
      if (side > 0 && y > end - 1 && y < end + 17) continue;
      const n = i * 2 + (side > 0 ? 1 : 0) + 500; if (chance(n) < 0.12) continue;
      crowd.push({ who: PEOPLE[Math.floor(chance(n + 1) * 8)], x: side * (3.62 + chance(n + 2) * 1.05), y: y + chance(n + 3) * 0.7, side, phase: chance(n + 4) * TAU, size: 0.94 + chance(n + 5) * 0.12, kind: Math.floor(chance(n + 6) * 4) });
    }
    // signs are painted once for the whole level
    const signs = []; run.items.forEach((item) => { if (item.kind === "gates") ["left", "right"].forEach((side) => signs.push([item[side].word ? "choice" : "gate", item[side].text])); });
    for (let k = 0; k < 11; k++) { posts.push({ y: end + 8 + R.FIRST + R.NEXT * k, fall: 0, down: false }); signs.push(["gold", "×" + (1 + k * 0.5)]); }
    signs.forEach((one, i) => W.cell("signs", "word", one, i < signs.length - 1));
    Object.assign(boss, { state: "proud", time: 0, x: 0, y: end + 8, z: 0, spin: 0, size: 1 });
  }
  const small = () => Math.min(G.size().wide, G.size().high) < 500 && NILO.weak;

  // ------------------------------------------------------------------ little things that fly
  const pop = (style, text, at, more = {}) => { if (style === "bonk" || style === "love" || style === "gold") pops = pops.filter((one) => !one.shout); pops.push({ cell: W.cell("pops", style === "says" ? "says" : "word", style === "says" ? [text] : [style, text]), at: at.slice(), t: 0, life: 0.95, size: 0.42, rise: 0.9, tilt: 0, front: true, shout: style === "bonk" || style === "love" || style === "gold", ...more }); };
  const puff = (kind, at, speed, size, colour, life, more = {}) => bits.push({ kind, x: at[0], y: at[1], z: at[2], vx: speed[0], vy: speed[1], vz: speed[2], size, colour, life, t: 0, spin: (Math.random() - 0.5) * 8, turn: Math.random() * 6, fall: 0, grow: 0, ...more });
  const toss = (name, at, speed, more = {}) => tosses.push({ name, x: at[0], y: at[1], z: at[2], vx: speed[0], vy: speed[1], vz: speed[2], a: 0, b: 0, va: (Math.random() - 0.5) * 900, vb: (Math.random() - 0.5) * 900, size: 1, t: 0, life: 2.4, ...more });
  const some = (a, b) => a + Math.random() * (b - a);
  function burst(at, count, colours, power = 3.2, kind = 1) { for (let i = 0; i < count; i++) { const a = some(0, TAU), up = some(0.6, 1.5); puff(kind, at, [Math.cos(a) * power * some(0.3, 1), Math.sin(a) * power * some(0.3, 1), power * up], some(0.05, 0.10), colours[i % colours.length], some(0.7, 1.3), { fall: 8, stretch: 0.55 }); } }
  function smoke(at, count, size = 0.35, colour = [0.93, 0.90, 0.86]) { for (let i = 0; i < count; i++) { const a = some(0, TAU); puff(0, [at[0] + Math.cos(a) * 0.2, at[1] + Math.sin(a) * 0.2, at[2] + 0.05], [Math.cos(a) * some(0.6, 2.2), Math.sin(a) * some(0.6, 2.2), some(0.3, 1.2)], size * some(0.6, 1.2), colour, some(0.35, 0.7), { grow: 0.9, spin: 0 }); } }
  const PARTY = [[1, 0.25, 0.28], [1, 0.75, 0.15], [0.30, 0.62, 1], [0.45, 0.85, 0.35], [0.75, 0.40, 1]];
  /** The laughs come out of the people and go into the sword. */
  function laughter(count) {
    const near = crowd.filter((one) => Math.abs(one.y - run.y - 3) < 9); if (!near.length) return;
    for (let i = 0; i < count; i++) { const one = near[Math.floor(Math.random() * near.length)]; flyers.push({ cell: W.cell("pops", "word", ["ha", ["HA", "HA!", "HAHA", "HO"][i % 4]]), from: [one.x, one.y, 1.8], t: -i * 0.055, long: some(0.5, 0.75), bend: some(0.6, 1.8), size: some(0.17, 0.26) }); }
  }

  // ------------------------------------------------------------------ what the run tells
  const SHOUT = { banana: "WHOOPS!", rake: "BONK!", pie: "SPLAT!", bucket: "CLONK!", sheep: "BAAA!", stone: "FLOP!", barrel: "FLOP!", trough: "SPLASH!", washing: "TWIRL!", stall: "CRASH!", sign: "BONK!", shoes: "SQUEAK!" };
  const SWEET = { heart: ["AWW!", "LOVELY!", "SO CUTE!", "WOW!"], fan: ["MY HERO!", "I LOVE\nYOU!", "MARRY ME!"], granny: ["SO\nHANDSOME!", "GOOD BOY!"], bouquet: ["FOR YOU!", "SO SWEET!"], medal: ["BRAVO!", "HERO!"] };
  function hear(event) {
    const at = [run.x, run.y, 1.5], item = event.item;
    if (event.type === "nose") { burst([item.x, item.y, 0.5], 4, [[1, 0.35, 0.3], [1, 0.8, 0.7]], 1.8, 3); return; }
    if (event.type === "gag") {
      const size = 0.44 + Math.min(4, event.combo) * 0.04; mood.joy = Math.min(1.6, mood.joy + 0.5); mood.love = 0; badgeKick = 1; grow = 1; hold = calm ? 0 : 0.055; shake = Math.max(shake, 0.32);
      pop("bonk", SHOUT[event.kind], [run.x * 0.7, run.y + 1.0, 2.35], { size, tilt: some(-0.16, 0.16) }); pop("plus", "+" + number(event.gain), [run.x + 1.0, run.y + 0.6, 1.5], { size: 0.34, rise: 1.3, life: 0.8 });
      laughter(4 + Math.min(6, event.combo * 1.5)); gagEffect(event.kind, item);
    } else if (event.type === "love") {
      mood.love = 1.5; mood.joy = 0; wilt = 1; badgeBad = 1; shake = Math.max(shake, 0.18); const words = SWEET[event.kind];
      pop("love", words[Math.floor(Math.random() * words.length)], [run.x * 0.7, run.y + 1.0, 2.35], { size: 0.42, tilt: some(-0.1, 0.1) }); pop("minus", "−" + number(event.loss), [run.x + 1.0, run.y + 0.6, 1.4], { size: 0.33, rise: -0.7, life: 0.9 });
      for (let i = 0; i < 12; i++) puff(2, [item.x, item.y, 1.0], [some(-2.2, 2.2), some(-0.5, 3), some(0.5, 3)], some(0.08, 0.20), [1, some(0.25, 0.5), some(0.5, 0.75)], some(0.6, 1.1), { fall: -1, spin: 0, turn: some(-0.4, 0.4) });
      if (event.kind === "bouquet" || event.kind === "medal") toss(event.kind, [item.x, item.y, 1.2], [some(-2, 2), 4, 4], { size: event.kind === "medal" ? 1 : 1.4 });
    } else if (event.type === "deaf") { pop("bonk", "WHAT?", [run.x, run.y + 1, 2.3], { size: 0.32, life: 0.7 }); burst([item.x, item.y, 1.1], 8, [[1, 0.4, 0.65], [1, 0.8, 0.9]], 3, 2); if (item.kind === "fan" || item.kind === "granny") toss(item.kind, [item.x, item.y, 0.2], [item.x > run.x ? 5 : -5, 5, 5]); }
    else if (event.type === "gate") {
      const good = event.change >= 0; if (event.good) { badgeKick = 1; grow = 1; mood.joy = Math.min(1.6, mood.joy + 0.4); laughter(5); } else { wilt = 1; badgeBad = 1; mood.love = 1.2; mood.joy = 0; }
      burst([run.x, run.y, 1.4], 16, good ? [[1, 0.25, 0.28], [1, 0.8, 0.7]] : [[1, 0.78, 0.2], [1, 0.95, 0.6]], 3.6); pop(good ? "plus" : "minus", event.op.word ? (event.op.sign === "x" ? "×2" : "÷2") : (event.change >= 0 ? "+" : "−") + number(Math.abs(event.change)), [run.x, run.y + 1.0, 2.35], { size: 0.46 });
    } else if (event.type === "mara") { badgeBad = 0.7; pop("minus", "−1", [run.x, run.y + 1, 2.3], { size: 0.46, life: 1.2 }); pop("says", "YOU CAN\nDO IT!", [item.x, item.y + 0.2, 2.35], { size: 0.5, life: 1.6, rise: 0.1, front: false }); for (let i = 0; i < 8; i++) puff(3, [item.x, item.y, 1.6], [some(-1, 1), some(-1, 1), some(0.5, 2)], some(0.06, 0.12), [1, 0.85, 0.4], 1.1, { fall: -0.4 }); }
    else if (event.type === "ready") { boss.state = R.sizeOf(run) > 4.1 ? "stare" : "proud"; boss.time = 0; cut("heave", 0.7); }
    else if (event.type === "strike") { hero.modeTime = 0; pop(event.quality > 0.86 ? "gold" : "bonk", event.quality > 0.86 ? "PERFECT\nTRIP!" : event.quality > 0.5 ? "NICE TRIP!" : "OOPS!", [0, run.y + 1.4, 3.4], { size: 0.62, life: 1.0, rise: 0.4 }); }
    else if (event.type === "hit") { hold = calm ? 0.02 : 0.12; slow = calm ? 0 : 0.35; shake = 1.2; boss.state = "flying"; boss.time = 0; const at = [0, level.length + 8, 1.2]; pops = []; pop("bonk", "BONK!", [0.5, 2.4, 3.0], { size: 0.74, life: 0.95, rise: 0.4, tilt: 0.1, boss: true }); smoke([0, at[1], 0.1], 22, 0.7); burst(at, 34, PARTY, 6); puff(4, [0, at[1], 0.12], [0, 0, 0], 0.4, [1, 0.95, 0.8], 0.5, { grow: 16, lying: true, spin: 0 }); mood.joy = 1.6; cut("fly", 0.28); }
    else if (event.type === "bounce") { shake = 0.5; boss.state = "roar"; boss.time = 0; pop("bonk", "BOING!", [0, level.length + 7.4, 2.9], { size: 0.62 }); cut("roar", 0.6); }
    else if (event.type === "gift") { badgeKick = 1; grow = 1; pop("plus", "+" + number(event.gain), [0, run.y + 0.4, 2.9], { size: 0.6, life: 1.3 }); for (let i = 0; i < 10; i++) flyers.push({ cell: W.cell("pops", "word", ["ha", ["HA", "HA!", "HAHA", "HO"][i % 4]]), from: [0, level.length + 8, 2.0], t: -i * 0.05, long: 0.6, bend: some(0.8, 2.2), size: some(0.22, 0.32) }); }
    else if (event.type === "again") { boss.state = "stare"; boss.time = 0; hero.modeTime = 0; cut("heave", 0.5); }
    else if (event.type === "post") { const one = posts[event.count - 1]; one.down = true; shake = Math.max(shake, 0.35); smoke([0, one.y, 0.4], 7, 0.5); burst([0, one.y, 1.3], 7, [[0.8, 0.77, 0.84], [0.9, 0.3, 0.3]], 3.5); }
    else if (event.type === "won") { cut("won", 0.7); hero.mode = "shrug"; hero.modeTime = 0; smoke([0, boss.y, 0.1], 16, 0.7); mood.joy = 1.5; for (let i = 0; i < 40; i++) puff(1, [some(-3, 3), run.y + some(-1, 5), some(3.5, 6)], [some(-0.6, 0.6), some(-0.6, 0.6), some(-1.4, -0.4)], some(0.06, 0.11), PARTY[i % 5], 2.8, { fall: 0.5, stretch: 0.55 }); }
    else if (event.type === "lost") { boss.state = "roar"; boss.time = 0; cut("lost", 0.7); hero.modeTime = 0.42; }
    else if (event.type === "hero") { cut("hero", 0.8); statue = 0; hero.mode = "stand"; mood.love = 99; mood.joy = 0; }
  }
  function gagEffect(kind, item) {
    const at = [item.x, item.y, 0.2];
    if (kind === "banana") toss("banana", at, [some(-2, 2), 6, 7]);
    else if (kind === "pie") { pieTime = 2.2; burst([run.x, run.y + 0.4, 1.5], 14, [[1, 0.95, 0.84], [0.9, 0.2, 0.3]], 3, 0); }
    else if (kind === "bucket") bucketTime = 3.2;
    else if (kind === "barrel") toss("barrel", at, [some(-1, 1), 9, 3], { vb: -500, va: 0, life: 3 });
    else if (kind === "stone") { smoke(at, 5); }
    else if (kind === "trough") { for (let i = 0; i < 26; i++) puff(5, [item.x + some(-0.8, 0.8), item.y, 0.5], [some(-2.5, 2.5), some(-1, 3), some(2.5, 6)], some(0.06, 0.13), [0.42, 0.80, 1], some(0.6, 1), { fall: 12, spin: 0, turn: 0 }); for (let i = 0; i < 3; i++) toss("fish", [item.x + some(-0.5, 0.5), item.y, 0.6], [some(-2, 2), some(1, 4), some(4, 7)], { size: 1.1 }); }
    else if (kind === "washing") { dressed = 9; smoke([run.x, run.y, 0.4], 8, 0.4, [1, 0.96, 0.99]); }
    else if (kind === "stall") for (let i = 0; i < 9; i++) toss(i % 3 ? "loaf" : "bun", [item.x + some(-1, 1), item.y, 1.1], [some(-3, 3), some(1, 6), some(3, 6)], { size: 1.5 });
    else if (kind === "sign") toss("sign", [item.x, item.y, 0.1], [some(-3, 3), 7, 5], { size: 0.72 });
    else if (kind === "sheep") smoke(at, 6, 0.3, [1, 1, 1]);
    if (kind === "rake" || kind === "stone") for (let i = 0; i < 5; i++) puff(3, [run.x, run.y + 0.3, 1.6], [some(-2, 2), some(-1, 2), some(1, 3)], some(0.09, 0.16), [1, 0.85, 0.25], 0.8, { fall: 3 });
  }

  // ------------------------------------------------------------------ the camera
  function cut(name, long = 0.6) { shot.was = { from: shot.from.slice(), to: shot.to.slice(), fov: shot.fov }; shot.name = name; shot.time = 0; shot.long = long; }
  const tall = () => { const { wide, high } = G.size(); return wide / high < 0.8; };
  const reach = () => 0.95 + 0.52 * Math.min(5.4, hero.size), SHOTS = {
    face() { const y = hero.y, sway = Math.sin(clock * 0.5) * 0.10; return tall() ? { from: [0.34 + sway, y - 2.55, 1.62], to: [0.02, y, 1.10], fov: 44 } : { from: [0.9 + sway, y - 3.5, 1.66], to: [0.42, y, 1.10], fov: 36 }; },
    run() { const s = Math.min(5.6, hero.size), t = tall(), back = (t ? 5.0 : 5.4) + s * 0.42, up = (t ? 3.55 : 3.1) + s * 0.24; return { from: [hero.x * 0.58, hero.y - back, up], to: [hero.x * 0.72, hero.y + (t ? 4.6 : 5.0), (t ? 0.75 : 1.0) + s * 0.06], fov: t ? 56 : 44 }; },
    heave() { const s = Math.min(5.4, hero.size), wide = Math.max(reach(), 2.2) + (level.boss === "monster" ? 1.6 : 0), y = level.length + 8 - wide * 0.52 + (level.boss === "monster" ? 0.9 : 0), t = tall(), d = t ? 3.7 + wide * 1.66 : 3.2 + wide * 0.66 + s * 0.35, z = 1.0 + s * 0.24; return { from: [d, y - d * 0.10, z + 0.35], to: [0, y, z], fov: t ? 54 : 48 }; },
    roar() { const side = SHOTS.heave(), k = 0.84, y = side.to[1] + 0.25; return { from: [side.from[0] * k, y - side.from[0] * k * 0.10, side.from[2] * 0.9], to: [0, y, side.to[2] * 0.86], fov: side.fov }; },
    fly() { const s = Math.max(0, boss.y - level.length - 8), big = level.boss === "monster" ? 4.2 : TALL[level.boss] > 2.65 ? 1.2 : 0; return { from: [1.9 + big * 0.25, boss.y - 5.6 - big - Math.min(2, s * 0.08), 3.2 + big * 0.4 + Math.min(1.0, s * 0.05)], to: [0.1, boss.y + 2.6, 1.25 + boss.z * 0.3], fov: tall() ? 56 : 46 }; },
    won() { const y = hero.y, sway = Math.sin(clock * 0.45) * 0.12; return tall() ? { from: [0.55 + sway, y - 3.6, 1.55], to: [0, y, 0.98], fov: 40 } : { from: [0.6 + sway, y - 4.4, 1.6], to: [0, y, 1.0], fov: 32 }; },
    mirror() { const y = hero.y, sway = Math.sin(clock * 0.6) * 0.5; return tall() ? { from: [0.9 + sway, y - 4.6, 1.75], to: [0, y, 0.34], fov: 44 } : { from: [1.6 + sway, y - 4.6, 1.7], to: [1.0, y, 0.92], fov: 38 }; },
    bow() { const y = hero.y, sway = Math.sin(clock * 0.45) * 0.12; return tall() ? { from: [0.6 + sway, y - 4.1, 1.75], to: [0, y, 0.52], fov: 42 } : { from: [1.4 + sway, y - 4.4, 1.7], to: [0.95, y, 1.0], fov: 36 }; },
    lost() { const y = level.length + 8; return { from: [3.4, y - 6.4, 2.3], to: [0, y - 0.9, 1.2], fov: tall() ? 48 : 38 }; },
    "lost low"() { const y = level.length + 8, t = tall(); const big = level.boss === "monster" || level.boss === "golden" ? 1.8 : 0; return { from: [t ? 3.0 : 4.0, y - 7.0 - big, 2.5 + big * 0.2], to: [t ? 0 : 1.5, y - 0.9, t ? -0.50 - big * 0.1 : 1.1 + big * 0.3], fov: t ? 50 : 42 }; },
    "hero low"() { const y = hero.y, t = tall(); return { from: [t ? 1.4 : 2.4, y - 5.6, 2.1], to: [t ? 0 : 1.2, y + 0.6, t ? -0.10 : 1.2], fov: t ? 48 : 40 }; },
    hero() { const y = hero.y; return { from: [1.4, y - 5.2, 2.0], to: [0, y + 0.6, 1.35], fov: tall() ? 48 : 38 }; },
  };
  function aim(dt) {
    shot.time += dt; const now = SHOTS[shot.name](), k = shot.was ? soft(shot.time / shot.long) : 1;
    if (shot.was && k < 1) { shot.from = mix3(shot.was.from, now.from, k); shot.to = mix3(shot.was.to, now.to, k); shot.fov = mix(shot.was.fov, now.fov, k); if (shot.name === "run" && shot.long > 0.9) { const swing = Math.sin(Math.PI * k); shot.from[0] += 2.6 * swing; } } else { shot.from = now.from; shot.to = now.to; shot.fov = now.fov; shot.was = null; }
    const s = calm ? 0 : shake * shake * 0.12, t = clock * 47, from = [shot.from[0] + Math.sin(t) * s, shot.from[1], shot.from[2] + Math.cos(t * 1.3) * s], to = [shot.to[0] + Math.sin(t * 0.9 + 1) * s, shot.to[1], shot.to[2] + Math.cos(t * 1.1) * s];
    G.camera(from, to, shot.fov);
  }

  // ------------------------------------------------------------------ the hero
  const ACT = { slip: "nilo slip", rake: "nilo rake", flop: "nilo flop", tumble: "nilo tumble", spin: "nilo spin", hugged: "nilo hugged", ouch: "nilo ouch", pie: "nilo blind", bucket: "nilo blind", ride: "nilo ride" };
  function drawHero(dt) {
    const h = hero; let clips, yaw = 180, z = 0, x = run.x, y = run.y; h.modeTime += dt;
    const phase = run.phase;
    if (h.mode === "stand") { clips = [["nilo wait", clock % 2.4, 1]]; yaw = 0; }
    else if (h.mode === "turn") { const k = soft(h.modeTime / 0.55); yaw = 180 * k; runClock += dt * k; clips = [["nilo wait", 0, 1 - k], ["nilo run", runClock, k]]; z = 0.16 * Math.sin(Math.PI * k); }
    else if (phase === "run") {
      runClock += dt * (run.act && run.act.name === "hugged" ? 0.7 : 1.05) * run.speed / R.SPEED; const act = run.act; clips = [["nilo run", runClock, 1]];
      if (act && ACT[act.name]) {
        if (h.lastAct !== act) { h.lastAct = act; h.fade = 0; } h.fade = Math.min(1, h.fade + dt / 0.07);
        const clip = ACT[act.name], left = act.long - act.t, k = Math.min(h.fade, clip === "nilo blind" || clip === "nilo ride" ? clamp(left / 0.15, 0, 1) : 1); clips = [["nilo run", runClock, 1 - k], [clip, act.t, k]];
        if (act.name === "ride") { z = 0.50; const s = clamp(left / 0.2, 0, 1); G.add("sheep", place(x, y + 0.02, Math.abs(Math.sin(clock * 15)) * 0.12, 180 + Math.sin(clock * 15) * 3, 1.0, Math.sin(clock * 15) * 6), null, null, null); z *= s; }
      } else h.lastAct = null;
      h.turned = 180; yaw = 180 - run.vx * 4.2; h.lean = mix(h.lean, -run.vx * 1.5, Math.min(1, dt * 10));
    } else if (phase === "heave" || phase === "roar") { yaw = h.turned = mix(h.turned === undefined ? 180 : h.turned, 148, Math.min(1, dt * 6)); clips = [["nilo heave", phase === "heave" ? (Math.asin(clamp(run.meter, -1, 1)) / TAU + (Math.cos(run.phaseTime * (level.beat || 3.6)) < 0 ? 0.5 - 2 * Math.asin(clamp(run.meter, -1, 1)) / TAU : 0)) * 1.2 : 0.1 * Math.sin(clock * 3), 1]]; if (phase === "roar") clips = [["nilo wait", 0.4, 1]]; }
    else if (phase === "strike") { yaw = h.turned = mix(h.turned === undefined ? 180 : h.turned, 180, Math.min(1, dt * 14)); clips = [["nilo strike", run.phaseTime, 1]]; }
    else if (phase === "fly") clips = [["nilo strike", 0.42 + run.phaseTime, 1]];
    else if (phase === "won") { yaw = 0; clips = [["nilo shrug", Math.min(1.8, h.modeTime % 4.2), 1]]; }
    else if (phase === "lost") clips = [["nilo strike", 0.42 + run.phaseTime, 1]];
    else { yaw = 0; clips = [["nilo wait", clock % 2.4, 1]]; }
    if (phase !== "run") h.lean = mix(h.lean, 0, Math.min(1, dt * 8));
    h.x = x; h.y = y; const m = h.m = place(x, y, z, yaw, 1, 0, h.lean); G.pose("nilo", clips, h.posed);
    if (h.lastAct === null && phase === "run" && run.left > 0 && run.combo > 2) h.posed.cells = [FACE.grin ? h.posed.cells[0] : h.posed.cells[0], h.posed.cells[1], h.posed.cells[2]];
    const headM = times(m, G.bone(h.posed, "head")), chest = times(m, G.bone(h.posed, "chest")), on = (name) => { const [bone, at] = WEAR[name]; return times(bone === "head" ? headM : chest, at); };
    h.head = spotOf(headM, 0, 0, 0.26); const dizzy = badgeBad > 0.2 && phase === "run" && !run.act;
    G.ofHero(() => {
      if (!(phase === "hero" && statue > 0.35)) G.actor("nilo", m, h.posed, { lookx: Math.sin(clock * 0.8) * 0.25, cells: dizzy ? [FACE.sad[0], FACE.sad[1], h.posed.cells[2]] : undefined });
      if (phase === "hero" && statue > 0.35) return;
      const cover = bucketTime > 0 ? "bucket" : null, wear = gear.costume;
      if (cover) G.add("bucket", on("bucket"));
      else if (dressed > 0 || wear === "dress") G.add("bonnet", on("bonnet"));
      else if (wear === "jester") G.add("jester hat", on("jester hat")); else if (wear === "hair") G.add("hair", on("hair")); else if (wear === "wool") G.add("wool", on("wool")); else if (wear === "king") G.add("helm", on("helm")); else if (wear === "crown") G.add("crown", on("crown"));
      if (dressed > 0 || wear === "dress") G.add("dress", on("dress"));
      if (pieTime > 0 && !cover) G.add("pie", times(on("pie"), place(0, 0, -Math.max(0, 0.5 - pieTime) * 1.2, 0, clamp(pieTime * 3, 0.2, 1))));
      if (run.shoes > 0 || wear === "shoes") ["R", "L"].forEach((side) => G.add("shoe", times(times(m, G.bone(h.posed, "foot." + side)), place(0, 0, -0.075, 0, 1))));
    });
    if (!(phase === "hero" && statue > 0.35)) drawSword(m, dt);
  }
  function drawSword(m, dt) {
    const h = hero, phase = run.phase, want = h.mode === "stand" || phase === "won" ? 1 : phase === "hero" ? 0.35 : R.sizeOf(run); h.size += (want - h.size) * Math.min(1, dt * 7);
    const pull = phase === "run" ? -run.vx * 2.1 : 0; h.swayV += ((pull - h.sway) * 60 - h.swayV * 6.5) * dt; h.sway += h.swayV * dt;
    const size = Math.max(0.4, h.size * (1 + 0.22 * grow * Math.sin(grow * Math.PI))), hand = times(times(m, G.bone(h.posed, "hand.R")), place(0.055, 0, -0.05)), droop = Math.sin(clamp(wilt, 0, 1) * Math.PI) ;
    const name = droop > 0.80 ? "toy 3" : droop > 0.45 ? "toy 2" : droop > 0.15 ? "toy 1" : "toy", turn = place(0, 0, 0, 0, size, phase === "run" ? 6 * Math.sin(runClock * TAU / 0.4) / Math.max(1, size * 0.6) : 0, 0);
    h.edge = mix(h.edge || 0, phase === "heave" || phase === "strike" || phase === "fly" ? 90 : 0, Math.min(1, dt * 9)); const swing = place(0, 0, 0, h.sway * 1.1, 1, 0, h.edge); h.hand = times(times(hand, swing), turn); G.add(name, h.hand, null, null, [0.18 * grow + 0.10 * clamp(h.size / 5, 0, 1), 1, 0, 1]);
    h.tip = spotOf(h.hand, 0, -0.62, 0);
  }
  function drawBadge() {
    if (!run || hero.mode === "stand" || (hero.mode === "turn" && shot.time < 0.75) || run.phase === "won" || run.phase === "hero" || run.phase === "lost") return;
    const kick = 1 + 0.30 * Math.sin(badgeKick * Math.PI) - 0.10 * Math.sin(badgeBad * Math.PI * 3) * badgeBad, zero = run.laughs <= level.start * 0.4, cell = W.running("hero", badgeBad > 0.35 ? "believers" : zero ? "zero" : "laughs", number(run.laughs), "LAUGHS"), across = tall() ? 0.62 : 0.5, size = across * kick * (run.phase === "run" ? 1 : 1.15);
    const top = run.phase === "run" ? Math.min(2.55, Math.max(hero.head[2] + 0.62, 2.0)) : hero.head[2] + 0.75;
    billboard(cell, [hero.x + (badgeBad > 0 ? Math.sin(clock * 60) * 0.05 * badgeBad : 0), hero.y, top], size, 1, true);
  }
  /** Always turned to the camera. size = half its width. */
  function billboard(cell, at, size, alpha = 1, front = false, tilt = 0, sheet = "pops") {
    const f = G.unit(G.sub(G.look, G.eye)), r = G.unit(G.cross(f, [0, 0, 1])), u = G.cross(r, f), c = Math.cos(tilt), s = Math.sin(tilt), a = size, b = size * 0.5;
    G.board(sheet, cell, at, [(r[0] * c + u[0] * s) * a, (r[1] * c + u[1] * s) * a, (r[2] * c + u[2] * s) * a], [(u[0] * c - r[0] * s) * b, (u[1] * c - r[1] * s) * b, (u[2] * c - r[2] * s) * b], alpha, front);
  }

  // ------------------------------------------------------------------ things on the road
  function drawItem(item) {
    const t = clock + item.y0 * 0.7, bob = Math.sin(t * 3) * 0.06, x = item.x, y = item.y, k = item.kind;
    if (item.kind === "gates") { drawGates(item); return; }
    if (item.taken) { if (k === "rake" && item.hit !== undefined) { const up = clamp((clock - item.hit) / 0.09, 0, 1), down = clamp((clock - item.hit - 0.35) / 0.4, 0, 1); G.add("rake", place(x, y, 0.03, 0, 1, mix(mix(-80, 14, up), -80, down))); } else if (k === "stone") G.add("stone", place(x, y, 0, 0, 1.25)); else if (k === "washing" || k === "trough") drawStill(item, k); return; }
    switch (k) {
      case "nose": G.add("nose", place(x, y, 0.46 + Math.abs(Math.sin(t * 3.2)) * 0.16, 0, 1.05)); break;
      case "banana": G.add("banana", place(x, y, 0.02, t * 40, 1.25)); break;
      case "rake": G.add("rake", place(x, y, 0.03, 0, 1, -80 + Math.sin(t * 2.4) * 4)); break;
      case "pie": G.add("cream pie", place(x, y, 1.18 + bob, Math.sin(t * 2) * 22, 1.35, Math.sin(t * 2.6) * 6)); G.puff(7, x, y, 0.02, 0.34, [0.1, 0.05, 0.15], 0.28, 0, 1, true); break;
      case "bucket": G.add("bucket", place(x, y, Math.abs(Math.sin(t * 4)) * 0.10, t * 30, 1.25, 0, Math.sin(t * 4) * 6)); break;
      case "sheep": G.add("sheep", place(x, y, Math.abs(Math.sin(t * 5)) * 0.08, 180, 1.05)); break;
      case "stone": G.add("stone", place(x, y, 0, 20, 1.45)); break;
      case "barrel": G.add("barrel", place(x, y, 0, 0, 1.0, 0, Math.sin(t * 3) * 3)); break;
      case "shoes": G.add("shoes", place(x, y, Math.abs(Math.sin(t * 5)) * 0.14, 0, 1.25)); break;
      case "sign": G.add("sign", place(x, y, 0, Math.sin(t * 2) * 6, 0.72)); break;
      case "heart": G.add("heart", place(x, y, 1.02 + bob * 1.6, Math.sin(t * 1.7) * 20, 0.56 * (1 + 0.05 * Math.sin(t * 7)))); break;
      case "bouquet": G.add("bouquet", place(x, y, 1.0 + bob, t * 60, 1.75)); break;
      case "medal": G.add("medal", place(x, y, 0.95 + bob, Math.sin(t * 1.8) * 26, 1.15)); break;
      case "fan": { const near = item.y - run.y < 24; person("fan", place(x, y, near ? Math.abs(Math.sin(t * 9)) * 0.16 : 0, near ? Math.sin(t * 9) * 5 : 0, 1.0, near ? -4 : 0, near ? Math.sin(t * 9) * 5 : 0), FACE.cheer, 0.5); if (near && Math.random() < 0.10) puff(2, [x, y, 1.9], [some(-0.5, 0.5), 0, 1.2], some(0.07, 0.13), [1, 0.35, 0.6], 0.9, { spin: 0, turn: 0 }); break; }
      case "granny": person("granny", place(x, y, Math.abs(Math.sin(t * 4)) * 0.05, Math.cos(run.time * (item.sway ? item.sway.rate : 1)) * 30, 1.0), FACE.soft, 0.4); break;
      case "mara": person("mara", place(x, y, 0, x > 0 ? -28 : 28, 1.0), FACE.happy, 0.1); G.puff(6, x + (x > 0 ? -0.42 : -0.35), y - 0.35, 1.75, 0.75, [1, 0.72, 0.30], 0.42 + 0.06 * Math.sin(t * 6)); break;
      default: drawStill(item, k);
    }
    const fact = R.KINDS[k]; // a word of help the first times
    if (!fact.nose && k !== "mara" && item.y - run.y < 30 && !taught[k]) { const good = Boolean(fact.gag), high = k === "washing" ? 2.9 : k === "sign" || k === "stall" ? 2.6 : k === "fan" || k === "granny" ? 2.1 : 1.85; billboard(W.cell("pops", "word", [good ? "plus" : "love", good ? "YES" : "NO"]), [k === "washing" ? run.x : x, y, high + bob], 0.42, clamp((30 - item.y + run.y) / 4, 0, 1)); }
  }
  function drawStill(item, k) { const { x, y } = item; if (k === "washing") G.add("washing", place(0, y, 0, 0, 1.25)); else if (k === "trough") G.add("trough", place(x, y, 0, 0, 1.0)); else if (k === "stall") G.add("stall", place(x, y + 0.6, 0, 0, 0.92)); }
  function drawGates(item) {
    const line = R.border(item, run.time), { y } = item;
    [["left", -1.34], ["right", 1.34]].forEach(([side, off]) => {
      const op = item[side], k = item.taken ? clamp((clock - (item.hit || clock)) / (item.side === side ? 0.35 : 0.22), 0, 1) : 0; if (k >= 1) return; // both make room for the camera
      const x = line + off, name = op.word ? "arch?" : op.good ? "arch+" : "arch-"; G.add(name, place(x, y, 0, 0, 1, 0, 0, 1.03, 1, 1 - k));
      const cell = W.cell("signs", "word", [op.word ? "choice" : "gate", op.text]); G.board("signs", cell, [x, y - 0.075, (2.12) * (1 - k)], [1.16, 0, 0], [0, 0, 0.58 * (1 - k)], 1 - k, false);
    });
  }

  // ------------------------------------------------------------------ bosses
  const THINGS = { post: ["boss post", 1.15, 2.15], barrel: ["boss barrel", 1.75, 2.0], stone: ["boss stone", 1.25, 2.3], crown: ["boss crown", 1.5, 2.1] };
  const TALL = { vex: 2.1, captain: 2.5, king: 2.95, "king vex": 2.5, monster: 4.4, sheep: 2.35, golden: 3.0, heart: 3.1, sign: 2.7 };
  function drawBoss(dt) {
    if (!level || boss.y - G.eye[1] > 130) return; const b = boss, who = level.boss, t = clock; b.time += dt; bossKick = Math.max(0, bossKick - dt * 3);
    if (run.phase === "fly") { const k = clamp(run.phaseTime / run.airTime, 0, 1); b.y = level.length + 8 + run.air; b.z = Math.abs(Math.sin(k * Math.PI * 2.5)) * 2.6 * (1 - k); b.spin += dt * 620 * (1 - k * 0.8); }
    else if (run.phase === "won") { b.z = 0; b.spin = 90; } else { b.spin = 0; b.z = 0; b.y = level.length + 8; }
    const flying = b.state === "flying", laugh = b.state === "roar", scared = b.state === "stare", shiver = scared ? Math.sin(t * 50) * 0.03 : 0, jolt = laugh ? Math.abs(Math.sin(t * 11)) * 0.10 : 0, x = b.x + shiver, spin = flying ? place(0, 0, 0.9, 0, 1, b.spin) : null;
    const show = run.phase === "run" || run.phase === "fly" ? 0 : run.phase === "roar" ? 14 : 36; b.yaw = mix(b.yaw || 0, show, Math.min(1, dt * 5));
    const at = (size, lift = 0) => (spin ? times(times(place(x, b.y, b.z, 0, size), spin), place(0, 0, -0.9 + lift)) : place(x, b.y, b.z + jolt + lift * size, b.yaw, size, 0, 0));
    const face = flying ? FACE.dizzy : laugh ? FACE.laugh : scared ? FACE.scared : FACE.smug;
    if (THINGS[who]) { const [name, size] = THINGS[who], squash = laugh ? 1 + 0.06 * Math.sin(t * 22) : 1 + 0.015 * Math.sin(t * 2.4); G.add(name, times(at(size), place(0, 0, 0, 0, 1, 0, 0, 1 / squash, 1, squash)), [face[0], face[1], Math.sin(t) * 0.3, 0], BROWN, [0, scared ? 0.7 : 1, 0, 1.1]); }
    else if (who === "sheep") G.add("sheep", times(at(2.0), place(0, 0, 0, 0, 1, laugh ? Math.sin(t * 20) * 5 : 0)));
    else if (who === "golden") { if (!flying) G.add("plinth", place(x, b.y, 0, b.yaw, 0.66)); G.add("golden", at(1.2, flying ? 0 : 0.67)); }
    else if (who === "heart") G.add("heart", times(at(1.35, flying ? 0.2 : 1.05), place(0, 0, 0, Math.sin(t * 1.3) * 12, 1 + 0.05 * Math.sin(t * 6))));
    else if (who === "sign") G.add("sign", times(at(1.05), place(0, 0, 0, 0, 1, laugh ? Math.sin(t * 18) * 6 : 0, scared ? Math.sin(t * 40) * 2 : 0)));
    else if (who === "monster") { const poses = NILO.pack.monster, now = poses[laugh || flying ? "roar" : scared ? "stare" : "calm"], breath = 1 + 0.02 * Math.sin(t * 2.2) + (laugh ? 0.04 * Math.sin(t * 22) : 0), root = times(at(1.75), place(0, 0, 0, 0, 1, 0, 0, 1 / breath, 1 / breath, breath)); now.forEach(([name, twelve]) => G.add(name, times(root, twelve))); }
    else {
      const person = who === "king vex" ? "vex" : who, clip = `${person} ${b.state === "flying" ? "flying" : b.state === "roar" ? "roar" : b.state === "stare" ? "stare" : "proud"}`; G.pose(person, [[clip, b.time, 1]], b.posed); const m = at(person === "king" ? 1.05 : 1.12); G.actor(person, m, b.posed, {});
      if (who === "king vex") G.add("crown", times(times(m, G.bone(b.posed, "head")), WEAR.crown[1]));
    }
    if (run.phase === "run" || run.phase === "heave" || run.phase === "strike" || run.phase === "roar" || run.phase === "lost") {
      const high = (THINGS[who] ? THINGS[who][2] : TALL[who]) + 0.55, cell = W.running("boss", "believers", number(run.believers), "BELIEVERS"), far = clamp((b.y - G.eye[1]) / 34, 1, 1.9); billboard(cell, [b.x, b.y, high + 0.2 * far], (tall() ? 0.86 : 0.72) * far * (run.phase === "run" ? 1 : 0.86), clamp((95 - b.y + G.eye[1]) / 20, 0, 1), run.phase !== "run");
    }
  }
  function drawPosts(dt) {
    posts.forEach((one, k) => {
      if (one.y - G.eye[1] > 85 || one.y < G.eye[1] - 2) return; if (one.down) one.fall = Math.min(1, one.fall + dt * (1.5 + one.fall * 5));
      const lean = 88 * one.fall * one.fall; G.add("post", place(0, one.y, 0, 0, 1, -lean)); if (one.fall < 0.4) G.board("signs", W.cell("signs", "word", ["gold", "×" + (1 + k * 0.5)]), [0, one.y - 0.32, 2.45], [0.62, 0, 0], [0, 0, 0.31], 1 - one.fall * 2.4, false);
    });
  }

  // ------------------------------------------------------------------ one picture
  function world(dt) {
    const y = G.eye[1], front = y - 3, back = y + (small() ? 70 : 105), people = y + (small() ? 34 : 52);
    houses.forEach((one) => { if (one.y > front - 6 && one.y < back) { G.add(one.name, one.m, null, null, null, one.y < y + 42); if (one.lamp) { G.puff(6, one.lamp[0], one.lamp[1], one.lamp[2], 1.5, [1, 0.70, 0.30], 0.5); G.puff(7, one.lamp[0], one.lamp[1], 0.02, 1.6, [1.0, 0.62, 0.25], 0.10, 0, 1, true); } } });
    const joy = mood.joy, loving = mood.love > 0, held = level.world === 3 && joy < 0.7 ? 0.25 : 1;
    crowd.forEach((one) => {
      if (one.y < front || one.y > people) return;
      const near = clamp(1.25 - Math.abs(one.y - hero.y - 2) / 26, 0.15, 1), turn = clamp(Math.atan2(hero.x - one.x, -(hero.y - one.y)) * 180 / Math.PI, one.side < 0 ? 25 : -155, one.side < 0 ? 155 : -25), hop = Math.max(0, Math.sin(clock * (loving ? 5 : 9.5) + one.phase)) * (0.03 + 0.20 * Math.min(1.2, joy) * near) * held, sway = Math.sin(clock * 9.5 + one.phase) * 5 * Math.min(1, joy) * near;
      const mind = loving ? THINK.love : level.world === 3 && joy < 0.7 ? THINK.hold : joy > 0.5 && near > 0.35 ? THINK.laugh : THINK.amused;
      person(one.who + (loving ? "-" : "+"), place(one.x, one.y, hop, turn, one.size, 0, sway), mind[one.kind], loving ? 0.5 : 0, Math.abs(one.y - hero.y) < 15);
    });
    G.add("castle", place(0, level.length + 168, 0, 0, 1.15), null, null, null, false); G.add("clouds", place(0, y + 95, 0), null, null, null, false);
    if (level.world === 2) for (let i = 0; i < 14; i++) { const k = (clock * 0.05 + chance(i + 70)) % 1; G.add("small heart", place((chance(i + 80) - 0.5) * 15, y + 6 + chance(i + 90) * 32, 2.2 + k * 8, clock * 40 + i * 50, 0.24 + chance(i) * 0.22), null, null, null, false); }
  }
  function draw(dt, fingerHint) {
    clock += dt; const live = dt;
    mood.joy = Math.max(0.12, mood.joy - live * 0.55); mood.love = Math.max(0, mood.love - live); shake = Math.max(0, shake - live * 2.6); wilt = Math.max(0, wilt - live * 1.1); grow = Math.max(0, grow - live * 2.4); badgeKick = Math.max(0, badgeKick - live * 3); badgeBad = Math.max(0, badgeBad - live * 1.3); dressed = Math.max(0, dressed - live); pieTime = Math.max(0, pieTime - live); bucketTime = run.deaf > 0 && run.act && run.act.name === "bucket" ? bucketTime - live : 0;
    if (statue >= 0) statue += live;
    drawHero(live); aim(dt); world(live);
    for (let i = Math.max(0, run.next - 3); i < run.items.length; i++) { const item = run.items[i]; if (item.y - run.y > (small() ? 44 : 62)) break; if (item.y < run.y - 7) continue; drawItem(item); }
    drawBoss(live); drawPosts(live); drawBadge();
    if (statue > 0.3 && run.phase === "hero") { const k = clamp((statue - 0.3) / 0.28, 0, 1); G.add("plinth", place(hero.x, hero.y + 0.02, 0, 0, 0.56)); G.add("golden", place(hero.x, hero.y, 0.68 + (1 - k * k) * 5, 0, 1.05)); if (statue - live <= 0.58 && statue > 0.58) { shake = 1; smoke([hero.x, hero.y, 0.1], 20, 0.6); burst([hero.x, hero.y, 1.2], 24, [[1, 0.8, 0.25], [1, 0.95, 0.65]], 4, 3); } }
    if (run.phase === "run" && !run.act && hero.mode !== "stand" && Math.random() < 0.25) puff(0, [run.x + some(-0.1, 0.1), run.y - 0.2, 0.05], [some(-0.4, 0.4), -1, some(0.2, 0.7)], 0.10, [0.9, 0.86, 0.82], 0.4, { grow: 0.8, spin: 0 });
    flyers = flyers.filter((one) => { one.t += live; if (one.t < 0) return true; const k = one.t / one.long; if (k >= 1) { grow = Math.max(grow, 0.45); return false; } const e = k * k * (3 - 2 * k), to = hero.tip || hero.head, at = mix3(one.from, to, e); at[2] += Math.sin(k * Math.PI) * one.bend; billboard(one.cell, at, one.size * 2 * (0.6 + 0.6 * Math.sin(Math.min(1, k * 1.6) * Math.PI * 0.6)) * (1 - 0.5 * e), 1, true, Math.sin(k * 9 + one.bend) * 0.25); return true; });
    pops = pops.filter((one) => { one.t += live; const k = one.t / one.life; if (k >= 1) return false; const s = one.size * (k < 0.16 ? backOut(k / 0.16) : 1) * (k > 0.8 ? 1 - (k - 0.8) * 1.6 : 1); billboard(one.cell, [one.at[0], (one.boss ? boss.y : 0) + one.at[1] + (run.phase === "run" && one.front ? (one.moved = (one.moved || 0) + live * run.speed * 0.92) : 0), one.at[2] + one.rise * (1 - Math.pow(1 - k, 2)) * 0.6], s * 2, k > 0.8 ? 1 - (k - 0.8) * 5 : 1, one.front, one.tilt); return true; });
    bits = bits.filter((one) => { one.t += live; if (one.t >= one.life) return false; one.vz -= one.fall * live; one.x += one.vx * live; one.y += one.vy * live; one.z += one.vz * live; one.vx *= 1 - live * 1.4; one.vy *= 1 - live * 1.4; if (one.z < 0.04 && one.fall > 0) { one.z = 0.04; one.vz *= -0.3; one.vx *= 0.6; one.vy *= 0.6; } const k = one.t / one.life, fade = one.kind === 0 ? (1 - k) * 0.8 : k > 0.7 ? (1 - k) / 0.3 : 1; G.puff(one.kind, one.x, one.y, one.z, one.size * (1 + one.grow * k), one.colour, fade, one.turn + one.spin * one.t, one.stretch || 1, one.lying); return true; });
    tosses = tosses.filter((one) => { one.t += live; if (one.t >= one.life) return false; one.vz -= 14 * live; one.x += one.vx * live; one.y += one.vy * live; one.z += one.vz * live; if (one.z < 0.08 && one.vz < 0) { one.z = 0.08; one.vz *= -0.42; one.vx *= 0.7; one.vy *= 0.7; one.va *= 0.6; one.vb *= 0.6; } one.a += one.va * live; one.b += one.vb * live; const fade = clamp((one.life - one.t) / 0.3, 0, 1); G.add(one.name, place(one.x, one.y, one.z, one.a, one.size * fade, one.b)); return true; });
    if (facecam && (run.phase === "run" || run.phase === "heave" || run.phase === "strike") && hero.mode !== "stand") portrait(dt);
    const f = hero; G.paint(shot.name === "fly" ? [0, boss.y + 2, 0, 13] : [f.x * 0.5, f.y + (shot.name === "run" ? 5.5 : 2.5), 0, shot.name === "run" ? 13 : 9], { half: 3.15, walk: 2.2, carpet: level.world === 3 ? 1.5 : 0, plaza: [level.length - 2.5, level.length + 18] });
  }
  /** The small picture of his face. It follows the head, but not every shake of it. */
  function portrait(dt) {
    const m = times(hero.m, G.bone(hero.posed, "head")), ahead = G.unit([-m[1], -m[5], -m[9]]), k = Math.min(1, dt * 7); head.spot = mix3(head.spot, hero.head, Math.min(1, dt * 26)); head.spot[1] = hero.head[1]; head.ahead = G.unit(mix3(head.ahead, ahead, k));
    if (Math.abs(head.ahead[2]) > 0.92) head.ahead = G.unit([head.ahead[0] + 0.1, head.ahead[1], head.ahead[2] * 0.9]);
    const a = head.ahead, s = head.spot, love = badgeBad > 0.1, far = 1.72; G.portrait({ ...facecam, from: [s[0] + a[0] * far + 0.12, s[1] + a[1] * far, s[2] + a[2] * far + 0.05], to: s, fov: 33, a: love ? [0.80, 0.16, 0.42] : [0.36, 0.10, 0.62], b: love ? [1.0, 0.55, 0.75] : [0.74, 0.42, 1.0] });
  }

  NILO.view = {
    begin, draw, cut, LOOKS, person, THINK,
    hear(events) { events.forEach((event) => { if (event.item) event.item.hit = clock; hear(event); }); },
    dress(costume) { gear.costume = costume; },
    stand() { hero.mode = "stand"; hero.modeTime = 0; hero.y = run.y; hero.x = run.x; shot.was = null; shot.name = "face"; },
    go() { hero.mode = "turn"; hero.modeTime = 0; cut("run", 1.15); },
    /** After the turn he runs by the rules. */
    turned: () => { if (hero.mode === "turn" && hero.modeTime > 0.5) { hero.mode = "run"; } return hero.mode === "run"; },
    facecam(box) { facecam = box; },
    /** The world stands still for a blink when something hits. */
    pace(dt) { if (hold > 0) { hold -= dt; return 0.0; } if (slow > 0) { slow -= dt; return 0.35; } return 1; },
    state: () => ({ shot: shot.name, mode: hero.mode, pops: pops.length, flyers: flyers.length, bits: bits.length, tosses: tosses.length, crowd: crowd.length, houses: houses.length }),
    hero, boss, set taught(value) { taught = value; },
  };
})();
