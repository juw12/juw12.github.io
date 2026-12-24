/* Words in the world: badges, gate signs, BONK and HA, drawn in the letters of the films and kept on two sheets of 4 x 8 cells.
   "signs" stay for a whole level, "pops" are thrown away when room is needed. */
(function () {
  "use strict";
  const NILO = window.NILO, WIDE = 512, HIGH = 256, COLUMNS = 4, ROWS = 8, INK = "#150a22";
  const page = document.createElement("canvas"); page.width = WIDE; page.height = HIGH;
  const c = page.getContext("2d"), books = { signs: { cells: new Map(), next: 0 }, pops: { cells: new Map(), next: 0 } };
  let clock = 0;

  const BADGES = {
    laughs: { box: ["#5a1220", "#26060f"], edge: "#ff4646", number: ["#ffe1d8", "#ff6a5c"], label: "#ffd9d2" },
    believers: { box: ["#2f2154", "#180d2e"], edge: "#ffb224", number: ["#fff3b8", "#ffb01f"], label: "#ffecb8" },
    zero: { box: ["#363b50", "#1c1f2e"], edge: "#98a0b8", number: ["#ffffff", "#c9cfdf"], label: "#e6e9f2" },
  };
  const WORDS = { // fill from top to bottom, then outlines from the outside to the letter
    gate: { fill: ["#ffffff", "#ffffff"], lines: [[34, INK]], size: 150 },
    choice: { fill: ["#4a2a78", "#2c1450"], lines: [[20, "#ffffff"]], size: 104 },
    plus: { fill: ["#ffffff", "#ffb9ac"], lines: [[44, INK], [16, "#e02638"]], size: 134 },
    minus: { fill: ["#fff6c4", "#ffc02e"], lines: [[44, INK], [14, "#a4570a"]], size: 134 },
    bonk: { fill: ["#fff27a", "#ff9d1e"], lines: [[52, "#ffffff"], [38, INK]], size: 138 },
    love: { fill: ["#ffffff", "#ffb3d6"], lines: [[44, "#5c0f3c"], [16, "#ff4f9a"]], size: 104 },
    ha: { fill: ["#ffffff", "#ffe9e4"], lines: [[40, INK], [22, "#ff3d4a"]], size: 150 },
    gold: { fill: ["#fff6c4", "#ffb01f"], lines: [[48, INK]], size: 140 },
  };

  function gradient(from, to, top, bottom) { const g = c.createLinearGradient(0, top, 0, bottom); g.addColorStop(0, from); g.addColorStop(1, to); return g; }
  /** Fat letters around a point. They get smaller until they fit. */
  function letters(text, x, y, size, room, fill, lines) {
    c.textAlign = "center"; c.textBaseline = "alphabetic"; c.lineJoin = "round"; c.miterLimit = 2;
    const set = (s) => { c.font = `${s}px "Nilo Letters", "Arial Black", sans-serif`; };
    set(size); const wide = c.measureText(text).width, edge = lines.length ? lines[0][0] : 0;
    if (wide + edge > room) { size *= (room - edge) / wide; set(size); }
    const base = y + size * 0.355;
    lines.forEach(([width, colour]) => { c.lineWidth = width; c.strokeStyle = colour; c.strokeText(text, x, base); });
    c.fillStyle = gradient(fill[0], fill[1], y - size * 0.36, y + size * 0.36); c.fillText(text, x, base);
  }
  function rounded(x, y, w, h, r) { c.beginPath(); c.roundRect ? c.roundRect(x, y, w, h, r) : c.rect(x, y, w, h); }

  const PAINTERS = {
    badge(kind, number, label) {
      const look = BADGES[kind]; let size = 128;
      c.font = `${size}px "Nilo Letters", "Arial Black", sans-serif`;
      const wide = Math.min(476, Math.max(236, c.measureText(number).width + 76)), left = (WIDE - wide) / 2;
      rounded(left - 9, 27, wide + 18, 210, 44); c.fillStyle = INK; c.fill();
      rounded(left, 36, wide, 192, 36); c.fillStyle = look.edge; c.fill();
      rounded(left + 11, 47, wide - 22, 170, 27); c.fillStyle = gradient(look.box[0], look.box[1], 47, 217); c.fill();
      letters(number, WIDE / 2, 110, size, wide - 44, look.number, [[12, INK]]);
      letters(label, WIDE / 2, 190, 42, wide - 44, [look.label, look.label], [[7, INK]]);
    },
    word(style, text) {
      const look = WORDS[style], rows = text.split("\n"), size = rows.length > 1 ? Math.min(look.size, 104) : look.size;
      rows.forEach((row, i) => letters(row, WIDE / 2, HIGH / 2 + (i - (rows.length - 1) / 2) * size * 0.86, size, WIDE - 26, look.fill, look.lines));
    },
    /** What somebody says: a white bubble with a point. */
    says(text) {
      c.font = `64px "Nilo Letters", "Arial Black", sans-serif`;
      const rows = text.split("\n"), wide = Math.min(490, Math.max(...rows.map((row) => c.measureText(row).width)) + 64), high = 44 + rows.length * 66, left = (WIDE - wide) / 2, top = 208 - high;
      c.fillStyle = INK; rounded(left - 8, top - 8, wide + 16, high + 16, 42); c.fill(); c.beginPath(); c.moveTo(226, 206); c.lineTo(256, 252); c.lineTo(290, 206); c.fill();
      c.fillStyle = "#fff"; rounded(left, top, wide, high, 34); c.fill(); c.beginPath(); c.moveTo(236, 204); c.lineTo(257, 236); c.lineTo(279, 204); c.fill();
      rows.forEach((row, i) => letters(row, WIDE / 2, top + 22 + 33 + i * 66, 64, wide - 40, ["#ff4f9a", "#d81f6f"], []));
    },
  };

  /** A cell with something on it, painted once. more = further cells follow at once (the small versions are made after the last one). */
  function cell(sheet, kind, args, more) {
    const book = books[sheet], key = kind + "|" + args.join("|"), found = book.cells.get(key);
    clock += 1;
    if (found) { found.used = clock; return found.at; }
    let place;
    if (book.next < COLUMNS * ROWS) place = book.next++;
    else {
      let oldest = null; book.cells.forEach((one, name) => { if (!one.fixed && (!oldest || one.used < book.cells.get(oldest).used)) oldest = name; });
      place = book.cells.get(oldest).place; book.cells.delete(oldest);
    }
    const at = [(place % COLUMNS) * WIDE, Math.floor(place / COLUMNS) * HIGH, WIDE, HIGH];
    paint(sheet, kind, args, at, !more);
    book.cells.set(key, { at, place, used: clock });
    return at;
  }
  function paint(sheet, kind, args, at, last) { c.clearRect(0, 0, WIDE, HIGH); PAINTERS[kind](...args); NILO.gl.print(sheet, page, at[0], at[1], last); }

  NILO.words = {
    cell,
    /** A badge whose number runs: it keeps its place and is painted again. */
    running(name, kind, number, label) {
      const book = books.pops, key = "running|" + name, text = kind + number + label; let one = book.cells.get(key);
      if (!one) { const at = cell("pops", "badge", [kind, number, label + " "]), found = [...book.cells].find(([, value]) => value.at === at); book.cells.delete(found[0]); one = { ...found[1], fixed: true, text: "" }; book.cells.set(key, one); }
      if (one.text !== text) { one.text = text; paint("pops", "badge", [kind, number, label], one.at, true); }
      return one.at;
    },
    /** A new level: the signs of the old one are not needed any more. */
    fresh() { books.signs.cells.clear(); books.signs.next = 0; },
    lost() { Object.values(books).forEach((book) => { book.cells.clear(); book.next = 0; }); },
    count: () => ({ signs: books.signs.cells.size, pops: books.pops.cells.size }),
  };
})();
