import { test } from "node:test";
import assert from "node:assert/strict";
import {
  safeURL,
  esc,
  normalizeProfile,
  normalizePreferences,
  richText,
  searchMessages,
  FRAMES,
} from "../src/utils.js";
import {
  ENGINE_EFFECTS,
  FRAME_EFFECTS,
  BANNER_EFFECTS,
} from "../src/fx-engine.js";

test("URLs reject executable protocols, credentials and non-HTTPS websites", () => {
  for (const value of [
    "javascript:alert(1)",
    "data:image/svg+xml,x",
    "https://name:password@example.com",
    "http://example.com",
  ])
    assert.equal(safeURL(value, { local: false }), "");
  assert.equal(
    safeURL("https://example.com/a?b=c&d=e"),
    "https://example.com/a?b=c&d=e",
  );
  assert.equal(safeURL("blob:https://example.com/id"), "");
  assert.equal(
    safeURL("blob:https://example.com/id", { image: true }),
    "blob:https://example.com/id",
  );
});
test("old profiles get safe customization defaults without changing identity", () => {
  const p = normalizeProfile({
    uid: "alice",
    name: "Alice",
    photoURL: "",
    bio: "A hello.",
  });
  assert.equal(p.uid, "alice");
  assert.equal(p.banner, "copper");
  assert.equal(p.availability, "online");
  assert.deepEqual(p.interests, []);
  const malicious = normalizeProfile({
    accent: "red;display:none",
    banner: "url(javascript:x)",
    frame: "admin",
    website: "javascript:x",
    interests: ["A", "A", null, "x".repeat(100)],
  });
  assert.equal(malicious.accent, "#e8a17e");
  assert.equal(malicious.banner, "copper");
  assert.equal(malicious.frame, "ring");
  assert.equal(malicious.website, "");
  assert.deepEqual(malicious.interests, ["A", "x".repeat(24)]);
});
test("preferences normalize invalid persisted values", () => {
  const p = normalizePreferences({
    palette: "bad",
    fontSize: 2,
    motion: false,
    enterSend: false,
  });
  assert.equal(p.palette, "copper");
  assert.equal(p.fontSize, 16);
  assert.equal(p.motion, false);
  assert.equal(p.enterSend, false);
});
test("message formatting escapes HTML and supports nested safe links", () => {
  assert.equal(esc('<img onerror="x">'), "&lt;img onerror=&quot;x&quot;&gt;");
  assert.equal(
    richText("**Hello** `x < y` ~~old~~"),
    "<strong>Hello</strong> <code>x &lt; y</code> <s>old</s>",
  );
  const html = richText(
    "**https://example.com/?a=1&b=2** <script>alert(1)</script>",
  );
  assert.match(html, /<strong><a href="https:\/\/example.com\/\?a=1&amp;b=2"/);
  assert.doesNotMatch(html, /<script>/);
  assert.match(html, /&lt;script&gt;/);
});
const messages = [
  {
    id: "one",
    senderId: "alice",
    senderName: "Alice Chen",
    text: "Copper study https://example.com",
    sentAt: Date.parse("2026-10-01"),
    attachments: [],
    deleted: false,
  },
  {
    id: "two",
    senderId: "bob",
    senderName: "Bob Rivera",
    text: "A photo study",
    sentAt: Date.parse("2026-11-02"),
    attachments: [{ name: "coast.webp", type: "image/webp" }],
    deleted: false,
  },
  {
    id: "three",
    senderId: "alice",
    senderName: "Alice Chen",
    text: "Notes",
    sentAt: Date.parse("2026-11-03"),
    attachments: [{ name: "notes.txt", type: "text/plain" }],
    deleted: false,
  },
  {
    id: "gone",
    senderId: "alice",
    senderName: "Alice",
    text: "study",
    sentAt: Date.parse("2026-11-03"),
    attachments: [],
    deleted: true,
  },
];
test("search combines text, author, attachment and date filters", () => {
  assert.deepEqual(
    searchMessages(messages, " study ").map((m) => m.id),
    ["two", "one"],
  );
  assert.deepEqual(
    searchMessages(messages, "from:me after:2026-11-01", "all", "alice").map(
      (m) => m.id,
    ),
    ["three"],
  );
  assert.deepEqual(
    searchMessages(messages, 'from:"alice chen" has:link').map((m) => m.id),
    ["one"],
  );
  assert.deepEqual(
    searchMessages(messages, "coast", "images").map((m) => m.id),
    ["two"],
  );
  assert.deepEqual(
    searchMessages(messages, "", "files").map((m) => m.id),
    ["three"],
  );
  assert.deepEqual(
    searchMessages(messages, "before:2026-11-01").map((m) => m.id),
    ["one"],
  );
});

test("profile customisation fields are bounded and fall back safely", async () => {
  const { normalizeProfile, profileChecklist } =
    await import("../src/utils.js");
  const p = normalizeProfile({
    name: "Jay",
    badge: "b".repeat(40),
    cardStyle: "neon",
    effect: "embers",
    frame: "copper",
    nameStyle: "metal",
    nowPlaying: "Song",
    timeZone: "Not/AZone",
  });
  assert.equal(p.badge.length, 20);
  assert.equal(p.cardStyle, "glass");
  assert.equal(p.effect, "embers");
  assert.equal(p.frame, "copper");
  assert.equal(p.nameStyle, "metal");
  assert.equal(p.timeZone, "");
  assert.equal(
    normalizeProfile({ timeZone: "Europe/Dublin" }).timeZone,
    "Europe/Dublin",
  );
  assert.ok(
    profileChecklist(p).some(([label, ok]) => label === "Now playing" && ok),
  );
});

import {
  parseCommand,
  mentionsUser,
  youtubeId,
  groupedWith,
  dayLabel,
} from "../src/utils.js";
test("rich text: mentions, spoilers, code blocks and quotes stay escaped", () => {
  const html = richText(
    "hey @Ada Lovelace ||boo|| <b>\n```\n<x>\n```\n> quoted",
    {
      mentions: ["Ada Lovelace"],
      me: "Ada Lovelace",
    },
  );
  assert.match(html, /<span class="mention mention-me">@Ada Lovelace<\/span>/);
  assert.match(html, /class="spoiler"[^>]*>boo<\/span>/);
  assert.match(html, /<pre class="code-block">.*<code>&lt;x&gt;<\/code><\/pre>/);
  assert.match(html, /data-action="copy-code"/);
  assert.match(html, /<span class="quote-line">quoted<\/span>/);
  assert.doesNotMatch(html, /<b>/);
  assert.match(
    richText("see https://a.com/x_y_z ok"),
    /href="https:\/\/a.com\/x_y_z"/,
  );
});
test("slash commands", () => {
  assert.equal(parseCommand("/shrug fine").text, "fine ¯\\_(ツ)_/¯");
  assert.equal(
    parseCommand("/flip", () => 0.1).text,
    "🪙 flipped a copper coin: **Heads**",
  );
  assert.equal(
    parseCommand("/roll 2d6", () => 0.99).text,
    "🎲 rolled 2d6: **6 + 6 = 12**",
  );
  assert.ok(parseCommand("/roll banana").error);
  assert.deepEqual(parseCommand("/poll Lunch? | Soup | Salad | Soup").poll, {
    question: "Lunch?",
    options: ["Soup", "Salad"],
  });
  assert.ok(parseCommand("/poll Only | one").error);
  assert.equal(parseCommand("/spoiler it ends").text, "||it ends||");
  assert.equal(parseCommand("/unknown thing"), null);
  assert.equal(parseCommand("not a command"), null);
});
test("mentions, YouTube links, grouping and day labels", () => {
  assert.ok(mentionsUser("hi @everyone", "x"));
  assert.ok(mentionsUser("yo @Ada Lovelace!", "Ada Lovelace"));
  assert.ok(!mentionsUser("email ada@x.com", "Bob"));
  assert.equal(
    youtubeId("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=1"),
    "dQw4w9WgXcQ",
  );
  assert.equal(youtubeId("https://youtu.be/dQw4w9WgXcQ"), "dQw4w9WgXcQ");
  assert.equal(youtubeId("https://example.com/watch?v=dQw4w9WgXcQ"), "");
  const t = new Date(2026, 0, 2, 12).getTime();
  const a = { senderId: "a", sentAt: t };
  assert.ok(groupedWith(a, { senderId: "a", sentAt: t + 60000 }));
  assert.ok(!groupedWith(a, { senderId: "b", sentAt: t + 60000 }));
  assert.ok(!groupedWith(a, { senderId: "a", sentAt: t + 600000 }));
  assert.ok(!groupedWith(a, { senderId: "a", sentAt: t + 1000, poll: {} }));
  assert.equal(dayLabel(t, t + 3600000), "Today");
  assert.equal(dayLabel(t, t + 86400000), "Yesterday");
});

test("new WebGL finishes are valid frames and keep a shader each", () => {
  for (const frame of ["fire", "frost", "prism"]) {
    assert.ok(FRAMES.includes(frame));
    assert.equal(normalizeProfile({ frame }).frame, frame);
  }
  assert.equal(normalizeProfile({ frame: "lava" }).frame, "ring");
  for (const [frame, effect] of Object.entries(FRAME_EFFECTS))
    assert.ok(FRAMES.includes(frame), `${frame} is a known frame`);
  for (const effect of Object.values(FRAME_EFFECTS))
    assert.ok(ENGINE_EFFECTS.includes(effect), `${effect} has a shader`);
  for (const [id, effect] of Object.entries(BANNER_EFFECTS)) {
    assert.ok(["aurora", "embers"].includes(id));
    assert.ok(ENGINE_EFFECTS.includes(effect));
  }
  assert.ok(ENGINE_EFFECTS.includes("fire"), "cartoony fire shader exists");
  assert.equal(new Set(ENGINE_EFFECTS).size, ENGINE_EFFECTS.length);
});
