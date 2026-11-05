// Animated avatar frames. Every finish is drawn around the avatar photo and
// stays composed: thin lines, muted metal and light, slow movement — nothing
// bouncy. Three families:
//
//   SVG (aurora, orbit, comet)  hand-drawn rings with gradient light that
//                              rotates or breathes; GPU-cheap, used everywhere.
//   WebGL (nebula)              a fragment-shader plasma ring on a tiny canvas.
//   Canvas (stardust)           a fine particle orbit, gold and indigo dust.
//
// The canvas effects lazily start only while their avatar is on screen, pause
// off-screen, stop when the element is removed, and never run with reduced
// motion (the SVG placeholder ring remains as a still finish).
import { getPreferences } from "./preferences.js";

export const AVATAR_FRAMES = [
  ["none", "Minimal"],
  ["ring", "Accent ring"],
  ["glow", "Soft glow"],
  ["copper", "Copper metal"],
  ["pulse", "Live pulse"],
  ["aurora", "Aurora ring"],
  ["orbit", "Orbit lights"],
  ["comet", "Comet trail"],
  ["nebula", "Nebula halo"],
  ["stardust", "Stardust orbit"],
];
const CANVAS_FRAMES = new Set(["nebula", "stardust"]);
const motionOK = () =>
  getPreferences().motion &&
  !matchMedia("(prefers-reduced-motion: reduce)").matches;

let sequence = 0;
const nextId = () => `afx${(sequence++).toString(36)}`;

/* ---------- Hand-drawn SVG rings ---------- */

function auroraSVG(animate) {
  const id = nextId();
  const cycle = (from, values) =>
    animate
      ? `<stop offset="${from}" stop-color="${values.split(";")[0]}"><animate attributeName="stop-color" values="${values}" dur="9s" repeatCount="indefinite"/></stop>`
      : `<stop offset="${from}" stop-color="${values.split(";")[0]}"/>`;
  return `<svg class="fx-svg" viewBox="0 0 100 100" aria-hidden="true" focusable="no"><defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1">${cycle(0, "#8fb8ff;#b79cff;#f2a7c3;#8fb8ff")}${cycle(0.5, "#b79cff;#f2a7c3;#8fd0c9;#b79cff")}${cycle(1, "#f2a7c3;#8fd0c9;#8fb8ff;#f2a7c3")}</linearGradient></defs><circle class="fx-soft" cx="50" cy="50" r="46.5" fill="none" stroke="url(#${id})" stroke-width="7" opacity="0.2"/><g class="fx-spin fx-spin-slow"><circle cx="50" cy="50" r="46.5" fill="none" stroke="url(#${id})" stroke-width="2.4" stroke-linecap="round" stroke-dasharray="88 204"/></g></svg>`;
}

function orbitSVG() {
  return `<svg class="fx-svg" viewBox="0 0 100 100" aria-hidden="true" focusable="no"><circle cx="50" cy="50" r="47" fill="none" stroke="#ffffff" stroke-opacity="0.13" stroke-width="1.1"/><g class="fx-spin fx-spin-a"><circle cx="50" cy="3" r="2.6" class="fx-dot fx-dot-gold"/></g><g class="fx-spin fx-spin-b"><circle cx="50" cy="3" r="1.8" class="fx-dot fx-dot-blue"/></g><g class="fx-spin fx-spin-c"><circle cx="50" cy="3" r="1.3" class="fx-dot fx-dot-faint"/></g></svg>`;
}

function cometSVG() {
  const id = nextId();
  return `<svg class="fx-svg" viewBox="0 0 100 100" aria-hidden="true" focusable="no"><defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f4e3d3" stop-opacity="0"/><stop offset="0.72" stop-color="#e8c39a" stop-opacity="0.85"/><stop offset="1" stop-color="#fff6ea"/></linearGradient><radialGradient id="${id}h"><stop offset="0" stop-color="#fff8ee"/><stop offset="1" stop-color="#e8c39a" stop-opacity="0"/></radialGradient></defs><circle cx="50" cy="50" r="46.5" fill="none" stroke="#ffffff" stroke-opacity="0.1" stroke-width="1.4"/><g class="fx-spin"><circle class="fx-glow-line" cx="50" cy="50" r="46.5" fill="none" stroke="url(#${id})" stroke-width="2.6" stroke-linecap="round" stroke-dasharray="96 196"/><circle cx="50" cy="3.5" r="5" fill="url(#${id}h)"/></g></svg>`;
}

// A still, elegant ring used on its own for reduced motion and as the layer a
// canvas effect (nebula, stardust) paints over when it is running.
function haloSVG() {
  const id = nextId();
  return `<svg class="fx-svg" viewBox="0 0 100 100" aria-hidden="true" focusable="no"><defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e8c39a"/><stop offset="0.5" stop-color="#b79cff"/><stop offset="1" stop-color="#8fb8ff"/></linearGradient></defs><circle class="fx-soft" cx="50" cy="50" r="46.5" fill="none" stroke="url(#${id})" stroke-width="6" opacity="0.16"/><g class="fx-spin fx-spin-slow"><circle cx="50" cy="50" r="46.5" fill="none" stroke="url(#${id})" stroke-width="2.2" stroke-linecap="round" stroke-dasharray="150 142"/></g></svg>`;
}

/** Inner markup for a frame; empty for the finishes drawn purely in CSS. */
export function avatarFrameHTML(frame) {
  if (!motionOK()) {
    if (frame === "aurora") return auroraSVG(false);
    if (frame === "nebula" || frame === "stardust") return haloSVG();
  }
  if (frame === "aurora") return auroraSVG(true);
  if (frame === "orbit") return orbitSVG();
  if (frame === "comet") return cometSVG();
  if (frame === "nebula" || frame === "stardust") return haloSVG();
  return "";
}

/* ---------- Canvas effects (WebGL nebula, stardust particles) ---------- */

const running = new Set(); // active canvas runners, capped for GPU budgets
const MAX_CANVAS_FX = 14;
let observer = null;

function sizeCanvas(canvas, element) {
  const box = element.getBoundingClientRect();
  const size = Math.max(24, Math.round(Math.max(box.width, box.height) * 1.32));
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const px = Math.round(size * dpr);
  if (canvas.width !== px) {
    canvas.width = px;
    canvas.height = px;
  }
  return { size, dpr };
}

function webglRunner(element, canvas) {
  let gl = null,
    program = null,
    uniform = null,
    raf = 0,
    runningHere = false;
  const start = () => {
    if (runningHere || !motionOK()) return;
    if (!gl) {
      gl = canvas.getContext("webgl", { alpha: true, antialias: true });
      if (!gl) return;
      const vs = gl.createShader(gl.VERTEX_SHADER);
      gl.shaderSource(
        vs,
        "attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}",
      );
      gl.compileShader(vs);
      const fs = gl.createShader(gl.FRAGMENT_SHADER);
      gl.shaderSource(
        fs,
        [
          "precision mediump float;",
          "uniform vec2 uSize;",
          "uniform float uTime;",
          "void main(){",
          "vec2 q=(gl_FragCoord.xy-uSize*0.5)/uSize.y;",
          "float d=length(q);",
          "float ring=smoothstep(0.40,0.47,d)-smoothstep(0.47,0.56,d);",
          "float a=atan(q.y,q.x);",
          "float wave=sin(a*3.0+uTime*0.6)+0.6*sin(a*7.0-uTime*1.1)+0.35*sin(a*13.0+uTime*1.9);",
          "float band=0.5+0.5*sin(wave*1.6+uTime*0.5);",
          "vec3 copper=vec3(0.88,0.66,0.48);",
          "vec3 indigo=vec3(0.56,0.62,0.96);",
          "vec3 col=mix(copper,indigo,0.5+0.5*sin(a*2.0+uTime*0.25+wave*0.4));",
          "float alpha=ring*(0.28+0.72*band);",
          "gl_FragColor=vec4(col*alpha,alpha);",
          "}",
        ].join("\n"),
      );
      gl.compileShader(fs);
      program = gl.createProgram();
      gl.attachShader(program, vs);
      gl.attachShader(program, fs);
      gl.linkProgram(program);
      gl.useProgram(program);
      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(
        gl.ARRAY_BUFFER,
        new Float32Array([-1, -1, 3, -1, -1, 3]),
        gl.STATIC_DRAW,
      );
      const attribute = gl.getAttribLocation(program, "p");
      gl.enableVertexAttribArray(attribute);
      gl.vertexAttribPointer(attribute, 2, gl.FLOAT, false, 0, 0);
      uniform = {
        size: gl.getUniformLocation(program, "uSize"),
        time: gl.getUniformLocation(program, "uTime"),
      };
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    }
    runningHere = true;
    running.add(runner);
    const frame = (t) => {
      raf = 0;
      if (!element.isConnected) return runner.stop();
      if (!document.hidden) {
        sizeCanvas(canvas, element);
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.uniform2f(uniform.size, canvas.width, canvas.height);
        gl.uniform1f(uniform.time, t / 1000);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
  };
  const runner = {
    start,
    stop() {
      if (!runningHere) return;
      runningHere = false;
      running.delete(runner);
      cancelAnimationFrame(raf);
      raf = 0;
    },
  };
  return runner;
}

function stardustRunner(element, canvas) {
  const ctx = canvas.getContext("2d");
  const palette = [
    "255,244,230",
    "232,195,154",
    "232,195,154",
    "183,196,255",
    "244,241,236",
  ];
  const dust = Array.from({ length: 26 }, () => ({
    angle: Math.random() * Math.PI * 2,
    speed: 0.0011 + Math.random() * 0.0018, // radians per ms, one direction
    orbit: 0.435 + Math.random() * 0.085, // fraction of the half-size
    breathe: 0.008 + Math.random() * 0.012,
    phase: Math.random() * Math.PI * 2,
    size: 0.55 + Math.random() * 1.05,
    twinkle: 0.35 + Math.random() * 0.9,
    color: palette[Math.floor(Math.random() * palette.length)],
  }));
  let raf = 0,
    runningHere = false;
  const runner = {
    start() {
      if (runningHere || !motionOK()) return;
      runningHere = true;
      running.add(runner);
      const frame = (t) => {
        raf = 0;
        if (!element.isConnected) return runner.stop();
        if (!document.hidden) {
          const { dpr } = sizeCanvas(canvas, element);
          const half = canvas.width / dpr / 2;
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          ctx.globalCompositeOperation = "lighter";
          const time = t / 1000;
          for (const p of dust) {
            const orbit =
              (p.orbit + p.breathe * Math.sin(time * 0.7 + p.phase)) * half;
            const x = half + Math.cos(p.angle + time * p.speed * 60) * orbit;
            const y = half + Math.sin(p.angle + time * p.speed * 60) * orbit;
            const alpha =
              0.18 + 0.5 * (0.5 + 0.5 * Math.sin(time * p.twinkle + p.phase));
            ctx.beginPath();
            ctx.fillStyle = `rgba(${p.color},${alpha})`;
            ctx.arc(x, y, p.size, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        raf = requestAnimationFrame(frame);
      };
      raf = requestAnimationFrame(frame);
    },
    stop() {
      if (!runningHere) return;
      runningHere = false;
      running.delete(runner);
      cancelAnimationFrame(raf);
      raf = 0;
    },
  };
  return runner;
}

function attachCanvasFX(element, frame) {
  if (element.dataset.afxReady) return;
  element.dataset.afxReady = "1";
  const canvas = document.createElement("canvas");
  canvas.className = "fx-canvas";
  canvas.setAttribute("aria-hidden", "true");
  element.appendChild(canvas);
  const runner =
    frame === "nebula"
      ? webglRunner(element, canvas)
      : stardustRunner(element, canvas);
  element.__afxRunner = runner;
  observer.observe(element);
}

function scan(root) {
  for (const element of root.querySelectorAll("[data-avatar-fx]")) {
    const frame = element.dataset.avatarFx;
    if (!CANVAS_FRAMES.has(frame)) continue;
    if (running.size >= MAX_CANVAS_FX) return; // keep the GPU budget sane
    attachCanvasFX(element, frame);
  }
}

/**
 * Watch the document for framed avatars. Canvas frames start when they scroll
 * into view and pause when they leave; SVG frames are pure markup and CSS.
 */
export function initAvatarFX(root = document) {
  if (!observer)
    observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const runner = entry.target.__afxRunner;
          if (!runner) continue;
          if (entry.isIntersecting) runner.start();
          else runner.stop();
        }
      },
      { rootMargin: "80px" },
    );
  scan(root);
  if (root === document && !initAvatarFX.watching) {
    initAvatarFX.watching = true;
    let queued = false;
    new MutationObserver(() => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => {
        queued = false;
        scan(document);
      });
    }).observe(document.body, { childList: true, subtree: true });
  }
}
