/* The camera and the brush: a small WebGL 2 painter with the light of the films. Z is up, the street runs along +Y.
   A shape is drawn with a place (12 numbers, three rows of a matrix). People with bones get their pose from pack.js. */
(function () {
  "use strict";
  const NILO = window.NILO;
  let gl, canvas, wide = 1, high = 1, ratio = 1, most = 2.4e6, small = false;
  const shapes = {}, sheets = {}, puffs = [], world = { lists: new Map(), actors: [] }, hero = { lists: new Map(), actors: [] }, words = { signs: [], pops: [] };
  let programs = {}, shade = null, instances = null, puffBuffer = null, wordBuffer = null, ground = null, quad = null, cobble = null, group = world;
  const eye = [0, -6, 3], look = [0, 4, 1], view = new Float32Array(16), clip = new Float32Array(16), sunView = new Float32Array(16);
  const light = {
    sun: [-0.42, -0.36, 0.83], sunC: [1.42, 1.24, 0.98], sky: [0.46, 0.60, 0.92], ground: [0.44, 0.36, 0.36], rimC: [1.0, 0.85, 0.62], rimD: [0.5, 0.65, 0.55], rim: 1.1,
    fogC: [0.55, 0.72, 0.95], fog: 0.012, fogFrom: 14, fogMost: 0.85, lamp: 0.55, lift: 1.0, top: [0.10, 0.34, 0.86], low: [0.60, 0.82, 1.0], road: [1, 1, 1], side: [0.36, 0.60, 0.26], stars: 0,
  };

  // ------------------------------------------------------------------ small mathematics
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  /** Place, turn (degrees: yaw about up, pitch = nod forward, roll) and size as three rows. */
  function place(x, y, z, yaw = 0, size = 1, pitch = 0, roll = 0, sx = 1, sy = 1, sz = 1) {
    const a = yaw * Math.PI / 180, b = pitch * Math.PI / 180, c = roll * Math.PI / 180;
    const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), cc = Math.cos(c), sc = Math.sin(c);
    // Rz(yaw) * Ry(roll) * Rx(pitch), like the studio
    const m = new Float32Array(12), kx = size * sx, ky = size * sy, kz = size * sz;
    m[0] = ca * cc * kx; m[1] = (ca * sc * sb - sa * cb) * ky; m[2] = (ca * sc * cb + sa * sb) * kz; m[3] = x;
    m[4] = sa * cc * kx; m[5] = (sa * sc * sb + ca * cb) * ky; m[6] = (sa * sc * cb - ca * sb) * kz; m[7] = y;
    m[8] = -sc * kx; m[9] = cc * sb * ky; m[10] = cc * cb * kz; m[11] = z;
    return m;
  }
  function times(a, b) { // both 3 x 4
    const m = new Float32Array(12);
    for (let r = 0; r < 3; r++) {
      const a0 = a[r * 4], a1 = a[r * 4 + 1], a2 = a[r * 4 + 2];
      for (let c = 0; c < 4; c++) m[r * 4 + c] = a0 * b[c] + a1 * b[4 + c] + a2 * b[8 + c] + (c === 3 ? a[r * 4 + 3] : 0);
    }
    return m;
  }
  const spotOf = (m, x = 0, y = 0, z = 0) => [m[0] * x + m[1] * y + m[2] * z + m[3], m[4] * x + m[5] * y + m[6] * z + m[7], m[8] * x + m[9] * y + m[10] * z + m[11]];
  function lookAt(out, from, to, up) {
    const f = unit(sub(to, from)), s = unit(cross(f, up)), u = cross(s, f);
    out.set([s[0], u[0], -f[0], 0, s[1], u[1], -f[1], 0, s[2], u[2], -f[2], 0, -dot(s, from), -dot(u, from), dot(f, from), 1]);
    return out;
  }
  function multiply(out, a, b) { // column major 4 x 4
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let sum = 0; for (let k = 0; k < 4; k++) sum += a[k * 4 + r] * b[c * 4 + k]; work[c * 4 + r] = sum; }
    out.set(work); return out;
  }
  const work = new Float32Array(16);

  // ------------------------------------------------------------------ shaders
  const VERTEX = `#version 300 es
  precision highp float;
  layout(location=0) in vec3 aPlace; layout(location=1) in vec3 aLight; layout(location=2) in vec4 aColour; layout(location=3) in vec4 aSurface; layout(location=4) in vec2 aFace;
  #ifdef BONES
  layout(location=5) in vec4 aBone; layout(location=6) in vec4 aWeight;
  uniform vec4 uBones[96];
  #endif
  layout(location=7) in vec4 aRow0; layout(location=8) in vec4 aRow1; layout(location=9) in vec4 aRow2; layout(location=10) in vec4 aLook; layout(location=11) in vec4 aIris; layout(location=12) in vec4 aMore;
  uniform vec4 uBox; uniform mat4 uClip, uSunClip;
  out vec3 vPlace, vLight; out vec4 vColour, vSurface; out vec2 vFace; out vec4 vShade; flat out vec4 vLook, vIris, vMore;
  void main() {
    vec4 p = vec4(aPlace * uBox.w + uBox.xyz, 1.0); vec3 n = aLight;
  #ifdef BONES
    vec4 r0 = vec4(0.0), r1 = vec4(0.0), r2 = vec4(0.0);
    for (int i = 0; i < 4; i++) { int b = int(aBone[i]) * 3; float w = aWeight[i]; r0 += uBones[b] * w; r1 += uBones[b + 1] * w; r2 += uBones[b + 2] * w; }
    p = vec4(dot(r0, p), dot(r1, p), dot(r2, p), 1.0); n = vec3(dot(r0.xyz, n), dot(r1.xyz, n), dot(r2.xyz, n));
  #endif
    vPlace = vec3(dot(aRow0, p), dot(aRow1, p), dot(aRow2, p));
    vLight = vec3(dot(aRow0.xyz, n), dot(aRow1.xyz, n), dot(aRow2.xyz, n));
    vColour = aColour; vSurface = aSurface; vFace = aFace * 4.0; vLook = aLook; vIris = aIris; vMore = aMore;
    vShade = uSunClip * vec4(vPlace, 1.0);
    gl_Position = uClip * vec4(vPlace, 1.0);
  }`;
  const LIGHT = `
  uniform vec3 uEye, uSun, uSunC, uSky, uGround, uRimC, uRimD, uFogC; uniform vec4 uFog; uniform vec4 uKnobs; uniform highp sampler2DShadow uShadow; uniform float uGrain;
  float shadowAt(vec4 s) {
    vec3 p = s.xyz * 0.5 + 0.5;
    if (p.x < 0.0 || p.y < 0.0 || p.x > 1.0 || p.y > 1.0 || p.z > 1.0) return 1.0;
    p.z -= 0.0022;
    float sum = 0.0;
    sum += texture(uShadow, vec3(p.xy + vec2(-0.7, -0.3) * uGrain, p.z)); sum += texture(uShadow, vec3(p.xy + vec2(0.3, -0.7) * uGrain, p.z));
    sum += texture(uShadow, vec3(p.xy + vec2(0.7, 0.3) * uGrain, p.z)); sum += texture(uShadow, vec3(p.xy + vec2(-0.3, 0.7) * uGrain, p.z));
    float edge = smoothstep(0.86, 1.0, max(abs(p.x - 0.5), abs(p.y - 0.5)) * 2.0);
    return mix(sum * 0.25, 1.0, edge);
  }
  vec3 finish(vec3 c, float distance_) {
    float haze = (1.0 - exp(-max(distance_ - uFog.y, 0.0) * uFog.x)) * uFog.z;
    c = mix(c, uFogC, haze);
    c = max(mix(vec3(dot(c, vec3(0.30, 0.56, 0.14))), c, 1.10), 0.0);
    c = c * (1.0 + c * 0.10) / (1.0 + c * 0.16);
    return pow(c, vec3(0.4545));
  }`;
  const PAINT = `#version 300 es
  precision highp float;
  in vec3 vPlace, vLight; in vec4 vColour, vSurface; in vec2 vFace; in vec4 vShade; flat in vec4 vLook, vIris, vMore;
  uniform sampler2D uFaces, uMouths; out vec4 oColour;
  ${LIGHT}
  vec3 mixIn(vec3 a, vec3 b, float t) { return mix(a, b, clamp(t, 0.0, 1.0)); }
  void main() {
    vec3 base = pow(vColour.rgb, vec3(2.2)); float rough = vSurface.x, metal = vSurface.y * 0.62, glow = vSurface.z * 4.0, soft = vSurface.w + vSurface.y * 0.10;
    if (vFace.x < 3.9) { // a living face: eyes, iris, tears, cheeks and mouth from the sheets of the films
      float u = vFace.x, v = vFace.y;
      vec2 cell = vec2(clamp(u * 0.5 + 0.5, 0.0, 1.0), clamp(v + 0.5, 0.0, 1.0)); float index = floor(vLook.x + 0.5);
      vec2 corner = vec2(mod(index, 4.0), floor((index + 0.01) / 4.0));
      float inside = step(abs(u), 0.985) * step(abs(v), 0.485);
      vec2 at = vec2((corner.x + cell.x) / 4.0, (corner.y + 1.0 - cell.y) / 6.0);
      vec3 e = textureLod(uFaces, vec2(at.x, at.y * 0.6666667), 0.0).rgb;
      float tears = textureLod(uFaces, vec2(at.x * 0.5, 0.6666667 + at.y * 0.3333333), 0.0).r * inside;
      float line = max(e.r, e.b * vIris.w) * inside, white = e.g * inside;
      float side = sign(u), size = max(vMore.y, 0.05);
      vec2 i = (vec2(u - side * 0.42, v) - vLook.zw * 0.075) / size;
      vec2 iv = i * 2.0 + 0.5; vec3 ir = vec3(0.0);
      if (iv.x > 0.0 && iv.x < 1.0 && iv.y > 0.0 && iv.y < 1.0) ir = textureLod(uFaces, vec2(0.52 + iv.x * 0.21, 0.68 + (1.0 - iv.y) * 0.28), 0.0).rgb;
      float mask = ir.r * white;
      vec3 iris = mix(vIris.rgb * 0.06, vIris.rgb, ir.g) + vIris.rgb * smoothstep(0.7, 1.0, ir.g) * 0.35;
      vec3 ball = mix(vec3(0.95, 0.95, 0.97), vec3(0.36, 0.40, 0.60), smoothstep(-0.05, 0.28, v - 0.03) * 0.55);
      vec2 ck = vec2((abs(u) - 0.60) / 0.26, (v + 0.44) / 0.15);
      vec3 f = mixIn(base, vec3(0.95, 0.16, 0.12), smoothstep(0.0, 0.9, 1.0 - length(ck)) * vMore.z);
      f = mixIn(f, ball, white); f = mixIn(f, iris, mask); f = mixIn(f, vec3(0.28, 0.66, 1.0), tears * 0.72); f = mixIn(f, vec3(1.0), ir.b * white); f = mixIn(f, vec3(0.012, 0.008, 0.016), line);
      float mk = 0.5 * vMore.w; vec2 m = vec2(u, v + 0.545) / mk; float mi = floor(vLook.y + 0.5), ma = 0.0;
      if (abs(m.x) < 0.985 && abs(m.y) < 0.735) {
        vec2 mc = vec2(mod(mi, 4.0), floor((mi + 0.01) / 4.0));
        vec4 mo = textureLod(uMouths, vec2((mc.x + m.x * 0.5 + 0.5) / 4.0, (mc.y + 0.5 - m.y / 1.5) / 5.0), 0.0);
        ma = mo.a; f = mix(f, pow(mo.rgb, vec3(2.2)), ma);
      }
      base = f; soft += max(white, ma) * 0.28; rough = 0.62 - white * 0.38;
    }
    vec3 n = normalize(vLight), v_ = uEye - vPlace; float far = length(v_); v_ /= far;
    float sun = max(dot(n, uSun), 0.0) * mix(shadowAt(vShade), 1.0, uKnobs.w), up = n.z * 0.5 + 0.5;
    vec3 ambient = mix(uGround, uSky, smoothstep(0.0, 1.0, up)), h = normalize(uSun + v_), c = base * (1.0 - metal * 0.75) * (uSunC * sun + ambient);
    float shiny = exp2(9.0 * (1.0 - rough)) , spec = pow(max(dot(n, h), 0.0), shiny * 2.0 + 2.0) * (shiny + 4.0) * 0.045;
    c += mix(vec3(0.045), base, metal) * spec * uSunC * sun * 3.0;
    vec3 r = reflect(-v_, n); float env = smoothstep(-0.25, 0.65, r.z);
    c += base * metal * mix(uGround * 0.7, uSky * 1.25 + vec3(0.30, 0.26, 0.18), env) * 1.25;
    c += base * (soft * uKnobs.y + glow * uKnobs.x);
    float edge = pow(1.0 - abs(dot(n, v_)), 4.5) * smoothstep(-0.35, 0.75, dot(n, uRimD)) * uKnobs.z;
    c += uRimC * mix(vec3(1.0), base + 0.06, 0.72) * edge;
    c = mix(c, vec3(1.0, 0.16, 0.08) * 1.7, vColour.a * vMore.x);
    c = mix(c, vec3(1.0), clamp(vIris.w - 1.0, 0.0, 1.0));
    oColour = vec4(finish(c, far), 1.0);
  }`;
  const FLAT = "#version 300 es\nprecision mediump float; out vec4 o; void main() { o = vec4(1.0); }";
  const GROUND_V = `#version 300 es
  precision highp float; layout(location=0) in vec2 aPlace; uniform mat4 uClip, uSunClip; uniform vec4 uSpot; out vec3 vPlace; out vec4 vShade;
  void main() { vPlace = vec3(aPlace * uSpot.zw + uSpot.xy, 0.0); vShade = uSunClip * vec4(vPlace, 1.0); gl_Position = uClip * vec4(vPlace, 1.0); }`;
  const GROUND_F = `#version 300 es
  precision highp float; in vec3 vPlace; in vec4 vShade; out vec4 oColour; uniform sampler2D uCobble; uniform vec3 uRoad, uSide; uniform vec4 uRoadSize, uPlaza;
  ${LIGHT}
  void main() {
    float x = abs(vPlace.x), street = uRoadSize.x; vec3 t = texture(uCobble, vPlace.xy / 3.2).rgb; vec3 stone = pow(t, vec3(2.2)) * uRoad;
    vec3 grass = uSide * (0.82 + 0.36 * texture(uCobble, vPlace.yx / 9.0).g);
    float kerb = smoothstep(street - 0.05, street, x) * (1.0 - smoothstep(street + 0.34, street + 0.40, x));
    float plaza = step(0.0, vPlace.x) * smoothstep(uPlaza.x - 0.05, uPlaza.x, vPlace.y) * smoothstep(uPlaza.y + 0.05, uPlaza.y, vPlace.y); kerb *= 1.0 - plaza;
    vec3 base = mix(stone, grass, smoothstep(street + uRoadSize.y - 0.2, street + uRoadSize.y + 0.2, x) * (1.0 - plaza));
    base = mix(base, vec3(0.50, 0.44, 0.46) * uRoad * (0.75 + 0.35 * step(0.08, fract(vPlace.y / 1.1))), kerb);
    if (uRoadSize.z > 0.0) { float edge = smoothstep(uRoadSize.z, uRoadSize.z + 0.03, x), trim = smoothstep(uRoadSize.z - 0.34, uRoadSize.z - 0.32, x) * (1.0 - smoothstep(uRoadSize.z - 0.18, uRoadSize.z - 0.16, x)); base = mix(mix(vec3(0.36, 0.011, 0.045) * (0.86 + 0.22 * texture(uCobble, vPlace.xy * 0.9).g), vec3(0.72, 0.42, 0.08), trim), base, edge); }
    float far = length(uEye - vPlace), sun = max(uSun.z, 0.0) * shadowAt(vShade);
    vec3 c = base * (uSunC * sun + mix(uGround, uSky, 0.9));
    oColour = vec4(finish(c, far), 1.0);
  }`;
  const SKY_V = "#version 300 es\nlayout(location=0) in vec2 aPlace; out vec2 vAt; void main() { vAt = aPlace; gl_Position = vec4(aPlace, 0.99999, 1.0); }";
  const SKY_F = `#version 300 es
  precision highp float; in vec2 vAt; out vec4 oColour; uniform vec3 uTop, uLow, uFogC, uSunC; uniform vec4 uLens; uniform vec3 uRight, uUp, uAhead, uSun; uniform float uStars;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
  void main() {
    vec3 d = normalize(uAhead + uRight * vAt.x * uLens.x + uUp * vAt.y * uLens.y); float h = clamp(d.z, 0.0, 1.0);
    vec3 c = mix(uLow, uTop, pow(smoothstep(0.0, 0.75, h), 0.72)); c = mix(uFogC, c, smoothstep(-0.01, 0.12, d.z));
    float s = max(dot(d, uSun), 0.0); c += uSunC * (pow(s, 350.0) * 1.4 + pow(s, 9.0) * 0.10);
    if (uStars > 0.0) { vec2 g = vec2(atan(d.x, d.y) * 34.0, d.z * 40.0), id = floor(g); float q = hash(id); vec2 f = fract(g) - 0.5 - (vec2(hash(id + 3.0), hash(id + 7.0)) - 0.5) * 0.7; c += vec3(1.0, 0.95, 0.85) * step(0.90, q) * smoothstep(0.10, 0.0, length(f)) * uStars * smoothstep(0.05, 0.3, d.z); }
    c = max(mix(vec3(dot(c, vec3(0.30, 0.56, 0.14))), c, 1.10), 0.0); c = c * (1.0 + c * 0.10) / (1.0 + c * 0.16); oColour = vec4(pow(c, vec3(0.4545)), 1.0);
  }`;
  const PUFF_V = `#version 300 es
  precision highp float; layout(location=0) in vec2 aPlace; layout(location=1) in vec4 aSpot; layout(location=2) in vec4 aTint; layout(location=3) in vec4 aKind;
  uniform mat4 uClip; uniform vec3 uRight, uUp; out vec2 vAt; flat out vec4 vTint, vKind;
  void main() {
    float c = cos(aKind.y), s = sin(aKind.y); vec2 q = vec2(aPlace.x * c - aPlace.y * s, aPlace.x * s + aPlace.y * c); q.y *= aKind.z;
    vec3 p = aSpot.xyz + (uRight * q.x + uUp * q.y) * aSpot.w; if (aKind.w > 0.5) p = aSpot.xyz + vec3(q.x, q.y, 0.0) * aSpot.w;
    vAt = aPlace; vTint = aTint; vKind = aKind; gl_Position = uClip * vec4(p, 1.0);
  }`;
  const PUFF_F = `#version 300 es
  precision highp float; in vec2 vAt; flat in vec4 vTint, vKind; out vec4 oColour;
  void main() { // 0 soft puff, 1 confetti, 2 heart, 3 star, 4 ring, 5 drop, 6 glow, 7 blob shadow
    float k = vKind.x, a = 0.0, r = length(vAt); vec3 c = vTint.rgb;
    if (k < 0.5) { a = smoothstep(1.0, 0.72, r); c *= 0.82 + 0.22 * smoothstep(-0.6, 0.7, vAt.y - vAt.x * 0.4); }
    else if (k < 1.5) a = step(abs(vAt.x), 0.55) * step(abs(vAt.y), 0.9);
    else if (k < 2.5) { vec2 p = vAt * 1.25; p.y -= 0.15; float x = p.x * p.x + p.y * p.y - 0.62; a = smoothstep(0.03, -0.03, x * x * x - p.x * p.x * p.y * p.y * p.y * 1.15); c = mix(c, vec3(1.0), 0.65 * smoothstep(0.26, 0.10, length(vAt - vec2(-0.36, 0.32)))); }
    else if (k < 3.5) { float t = atan(vAt.y, vAt.x), w = 0.55 + 0.45 * cos(t * 5.0 - 1.5708); a = smoothstep(0.05, -0.02, r - mix(0.42, 0.98, w * w)); }
    else if (k < 4.5) a = smoothstep(0.10, 0.0, abs(r - 0.86));
    else if (k < 5.5) a = smoothstep(1.0, 0.8, length(vec2(vAt.x * (1.6 + vAt.y * 0.7), vAt.y)));
    else if (k < 6.5) { a = pow(max(1.0 - r, 0.0), 2.0); }
    else a = smoothstep(1.0, 0.25, r);
    a *= vTint.a; if (a < 0.004) discard; oColour = vec4(k > 5.5 && k < 6.5 ? c * a : c * a, k > 5.5 && k < 6.5 ? 0.0 : a);
  }`;

  const WORD_V = `#version 300 es
  precision highp float; layout(location=0) in vec2 aPlace; layout(location=1) in vec4 aSpot; layout(location=2) in vec4 aRight; layout(location=3) in vec4 aUp; layout(location=4) in vec4 aCell;
  uniform mat4 uClip; uniform vec3 uEye; uniform vec4 uFog; out vec2 vAt; flat out vec2 vMore;
  void main() {
    vec3 p = aSpot.xyz + aRight.xyz * aPlace.x + aUp.xyz * aPlace.y; vAt = aCell.xy + (aPlace * vec2(0.5, -0.5) + 0.5) * aCell.zw;
    vMore = vec2(aSpot.w, (1.0 - exp(-max(length(uEye - aSpot.xyz) - uFog.y, 0.0) * uFog.x)) * uFog.z * (1.0 - aRight.w));
    gl_Position = uClip * vec4(p, 1.0); if (aRight.w > 0.5) gl_Position.z = -gl_Position.w * 0.998;
  }`;
  const WORD_F = `#version 300 es
  precision mediump float; in vec2 vAt; flat in vec2 vMore; uniform sampler2D uSheet; uniform vec3 uFogC; out vec4 oColour;
  void main() { vec4 t = texture(uSheet, vAt) * vMore.x; if (t.a < 0.01) discard; t.rgb = mix(t.rgb, pow(uFogC, vec3(0.4545)) * t.a, vMore.y); oColour = t; }`;
  const CARD_F = `#version 300 es
  precision mediump float; in vec2 vAt; uniform vec4 uCard; uniform vec3 uA, uB; out vec4 oColour;
  void main() { vec2 q = abs(vAt * uCard.xy) - (uCard.xy - uCard.z); if (length(max(q, 0.0)) > uCard.z) discard; float r = length(vAt - vec2(0.0, -0.1)); oColour = vec4(mix(uB, uA, smoothstep(0.1, 1.3, r)), 1.0); }`;
  const CARD_V = "#version 300 es\nlayout(location=0) in vec2 aPlace; out vec2 vAt; void main() { vAt = aPlace; gl_Position = vec4(aPlace, 0.9999, 1.0); }";

  function program(vertex, fragment, defines = "") {
    const made = gl.createProgram();
    [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]].forEach(([kind, source]) => {
      const one = gl.createShader(kind); gl.shaderSource(one, source.replace("#version 300 es\n", "#version 300 es\n" + defines)); gl.compileShader(one);
      if (!gl.getShaderParameter(one, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(one));
      gl.attachShader(made, one);
    });
    gl.linkProgram(made);
    if (!gl.getProgramParameter(made, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(made));
    const at = {}, count = gl.getProgramParameter(made, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < count; i++) { const name = gl.getActiveUniform(made, i).name.replace("[0]", ""); at[name] = gl.getUniformLocation(made, name); }
    return { made, at };
  }

  // ------------------------------------------------------------------ what comes out of pack.js
  let bytes = null;
  /** Opens what zlib has packed, for browsers that can't do it themselves. */
  function inflate(from, size) {
    const out = new Uint8Array(size); let at = 2, bit = 0, hold = 0, have = 0, end = false;
    const bits = (n) => { while (have < n) { hold |= from[at++] << have; have += 8; } const v = hold & ((1 << n) - 1); hold >>>= n; have -= n; return v; };
    const tree = (lengths) => { const count = new Uint16Array(16), first = new Uint16Array(16), order = new Uint16Array(lengths.length); lengths.forEach((l) => { count[l] += 1; }); count[0] = 0; for (let i = 1; i < 16; i++) first[i] = first[i - 1] + count[i - 1]; lengths.forEach((l, i) => { if (l) order[first[l]++] = i; }); return { count, order }; };
    const next = ({ count, order }) => { let code = 0, start = 0, index = 0; for (let l = 1; l < 16; l++) { code |= bits(1); const n = count[l]; if (code - n < start) return order[index + (code - start)]; index += n; start = (start + n) << 1; code <<= 1; } throw new Error("the pack is torn"); };
    const LONG = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258], LMORE = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
    const BACK = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577], BMORE = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13], ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];
    while (!end) {
      end = bits(1) === 1; const kind = bits(2); let letters, far;
      if (kind === 0) { hold = have = 0; const n = from[at] | (from[at + 1] << 8); at += 4; out.set(from.subarray(at, at + n), bit); at += n; bit += n; continue; }
      if (kind === 1) { const l = new Uint8Array(288); l.fill(8, 0, 144); l.fill(9, 144, 256); l.fill(7, 256, 280); l.fill(8, 280, 288); letters = tree(l); far = tree(new Uint8Array(30).fill(5)); } else {
        const nl = bits(5) + 257, nd = bits(5) + 1, nc = bits(4) + 4, c = new Uint8Array(19); for (let i = 0; i < nc; i++) c[ORDER[i]] = bits(3);
        const small = tree(c), l = new Uint8Array(nl + nd); for (let i = 0; i < nl + nd;) { const s = next(small); if (s < 16) l[i++] = s; else { const v = s === 16 ? l[i - 1] : 0, n = s === 16 ? 3 + bits(2) : s === 17 ? 3 + bits(3) : 11 + bits(7); l.fill(v, i, i + n); i += n; } } letters = tree(l.subarray(0, nl)); far = tree(l.subarray(nl));
      }
      for (;;) { const s = next(letters); if (s < 256) out[bit++] = s; else if (s === 256) break; else { const n = LONG[s - 257] + bits(LMORE[s - 257]), d = next(far), back = BACK[d] + bits(BMORE[d]); for (let i = 0; i < n; i++, bit++) out[bit] = out[bit - back]; } }
    }
    return out;
  }
  async function unpack() {
    const text = atob(NILO.pack.data), packed = new Uint8Array(text.length), { size, pieces } = NILO.pack; for (let i = 0; i < text.length; i++) packed[i] = text.charCodeAt(i);
    NILO.pack.data = ""; const total = pieces.reduce((sum, [long, row]) => sum + Math.ceil(long / row) * row, 0); let flat = null;
    if (window.DecompressionStream && !NILO.byOwnHand) { try { flat = new Uint8Array(await new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream("deflate"))).arrayBuffer()); } catch (error) { flat = null; } }
    if (!flat || flat.length !== total) flat = inflate(packed, total);
    const raw = new Uint8Array(size); let from = 0, to = 0; // columns of differences back into rows of bytes
    pieces.forEach(([long, row]) => { const rows = Math.ceil(long / row); for (let c = 0; c < row; c++) { let value = 0; for (let r = 0, at = to + c, last = to + long; r < rows; r++, at += row) { value = (value + flat[from++]) & 255; if (at < last) raw[at] = value; } } to += long; });
    bytes = raw.buffer; Object.values(NILO.pack.clips).forEach((one) => { one.v = new Int16Array(bytes, one.a); });
  }
  const SHEET = 2048; // side of a sheet of words
  const STEP = 96; // bytes of one instance: three rows, look, iris, more
  function shape(name) {
    if (shapes[name]) return shapes[name];
    const fact = NILO.pack.meshes[name];
    if (!fact) throw new Error("no shape called " + name);
    const stride = fact.bones ? 32 : 24, vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const corners = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, corners); gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(bytes, fact.v, fact.n * stride), gl.STATIC_DRAW);
    const put = (at, size, kind, norm, offset) => { gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, size, kind, norm, stride, offset); };
    put(0, 3, gl.SHORT, true, 0); put(1, 3, gl.BYTE, true, 8); put(2, 4, gl.UNSIGNED_BYTE, true, 12); put(3, 4, gl.UNSIGNED_BYTE, true, 16); put(4, 2, gl.SHORT, true, 20);
    if (fact.bones) { put(5, 4, gl.UNSIGNED_BYTE, false, 24); put(6, 4, gl.UNSIGNED_BYTE, true, 28); }
    const order = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, order); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint8Array(bytes, fact.i, fact.c * (fact.w ? 4 : 2)), gl.STATIC_DRAW);
    for (let at = 7; at < 13; at++) { gl.enableVertexAttribArray(at); gl.vertexAttribDivisor(at, 1); }
    gl.bindVertexArray(null);
    return (shapes[name] = { vao, count: fact.c, kind: fact.w ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT, box: [...fact.m, fact.h], fact, list: { rows: [], shadow: true } });
  }
  const bind = (one, offset) => { gl.bindBuffer(gl.ARRAY_BUFFER, instances); for (let k = 0; k < 6; k++) gl.vertexAttribPointer(7 + k, 4, gl.FLOAT, false, STEP, offset + k * 16); };

  // ------------------------------------------------------------------ start and size
  function sheet(source, clamp, mips) {
    const made = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, made);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, clamp ? gl.CLAMP_TO_EDGE : gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, clamp ? gl.CLAMP_TO_EDGE : gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    if (mips) { gl.generateMipmap(gl.TEXTURE_2D); const more = gl.getExtension("EXT_texture_filter_anisotropic"); if (more) gl.texParameterf(gl.TEXTURE_2D, more.TEXTURE_MAX_ANISOTROPY_EXT, 6); }
    return made;
  }
  async function start(element, pictures) {
    canvas = element;
    gl = canvas.getContext("webgl2", { antialias: true, alpha: false, stencil: true, powerPreference: "high-performance", preserveDrawingBuffer: Boolean(NILO.keepPicture) });
    if (!gl) return false;
    small = Math.min(screen.width, screen.height) < 700;
    await unpack(); ready(pictures); resize();
    canvas.addEventListener("webglcontextlost", (event) => event.preventDefault());
    canvas.addEventListener("webglcontextrestored", () => { Object.keys(shapes).forEach((name) => delete shapes[name]); ready(pictures); resize(); });
    window.addEventListener("resize", resize);
    return true;
  }
  function ready(pictures) {
    programs = {
      paint: program(VERTEX, PAINT), bones: program(VERTEX, PAINT, "#define BONES\n"), dark: program(VERTEX, FLAT), darkBones: program(VERTEX, FLAT, "#define BONES\n"),
      ground: program(GROUND_V, GROUND_F), sky: program(SKY_V, SKY_F), puff: program(PUFF_V, PUFF_F), word: program(WORD_V, WORD_F), card: program(CARD_V, CARD_F),
    };
    sheets.faces = sheet(pictures.faces, true, false); sheets.mouths = sheet(pictures.mouths, true, false); cobble = sheet(pictures.cobble, false, true);
    instances = gl.createBuffer();
    quad = gl.createVertexArray(); gl.bindVertexArray(quad); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    ground = quad;
    puffBuffer = { vao: gl.createVertexArray(), data: gl.createBuffer() };
    gl.bindVertexArray(puffBuffer.vao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, puffBuffer.data); for (let k = 1; k < 4; k++) { gl.enableVertexAttribArray(k); gl.vertexAttribPointer(k, 4, gl.FLOAT, false, 48, (k - 1) * 16); gl.vertexAttribDivisor(k, 1); }
    wordBuffer = { vao: gl.createVertexArray(), data: gl.createBuffer() };
    gl.bindVertexArray(wordBuffer.vao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, wordBuffer.data); for (let k = 1; k < 5; k++) { gl.enableVertexAttribArray(k); gl.vertexAttribPointer(k, 4, gl.FLOAT, false, 64, (k - 1) * 16); gl.vertexAttribDivisor(k, 1); }
    ["signs", "pops"].forEach((name) => {
      const made = sheets[name] = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, made); gl.texStorage2D(gl.TEXTURE_2D, name === "signs" ? 6 : 1, gl.RGBA8, SHEET, SHEET);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, name === "signs" ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    });
    if (NILO.words) NILO.words.lost();
    gl.bindVertexArray(null);
    const size = small ? 1024 : 2048, texture = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, size, size);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER].forEach((one) => gl.texParameteri(gl.TEXTURE_2D, one, gl.LINEAR)); [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach((one) => gl.texParameteri(gl.TEXTURE_2D, one, gl.CLAMP_TO_EDGE));
    const frame = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, frame); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, texture, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    shade = { size, texture, frame };
    gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK);
  }
  function resize() {
    const box = canvas.parentElement.getBoundingClientRect(); wide = Math.max(1, box.width); high = Math.max(1, box.height);
    ratio = Math.min(window.devicePixelRatio || 1, small ? 2 : 2); if (wide * high * ratio * ratio > most) ratio = Math.sqrt(most / (wide * high));
    canvas.width = Math.round(wide * ratio); canvas.height = Math.round(high * ratio);
  }
  /** The phone is too slow for this many pixels: a third fewer. */
  function lighter() { if (most < 5e5) return false; most = Math.min(most, wide * high * ratio * ratio) * 0.68; resize(); return true; }

  // ------------------------------------------------------------------ collecting one picture
  const PLAIN = [0, 0, 0, 0], IRIS = [0.1, 0.3, 0.5, 0], MORE = [0, 1, 0, 1];
  function add(name, matrix, lookAs, iris, more, shadow = true) {
    const one = shape(name); let list = group.lists.get(name);
    if (!list) group.lists.set(name, (list = { one, data: [], more: [], count: 0, shadow }));
    for (let i = 0; i < 12; i++) list.data.push(matrix[i]);
    list.data.push(...(lookAs || PLAIN), ...(iris || IRIS)); list.more.push(...(more || MORE)); list.count += 1;
  }
  /** Bones of a pose: rows ready for the shader, and where a bone is (for hats, swords and pies). */
  function pose(name, clips, out) { // clips: [[clip, time, weight], ...] weights sum up to 1
    const fact = NILO.pack.meshes[name], count = fact.bones.length, reach = NILO.pack.reach / 32767, rest = fact.rest, rows = out.rows || (out.rows = new Float32Array(96 * 4)), spots = out.spots || (out.spots = new Float32Array(count * 7));
    spots.fill(0);
    let cells = null, best = -1;
    clips.forEach(([clipName, time, weight]) => {
      const one = NILO.pack.clips[clipName]; if (!one || weight <= 0) return;
      const last = one.f - 1; let at = time * 30; at = one.loop ? ((at % last) + last) % last : Math.max(0, Math.min(last, at));
      const f0 = Math.floor(at), f1 = Math.min(last, f0 + 1), t = at - f0, v = one.v, a = f0 * count * 7, b = f1 * count * 7;
      if (weight > best) { best = weight; const now = (list) => { let cell = list[0][1]; for (const [f, c] of list) if (f <= at + 0.01) cell = c; return cell; }; cells = [now(one.e), now(one.m), one.iris === undefined ? 1 : one.iris]; }
      for (let k = 0; k < count; k++) {
        const i = k * 7, p = a + i, q = b + i;
        spots[i] += (v[p] + (v[q] - v[p]) * t) * reach * weight; spots[i + 1] += (v[p + 1] + (v[q + 1] - v[p + 1]) * t) * reach * weight; spots[i + 2] += (v[p + 2] + (v[q + 2] - v[p + 2]) * t) * reach * weight;
        let sign = v[p + 3] * v[q + 3] + v[p + 4] * v[q + 4] + v[p + 5] * v[q + 5] + v[p + 6] * v[q + 6] < 0 ? -1 : 1;
        const w = v[p + 3] + (v[q + 3] * sign - v[p + 3]) * t, x = v[p + 4] + (v[q + 4] * sign - v[p + 4]) * t, y = v[p + 5] + (v[q + 5] * sign - v[p + 5]) * t, z = v[p + 6] + (v[q + 6] * sign - v[p + 6]) * t;
        sign = spots[i + 3] * w + spots[i + 4] * x + spots[i + 5] * y + spots[i + 6] * z < 0 ? -weight : weight;
        spots[i + 3] += w * sign; spots[i + 4] += x * sign; spots[i + 5] += y * sign; spots[i + 6] += z * sign;
      }
    });
    for (let k = 0; k < count; k++) {
      const i = k * 7, l = 1 / (Math.hypot(spots[i + 3], spots[i + 4], spots[i + 5], spots[i + 6]) || 1), w = (spots[i + 3] *= l), x = (spots[i + 4] *= l), y = (spots[i + 5] *= l), z = (spots[i + 6] *= l), o = k * 12, rx = rest[k * 3], ry = rest[k * 3 + 1], rz = rest[k * 3 + 2];
      rows[o] = 1 - 2 * (y * y + z * z); rows[o + 1] = 2 * (x * y - w * z); rows[o + 2] = 2 * (x * z + w * y);
      rows[o + 4] = 2 * (x * y + w * z); rows[o + 5] = 1 - 2 * (x * x + z * z); rows[o + 6] = 2 * (y * z - w * x);
      rows[o + 8] = 2 * (x * z - w * y); rows[o + 9] = 2 * (y * z + w * x); rows[o + 10] = 1 - 2 * (x * x + y * y);
      for (let r = 0; r < 3; r++) rows[o + r * 4 + 3] = spots[i + r] - (rows[o + r * 4] * rx + rows[o + r * 4 + 1] * ry + rows[o + r * 4 + 2] * rz);
    }
    out.cells = cells; out.name = name;
    return out;
  }
  /** Where something sits that is fixed to a bone: the bone's own place and turn. */
  function bone(posed, name) {
    const fact = NILO.pack.meshes[posed.name], k = fact.bones.indexOf(name), o = k * 12, m = new Float32Array(12);
    for (let r = 0; r < 3; r++) { m[r * 4] = posed.rows[o + r * 4]; m[r * 4 + 1] = posed.rows[o + r * 4 + 1]; m[r * 4 + 2] = posed.rows[o + r * 4 + 2]; m[r * 4 + 3] = posed.spots[k * 7 + r]; }
    return m;
  }
  function actor(name, matrix, posed, more) {
    const facts = NILO.pack.meshes[name].look, set = more || {}, cells = set.cells || posed.cells;
    group.actors.push({ one: shape(name), matrix, rows: posed.rows, look: [cells[0], cells[1], set.lookx || 0, set.looky || 0], iris: [...facts.iris, facts.fem + (set.flash ? 1 + set.flash : 0)], more: [set.power || 0, cells[2], (set.blush || 0) + facts.blush, facts.size], count: NILO.pack.meshes[name].bones.length });
  }
  function puff(kind, x, y, z, size, colour, alpha, turn = 0, stretch = 1, lying = false) { puffs.push(x, y, z, size, colour[0], colour[1], colour[2], alpha, kind, turn, stretch, lying ? 1 : 0); }

  /** Everything that is added inside belongs to the hero. */
  function ofHero(build) { group = hero; try { build(); } finally { group = world; } }
  /** A piece of a word sheet in the world: middle, half its width and half its height as directions, how solid, and whether it is in front of everything. */
  function board(sheetName, cell, middle, right, up, alpha = 1, front = false) { words[sheetName].push(middle[0], middle[1], middle[2], alpha, right[0], right[1], right[2], front ? 1 : 0, up[0], up[1], up[2], 0, cell[0] / SHEET, cell[1] / SHEET, cell[2] / SHEET, cell[3] / SHEET); }
  /** Puts a small canvas on a sheet. */
  function print(sheetName, source, x, y, last = true) {
    gl.bindTexture(gl.TEXTURE_2D, sheets[sheetName]); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, gl.RGBA, gl.UNSIGNED_BYTE, source); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    if (sheetName === "signs" && last) gl.generateMipmap(gl.TEXTURE_2D);
  }
  /** A small second picture of the hero alone, in a rounded frame: { x, y, wide, high, round, from, to, fov, a, b } in CSS pixels. */
  let inset = null;
  function portrait(what) { inset = what; }

  // ------------------------------------------------------------------ painting it
  let focal = 1.0;
  function camera(from, to, fov) {
    eye[0] = from[0]; eye[1] = from[1]; eye[2] = from[2]; look[0] = to[0]; look[1] = to[1]; look[2] = to[2];
    lookAt(view, eye, look, [0, 0, 1]);
    focal = 1 / Math.tan(fov * Math.PI / 360); const near = 0.12, far = 420, aspect = wide / high, p = new Float32Array(16);
    p[0] = focal / aspect; p[5] = focal; p[10] = (far + near) / (near - far); p[11] = -1; p[14] = 2 * far * near / (near - far);
    multiply(clip, p, view);
  }
  /** World to screen in CSS pixels, and how many pixels a metre is there. */
  function project(p) {
    const x = clip[0] * p[0] + clip[4] * p[1] + clip[8] * p[2] + clip[12], y = clip[1] * p[0] + clip[5] * p[1] + clip[9] * p[2] + clip[13], w = clip[3] * p[0] + clip[7] * p[1] + clip[11] * p[2] + clip[15];
    return { x: (x / w * 0.5 + 0.5) * wide, y: (0.5 - y / w * 0.5) * high, w, k: focal * high * 0.5 / Math.max(w, 0.01) };
  }
  function lights(at, from) {
    gl.uniform3fv(at.uEye, from); gl.uniform3fv(at.uSun, unit(light.sun)); gl.uniform3fv(at.uSunC, light.sunC); gl.uniform3fv(at.uSky, light.sky); gl.uniform3fv(at.uGround, light.ground);
    if (at.uRimC) gl.uniform3fv(at.uRimC, light.rimC); if (at.uRimD) gl.uniform3fv(at.uRimD, unit(light.rimD)); gl.uniform3fv(at.uFogC, light.fogC); gl.uniform4f(at.uFog, light.fog, light.fogFrom, light.fogMost, 0);
    if (at.uKnobs) gl.uniform4f(at.uKnobs, light.lamp, light.lift, light.rim, light.bare || 0);
    gl.uniform1f(at.uGrain, 1.4 / shade.size); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, shade.texture); gl.uniform1i(at.uShadow, 0);
  }
  /** Draws groups with a camera. offset = where their numbers begin in the shared buffer. */
  function passes(plain, bones, matrix, darkness, from, groups) {
    gl.useProgram(plain.made); gl.uniformMatrix4fv(plain.at.uClip, false, matrix); if (plain.at.uSunClip) gl.uniformMatrix4fv(plain.at.uSunClip, false, sunView);
    if (!darkness) { lights(plain.at, from); faces(plain.at); }
    groups.forEach((one) => one.lists.forEach((list) => {
      if (darkness && !list.shadow) return;
      gl.bindVertexArray(list.one.vao); bind(list.one, list.offset); gl.uniform4fv(plain.at.uBox, list.one.box); gl.drawElementsInstanced(gl.TRIANGLES, list.one.count, list.one.kind, 0, list.count);
    }));
    if (!groups.some((one) => one.actors.length)) return;
    gl.useProgram(bones.made); gl.uniformMatrix4fv(bones.at.uClip, false, matrix); if (bones.at.uSunClip) gl.uniformMatrix4fv(bones.at.uSunClip, false, sunView);
    if (!darkness) { lights(bones.at, from); faces(bones.at); }
    groups.forEach((set) => set.actors.forEach((one) => {
      gl.bindVertexArray(one.one.vao); bind(one.one, one.offset); gl.uniform4fv(bones.at.uBox, one.one.box); gl.uniform4fv(bones.at.uBones, one.rows.subarray(0, one.count * 12)); gl.drawElementsInstanced(gl.TRIANGLES, one.one.count, one.one.kind, 0, 1);
    }));
  }
  function faces(at) { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, sheets.faces); gl.uniform1i(at.uFaces, 1); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, sheets.mouths); gl.uniform1i(at.uMouths, 2); }
  let store = new Float32Array(24 * 400);
  const both = [world, hero], lens = { view: new Float32Array(16), clip: new Float32Array(16) };
  function lensOf(out, from, to, fov, aspect) {
    lookAt(lens.view, from, to, [0, 0, 1]);
    const f = 1 / Math.tan(fov * Math.PI / 360), near = 0.12, far = 420, p = new Float32Array(16);
    p[0] = f / aspect; p[5] = f; p[10] = (far + near) / (near - far); p[11] = -1; p[14] = 2 * far * near / (near - far);
    return multiply(out, p, lens.view);
  }
  function paint(focus, road) {
    // every instance as 24 numbers in one buffer
    let total = 0; both.forEach((set) => { total += set.actors.length; set.lists.forEach((list) => { total += list.count; }); });
    if (store.length < total * 24) store = new Float32Array(total * 36);
    let at = 0;
    both.forEach((set) => {
      set.lists.forEach((list) => { list.offset = at * 4; for (let i = 0; i < list.count; i++) { for (let k = 0; k < 20; k++) store[at + k] = list.data[i * 20 + k]; for (let k = 0; k < 4; k++) store[at + 20 + k] = list.more[i * 4 + k]; at += 24; } });
      set.actors.forEach((one) => { one.offset = at * 4; store.set(one.matrix, at); store.set(one.look, at + 12); store.set(one.iris, at + 16); store.set(one.more, at + 20); at += 24; });
    });
    gl.bindBuffer(gl.ARRAY_BUFFER, instances); gl.bufferData(gl.ARRAY_BUFFER, store.subarray(0, at), gl.DYNAMIC_DRAW);
    // the sun looks at the piece of street around the hero
    const s = unit(light.sun), half = focus[3] || 13, middle = [focus[0], focus[1], focus[2] || 0], step = 2 * half / shade.size;
    lookAt(view, [middle[0] + s[0] * 40, middle[1] + s[1] * 40, middle[2] + s[2] * 40], middle, [0, 1, 0]);
    view[12] = Math.round(view[12] / step) * step; view[13] = Math.round(view[13] / step) * step;
    const o = new Float32Array(16); o[0] = 1 / half; o[5] = 1 / half; o[10] = -2 / 90; o[14] = -1; o[15] = 1; multiply(sunView, o, view);
    gl.bindFramebuffer(gl.FRAMEBUFFER, shade.frame); gl.viewport(0, 0, shade.size, shade.size); gl.clear(gl.DEPTH_BUFFER_BIT); gl.disable(gl.BLEND); gl.depthMask(true); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.6, 2.5);
    passes(programs.dark, programs.darkBones, sunView, true, eye, both);
    gl.disable(gl.POLYGON_OFFSET_FILL); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height); gl.clear(gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
    passes(programs.paint, programs.bones, clip, false, eye, both);
    // street
    const g = programs.ground; gl.useProgram(g.made); gl.uniformMatrix4fv(g.at.uClip, false, clip); gl.uniformMatrix4fv(g.at.uSunClip, false, sunView); lights(g.at, eye);
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, cobble); gl.uniform1i(g.at.uCobble, 3); gl.uniform3fv(g.at.uRoad, light.road); gl.uniform3fv(g.at.uSide, light.side); gl.uniform4f(g.at.uRoadSize, road.half, road.walk, road.carpet || 0, 0); gl.uniform4f(g.at.uPlaza, road.plaza ? road.plaza[0] : 1e6, road.plaza ? road.plaza[1] : 1e6, 0, 0);
    gl.uniform4f(g.at.uSpot, 0, eye[1] + 120, 90, 160); gl.bindVertexArray(ground); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    // sky behind everything
    const f = unit(sub(look, eye)), r = unit(cross(f, [0, 0, 1])), u = cross(r, f), k = programs.sky; gl.useProgram(k.made); gl.depthFunc(gl.LEQUAL);
    gl.uniform3fv(k.at.uTop, light.top); gl.uniform3fv(k.at.uLow, light.low); gl.uniform3fv(k.at.uFogC, light.fogC); gl.uniform3fv(k.at.uSunC, light.sunC); gl.uniform3fv(k.at.uSun, unit(light.sunSeen || light.sun)); gl.uniform1f(k.at.uStars, light.stars);
    gl.uniform4f(k.at.uLens, wide / high / focal, 1 / focal, 0, 0); gl.uniform3fv(k.at.uRight, r); gl.uniform3fv(k.at.uUp, u); gl.uniform3fv(k.at.uAhead, f); gl.bindVertexArray(quad); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.depthFunc(gl.LESS);
    // dust, hearts, confetti
    if (puffs.length) {
      const p = programs.puff; gl.useProgram(p.made); gl.uniformMatrix4fv(p.at.uClip, false, clip); gl.uniform3fv(p.at.uRight, r); gl.uniform3fv(p.at.uUp, u);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.disable(gl.CULL_FACE); gl.bindVertexArray(puffBuffer.vao); gl.bindBuffer(gl.ARRAY_BUFFER, puffBuffer.data); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(puffs), gl.DYNAMIC_DRAW);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, puffs.length / 12); gl.depthMask(true); gl.disable(gl.BLEND); gl.enable(gl.CULL_FACE);
    }
    ["signs", "pops"].forEach((name) => {
      const list = words[name]; if (!list.length) return;
      const w = programs.word; gl.useProgram(w.made); gl.uniformMatrix4fv(w.at.uClip, false, clip); gl.uniform3fv(w.at.uEye, eye); gl.uniform4f(w.at.uFog, light.fog, light.fogFrom, light.fogMost, 0); gl.uniform3fv(w.at.uFogC, light.fogC);
      gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, sheets[name]); gl.uniform1i(w.at.uSheet, 4);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.disable(gl.CULL_FACE); gl.bindVertexArray(wordBuffer.vao); gl.bindBuffer(gl.ARRAY_BUFFER, wordBuffer.data); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(list), gl.DYNAMIC_DRAW);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, list.length / 16); gl.depthMask(true); gl.disable(gl.BLEND); gl.enable(gl.CULL_FACE); list.length = 0;
    });
    if (inset) {
      const i = inset, x = Math.round(i.x * ratio), w = Math.round(i.wide * ratio), h = Math.round(i.high * ratio), y = canvas.height - Math.round(i.y * ratio) - h, c = programs.card;
      gl.viewport(x, y, w, h); gl.enable(gl.SCISSOR_TEST); gl.scissor(x, y, w, h); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.STENCIL_TEST); gl.stencilFunc(gl.ALWAYS, 1, 255); gl.stencilOp(gl.KEEP, gl.KEEP, gl.REPLACE);
      gl.useProgram(c.made); gl.uniform4f(c.at.uCard, i.wide / 2, i.high / 2, i.round, 0); gl.uniform3fv(c.at.uA, i.a); gl.uniform3fv(c.at.uB, i.b); gl.bindVertexArray(quad); gl.disable(gl.DEPTH_TEST); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.enable(gl.DEPTH_TEST);
      gl.stencilFunc(gl.EQUAL, 1, 255); gl.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP);
      const kept = { fog: light.fog, sun: light.sun, sunC: light.sunC, sky: light.sky, ground: light.ground, bare: 0 }, d = unit(sub(i.from, i.to));
      Object.assign(light, { fog: 0, bare: 1, sun: [d[0] - 0.45, d[1], Math.abs(d[2]) + 0.75], sunC: [1.30, 1.14, 0.96], sky: [0.50, 0.56, 0.86], ground: [0.50, 0.38, 0.44] }); passes(programs.paint, programs.bones, lensOf(lens.clip, i.from, i.to, i.fov, i.wide / i.high), false, i.from, [hero]); Object.assign(light, kept);
      gl.disable(gl.STENCIL_TEST); gl.disable(gl.SCISSOR_TEST); gl.viewport(0, 0, canvas.width, canvas.height); inset = null;
    }
    gl.bindVertexArray(null); both.forEach((set) => { set.lists.clear(); set.actors.length = 0; }); puffs.length = 0;
  }

  NILO.gl = { start, resize, lighter, light, place, times, spotOf, add, pose, bone, actor, puff, ofHero, board, print, portrait, SHEET, camera, project, paint, unit, sub, cross, dot, eye, look, size: () => ({ wide, high, ratio }), facts: (name) => NILO.pack.meshes[name], shapes };
})();
