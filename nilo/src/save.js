/* What the player has done, kept in this browser. Works without it too (private windows, blocked storage). */
(function () {
  "use strict";
  const NILO = window.NILO, KEY = "laugh-at-nilo";
  const fresh = () => ({ version: 1, levels: {}, noses: 0, gear: { fame: 0, comedy: 0, sword: 0 }, costumes: { none: 1 }, wear: "none", daily: {}, music: true, sound: true, unlocked: null, seen: {}, runs: 0 });
  let data = fresh();
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) || "null");
    if (kept && kept.version === 1) { data = Object.assign(fresh(), kept); data.gear = Object.assign(fresh().gear, kept.gear); }
  } catch (error) { /* a new start */ }
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (error) { /* only for this visit */ } };

  NILO.save = {
    data, keep,
    /** A level is over. What was reached once stays. */
    level(number, result) {
      const before = data.levels[number] || { won: 0, far: 0, mara: 0, flight: 0 }, now = { won: before.won || (result.won ? 1 : 0), far: before.far || (result.far ? 1 : 0), mara: before.mara || (result.won && result.mara ? 1 : 0), flight: Math.max(before.flight, result.flight) };
      const news = { won: now.won > before.won, far: now.far > before.far, mara: now.mara > before.mara };
      if (now.won) data.levels[number] = now;
      data.noses += result.noses; data.runs += 1; keep();
      return news;
    },
    daily(day, laughs) { const better = data.daily.day !== day || laughs > data.daily.best; if (better) { data.daily = { day, best: laughs }; keep(); } return better; },
    marks: () => Object.values(data.levels).reduce((sum, one) => sum + (one.won ? 1 : 0) + (one.far ? 1 : 0) + (one.mara ? 1 : 0), 0),
    seen(what) { data.seen[what] = (data.seen[what] || 0) + 1; },
    clear() { const { unlocked, music, sound } = data; Object.keys(data).forEach((key) => delete data[key]); Object.assign(data, fresh(), { unlocked, music, sound }); keep(); },
  };
})();
