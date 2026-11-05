export const esc = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );

export function safeURL(value, { image = false, local = true } = {}) {
  try {
    const url = new URL(value);
    if (url.protocol === "https:" && !url.username && !url.password)
      return url.href;
    const localHost =
      typeof location === "undefined" ||
      ["localhost", "127.0.0.1"].includes(location.hostname);
    if (
      local &&
      localHost &&
      url.protocol === "http:" &&
      ["localhost", "127.0.0.1"].includes(url.hostname)
    )
      return url.href;
    if (image && url.protocol === "blob:") return url.href;
  } catch {}
  return "";
}

export const initials = (name) =>
  String(name || "You")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((s) => [...s][0])
    .join("")
    .toUpperCase();
export const BANNERS = [
  "copper",
  "ember",
  "ocean",
  "forest",
  "moon",
  "rose",
  "dusk",
  "aurora",
  "noir",
  "sunset",
];
export const FRAMES = ["none", "ring", "glow", "copper", "pulse"];
export const NAME_STYLES = ["sans", "serif", "italic", "metal"];
export const EFFECTS = ["none", "aurora", "spotlight", "shimmer", "embers", "grain"];
export const CARD_STYLES = ["glass", "solid", "outline"];
export function validTimeZone(value) {
  if (typeof value !== "string" || !value || value.length > 64) return "";
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return value;
  } catch {
    return "";
  }
}
export const ACCENTS = [
  "#e8a17e",
  "#e0bb78",
  "#99bcaa",
  "#8cbfda",
  "#cda2b5",
  "#d9d9d9",
];
const pick = (value, choices, fallback) =>
  choices.includes(value) ? value : fallback;
const str = (value, max) =>
  typeof value === "string" ? value.trim().slice(0, max) : "";

export function normalizeProfile(profile = {}) {
  return {
    uid: str(profile.uid, 128),
    name: str(profile.name, 48) || "Your name",
    photoURL: safeURL(profile.photoURL, { image: true }),
    bio: str(profile.bio, 500),
    pronouns: str(profile.pronouns, 32),
    status: str(profile.status, 80),
    availability: pick(
      profile.availability,
      ["online", "away", "busy", "invisible"],
      "online",
    ),
    location: str(profile.location, 60),
    website: safeURL(profile.website, { local: false }),
    interests: Array.isArray(profile.interests)
      ? [
          ...new Set(
            profile.interests
              .filter((v) => typeof v === "string")
              .map((v) => v.trim().slice(0, 24))
              .filter(Boolean),
          ),
        ].slice(0, 6)
      : [],
    accent: /^#[0-9a-f]{6}$/i.test(profile.accent || "")
      ? profile.accent
      : ACCENTS[0],
    banner: pick(profile.banner, BANNERS, "copper"),
    bannerURL: safeURL(profile.bannerURL, { image: true }),
    avatarShape: pick(profile.avatarShape, ["circle", "squircle"], "circle"),
    frame: pick(profile.frame, FRAMES, "ring"),
    nameStyle: pick(profile.nameStyle, NAME_STYLES, "sans"),
    effect: pick(profile.effect, EFFECTS, "none"),
    badge: str(profile.badge, 20),
    cardStyle: pick(profile.cardStyle, CARD_STYLES, "glass"),
    nowPlaying: str(profile.nowPlaying, 60),
    timeZone: validTimeZone(profile.timeZone),
  };
}

export const AVAILABILITY = {
  online: "Available",
  away: "Away",
  busy: "Do not disturb",
  invisible: "Invisible",
};

export function normalizePreferences(p = {}) {
  return {
    palette: pick(p.palette, ["copper", "obsidian", "sage", "rose"], "copper"),
    compact: p.compact === true,
    motion: p.motion !== false,
    enterSend: p.enterSend !== false,
    notices: p.notices !== false,
    fontSize: pick(Number(p.fontSize), [14, 16, 18], 16),
  };
}

export function searchMessages(
  messages,
  value = "",
  filter = "all",
  userId = "",
) {
  let text = value.trim().toLowerCase();
  let from = "",
    after = 0,
    before = Infinity,
    has = "";
  text = text
    .replace(/\b(from|after|before|has):("[^"]*"|\S+)/g, (_, key, raw) => {
      const v = raw.replace(/^"|"$/g, "");
      if (key === "from") from = v;
      if (key === "has") has = v;
      if (key === "after" || key === "before") {
        const t = Date.parse(v);
        if (!Number.isNaN(t)) {
          if (key === "after") after = t;
          else before = t;
        }
      }
      return "";
    })
    .trim();
  const hasType = (m, type) =>
    type === "images" || type === "image"
      ? m.attachments?.some((a) => a.type?.startsWith("image/"))
      : type === "files" || type === "file"
        ? m.attachments?.some((a) => !a.type?.startsWith("image/"))
        : type === "links" || type === "link"
          ? /https?:\/\/\S+/i.test(m.text || "")
          : true;
  return messages
    .filter((m) => {
      if (m.deleted || m.sentAt < after || m.sentAt >= before) return false;
      if (filter === "mine" && m.senderId !== userId) return false;
      if (!hasType(m, filter) || (has && !hasType(m, has))) return false;
      if (
        from &&
        !(from === "me"
          ? m.senderId === userId
          : (m.senderName || "").toLowerCase().includes(from))
      )
        return false;
      const haystack =
        `${m.text || ""} ${m.senderName || ""} ${(m.attachments || []).map((a) => a.name).join(" ")}`.toLowerCase();
      return text.split(/\s+/).every((word) => haystack.includes(word));
    })
    .reverse();
}

// Escape first. Tokenization prevents URLs/code from being interpreted as HTML
// or reprocessed as Markdown, including links nested inside bold text.
export function richText(value) {
  const tokens = [];
  const escaped = esc(value).replace(
    /`([^`\n]+)`|https?:\/\/[^\s<*~`]+/g,
    (match, code) => {
      const index = tokens.length;
      if (code != null) tokens.push(`<code>${code}</code>`);
      else {
        const url = safeURL(
          match
            .replace(/&amp;/g, "&")
            .replace(/&quot;/g, '"')
            .replace(/&#39;/g, "'"),
        );
        tokens.push(
          url
            ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${match}</a>`
            : match,
        );
      }
      return `\u0000${index}\u0000`;
    },
  );
  return escaped
    .replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>")
    .replace(/~~([^~\n]+)~~/g, "<s>$1</s>")
    .replace(/\u0000(\d+)\u0000/g, (_, i) => tokens[Number(i)] || "");
}

// How complete a profile feels, shown as a check list in the studio.
export function profileChecklist(p) {
  return [
    ["Profile photo", Boolean(p.photoURL)],
    ["A few words about you", Boolean(p.bio)],
    ["A little status", Boolean(p.status)],
    ["Interests", p.interests.length > 0],
    ["Pronouns", Boolean(p.pronouns)],
    ["Personal banner", Boolean(p.bannerURL) || p.banner !== "copper"],
    ["Profile badge", Boolean(p.badge)],
    ["Now playing", Boolean(p.nowPlaying)],
  ];
}
export const REACTIONS = {
  heart: "\u2764\ufe0f",
  fire: "\ud83d\udd25",
  laugh: "\ud83d\ude02",
  wow: "\ud83d\ude2e",
  sad: "\ud83e\udd7a",
  clap: "\ud83d\udc4f",
  coin: "\ud83e\ude99",
};
