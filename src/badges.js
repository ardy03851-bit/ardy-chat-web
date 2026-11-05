// Role badges: assigned from the Firebase console (or Admin SDK) only.
//
//   ardyRoles/{uid}      { badges: ["owner", "developer", ...] }
//   ardyBadges/{badgeId} { label, description?, image?, color?, order? }   (optional, for custom badges)
//
// Built-in badges ship with the app; a custom ardyBadges doc with the same id overrides them.
import { collection, onSnapshot, query, limit } from "firebase/firestore";
import { db } from "./firebase.js";
import { esc, safeURL } from "./utils.js";

const asset = (name) => `${import.meta.env.BASE_URL}badges/${name}.webp`;

export const BUILT_IN_BADGES = {
  owner: {
    label: "Owner",
    description: "Founder of Ardy",
    image: asset("owner"),
    color: "#e8a17e",
    order: 0,
  },
  developer: {
    label: "Developer",
    description: "Builds Ardy",
    image: asset("developer"),
    color: "#4fb3c8",
    order: 10,
  },
  moderator: {
    label: "Moderator",
    description: "Keeps the conversation kind",
    image: asset("moderator"),
    color: "#9b7bf0",
    order: 20,
  },
  supporter: {
    label: "Supporter",
    description: "Helps keep the lights on",
    image: asset("supporter"),
    color: "#f07c9a",
    order: 30,
  },
  early: {
    label: "Early member",
    description: "Here from the very beginning",
    image: asset("early"),
    color: "#f2b04a",
    order: 40,
  },
};

const roles = new Map(); // uid -> [badgeId]
const custom = new Map(); // badgeId -> definition
const listeners = new Set();
let unsubs = [];

const notify = () => listeners.forEach((fn) => fn());
export const onBadges = (fn) => (listeners.add(fn), () => listeners.delete(fn));

export function badgeDefinition(id) {
  const base = BUILT_IN_BADGES[id] || {};
  const extra = custom.get(id) || {};
  const def = { ...base, ...extra };
  if (!def.label) return null;
  def.id = id;
  def.order = Number.isFinite(def.order) ? def.order : 100;
  const color = String(def.color || "");
  def.color = /^#[0-9a-f]{6}$/i.test(color) ? color : "#e8a17e";
  const img = String(def.image || "");
  def.image =
    img.startsWith(import.meta.env.BASE_URL) || /^badges\//.test(img)
      ? img.startsWith("badges/")
        ? import.meta.env.BASE_URL + img
        : img
      : safeURL(img) || "";
  return def;
}

export function badgesFor(uid) {
  return (roles.get(uid) || [])
    .map(badgeDefinition)
    .filter(Boolean)
    .sort((a, b) => a.order - b.order);
}

export const isOwner = (uid) => (roles.get(uid) || []).includes("owner");

function badgeArt(b, size) {
  return b.image
    ? `<img src="${esc(b.image)}" alt="" width="${size}" height="${size}" decoding="async" draggable="false">`
    : `<span class="role-badge-letter">${esc((b.emoji || b.label).slice(0, 2))}</span>`;
}

// Small icon row shown beside a name.
export function badgeIconsHTML(uid, { max = 3 } = {}) {
  const list = badgesFor(uid);
  if (!list.length) return "";
  return `<span class="role-badges">${list
    .slice(0, max)
    .map(
      (b) =>
        `<span class="role-badge role-${esc(b.id)}${b.id === "owner" ? " is-owner" : ""}" style="--badge-color:${b.color};--badge-image:url('${esc(b.image)}')" title="${esc(b.label)}${b.description ? " · " + esc(b.description) : ""}" role="img" aria-label="${esc(b.label)}">${badgeArt(b, 20)}</span>`,
    )
    .join("")}</span>`;
}

// Labelled chips for profile cards.
export function badgeChipsHTML(uid) {
  const list = badgesFor(uid);
  if (!list.length) return "";
  return `<div class="role-chips">${list
    .map(
      (b) =>
        `<span class="role-chip role-${esc(b.id)}${b.id === "owner" ? " is-owner" : ""}" style="--badge-color:${b.color};--badge-image:url('${esc(b.image)}')" title="${esc(b.description || b.label)}"><span class="role-badge${b.id === "owner" ? " is-owner" : ""}">${badgeArt(b, 22)}</span>${esc(b.label)}</span>`,
    )
    .join("")}</div>`;
}

export function watchBadges() {
  stopBadges();
  unsubs.push(
    onSnapshot(
      query(collection(db, "ardyRoles"), limit(500)),
      (snap) => {
        roles.clear();
        for (const d of snap.docs) {
          const list = d.data().badges ?? d.data().tags;
          if (Array.isArray(list))
            roles.set(
              d.id,
              list
                .filter((x) => typeof x === "string")
                .map((x) => x.trim().toLowerCase()),
            );
        }
        notify();
      },
      () => {},
    ),
    onSnapshot(
      query(collection(db, "ardyBadges"), limit(100)),
      (snap) => {
        custom.clear();
        for (const d of snap.docs) custom.set(d.id.toLowerCase(), d.data());
        notify();
      },
      () => {},
    ),
  );
}
export function stopBadges() {
  unsubs.forEach((fn) => fn());
  unsubs = [];
}
export const isStaff = (uid) =>
  (roles.get(uid) || []).some((b) =>
    ["owner", "moderator", "developer"].includes(b),
  );
