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
export const FRAMES = [
  "none",
  "ring",
  "glow",
  "copper",
  "pulse",
  "aurora",
  "orbit",
  "comet",
  "nebula",
  "stardust",
  "fire",
  "frost",
  "prism",
];
export const NAME_STYLES = ["sans", "serif", "italic", "metal"];
export const EFFECTS = [
  "none",
  "aurora",
  "spotlight",
  "shimmer",
  "embers",
  "grain",
];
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
    notify: pick(p.notify, ["off", "mentions", "all"], "off"),
    sounds: p.sounds === true,
    celebrate: p.celebrate !== false,
    grouping: p.grouping !== false,
    clock24: p.clock24 === true,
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
const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// Formatting: **bold**, _italic_, ~~strike~~, `code`, ```blocks```, ||spoilers||,
// > quotes, links, and @mentions (pass known display names to highlight them).
export function richText(value, { mentions = [], me = "" } = {}) {
  const tokens = [];
  const keep = (html) => `\u0000${tokens.push(html) - 1}\u0000`;
  let escaped = esc(value).replace(
    /```(?:[a-z0-9+-]{1,20}\n)?([\s\S]+?)```|`([^`\n]+)`|https?:\/\/[^\s<*~`|]+/gi,
    (match, block, code) => {
      if (block != null)
        return keep(
          `<pre class="code-block"><button class="code-copy" type="button" data-action="copy-code" aria-label="Copy code"><i data-lucide="copy"></i><span>Copy</span></button><code>${block.replace(/^\n|\n$/g, "")}</code></pre>`,
        );
      if (code != null) return keep(`<code>${code}</code>`);
      const url = safeURL(
        match
          .replace(/&amp;/g, "&")
          .replace(/&quot;/g, '"')
          .replace(/&#39;/g, "'"),
      );
      return keep(
        url
          ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${match}</a>`
          : match,
      );
    },
  );
  const names = [...new Set(mentions.filter(Boolean).map((n) => esc(n)))]
    .sort((a, b) => b.length - a.length)
    .map(escapeRegExp);
  const mine = esc(me).toLowerCase();
  const mentionRe = new RegExp(
    `(^|[\\s(])@(everyone|here${names.length ? "|" + names.join("|") : ""})(?![\\p{L}\\p{N}])`,
    "giu",
  );
  escaped = escaped.replace(mentionRe, (_, lead, name) => {
    const self =
      ["everyone", "here"].includes(name.toLowerCase()) ||
      (mine && name.toLowerCase() === mine);
    return `${lead}${keep(`<span class="mention${self ? " mention-me" : ""}">@${name}</span>`)}`;
  });
  escaped = escaped
    .replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[\s(])_([^_\n]+)_(?=$|[\s).,!?])/g, "$1<em>$2</em>")
    .replace(/~~([^~\n]+)~~/g, "<s>$1</s>")
    .replace(
      /\|\|([^|\n]+)\|\|/g,
      '<span class="spoiler" role="button" tabindex="0" aria-label="Hidden spoiler, select to reveal">$1</span>',
    )
    .replace(/(^|\n)&gt; ?([^\n]*)/g, '$1<span class="quote-line">$2</span>');
  return escaped.replace(
    /\u0000(\d+)\u0000/g,
    (_, i) => tokens[Number(i)] || "",
  );
}
export function mentionsUser(text, name) {
  const t = String(text || "").toLowerCase();
  if (/(^|\s)@(everyone|here)\b/.test(t)) return true;
  return !!name && t.includes("@" + String(name).toLowerCase());
}
export function youtubeId(text) {
  const m = String(text || "").match(
    /https?:\/\/(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?(?:[^\s]*&)?v=|shorts\/|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/,
  );
  return m ? m[1] : "";
}
export const dayKey = (time) => {
  const d = new Date(time || 0);
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
};
export function dayLabel(time, now = Date.now()) {
  const key = dayKey(time);
  if (key === dayKey(now)) return "Today";
  if (key === dayKey(now - 86400000)) return "Yesterday";
  return new Date(time).toLocaleDateString([], {
    weekday: "long",
    month: "long",
    day: "numeric",
    ...(new Date(time).getFullYear() !== new Date(now).getFullYear()
      ? { year: "numeric" }
      : {}),
  });
}
// Consecutive messages from one person within 5 minutes read as one block.
export function groupedWith(prev, m) {
  return (
    !!prev &&
    prev.senderId === m.senderId &&
    !prev.deleted &&
    !m.deleted &&
    !m.reply &&
    !m.poll &&
    !prev.poll &&
    m.sentAt - prev.sentAt < 300000 &&
    dayKey(prev.sentAt) === dayKey(m.sentAt)
  );
}
export const SLASH_COMMANDS = [
  ["shrug", "Append ¯\\_(ツ)_/¯", "/shrug [message]"],
  ["tableflip", "(╯°□°)╯︵ ┻━┻", "/tableflip [message]"],
  ["unflip", "┬─┬ノ( º _ ºノ)", "/unflip [message]"],
  ["lenny", "( ͡° ͜ʖ ͡°)", "/lenny [message]"],
  ["me", "Say something in third person", "/me waves hello"],
  ["spoiler", "Hide the message behind a spoiler", "/spoiler the ending"],
  ["flip", "Flip a copper coin", "/flip"],
  ["roll", "Roll dice, like 2d6", "/roll 2d6"],
  ["poll", "Start a poll", "/poll Question? | Option | Option"],
  ["shout", "SAY IT LOUD", "/shout hello"],
];
// Turns a slash command into message fields. Returns null when not a command.
export function parseCommand(input, random = Math.random) {
  const m = String(input).match(/^\/([a-z]+)(?:\s+([\s\S]*))?$/i);
  if (!m) return null;
  const name = m[1].toLowerCase();
  const rest = (m[2] || "").trim();
  const join = (face) => ({ text: rest ? `${rest} ${face}` : face });
  switch (name) {
    case "shrug":
      return join("¯\\_(ツ)_/¯");
    case "tableflip":
      return join("(╯°□°)╯︵ ┻━┻");
    case "unflip":
      return join("┬─┬ノ( º _ ºノ)");
    case "lenny":
      return join("( ͡° ͜ʖ ͡°)");
    case "me":
      return rest ? { text: `/me ${rest}` } : { error: "Try /me waves hello" };
    case "spoiler":
      return rest
        ? { text: `||${rest.replace(/\|/g, "")}||` }
        : { error: "Add something to hide, like /spoiler the ending" };
    case "shout":
      return rest
        ? { text: `**${rest.toUpperCase()}**` }
        : { error: "Try /shout hello" };
    case "flip":
      return {
        text: `🪙 flipped a copper coin: **${random() < 0.5 ? "Heads" : "Tails"}**`,
      };
    case "roll": {
      const dice = (rest || "1d6").match(/^(\d{1,2})?d(\d{1,4})$/i);
      if (!dice) return { error: "Try /roll 2d6 (up to 20 dice)" };
      const count = Math.min(20, Math.max(1, Number(dice[1] || 1)));
      const sides = Math.min(1000, Math.max(2, Number(dice[2])));
      const rolls = Array.from(
        { length: count },
        () => 1 + Math.floor(random() * sides),
      );
      const total = rolls.reduce((a, b) => a + b, 0);
      return {
        text: `🎲 rolled ${count}d${sides}: **${count > 1 ? rolls.join(" + ") + " = " + total : total}**`,
      };
    }
    case "poll": {
      const parts = rest
        .split("|")
        .map((x) => x.trim())
        .filter(Boolean);
      if (parts.length < 3)
        return { error: "Try /poll Pizza tonight? | Yes | No" };
      return {
        text: "",
        poll: {
          question: parts[0].slice(0, 200),
          options: [
            ...new Set(parts.slice(1).map((o) => o.slice(0, 80))),
          ].slice(0, 6),
        },
      };
    }
    default:
      return null;
  }
}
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
