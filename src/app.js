import {
  createElement as lucideElement,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  AudioLines,
  Bookmark,
  Check,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  Cloud as CloudCheck,
  Coffee,
  Compass,
  Copy,
  Download,
  File as FileIcon,
  Fingerprint,
  Flag,
  Globe2,
  Hand,
  HardDrive,
  Hash,
  Headphones,
  Heart,
  Image,
  Images,
  Layers2,
  Link as LinkIcon,
  LockKeyhole,
  MapPin,
  Menu,
  MessageCircle,
  MessageSquare,
  MessagesSquare,
  Mic,
  Orbit,
  Palette,
  PanelRight,
  Pencil,
  Phone,
  PhoneOff,
  Plus,
  Reply,
  Search,
  Settings2,
  SlidersHorizontal,
  Smile,
  SmilePlus,
  Clock,
  Square,
  Info,
  Sparkles,
  SquarePen,
  Trash2,
  Type,
  UserPlus,
  UserRound,
  UsersRound,
  Video,
  X,
  Pin,
  PinOff,
  Vote,
  Bell,
  BellRing,
  Keyboard,
  PartyPopper,
  Play,
  AtSign,
  ShieldX,
  Volume2,
  Youtube,
  Quote,
  Eye,
  Smartphone,
  Send,
  RefreshCw,
} from "lucide";
import {
  doc,
  collection,
  getDoc,
  getDocFromServer,
  getDocs,
  onSnapshot,
  query,
  where,
  orderBy,
  limit,
} from "firebase/firestore";
import {
  uploadMedia,
  deleteMedia,
  installMediaFallback,
  MAX_MEDIA_BYTES,
} from "./media.js";
import {
  watchBadges,
  stopBadges,
  onBadges,
  badgeIconsHTML,
  isOwner,
  isStaff,
} from "./badges.js";
import {
  auth,
  db,
  login,
  onAuthStateChanged,
  signOut,
  write,
  cacheGet,
  cacheSet,
  clearDeviceHistory,
} from "./firebase.js";
import {
  startCall,
  acceptCall,
  watchIncomingCalls,
  endCall,
  toggleMic,
  toggleCamera,
} from "./calls.js";
import {
  esc,
  safeURL,
  initials,
  richText,
  searchMessages,
  AVAILABILITY,
  REACTIONS,
  mentionsUser,
  youtubeId,
  dayKey,
  dayLabel,
  groupedWith,
  SLASH_COMMANDS,
  parseCommand,
  FRAMES,
} from "./utils.js";
import { avatarFrameHTML, initAvatarFX } from "./avatar-effects.js";
import {
  initProfiles,
  openProfileStudio,
  loadProfileDraft,
  resetProfileDraft,
  getDraftProfile,
  cacheProfileDraft,
  profileCardHTML,
  showPublicProfile,
} from "./profiles.js";
import {
  getPush,
  savePush,
  newTopic,
  validPush,
  sendTest,
  fanOut,
  PUSH_SERVER,
} from "./push.js";
import {
  loadPreferences,
  getPreferences,
  onPreferences,
  setPreferences,
} from "./preferences.js";

const $ = (selector) => document.querySelector(selector);
const MAX_ATTACHMENTS = 8;
const MAX_FILE_BYTES = MAX_MEDIA_BYTES;
const icons = {
  Smartphone,
  Send,
  RefreshCw,
  Pin,
  PinOff,
  Vote,
  Bell,
  BellRing,
  Keyboard,
  PartyPopper,
  Play,
  AtSign,
  ShieldX,
  Volume2,
  Youtube,
  Quote,
  Eye,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  AudioLines,
  Bookmark,
  Check,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  CloudCheck,
  Coffee,
  Compass,
  Copy,
  Download,
  File: FileIcon,
  Fingerprint,
  Flag,
  Globe2,
  Hand,
  HardDrive,
  Hash,
  Headphones,
  Heart,
  Image,
  Images,
  Layers2,
  Link: LinkIcon,
  LockKeyhole,
  MapPin,
  Menu,
  MessageCircle,
  MessageSquare,
  MessagesSquare,
  Mic,
  Orbit,
  Palette,
  PanelRight,
  Pencil,
  Phone,
  PhoneOff,
  Plus,
  Reply,
  Search,
  Settings2,
  SlidersHorizontal,
  Smile,
  SmilePlus,
  Clock,
  Square,
  Info,
  Sparkles,
  SquarePen,
  Trash2,
  Type,
  UserPlus,
  UserRound,
  UsersRound,
  Video,
  X,
};
const uid = () => crypto.randomUUID();
const state = {
  user: null,
  profile: null,
  offlineArchive: false,
  roomId: "lounge",
  channel: "general",
  view: "community",
  room: {
    name: "The Lounge",
    description:
      "For the long conversations, the quick hellos, and all the moments in between.",
    public: true,
    type: "community",
    ownerId: "system",
  },
  messages: [],
  members: [],
  memberFrames: new Map(),
  rooms: [],
  dms: [],
  attachments: [],
  reply: null,
  unsub: [],
  globalUnsub: [],
  sending: false,
  muted: false,
  compact: false,
  search: "",
  lastTyping: 0,
  ready: false,
  toastTimer: null,
  installPrompt: null,
  backendError: "",
  draftMap: new Map(),
  searchFilter: "all",
  clearing: false,
  pins: new Map(),
  latest: {},
  unseen: 0,
};
let roomEpoch = 0,
  navigationEpoch = 0,
  authEpoch = 0,
  globalEpoch = 0,
  draftTimer,
  lastRenderedMessage = "";
const channels = [
  ["general", "A place for the everyday, and everything in between."],
  ["introductions", "A name, a little about you, and a first hello."],
  ["showcase", "Made something? Found something? Share it here."],
  ["off-topic", "Follow the conversation wherever it takes you."],
];
// Only touch the DOM when markup actually changes, so menus never flicker.
const htmlMemo = new WeakMap();
function setHTML(el, html) {
  if (!el || htmlMemo.get(el) === html) return false;
  htmlMemo.set(el, html);
  el.innerHTML = html;
  return true;
}
// Keyed list reconcile: unchanged nodes (and playing audio/video, loaded images) stay put.
const nodeHTML = new WeakMap();
function patchList(container, items, { animateNew = false } = {}) {
  const existing = new Map();
  for (const node of container.children)
    if (node.dataset.key) existing.set(node.dataset.key, node);
  let index = 0;
  for (const { key, html } of items) {
    let node = existing.get(key);
    existing.delete(key);
    if (!node || nodeHTML.get(node) !== html) {
      const t = document.createElement("template");
      t.innerHTML = html.trim();
      const fresh = t.content.firstElementChild;
      fresh.dataset.key = key;
      nodeHTML.set(fresh, html);
      if (!node && animateNew) fresh.classList.add("is-new");
      if (node) node.replaceWith(fresh);
      node = fresh;
    }
    const at = container.children[index];
    if (at !== node) container.insertBefore(node, at || null);
    index++;
  }
  while (container.children.length > index) container.lastElementChild.remove();
}
// Converts only new <i data-lucide> placeholders. (Lucide's createIcons re-replaces
// every existing <svg data-lucide> too, which rebuilt every button on each render.)
const iconTemplates = new Map();
const pascal = (name) =>
  name.replace(
    /(\w)(\w*)(_|-|\s*)/g,
    (_, a, b) => a.toUpperCase() + b.toLowerCase(),
  );
function iconsNow(root = document) {
  for (const el of root.querySelectorAll("i[data-lucide]")) {
    const name = el.getAttribute("data-lucide");
    let template = iconTemplates.get(name);
    if (!template) {
      const node = icons[pascal(name)];
      if (!node) continue;
      template = lucideElement(node);
      template.setAttribute("aria-hidden", "true");
      iconTemplates.set(name, template);
    }
    const svg = template.cloneNode(true);
    for (const attr of el.attributes)
      if (attr.name !== "class") svg.setAttribute(attr.name, attr.value);
    svg.setAttribute(
      "class",
      `lucide lucide-${name}${el.className ? " " + el.className : ""}`,
    );
    el.replaceWith(svg);
  }
}
function setSidebar(open) {
  $("#sidebar").classList.toggle("sidebar-open", open);
  $("#sidebar-toggle").setAttribute("aria-expanded", String(open));
  if (open && innerWidth <= 1240) {
    $("#details").classList.remove("details-open");
    syncDetails();
  }
}
function syncDetails() {
  const details = $("#details");
  $("#members-toggle").setAttribute(
    "aria-expanded",
    String(
      !details.classList.contains("hidden") &&
        (innerWidth > 1240 || details.classList.contains("details-open")),
    ),
  );
}
function toast(message) {
  $("#toast").textContent = message;
  $("#toast").classList.remove("hidden");
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(
    () => $("#toast").classList.add("hidden"),
    4500,
  );
}
// An avatar's animated finish comes from the profile when it is known and,
// for messages, from the room's member documents (kept in state.memberFrames).
function frameFor(profile) {
  const key = profile?.uid || profile?.senderId || profile?.id || "";
  const own =
    state.profile && key === state.profile.uid ? state.profile.frame : "";
  const value =
    profile?.frame || own || state.memberFrames.get(key) || "";
  return FRAMES.includes(value) && value !== "none" ? value : "";
}
function avatar(profile, className = "avatar", hero = false) {
  const photo = safeURL(profile.photoURL || profile.senderPhoto, {
    image: true,
  });
  const inner = photo
    ? `<img src="${esc(photo)}" alt="" loading="lazy" referrerpolicy="no-referrer">`
    : esc(initials(profile.name || profile.senderName));
  const frame = frameFor(profile);
  return `<span class="${className}${frame ? ` avatar-fx fx-${frame}${hero ? " fx-hero" : ""}` : ""}"${frame ? ` data-avatar-fx="${frame}"` : ""}>${inner}${frame ? avatarFrameHTML(frame) : ""}</span>`;
}
installMediaFallback(document);
initAvatarFX(document);
// Radial quick actions: picking an option runs its action through the usual
// click dispatcher, then the ring folds back up. Clicking elsewhere closes it.
document.addEventListener("click", (event) => {
  const hub = $("#radial-hub");
  if (!hub) return;
  const picked = event.target.closest(".radial-option-input");
  const menu = $("#radial-menu");
  if (picked) {
    if (menu?.checked) menu.checked = false;
    picked.checked = false;
  } else if (menu?.checked && !hub.contains(event.target)) {
    menu.checked = false;
  }
});
// Cursor-following light on glass cards (the reference's soft spotlight).
document.addEventListener(
  "pointermove",
  (event) => {
    const card = event.target.closest?.(
      ".starter-card, .profile-card, .composer, .sidebar-note, .attachment-audio",
    );
    if (!card) return;
    const box = card.getBoundingClientRect();
    card.style.setProperty("--mx", `${event.clientX - box.left}px`);
    card.style.setProperty("--my", `${event.clientY - box.top}px`);
  },
  { passive: true },
);
document.addEventListener(
  "error",
  (event) => {
    if (event.target instanceof HTMLImageElement) {
      event.target.hidden = true;
      event.target.parentElement?.setAttribute("data-image-failed", "true");
    }
  },
  true,
);
function errorText(error) {
  // Browser DOMExceptions use numeric codes; Firebase uses strings.
  const code = typeof error?.code === "string" ? error.code : "";
  const name = String(error?.name || "");
  if (name === "AbortError" || name === "TimeoutError")
    return "The upload took too long and was stopped. Nothing was sent; check your connection and try again.";
  if (["NotReadableError", "NotFoundError", "NotAllowedError"].includes(name))
    return "That file couldn’t be read anymore. Choose it again and retry.";
  if (name === "QuotaExceededError")
    return "This device is out of storage space for Ardy. Clear some space and try again.";
  if (code.includes("unauthorized-domain"))
    return "Google sign-in needs this domain authorized in Firebase Authentication. Add ardy03851-bit.github.io in Authentication → Settings → Authorized domains.";
  if (
    code.includes("operation-not-allowed") ||
    code.includes("configuration-not-found")
  )
    return "Google sign-in is not enabled yet. Enable Google in Firebase Authentication → Sign-in method.";
  if (code.includes("popup-blocked"))
    return "Your browser blocked the Google window. Allow pop-ups for this site, then try again.";
  if (code.includes("popup-closed") || code.includes("cancelled-popup"))
    return "Sign-in was cancelled. You can try again whenever you’re ready.";
  if (code.includes("permission-denied") || code === "PERMISSION_DENIED")
    return "Firebase denied this request. The project owner needs to publish the included Firestore rules before live chat can be used.";
  if (code.includes("network") || error?.name === "AbortError")
    return "The connection was interrupted. Nothing was queued to send; check your connection and try again.";
  return error?.message || "That didn’t go through. Please try again.";
}
function showError(error) {
  const message = errorText(error);
  const target = $("#modal-error");
  if ($("#modal").open && target) {
    target.textContent = message;
    target.classList.remove("hidden");
  } else toast(message);
}
function connectionError(error) {
  state.backendError = errorText(error);
  $("#connection-banner").textContent = state.backendError;
  $("#connection-banner").classList.remove("hidden");
}
function ensureUser() {
  if (!navigator.onLine) {
    toast(
      "You’re offline. You can read visited conversations, but you can’t send or make changes.",
    );
    return false;
  }
  if (!state.user || state.offlineArchive) {
    openLogin();
    return false;
  }
  return true;
}
function modal(title, body) {
  $("#modal").className = "";
  $("#modal-content").innerHTML =
    `<header class="modal-header"><h2 id="modal-title">${esc(title)}</h2><button class="icon-button" data-action="close-modal" aria-label="Close dialog" title="Close dialog"><i data-lucide="x"></i></button></header><div class="modal-body">${body}<div id="modal-error" class="modal-error hidden" role="alert"></div></div>`;
  if (!$("#modal").open) $("#modal").showModal();
  iconsNow();
}
function openLogin() {
  if ($("#modal").classList.contains("studio-dialog"))
    cacheProfileDraft().catch(() => {});
  modal(
    "Good company starts here.",
    `<p>A place for your friends, your ideas, and the conversations worth having. Sign in with Google to join the Lounge or make a private space of your own.</p><button class="google-button full-width" data-action="google-login"><span class="google-g">G</span> Continue with Google <i data-lucide="arrow-up-right"></i></button><p class="modal-hint">Your name and profile picture are visible to people in your spaces. Your email stays private. Ardy does not use AI to generate or answer messages.</p><div class="modal-divider"></div><p class="modal-hint">Conversations are protected by Firebase access rules, not end-to-end encryption. Avoid sharing sensitive information in the public Lounge.</p>`,
  );
}
async function signIn() {
  if (!navigator.onLine) return toast("Reconnect to sign in with Google.");
  const button = $('[data-action="google-login"]');
  if (button) button.disabled = true;
  try {
    await login();
    $("#modal").close();
    toast("You’re in. Make yourself at home.");
  } catch (error) {
    showError(error);
  } finally {
    if (button) button.disabled = false;
  }
}
function renderChannels() {
  const dmsView = state.view === "dms";
  const channelButtons = $("#channels").querySelectorAll(
    '[data-action="channel"]',
  );
  const inPlace = !dmsView && channelButtons.length === channels.length;
  if (inPlace)
    for (const button of channelButtons) {
      const on = button.dataset.id === state.channel;
      button.classList.toggle("active", on);
      button.setAttribute("aria-current", on ? "page" : "false");
      const dot = button.querySelector(".small-dot");
      if (on && !dot)
        button.insertAdjacentHTML(
          "beforeend",
          '<span class="small-dot"></span>',
        );
      if (!on && dot) dot.remove();
    }
  const changed = [
    !inPlace &&
      setHTML(
        $("#channels"),
        dmsView
          ? `<button class="nav-item" data-action="new-dm"><i data-lucide="square-pen"></i><span>New direct message</span></button>`
          : channels
              .map(
                ([id]) =>
                  `<button class="nav-item ${state.channel === id ? "active" : ""}" data-action="channel" data-id="${id}" aria-current="${state.channel === id ? "page" : "false"}"><i data-lucide="${id === "introductions" ? "hand" : id === "showcase" ? "layers-2" : "hash"}"></i><span>${id}</span>${id === state.channel ? '<span class="small-dot"></span>' : ""}</button>`,
              )
              .join(""),
      ),
    setHTML(
      $("#dm-list"),
      !dmsView
        ? ""
        : state.dms.length
          ? state.dms
              .map(
                (r) =>
                  `<button class="nav-item ${state.roomId === r.id ? "active" : ""}" data-action="open-room" data-id="${esc(r.id)}"><i data-lucide="message-circle"></i><span>${esc(dmName(r))}</span></button>`,
              )
              .join("")
          : '<p class="dm-empty">Your one-to-one conversations will feel right at home here.</p>',
    ),
  ];
  setText("#channel-label", dmsView ? "Direct messages" : "Conversations");
  changed.push(
    setHTML(
      $("#space-shortcuts"),
      state.rooms
        .filter((r) => r.id !== "lounge" && r.type !== "dm")
        .map(
          (r) =>
            `<button class="rail-button space-shortcut ${r.id === state.roomId ? "active" : ""}" data-action="open-room" data-id="${esc(r.id)}" aria-label="${esc(r.name)}" title="${esc(r.name)}">${esc(initials(r.name))}</button>`,
        )
        .join(""),
    ),
  );
  document
    .querySelectorAll(".rail-upper>.rail-button[data-action]")
    .forEach((b) =>
      b.classList.toggle(
        "active",
        (b.dataset.action === "community" &&
          state.view === "community" &&
          state.roomId === "lounge") ||
          (b.dataset.action === "dms" && state.view === "dms"),
      ),
    );
  if (changed.some(Boolean)) iconsNow();
  renderUnread();
  renderPinCount();
}
function dmName(room) {
  return (
    room.memberNames?.[room.memberIds?.find((id) => id !== state.user?.uid)] ||
    room.name ||
    "Direct message"
  );
}
function setText(selector, value) {
  const el = $(selector);
  if (el && el.textContent !== value) el.textContent = value;
}
function renderRoom() {
  const dm = state.room.type === "dm";
  const name = dm ? dmName(state.room) : state.room.name;
  setText("#space-title", state.view === "dms" ? "Your people" : name);
  setText(
    "#space-subtitle",
    dm
      ? "A conversation just for two."
      : state.room.public
        ? "An open door. A good conversation."
        : "A private space for your circle.",
  );
  setText("#channel-title", dm ? name : state.channel);
  setText(
    "#channel-description",
    dm
      ? "Just you and your person."
      : channels.find((c) => c[0] === state.channel)?.[1] ||
          "Make yourself at home.",
  );
  setText("#details-space-name", name);
  setText(
    "#details-space-description",
    state.room.description || "A private place for your people to be together.",
  );
  setText(
    "#privacy-label",
    dm
      ? "Private conversation"
      : state.room.public
        ? "Community space · Sign-in required"
        : "Private space · Invite only",
  );
  $("#welcome").classList.toggle(
    "hidden",
    state.roomId !== "lounge" ||
      state.channel !== "general" ||
      state.messages.length > 0,
  );
  $("#preview-banner").classList.toggle("hidden", !!state.user);
  $("#message-input").placeholder = !navigator.onLine
    ? "Offline · Read-only"
    : state.user
      ? `Message ${dm ? name : "#" + state.channel}`
      : "Sign in to join the conversation";
  $("#message-input").disabled = !navigator.onLine;
  $("#send-button").disabled = !navigator.onLine || state.sending;
  renderChannels();
}
const textHTML = richText;
function messageHTML(
  m,
  { grouped, names, myName, mayPin, mayModerate, clock24 },
) {
  const own = m.senderId === state.user?.uid;
  const date = new Date(m.sentAt || Date.now());
  const id = esc(m.id);
  const time = date.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    hour12: !clock24,
  });
  const me = /^\/me\s/.test(m.text || "");
  const mentioned = !own && !m.deleted && mentionsUser(m.text, myName);
  const pinned = state.pins.has(`${state.channel}_${m.id}`);
  const yt =
    !m.deleted && !(m.attachments || []).length ? youtubeId(m.text) : "";
  const text = m.deleted
    ? m.removedBy && m.removedBy !== m.senderId
      ? "This message was removed by a moderator."
      : "This message was deleted."
    : me
      ? `<em class="me-action">${esc(m.senderName)} ${textHTML(m.text.slice(4), { mentions: names, me: myName })}</em>`
      : textHTML(m.text, { mentions: names, me: myName });
  const btn = (action, icon, label) =>
    `<button class="icon-button" data-action="${action}" data-id="${id}" aria-label="${label}" title="${label}"><i data-lucide="${icon}"></i></button>`;
  const actions = m.deleted
    ? ""
    : `<div class="message-actions">${btn("reply", "reply", "Reply")}${`<button class="icon-button" data-action="react-menu" data-id="${id}" aria-label="React to message" title="React" aria-haspopup="true"><i data-lucide="smile-plus"></i></button>`}${btn("save-message", "bookmark", "Save for later")}${m.text ? btn("copy-message", "copy", "Copy text") : ""}${mayPin ? btn(pinned ? "unpin" : "pin", pinned ? "pin-off" : "pin", pinned ? "Unpin" : "Pin message") : ""}${own ? (m.poll ? "" : btn("edit-message", "pencil", "Edit")) + btn("delete-message", "trash-2", "Delete") : (mayModerate ? btn("mod-remove", "shield-x", "Remove as moderator") : "") + btn("report", "flag", "Report")}</div>`;
  return `<article class="message${m.deleted ? " deleted" : ""}${grouped ? " grouped" : ""}${isOwner(m.senderId) ? " from-owner" : ""}${mentioned ? " mentions-me" : ""}${pinned ? " is-pinned" : ""}" data-message-id="${id}" id="msg-${id}">
    <button class="message-author-avatar" data-action="person" data-id="${esc(m.senderId)}" aria-label="View ${esc(m.senderName)}’s profile" ${grouped ? 'tabindex="-1"' : ""}>${grouped ? `<time class="grouped-time" datetime="${date.toISOString()}">${esc(time)}</time>` : avatar(m)}</button><div class="message-body">${grouped ? "" : `<div class="message-meta"><button class="message-author-name" data-action="person" data-id="${esc(m.senderId)}">${esc(m.senderName)}</button>${badgeIconsHTML(m.senderId)}<time datetime="${date.toISOString()}" title="${esc(date.toLocaleString())}">${esc(time)}</time>${m.editedAt && !m.deleted ? '<span class="muted system-label">edited</span>' : ""}${pinned ? '<span class="pinned-label"><i data-lucide="pin"></i>Pinned</span>' : ""}</div>`}
    ${m.reply && !m.deleted ? `<button class="message-reply" data-action="jump-message" data-id="${esc(m.reply.id)}"><i data-lucide="reply"></i><strong>${esc(m.reply.name)}</strong> ${esc(m.reply.text.slice(0, 120))}</button>` : ""}
    ${m.text || m.deleted ? `<div class="message-text">${text}${grouped && m.editedAt && !m.deleted ? ' <span class="muted system-label">edited</span>' : ""}</div>` : ""}
    ${m.poll && !m.deleted ? pollHTML(m) : ""}
    ${yt ? `<button class="youtube-embed" data-action="youtube" data-id="${yt}" aria-label="Play YouTube video"><img src="https://i.ytimg.com/vi/${yt}/hqdefault.jpg" alt="" loading="lazy" width="480" height="270"><span class="youtube-play"><i data-lucide="play"></i></span><span class="youtube-label"><i data-lucide="youtube"></i> YouTube</span></button>` : ""}
    ${!m.deleted ? (m.attachments || []).map((a) => attachmentHTML(a)).join("") : ""}
    ${actions}
    <div class="message-reactions" id="reactions-${id}"></div></div></article>`;
}
function pollHTML(m) {
  const data = pollCache.get(`${state.roomId}:${state.channel}:${m.id}`) || {
    counts: [],
    mine: null,
    total: 0,
  };
  const total = data.total || 0;
  return `<div class="poll-card" id="poll-${esc(m.id)}"><div class="poll-head"><i data-lucide="vote"></i><span>Poll</span></div><strong class="poll-question">${esc(m.poll.question)}</strong><div class="poll-options">${m.poll.options
    .map((option, i) => {
      const count = data.counts[i] || 0;
      const pct = total ? Math.round((count / total) * 100) : 0;
      return `<button class="poll-option${data.mine === i ? " voted" : ""}" data-action="vote" data-id="${esc(m.id)}" data-option="${i}" aria-pressed="${data.mine === i}" style="--pct:${pct}%"><span class="poll-fill"></span><span class="poll-label">${data.mine === i ? '<i data-lucide="check"></i>' : ""}${esc(option)}</span><span class="poll-pct">${total ? pct + "%" : ""}</span></button>`;
    })
    .join(
      "",
    )}</div><span class="poll-total">${total} ${total === 1 ? "vote" : "votes"}${data.mine != null ? " · tap again to take back your vote" : ""}</span></div>`;
}
function canPinHere() {
  if (!state.user) return false;
  return (
    state.room?.ownerId === state.user.uid ||
    isStaff(state.user.uid) ||
    (state.room?.type === "dm" &&
      state.room.memberIds?.includes(state.user.uid))
  );
}
function canModerate() {
  return (
    !!state.user &&
    state.room?.type !== "dm" &&
    (state.room?.ownerId === state.user.uid || isStaff(state.user.uid))
  );
}
function renderMessages({ scroll = false } = {}) {
  const pane = $("#message-scroll"),
    nearBottom = pane.scrollHeight - pane.scrollTop - pane.clientHeight < 180;
  const prefs = getPreferences();
  const names = state.members.map((m) => m.name);
  const myName = state.profile?.name || "";
  const mayPin = canPinHere();
  const mayModerate = canModerate();
  const items = [];
  let prev = null;
  for (const m of state.messages) {
    if (!prev || dayKey(prev.sentAt) !== dayKey(m.sentAt))
      items.push({
        key: `day-${dayKey(m.sentAt)}`,
        html: `<div class="date-divider" role="separator"><span>${esc(dayLabel(m.sentAt))}</span></div>`,
      });
    const grouped = prefs.grouping && groupedWith(prev, m);
    prev = m;
    items.push({
      key: m.id,
      html: messageHTML(m, {
        grouped,
        names,
        myName,
        mayPin,
        mayModerate,
        clock24: prefs.clock24,
      }),
    });
  }
  const list = $("#messages");
  const sameRoom = list.dataset.room === `${state.roomId}:${state.channel}`;
  list.dataset.room = `${state.roomId}:${state.channel}`;
  patchList(list, items, {
    animateNew: sameRoom && state.ready && list.children.length > 0,
  });
  // While the first snapshot loads, show nothing rather than flashing "You're here early".
  const waiting = !state.ready && !!state.user && navigator.onLine;
  $("#empty-conversation").classList.toggle(
    "hidden",
    state.messages.length > 0 || waiting,
  );
  // The unboxing scene covers the wait while a room's first snapshot arrives.
  $("#room-loader")?.classList.toggle("hidden", !waiting);
  if (state.user && state.messages.length === 0)
    setHTML(
      $("#empty-conversation"),
      `<div class="system-avatar">a.</div><div><strong>You’re here early.</strong><p>There’s a little room for the first hello. Why not make it yours?</p><p class="muted">Messages you send here will be visible to ${state.room.public ? "everyone signed in to this community" : "members of this space"}.</p></div>`,
    );
  setText(
    "#history-divider span",
    state.messages.length
      ? `${state.messages.length >= 100 ? "Latest 100 messages · " : ""}${new Date(state.messages[0].sentAt).toLocaleDateString([], { month: "long", day: "numeric", year: "numeric" })}`
      : "A fresh start",
  );
  renderRoom();
  iconsNow();
  const latest = state.messages.at(-1);
  if (
    latest &&
    lastRenderedMessage &&
    lastRenderedMessage !== latest.id &&
    !nearBottom &&
    !scroll &&
    latest.senderId !== state.user?.uid
  )
    $("#jump-latest").classList.remove("hidden");
  lastRenderedMessage = latest?.id || "";
  for (const m of state.messages) renderReaction(m.id);
  if (scroll || nearBottom)
    requestAnimationFrame(() => {
      if (state.messages.length) pane.scrollTop = pane.scrollHeight;
      hideJump();
    });
}
function attachmentHTML(a) {
  const url = safeURL(a.url);
  if (!url) return "";
  if (a.type.startsWith("image/"))
    return `<button class="attachment-image" data-action="lightbox" data-url="${esc(url)}" data-name="${esc(a.name)}" aria-label="Open image: ${esc(a.name)}"><img src="${esc(url)}" alt="${esc(a.name)}" loading="lazy" decoding="async" width="400" height="260"></button>`;
  if (a.type.startsWith("audio/"))
    return `<div class="attachment-audio${/^voice/i.test(a.name) ? " voice" : ""}"><span class="audio-icon"><i data-lucide="${/^voice/i.test(a.name) ? "mic" : "audio-lines"}"></i></span><div><strong>${esc(/^voice/i.test(a.name) ? "Voice message" : a.name)}</strong><audio controls preload="metadata" src="${esc(url)}"></audio></div></div>`;
  if (/^video\/(mp4|webm|quicktime)$/.test(a.type))
    return `<div class="attachment-video"><video controls playsinline preload="metadata" src="${esc(url)}" aria-label="${esc(a.name)}"></video></div>`;
  return `<a class="attachment-file" href="${esc(url)}" target="_blank" rel="noopener noreferrer"><i data-lucide="file"></i><div>${esc(a.name)}<small>${formatSize(a.size)} · Open file</small></div><i data-lucide="arrow-up-right"></i></a>`;
}
function formatSize(n) {
  return n > 1048576
    ? `${(n / 1048576).toFixed(1)} MB`
    : `${Math.max(1, Math.round(n / 1024))} KB`;
}
let typingExpiry;
function renderPresenceStack() {
  const stack = $("#presence-stack");
  if (!stack) return;
  const here = state.members.filter(
    (m) =>
      navigator.onLine &&
      Date.now() - m.lastSeen < 90000 &&
      m.availability !== "invisible",
  );
  stack.classList.toggle("hidden", !here.length);
  setHTML(
    stack,
    `<span class="stack-faces">${here
      .slice(0, 4)
      .map((m) => avatar(m))
      .join(
        "",
      )}</span><span class="stack-label"><strong>${here.length}</strong> here now</span>`,
  );
}
function renderMembers() {
  setText("#member-count", String(state.members.length));
  renderPresenceStack();
  const membersChanged = setHTML(
    $("#members-list"),
    state.members.length
      ? state.members
          .map((m) => {
            const fresh =
              navigator.onLine &&
              Date.now() - m.lastSeen < 90000 &&
              m.availability !== "invisible";
            const availability = fresh
              ? m.availability || "online"
              : "invisible";
            return `<button class="member-row" data-action="person" data-id="${esc(m.id)}">${avatar(m, "avatar", true)}<div><strong><span class="member-name">${esc(m.name)}${m.id === state.user?.uid ? " (you)" : ""}</span>${badgeIconsHTML(m.id, { max: 2 })}</strong><span>${esc(m.status || (fresh ? (availability === "online" ? "Around now" : AVAILABILITY[availability]) : "Member"))}</span></div><span class="availability-dot ${availability}"></span></button>`;
          })
          .join("")
      : `<div class="people-empty"><i data-lucide="users-round"></i><p>Good company starts with you.</p><span>${state.user ? "Invite someone to settle in." : "Sign in to see who’s here."}</span></div>`,
  );
  const typing = navigator.onLine
    ? state.members.filter(
        (m) =>
          m.id !== state.user?.uid &&
          m.availability !== "invisible" &&
          m.typingChannel === state.channel &&
          Date.now() - m.typingAt < 7000,
      )
    : [];
  $("#typing-status").textContent = typing.length
    ? `${typing
        .slice(0, 2)
        .map((m) => m.name)
        .join(" and ")} ${typing.length === 1 ? "is" : "are"} typing…`
    : "";
  clearTimeout(typingExpiry);
  if (typing.length)
    typingExpiry = setTimeout(
      renderMembers,
      Math.max(
        100,
        Math.min(...typing.map((m) => m.typingAt + 7000 - Date.now())) + 30,
      ),
    );
  if (membersChanged) iconsNow();
}
const messagePath = (id) =>
  `ardyRooms/${state.roomId}/channels/${state.channel}/messages${id ? "/" + id : ""}`;
function clearRoomListeners() {
  roomEpoch++;
  state.unsub.forEach((fn) => fn());
  state.unsub = [];
  for (const unsubscribe of reactionUnsub.values()) unsubscribe();
  reactionUnsub.clear();
}
async function subscribeRoom({ scroll = true } = {}) {
  clearRoomListeners();
  const epoch = roomEpoch,
    roomId = state.roomId,
    channel = state.channel,
    userId = state.user?.uid;
  const cached = userId
    ? await cacheGet(`${userId}:${roomId}:${channel}`)
    : null;
  if (epoch !== roomEpoch || state.user?.uid !== userId) return;
  // Members belong to the room, not the channel: keep them when only the channel changes.
  const sameRoom = state.membersRoom === roomId;
  if (cached) {
    state.messages = cached.messages;
    if (!sameRoom || !state.members.length)
      state.members = cached.members || [];
    state.room = cached.room;
    renderMessages({ scroll });
    renderMembers();
  } else {
    state.messages = [];
    if (!sameRoom) state.members = [];
    renderMessages();
    renderMembers();
  }
  state.membersRoom = roomId;
  if (!state.user || !navigator.onLine) return;
  const roomRef = doc(db, "ardyRooms", roomId);
  state.unsub.push(
    onSnapshot(
      roomRef,
      (snap) => {
        if (epoch !== roomEpoch) return;
        if (snap.exists()) {
          state.room = { id: roomId, ...snap.data() };
          renderRoom();
        } else if (roomId === "lounge")
          connectionError(
            new Error(
              "The Lounge has not been initialized. Follow the Firebase setup guide in the repository.",
            ),
          );
      },
      connectionError,
    ),
  );
  const messagesQuery = query(
    collection(db, messagePath()),
    orderBy("sentAt", "desc"),
    limit(100),
  );
  state.unsub.push(
    onSnapshot(
      messagesQuery,
      { includeMetadataChanges: true },
      (snap) => {
        if (epoch !== roomEpoch) return;
        if (state.ready && !snap.metadata.fromCache)
          for (const change of snap.docChanges())
            if (
              change.type === "added" &&
              !change.doc.metadata.hasPendingWrites
            )
              handleIncoming(
                { id: change.doc.id, ...change.doc.data() },
                channel,
              );
        state.messages = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .reverse();
        const first = !state.ready;
        state.ready = true;
        renderMessages({ scroll: scroll && first });
        cacheSet(`${userId}:${roomId}:${channel}`, {
          messages: state.messages,
          members: state.members,
          room: state.room,
        });
        subscribeReactions();
        markRead();
        if (!snap.metadata.fromCache) {
          state.backendError = "";
          updateNetwork();
        }
      },
      connectionError,
    ),
  );
  state.unsub.push(
    onSnapshot(
      query(collection(db, "ardyRooms", roomId, "members"), limit(100)),
      (snap) => {
        if (epoch !== roomEpoch) return;
        state.members = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        state.memberFrames = new Map(
          snap.docs
            .map((d) => [d.id, d.data().frame])
            .filter(([, frame]) => FRAMES.includes(frame)),
        );
        renderMembers();
        // Member docs carry each person's animated avatar finish; refresh the
        // message avatars too (patchList only touches what actually changed).
        renderMessages();
        cacheSet(`${userId}:${roomId}:${channel}`, {
          messages: state.messages,
          members: state.members,
          room: state.room,
        });
      },
      connectionError,
    ),
  );
  state.unsub.push(
    onSnapshot(
      collection(db, "ardyRooms", roomId, "pins"),
      (snap) => {
        if (epoch !== roomEpoch) return;
        state.pins = new Map(
          snap.docs.map((d) => [d.id, { id: d.id, ...d.data() }]),
        );
        renderMessages();
        renderPinCount();
      },
      () => {},
    ),
  );
  // Latest message per channel, for unread dots and notifications from other channels.
  if (state.room?.type !== "dm")
    for (const [c] of channels) {
      let primed = false;
      state.unsub.push(
        onSnapshot(
          query(
            collection(db, "ardyRooms", roomId, "channels", c, "messages"),
            orderBy("sentAt", "desc"),
            limit(1),
          ),
          (snap) => {
            if (epoch !== roomEpoch) return;
            const d = snap.docs[0];
            const latest = d ? { id: d.id, ...d.data() } : null;
            const before = state.latest[c];
            state.latest[c] = latest;
            if (
              primed &&
              latest &&
              c !== state.channel &&
              before?.id !== latest.id &&
              !snap.metadata.hasPendingWrites
            )
              handleIncoming(latest, c);
            if (!snap.metadata.fromCache) primed = true;
            renderUnread();
          },
          () => {},
        ),
      );
    }
  await updatePresence();
}
// ---------- Unread, notifications, sounds, celebrations ----------
const readKey = (channel) =>
  `ardy-read:${state.user?.uid}:${state.roomId}:${channel}`;
function markRead() {
  if (document.visibilityState !== "visible" || !state.user) return;
  const last = state.messages.at(-1);
  if (!last) return;
  const stored = Number(localStorage.getItem(readKey(state.channel)) || 0);
  if (last.sentAt > stored)
    localStorage.setItem(readKey(state.channel), String(last.sentAt));
  renderUnread();
}
function renderUnread() {
  for (const button of document.querySelectorAll(
    '#channels [data-action="channel"]',
  )) {
    const c = button.dataset.id;
    const latest = state.latest[c];
    const unread =
      c !== state.channel &&
      !!latest &&
      latest.senderId !== state.user?.uid &&
      latest.sentAt > Number(localStorage.getItem(readKey(c)) || 0);
    const mention = unread && mentionsUser(latest.text, state.profile?.name);
    button.classList.toggle("has-unread", unread);
    button.classList.toggle("has-mention", mention);
    let pip = button.querySelector(".unread-pip");
    if (unread && !pip) {
      button.insertAdjacentHTML(
        "beforeend",
        '<span class="unread-pip" aria-label="Unread"></span>',
      );
      pip = button.querySelector(".unread-pip");
    } else if (!unread && pip) pip.remove();
    if (pip) pip.textContent = mention ? "@" : "";
  }
}
let audioContext = null;
function chime(strong = false) {
  try {
    audioContext ||= new AudioContext();
    const now = audioContext.currentTime;
    for (const [i, freq] of (strong ? [784, 1046] : [660]).entries()) {
      const osc = audioContext.createOscillator();
      const gain = audioContext.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, now + i * 0.11);
      gain.gain.exponentialRampToValueAtTime(0.06, now + i * 0.11 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.11 + 0.35);
      osc.connect(gain).connect(audioContext.destination);
      osc.start(now + i * 0.11);
      osc.stop(now + i * 0.11 + 0.4);
    }
  } catch {}
}
const CELEBRATE =
  /\b(congrats|congratulations|happy birthday|hooray|woo+hoo+|we did it)\b|🎉|🥳|🎊/i;
function handleIncoming(m, channel) {
  if (!m || m.senderId === state.user?.uid || m.deleted) return;
  const prefs = getPreferences();
  const busy = state.profile?.availability === "busy";
  const mention = mentionsUser(m.text, state.profile?.name);
  const hidden = document.visibilityState !== "visible";
  if (hidden && !state.muted) {
    state.unseen++;
    document.title = `(${state.unseen}) ${mention ? "You were mentioned" : "New message"} · Ardy`;
  }
  if (prefs.sounds && !busy && (hidden || channel !== state.channel || mention))
    chime(mention);
  if (
    prefs.notify !== "off" &&
    !busy &&
    "Notification" in window &&
    Notification.permission === "granted" &&
    (hidden || channel !== state.channel) &&
    (prefs.notify === "all" || mention)
  ) {
    const roomId = state.roomId;
    try {
      const title = `${m.senderName}${state.room?.type === "dm" ? "" : " in #" + channel}`;
      const options = {
        body: m.poll
          ? `📊 ${m.poll.question}`
          : (m.text || "Sent an attachment")
              .replace(/^\/me /, m.senderName + " ")
              .slice(0, 160),
        icon:
          safeURL(m.senderPhoto, { image: true }) ||
          `${import.meta.env.BASE_URL}icons/icon-192.png`,
        tag: m.id,
        data: { roomId, channel },
      };
      let n = null;
      try {
        n = new Notification(title, options);
      } catch {
        // iPad / iPhone home screen apps only allow notifications through the service worker.
        navigator.serviceWorker?.ready
          .then((reg) => reg.showNotification(title, options))
          .catch(() => {});
      }
      if (n)
        n.onclick = () => {
          window.focus();
          n.close();
          if (state.roomId !== roomId || state.channel !== channel)
            openRoom(roomId, channel);
        };
    } catch {}
  }
  if (
    channel === state.channel &&
    !hidden &&
    prefs.celebrate &&
    CELEBRATE.test(m.text || "")
  )
    confetti();
  if (channel === state.channel && !nearBottom()) {
    state.newBelow = (state.newBelow || 0) + 1;
    const jump = $("#jump-latest");
    jump.classList.remove("hidden");
    const label = jump.querySelector("span");
    if (label)
      label.textContent = `${state.newBelow} new message${state.newBelow === 1 ? "" : "s"}`;
  }
}
function confetti() {
  if (
    !getPreferences().motion ||
    matchMedia("(prefers-reduced-motion: reduce)").matches
  )
    return;
  const colors = [
    "#e8a17e",
    "#f3c3a0",
    "#c97b52",
    "#fff1e4",
    "#9b5a3a",
    "#f2b04a",
  ];
  const layer = document.createElement("div");
  layer.className = "confetti-layer";
  layer.setAttribute("aria-hidden", "true");
  for (let i = 0; i < 70; i++) {
    const piece = document.createElement("i");
    piece.style.cssText = `left:${Math.random() * 100}%;background:${colors[i % colors.length]};--dx:${(Math.random() - 0.5) * 240}px;--r:${Math.random() * 900 - 450}deg;--d:${1.6 + Math.random() * 1.4}s;--delay:${Math.random() * 0.35}s;width:${5 + Math.random() * 6}px;height:${8 + Math.random() * 8}px`;
    if (i % 7 === 0) piece.className = "coin-piece";
    layer.append(piece);
  }
  document.body.append(layer);
  setTimeout(() => layer.remove(), 3600);
}
function hideJump() {
  const jump = $("#jump-latest");
  jump.classList.add("hidden");
  state.newBelow = 0;
  const label = jump.querySelector("span");
  if (label) label.textContent = "Latest messages";
}
function nearBottom() {
  const box = $("#message-scroll");
  return !box || box.scrollHeight - box.scrollTop - box.clientHeight < 160;
}
function renderPinCount() {
  const here = [...state.pins.values()].filter(
    (p) => p.channel === state.channel,
  );
  const button = $("#pins-button");
  if (!button) return;
  button.classList.toggle("hidden", !state.user);
  setHTML(
    button.querySelector(".pin-count"),
    here.length ? String(here.length) : "",
  );
}
const reactionUnsub = new Map(),
  reactionCache = new Map();
function renderReaction(id) {
  const data = reactionCache.get(`${state.roomId}:${state.channel}:${id}`),
    target = $(`#reactions-${CSS.escape(id)}`);
  if (!target || !data) return;
  setHTML(
    target,
    Object.entries(data.kinds || {})
      .filter(([kind, count]) => count && REACTIONS[kind])
      .map(
        ([kind, count]) =>
          `<button class="reaction-button ${data.mine === kind ? "selected" : ""}" data-action="react" data-id="${esc(id)}" data-kind="${kind}" aria-label="${data.mine === kind ? "Remove" : "Add"} ${kind} reaction" aria-pressed="${data.mine === kind}">${reactionGlyph(kind)}${count}</button>`,
      )
      .join(""),
  );
}
const reactionGlyph = (kind) =>
  kind === "coin"
    ? `<span class="reaction-emoji reaction-coin"><img src="${import.meta.env.BASE_URL}badges/coin.webp" alt="" width="18" height="18"></span>`
    : `<span class="reaction-emoji">${REACTIONS[kind]}</span>`;
const voteUnsub = new Map(),
  pollCache = new Map();
function subscribeVotes() {
  const polls = state.messages.filter((m) => m.poll && !m.deleted).slice(-20);
  const needed = new Set(
    polls.map((m) => `${state.roomId}:${state.channel}:${m.id}`),
  );
  for (const [key, unsubscribe] of voteUnsub)
    if (!needed.has(key)) {
      unsubscribe();
      voteUnsub.delete(key);
    }
  for (const m of polls) {
    const key = `${state.roomId}:${state.channel}:${m.id}`;
    if (voteUnsub.has(key)) continue;
    voteUnsub.set(
      key,
      onSnapshot(
        collection(db, messagePath(m.id), "votes"),
        (snap) => {
          const counts = [];
          let mine = null;
          for (const d of snap.docs) {
            const option = d.data().option;
            if (!Number.isInteger(option)) continue;
            counts[option] = (counts[option] || 0) + 1;
            if (d.id === state.user?.uid) mine = option;
          }
          pollCache.set(key, { counts, mine, total: snap.size });
          if (key === `${state.roomId}:${state.channel}:${m.id}`)
            renderMessages();
        },
        () => {},
      ),
    );
  }
}
async function vote(id, option) {
  if (!ensureUser()) return;
  const key = `${state.roomId}:${state.channel}:${id}`;
  const current = pollCache.get(key)?.mine;
  const path = `${messagePath(id)}/votes/${state.user.uid}`;
  try {
    if (current === option) await write(path, null, { remove: true });
    else await write(path, { option });
  } catch (e) {
    showError(e);
  }
}
function subscribeReactions() {
  if (!navigator.onLine) return;
  subscribeVotes();
  const needed = new Set(
    state.messages
      .filter((m) => !m.deleted)
      .slice(-40)
      .map((m) => `${state.roomId}:${state.channel}:${m.id}`),
  );
  for (const [key, unsubscribe] of reactionUnsub)
    if (!needed.has(key)) {
      unsubscribe();
      reactionUnsub.delete(key);
    }
  for (const m of state.messages.filter((m) => !m.deleted).slice(-40)) {
    const key = `${state.roomId}:${state.channel}:${m.id}`;
    if (reactionUnsub.has(key)) continue;
    reactionUnsub.set(
      key,
      onSnapshot(
        collection(db, messagePath(m.id), "reactions"),
        (snap) => {
          const kinds = {};
          let mine = null;
          for (const d of snap.docs) {
            const kind = REACTIONS[d.data().kind] ? d.data().kind : "heart";
            kinds[kind] = (kinds[kind] || 0) + 1;
            if (d.id === state.user?.uid) mine = kind;
          }
          reactionCache.set(key, { kinds, mine });
          if (key === `${state.roomId}:${state.channel}:${m.id}`) {
            renderReaction(m.id);
            iconsNow();
          }
        },
        () => {},
      ),
    );
  }
}
async function updatePresence(typing = false) {
  if (!state.user || !navigator.onLine || document.visibilityState === "hidden")
    return;
  const profile = state.profile || {};
  try {
    await write(
      `ardyRooms/${state.roomId}/members/${state.user.uid}`,
      {
        uid: state.user.uid,
        name: profile.name || "Member",
        photoURL: profile.photoURL || "",
        lastSeen: Date.now(),
        typingAt:
          typing && profile.availability !== "invisible" ? Date.now() : 0,
        typingChannel: state.channel,
        availability: profile.availability || "online",
        status: profile.status || "",
        frame: FRAMES.includes(profile.frame) ? profile.frame : "none",
      },
      { merge: true },
    );
  } catch {
    /* Main listener supplies setup errors. */
  }
}
const draftPath = (userId, roomId, channel) =>
  `${userId || "guest"}:draft:${roomId}:${channel}`;
async function persistDraft() {
  clearTimeout(draftTimer);
  if (state.clearing) return;
  const key = draftPath(state.user?.uid, state.roomId, state.channel),
    value = $("#message-input").value;
  state.draftMap.set(key, value);
  await cacheSet(key, value || null);
  if (key === draftPath(state.user?.uid, state.roomId, state.channel))
    $("#draft-indicator").textContent = value
      ? "Draft kept on this device"
      : "A little thought goes a long way.";
}
async function openRoom(id, channel = "general") {
  const navigation = ++navigationEpoch;
  persistDraft();
  clearRoomListeners();
  lastRenderedMessage = "";
  hideJump();
  state.roomId = id;
  state.channel = channel;
  state.messages = [];
  state.ready = false;
  state.reply = null;
  renderReply();
  clearAttachments();
  if (id === "lounge") {
    state.view = "community";
    state.room = {
      name: "The Lounge",
      public: true,
      type: "community",
      description:
        "For the long conversations, the quick hellos, and all the moments in between.",
    };
  } else {
    const known = [...state.rooms, ...state.dms].find((r) => r.id === id);
    if (known) {
      state.room = known;
      state.view = known.type === "dm" ? "dms" : "community";
    } else if (state.user && navigator.onLine) {
      try {
        const snap = await getDocFromServer(doc(db, "ardyRooms", id));
        if (navigation !== navigationEpoch) return;
        if (!snap.exists()) throw new Error("That space could not be found.");
        state.room = { id, ...snap.data() };
        state.view = state.room.type === "dm" ? "dms" : "community";
      } catch (e) {
        if (navigation !== navigationEpoch) return;
        showError(e);
        return openRoom("lounge");
      }
    }
  }
  const key = draftPath(state.user?.uid, id, channel),
    draft = state.draftMap.has(key)
      ? state.draftMap.get(key)
      : await cacheGet(key);
  if (navigation !== navigationEpoch) return;
  $("#message-input").value = draft || "";
  $("#message-input").style.height = "auto";
  $("#draft-indicator").textContent = draft
    ? "Draft restored"
    : "A little thought goes a long way.";
  setSidebar(false);
  if (innerWidth <= 1240) {
    $("#details").classList.remove("details-open");
    syncDetails();
  }
  await subscribeRoom();
}
async function sendMessage(event, extra = null) {
  event?.preventDefault();
  if (!ensureUser() || state.sending) return;
  closeSuggest();
  const raw = $("#message-input").value;
  let text = raw.trim();
  let poll = extra?.poll || null;
  if (!extra && text.startsWith("/")) {
    const command = parseCommand(text);
    if (command?.error) return toast(command.error);
    if (command) {
      text = command.text;
      poll = command.poll || null;
    }
  }
  if (!text && !state.attachments.length && !poll) return;
  if (text.length > 4000)
    return toast("Keep each message under 4,000 characters.");
  state.sending = true;
  $("#send-button").disabled = true;
  const roomId = state.roomId,
    channel = state.channel,
    id = uid(),
    userId = state.user.uid,
    profile = { ...state.profile },
    reply = state.reply,
    pending = [...state.attachments];
  $("#send-button").setAttribute("aria-label", "Sending message");
  $("#draft-indicator").textContent = "Sending…";
  try {
    const attachments = [];
    for (const [index, item] of pending.entries()) {
      if (auth.currentUser?.uid !== userId)
        throw new Error("Your account changed. The message was not sent.");
      const path = `ardy/${roomId}/${userId}/${id}/${uid()}-${item.file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-100)}`;
      const media = await uploadMedia(item.file, {
        onProgress: (percent) => {
          const indicator = $("#draft-indicator");
          if (indicator)
            indicator.textContent = `Uploading ${item.file.name} · ${percent}%${pending.length > 1 ? ` (${index + 1} of ${pending.length})` : ""}`;
        },
      });
      attachments.push({
        path,
        url: media.url,
        name: item.file.name,
        type: item.file.type || "application/octet-stream",
        size: item.file.size,
      });
    }
    if (auth.currentUser?.uid !== userId)
      throw new Error("Your account changed. The message was not sent.");
    const data = {
      senderId: userId,
      senderName: profile.name,
      senderPhoto: profile.photoURL || "",
      text,
      sentAt: Date.now(),
      attachments,
      reply,
      deleted: false,
      ...(poll ? { poll } : {}),
    };
    await write(`ardyRooms/${roomId}/channels/${channel}/messages/${id}`, data);
    pushOthers(roomId, channel, data);
    if (getPreferences().celebrate && CELEBRATE.test(text)) confetti();
    const key = draftPath(userId, roomId, channel);
    if (
      roomId === state.roomId &&
      channel === state.channel &&
      userId === state.user?.uid
    ) {
      if (!extra && $("#message-input").value === raw) {
        $("#message-input").value = "";
        $("#message-input").style.height = "auto";
      }
      state.attachments = state.attachments.filter(
        (item) => !pending.includes(item),
      );
      for (const item of pending)
        if (item.preview) URL.revokeObjectURL(item.preview);
      renderAttachments();
      if (state.reply === reply) {
        state.reply = null;
        renderReply();
      }
      await persistDraft();
    } else if (state.draftMap.get(key) === raw) {
      state.draftMap.delete(key);
      await cacheSet(key, null);
    }
    await updatePresence();
  } catch (error) {
    connectionError(error);
  } finally {
    state.sending = false;
    $("#send-button").disabled = !navigator.onLine;
    $("#send-button").setAttribute("aria-label", "Send message");
    const note = $("#draft-indicator").textContent;
    if (note === "Sending…" || note.startsWith("Uploading"))
      $("#draft-indicator").textContent = $("#message-input").value
        ? "Draft kept on this device"
        : "A little thought goes a long way.";
  }
}
function clearAttachments() {
  for (const a of state.attachments)
    if (a.preview) URL.revokeObjectURL(a.preview);
  state.attachments = [];
  renderAttachments();
}
async function compressImage(file) {
  if (
    !file.type.startsWith("image/") ||
    file.type === "image/gif" ||
    file.size < 800000
  )
    return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 1920 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas
      .getContext("2d")
      .drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise((resolve) =>
      canvas.toBlob(resolve, "image/webp", 0.84),
    );
    return blob && blob.size < file.size
      ? new File([blob], file.name.replace(/\.[^.]+$/, "") + ".webp", {
          type: "image/webp",
        })
      : file;
  } catch {
    return file;
  }
}
// Voice messages: record with the microphone, attach as an audio file.
let recorder = null,
  recordTimer = null;
async function toggleVoiceRecording() {
  if (!ensureUser()) return;
  if (recorder) return recorder.stop();
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder)
    return toast("Voice messages aren’t supported in this browser.");
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch {
    return toast("Allow microphone access to record a voice message.");
  }
  const type = ["audio/webm;codecs=opus", "audio/mp4", "audio/webm"].find((t) =>
    MediaRecorder.isTypeSupported?.(t),
  );
  const chunks = [];
  recorder = new MediaRecorder(stream, type ? { mimeType: type } : {});
  const started = Date.now();
  const button = $('[data-action="voice-note"]');
  const tip = $("#draft-indicator");
  recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  recorder.onstop = () => {
    clearInterval(recordTimer);
    stream.getTracks().forEach((t) => t.stop());
    const baseType = (recorder.mimeType || type || "audio/webm").split(";")[0];
    recorder = null;
    button?.classList.remove("recording");
    button?.setAttribute("aria-pressed", "false");
    if (tip) tip.textContent = "A little thought goes a long way.";
    const blob = new Blob(chunks, { type: baseType });
    if (Date.now() - started < 700 || !blob.size)
      return toast("That was a little short. Hold on a moment longer.");
    const ext = baseType.includes("mp4") ? "m4a" : "webm";
    addFiles([new File([blob], `Voice message.${ext}`, { type: baseType })]);
  };
  recorder.start(250);
  button?.classList.add("recording");
  button?.setAttribute("aria-pressed", "true");
  const tick = () => {
    const secs = Math.floor((Date.now() - started) / 1000);
    if (tip)
      tip.textContent = `Recording ${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")} · tap the mic to stop`;
    if (secs >= 180) recorder?.stop();
  };
  tick();
  recordTimer = setInterval(tick, 500);
}
const EMOJI =
  "😀 😂 🥹 😍 🥰 😎 🤔 😮 😴 🥺 😭 😤 👍 👏 🙌 🙏 💪 👀 🔥 ✨ 💯 ❤️ 🧡 🤍 🎉 🎶 ☕ 🍕 🌙 ☀️ 🌊 🚀".split(
    " ",
  );
// Recently used emoji live in this browser only; they never leave the device.
const RECENT_EMOJI_KEY = "ardy:recent-emoji";
function recentEmoji() {
  try {
    const saved = JSON.parse(localStorage.getItem(RECENT_EMOJI_KEY) || "[]");
    return Array.isArray(saved)
      ? saved.filter((e) => EMOJI.includes(e)).slice(0, 8)
      : [];
  } catch {
    return [];
  }
}
function rememberEmoji(emoji) {
  const list = [emoji, ...recentEmoji().filter((e) => e !== emoji)].slice(0, 8);
  try {
    localStorage.setItem(RECENT_EMOJI_KEY, JSON.stringify(list));
  } catch {}
  return list;
}
function toggleEmojiPicker() {
  const existing = $(".emoji-picker");
  if (existing) return existing.remove();
  const picker = document.createElement("div");
  picker.className = "emoji-picker";
  picker.setAttribute("role", "menu");
  const recent = recentEmoji();
  const recentRow = recent.length
    ? `<div class="emoji-recent"><span>Recent</span>${recent
        .map(
          (e) =>
            `<button type="button" role="menuitem" data-action="insert-emoji" data-emoji="${e}" aria-label="Insert ${e}">${e}</button>`,
        )
        .join("")}</div>`
    : "";
  picker.innerHTML =
    recentRow +
    EMOJI.map(
      (e, i) =>
        `<button type="button" role="menuitem" data-action="insert-emoji" data-emoji="${e}" style="--i:${i}" aria-label="Insert ${e}">${e}</button>`,
    ).join("");
  document.body.append(picker);
  const box = $('[data-action="emoji"]').getBoundingClientRect();
  picker.style.left = `${Math.max(8, Math.min(box.left - 8, innerWidth - picker.offsetWidth - 8))}px`;
  picker.style.bottom = `${innerHeight - box.top + 10}px`;
  picker.querySelector("button")?.focus();
}
function insertEmoji(emoji) {
  rememberEmoji(emoji);
  const input = $("#message-input");
  const start = input.selectionStart ?? input.value.length,
    end = input.selectionEnd ?? start;
  input.setRangeText(emoji, start, end, "end");
  input.dispatchEvent(new Event("input", { bubbles: true }));
  input.focus();
}
document.addEventListener("pointerdown", (event) => {
  if (!event.target.closest?.(".emoji-picker, [data-action='emoji']"))
    $(".emoji-picker")?.remove();
});
async function addFiles(files) {
  if (!ensureUser()) return;
  const target = `${state.user.uid}:${state.roomId}:${state.channel}`;
  for (const original of Array.from(files)) {
    if (state.attachments.length >= MAX_ATTACHMENTS) {
      toast("You can attach up to eight files per message.");
      break;
    }
    if (!original.size) {
      toast("Empty files cannot be attached.");
      continue;
    }
    if (original.size > MAX_FILE_BYTES) {
      toast(`${original.name} is too large. The limit is ${formatSize(MAX_FILE_BYTES)}.`);
      continue;
    }
    const allowed =
      /^(image\/(jpeg|png|webp|gif|avif|heic|heif)|video\/(mp4|webm|quicktime|x-matroska|3gpp|3gpp2|avi|msvideo)|audio\/[\w.+-]+|application\/(pdf|zip|vnd\.rar|x-7z-compressed|gzip|x-tar|json|rtf|msword|vnd\.ms-excel|vnd\.ms-powerpoint|vnd\.openxmlformats-officedocument\.[\w.+-]+|epub\+zip|octet-stream)|text\/(plain|csv|markdown))$/;
    if (!allowed.test(original.type.split(";")[0])) {
      toast("That file type isn’t supported yet. Try a photo, video, audio, document or archive.");
      continue;
    }
    const file = await compressImage(original);
    if (target !== `${state.user?.uid}:${state.roomId}:${state.channel}`)
      return toast("The conversation changed. Choose your attachment again.");
    if (state.attachments.length >= MAX_ATTACHMENTS) break;
    state.attachments.push({
      file,
      preview: file.type.startsWith("image/")
        ? URL.createObjectURL(file)
        : null,
    });
  }
  renderAttachments();
  $("#message-input").focus();
}
function renderAttachments() {
  $("#attachment-preview").classList.toggle(
    "hidden",
    !state.attachments.length,
  );
  $("#attachment-preview").innerHTML = state.attachments
    .map(
      (a, i) =>
        `<div class="attachment-chip">${a.preview ? `<img src="${a.preview}" alt="">` : '<i data-lucide="file"></i>'}<span>${esc(a.file.name)}<br>${formatSize(a.file.size)}</span><button class="icon-button" data-action="remove-attachment" data-index="${i}" title="Remove attachment" aria-label="Remove attachment"><i data-lucide="x"></i></button></div>`,
    )
    .join("");
  iconsNow();
}
function renderReply() {
  $("#reply-preview").classList.toggle("hidden", !state.reply);
  $("#reply-preview").innerHTML = state.reply
    ? `<span>Replying to ${esc(state.reply.name)}: ${esc(state.reply.text.slice(0, 80))}</span><button class="icon-button" data-action="cancel-reply" aria-label="Cancel reply" title="Cancel reply"><i data-lucide="x"></i></button>`
    : "";
  iconsNow();
}
function newSpace(tab = "create") {
  if (!ensureUser()) return;
  modal(
    "Room for your people.",
    `<div class="modal-tabs"><button class="${tab === "create" ? "active" : ""}" data-action="create-tab">Create a space</button><button class="${tab === "join" ? "active" : ""}" data-action="join-tab">Join a space</button></div>${tab === "create" ? `<p>A private place for your circle. Only people with an invite can join.</p><form id="create-space-form"><label for="new-space-name">SPACE NAME</label><input class="field" id="new-space-name" maxlength="48" required placeholder="The Friday people"><label for="new-space-description">A LITTLE ABOUT IT</label><input class="field" id="new-space-description" maxlength="180" placeholder="Long conversations. Good company."><button class="primary-button full-width">Create space <i data-lucide="arrow-right"></i></button></form>` : `<p>Someone saved you a seat. Paste their invite link or code.</p><form id="join-space-form"><label for="invite-code">INVITE LINK OR CODE</label><input id="invite-code" class="field" required placeholder="Paste your invite here"><button class="primary-button full-width">Join space <i data-lucide="arrow-right"></i></button></form>`}`,
  );
}
async function createSpace(event) {
  event.preventDefault();
  if (!ensureUser()) return;
  const name = $("#new-space-name").value.trim(),
    description = $("#new-space-description").value.trim();
  if (!name) return;
  const button = event.target.querySelector(
    "button[type=submit],button:not([type])",
  );
  button.disabled = true;
  try {
    const id = uid(),
      code = uid(),
      room = {
        name,
        description,
        ownerId: state.user.uid,
        public: false,
        type: "group",
        memberIds: [],
        inviteCode: code,
      };
    await write(`ardyRooms/${id}`, room);
    await write(`ardyRooms/${id}/members/${state.user.uid}`, {
      uid: state.user.uid,
      name: state.profile.name,
      photoURL: state.profile.photoURL || "",
      lastSeen: Date.now(),
      typingAt: 0,
      typingChannel: "general",
      inviteCode: code,
    });
    await write(`ardyInvites/${code}`, {
      roomId: id,
      roomName: name,
      ownerId: state.user.uid,
      active: true,
    });
    await write(`ardyUsers/${state.user.uid}/rooms/${id}`, {
      name,
      type: "group",
      roomId: id,
    });
    state.rooms = [...state.rooms.filter((r) => r.id !== id), { id, ...room }];
    $("#modal").close();
    await openRoom(id);
    toast("Your space is ready. Invite someone to pull up a chair.");
  } catch (e) {
    showError(e);
  } finally {
    button.disabled = false;
  }
}
function extractCode(input) {
  try {
    const url = new URL(input);
    return url.searchParams.get("invite") || url.hash.replace("#invite=", "");
  } catch {
    return input.trim();
  }
}
async function joinSpace(event, provided) {
  event?.preventDefault();
  if (!ensureUser()) return;
  const code = extractCode(provided || $("#invite-code").value);
  if (!/^[\w-]{20,80}$/.test(code))
    return showError(
      new Error(
        "That invite doesn’t look quite right. Ask your friend to copy it again.",
      ),
    );
  try {
    const invite = await getDocFromServer(doc(db, "ardyInvites", code));
    if (!invite.exists() || !invite.data().active)
      throw new Error(
        "This invite is no longer available. Ask for a fresh invite.",
      );
    const { roomId, roomName } = invite.data();
    await write(`ardyRooms/${roomId}/members/${state.user.uid}`, {
      uid: state.user.uid,
      name: state.profile.name,
      photoURL: state.profile.photoURL || "",
      lastSeen: Date.now(),
      typingAt: 0,
      typingChannel: "general",
      inviteCode: code,
    });
    await write(`ardyUsers/${state.user.uid}/rooms/${roomId}`, {
      name: roomName,
      type: "group",
      roomId,
    });
    const room = await getDocFromServer(doc(db, "ardyRooms", roomId));
    state.rooms = [
      ...state.rooms.filter((r) => r.id !== roomId),
      { id: roomId, ...room.data() },
    ];
    $("#modal").close();
    await openRoom(roomId);
    toast("Welcome in.");
  } catch (e) {
    showError(e);
  }
}
async function invite() {
  if (!ensureUser()) return;
  const url = new URL(import.meta.env.BASE_URL, location.href);
  url.search = "";
  url.hash = "";
  if (state.roomId !== "lounge") {
    if (state.room.type === "dm")
      return toast(
        "Direct messages are just for two people. Create a private space to bring in more friends.",
      );
    if (state.room.ownerId !== state.user.uid)
      return toast("Ask this space’s creator to share its invite.");
    if (!state.room.inviteCode)
      return toast("This space does not have an invite code.");
    url.searchParams.set("invite", state.room.inviteCode);
  }
  modal(
    "There’s always another seat.",
    `<p>${state.room.public ? "Share the Lounge with your people. They’ll sign in with their own Google account." : "Anyone with this link can join your private space. Only share it with people you trust."}</p><label for="share-link">INVITE LINK</label><input id="share-link" class="field" readonly value="${esc(url.href)}"><button class="primary-button full-width" data-action="copy-invite"><i data-lucide="copy"></i> Copy invite link</button>${!state.room.public ? '<button class="secondary-button full-width" data-action="rotate-invite">Replace invite link</button><p class="modal-hint">Replacing the link stops future joins with the old invite. Existing members keep access.</p>' : ""}`,
  );
}
async function rotateInvite() {
  if (state.room.ownerId !== state.user.uid || !ensureUser()) return;
  try {
    const old = state.room.inviteCode,
      code = uid();
    await write(`ardyInvites/${code}`, {
      roomId: state.roomId,
      roomName: state.room.name,
      ownerId: state.user.uid,
      active: true,
    });
    await write(
      `ardyRooms/${state.roomId}`,
      { inviteCode: code },
      { merge: true },
    );
    await write(`ardyInvites/${old}`, { active: false }, { merge: true });
    state.room.inviteCode = code;
    await invite();
    toast("Invite replaced. The old link no longer accepts new members.");
  } catch (e) {
    showError(e);
  }
}
function newDM() {
  if (!ensureUser()) return;
  modal(
    "A conversation just for two.",
    `<p>Paste a friend’s Ardy ID. You can find and copy your own in Settings.</p><form id="new-dm-form"><label for="friend-id">THEIR ARDY ID</label><input id="friend-id" class="field" maxlength="128" required placeholder="Paste your friend’s ID"><button class="primary-button full-width">Start conversation <i data-lucide="arrow-right"></i></button></form>`,
  );
}
async function createDM(friendId) {
  if (!ensureUser()) return;
  if (friendId === state.user.uid)
    return showError(
      new Error("That’s your ID. Ask a friend to share theirs."),
    );
  if (!/^[\w-]{1,128}$/.test(friendId))
    return showError(new Error("That ID doesn’t look right."));
  try {
    const profile = await getDocFromServer(doc(db, "ardyUsers", friendId));
    if (!profile.exists())
      throw new Error(
        "No one with that ID yet. Your friend needs to sign in to Ardy first.",
      );
    const person = profile.data(),
      ids = [state.user.uid, friendId].sort(),
      id = "dm_" + ids.join("_");
    const existing = await getDoc(doc(db, "ardyRooms", id));
    let room = existing.exists() ? existing.data() : null;
    if (!room) {
      room = {
        name: "Direct message",
        description:
          "Just you and your person. Make time for a good conversation.",
        public: false,
        type: "dm",
        ownerId: state.user.uid,
        memberIds: ids,
        inviteCode: "",
        memberNames: {
          [state.user.uid]: state.profile.name,
          [friendId]: person.name,
        },
      };
      await write(`ardyRooms/${id}`, room);
    }
    state.dms = [...state.dms.filter((r) => r.id !== id), { id, ...room }];
    $("#modal").close();
    await openRoom(id);
  } catch (e) {
    showError(e);
  }
}
function showPerson(id) {
  const message = state.messages.find((m) => m.senderId === id);
  const person = state.members.find((m) => m.id === id) || {
    name: message?.senderName,
    photoURL: message?.senderPhoto,
  };
  return showPublicProfile(id, person);
}
function openReactionMenu(button, id) {
  closeReactionMenu();
  const menu = document.createElement("div");
  menu.className = "reaction-menu";
  menu.setAttribute("role", "menu");
  menu.innerHTML = Object.entries(REACTIONS)
    .map(
      ([kind, emoji], i) =>
        `<button role="menuitem" data-action="react" data-id="${esc(id)}" data-kind="${kind}" aria-label="${kind === "coin" ? "Tip a copper coin" : "React with " + kind}" title="${kind === "coin" ? "Tip a copper coin" : kind}" style="--i:${i}">${kind === "coin" ? reactionGlyph(kind) : emoji}</button>`,
    )
    .join("");
  document.body.append(menu);
  const box = button.getBoundingClientRect();
  menu.style.left = `${Math.max(8, Math.min(box.right - menu.offsetWidth, innerWidth - menu.offsetWidth - 8))}px`;
  menu.style.top = `${Math.max(8, box.top - menu.offsetHeight - 8)}px`;
  menu.querySelector("button")?.focus();
}
function closeReactionMenu() {
  document.querySelectorAll(".reaction-menu").forEach((menu) => menu.remove());
}
document.addEventListener("pointerdown", (event) => {
  if (!event.target.closest?.(".reaction-menu, [data-action='react-menu']"))
    closeReactionMenu();
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") closeReactionMenu();
});
for (const type of ["resize", "scroll"])
  window.addEventListener(
    type,
    () => {
      closeReactionMenu();
      document.querySelector(".emoji-picker")?.remove();
    },
    { capture: true, passive: true },
  );
async function react(id, kind = "heart") {
  if (!ensureUser()) return;
  closeReactionMenu();
  if (!REACTIONS[kind]) kind = "heart";
  try {
    const path = `${messagePath(id)}/reactions/${state.user.uid}`;
    const existing = await getDoc(doc(db, path));
    const same = existing.exists() && existing.data().kind === kind;
    if (kind === "coin" && !same) coinBurst(id);
    await write(path, same ? null : { kind }, { remove: same });
  } catch (e) {
    showError(e);
  }
}
function coinBurst(id) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const anchor = document.getElementById(`msg-${id}`);
  if (!anchor) return;
  const box =
    anchor
      .querySelector(".message-text, .message-body")
      ?.getBoundingClientRect() || anchor.getBoundingClientRect();
  for (let i = 0; i < 5; i++) {
    const coin = document.createElement("img");
    coin.src = `${import.meta.env.BASE_URL}badges/coin.webp`;
    coin.alt = "";
    coin.className = "coin-burst";
    coin.style.left = `${box.left + Math.min(box.width, 160) * Math.random()}px`;
    coin.style.top = `${box.top + 6}px`;
    coin.style.setProperty("--dx", `${(Math.random() - 0.5) * 120}px`);
    coin.style.setProperty("--delay", `${i * 60}ms`);
    document.body.append(coin);
    coin.addEventListener("animationend", () => coin.remove(), { once: true });
  }
}
async function saveMessage(id) {
  if (!ensureUser()) return;
  const m = state.messages.find((m) => m.id === id);
  if (!m) return;
  try {
    await write(`ardyUsers/${state.user.uid}/saved/${id}`, {
      ...m,
      roomId: state.roomId,
      channel: state.channel,
      roomName: state.room.name,
    });
    toast("Saved. A good thought for later.");
  } catch (e) {
    showError(e);
  }
}
async function showSaved() {
  if (!state.user) return openLogin();
  let items = (await cacheGet(`${state.user.uid}:saved`)) || [];
  modal(
    "Good thoughts, kept.",
    `<p>Messages you’ve saved for another day.</p><div class="search-results" id="saved-results"><p class="modal-hint">Finding your saved messages…</p></div>`,
  );
  if (navigator.onLine)
    try {
      const snap = await getDocs(
        query(collection(db, "ardyUsers", state.user.uid, "saved"), limit(100)),
      );
      items = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      cacheSet(`${state.user.uid}:saved`, items);
    } catch (e) {
      showError(e);
    }
  const target = $("#saved-results");
  if (!target) return;
  target.innerHTML = items.length
    ? items
        .map(
          (m) =>
            `<div class="search-result"><button class="icon-button" data-action="unsave" data-id="${esc(m.id)}" aria-label="Remove saved message" title="Remove saved message"><i data-lucide="x"></i></button><strong>${esc(m.senderName)} · ${esc(m.roomName)} / ${esc(m.channel)}</strong><p>${esc(m.text || "[Attachment]")}</p><button class="secondary-button full-width" data-action="go-saved" data-room="${esc(m.roomId)}" data-channel="${esc(m.channel)}" data-id="${esc(m.id)}">Open conversation <i data-lucide="arrow-up-right"></i></button></div>`,
        )
        .join("")
    : '<p class="modal-hint">A sentence worth keeping? Use the bookmark on a message, and it’ll be right here.</p>';
  iconsNow();
}
function search() {
  state.searchFilter = "all";
  modal(
    "Find a message. Keep a moment.",
    `<label for="message-search">Search #${esc(state.channel)}</label><div class="search-input-wrap"><i data-lucide="search"></i><input class="field" id="message-search" placeholder="A word, a name, a thought…" autocomplete="off"></div><div class="search-filters">${[
      ["all", "Everything"],
      ["images", "Images"],
      ["files", "Files"],
      ["links", "Links"],
      ["mine", "From me"],
    ]
      .map(
        ([id, label]) =>
          `<button class="filter-button ${id === "all" ? "selected" : ""}" data-action="search-filter" data-id="${id}" aria-pressed="${id === "all"}">${label}</button>`,
      )
      .join(
        "",
      )}</div><p class="modal-hint">Latest 100 loaded messages. Try <code>from:me</code>, <code>has:image</code>, or <code>after:2026-01-01</code>.</p><div id="search-count" class="search-count"></div><div class="search-results" id="search-results"></div>`,
  );
  $("#modal").classList.add("search-dialog");
  searchResults("");
  $("#message-search").focus();
}
function searchResults(value) {
  const results = searchMessages(
    state.messages,
    value,
    state.searchFilter,
    state.user?.uid,
  );
  $("#search-count").textContent =
    `${results.length} ${results.length === 1 ? "message" : "messages"} found`;
  $("#search-results").innerHTML = results.length
    ? results
        .map(
          (m) =>
            `<button class="search-result" data-action="jump-message" data-id="${esc(m.id)}"><span class="search-result-top"><strong>${esc(m.senderName)}</strong><small>${new Date(m.sentAt).toLocaleDateString()}</small></span><p>${esc(m.text || "[Attachment]")}</p>${m.attachments?.length ? `<span class="search-attachment-label">${m.attachments.length} ${m.attachments.length === 1 ? "attachment" : "attachments"}</span>` : ""}</button>`,
        )
        .join("")
    : `<div class="search-empty"><i data-lucide="search"></i><strong>${state.messages.length ? "No matching moments." : "A fresh conversation."}</strong><p>${state.messages.length ? "Try a different word or choose another filter." : "Messages will be searchable here after your first conversation."}</p></div>`;
  iconsNow();
}
async function jumpMessage(id, channel) {
  $("#modal").close();
  if (channel && channel !== state.channel) {
    await openRoom(state.roomId, channel);
    await new Promise((r) => setTimeout(r, 450));
  }
  const node = $(`#msg-${CSS.escape(id)}`);
  if (node) {
    node.scrollIntoView({ behavior: "smooth", block: "center" });
    node.classList.add("highlight-message");
    setTimeout(() => node.classList.remove("highlight-message"), 2200);
  } else toast("That message is outside the latest 100 loaded messages.");
}
// ---------- Polls ----------
function pollComposer() {
  if (!ensureUser()) return;
  modal(
    "Ask the room.",
    `<form id="poll-form"><label for="poll-question">QUESTION</label><input id="poll-question" class="field" maxlength="200" required placeholder="Where should we eat tonight?"><label>OPTIONS</label><div id="poll-options" class="poll-builder">${[
      1, 2,
    ]
      .map(
        (n) =>
          `<input class="field poll-option-input" maxlength="80" placeholder="Option ${n}" ${n < 3 ? "required" : ""}>`,
      )
      .join(
        "",
      )}</div><button type="button" class="secondary-button" data-action="add-poll-option"><i data-lucide="plus"></i> Add option</button><p class="modal-hint">Up to 6 options. Everyone gets one vote and can change it. Tip: you can also type <code>/poll Question | Option | Option</code>.</p><button class="primary-button full-width">Post poll<i data-lucide="arrow-up-right"></i></button></form>`,
  );
  setTimeout(() => $("#poll-question")?.focus(), 50);
}
function addPollOption() {
  const box = $("#poll-options");
  if (!box || box.children.length >= 6)
    return toast("Polls can have up to 6 options.");
  box.insertAdjacentHTML(
    "beforeend",
    `<input class="field poll-option-input" maxlength="80" placeholder="Option ${box.children.length + 1}">`,
  );
  box.lastElementChild.focus();
}
async function sendPoll(poll) {
  if (!ensureUser()) return;
  const id = uid();
  try {
    await write(
      `ardyRooms/${state.roomId}/channels/${state.channel}/messages/${id}`,
      {
        senderId: state.user.uid,
        senderName: state.profile.name,
        senderPhoto: state.profile.photoURL || "",
        text: "",
        sentAt: Date.now(),
        attachments: [],
        reply: null,
        deleted: false,
        poll,
      },
    );
    pushOthers(state.roomId, state.channel, {
      senderId: state.user.uid,
      senderName: state.profile.name,
      text: "",
      poll,
    });
    $("#modal").close();
  } catch (e) {
    showError(e);
  }
}
// ---------- Push to iPad / phone (ntfy.sh relay, see push.js) ----------
function pushOthers(roomId, channel, data) {
  const room = state.roomId === roomId ? state.room : null;
  const members = state.roomId === roomId ? state.members : [];
  const lower = String(data.text || "").toLowerCase();
  const mentioned = members
    .filter((m) => m.name && lower.includes("@" + m.name.toLowerCase()))
    .map((m) => m.id || m.uid);
  fanOut({
    room,
    roomId,
    channel,
    members,
    senderId: data.senderId,
    senderName: data.senderName,
    text: data.text,
    poll: data.poll,
    hasAttachments: Boolean(data.attachments?.length),
    mentioned,
  });
}
const isIOS = () =>
  /iPad|iPhone|iPod/.test(navigator.userAgent) ||
  (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
async function pushSetup() {
  if (!ensureUser()) return;
  const push = await getPush(state.user.uid, { fresh: true });
  const on = validPush(push);
  const link = on ? `${PUSH_SERVER}/${push.topic}` : "";
  const ios = isIOS();
  modal(
    "Notifications on your iPad and phone",
    on
      ? `<div class="push-status on"><i data-lucide="bell-ring"></i><div><strong>Ardy can reach this account anywhere</strong><span>Even when your iPad is locked or Ardy is closed.</span></div></div>
<ol class="push-steps">
  <li><strong>Get the free ntfy app.</strong> ${ios ? "On iPad or iPhone, open" : "Open"} <a href="${PUSH_SERVER}/app" target="_blank" rel="noopener">ntfy.sh/app</a> in Safari, tap Share, then <b>Add to Home Screen</b>, and open it from your home screen. Or install ntfy from the App Store or Google Play.</li>
  <li><strong>Subscribe to your private code.</strong> In ntfy, tap <b>+</b> / Subscribe and paste this code. Allow notifications when asked.
    <div class="push-topic"><code>${esc(push.topic)}</code><button type="button" class="secondary-button" data-action="push-copy" data-value="${esc(push.topic)}"><i data-lucide="copy"></i> Copy</button></div>
  </li>
  <li><strong>Check it works.</strong> <button type="button" class="primary-button" data-action="push-test"><i data-lucide="send"></i> Send a test notification</button></li>
</ol>
<div class="form-field"><label>Send me</label><div class="segmented" role="radiogroup" aria-label="Which messages">${[
          ["mentions", "Mentions and DMs"],
          ["all", "Every message"],
        ]
          .map(
            ([v, l]) =>
              `<button type="button" role="radio" aria-checked="${push.mode === v}" class="${push.mode === v ? "active" : ""}" data-action="push-mode" data-value="${v}">${l}</button>`,
          )
          .join("")}</div></div>
<div class="setting-row"><div><strong>Show message text</strong><span>Off shows “You have a new message” on the lock screen instead.</span></div><button type="button" class="switch" role="switch" aria-checked="${Boolean(push.preview)}" aria-label="Show message text" data-action="push-preview"></button></div>
<p class="modal-hint">Your code is private, like a password for your notifications. Anyone who has it could send you alerts, so tap “New code” if you ever shared it by mistake. Delivered for free by the open-source <a href="https://ntfy.sh" target="_blank" rel="noopener">ntfy.sh</a>.</p>
<div class="push-actions"><button type="button" class="secondary-button" data-action="push-rotate"><i data-lucide="refresh-cw"></i> New code</button><button type="button" class="danger-button" data-action="push-off">Turn off</button></div>
<a class="text-button" href="${esc(link)}" target="_blank" rel="noopener">Open my code in ntfy</a>`
      : `<div class="push-status"><i data-lucide="smartphone"></i><div><strong>Get Ardy messages on any device</strong><span>iPad, iPhone, Android, Mac or Windows, even when the device is locked and Ardy is closed. Free, and no extra account needed.</span></div></div>
<p>Ardy makes you a private code. You add that code to the free ntfy app (or its home screen web app on iPad), and new mentions and DMs pop up right away.</p>
<button type="button" class="primary-button full-width" data-action="push-enable"><i data-lucide="bell-ring"></i> Turn on device notifications</button>`,
  );
}
async function updatePush(changes) {
  const current = await getPush(state.user.uid, { fresh: true });
  await savePush({ ...current, ...changes });
  await pushSetup();
}
// ---------- Pins ----------
async function pinMessage(id) {
  const m = state.messages.find((x) => x.id === id);
  if (!m || !canPinHere()) return;
  try {
    await write(`ardyRooms/${state.roomId}/pins/${state.channel}_${id}`, {
      messageId: id,
      channel: state.channel,
      text: (m.poll ? "📊 " + m.poll.question : m.text || "Attachment").slice(
        0,
        300,
      ),
      senderName: m.senderName.slice(0, 48),
      senderId: m.senderId,
      pinnedBy: state.user.uid,
      pinnedAt: Date.now(),
    });
    toast("Pinned for everyone in this channel.");
  } catch (e) {
    showError(e);
  }
}
async function unpinMessage(id, channel = state.channel) {
  try {
    await write(`ardyRooms/${state.roomId}/pins/${channel}_${id}`, null, {
      remove: true,
    });
    if ($("#modal").open && $("#pins-list")) showPins();
  } catch (e) {
    showError(e);
  }
}
function showPins() {
  const pins = [...state.pins.values()].sort((a, b) => b.pinnedAt - a.pinnedAt);
  const mayPin = canPinHere();
  modal(
    "Pinned for keeps.",
    `<div id="pins-list" class="pins-list">${
      pins.length
        ? pins
            .map(
              (p) =>
                `<div class="pin-item"><button class="search-result" data-action="jump-message" data-id="${esc(p.messageId)}" data-channel="${esc(p.channel)}"><span class="search-result-top"><strong>${esc(p.senderName)}</strong><small>#${esc(p.channel)} · ${new Date(p.pinnedAt).toLocaleDateString()}</small></span><p>${esc(p.text)}</p></button>${mayPin ? `<button class="icon-button" data-action="unpin" data-id="${esc(p.messageId)}" data-channel="${esc(p.channel)}" aria-label="Unpin" title="Unpin"><i data-lucide="pin-off"></i></button>` : ""}</div>`,
            )
            .join("")
        : `<div class="search-empty"><i data-lucide="pin"></i><strong>Nothing pinned yet.</strong><p>${mayPin ? "Hover a message and tap the pin to keep it here." : "Space owners and moderators can pin the moments worth keeping."}</p></div>`
    }</div>`,
  );
}
// ---------- Moderation ----------
function moderatorRemove(id) {
  if (!canModerate()) return;
  modal(
    "Remove as moderator?",
    `<p>The message will be replaced with “removed by a moderator” for everyone. This can’t be undone.</p><button class="danger-button full-width" data-action="confirm-mod-remove" data-id="${esc(id)}">Remove message</button>`,
  );
}
async function confirmModeratorRemove(id) {
  try {
    await write(
      messagePath(id),
      {
        text: "",
        deleted: true,
        attachments: [],
        editedAt: Date.now(),
        removedBy: state.user.uid,
      },
      { merge: true },
    );
    $("#modal").close();
    toast("Message removed.");
  } catch (e) {
    showError(e);
  }
}
// ---------- Small helpers ----------
async function copyMessage(id) {
  const m = state.messages.find((x) => x.id === id);
  if (!m?.text) return;
  try {
    await navigator.clipboard.writeText(m.text);
    toast("Copied.");
  } catch {
    toast("Copying isn’t available in this browser.");
  }
}
function playYouTube(button) {
  const id = button.dataset.id;
  if (!/^[\w-]{11}$/.test(id)) return;
  const frame = document.createElement("iframe");
  frame.className = "youtube-frame";
  frame.src = `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`;
  frame.title = "YouTube video";
  frame.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
  frame.referrerPolicy = "strict-origin-when-cross-origin";
  button.replaceWith(frame);
}
function showShortcuts() {
  const row = (keys, label) =>
    `<div class="shortcut-row"><span>${label}</span><span>${keys.map((k) => `<kbd>${k}</kbd>`).join("")}</span></div>`;
  modal(
    "Faster, with your keyboard.",
    `<div class="shortcut-list">${[
      [["Ctrl", "K"], "Search messages"],
      [["Alt", "↑"], "Previous channel"],
      [["Alt", "↓"], "Next channel"],
      [["↑"], "Edit your last message (empty composer)"],
      [["Enter"], "Send"],
      [["Shift", "Enter"], "New line"],
      [["@"], "Mention someone"],
      [["/"], "Commands: /poll /flip /roll /me /shrug /spoiler…"],
      [["Esc"], "Close panels"],
      [["?"], "This list"],
    ]
      .map(([k, l]) => row(k, l))
      .join(
        "",
      )}</div><h3>Formatting</h3><p><code>**bold**</code> <code>_italic_</code> <code>~~strike~~</code> <code>\`code\`</code> <code>\`\`\`block\`\`\`</code> <code>||spoiler||</code> <code>&gt; quote</code></p><p class="modal-hint">Double-click any message to send a heart.</p>`,
  );
}
// ---------- @mention and /command suggestions ----------
let suggest = { items: [], index: 0, start: 0, kind: "" };
function closeSuggest() {
  suggest = { items: [], index: 0, start: 0, kind: "" };
  $("#suggest")?.classList.add("hidden");
}
function updateSuggest() {
  const input = $("#message-input");
  const before = input.value.slice(0, input.selectionStart);
  const command = before.match(/^\/([a-z]*)$/i);
  const mention = before.match(/(?:^|\s)@([\p{L}\p{N}_.-]{0,24})$/u);
  if (command) {
    const q = command[1].toLowerCase();
    suggest.items = SLASH_COMMANDS.filter(([name]) => name.startsWith(q)).map(
      ([name, hint, usage]) => ({
        value: `/${name} `,
        title: `/${name}`,
        hint,
        usage,
      }),
    );
    suggest.start = 0;
    suggest.kind = "command";
  } else if (mention && state.user) {
    const q = mention[1].toLowerCase();
    const people = state.members
      .filter(
        (m) => m.id !== state.user.uid && m.name?.toLowerCase().includes(q),
      )
      .slice(0, 6)
      .map((m) => ({ value: `@${m.name} `, title: m.name, person: m }));
    const groups = ["everyone", "here"]
      .filter((g) => g.startsWith(q))
      .map((g) => ({
        value: `@${g} `,
        title: `@${g}`,
        hint: g === "here" ? "People around now" : "Everyone in this channel",
      }));
    suggest.items = [...people, ...groups];
    suggest.start = before.length - mention[1].length - 1;
    suggest.kind = "mention";
  } else return closeSuggest();
  if (!suggest.items.length) return closeSuggest();
  suggest.index = Math.min(suggest.index, suggest.items.length - 1);
  renderSuggest();
}
function renderSuggest() {
  const box = $("#suggest");
  box.innerHTML = `<span class="suggest-title">${suggest.kind === "command" ? "Commands" : "Mention"}</span>${suggest.items
    .map(
      (item, i) =>
        `<button type="button" role="option" class="suggest-item${i === suggest.index ? " active" : ""}" aria-selected="${i === suggest.index}" data-action="suggest-pick" data-index="${i}">${item.person ? avatar(item.person) : `<span class="suggest-icon">${suggest.kind === "command" ? "/" : "@"}</span>`}<span><strong>${esc(item.title)}</strong>${item.person ? badgeIconsHTML(item.person.id, { max: 2 }) : ""}${item.hint ? `<small>${esc(item.hint)}</small>` : ""}</span>${item.usage ? `<code>${esc(item.usage)}</code>` : ""}</button>`,
    )
    .join("")}`;
  box.classList.remove("hidden");
}
function pickSuggestion(index = suggest.index) {
  const item = suggest.items[index];
  if (!item) return;
  const input = $("#message-input");
  const caret = input.selectionStart;
  input.value =
    input.value.slice(0, suggest.start) + item.value + input.value.slice(caret);
  const pos = suggest.start + item.value.length;
  input.setSelectionRange(pos, pos);
  input.focus();
  closeSuggest();
  input.dispatchEvent(new Event("input"));
}
function editMessage(id) {
  if (!ensureUser()) return;
  const m = state.messages.find((m) => m.id === id);
  if (m?.senderId !== state.user.uid) return;
  modal(
    "A second thought.",
    `<form id="edit-message-form" data-id="${esc(id)}"><label for="edit-text">EDIT MESSAGE</label><textarea id="edit-text" class="field" maxlength="4000" rows="5">${esc(m.text)}</textarea><p class="modal-hint">Edited messages show a small “edited” label.</p><button class="primary-button full-width">Save changes</button></form>`,
  );
}
function deleteMessage(id) {
  if (!ensureUser()) return;
  modal(
    "Remove this message?",
    `<p>The message will be removed from this conversation. Copies that someone has already saved or downloaded cannot be recalled.</p><button class="danger-button full-width" data-action="confirm-delete" data-id="${esc(id)}">Delete message</button>`,
  );
}
const settings = () => openProfileStudio("preferences");
function formatting() {
  modal(
    "A little more expression.",
    `<p>Select some text in your message, then choose a style. Or insert a new phrase at the cursor.</p><div class="format-options"><button class="secondary-button" data-action="format-text" data-id="bold"><strong>Bold</strong><code>**text**</code></button><button class="secondary-button" data-action="format-text" data-id="code"><span>Inline code</span><code>\`code\`</code></button><button class="secondary-button" data-action="format-text" data-id="strike"><s>Strikethrough</s><code>~~text~~</code></button><button class="secondary-button" data-action="format-text" data-id="italic"><em>Italic</em><code>_text_</code></button><button class="secondary-button" data-action="format-text" data-id="spoiler"><span class="spoiler">Spoiler</span><code>||text||</code></button><button class="secondary-button" data-action="format-text" data-id="block"><span>Code block</span><code>\`\`\`</code></button><button class="secondary-button" data-action="format-text" data-id="quote"><span>Quote</span><code>&gt; text</code></button></div><p class="modal-hint">Links become clickable automatically. Shift + Enter adds a new line when Enter-to-send is enabled.</p>`,
  );
}
function formatText(kind) {
  const input = $("#message-input"),
    marks = {
      bold: "**",
      code: "`",
      strike: "~~",
      italic: "_",
      spoiler: "||",
      block: "```",
    },
    mark = marks[kind];
  if (kind === "quote") {
    const start = input.selectionStart;
    const lineStart = input.value.lastIndexOf("\n", start - 1) + 1;
    input.value =
      input.value.slice(0, lineStart) + "> " + input.value.slice(lineStart);
    input.setSelectionRange(start + 2, start + 2);
    $("#modal").close();
    input.focus();
    input.dispatchEvent(new Event("input"));
    return;
  }
  if (!mark) return;
  const start = input.selectionStart,
    end = input.selectionEnd,
    selected = input.value.slice(start, end) || "your text";
  if (
    input.value.length - (end - start) + selected.length + mark.length * 2 >
    4000
  )
    return toast("There is no room for more formatting in this message.");
  input.setRangeText(mark + selected + mark, start, end, "end");
  $("#modal").close();
  input.focus();
  input.setSelectionRange(
    start + mark.length,
    start + mark.length + selected.length,
  );
  input.dispatchEvent(new Event("input", { bubbles: true }));
}
function help(section = "help") {
  if (section === "offline")
    return modal(
      "Here, even when you’re away.",
      `<p>Ardy caches its app shell and the latest 100 loaded messages per visited conversation on this device. Previously opened media may be cached too; media caching is best-effort, and uncached files still need a connection.</p><p>When offline, you can open visited conversations and read. Sending, joining spaces, uploads, and calls are disabled. Messages are never queued for later sending.</p><p class="modal-hint">Open Ardy online at least once before going offline. Browser storage limits and private browsing may limit offline availability. Clear history in Settings on shared devices.</p>`,
    );
  if (section === "install")
    return modal(
      "A place on your Home Screen.",
      `<p>On iPad or iPhone, open the public Ardy link in Safari. Tap <strong>Share</strong>, then <strong>Add to Home Screen</strong>, and choose <strong>Open as Web App</strong> if available.</p><p>On desktop or Android, use the browser’s install option in its address bar or menu.</p><button class="primary-button full-width" data-action="install-now"><i data-lucide="download"></i> Install Ardy</button><p class="modal-hint">A Home Screen icon, full-screen layout, and read-only offline conversations. Calls require the app to be open; background calls and push notifications are not supported.</p>`,
    );
  modal(
    "A little help.",
    `<h3>Your way around</h3><p>The Lounge is a signed-in public community. Create a private space for a group, or start a direct message using someone’s Ardy ID.</p><h3>Talk, share, keep</h3><p>Send a message with Enter and add a new line with Shift + Enter. Share up to eight attachments per message, including large files. Hover over a message, or use its controls on touch screens, to reply, like, save, or report it.</p><h3>A little closer</h3><p>Voice and video calls are one-to-one. Open a direct conversation to call. Calls use peer-to-peer WebRTC with public STUN; some restrictive networks need a TURN relay, which is not configured. Keep the app open to receive a call.</p><h3>Privacy, thoughtfully</h3><p>Access is controlled by Firebase security rules. Messages are not end-to-end encrypted. Public Lounge messages are visible to any signed-in user; private spaces are limited to members. Attachment links can be opened by anyone who has the exact link.</p><button class="secondary-button full-width" data-action="install"><i data-lucide="download"></i> Add Ardy to your Home Screen</button><button class="secondary-button full-width" data-action="offline"><i data-lucide="cloud-check"></i> About offline conversations</button>`,
  );
}
function showMedia() {
  const attachments = state.messages
    .filter((m) => !m.deleted)
    .flatMap((m) => m.attachments || []);
  modal(
    "Shared, together.",
    `<p>Photos and files from the latest loaded messages.</p>${attachments.length ? `<div class="media-grid">${attachments.map((a) => attachmentHTML(a)).join("")}</div>` : '<p class="modal-hint">A photo, a document, a little something worth sharing. Attach it to a message and it will appear here.</p>'}`,
  );
}
function report(id) {
  if (!ensureUser()) return;
  modal(
    "Keep this space thoughtful.",
    `<p>Tell the space owner what’s wrong. Reports include the message and reporter ID, and are visible only to the space owner.</p><form id="report-form" data-id="${esc(id)}"><label for="report-reason">WHAT’S THE CONCERN?</label><select class="field" id="report-reason"><option value="harassment">Harassment or hateful content</option><option value="spam">Spam or scam</option><option value="privacy">Privacy concern</option><option value="unsafe">Unsafe content</option></select><button class="primary-button full-width">Submit report</button></form>`,
  );
}
async function placeCall(video = false) {
  if (!ensureUser()) return;
  if (state.room.type !== "dm") {
    modal(
      "Make it a little more personal.",
      `<p>Voice and video calls happen in direct conversations, just between two people. Start a direct message to call someone.</p><button class="primary-button full-width" data-action="new-dm"><i data-lucide="message-circle"></i> Start a direct conversation</button>`,
    );
    return;
  }
  try {
    await startCall({
      roomId: state.roomId,
      toUid: state.room.memberIds.find((id) => id !== state.user.uid),
      name: dmName(state.room),
      fromName: state.profile.name,
      video,
    });
  } catch (e) {
    showError(e);
  }
}
async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
    toast("Copied. Pass it on.");
  } catch {
    toast("Press and hold the text, then choose Copy.");
    $("#share-link")?.select();
  }
}
async function action(name, button) {
  const id = button?.dataset.id;
  switch (name) {
    case "login":
      return state.user ? $("#message-input").focus() : openLogin();
    case "push-setup":
      return pushSetup();
    case "push-enable":
      if (!ensureUser()) return;
      await savePush({ topic: newTopic(), mode: "mentions", preview: true });
      return pushSetup();
    case "push-rotate":
      await updatePush({ topic: newTopic() });
      return toast("New private code made. Subscribe to it in ntfy again.");
    case "push-off":
      await savePush(null);
      await pushSetup();
      return toast("Device notifications are off.");
    case "push-mode":
      return updatePush({ mode: button.dataset.value });
    case "push-preview": {
      const current = await getPush(state.user.uid);
      return updatePush({ preview: !current?.preview });
    }
    case "push-copy":
      return copy(button.dataset.value);
    case "push-test": {
      const current = await getPush(state.user.uid);
      if (!validPush(current)) return pushSetup();
      button.disabled = true;
      const ok = await sendTest(current.topic).catch(() => false);
      button.disabled = false;
      return toast(
        ok
          ? "Test sent. It should appear on your device in a few seconds."
          : "Couldn’t reach the notification service. Try again in a moment.",
      );
    }
    case "google-login":
      return signIn();
    case "close-modal":
      return $("#modal").close();
    case "toggle-sidebar":
      return setSidebar(!$("#sidebar").classList.contains("sidebar-open"));
    case "community":
      return openRoom("lounge");
    case "dms":
      if (!state.user) return openLogin();
      state.view = "dms";
      renderChannels();
      if (innerWidth <= 1100) setSidebar(true);
      return;
    case "channel":
      return openRoom(state.roomId, button.dataset.id);
    case "open-room":
      return openRoom(id);
    case "overview":
      if (state.roomId !== "lounge" || state.channel !== "general")
        await openRoom("lounge");
      $("#welcome").classList.remove("hidden");
      $("#message-scroll").scrollTo({ top: 0, behavior: "smooth" });
      return;
    case "space-info":
      return modal(
        state.room.name,
        `<p>${esc(state.room.description)}</p><p class="modal-hint">${state.room.public ? "This is a public community. Any signed-in person can read and write here." : "Only members of this space can read its conversations."}</p><button class="secondary-button full-width" data-action="invite"><i data-lucide="user-plus"></i> Invite someone</button>`,
      );
    case "members": {
      const details = $("#details");
      if (innerWidth <= 1240) {
        setSidebar(false);
        details.classList.toggle("details-open");
        details.classList.remove("hidden");
      } else details.classList.toggle("hidden");
      $("#members-toggle").setAttribute(
        "aria-expanded",
        String(
          !details.classList.contains("hidden") &&
            (innerWidth > 1240 || details.classList.contains("details-open")),
        ),
      );
      return;
    }
    case "new-space":
      return newSpace();
    case "create-tab":
      return newSpace("create");
    case "join-tab":
      return newSpace("join");
    case "invite":
      return invite();
    case "rotate-invite":
      return rotateInvite();
    case "copy-invite":
      return copy($("#share-link").value);
    case "new-dm":
      return newDM();
    case "dm-person":
      return createDM(id);
    case "person":
      return showPerson(id);
    case "profile":
      return openProfileStudio();
    case "appearance":
      return openProfileStudio("preferences");
    case "settings":
      return settings();
    case "help":
      return help();
    case "offline":
      return help("offline");
    case "install":
      return help("install");
    case "install-now":
      if (state.installPrompt) {
        await state.installPrompt.prompt();
        state.installPrompt = null;
      } else
        toast(
          "Use Safari’s Share → Add to Home Screen, or your browser’s install menu.",
        );
      return;
    case "voice":
      return placeCall();
    case "video":
      return placeCall(true);
    case "search":
      return search();
    case "search-filter":
      state.searchFilter = id;
      document
        .querySelectorAll('[data-action="search-filter"]')
        .forEach((node) => {
          node.classList.toggle("selected", node.dataset.id === id);
          node.setAttribute("aria-pressed", String(node.dataset.id === id));
        });
      return searchResults($("#message-search").value);
    case "jump-latest":
      $("#message-scroll").scrollTo({
        top: $("#message-scroll").scrollHeight,
        behavior: getPreferences().motion ? "smooth" : "auto",
      });
      hideJump();
      return;
    case "media":
      return showMedia();
    case "saved":
      return showSaved();
    case "attach":
      if (ensureUser()) $("#file-input").click();
      return;
    case "image":
      if (ensureUser()) $("#image-input").click();
      return;
    case "formatting":
      return formatting();
    case "format-text":
      return formatText(id);
    case "remove-attachment": {
      const [a] = state.attachments.splice(Number(button.dataset.index), 1);
      if (a.preview) URL.revokeObjectURL(a.preview);
      renderAttachments();
      return;
    }
    case "reply":
      if (!ensureUser()) return;
      {
        const m = state.messages.find((m) => m.id === id);
        if (!m) return;
        state.reply = {
          id,
          name: m.senderName,
          text: m.text || "[Attachment]",
        };
        renderReply();
        $("#message-input").focus();
        return;
      }
    case "cancel-reply":
      state.reply = null;
      renderReply();
      return;
    case "react":
      return react(id, button.dataset.kind);
    case "vote":
      return vote(id, Number(button.dataset.option));
    case "new-poll":
      return pollComposer();
    case "add-poll-option":
      return addPollOption();
    case "pins":
      return showPins();
    case "pin":
      return pinMessage(id);
    case "unpin":
      return unpinMessage(id, button.dataset.channel);
    case "mod-remove":
      return moderatorRemove(id);
    case "confirm-mod-remove":
      return confirmModeratorRemove(id);
    case "copy-message":
      return copyMessage(id);
    case "youtube":
      return playYouTube(button);
    case "shortcuts":
      return showShortcuts();
    case "suggest-pick":
      return pickSuggestion(Number(button.dataset.index));
    case "voice-note":
      return toggleVoiceRecording();
    case "emoji":
      return toggleEmojiPicker();
    case "insert-emoji":
      return insertEmoji(button.dataset.emoji);
    case "react-menu":
      return openReactionMenu(button, id);
    case "save-message":
      return saveMessage(id);
    case "unsave":
      await write(
        `ardyUsers/${state.user.uid}/saved/${id}`,
        {},
        { remove: true },
      );
      return showSaved();
    case "go-saved":
      await openRoom(button.dataset.room, button.dataset.channel);
      return jumpMessage(id);
    case "jump-message":
      return jumpMessage(id, button.dataset.channel);
    case "edit-message":
      return editMessage(id);
    case "delete-message":
      return deleteMessage(id);
    case "confirm-delete": {
      if (!ensureUser()) return;
      const removed = state.messages.find((m) => m.id === id);
      await write(
        messagePath(id),
        { text: "", attachments: [], deleted: true, editedAt: Date.now() },
        { merge: true },
      );
      $("#modal").close();
      // Free the attachment bytes too; failures leave only orphaned media.
      if (removed?.senderId === state.user?.uid)
        for (const a of removed.attachments || [])
          deleteMedia(a.url).catch(() => {});
      return;
    }
    case "lightbox": {
      const url = safeURL(button.dataset.url);
      if (!url) return;
      return modal(
        button.dataset.name,
        `<img class="lightbox-image" src="${esc(url)}" alt="${esc(button.dataset.name)}"><div class="lightbox-tools"><a class="secondary-button" href="${esc(url)}" download="${esc(button.dataset.name)}" target="_blank" rel="noopener noreferrer"><i data-lucide="download"></i>Download</a><button type="button" class="secondary-button" data-action="copy" data-value="${esc(url)}"><i data-lucide="link"></i>Copy link</button><a class="secondary-button" href="${esc(url)}" target="_blank" rel="noopener noreferrer"><i data-lucide="arrow-up-right"></i>Open original</a></div>`,
      );
    }
    case "copy":
      return copy(button.dataset.value || "");
    case "copy-code": {
      const code = button.closest(".code-block")?.querySelector("code");
      if (!code) return;
      await copy(code.textContent || "");
      const label = button.querySelector("span");
      if (label) {
        const original = label.textContent;
        label.textContent = "Copied";
        setTimeout(() => (label.textContent = original), 1600);
      }
      return;
    }
    case "report":
      return report(id);
    case "compact":
      return setPreferences({ compact: !state.compact });
    case "notices":
      return setPreferences({ notices: state.muted });
    case "copy-id":
      return state.user ? copy(state.user.uid) : openLogin();
    case "confirm-clear-cache":
      return modal(
        "Clear this device’s history?",
        `<p>This removes cached conversations, local message drafts, profile drafts and preferences from this browser. Shared messages and your published profile are not deleted.</p><button class="danger-button full-width" data-action="clear-cache">Clear device history and reload</button>`,
      );
    case "clear-cache":
      state.clearing = true;
      clearTimeout(draftTimer);
      resetProfileDraft();
      clearRoomListeners();
      state.globalUnsub.forEach((fn) => fn());
      await clearDeviceHistory();
      location.reload();
      return;
    case "signout":
      state.clearing = true;
      clearTimeout(draftTimer);
      resetProfileDraft();
      await endCall();
      clearRoomListeners();
      state.globalUnsub.forEach((fn) => fn());
      await signOut(auth);
      await clearDeviceHistory();
      location.reload();
      return;
    case "toggle-mic":
      return toggleMic(button);
    case "toggle-camera":
      return toggleCamera(button);
    case "end-call":
      return endCall();
    case "accept-call": {
      const call = window.ardyIncomingCall;
      $("#modal").close();
      if (call) await acceptCall(call);
      return;
    }
    case "decline-call": {
      const call = window.ardyIncomingCall;
      if (call)
        await write(
          `ardyCalls/${call.id}`,
          { status: "declined" },
          { merge: true },
        );
      $("#modal").close();
      return;
    }
  }
}
document.addEventListener("click", (event) => {
  const button = event.target.closest("[data-action]");
  if (!button) return;
  if (button.tagName === "BUTTON") event.preventDefault();
  action(button.dataset.action, button).catch(showError);
});
document.addEventListener("submit", async (event) => {
  const form = event.target;
  if (form.id === "composer") return sendMessage(event);
  event.preventDefault();
  try {
    if (form.id === "create-space-form") return createSpace(event);
    if (form.id === "join-space-form") return joinSpace(event);
    if (form.id === "new-dm-form")
      return createDM($("#friend-id").value.trim());
    if (form.id === "poll-form") {
      const question = $("#poll-question").value.trim();
      const options = [
        ...new Set(
          [...form.querySelectorAll(".poll-option-input")]
            .map((i) => i.value.trim())
            .filter(Boolean),
        ),
      ];
      if (!question) throw new Error("Add a question for your poll.");
      if (options.length < 2)
        throw new Error("Add at least two different options.");
      return sendPoll({
        question: question.slice(0, 200),
        options: options.slice(0, 6).map((o) => o.slice(0, 80)),
      });
    }
    if (form.id === "edit-message-form") {
      if (!ensureUser()) return;
      const text = $("#edit-text").value.trim();
      const m = state.messages.find((m) => m.id === form.dataset.id);
      if (!text && !m?.attachments.length)
        throw new Error(
          "A message needs a little something. Add text or delete it instead.",
        );
      await write(
        messagePath(form.dataset.id),
        { text, editedAt: Date.now() },
        { merge: true },
      );
      $("#modal").close();
    }
    if (form.id === "report-form") {
      if (!ensureUser()) return;
      const m = state.messages.find((m) => m.id === form.dataset.id);
      await write(`ardyRooms/${state.roomId}/reports/${uid()}`, {
        reporterId: state.user.uid,
        messageId: m.id,
        channel: state.channel,
        reason: $("#report-reason").value,
        text: m.text,
        senderId: m.senderId,
        sentAt: Date.now(),
      });
      $("#modal").close();
      toast(
        "Report recorded for review. Thank you for looking out for others.",
      );
    }
  } catch (error) {
    showError(error);
  }
});
$("#composer").addEventListener("keydown", (event) => {
  if (suggest.items.length && !$("#suggest").classList.contains("hidden")) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      suggest.index =
        (suggest.index +
          (event.key === "ArrowDown" ? 1 : -1) +
          suggest.items.length) %
        suggest.items.length;
      return renderSuggest();
    }
    if ((event.key === "Enter" && !event.shiftKey) || event.key === "Tab") {
      event.preventDefault();
      return pickSuggestion();
    }
    if (event.key === "Escape") {
      event.stopPropagation();
      return closeSuggest();
    }
  }
  // Up arrow in an empty composer edits your most recent message.
  if (
    event.key === "ArrowUp" &&
    !event.shiftKey &&
    !event.altKey &&
    event.target.id === "message-input" &&
    !event.target.value
  ) {
    const mine = state.messages.findLast(
      (m) => m.senderId === state.user?.uid && !m.deleted && !m.poll,
    );
    if (mine) {
      event.preventDefault();
      return editMessage(mine.id);
    }
  }
  if (
    event.key === "Enter" &&
    !event.shiftKey &&
    !event.isComposing &&
    getPreferences().enterSend
  ) {
    event.preventDefault();
    sendMessage();
  }
});
$("#message-input").addEventListener("input", (event) => {
  const input = event.target;
  updateSuggest();
  const count = input.value.length;
  $("#composer").classList.toggle("near-limit", count > 3500);
  $("#composer").dataset.count =
    count > 3500 ? `${count.toLocaleString()} / 4,000` : "";
  input.style.height = "auto";
  input.style.height = Math.min(input.scrollHeight, 160) + "px";
  clearTimeout(draftTimer);
  draftTimer = setTimeout(persistDraft, 350);
  if (state.user && Date.now() - state.lastTyping > 3000) {
    state.lastTyping = Date.now();
    updatePresence(true);
  }
});
document.addEventListener("input", (event) => {
  if (event.target.id === "message-search") searchResults(event.target.value);
});
document.addEventListener("keydown", (event) => {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
    event.preventDefault();
    search();
  }
  if (
    event.key === "?" &&
    !event.target.closest?.("input, textarea, select, [contenteditable]") &&
    !$("#modal").open
  ) {
    event.preventDefault();
    showShortcuts();
  }
  // Alt + ↑/↓ moves between channels.
  if (
    event.altKey &&
    (event.key === "ArrowUp" || event.key === "ArrowDown") &&
    state.view === "community" &&
    state.room?.type !== "dm"
  ) {
    event.preventDefault();
    const ids = channels.map(([id]) => id);
    const next =
      ids[
        (ids.indexOf(state.channel) +
          (event.key === "ArrowDown" ? 1 : -1) +
          ids.length) %
          ids.length
      ];
    openRoom(state.roomId, next);
  }
  if (event.key === "Escape") {
    setSidebar(false);
    $("#details").classList.remove("details-open");
    syncDetails();
  }
});
window.addEventListener("resize", syncDetails);
for (const id of ["file-input", "image-input"])
  $("#" + id).addEventListener("change", (event) => {
    addFiles(event.target.files);
    event.target.value = "";
  });
$("#modal").addEventListener("click", (event) => {
  if (event.target === $("#modal")) {
    const r = $("#modal").getBoundingClientRect();
    if (
      event.clientX < r.left ||
      event.clientX > r.right ||
      event.clientY < r.top ||
      event.clientY > r.bottom
    )
      $("#modal").close();
  }
});
$("#message-input").addEventListener("blur", () =>
  setTimeout(closeSuggest, 150),
);
$("#message-input").addEventListener("click", updateSuggest);
// Spoilers reveal on click/Enter; on touch screens a tap shows a message's actions.
$("#messages").addEventListener("click", (event) => {
  const spoiler = event.target.closest(".spoiler");
  if (spoiler) {
    spoiler.classList.add("revealed");
    return;
  }
  if (!matchMedia("(hover: none)").matches) return;
  if (event.target.closest("button, a, audio, video, iframe, .message-actions"))
    return;
  const message = event.target.closest(".message");
  document
    .querySelectorAll(".message.show-actions")
    .forEach((m) => m !== message && m.classList.remove("show-actions"));
  message?.classList.toggle("show-actions");
});
$("#messages").addEventListener("keydown", (event) => {
  if (
    (event.key === "Enter" || event.key === " ") &&
    event.target.classList.contains("spoiler")
  ) {
    event.preventDefault();
    event.target.classList.add("revealed");
  }
});
// Double-click (or double-tap) a message to send a heart.
$("#messages").addEventListener("dblclick", (event) => {
  const message = event.target.closest(".message:not(.deleted)");
  if (
    !message ||
    event.target.closest("button, a, audio, video, img, .message-actions")
  )
    return;
  getSelection()?.removeAllRanges();
  const id = message.dataset.messageId;
  const mine = reactionCache.get(
    `${state.roomId}:${state.channel}:${id}`,
  )?.mine;
  if (mine !== "heart") react(id, "heart");
  message.classList.remove("heart-pop");
  void message.offsetWidth;
  message.classList.add("heart-pop");
});
let dragDepth = 0;
document.addEventListener("dragenter", (e) => {
  if (e.dataTransfer?.types.includes("Files")) {
    e.preventDefault();
    dragDepth++;
    document.body.classList.add("drop-active");
  }
});
document.addEventListener("dragover", (e) => {
  if (e.dataTransfer?.types.includes("Files")) e.preventDefault();
});
document.addEventListener("dragleave", () => {
  if (--dragDepth <= 0) document.body.classList.remove("drop-active");
});
document.addEventListener("drop", (e) => {
  if (e.dataTransfer?.files.length) {
    e.preventDefault();
    dragDepth = 0;
    document.body.classList.remove("drop-active");
    if ($("#modal").open)
      return toast("Use the image upload button inside Profile studio.");
    addFiles(e.dataTransfer.files);
  }
});
document.addEventListener("paste", (e) => {
  if (e.target === $("#message-input") && e.clipboardData?.files.length) {
    e.preventDefault();
    addFiles(e.clipboardData.files);
  }
});
function updateNetwork() {
  const online = navigator.onLine;
  $("#network-status").classList.toggle("offline", !online);
  setHTML(
    $("#network-status"),
    `<span class="status-dot"></span><span>${online ? "Online" : 'Offline<span class="network-extra"> · Read-only</span>'}</span>`,
  );
  if (!online) {
    $("#connection-banner").textContent =
      "You’re offline. Your visited conversations are here to read. Sending, uploads, and calls will return when you reconnect.";
    $("#connection-banner").classList.remove("hidden");
  } else if (!state.backendError)
    $("#connection-banner").classList.add("hidden");
  renderRoom();
}
window.addEventListener("offline", () => {
  updateNetwork();
  renderUser();
  renderMembers();
  restoreOfflineArchive();
  endCall();
});
window.addEventListener("online", async () => {
  updateNetwork();
  if (state.offlineArchive) {
    await auth.authStateReady();
    if (!auth.currentUser) {
      state.user = null;
      state.profile = null;
      state.offlineArchive = false;
      state.messages = [];
      state.members = [];
      state.rooms = [];
      state.dms = [];
      await cacheSet("active-profile", null);
      renderUser();
      renderMessages();
      renderMembers();
      openLogin();
    }
    return;
  }
  if (state.user) {
    await subscribeGlobal();
    await subscribeRoom();
  }
});
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  state.installPrompt = e;
});
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") {
    updatePresence();
    renderMembers();
  }
});
setInterval(() => {
  updatePresence();
  renderMembers();
}, 30000);
function renderUser() {
  const p = state.profile;
  $("#login-top").classList.toggle("hidden", !!p);
  $("#profile-top").classList.toggle("hidden", !p);
  $("#profile-top").innerHTML = p ? avatar(p, "avatar", true) : "";
  setHTML(
    $("#user-name"),
    p
      ? `<span>${esc(p.name)}</span>${badgeIconsHTML(state.user?.uid, { max: 2 })}`
      : "Your space awaits",
  );
  $("#user-status").textContent = p
    ? !navigator.onLine
      ? "Offline · Read-only"
      : p.status || AVAILABILITY[p.availability || "online"]
    : "Sign in to join in";
  const userAvatar = $("#user-avatar");
  const frame = p ? frameFor(p) : "";
  const photo = p ? safeURL(p.photoURL, { image: true }) : "";
  userAvatar.className = `avatar${photo ? "" : " muted-avatar"}${frame ? ` avatar-fx fx-${frame} fx-hero` : ""}`;
  if (frame) userAvatar.dataset.avatarFx = frame;
  else delete userAvatar.dataset.avatarFx;
  userAvatar.innerHTML = p
    ? `${photo ? `<img src="${esc(photo)}" alt="">` : esc(initials(p.name))}${frame ? avatarFrameHTML(frame) : ""}`
    : "Y";
  renderPersonalProfile();
  renderRoom();
}
function renderPersonalProfile() {
  const profile = state.profile || getDraftProfile();
  $("#personal-profile-card").innerHTML = profileCardHTML(profile, {
    preview: !state.profile,
    compact: true,
    footer: `<button class="profile-edit-button" data-action="profile"><i data-lucide="palette"></i>${state.profile ? "Edit your profile" : "Design your profile"}<i data-lucide="arrow-up-right"></i></button>`,
  });
  iconsNow();
}
async function subscribeGlobal() {
  const epoch = ++globalEpoch;
  state.globalUnsub.forEach((fn) => fn());
  state.globalUnsub = [];
  const userId = state.user.uid;
  const rooms = (await cacheGet(`${userId}:rooms`)) || [],
    dms = (await cacheGet(`${userId}:dms`)) || [];
  if (epoch !== globalEpoch || state.user?.uid !== userId) return;
  state.rooms = rooms;
  state.dms = dms;
  renderChannels();
  if (!navigator.onLine) return;
  watchBadges();
  state.globalUnsub.push(stopBadges);
  state.globalUnsub.push(
    onSnapshot(
      collection(db, "ardyUsers", userId, "rooms"),
      (snap) => {
        if (epoch !== globalEpoch) return;
        state.rooms = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        cacheSet(`${userId}:rooms`, state.rooms);
        renderChannels();
      },
      connectionError,
    ),
  );
  state.globalUnsub.push(
    onSnapshot(
      query(
        collection(db, "ardyRooms"),
        where("memberIds", "array-contains", userId),
        limit(100),
      ),
      (snap) => {
        if (epoch !== globalEpoch) return;
        state.dms = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        cacheSet(`${userId}:dms`, state.dms);
        renderChannels();
      },
      connectionError,
    ),
  );
  state.globalUnsub.push(
    watchIncomingCalls(userId, (call) => {
      if (epoch !== globalEpoch) return;
      if (Date.now() - call.createdAt > 60000) return;
      if (state.profile?.availability === "busy") {
        write(
          `ardyCalls/${call.id}`,
          { status: "declined" },
          { merge: true },
        ).catch(() => {});
        return;
      }
      window.ardyIncomingCall = call;
      modal(
        `${call.fromName} is calling.`,
        `<p>A ${call.video ? "video" : "voice"} call, just for you. Accepting shares your ${call.video ? "camera and microphone" : "microphone"} with the caller.</p><button class="primary-button full-width" data-action="accept-call"><i data-lucide="phone"></i> Answer call</button><button class="secondary-button full-width" data-action="decline-call">Not right now</button>`,
      );
    }),
  );
}
let offlineRestore;
async function restoreOfflineArchive() {
  if (navigator.onLine || (state.user && !state.offlineArchive)) return;
  if (offlineRestore) return offlineRestore;
  offlineRestore = (async () => {
    const profile = await cacheGet("active-profile");
    if (
      !profile?.uid ||
      navigator.onLine ||
      (state.user && !state.offlineArchive)
    )
      return;
    // This is a local archive identity, never an authenticated Firebase user.
    // ensureUser and write both independently prevent archive identities sending.
    state.user = { uid: profile.uid };
    state.profile = profile;
    state.offlineArchive = true;
    renderUser();
    await loadProfileDraft();
    await subscribeGlobal();
    await subscribeRoom({ scroll: true });
  })();
  try {
    await offlineRestore;
  } finally {
    offlineRestore = null;
  }
}
initProfiles({
  getUser: () => state.user,
  getProfile: () => state.profile,
  modal,
  icons: iconsNow,
  toast,
  showError,
  copy,
  login: openLogin,
  onDraftUpdated: renderPersonalProfile,
  onPublished: async (profile) => {
    if (state.user?.uid !== profile.uid)
      throw new Error(
        "Your account changed. Reload to see your current profile.",
      );
    state.profile = profile;
    await cacheSet(`${profile.uid}:profile`, profile);
    await cacheSet("active-profile", profile);
    renderUser();
    await updatePresence();
  },
});
onPreferences((p) => {
  state.compact = p.compact;
  state.muted = !p.notices;
  if (document.querySelector("#messages")) renderMessages();
});
loadPreferences();
onAuthStateChanged(auth, async (user) => {
  if (state.clearing) return;
  const epoch = ++authEpoch;
  clearTimeout(draftTimer);
  if (state.user?.uid !== user?.uid) {
    clearRoomListeners();
    globalEpoch++;
    state.globalUnsub.forEach((fn) => fn());
    state.globalUnsub = [];
    reactionCache.clear();
    state.messages = [];
    state.members = [];
    state.rooms = [];
    state.dms = [];
    state.draftMap.clear();
    $("#message-input").value = "";
  }
  if (!user) {
    if (!navigator.onLine) {
      await restoreOfflineArchive();
      return;
    }
    state.user = null;
    state.profile = null;
    state.offlineArchive = false;
    await cacheSet("active-profile", null);
    if (epoch !== authEpoch) return;
    state.draftMap.clear();
    resetProfileDraft();
    await loadProfileDraft();
    clearRoomListeners();
    state.globalUnsub.forEach((fn) => fn());
    state.globalUnsub = [];
    state.rooms = [];
    state.dms = [];
    state.messages = [];
    state.members = [];
    renderUser();
    renderMessages();
    renderMembers();
    return;
  }
  state.user = user;
  state.offlineArchive = false;
  state.draftMap.clear();
  state.profile = {
    uid: user.uid,
    name: (user.displayName || "Member").slice(0, 48),
    photoURL: user.photoURL || "",
    bio: "",
  };
  try {
    if (navigator.onLine) {
      const profile = await getDoc(doc(db, "ardyUsers", user.uid));
      if (epoch !== authEpoch) return;
      if (profile.exists())
        state.profile = { uid: user.uid, ...profile.data() };
      else await write(`ardyUsers/${user.uid}`, state.profile);
    } else {
      const cached = await cacheGet(`${user.uid}:profile`);
      if (cached) state.profile = cached;
    }
    if (epoch !== authEpoch) return;
    await cacheSet(`${user.uid}:profile`, state.profile);
    await cacheSet("active-profile", state.profile);
    renderUser();
    await loadProfileDraft();
    await subscribeGlobal();
    await subscribeRoom({ scroll: true });
    const draft = await cacheGet(
      draftPath(user.uid, state.roomId, state.channel),
    );
    if (draft && epoch === authEpoch && !$("#message-input").value) {
      $("#message-input").value = draft;
      $("#draft-indicator").textContent = "Draft restored";
    }
    const code = new URLSearchParams(location.search).get("invite");
    if (code && navigator.onLine) await joinSpace(null, code);
    const params = new URLSearchParams(location.search);
    const linkRoom = params.get("room");
    if (linkRoom && /^[\w-]{1,128}$/.test(linkRoom)) {
      const linkChannel = [
        "general",
        "introductions",
        "showcase",
        "off-topic",
      ].includes(params.get("channel"))
        ? params.get("channel")
        : "general";
      history.replaceState(null, "", location.pathname);
      await openRoom(linkRoom, linkChannel).catch(() => {});
    }
    const profileId = params.get("profile");
    if (profileId && /^[\w-]{1,128}$/.test(profileId))
      await showPerson(profileId);
  } catch (error) {
    renderUser();
    connectionError(error);
  }
});
iconsNow();
renderChannels();
renderMembers();
updateNetwork();
syncDetails();
renderPersonalProfile();
loadProfileDraft();
$("#message-scroll").addEventListener(
  "scroll",
  () => {
    const pane = $("#message-scroll");
    if (pane.scrollHeight - pane.scrollTop - pane.clientHeight < 100)
      hideJump();
  },
  { passive: true },
);
window.addEventListener("pagehide", () => {
  if (!state.clearing) persistDraft();
});
restoreOfflineArchive();
if ("serviceWorker" in navigator && location.protocol !== "file:") {
  try {
    if (window.self === window.top && !import.meta.env.DEV)
      navigator.serviceWorker
        .register(new URL("sw.js", document.baseURI), {
          scope: new URL("./", document.baseURI).pathname,
        })
        .catch(() => {});
  } catch {}
}
// Tab title count resets when you come back.
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") {
    state.unseen = 0;
    document.title = "Ardy · Your people, a little closer";
    markRead();
  }
});
let badgeFrame = 0;
onBadges(() => {
  cancelAnimationFrame(badgeFrame);
  badgeFrame = requestAnimationFrame(() => {
    renderMessages();
    renderMembers();
    renderUser();
  });
});
// Entrance animations play once; after that, toggling panels never replays them.
setTimeout(() => document.documentElement.classList.add("booted"), 1600);
