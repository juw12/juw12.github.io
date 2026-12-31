/* Lets the game start without internet once it has been opened. With internet the newest version always wins. */
const STORE = "laugh-at-nilo-voices-1231";
const PARTS = [
  "./", "index.html", "style.css", "manifest.webmanifest", "art/faces.webp", "art/mouths.webp", "art/cobble.webp", "art/logo.webp", "art/icon-180.png", "art/icon-192.png", "art/icon-512.png",
  "fonts/NiloLetters.woff2", "fonts/Fredoka-500.woff", "fonts/Fredoka-600.woff", "sound/effects.mp3", "sound/voices.mp3", "sound/tune-day.mp3", "sound/tune-night.mp3", "sound/tune-love.mp3", "sound/tune-law.mp3",
  "src/config.js", "src/sounds.js", "src/lines.js", "src/codes.js", "src/pack.js", "src/gl.js", "src/words.js", "src/rules.js", "src/levels.js", "src/wardrobe.js", "src/save.js", "src/shop.js", "src/sound.js", "src/view.js", "src/game.js",
];
self.addEventListener("install", (event) => event.waitUntil(caches.open(STORE).then((store) => store.addAll(PARTS)).then(() => self.skipWaiting())));
self.addEventListener("activate", (event) => event.waitUntil(
  caches.keys().then((names) => Promise.all(names.filter((name) => name.startsWith("laugh-at-nilo") && name !== STORE).map((name) => caches.delete(name)))).then(() => self.clients.claim()),
));
self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET" || new URL(request.url).origin !== location.origin) return;
  event.respondWith(
    fetch(request).then((answer) => {
      if (answer.ok && answer.status !== 206) { const copy = answer.clone(); caches.open(STORE).then((store) => store.put(request, copy)); }
      return answer;
    }).catch(() => caches.match(request, { ignoreSearch: true }).then((kept) => kept || caches.match("index.html"))),
  );
});
