/* What happens on the road. No pictures and no sound in here: the view and the robots read run.events.
   Laughs make the toy sword longer. Praise makes it shorter. At zero laughs he is a hero, and that is the end of him. */
(function () {
  "use strict";
  const NILO = window.NILO;
  const HALF = 2.35, SPEED = 7.4, WINDOW = 2.3;

  /* gag: what it is worth, as a share of what a normal player has by then (levels.js makes a number of it).
     love: the share it takes away. wide: half its width. act: what he does, for how long. deaf: seconds in which he hears no praise. */
  const KINDS = {
    nose: { nose: 1, wide: 0.45 },
    banana: { gag: 0.115, wide: 0.52, act: "slip", long: 1.2 }, rake: { gag: 0.125, wide: 0.50, act: "rake", long: 1.0 }, pie: { gag: 0.125, wide: 0.50, act: "pie", long: 1.5 },
    bucket: { gag: 0.09, wide: 0.50, act: "bucket", long: 3.2, deaf: 3.2 }, sheep: { gag: 0.10, wide: 0.62, act: "ride", long: 2.6, deaf: 2.6, fast: 1.45 },
    stone: { gag: 0.125, wide: 0.50, act: "flop", long: 1.2 }, barrel: { gag: 0.13, wide: 0.50, act: "flop", long: 1.2 }, trough: { gag: 0.15, wide: 1.10, act: "tumble", long: 1.0 },
    washing: { gag: 0.13, wide: 9, act: "spin", long: 1.0 }, stall: { gag: 0.15, wide: 1.25, act: "flop", long: 1.2 }, sign: { gag: 0.14, wide: 0.62, act: "rake", long: 1.0 }, shoes: { gag: 0.07, wide: 0.55, act: "squeak", long: 6.0 },
    heart: { love: 0.10, wide: 0.52 }, fan: { love: 0.20, wide: 0.55, act: "hugged", long: 0.86, fast: 0.42 }, granny: { love: 0.15, wide: 0.55, act: "hugged", long: 0.86, fast: 0.42 }, bouquet: { love: 0.12, wide: 0.50 },
    medal: { love: 0.50, wide: 0.55 }, mara: { one: 1, wide: 0.70 },
  };

  const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
  /** 1234 -> 1200, 3412 -> 3500: numbers that can be read while running. */
  function nice(value) {
    if (value < 10) return Math.max(1, Math.round(value));
    const ten = Math.pow(10, Math.floor(Math.log10(value))), step = value / ten < 2 ? ten / 10 : ten / 2;
    return Math.round(value / step) * step;
  }
  const OPS = { "+": (l, n) => l + n, "-": (l, n) => l - n, "x": (l, n) => l * n, "/": (l, n) => l / n };
  const through = (op, laughs) => Math.max(0, Math.round(OPS[op.sign](laughs, op.n)));
  /** How long the toy is: a real toy at the start, a lamp post when it is enough for the boss. */
  function sizeOf(run) {
    const from = run.start, need = Math.max(run.believers / run.sword, from * 1.25);
    return run.laughs < from ? 0.5 + 0.5 * run.laughs / from : Math.min(5.4, 1 + 3.3 * Math.pow((run.laughs - from) / (need - from), 0.75));
  }
  const multiplier = (ratio) => clamp(1 + 1.6 * Math.log2(Math.max(1, ratio)), 1, 6);
  const FIRST = 6, NEXT = 4.2; // where the first post behind the boss stands, and the others

  /** gear: { fame, comedy, sword } = how often each was bought. perk = what his clothes do (wardrobe.js). */
  function begin(level, gear = {}) {
    const perk = gear.perk || {}, fame = (1 + 0.12 * (gear.fame || 0)) * (perk.fame || 1), comedy = (1 + 0.07 * (gear.comedy || 0)) * (perk.gag || 1), sword = 1 + 0.10 * (gear.sword || 0);
    const start = Math.max(1, Math.round(level.start * fame));
    return {
      level, comedy, sword, fame, perk, guard: perk.guard || 0, phase: "run", time: 0, x: 0, y: 0, vx: 0, laughs: start, start, best: start, noses: 0, mara: false, combo: 0, left: 0, bestCombo: 0, gags: 0, loves: 0, deaf: 0, shoes: 0,
      act: null, act2: null, items: level.items.map((one) => ({ ...one, x0: one.x, y0: one.y, taken: false })), next: 0, events: [], believers: level.believers, swings: 0, meter: 0, phaseTime: 0, ratio: 0, flight: 0, result: null, speed: SPEED * (level.speed || 1),
    };
  }
  const tell = (run, type, more) => run.events.push({ type, x: run.x, y: run.y, ...more });

  function laugh(run, item, kind) {
    run.combo = run.left > 0 ? run.combo + 1 : 1; run.left = WINDOW; run.bestCombo = Math.max(run.bestCombo, run.combo); run.gags += 1;
    const more = 1 + 0.25 * Math.min(4, run.combo - 1), gain = Math.max(1, Math.round(item.n * run.comedy * more * (run.shoes > 0 ? 1.5 : 1)));
    run.laughs += gain; run.best = Math.max(run.best, run.laughs);
    if (kind.act === "squeak") run.shoes = kind.long; else run.act = { name: kind.act, t: 0, long: kind.long, fast: kind.fast || 1, item };
    if (kind.deaf) run.deaf = kind.deaf;
    tell(run, "gag", { kind: item.kind, gain, combo: run.combo, item });
  }
  function praise(run, item, kind) {
    if (run.deaf > 0) { tell(run, "deaf", { kind: item.kind, item }); return; }
    if (run.guard > 0) { run.guard -= 1; tell(run, "deaf", { kind: item.kind, item, guard: true }); return; }
    const loss = Math.min(run.laughs, Math.max(1, Math.ceil(Math.max(run.laughs * kind.love, item.n * 0.55) * (run.perk.love || 1))));
    run.laughs -= loss; run.combo = 0; run.left = 0; run.loves += 1; run.shoes = 0;
    run.act = kind.act ? { name: kind.act, t: 0, long: kind.long, fast: kind.fast || 1, item } : (run.act && run.act.long - run.act.t > 0.5 ? run.act : { name: "ouch", t: 0, long: 0.5, fast: 1, item });
    tell(run, "love", { kind: item.kind, loss, item });
  }
  function touch(run, item) {
    const kind = KINDS[item.kind]; item.taken = true;
    if (kind.nose) { run.noses += 1; if (run.left > 0) run.left = Math.max(run.left, 0.9); tell(run, "nose", { item }); }
    else if (kind.gag) laugh(run, item, kind);
    else if (kind.love) praise(run, item, kind);
    else if (kind.one) { run.mara = true; run.laughs = Math.max(1, run.laughs - 1); tell(run, "mara", { item }); }
  }
  /** Where the line between the two gates is at this moment. */
  const border = (item, time) => (item.slide ? Math.sin(time * item.slide.rate + item.slide.from) * item.slide.wide : 0);

  /** One moment. steer = where the finger wants him to be (metres from the middle). tap = the finger came down in this moment. */
  function step(run, dt, steer, tap) {
    run.time += dt; run.phaseTime += dt;
    if (run.act) { run.act.t += dt; if (run.act.t >= run.act.long) run.act = null; }
    if (run.phase === "run") {
      const fast = run.act ? run.act.fast : 1, before = run.y;
      const want = clamp(steer, -HALF, HALF), pull = clamp((want - run.x) * 15, -9.5, 9.5);
      run.vx += (pull - run.vx) * Math.min(1, dt * 18); run.x = clamp(run.x + run.vx * dt, -HALF, HALF); run.y += run.speed * fast * dt;
      if (run.left > 0) { run.left -= dt; if (run.left <= 0) { if (run.combo > 1) tell(run, "over", { combo: run.combo }); run.combo = 0; } }
      run.deaf = Math.max(0, run.deaf - dt); run.shoes = Math.max(0, run.shoes - dt);
      for (let i = run.next; i < run.items.length; i++) {
        const item = run.items[i];
        if (item.y - run.y > 34) break;
        if (item.taken) { if (i === run.next) run.next += 1; continue; }
        if (item.sway) item.x = clamp(item.x0 + Math.sin(run.time * item.sway.rate + item.sway.from) * item.sway.wide, -2.3, 2.3);
        if (item.runs && item.y - run.y < 24 && item.y > run.y) { item.y -= item.runs * dt; item.x += clamp(run.x - item.x, -1, 1) * Math.min(1, dt * 1.15); }
        if (item.kind === "gates") {
          if (before < item.y && run.y >= item.y) {
            const side = run.x < border(item, run.time) ? "left" : "right", op = item[side], other = item[side === "left" ? "right" : "left"], was = run.laughs;
            item.taken = true; item.side = side; run.laughs = through(op, was); run.best = Math.max(run.best, run.laughs);
            if (!op.good) { run.combo = 0; run.left = 0; run.loves += 1; } else if (run.left > 0) run.left = Math.max(run.left, 1.6);
            tell(run, "gate", { op, side, item, change: run.laughs - was, good: op.good, better: through(op, was) >= through(other, was) });
          }
        } else {
          const reach = KINDS[item.kind].wide + 0.24;
          if (item.y > before - 0.42 && item.y <= run.y + 0.42 && Math.abs(item.x - run.x) < reach) touch(run, item);
          else if (item.y < run.y - 1.2) { item.taken = true; item.missed = true; }
        }
      }
      if (run.laughs <= 0) { run.laughs = 0; run.phase = "hero"; run.phaseTime = 0; run.act = null; run.result = { won: false, why: "hero", noses: run.noses, laughs: 0 }; tell(run, "hero", {}); return run; }
      const stop = stopAt(run);
      if (run.y >= stop) { run.y = stop; run.phase = "heave"; run.phaseTime = 0; run.act = null; run.shoes = 0; run.deaf = 0; tell(run, "ready", {}); }
      else if (run.y > run.level.length - 3) run.x += (0 - run.x) * Math.min(1, dt * 5);
    } else if (run.phase === "heave") {
      run.x += (0 - run.x) * Math.min(1, dt * 6);
      run.meter = Math.sin(run.phaseTime * (run.level.beat || 3.6));
      if ((tap && run.phaseTime > 0.45) || run.phaseTime > 7) {
        const q = 1 - Math.abs(run.meter); run.timing = 1 + 0.5 * Math.pow(q, 1.4); run.swings += 1; run.power = run.laughs * run.sword * run.timing; run.ratio = run.power / run.believers;
        run.phase = "strike"; run.phaseTime = 0; tell(run, "strike", { timing: run.timing, quality: q });
      }
    } else if (run.phase === "strike") {
      if (run.phaseTime >= 0.42) {
        run.phaseTime = 0;
        if (run.ratio >= 1) { run.phase = "fly"; run.flight = run.swings > 1 ? 1 : multiplier(run.ratio); run.landing = FIRST + NEXT * (run.flight - 1) / 0.5 + 1.4; run.airTime = 0.9 + run.landing / 22; run.air = 0; run.knocked = 0; tell(run, "hit", { flight: run.flight, ratio: run.ratio }); }
        else if (run.swings < 2) { run.phase = "roar"; tell(run, "bounce", {}); }
        else { run.phase = "lost"; run.result = finish(run, false); tell(run, "lost", { ratio: run.ratio }); }
      }
    } else if (run.phase === "roar") { // he laughs at the toy. That is his mistake: it runs on that
      const share = Math.round(run.level.believers * 0.2);
      if (!run.given && run.phaseTime > 0.75) { run.given = true; run.laughs += share; run.believers -= share; run.best = Math.max(run.best, run.laughs); tell(run, "gift", { gain: share }); }
      if (run.phaseTime > 2.3) { run.phase = "heave"; run.phaseTime = 0; tell(run, "again", {}); }
    } else if (run.phase === "fly") {
      const t = clamp(run.phaseTime / run.airTime, 0, 1); run.air = run.landing * (1 - Math.pow(1 - t, 1.7));
      while (run.air > FIRST + NEXT * run.knocked && run.knocked < 11) { run.knocked += 1; tell(run, "post", { count: run.knocked, by: 1 + 0.5 * (run.knocked - 1) }); }
      if (t >= 1) { run.phase = "won"; run.phaseTime = 0; run.result = finish(run, true); tell(run, "won", {}); }
    }
    return run;
  }
  const stopAt = (run) => run.level.length + 8 - (0.95 + 0.52 * sizeOf(run));
  function finish(run, won) {
    const base = 10 + 3 * run.level.number, reward = won ? Math.round(base * run.flight) : Math.round(base * 0.25);
    return { won, why: won ? "won" : "lost", laughs: run.laughs, noses: Math.round((run.noses + reward) * (run.perk.noses || 1)), found: run.noses, reward, flight: won ? run.flight : 0, first: won && run.swings === 1, far: won && run.flight >= 3, mara: run.mara, marks: won ? 1 + (run.flight >= 3 ? 1 : 0) + (run.mara ? 1 : 0) : 0, ratio: run.ratio, bestCombo: run.bestCombo };
  }
  /** What the next step of a skill costs. */
  const cost = (owned) => Math.round(40 * Math.pow(1.3, owned) / 5) * 5;

  NILO.rules = { begin, step, KINDS, HALF, SPEED, FIRST, NEXT, WINDOW, nice, through, sizeOf, multiplier, border, cost, stopAt, clamp };
})();
