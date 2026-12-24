/* The evening: which level it is, what the finger does, and all the buttons. Rules: rules.js. Pictures: view.js. */
(function () {
  "use strict";
  const NILO = window.NILO, { gl, view, rules, levels, save, sound, shop, config, wardrobe } = NILO;
  const $ = (id) => document.getElementById(id), last = levels.count, number3 = (n) => Math.round(n).toLocaleString("en-US");
  const use = (name, className) => `<svg${className ? ` class="${className}"` : ""} aria-hidden="true"><use href="#${name}"/></svg>`, NOSE = '<i class="nose"></i>';
  const calm = Boolean(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);

  let mode = "title", run = null, number = 1, panel = null, from = null, before = 0, steer = 0, tap = false, drag = null, ending = -1, pace = 0.016, eased = 0, faster = 1, robot = null, byHand = false, moved = 0, talk = 0, shown = "", closed = "";
  const keys = { left: false, right: false };

  // ---------------------------------------------------------------- what is open
  const costume = () => wardrobe.find((one) => one.id === save.data.wear) || wardrobe[0];
  const gear = () => ({ ...save.data.gear, perk: costume().perk });
  const sold = (n) => n > levels.FREE && !shop.isOpen();
  const isOpen = (n) => n >= 1 && !sold(n) && (n === 1 || Boolean(save.data.levels[n - 1]) || Boolean(save.data.levels[n]));
  const nextLevel = () => { let n = 1; while (save.data.levels[n]) n += 1; return n; };
  const today = () => { const now = new Date(); return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`; };
  const shortOf = (level) => nameOf(level).split(",")[0];
  const nameOf = (level) => level.who.toLowerCase().replace(/(^|[ ,'])([a-z])/g, (all, a, b) => (a === "'" ? all : a + b.toUpperCase()));

  /** Everything that was on the road of a level that is done needs no YES and NO any more. */
  function taught() { const known = {}; for (let n = 1; n <= last; n++) if (save.data.levels[n]) levels.level(n).items.forEach((item) => { known[item.kind] = 1; }); return known; }

  function play(which) {
    number = which; const daily = which === "daily", level = daily ? levels.daily(today()) : levels.level(which);
    run = NILO.run = rules.begin(level, daily ? {} : gear()); // the show of the day is the same for everybody, without skills
    mode = "run"; ending = -1; steer = 0; moved = 0; tap = false; drag = null; closed = "";
    view.begin(run, { taught: taught(), calm }); view.dress(costume().id); view.stand(); view.go();
    show(null); $("hud").hidden = false; $("way-boss").textContent = nameOf(level); $("found").lastElementChild.textContent = 0; $("combo").className = ""; $("meter").hidden = true; $("cam").classList.remove("off", "bad"); frameCam();
    $("hint").hidden = !(number === 1 && (save.data.seen.drag || 0) < 3); $("hint").lastElementChild.textContent = window.matchMedia && matchMedia("(hover: hover) and (pointer: fine)").matches ? "Move the mouse" : "Drag";
    sound.music(levels.WORLDS[level.world].look); sound.level(1);
    speak(daily ? "daily" : level.encore ? "encore" : "in" + which, 3, 0.15);
  }

  // ---------------------------------------------------------------- words under the picture
  function speak(id, rank, after = 0) {
    const line = NILO.lines && NILO.lines[id]; if (!line) return;
    const long = sound.say(id, rank, after) || Math.max(1.7, line.text.split(" ").length * 0.34);
    talk = long + after + 0.5; shown = line.who === "NILO" ? line.text : `<b>${line.who[0] + line.who.slice(1).toLowerCase()}:</b> ${line.text}`; $("says").innerHTML = shown; $("says").hidden = false;
  }
  function hush() { talk = 0; $("says").hidden = true; }

  // ---------------------------------------------------------------- one moment
  function tick(now) {
    if (byHand) return;
    requestAnimationFrame(tick); const dt = Math.min(0.05, (now - before) / 1000 || 0); before = now; pace += (dt - pace) * 0.04;
    if (pace > 0.027 && now - eased > 2200 && !document.hidden) { eased = now; if (!NILO.weak) { NILO.weak = true; } gl.lighter(); }
    if (panel === "pause-panel") return; // the picture stands still behind the pause card
    for (let i = 0; i < faster; i++) moment(dt, i === faster - 1);
  }
  function moment(dt, paint = true) {
    if (talk > 0) { talk -= dt; if (talk <= 0) hush(); }
    if (mode === "run") {
      if (view.turned()) {
        const slowed = dt * view.pace(dt);
        if (keys.left || keys.right) { steer = rules.clamp(steer + ((keys.right ? 1 : 0) - (keys.left ? 1 : 0)) * 8.5 * dt, -rules.HALF, rules.HALF); moved += dt * 4; }
        if (robot && slowed > 0) { steer = robot.steer(run, slowed); if (robot.tap(run)) tap = true; }
        if (slowed > 0) { rules.step(run, slowed, steer, tap); tap = false; if (run.events.length) { const events = run.events.splice(0); view.hear(events); events.forEach(happened); } }
      }
      board(dt);
      if (ending >= 0) { ending -= dt; if (ending < 0) finished(); }
    }
    if (paint) view.draw(dt); else view.draw(dt);
  }
  function happened(event) {
    sound.hear(event, run); const combo = $("combo");
    if (event.type === "gag") { save.seen(event.kind); buzz(event.combo > 3 ? 22 : 12); if (event.combo > 1) { combo.innerHTML = `Combo <em>×${event.combo}</em>`; combo.className = ""; void combo.offsetWidth; combo.className = "on"; } }
    else if (event.type === "love") { save.seen(event.kind); combo.className = ""; buzz(40); $("cam").classList.add("bad"); setTimeout(() => $("cam").classList.remove("bad"), 600); if (event.kind === "fan" || event.kind === "granny") hush(); }
    else if (event.type === "gate" && !event.good) combo.className = "";
    else if (event.type === "over") combo.className = "";
    else if (event.type === "nose") $("found").lastElementChild.textContent = run.noses;
    else if (event.type === "mara") { speak("mara", 2); setTimeout(() => { if (mode === "run") speak("minus", 2); }, 1500); }
    else if (event.type === "ready" || event.type === "again") { $("meter").hidden = false; combo.className = ""; $("hint").hidden = true; if (event.type === "again") speak(Math.random() < 0.6 ? "again1" : "again2", 2); else hush(); }
    else if (event.type === "strike") { $("meter").hidden = true; save.seen("tap"); buzz(18); }
    else if (event.type === "hit") { buzz([30, 30, 70]); $("cam").classList.add("off"); }
    else if (event.type === "bounce") { $("cam").classList.add("off"); const id = "roar " + run.level.boss; if (NILO.lines && NILO.lines[id]) setTimeout(() => { if (mode === "run") speak(id, 3); }, 900); }
    else if (event.type === "won") { ending = 1.9; if (typeof number === "number" && number <= last) setTimeout(() => { if (mode !== "title") speak("won" + number, 3); }, 650); }
    else if (event.type === "lost") { ending = 1.9; setTimeout(() => { if (mode !== "title") speak(["lost1", "lost2", "lost3"][Math.floor(Math.random() * 3)], 3); }, 900); }
    else if (event.type === "hero") { ending = 3.3; combo.className = ""; $("cam").classList.add("off"); setTimeout(() => { if (mode !== "title") speak("hero1", 3); }, 900); setTimeout(() => { if (mode !== "title") speak("hero2", 3); }, 3100); }
  }
  /** The lines at the top, the needle, and the finger that shows how. */
  let lastFill = -1;
  function board() {
    const fill = Math.round(rules.clamp(run.y / run.level.length, 0, 1) * 200) / 200; if (fill !== lastFill) { lastFill = fill; $("way-fill").style.transform = `scaleX(${fill})`; }
    if (!$("meter").hidden) $("needle").setAttribute("transform", `rotate(${(run.meter * 58).toFixed(1)} 110 118)`);
    if (!$("hint").hidden && (moved > 1.3 || run.y > 46)) { $("hint").hidden = true; save.seen("drag"); save.keep(); }
    const live = view.hero.mode !== "stand" && (run.phase === "run" || run.phase === "heave" || run.phase === "strike"); if (live !== !$("cam").classList.contains("off")) $("cam").classList.toggle("off", !live);
  }
  function frameCam() { const box = $("cam").getBoundingClientRect(); if (box.width) view.facecam({ x: box.left + 3, y: box.top + 3, wide: box.width - 6, high: box.height - 6, round: 21 }); }

  // ---------------------------------------------------------------- finger, mouse, keys
  const buzz = (long) => { if (navigator.vibrate && save.data.sound) { try { navigator.vibrate(long); } catch (error) { /* not on this phone */ } } };
  function listen() {
    const ground = $("game"), wide = () => ground.clientWidth, reach = () => Math.min(wide(), ground.clientHeight * 0.75);
    const follow = (event) => { // a mouse steers without being pressed: he runs under the pointer
      const want = rules.clamp((event.clientX - wide() / 2) / (reach() * 0.30) * rules.HALF, -rules.HALF, rules.HALF); moved += Math.abs(want - steer) * 0.5; steer = want;
    };
    ground.addEventListener("pointerdown", (event) => {
      sound.wake(); if (event.target.closest("button, a, input, .panel") || mode !== "run" || panel) return;
      event.preventDefault(); if (run.phase === "heave") { tap = true; return; }
      if (event.pointerType === "mouse") { follow(event); return; }
      drag = { id: event.pointerId, x: event.clientX, steer: run.x }; try { ground.setPointerCapture(event.pointerId); } catch (error) { /* fine without */ }
    });
    ground.addEventListener("pointermove", (event) => {
      if (mode !== "run" || panel) return; if (event.pointerType === "mouse") { if (run.phase === "run") follow(event); return; }
      if (!drag || drag.id !== event.pointerId) return;
      const want = drag.steer + (event.clientX - drag.x) / (reach() * 0.60) * 2 * rules.HALF, held = rules.clamp(want, -rules.HALF, rules.HALF); moved += Math.abs(held - steer); steer = held;
      if (want !== held) { drag.x = event.clientX; drag.steer = held; } // no dead way when the finger turns round at the edge
    });
    const up = (event) => { sound.wake(); if (drag && drag.id === event.pointerId) drag = null; }; // iPhones only let sound start when the finger leaves the glass
    ground.addEventListener("pointerup", up); ground.addEventListener("pointercancel", up); ground.addEventListener("contextmenu", (event) => event.preventDefault());
    document.addEventListener("touchmove", (event) => { if (!event.target.closest(".panel")) event.preventDefault(); }, { passive: false });
    const side = { arrowleft: "left", a: "left", arrowright: "right", d: "right" };
    document.addEventListener("keydown", (event) => {
      if (event.target.tagName === "INPUT") return; const key = event.key.toLowerCase();
      if (panel && document.activeElement === $(panel) && (key === "enter" || key === " ")) { const first = $(panel).querySelector("[data-first]:not([hidden])"); if (first) { event.preventDefault(); first.click(); return; } }
      if (key === "escape" || key === "p") { if (panel === "pause-panel") resume(); else if (panel && $(panel).dataset.back !== undefined) back(); else if (mode === "run" && !panel) pause(); return; }
      if (key === "m") { const on = !(save.data.sound || save.data.music); save.data.sound = save.data.music = on; save.keep(); sound.volumes(); switches(); return; }
      if (mode !== "run" || panel) return; sound.wake();
      if (side[key]) { event.preventDefault(); if (!event.repeat) steer = run.x; keys[side[key]] = true; } else if ((key === " " || key === "enter" || key === "arrowup") && !event.repeat) { event.preventDefault(); if (run.phase === "heave") tap = true; }
    });
    document.addEventListener("keyup", (event) => { const name = side[event.key.toLowerCase()]; if (name) keys[name] = false; });
    window.addEventListener("blur", () => { keys.left = keys.right = false; });
    window.addEventListener("resize", () => setTimeout(frameCam, 0));
    document.addEventListener("visibilitychange", () => { if (document.hidden) { sound.rest(); if (mode === "run" && !panel) pause(); } else sound.wake(); });
  }

  // ---------------------------------------------------------------- panels
  function show(name, origin) {
    if (panel) $(panel).hidden = true;
    panel = name; from = origin === undefined ? null : origin; $("shade").hidden = !name || name === "title" || name === "done" || name === "wear"; $("hud").hidden = mode !== "run" || name === "done";
    if (!name) { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); return; }
    const one = $(name); one.hidden = false; one.scrollTop = 0; one.tabIndex = -1; one.focus({ preventScroll: true });
  }
  function back() { sound.tap(); view.dress(costume().id); if (from === "done" && closed) { fillDone(); show("done"); } else title(); }
  function pause() { if (mode !== "run" || ending >= 0 || run.result) return; switches(); sound.level(0.5); show("pause-panel"); }
  function resume() { sound.level(1); keys.left = keys.right = false; show(null); }

  /** The street behind the first screen: the level that comes next, with nobody running. */
  function scene(n) { const level = levels.level(n); run = NILO.run = rules.begin(level, gear()); view.begin(run, { taught: taught(), calm }); view.dress(costume().id); view.stand(); }
  function title() {
    mode = "title"; ending = -1; hush(); const n = nextLevel(), here = sold(n) ? levels.FREE : n; scene(here);
    $("title-level").textContent = sold(n) ? "The next ten levels" : n > last ? `Encore ${n - last}` : `Level ${n}: ${nameOf(levels.LEVELS[n - 1])}`;
    $("daily-dot").hidden = save.data.daily.day === today(); $("wear-dot").hidden = !wardrobe.some((one) => !has(one) && one.price && one.price <= save.data.noses); $("title-shop").hidden = !shop.sells();
    skills(); purse(); switches(); sound.level(0.75); sound.music(levels.WORLDS[run.level.world].look); show("title");
  }
  function purse() { document.querySelectorAll("[data-purse]").forEach((one) => { one.textContent = number3(save.data.noses); }); }

  // ---------------------------------------------------------------- the three skills
  const SKILLS = [["fame", "Fame", "i-fame", "More laughs at the start"], ["comedy", "Comedy", "i-comedy", "Every gag is funnier"], ["sword", "Sword", "i-sword", "Hits harder"]];
  function skills() {
    document.querySelectorAll("[data-skills]").forEach((row) => {
      row.innerHTML = "";
      SKILLS.forEach(([name, label, icon, words]) => {
        const owned = save.data.gear[name], price = rules.cost(owned), poor = price > save.data.noses, one = document.createElement("button");
        one.type = "button"; one.className = "skill" + (poor ? " poor" : ""); one.innerHTML = `${use(icon)}<b>${label} ${owned + 1}</b><em>${NOSE} ${price}</em>`; one.setAttribute("aria-label", `${label}, step ${owned + 1}. ${words}. The next step costs ${price} noses.`); one.title = words;
        one.onclick = () => { sound.wake(); if (save.data.noses < price) { sound.no(); return; } save.data.noses -= price; save.data.gear[name] += 1; save.keep(); sound.buy(); buzz(15); skills(); purse(); const again = row.children[SKILLS.findIndex((skill) => skill[0] === name)]; if (again) again.focus({ preventScroll: true }); if (panel === "title") { const kept = run.level; run = NILO.run = rules.begin(kept, gear()); } };
        row.append(one);
      });
    });
  }

  // ---------------------------------------------------------------- all levels
  function openLevels(origin) {
    const grid = $("level-grid"), upNext = nextLevel(); grid.innerHTML = "";
    levels.WORLDS.forEach((world, w) => {
      if (w * 5 + 1 > levels.FREE && !shop.sells() && !shop.isOpen()) return;
      const block = document.createElement("div"), row = document.createElement("div"); block.className = "world"; block.innerHTML = `<h3>${world.name[0] + world.name.slice(1).toLowerCase().replace("king", "King")}</h3>`; block.append(row);
      for (let n = w * 5 + 1; n <= w * 5 + 5; n++) row.append(levelButton(n, upNext));
      grid.append(block);
    });
    if (upNext > last && isOpen(upNext)) { const one = document.createElement("button"); one.type = "button"; one.className = "level wide next"; one.textContent = `Encore ${upNext - last}`; one.onclick = () => { sound.tap(); play(upNext); }; grid.append(one); }
    $("level-marks").textContent = `${save.marks()} / ${last * 3}`; show("levels", origin);
  }
  function levelButton(n, upNext) {
    const done = save.data.levels[n], sealed = sold(n), open = isOpen(n), one = document.createElement("button"); one.type = "button";
    one.className = "level" + (done ? " done" : "") + (open && n === upNext ? " next" : "") + (!open ? " shut" : "");
    one.innerHTML = `${n}` + (sealed ? use("i-lock") : done ? `<span>${use("i-boss", "on")}${use("i-far", done.far ? "on" : "")}${use("i-lamp", done.mara ? "on" : "")}</span>` : "");
    one.setAttribute("aria-label", `Level ${n}, ${nameOf(levels.LEVELS[n - 1])}` + (done ? `, ${1 + done.far + done.mara} of 3 marks` : sealed ? ", in the rest of the show" : open ? "" : ", not open yet")); one.disabled = !sealed && !open;
    one.onclick = () => { sound.wake(); sound.tap(); if (sealed) openShop("title"); else play(n); }; return one;
  }

  // ---------------------------------------------------------------- wardrobe
  const has = (one) => Boolean(one.id === "none" || save.data.costumes[one.id] || (one.pack && shop.isOpen()) || (one.after && save.data.levels[one.after]));
  function openWear(origin) {
    const list = $("wear-list"), at = list.scrollLeft; list.innerHTML = "";
    wardrobe.forEach((thing) => {
      if (thing.pack && !shop.sells() && !shop.isOpen()) return; if (thing.after > levels.FREE && !shop.sells() && !shop.isOpen()) return;
      const mine = has(thing), on = save.data.wear === thing.id, one = document.createElement("div"), button = document.createElement("button"); one.className = "thing" + (on ? " on" : ""); one.innerHTML = `<h3>${thing.name}</h3><p>${thing.says}</p>`; button.type = "button"; button.className = "second";
      if (mine) { button.textContent = on ? "He wears it" : "Wear it"; button.disabled = on; button.onclick = () => { save.data.wear = thing.id; save.keep(); sound.buy(); view.dress(thing.id); openWear(from); }; }
      else if (thing.price) { button.innerHTML = `${NOSE} ${thing.price}`; button.disabled = save.data.noses < thing.price; button.onclick = () => { if (save.data.noses < thing.price) { sound.no(); return; } save.data.noses -= thing.price; save.data.costumes[thing.id] = 1; save.data.wear = thing.id; save.keep(); sound.unlock(); view.dress(thing.id); purse(); openWear(from); }; }
      else if (thing.pack) { button.textContent = "In the pack"; button.onclick = () => { sound.tap(); openShop("title"); }; }
      else { button.textContent = `After level ${thing.after}`; button.disabled = true; }
      one.addEventListener("click", (event) => { if (event.target === button) return; view.dress(thing.id); sound.tap(); }); // a look in the mirror costs nothing
      one.append(button); list.append(one);
    });
    purse(); if (panel !== "wear") { show("wear", origin); view.cut("mirror", 0.5); } list.scrollLeft = at;
  }

  // ---------------------------------------------------------------- the end of a level
  let result = null, news = {}, better = false;
  function finished() {
    result = run.result; const daily = number === "daily"; mode = "done"; closed = "done";
    if (daily) { better = result.won || result.why === "lost" ? save.daily(today(), result.laughs) : false; save.data.noses += result.noses; save.keep(); news = {}; } else news = save.level(number, result);
    sound.level(0.75); fillDone(true); show("done"); view.cut(result.won ? "bow" : result.why === "hero" ? "hero low" : "lost low", 0.6);
  }
  function fillDone(first) {
    const daily = number === "daily", level = run.level, name = shortOf(level), won = result.won, marks = $("done-marks"), text = $("done-text"), next = $("done-next"); marks.innerHTML = ""; marks.hidden = !won || daily;
    $("done-name").textContent = daily ? `${number3(result.laughs)} laughs` : won ? (result.flight > 1.05 ? `${name} flew ×${result.flight.toFixed(1)}` : `${name} fell over`) : result.why === "hero" ? "You are a hero now" : "Not funny enough";
    text.textContent = daily ? (better ? "Your best today." : `Your best today: ${number3(save.data.daily.best || 0)}`) : won ? (result.first ? "" : "It took two trips.") : result.why === "hero" ? "Everybody believes in you. That is the end of the sword." : `You had ${number3(result.laughs)} laughs. Run into more, dodge every compliment.`; text.hidden = !text.textContent;
    if (won && !daily) [["i-boss", "Boss down", true, news.won], ["i-far", "Flew ×3", result.far, news.far], ["i-lamp", "Met Mara", result.mara, news.mara]].forEach(([icon, label, on, fresh], i) => {
      const one = document.createElement("li"); one.className = (on ? "on" : "") + (first && on ? " new" : ""); one.innerHTML = `${use(icon)}${label}`; one.style.animationDelay = 0.2 + i * 0.22 + "s"; marks.append(one); if (first && on) setTimeout(() => { sound.mark(i + 1); }, 260 + i * 220);
    });
    const purse_ = $("done-noses").lastElementChild; if (first) count(purse_, result.noses); else purse_.textContent = "+" + number3(result.noses);
    const n = daily ? null : number + 1; next.firstElementChild.textContent = daily || !won ? "Again" : sold(n) && shop.sells() ? "More" : "Next"; $("done-again").hidden = daily || !won;
    next.onclick = () => { sound.wake(); sound.tap(); if (daily) play("daily"); else if (!won) play(number); else if (isOpen(n)) play(n); else if (sold(n) && shop.sells()) openShop("done"); else title(); };
    skills(); purse();
  }
  function count(element, goal) {
    const start = performance.now(), long = 900; element.textContent = "+0";
    const step = (now) => { const w = Math.min(1, (now - start) / long); element.textContent = "+" + number3(goal * (1 - Math.pow(1 - w, 3))); if (w < 1) requestAnimationFrame(step); }; requestAnimationFrame(step);
  }

  // ---------------------------------------------------------------- shop and tips
  function openShop(origin) {
    const open = shop.isOpen(), buy = $("shop-buy"); $("shop-price").textContent = config.price; $("shop-sell").hidden = open; $("shop-thanks").hidden = !open;
    buy.hidden = !shop.canBuy(); buy.href = config.buyLink || "#"; $("shop-soon").hidden = shop.canBuy(); $("shop-preview").hidden = !shop.preview || open; $("shop-note").textContent = "";
    $("tip-link").href = config.tipLink || "#"; $("tip-link").parentElement.hidden = !config.tipLink; $("tip-name").textContent = config.tipName; show("shop", origin);
  }
  async function redeem() {
    const button = $("shop-check"), note = $("shop-note"); button.disabled = true; note.className = "note"; note.textContent = "Checking the key\u2026"; const answer = await shop.redeem($("shop-key").value); button.disabled = false;
    if (answer.ok) opened(); else { note.className = "note bad"; note.textContent = answer.why; }
  }
  function opened() { sound.unlock(); const origin = from; openShop(origin); }
  function switches() { document.querySelectorAll("[data-switch]").forEach((one) => one.setAttribute("aria-pressed", String(save.data[one.dataset.switch]))); }

  /** A picture to show around: the street as it is now, the number, the name of the game. */
  function card() {
    const page = document.createElement("canvas"), c = page.getContext("2d"), stage = $("stage"); page.width = 1080; page.height = 1350; view.draw(0);
    const k = Math.max(page.width / stage.width, page.height / stage.height), w = stage.width * k, h = stage.height * k; c.drawImage(stage, (page.width - w) / 2, Math.min(0, (page.height - h) * 0.35), w, h);
    const shade = c.createLinearGradient(0, 820, 0, 1350); shade.addColorStop(0, "rgba(27,13,51,0)"); shade.addColorStop(0.45, "rgba(27,13,51,.82)"); shade.addColorStop(1, "rgba(27,13,51,.96)"); c.fillStyle = shade; c.fillRect(0, 820, 1080, 530);
    const letters = (words, y, size, fill, edge) => { c.font = `${size}px "Nilo Letters", sans-serif`; c.textAlign = "center"; c.lineJoin = "round"; let s = size; while (c.measureText(words).width > 960 && s > 30) { s -= 4; c.font = `${s}px "Nilo Letters", sans-serif`; } c.lineWidth = edge; c.strokeStyle = "#150a22"; c.strokeText(words, 540, y); c.fillStyle = fill; c.fillText(words, 540, y); };
    letters(`${number3(result.laughs)} laughs`, 1080, 150, "#ff6a5c", 34); letters(number === "daily" ? `Show of the day, ${today()}` : result.won ? `${shortOf(run.level)} flew ×${result.flight.toFixed(1)}` : "Not funny enough", 1165, 62, "#ffd25e", 18); letters("Laugh at Nilo", 1275, 74, "#ffffff", 20); return page;
  }
  async function share() {
    sound.tap(); const picture = card(), name = "laugh-at-nilo.png", file = await new Promise((done) => picture.toBlob((blob) => done(blob && new File([blob], name, { type: "image/png" })), "image/png"));
    try { if (file && navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share(Object.assign({ files: [file] }, config.channelLink ? { text: config.channelLink } : {})); return; } } catch (error) { if (error.name === "AbortError") return; }
    const link = document.createElement("a"); link.href = picture.toDataURL("image/png"); link.download = name; link.click();
  }

  function buttons() {
    const on = (id, act) => { $(id).onclick = () => { sound.wake(); sound.tap(); act(); }; };
    on("pause", pause); on("pause-go", resume); on("pause-again", () => play(number)); on("pause-home", title);
    on("pause-full", () => { const root = document.documentElement; if (document.fullscreenElement) document.exitFullscreen(); else (root.requestFullscreen || root.webkitRequestFullscreen).call(root); }); $("pause-full").hidden = !(document.fullscreenEnabled || document.webkitFullscreenEnabled);
    on("title-play", () => { const n = nextLevel(); if (isOpen(n)) play(n); else if (sold(n) && shop.sells()) openShop("title"); else openLevels("title"); });
    on("title-levels", () => openLevels("title")); on("title-wear", () => openWear("title")); on("title-shop", () => openShop("title"));
    on("title-daily", () => { const best = save.data.daily.day === today() ? save.data.daily.best : 0; $("daily-best").textContent = best ? `Your best today: ${number3(best)}` : "You have not been on stage today."; show("daily", "title"); }); on("daily-play", () => play("daily"));
    on("done-again", () => play(number)); on("done-home", title); $("done-share").onclick = () => share().catch(() => {});
    $("shop-check").onclick = redeem; $("shop-preview").onclick = () => { if (shop.openForPreview().ok) opened(); }; on("shop-play", () => { const n = nextLevel(); if (isOpen(n)) play(n); else title(); }); $("shop-key").addEventListener("keydown", (event) => { if (event.key === "Enter") redeem(); });
    document.querySelectorAll("[data-switch]").forEach((one) => { one.onclick = () => { const name = one.dataset.switch; save.data[name] = !save.data[name]; save.keep(); sound.wake(); sound.volumes(); sound.tap(); switches(); }; });
    document.querySelectorAll("[data-go-back]").forEach((one) => { one.onclick = back; });
  }

  // ---------------------------------------------------------------- off we go
  const picture = (name) => new Promise((done, fail) => { const one = new Image(); one.onload = () => done(one); one.onerror = fail; one.src = (NILO.local && NILO.local[name]) || `art/${name}.webp`; });
  window.addEventListener("DOMContentLoaded", async () => {
    buttons(); listen(); const bar = (w) => { $("load-bar").style.transform = `scaleX(${w})`; };
    try {
      let loaded = 0; const names = ["faces", "mouths", "cobble"], sheets = await Promise.all(names.map((name) => picture(name).then((one) => { bar(0.2 + 0.2 * (loaded += 1)); return one; })));
      if (document.fonts) await Promise.race([Promise.all([document.fonts.load('40px "Nilo Letters"'), document.fonts.load('600 20px "Fredoka"')]), new Promise((done) => setTimeout(done, 4000))]);
      bar(0.9); if (!await gl.start($("stage"), { faces: sheets[0], mouths: sheets[1], cobble: sheets[2] })) { $("load-note").textContent = "This browser can't draw the town (it needs WebGL 2). Please try a newer one."; return; }
    } catch (error) { $("load-note").textContent = "The pictures didn't load. Check your connection and open the page again."; console.error(error); return; }
    bar(1); title(); view.draw(0.001); $("loading").hidden = true;
    requestAnimationFrame((now) => { before = now; tick(now); });
    if ("serviceWorker" in navigator && window.top === window && location.protocol !== "file:") navigator.serviceWorker.register("sw.js").catch(() => {});
    NILO.test = { play, title, run: () => run, mode: () => mode, panel: () => panel, openLevels, openWear, openShop, nextLevel, pace: () => pace, today, result: () => result, robot(hand, speed) { robot = hand; faster = speed || 1; },
      /** Picture by picture, for clips and for the robots: the clock is ours. */
      byHand() { byHand = true; }, moment, card }; // for tools/
  });
})();
