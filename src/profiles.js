import { doc, getDoc, getDocFromServer } from "firebase/firestore";
import { auth, db, write, cacheGet, cacheSet } from "./firebase.js";
import { uploadMedia } from "./media.js";
import { badgeIconsHTML, badgeChipsHTML, isOwner } from "./badges.js";
import {
  esc,
  safeURL,
  initials,
  normalizeProfile,
  BANNERS,
  ACCENTS,
  AVAILABILITY,
  profileChecklist,
} from "./utils.js";
import { getPreferences, setPreferences } from "./preferences.js";
import {
  AVATAR_FRAMES,
  avatarFrameHTML,
  frameSwatchHTML,
} from "./avatar-effects.js";
import { BANNER_EFFECTS } from "./fx-engine.js";

let hooks,
  draft,
  draftKey,
  activeTab = "identity",
  saving = false;
let imageURLs = [];
const $ = (selector) => document.querySelector(selector);
const choices = (field, values, selected) =>
  `<div class="option-row">${values.map(([value, label]) => `<button type="button" class="option-button ${value === selected ? "selected" : ""}" data-studio-action="choose" data-field="${field}" data-value="${value}" aria-pressed="${value === selected}">${label}</button>`).join("")}</div>`;

export function profileCardHTML(
  raw,
  { preview = false, compact = false, footer = "" } = {},
) {
  const p = normalizeProfile(raw);
  const who =
    raw?.uid || raw?.id || (preview ? auth.currentUser?.uid : "") || "";
  let localTime = "";
  if (p.timeZone)
    try {
      localTime = new Date().toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
        timeZone: p.timeZone,
      });
    } catch {}
  const embers =
    p.effect === "embers"
      ? `<span class="profile-embers" aria-hidden="true">${"<i></i>".repeat(9)}</span>`
      : "";
  const frame = p.frame !== "none" ? p.frame : "";
  const bannerFx = BANNER_EFFECTS[p.effect] ? ` data-banner-fx="${p.effect}"` : "";
  const avatarInner = p.photoURL
    ? `<img src="${esc(p.photoURL)}" alt="" referrerpolicy="no-referrer">`
    : esc(initials(p.name));
  return `<article class="profile-card ${compact ? "profile-card-small" : ""}${isOwner(who) ? " is-owner-card" : ""} frame-${p.frame} effect-${p.effect} card-${p.cardStyle}" style="--profile-accent:${p.accent}" data-banner="${p.banner}">
    <div class="profile-banner"${bannerFx}>${p.bannerURL ? `<img src="${esc(p.bannerURL)}" alt="Profile banner" loading="lazy">` : '<span class="banner-light" aria-hidden="true"></span>'}${embers}${preview ? '<span class="draft-badge">Profile preview</span>' : ""}</div>
    ${p.badge ? `<span class="profile-badge">${esc(p.badge)}</span>` : ""}
    <div class="profile-card-content"><div class="profile-avatar-row"><span class="profile-avatar shape-${p.avatarShape}${frame ? ` avatar-fx fx-${frame} fx-hero` : ""}"${frame ? ` data-avatar-fx="${frame}"` : ""}>${avatarInner}${frame ? avatarFrameHTML(frame) : ""}</span><span class="profile-status-label"><span class="availability-dot ${p.availability}"></span>${esc(AVAILABILITY[p.availability])}</span></div>
    <div class="profile-identity"><h3 class="name-${p.nameStyle}"><span>${esc(p.name)}</span>${badgeIconsHTML(who)}</h3>${p.pronouns ? `<span class="profile-pronouns">${esc(p.pronouns)}</span>` : ""}</div>
    ${compact ? "" : badgeChipsHTML(who)}
    ${p.status ? `<p class="profile-status"><i data-lucide="message-circle"></i>${esc(p.status)}</p>` : ""}
    ${p.nowPlaying ? `<p class="profile-now-playing"><span class="eq" aria-hidden="true"><i></i><i></i><i></i></span><span><small>Now playing</small>${esc(p.nowPlaying)}</span></p>` : ""}
    <p class="profile-bio ${p.bio ? "" : "empty-bio"}">${esc(p.bio || (preview ? "A few words can be the start of a good conversation." : "Some things are better discovered in conversation."))}</p>
    ${p.interests.length ? `<div class="profile-interests">${p.interests.map((interest) => `<span>${esc(interest)}</span>`).join("")}</div>` : ""}
    ${p.location || p.website || localTime ? `<div class="profile-links">${p.location ? `<span><i data-lucide="map-pin"></i>${esc(p.location)}</span>` : ""}${localTime ? `<span><i data-lucide="clock"></i>${esc(localTime)} local time</span>` : ""}${p.website ? `<a href="${esc(p.website)}" target="_blank" rel="noopener noreferrer"><i data-lucide="link"></i>${esc(new URL(p.website).hostname)}<i data-lucide="arrow-up-right"></i></a>` : ""}</div>` : ""}
    ${footer ? `<div class="profile-card-footer">${footer}</div>` : ""}</div></article>`;
}

function releaseImages() {
  for (const url of imageURLs) URL.revokeObjectURL(url);
  imageURLs = [];
}
function materializeDraft() {
  releaseImages();
  if (!draft) return;
  for (const kind of ["avatar", "banner"]) {
    const file = draft[`${kind}File`];
    if (file instanceof Blob) {
      const url = URL.createObjectURL(file);
      imageURLs.push(url);
      draft.values[kind === "avatar" ? "photoURL" : "bannerURL"] = url;
    }
  }
}
export async function loadProfileDraft() {
  const key = hooks.getUser()?.uid || "guest";
  if (key === draftKey && draft) return;
  draftKey = key;
  let cached = await cacheGet(`profile-draft:${key}`);
  if (!cached?.values && key !== "guest" && !hooks.getProfile()?.accent) {
    const guest = await cacheGet("profile-draft:guest");
    if (guest?.values?.name && guest.values.name !== "Your name")
      cached = guest;
  }
  if (draftKey !== key) return;
  draft = cached?.values
    ? cached
    : {
        values: normalizeProfile(hooks.getProfile() || { name: "Your name" }),
        avatarFile: null,
        bannerFile: null,
      };
  draft.values = normalizeProfile(draft.values);
  materializeDraft();
  hooks.onDraftUpdated?.();
}
export const getDraftProfile = () => draft?.values || normalizeProfile();
export function resetProfileDraft() {
  releaseImages();
  draft = null;
  draftKey = null;
}

function input(
  field,
  label,
  max,
  { placeholder = "", type = "text", multiline = false } = {},
) {
  const value =
    field === "interests"
      ? draft.values.interests.join(", ")
      : draft.values[field] || "";
  return `<div class="form-field"><label for="profile-${field}">${label}</label>${multiline ? `<textarea id="profile-${field}" class="field" rows="3" maxlength="${max}" data-profile-field="${field}" placeholder="${esc(placeholder)}">${esc(value)}</textarea>` : `<input id="profile-${field}" class="field" type="${type}" maxlength="${max}" data-profile-field="${field}" value="${esc(value)}" placeholder="${esc(placeholder)}" ${field === "name" ? "required" : ""}>`}</div>`;
}
function identityForm() {
  return `<div class="studio-section-heading"><h3>The person behind the messages.</h3><p>A little about you, in your own words.</p></div>
    <div class="form-grid">${input("name", "Display name", 48)}${input("pronouns", "Pronouns", 32, { placeholder: "Optional" })}</div>
    ${input("bio", "About you", 500, { placeholder: "What makes a conversation with you a good one?", multiline: true })}
    <div class="field-hint"><span>Be yourself. Keep personal information private.</span><span id="bio-count">${draft.values.bio.length}/500</span></div>
    ${input("status", "A little status", 80, { placeholder: "What are you up to?" })}
    <div class="form-field"><label for="profile-availability">Availability</label><select class="field" id="profile-availability" data-profile-field="availability">${Object.entries(
      AVAILABILITY,
    )
      .map(
        ([v, label]) =>
          `<option value="${v}" ${draft.values.availability === v ? "selected" : ""}>${label}</option>`,
      )
      .join(
        "",
      )}</select><span class="field-hint">Do not disturb declines incoming calls. Invisible hides your active presence.</span></div>
    <div class="form-grid">${input("location", "Location", 60, { placeholder: "As broad as you like" })}${input("website", "Website", 2048, { placeholder: "https://your-site.com", type: "url" })}</div>
    ${input("interests", "Your interests", 160, { placeholder: "Music, design, photography" })}<p class="field-hint">Up to 6 interests, separated by commas. 24 characters each.</p>
    <div class="form-grid">${input("badge", "Profile badge", 20, { placeholder: "Night owl" })}${input("nowPlaying", "Now playing", 60, { placeholder: "Song, album or podcast" })}</div>
    <p class="field-hint">Your badge appears as a small pill on your card. Keep it short.</p>
    <div class="setting-row"><div><strong>Show my local time</strong><span>${draft.values.timeZone ? `Shown as ${esc(draft.values.timeZone.replace(/_/g, " "))}.` : "Helps people know when you’re around."}</span></div><button type="button" class="switch" role="switch" aria-checked="${Boolean(draft.values.timeZone)}" aria-label="Show my local time" data-studio-action="timezone"></button></div>`;
}
function styleForm() {
  const p = draft.values;
  return `<div class="studio-section-heading"><h3>Make an impression. Make it yours.</h3><p>Choose a mood, then add the details.</p></div>
    <div class="form-field"><label>Profile banner</label><div class="banner-options">${BANNERS.map((banner) => `<button class="banner-option ${p.banner === banner && !p.bannerURL ? "selected" : ""}" data-banner="${banner}" data-studio-action="banner" data-value="${banner}" type="button" aria-label="${banner} banner" aria-pressed="${p.banner === banner && !p.bannerURL}"><span>${banner}</span></button>`).join("")}</div></div>
    <div class="upload-actions"><button class="secondary-button" type="button" data-studio-action="upload" data-kind="banner"><i data-lucide="image"></i> Upload banner</button><button class="text-button" type="button" data-studio-action="remove-image" data-kind="banner">Remove image</button></div>
    <div class="form-field"><label>Profile accent</label><div class="color-options">${ACCENTS.map((color) => `<button type="button" class="color-swatch ${p.accent.toLowerCase() === color ? "selected" : ""}" style="--swatch:${color}" data-studio-action="choose" data-field="accent" data-value="${color}" aria-label="Use ${color} accent" aria-pressed="${p.accent.toLowerCase() === color}"></button>`).join("")}<label class="custom-color" title="Choose a custom accent"><input id="profile-accent" type="color" value="${p.accent}" data-profile-field="accent" aria-label="Custom profile accent"><i data-lucide="plus"></i></label></div></div>
    <div class="studio-rule"></div><div class="form-field"><label>Profile photo</label><div class="upload-actions"><button class="secondary-button" type="button" data-studio-action="upload" data-kind="avatar"><i data-lucide="image"></i> Upload photo</button><button class="text-button" type="button" data-studio-action="remove-image" data-kind="avatar">Use initials</button></div><span class="field-hint">JPG, PNG, WebP, GIF or AVIF, up to 8 MB. Images are optimized before upload.</span></div>
    <div class="form-field"><label>Avatar shape</label>${choices(
      "avatarShape",
      [
        ["circle", "Circle"],
        ["squircle", "Soft square"],
      ],
      p.avatarShape,
    )}</div>
    <div class="form-field"><label>Avatar finish</label><div class="option-row option-row-art">${AVATAR_FRAMES.map(
      ([value, label]) =>
        `<button type="button" class="option-button option-art-button ${value === p.frame ? "selected" : ""}" data-studio-action="choose" data-field="frame" data-value="${value}" aria-pressed="${value === p.frame}"><span class="option-art" aria-hidden="true">${frameSwatchHTML(value)}</span>${label}</button>`,
    ).join("")}</div><span class="field-hint">Animated finishes — aurora light, orbiting points, a comet trail, a nebula halo, stardust, cartoony fire, frost crystal or a prism sweep — glow around your photo everywhere in Ardy. Always still with reduced motion.</span></div>
    <div class="form-field"><label>Name typography</label>${choices(
      "nameStyle",
      [
        ["sans", "Modern"],
        ["serif", "Editorial"],
        ["italic", "Copper italic"],
        ["metal", "Metallic"],
      ],
      p.nameStyle,
    )}</div>
    <div class="form-field"><label>Banner effect</label>${choices(
      "effect",
      [
        ["none", "Still"],
        ["aurora", "Slow light"],
        ["spotlight", "Spotlight"],
        ["shimmer", "Shimmer"],
        ["embers", "Embers"],
        ["grain", "Film grain"],
      ],
      p.effect,
    )}<span class="field-hint">Subtle ambient movement. Aurora and embers are rendered live in WebGL on your profile card. Always still with reduced motion.</span></div>
    <div class="form-field"><label>Card finish</label>${choices(
      "cardStyle",
      [
        ["glass", "Glass"],
        ["solid", "Solid"],
        ["outline", "Outline"],
      ],
      p.cardStyle,
    )}</div>`;
}
function preferencesForm() {
  const p = getPreferences();
  const toggle = (field, title, hint) =>
    `<div class="setting-row"><div><strong>${title}</strong><span>${hint}</span></div><button type="button" class="switch" role="switch" aria-checked="${p[field]}" aria-label="${title}" data-studio-action="preference" data-field="${field}"></button></div>`;
  return `<div class="studio-section-heading"><h3>Your kind of atmosphere.</h3><p>These preferences apply to this browser, not your public profile. Changes save automatically.</p></div>
    <div class="form-field"><label>App atmosphere</label><div class="app-palettes">${[
      ["copper", "Copper"],
      ["obsidian", "Obsidian"],
      ["sage", "Sage"],
      ["rose", "Rose"],
    ]
      .map(
        ([value, label]) =>
          `<button type="button" class="palette-option ${p.palette === value ? "selected" : ""}" data-palette="${value}" data-studio-action="palette" data-value="${value}" aria-pressed="${p.palette === value}"><span class="palette-art"></span><span>${label}</span></button>`,
      )
      .join("")}</div></div>
    <div class="form-field"><label for="preference-font-size">Message size</label><select id="preference-font-size" class="field"><option value="14" ${p.fontSize === 14 ? "selected" : ""}>Small · 14px</option><option value="16" ${p.fontSize === 16 ? "selected" : ""}>Comfortable · 16px</option><option value="18" ${p.fontSize === 18 ? "selected" : ""}>Large · 18px</option></select></div>
    ${toggle("compact", "Compact conversations", "Keep the conversation closer together.")}
    ${toggle("motion", "Interface motion", "Smooth transitions, with system reduced motion respected.")}
    ${toggle("enterSend", "Enter to send", "Turn off to use Enter for a new line.")}
    ${toggle("notices", "In-app message notices", "Update the tab title when new messages arrive.")}
    <div class="studio-rule"></div><h3 class="small-heading">Notifications and sound</h3>
    <div class="form-field"><label>Desktop notifications</label><div class="segmented" role="radiogroup" aria-label="Desktop notifications">${[
      ["off", "Off"],
      ["mentions", "Mentions"],
      ["all", "Everything"],
    ]
      .map(
        ([value, label]) =>
          `<button type="button" role="radio" aria-checked="${p.notify === value}" class="${p.notify === value ? "active" : ""}" data-studio-action="notify" data-value="${value}">${label}</button>`,
      )
      .join(
        "",
      )}</div><p class="field-hint">${typeof Notification === "undefined" ? "This browser doesn’t support notifications." : Notification.permission === "denied" ? "Notifications are blocked for this site in your browser settings." : "Shown while Ardy is open in another tab or window. Do not disturb silences them."}</p></div>
    <div class="setting-row"><div><strong>iPad and phone notifications</strong><span>Real push alerts on any device, even when it’s locked and Ardy is closed.</span></div><button type="button" class="secondary-button" data-action="push-setup"><i data-lucide="smartphone"></i> Set up</button></div>
    ${toggle("sounds", "Soft sounds", "A gentle chime for new messages and a brighter one for mentions.")}
    ${toggle("celebrate", "Celebrations", "Confetti for congrats, birthdays and 🎉.")}
    <div class="studio-rule"></div><h3 class="small-heading">Conversation</h3>
    ${toggle("grouping", "Group messages", "Stack messages sent close together by the same person.")}
    ${toggle("clock24", "24-hour clock", "Show times like 18:30 instead of 6:30 PM.")}
    <div class="studio-rule"></div><h3 class="small-heading">Privacy on this device</h3><p class="field-hint">Visited conversations and drafts stay in this browser. Clear them on shared devices. Clearing history reloads Ardy.</p>
    <button type="button" class="secondary-button full-width" data-action="confirm-clear-cache"><i data-lucide="hard-drive"></i> Clear offline history</button>
    ${hooks.getUser() ? '<button type="button" class="danger-button full-width" data-action="signout">Sign out</button>' : ""}`;
}
function renderStudio() {
  if (!draft) return;
  const focused = document.activeElement?.closest("[data-studio-action]");
  const focusKey = focused
    ? {
        action: focused.dataset.studioAction,
        field: focused.dataset.field,
        value: focused.dataset.value,
        kind: focused.dataset.kind,
      }
    : null;
  const user = hooks.getUser();
  const tabs = [
    ["identity", "Your profile", "user-round"],
    ["style", "Personal style", "palette"],
    ["preferences", "App preferences", "sliders-horizontal"],
  ];
  const form =
    activeTab === "identity"
      ? identityForm()
      : activeTab === "style"
        ? styleForm()
        : preferencesForm();
  hooks.modal(
    "Profile studio",
    `<div class="studio-layout"><nav class="studio-nav" aria-label="Profile settings">${tabs.map(([id, label, icon]) => `<button type="button" class="${id === activeTab ? "active" : ""}" data-studio-action="tab" data-value="${id}" aria-current="${id === activeTab ? "page" : "false"}"><i data-lucide="${icon}"></i>${label}<i data-lucide="chevron-right"></i></button>`).join("")}<div class="studio-nav-note"><i data-lucide="fingerprint"></i><p>No two people are the same.<br>Your profile shouldn’t be either.</p></div></nav>
    <form id="profile-studio-form" class="studio-form"><div class="studio-fields">${form}</div>
    ${activeTab !== "preferences" ? `<footer class="studio-save"><span>${user ? "Visible to other signed-in people when published." : "Local draft only. Sign in to publish."}</span><div id="studio-feedback" class="studio-feedback hidden" role="status"></div><button class="primary-button" id="publish-profile" type="submit" ${saving ? "disabled" : ""}>${saving ? "Saving…" : user ? "Publish profile" : "Save profile draft"}<i data-lucide="arrow-up-right"></i></button></footer>` : '<div class="preference-saved"><i data-lucide="check"></i> Preferences saved in this browser</div>'}</form>
    <aside class="studio-preview"><div class="preview-heading"><span>Live preview</span><span class="preview-live-dot"></span></div><div id="profile-live-preview">${profileCardHTML(draft.values, { preview: true })}</div><div id="profile-checklist">${checklistHTML()}</div><p class="preview-explanation">${user ? "This is how your profile will look. Publish to make your changes visible." : "Try everything before signing in. This preview is not a member account."}</p>${user ? `<div class="profile-id-panel"><span>Your Ardy ID</span><code>${esc(user.uid)}</code><div><button type="button" class="text-button" data-action="copy-id"><i data-lucide="copy"></i> Copy ID</button><button type="button" class="text-button" data-studio-action="share-profile"><i data-lucide="link"></i> Profile link</button></div></div>` : '<button type="button" class="secondary-button full-width" data-action="login">Sign in to publish <i data-lucide="arrow-right"></i></button>'}</aside></div>
    <input type="file" id="profile-avatar-file" class="hidden" accept="image/jpeg,image/png,image/webp,image/gif,image/avif" data-profile-upload="avatar"><input type="file" id="profile-banner-file" class="hidden" accept="image/jpeg,image/png,image/webp,image/gif,image/avif" data-profile-upload="banner">`,
  );
  $("#modal").classList.add("studio-dialog");
  hooks.icons();
  if (saving) setPublishing(true);
  if (focusKey) {
    const replacement = [
      ...$("#modal").querySelectorAll("[data-studio-action]"),
    ].find(
      (node) =>
        node.dataset.studioAction === focusKey.action &&
        node.dataset.field === focusKey.field &&
        node.dataset.value === focusKey.value &&
        node.dataset.kind === focusKey.kind,
    );
    replacement?.focus({ preventScroll: true });
  }
}
function checklistHTML() {
  const items = profileChecklist(draft.values);
  const done = items.filter(([, ok]) => ok).length;
  const pct = Math.round((done / items.length) * 100);
  return `<section class="profile-checklist" aria-label="Profile strength"><div class="checklist-head"><span><img class="coin-mini" src="${import.meta.env.BASE_URL}badges/coin.webp" alt="" width="22" height="22">Profile strength</span><strong>${pct}%</strong></div><div class="checklist-rule" style="--progress:${pct}%"><span></span></div><ul>${items.map(([label, ok]) => `<li class="${ok ? "done" : ""}"><i data-lucide="${ok ? "check" : "x"}"></i>${label}</li>`).join("")}</ul></section>`;
}
function updatePreview() {
  const target = $("#profile-live-preview");
  if (target)
    target.innerHTML = profileCardHTML(draft.values, { preview: true });
  const list = $("#profile-checklist");
  if (list) list.innerHTML = checklistHTML();
  if ($("#bio-count"))
    $("#bio-count").textContent = `${draft.values.bio.length}/500`;
  hooks.icons();
}
function feedback(message, error = false) {
  const target = $("#studio-feedback");
  if (!target) return hooks.toast(message);
  target.textContent = message;
  target.classList.remove("hidden");
  target.classList.toggle("error", error);
  target.scrollIntoView({ block: "nearest", behavior: "auto" });
}
async function cacheDraft() {
  const values = { ...draft.values };
  for (const field of ["photoURL", "bannerURL"])
    if (values[field]?.startsWith("blob:")) values[field] = "";
  await cacheSet(`profile-draft:${draftKey}`, { ...draft, values });
}
export async function cacheProfileDraft() {
  if (draft) await cacheDraft();
}
async function optimizedPhoto(file, kind) {
  if (!/^image\/(jpeg|png|webp|gif|avif)$/.test(file.type) || file.size === 0)
    throw new Error("Choose a JPG, PNG, WebP, GIF or AVIF image.");
  if (file.size > 8 * 1024 * 1024)
    throw new Error("Choose an image smaller than 8 MB.");
  // Keep GIFs animated: re-encoding through a canvas keeps only one frame.
  if (file.type === "image/gif") {
    if (file.size > 5 * 1024 * 1024)
      throw new Error("Choose a GIF smaller than 5 MB.");
    return new File([file], `${kind}.gif`, { type: "image/gif" });
  }
  const bitmap = await createImageBitmap(file);
  const max = kind === "avatar" ? 640 : 1600;
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise((resolve) =>
    canvas.toBlob(resolve, "image/webp", 0.86),
  );
  if (!blob)
    throw new Error("This image could not be processed. Try a different one.");
  if (blob.size > 5 * 1024 * 1024)
    throw new Error(
      "The optimized image is too large. Choose a smaller image.",
    );
  return new File([blob], `${kind}.webp`, { type: "image/webp" });
}
function setPublishing(disabled) {
  $("#profile-studio-form")?.setAttribute("aria-busy", String(disabled));
  $("#modal")
    .querySelectorAll(
      "[data-studio-action], [data-profile-field], [data-profile-upload], #publish-profile",
    )
    .forEach((control) => {
      control.disabled = disabled;
    });
}
async function saveProfile(event) {
  event.preventDefault();
  if (saving || !draft) return;
  if (!draft.values.name.trim() || draft.values.name === "Your name")
    return feedback("Choose your display name first.", true);
  if (draft.values.website && !safeURL(draft.values.website, { local: false }))
    return feedback("Your website needs a full HTTPS address.", true);
  const user = hooks.getUser();
  if (!user) {
    await cacheDraft();
    hooks.onDraftUpdated?.();
    return feedback(
      "Draft saved here. It is not published. Sign in when you’re ready.",
    );
  }
  if (!navigator.onLine || auth.currentUser?.uid !== user.uid) {
    await cacheDraft();
    return feedback(
      "You’re offline. Your draft is saved here. Reconnect before publishing.",
      true,
    );
  }
  const currentDraft = draft,
    key = draftKey;
  const values = normalizeProfile({ ...draft.values, uid: user.uid });
  const pendingFiles = { avatar: draft.avatarFile, banner: draft.bannerFile };
  saving = true;
  const button = $("#publish-profile");
  setPublishing(true);
  if (button) {
    button.disabled = true;
    button.textContent = "Publishing…";
  }
  try {
    await cacheDraft();
    for (const kind of ["avatar", "banner"]) {
      const file = pendingFiles[kind];
      if (!file) continue;
      if (auth.currentUser?.uid !== user.uid)
        throw new Error(
          "Your account changed. Sign in again before publishing.",
        );
      const media = await uploadMedia(file, { name: file.name || kind });
      values[kind === "avatar" ? "photoURL" : "bannerURL"] = media.url;
    }
    if (auth.currentUser?.uid !== user.uid)
      throw new Error("Your account changed. Sign in again before publishing.");
    await write(`ardyUsers/${user.uid}`, values);
    if (
      auth.currentUser?.uid !== user.uid ||
      draftKey !== key ||
      draft !== currentDraft
    )
      throw new Error(
        "Your account changed. Reload to see your current profile.",
      );
    draft = { values, avatarFile: null, bannerFile: null };
    releaseImages();
    await cacheSet(`profile-draft:${draftKey}`, null);
    await hooks.onPublished(values);
    feedback("Your profile is published. Looking like you.");
    updatePreview();
  } catch (error) {
    if (/couldn’t be read/.test(error?.message || "")) {
      // A stale image restored from this device; drop it so a retry works.
      draft.avatarFile = draft.bannerFile = null;
      for (const field of ["photoURL", "bannerURL"])
        if (draft.values[field]?.startsWith("blob:")) draft.values[field] = "";
      releaseImages();
      updatePreview();
    }
    try {
      hooks.showError(error);
    } catch {}
    feedback(
      "Not published. Your draft is kept here so you can try again.",
      true,
    );
  } finally {
    saving = false;
    setPublishing(false);
    if (button?.isConnected) {
      button.disabled = false;
      button.innerHTML = 'Publish profile <i data-lucide="arrow-up-right"></i>';
      hooks.icons();
    }
  }
}
export async function openProfileStudio(tab = "identity") {
  await loadProfileDraft();
  activeTab = ["identity", "style", "preferences"].includes(tab)
    ? tab
    : "identity";
  renderStudio();
}
export async function showPublicProfile(userId, fallback = {}) {
  if (userId === hooks.getUser()?.uid) return openProfileStudio();
  if (!hooks.getUser()) return hooks.login();
  let profile = (await cacheGet(`public-profile:${userId}`)) || {
    ...fallback,
    uid: userId,
  };
  try {
    if (navigator.onLine) {
      const snap = await getDocFromServer(doc(db, "ardyUsers", userId));
      if (!snap.exists()) throw new Error("This profile could not be found.");
      profile = snap.data();
      await cacheSet(`public-profile:${userId}`, profile);
    } else if (!profile.name) {
      const snap = await getDoc(doc(db, "ardyUsers", userId));
      if (snap.exists()) profile = snap.data();
    }
  } catch (error) {
    if (!profile.name) return hooks.showError(error);
  }
  hooks.modal(
    "A little about them",
    profileCardHTML(profile, {
      footer: `<button class="primary-button full-width" data-action="dm-person" data-id="${esc(userId)}"><i data-lucide="message-circle"></i> Send a message<i data-lucide="arrow-up-right"></i></button>`,
    }),
  );
  $("#modal").classList.add("public-profile-dialog");
  hooks.icons();
}
export function initProfiles(config) {
  hooks = config;
  document.addEventListener("input", (event) => {
    const field = event.target.dataset.profileField;
    if (!field || !draft) return;
    draft.values[field] =
      field === "interests"
        ? event.target.value
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean)
            .slice(0, 6)
        : event.target.value;
    updatePreview();
    const feedbackNode = $("#studio-feedback");
    if (feedbackNode) feedbackNode.classList.add("hidden");
  });
  document.addEventListener("change", async (event) => {
    if (event.target.id === "preference-font-size")
      return setPreferences({ fontSize: Number(event.target.value) });
    const kind = event.target.dataset.profileUpload;
    if (!kind || !draft) return;
    const file = event.target.files?.[0];
    if (!file) return;
    const currentDraft = draft;
    try {
      const image = await optimizedPhoto(file, kind);
      if (draft !== currentDraft) return;
      draft[`${kind}File`] = image;
      materializeDraft();
      updatePreview();
      feedback("Image ready. Publish your profile to share it.");
    } catch (error) {
      feedback(error.message || "This image could not be opened.", true);
    }
    event.target.value = "";
  });
  document.addEventListener("submit", (event) => {
    if (event.target.id === "profile-studio-form")
      saveProfile(event).catch((error) => feedback(error.message, true));
  });
  document.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-studio-action]");
    if (!button) return;
    event.preventDefault();
    const { studioAction: action, value, field, kind } = button.dataset;
    try {
      if (action === "tab") {
        await cacheDraft();
        activeTab = value;
        return renderStudio();
      }
      if (action === "upload") return $(`#profile-${kind}-file`).click();
      if (action === "remove-image") {
        draft[`${kind}File`] = null;
        draft.values[kind === "avatar" ? "photoURL" : "bannerURL"] = "";
        materializeDraft();
        return renderStudio();
      }
      if (action === "banner") {
        draft.values.banner = value;
        draft.values.bannerURL = "";
        draft.bannerFile = null;
        materializeDraft();
        return renderStudio();
      }
      if (action === "choose") {
        draft.values[field] = value;
        return renderStudio();
      }
      if (action === "timezone") {
        draft.values.timeZone = draft.values.timeZone
          ? ""
          : Intl.DateTimeFormat().resolvedOptions().timeZone || "";
        return renderStudio();
      }
      if (action === "palette") {
        await setPreferences({ palette: value });
        return renderStudio();
      }
      if (action === "notify") {
        if (
          value !== "off" &&
          typeof Notification !== "undefined" &&
          Notification.permission === "default"
        )
          await Notification.requestPermission();
        const granted =
          typeof Notification !== "undefined" &&
          Notification.permission === "granted";
        if (value !== "off" && !granted)
          hooks.toast?.("Allow notifications in your browser to turn this on.");
        await setPreferences({ notify: granted ? value : "off" });
        return renderStudio();
      }
      if (action === "preference") {
        await setPreferences({ [field]: !getPreferences()[field] });
        return renderStudio();
      }
      if (action === "share-profile") {
        const url = new URL(import.meta.env.BASE_URL, location.href);
        url.search = "";
        url.hash = "";
        url.searchParams.set("profile", hooks.getUser().uid);
        return hooks.copy(url.href);
      }
    } catch (error) {
      hooks.showError(error);
    }
  });
  $("#modal").addEventListener("close", () => {
    if (draft) cacheDraft().catch(() => {});
  });
}
