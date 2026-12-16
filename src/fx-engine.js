// Ardy FX engine — the WebGL renderer behind animated avatar finishes and
// profile banner effects.
//
// Design goals:
//  * one small, well-tested core instead of one-off canvas experiments;
//  * shader programs compiled once per context and cached;
//  * drawn only while visible, capped frame rate, no work while the tab is
//    hidden, clean teardown when an element leaves the document;
//  * context-loss recovery and a graceful `null` when WebGL is unavailable so
//    callers can keep their static SVG finish;
//  * reduced motion is respected outside the engine (nothing is ever started).
//
// Every effect is a fragment shader over a full-screen triangle. Ring effects
// size themselves from the shorter canvas edge so they stay circular; full
// effects paint edge to edge for banners.

const VERTEX = `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`;

// Shared helpers: hashes, value noise, fbm, rotation and a ring mask.
const COMMON = `
precision highp float;
uniform vec2 uRes;
uniform float uTime;
uniform float uSeed;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7)) + uSeed) * 43758.5453123);
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 5; i++) {
    v += a * noise(p);
    p = rot * p * 2.02;
    a *= 0.5;
  }
  return v;
}
mat2 spin(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
// Polar coordinates around the canvas centre. r is 0 at the centre and 1 at
// the shorter edge, so a ring at 0.8 sits just outside the avatar photo.
vec2 polar(vec2 p) {
  float r = length(p) * 2.0;
  float a = atan(p.y, p.x);
  return vec2(r, a);
}
`;

const EFFECTS = {
  /* ---------- Liquid aurora plasma ring (upgraded "Nebula halo") ---------- */
  plasma: `
void main() {
  vec2 p = (gl_FragCoord.xy - uRes * 0.5) / uRes.y;
  vec2 pr = polar(p);
  float r = pr.x, a = pr.y;
  float t = uTime * 0.18;

  float swirl = fbm(vec2(a * 1.7 + t, r * 2.6 - t * 0.7));
  float ribbon = 0.5 + 0.5 * sin(a * 3.0 + swirl * 5.0 + t * 2.4);
  float ribbon2 = 0.5 + 0.5 * sin(a * 5.0 - swirl * 4.0 - t * 1.6);

  vec3 copper = vec3(0.93, 0.68, 0.47);
  vec3 peach  = vec3(1.00, 0.86, 0.72);
  vec3 indigo = vec3(0.58, 0.62, 0.98);
  vec3 violet = vec3(0.78, 0.60, 0.95);

  vec3 col = mix(copper, indigo, smoothstep(0.05, 0.95, ribbon));
  col = mix(col, violet, ribbon2 * 0.5);
  col = mix(col, peach, pow(swirl, 2.6) * 0.42);

  float band = smoothstep(0.735, 0.80, r) * (1.0 - smoothstep(0.955, 1.06, r));
  float core = smoothstep(0.79, 0.865, r) * (1.0 - smoothstep(0.90, 0.955, r));
  float glow = smoothstep(0.62, 0.86, r) * (1.0 - smoothstep(0.98, 1.15, r));
  float alpha = band * (0.34 + 0.52 * ribbon) + core * 0.55 + glow * 0.10;
  alpha *= 0.92;
  gl_FragColor = vec4(col * alpha * 1.25, alpha);
}
`,

  /* ---------- Cartoony fire (flat bands, licking tongues, warm glow) ---------- */
  fire: `
void main() {
  vec2 p = (gl_FragCoord.xy - uRes * 0.5) / uRes.y;
  vec2 pr = polar(p);
  float r = pr.x, a = pr.y;
  float t = uTime;

  // A continuous flame band whose outer edge licks upward like drawn fire.
  float n1 = fbm(vec2(a * 2.4 + uSeed, r * 2.4 - t * 0.7));
  float n2 = fbm(vec2(a * 5.0 - uSeed, r * 4.0 - t * 1.4) + n1);
  // Irregular, pointed tongues: ridged noise gives uneven flame heights.
  float ridge = fbm(vec2(a * 3.2 + n1 * 0.6 + t * 0.12, 4.7));
  float ridge2 = fbm(vec2(a * 7.4 - n2 * 0.5 - t * 0.2, 9.1));
  float tongues = pow(clamp(ridge * 1.35 - 0.18, 0.0, 1.0), 1.6);
  float licking = pow(0.5 + 0.5 * sin(a * 5.0 + n1 * 4.0 - t * 1.7), 2.0);
  float tip = 0.855 + 0.115 * tongues + 0.05 * ridge2 * licking + 0.02 * licking;
  float inner = 0.752;
  float band = smoothstep(inner, inner + 0.014, r) * (1.0 - smoothstep(tip - 0.014, tip, r));
  float heat = clamp((tip - r) / max(tip - inner, 0.001), 0.0, 1.0);
  // Posterize into four flat cel colours: hot core, gold, orange, ember tip.
  float cel = floor(heat * 4.0 + 0.35) / 4.0;
  vec3 col = vec3(0.76, 0.20, 0.05);
  col = mix(col, vec3(0.98, 0.46, 0.10), step(0.25, cel));
  col = mix(col, vec3(1.00, 0.74, 0.25), step(0.50, cel));
  col = mix(col, vec3(1.00, 0.94, 0.76), step(0.85, cel));

  float alpha = band * 0.95;
  float glow = smoothstep(0.60, 0.80, r) * (1.0 - smoothstep(0.92, 1.10, r));
  col += vec3(1.0, 0.50, 0.18) * glow * 0.14;
  alpha = max(alpha, glow * 0.14);
  gl_FragColor = vec4(col * alpha, alpha);
}
`,

  /* ---------- Frost (faceted crystal ring) ---------- */
  frost: `
void main() {
  vec2 p = (gl_FragCoord.xy - uRes * 0.5) / uRes.y;
  vec2 pr = polar(p);
  float r = pr.x, a = pr.y;
  float t = uTime * 0.3;

  // Eight long crystal facets with a slow travelling sheen.
  float facetF = a / 6.28318 * 8.0 + sin(a * 2.0 + t) * 0.12;
  float facet = floor(facetF);
  float edgeDist = abs(fract(facetF) - 0.5);
  float facetTint = hash(vec2(facet, 7.0));
  float sheen = 0.5 + 0.5 * sin(facet * 1.7 - t * 1.2 + r * 6.0);

  vec3 deep = vec3(0.30, 0.52, 0.88);
  vec3 ice = vec3(0.66, 0.87, 1.00);
  vec3 white = vec3(0.94, 0.99, 1.00);
  vec3 col = mix(deep, ice, 0.35 + 0.65 * facetTint);
  col = mix(col, white, pow(sheen, 2.0) * 0.55);

  float ring = smoothstep(0.735, 0.785, r) * (1.0 - smoothstep(0.945, 1.00, r));
  float body = ring * (0.45 + 0.55 * smoothstep(0.10, 0.42, edgeDist));
  float rim = ring * smoothstep(0.44, 0.50, edgeDist) * 0.55;
  col = mix(col, white, rim);
  float sparkle = step(0.988, hash(floor(vec2(a * 30.0, r * 30.0)) + floor(t)));
  float alpha = body * 0.80 + rim * 0.35 + sparkle * ring * 0.9;
  gl_FragColor = vec4(col * alpha, alpha);
}
`,

  /* ---------- Prism (spectral sweep around the photo) ---------- */
  prism: `
void main() {
  vec2 p = (gl_FragCoord.xy - uRes * 0.5) / uRes.y;
  vec2 pr = polar(p);
  float r = pr.x, a = pr.y;
  float t = uTime * 0.25;

  float hue = fract(a / 6.28318 + t * 0.12);
  vec3 spectrum = 0.55 + 0.45 * cos(6.28318 * (hue + vec3(0.0, 0.33, 0.67)));
  float sweep = 0.5 + 0.5 * sin(a * 2.0 - t * 2.0);
  float shimmer = fbm(vec2(a * 3.0 + t, r * 5.0 - t));

  float ring = smoothstep(0.745, 0.795, r) * (1.0 - smoothstep(0.935, 0.985, r));
  // Pull the spectrum toward warm light so it sits with the copper palette
  // instead of reading as a neon rainbow.
  vec3 col = mix(spectrum, vec3(0.96, 0.89, 0.82), 0.3);
  float alpha = ring * (0.42 + 0.42 * sweep) * (0.65 + 0.35 * shimmer);
  gl_FragColor = vec4(col * alpha * 1.18, alpha);
}
`,

  /* ---------- Aurora ribbons (profile banner) ---------- */
  aurora: `
void main() {
  vec2 p = (gl_FragCoord.xy - uRes * 0.5) / uRes.y;
  float t = uTime * 0.16;

  vec3 col = vec3(0.0);
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    float drift = fbm(vec2(p.x * 1.6 + fi * 3.1 + t, t * 0.5 + fi));
    float wave = p.y + 0.16 * sin(p.x * 4.5 + t * 2.0 + fi * 2.0) - 0.02 * fi;
    float ribbon = exp(-pow((wave - drift * 0.34 + 0.08) * 6.0, 2.0));
    vec3 tint = i == 0 ? vec3(0.42, 0.86, 0.72)
              : i == 1 ? vec3(0.48, 0.64, 1.00)
                       : vec3(0.92, 0.62, 0.90);
    col += tint * ribbon * (0.34 + 0.24 * drift);
  }
  float veil = exp(-pow((p.y + 0.18) * 2.6, 2.0)) * 0.22;
  col += vec3(0.95, 0.72, 0.56) * veil;
  float alpha = clamp(max(max(col.r, col.g), col.b) * 1.9, 0.0, 0.9);
  gl_FragColor = vec4(col, alpha);
}
`,

  /* ---------- Ember shower (profile banner, cartoony fire sparks) ---------- */
  ember: `
void main() {
  vec2 p = (gl_FragCoord.xy - uRes * 0.5) / uRes.y;
  p.x *= uRes.x / uRes.y;
  float t = uTime;

  vec3 col = vec3(0.0);
  float alpha = 0.0;
  for (int i = 0; i < 18; i++) {
    float fi = float(i);
    float speed = 0.06 + hash(vec2(fi, 1.0)) * 0.10;
    float y = fract(hash(vec2(fi, 2.0)) - t * speed);
    float x = (hash(vec2(fi, 3.0)) - 0.5) * 1.5
            + sin(t * (0.8 + hash(vec2(fi, 4.0))) + fi) * 0.06;
    float size = 0.010 + hash(vec2(fi, 5.0)) * 0.014;
    float d = length(vec2(p.x - x, p.y - (y - 0.5)));
    float core = smoothstep(size, 0.0, d);
    float halo = smoothstep(size * 3.4, 0.0, d) * 0.35;
    float fade = smoothstep(0.0, 0.15, y) * (1.0 - smoothstep(0.75, 1.0, y));
    vec3 tint = mix(vec3(0.98, 0.35, 0.08), vec3(1.0, 0.84, 0.32), hash(vec2(fi, 6.0)));
    col += tint * (core + halo) * fade;
    alpha = max(alpha, (core + halo) * fade);
  }
  float base = exp(-pow((p.y + 0.42) * 3.0, 2.0)) * 0.18;
  col += vec3(0.95, 0.48, 0.20) * base;
  alpha = clamp(alpha + base, 0.0, 0.85);
  gl_FragColor = vec4(col * 1.2, alpha);
}
`,
};

export const ENGINE_EFFECTS = Object.keys(EFFECTS);

// Frame id → engine effect. Frames not listed here keep their SVG/canvas2D
// finish. The first three are the new WebGL finishes.
export const FRAME_EFFECTS = {
  fire: "fire",
  frost: "frost",
  prism: "prism",
  nebula: "plasma",
};

// Profile banner effect id → engine effect (same stored values as before).
export const BANNER_EFFECTS = { aurora: "aurora", embers: "ember" };

const compiled = new WeakMap(); // gl → Map(effect → {program, locs})

function compile(gl, effect) {
  let cache = compiled.get(gl);
  if (!cache) {
    cache = new Map();
    compiled.set(gl, cache);
  }
  if (cache.has(effect)) return cache.get(effect);

  const source = COMMON + (EFFECTS[effect] || "");
  const make = (type, text) => {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, text.trim());
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      if (import.meta.env?.DEV)
        console.warn("Ardy FX shader failed:", gl.getShaderInfoLog(shader));
      gl.deleteShader(shader);
      return null;
    }
    return shader;
  };
  const vs = make(gl.VERTEX_SHADER, VERTEX);
  const fs = make(gl.FRAGMENT_SHADER, source);
  if (!vs || !fs) {
    vs && gl.deleteShader(vs);
    fs && gl.deleteShader(fs);
    cache.set(effect, null);
    return null;
  }
  const program = gl.createProgram();
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    cache.set(effect, null);
    return null;
  }
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 3, -1, -1, 3]),
    gl.STATIC_DRAW,
  );
  const locs = {
    pos: gl.getAttribLocation(program, "aPos"),
    res: gl.getUniformLocation(program, "uRes"),
    time: gl.getUniformLocation(program, "uTime"),
    seed: gl.getUniformLocation(program, "uSeed"),
  };
  const entry = { program, buffer, locs };
  cache.set(effect, entry);
  return entry;
}

const dprCap = () => Math.min(2, window.devicePixelRatio || 1);
const MAX_FPS = 30;

/**
 * Attach a WebGL scene to a canvas.
 * Returns null when WebGL is unavailable or the shader cannot compile, so the
 * caller can keep its static finish.
 */
export function createFXScene(canvas, effect) {
  if (!canvas || !EFFECTS[effect]) return null;
  let gl = null;
  try {
    gl =
      canvas.getContext("webgl", {
        alpha: true,
        antialias: false,
        depth: false,
        powerPreference: "low-power",
        premultipliedAlpha: true,
      }) ||
      canvas.getContext("experimental-webgl", { alpha: true, antialias: false });
  } catch {
    gl = null;
  }
  if (!gl) return null;

  const scene = compile(gl, effect);
  if (!scene) return null;

  const seed = Math.random() * 100;
  let raf = 0;
  let last = 0;
  let startedAt = 0;
  let active = false;
  let destroyed = false;

  const resize = () => {
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(1, Math.round((rect.width || 64) * dprCap()));
    const height = Math.max(1, Math.round((rect.height || 64) * dprCap()));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    return width && height;
  };

  const draw = (now) => {
    raf = 0;
    if (!active || destroyed) return;
    if (!canvas.isConnected) return stop();
    if (document.hidden) return (raf = requestAnimationFrame(draw));
    const step = 1000 / MAX_FPS;
    if (now - last >= step - 1) {
      last = now;
      const width = canvas.width;
      const height = canvas.height;
      gl.viewport(0, 0, width, height);
      gl.useProgram(scene.program);
      gl.bindBuffer(gl.ARRAY_BUFFER, scene.buffer);
      gl.enableVertexAttribArray(scene.locs.pos);
      gl.vertexAttribPointer(scene.locs.pos, 2, gl.FLOAT, false, 0, 0);
      gl.uniform2f(scene.locs.res, width, height);
      gl.uniform1f(scene.locs.time, (now - startedAt) / 1000);
      gl.uniform1f(scene.locs.seed, seed);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    raf = requestAnimationFrame(draw);
  };

  const start = () => {
    if (active || destroyed) return;
    active = true;
    resize();
    startedAt = performance.now();
    last = 0;
    raf = requestAnimationFrame(draw);
  };
  const stop = () => {
    active = false;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  };
  const destroy = () => {
    stop();
    destroyed = true;
  };
  const lost = (event) => {
    event.preventDefault();
    stop();
  };
  const restored = () => {
    compiled.delete(gl);
  };
  canvas.addEventListener("webglcontextlost", lost, false);
  canvas.addEventListener("webglcontextrestored", restored, false);
  new ResizeObserver(resize).observe(canvas);

  return { start, stop, destroy, resize };
}
