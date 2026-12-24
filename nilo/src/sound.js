/* All sound: slapstick out of one file, voices out of another, and one tune for each street.
   The sound may only start with a touch. When headphones go away or the phone takes the sound, the next touch starts it again. */
(function () {
  "use strict";
  const NILO = window.NILO, facts = NILO.sounds;
  let context = null, out, effects, tunes, speech, buffers = {}, loops = {}, wanted = "", last = {}, starting = false, broken = false, talking = null, talkUntil = 0, quiet = 1;

  function wake() {
    if (context && (broken || context.state === "closed")) {
      try { context.close(); } catch (error) { /* it is closed already */ }
      context = null; loops = {}; last = {}; starting = broken = false; talking = null;
    }
    if (context) { if (context.state === "suspended" || context.state === "interrupted") context.resume(); return; }
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio || starting) return;
    starting = true; context = new Audio(); context.onerror = () => { broken = true; };
    const press = context.createDynamicsCompressor(); press.threshold.value = -12; press.ratio.value = 4; press.release.value = 0.14;
    out = context.createGain(); out.gain.value = 1.2; out.connect(press); press.connect(context.destination);
    effects = context.createGain(); tunes = context.createGain(); speech = context.createGain(); effects.connect(out); tunes.connect(out); speech.connect(out);
    volumes(); ["effects", "voices"].forEach(fetchOne); if (wanted) fetchOne("tune-" + wanted);
  }
  const asked = {};
  function fetchOne(name) {
    if (!context || buffers[name]) { if (buffers[name] && name === "tune-" + wanted) music(wanted, true); return; }
    if (asked[name] === context) return; asked[name] = context; const here = context;
    fetch((NILO.local && NILO.local[name]) || `sound/${name}.mp3`)
      .then((answer) => answer.arrayBuffer())
      .then((bytes) => new Promise((done, fail) => here.decodeAudioData(bytes, done, fail)))
      .then((buffer) => { buffers[name] = buffer; if (name === "tune-" + wanted) music(wanted, true); })
      .catch(() => { asked[name] = null; /* a game without this sound is still a game */ });
  }
  function volumes() {
    if (!context) return;
    const now = context.currentTime, { sound, music: on } = NILO.save.data;
    effects.gain.setTargetAtTime(sound ? 1 : 0, now, 0.02); speech.gain.setTargetAtTime(sound ? 1.15 : 0, now, 0.02);
    tunes.gain.setTargetAtTime(on ? 0.50 * quiet * (now < talkUntil ? 0.5 : 1) : 0, now, 0.10);
  }
  /** The loop is longer than it has to be on both sides, so the place where it goes round can't be heard. */
  function music(name, again) {
    if (name === wanted && !again) return;
    wanted = name; if (!context) return;
    const now = context.currentTime;
    Object.keys(loops).forEach((key) => { if (key === name) return; const old = loops[key]; delete loops[key]; old.gain.gain.setTargetAtTime(0, now, 0.18); old.source.stop(now + 1.2); });
    if (!name) return; if (!buffers["tune-" + name]) { fetchOne("tune-" + name); return; } if (loops[name]) return;
    const source = context.createBufferSource(), gain = context.createGain(), about = facts[name];
    source.buffer = buffers["tune-" + name]; source.loop = true; source.loopStart = about.from; source.loopEnd = about.from + about.long; gain.gain.value = 0;
    source.connect(gain); gain.connect(tunes); source.start(0, about.from); gain.gain.setTargetAtTime(1, now, 0.12); loops[name] = { source, gain };
  }
  /** 1 on the road, less behind a panel. */
  function level(much) { quiet = much; volumes(); }

  function play(name, options) {
    const { gain = 1, speed = 1, side = 0, after = 0 } = options || {}, place = facts.effects[name];
    if (NILO.heard) { NILO.heard.push(["effects", name, gain, speed, after]); return; } // tools/clip.py mixes the sound afterwards
    if (!context || context.state !== "running" || !buffers.effects || !place || !NILO.save.data.sound) return;
    const now = context.currentTime + after; if (last[name] && now - last[name] < 0.05) return; last[name] = now;
    const source = context.createBufferSource(), much = context.createGain(); source.buffer = buffers.effects; source.playbackRate.value = speed; much.gain.value = gain; source.connect(much);
    if (side && context.createStereoPanner) { const where = context.createStereoPanner(); where.pan.value = side; much.connect(where); where.connect(effects); } else much.connect(effects);
    source.start(now, place[0] - 0.006, place[1] + 0.05);
  }
  /** One voice at a time. rank: a joke may not talk into the story. Returns how long it takes, 0 when nothing is said. */
  let rankNow = 0;
  function say(name, rank = 1, after = 0) {
    const place = facts.voices && facts.voices[name]; if (!place) return 0;
    if (NILO.heard) { if (NILO.clock < talkUntil && rank < rankNow) return 0; talkUntil = NILO.clock + after + place[1]; rankNow = rank; NILO.heard.push(["voices", name, 1, 1, after]); return place[1]; }
    const now = context ? context.currentTime : 0;
    if (context && now < talkUntil && rank < rankNow) return 0;
    if (!context || context.state !== "running" || !buffers.voices || !NILO.save.data.sound) return 0;
    if (talking) { try { talking.stop(now); } catch (error) { /* it was quiet already */ } }
    const source = context.createBufferSource(); source.buffer = buffers.voices; source.connect(speech); source.start(now + after, place[0] - 0.01, place[1] + 0.08);
    talking = source; rankNow = rank; talkUntil = now + after + place[1]; volumes(); setTimeout(volumes, (after + place[1]) * 1000 + 60); return place[1];
  }
  const some = (a, b) => a + Math.random() * (b - a), one = (list) => list[Math.floor(Math.random() * list.length)];

  const GAGS = { slip: "slip", rake: "rake", pie: "pie", bucket: "bucket", ride: "sheep", flop: "flop", tumble: "splash", spin: "twirl", squeak: "squeak" };
  let streak = 0, lastNose = 0, lastJoke = 0, jokes = [];
  NILO.sound = {
    wake, volumes, music, level, play, say,
    rest() { if (context && context.state === "running") context.suspend(); },
    tap: () => play("tap", { speed: some(0.96, 1.05) }), buy: () => play("buy"), no: () => play("no"), unlock: () => play("unlock"), mark: (n) => play("mark", { speed: [1, 1, 1.122, 1.335][n] || 1 }),
    /** What the run tells. time = seconds of the run. */
    hear(event, run) {
      const side = NILO.rules.clamp((event.item ? event.item.x : run.x) / 4, -0.6, 0.6), t = run.time;
      switch (event.type) {
        case "nose": streak = t - lastNose < 0.6 ? Math.min(9, streak + 1) : 0; lastNose = t; play("nose", { speed: Math.pow(2, streak / 12), gain: 0.75, side }); break;
        case "gag": {
          const kind = event.kind === "stall" ? "crash" : GAGS[NILO.rules.KINDS[event.kind].act]; play(kind, { side, speed: some(0.96, 1.05) }); if (event.kind === "sign") play("bounce", { gain: 0.4, speed: 1.5 });
          play(event.combo > 4 ? "laugh3" : event.combo > 1 ? "laugh2" : "laugh1", { after: 0.16, gain: 0.85, speed: some(0.95, 1.06) }); if (event.combo > 1) play("mark", { speed: Math.pow(2, Math.min(9, event.combo * 2 - 2) / 12), gain: 0.5, after: 0.08 });
          if (t - lastJoke > 6 && Math.random() < 0.55) { if (!jokes.length) jokes = ["ow1", "ow2", "ow3", "ow4", "ow6", "ow7", "ow8"].sort(() => Math.random() - 0.5); if (say(event.kind === "pie" && Math.random() < 0.6 ? "ow5" : jokes.pop(), 1, 0.55)) lastJoke = t; }
          break;
        }
        case "love": play(event.kind === "fan" || event.kind === "granny" ? "hug" : event.kind === "medal" ? "medal" : "love", { side }); play("aww", { after: 0.1, gain: 0.6 }); if (event.kind === "fan") say(one(["fan1", "fan2", "fan3"]), 2); else if (event.kind === "granny") say(one(["granny1", "granny2"]), 2); else if (t - lastJoke > 5 && Math.random() < 0.5 && say(one(["no1", "no2", "no3", "no4"]), 1, 0.35)) lastJoke = t; break;
        case "deaf": play("deaf", { side }); break;
        case "gate": play(event.good ? "gate good" : "gate bad"); if (event.good) play("grow", { after: 0.1 }); break;
        case "mara": play("mara", { gain: 0.8 }); say("mara", 2); setTimeout(() => say("minus", 2), 1500); break;
        case "ready": play("ready"); break;
        case "strike": play("strike"); break;
        case "hit": play("hit"); play("fly", { after: 0.12, gain: 0.8 }); play("laugh3", { after: 0.5 }); break;
        case "post": play("post", { speed: Math.pow(2, Math.min(12, event.count) / 14), gain: 0.9 }); break;
        case "bounce": { play("bounce"); const who = run.level.boss; play(who === "monster" ? "roar monster" : who === "king" || who === "captain" ? "roar1" : "roar2", { after: 0.35 }); say("roar " + who, 3, 0.9); break; }
        case "gift": play("grow"); play("gate good", { gain: 0.7 }); break;
        case "again": say(one(["again1", "again2"]), 2); break;
        case "won": play("won", { gain: 0.9 }); play("yeah", { after: 0.2, gain: 0.8 }); break;
        case "lost": play("bounce", { speed: 0.8 }); play("lost", { after: 0.5 }); break;
        case "hero": play("hero"); play("statue", { after: 0.55 }); break;
      }
    },
    busy: () => (context ? context.currentTime < talkUntil : false),
    state: () => ({ context: context && context.state, buffers: Object.keys(buffers), loops: Object.keys(loops), wanted }),
    break_() { broken = true; }, // for the robot
  };
})();
