// Animated avatar frames and banner effects. Every finish is drawn around the
// avatar photo and stays composed: thin lines, muted metal and light, slow
// movement — nothing bouncy. Three families:
//
//   SVG (aurora, orbit, comet)   hand-drawn rings with gradient light that
//                                rotates or breathes; GPU-cheap, used everywhere.
//   WebGL (fire, frost, prism,   fragment-shader light in the shared FX engine
//          nebula)               (fx-engine.js) on a tiny canvas.
//   Canvas (stardust)            a fine particle orbit, gold and indigo dust.
//
// Banner effects (aurora, embers) also run through the FX engine so a profile
// card carries real light instead of a CSS trick.
//
// The canvas effects lazily start only while their element is on screen, pause
// off-screen, stop when the element is removed, and never run with reduced
// motion (the SVG placeholder ring remains as a still finish).
import { getPreferences } from "./preferences.js";
import { createFXScene, FRAME_EFFECTS, BANNER_EFFECTS } from "./fx-engine.js";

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
  ["fire", "Cartoony fire"],
  ["frost", "Frost crystal"],
  ["prism", "Prism sweep"],
];

// Frames whose finish is painted on a canvas. Everything else is pure CSS/SVG.
const CANVAS_FRAMES = new Set([
  "nebula",
  "stardust",
  "fire",
  "frost",
  "prism",
]);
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
// canvas effect paints over when it is running.
function haloSVG(colors = ["#e8c39a", "#b79cff", "#8fb8ff"]) {
  const id = nextId();
  return `<svg class="fx-svg" viewBox="0 0 100 100" aria-hidden="true" focusable="no"><defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${colors[0]}"/><stop offset="0.5" stop-color="${colors[1]}"/><stop offset="1" stop-color="${colors[2]}"/></linearGradient></defs><circle class="fx-soft" cx="50" cy="50" r="46.5" fill="none" stroke="url(#${id})" stroke-width="6" opacity="0.16"/><g class="fx-spin fx-spin-slow"><circle cx="50" cy="50" r="46.5" fill="none" stroke="url(#${id})" stroke-width="2.2" stroke-linecap="round" stroke-dasharray="150 142"/></g></svg>`;
}

const STILL_COLORS = {
  fire: ["#ffe6a8", "#ff8a3d", "#c8410f"],
  frost: ["#eaf7ff", "#9ed3ff", "#4f7fe0"],
  prism: ["#ffd1e8", "#c9b8ff", "#8fe8d0"],
};

/** Inner markup for a frame; empty for the finishes drawn purely in CSS. */
export function avatarFrameHTML(frame) {
  const engine = FRAME_EFFECTS[frame];
  const canvas = CANVAS_FRAMES.has(frame);
  if (!motionOK()) {
    if (frame === "aurora") return auroraSVG(false);
    if (canvas) return haloSVG(STILL_COLORS[frame] || undefined);
    return "";
  }
  if (frame === "aurora") return auroraSVG(true);
  if (frame === "orbit") return orbitSVG();
  if (frame === "comet") return cometSVG();
  if (canvas) return haloSVG(STILL_COLORS[frame] || undefined);
  return "";
}

/**
 * A still, lightweight swatch for the finish picker. No canvas, no observer
 * and no data attributes, so fourteen options cost nothing to show.
 */
export function frameSwatchHTML(frame) {
  if (frame === "aurora") return auroraSVG(false);
  if (frame === "orbit") return orbitSVG();
  if (frame === "comet") return cometSVG();
  if (CANVAS_FRAMES.has(frame))
    return haloSVG(STILL_COLORS[frame] || undefined);
  return `<span class="swatch-core swatch-${frame}" aria-hidden="true"></span>`;
}

/* ---------- Canvas effects (WebGL engine, stardust particles) ---------- */

const running = new Set(); // active stardust runners
const MAX_CANVAS_FX = 14;
const MAX_BANNER_FX = 6;
let observer = null;
let bannerObserver = null;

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
    destroy() {
      this.stop();
    },
  };
  return runner;
}

function attachCanvasFX(element, frame) {
  if (element.dataset.afxReady) return true;
  // Reduced motion keeps the still halo SVG and never starts a GPU scene.
  if (!motionOK()) return false;
  element.dataset.afxReady = "1";
  const canvas = document.createElement("canvas");
  canvas.className = "fx-canvas";
  canvas.setAttribute("aria-hidden", "true");
  element.appendChild(canvas);
  const effect = FRAME_EFFECTS[frame];
  let runner = effect ? createFXScene(canvas, effect) : null;
  if (!effect) runner = stardustRunner(element, canvas);
  if (!runner) {
    // No WebGL or a failed shader: keep the still ring, drop the canvas.
    canvas.remove();
    delete element.dataset.afxReady;
    return false;
  }
  element.__afxRunner = runner;
  observer.observe(element);
  return true;
}

function attachBannerFX(element, effectId) {
  if (element.dataset.bannerFxReady) return;
  const effect = BANNER_EFFECTS[effectId];
  if (!effect || !motionOK()) return;
  element.dataset.bannerFxReady = "1";
  const canvas = document.createElement("canvas");
  canvas.className = "banner-fx";
  canvas.setAttribute("aria-hidden", "true");
  element.appendChild(canvas);
  const runner = createFXScene(canvas, effect);
  if (!runner) {
    canvas.remove();
    delete element.dataset.bannerFxReady;
    return;
  }
  element.__bannerRunner = runner;
  bannerObserver.observe(element);
}

function scan(root) {
  // Count live canvases rather than every registration, so profiles that are
  // re-rendered or closed free their GPU budget again.
  let canvasCount = document.querySelectorAll(".fx-canvas").length;
  for (const element of root.querySelectorAll("[data-avatar-fx]")) {
    const frame = element.dataset.avatarFx;
    if (!CANVAS_FRAMES.has(frame)) continue;
    if (canvasCount >= MAX_CANVAS_FX) break; // keep the GPU budget sane
    if (attachCanvasFX(element, frame)) canvasCount++;
  }
  let bannerCount = document.querySelectorAll(".banner-fx").length;
  for (const element of root.querySelectorAll("[data-banner-fx]")) {
    if (bannerCount >= MAX_BANNER_FX) break;
    if (element.dataset.bannerFxReady) continue;
    attachBannerFX(element, element.dataset.bannerFx);
    if (element.dataset.bannerFxReady) bannerCount++;
  }
}

function watch() {
  if (!observer)
    observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const runner = entry.target.__afxRunner;
          if (!runner) continue;
          if (entry.isIntersecting && motionOK()) runner.start();
          else runner.stop();
        }
      },
      { rootMargin: "80px" },
    );
  if (!bannerObserver)
    bannerObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const runner = entry.target.__bannerRunner;
          if (!runner) continue;
          if (entry.isIntersecting && motionOK()) runner.start();
          else runner.stop();
        }
      },
      { rootMargin: "80px" },
    );
}

/**
 * Watch the document for framed avatars and banner effects. Canvas frames
 * start when they scroll into view and pause when they leave; SVG frames are
 * pure markup and CSS.
 */
export function initAvatarFX(root = document) {
  watch();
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
