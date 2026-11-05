import { before, after, test } from "node:test";
import { readFileSync } from "node:fs";
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} from "@firebase/rules-unit-testing";
import {
  doc,
  setDoc,
  getDoc,
  getDocs,
  updateDoc,
  deleteDoc,
  collection,
  query,
  where,
} from "firebase/firestore";
import { Bytes } from "firebase/firestore";

let env;
const profile = (uid) => ({ uid, name: uid, photoURL: "", bio: "" });
const message = (uid, text = "Hello") => ({
  senderId: uid,
  senderName: uid,
  senderPhoto: "",
  text,
  sentAt: Date.now(),
  attachments: [],
  reply: null,
  deleted: false,
});
const member = (uid) => ({
  uid,
  name: uid,
  photoURL: "",
  lastSeen: Date.now(),
  typingAt: 0,
  typingChannel: "general",
});
const group = {
  name: "Private circle",
  description: "Test space",
  ownerId: "alice",
  public: false,
  type: "group",
  memberIds: [],
  inviteCode: "private-invite-code-123456",
};
before(async () => {
  env = await initializeTestEnvironment({
    projectId: "ardy-chat",
    firestore: {
      host: "127.0.0.1",
      port: 8080,
      rules: readFileSync("firestore.rules", "utf8"),
    },
  });
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, "ardyRooms/lounge"), {
      ...group,
      name: "The Lounge",
      public: true,
      type: "community",
      ownerId: "alice",
      inviteCode: "",
    });
    await setDoc(doc(db, "ardyRooms/private"), group);
    await setDoc(doc(db, "ardyInvites/private-invite-code-123456"), {
      roomId: "private",
      roomName: group.name,
      ownerId: "alice",
      active: true,
    });
    await setDoc(doc(db, "ardyRooms/private/members/alice"), member("alice"));
    await setDoc(doc(db, "ardyUsers/alice"), profile("alice"));
    await setDoc(doc(db, "ardyUsers/bob"), profile("bob"));
    await setDoc(
      doc(db, "ardyRooms/lounge/channels/general/messages/welcome"),
      message("alice"),
    );
  });
});
after(async () => {
  await env?.cleanup();
});
test("guests cannot read conversations or write profiles", async () => {
  const db = env.unauthenticatedContext().firestore();
  await assertFails(
    getDoc(doc(db, "ardyRooms/lounge/channels/general/messages/welcome")),
  );
  await assertFails(setDoc(doc(db, "ardyUsers/alice"), profile("alice")));
});
test("signed-in users can read and send public messages", async () => {
  const db = env.authenticatedContext("bob").firestore();
  await assertSucceeds(
    getDoc(doc(db, "ardyRooms/lounge/channels/general/messages/welcome")),
  );
  await assertSucceeds(
    setDoc(
      doc(db, "ardyRooms/lounge/channels/general/messages/bob-msg"),
      message("bob"),
    ),
  );
});
test("sender impersonation, oversize messages and unsafe URLs are rejected", async () => {
  const db = env.authenticatedContext("bob").firestore();
  await assertFails(
    setDoc(
      doc(db, "ardyRooms/lounge/channels/general/messages/spoof"),
      message("alice"),
    ),
  );
  await assertFails(
    setDoc(
      doc(db, "ardyRooms/lounge/channels/general/messages/long"),
      message("bob", "x".repeat(4001)),
    ),
  );
  await assertFails(
    setDoc(doc(db, "ardyRooms/lounge/channels/general/messages/unsafe"), {
      ...message("bob"),
      attachments: [
        {
          url: "javascript:alert(1)",
          name: "test",
          path: "ardy/lounge/bob/x/file",
          type: "image/png",
          size: 42,
        },
      ],
    }),
  );
});
test("only authors can edit or tombstone their message; identity is immutable", async () => {
  const bob = env.authenticatedContext("bob").firestore(),
    alice = env.authenticatedContext("alice").firestore();
  const path = "ardyRooms/lounge/channels/general/messages/bob-msg";
  await assertFails(
    updateDoc(doc(alice, path), { text: "Replaced", editedAt: Date.now() }),
  );
  await assertFails(
    updateDoc(doc(bob, path), { senderName: "Admin", editedAt: Date.now() }),
  );
  await assertSucceeds(
    updateDoc(doc(bob, path), { text: "Edited", editedAt: Date.now() }),
  );
  await assertSucceeds(
    updateDoc(doc(bob, path), {
      text: "",
      attachments: [],
      deleted: true,
      editedAt: Date.now(),
    }),
  );
});
test("private room requires membership and a valid active invite", async () => {
  const db = env.authenticatedContext("bob").firestore();
  await assertFails(getDoc(doc(db, "ardyRooms/private")));
  await assertFails(
    setDoc(doc(db, "ardyRooms/private/members/bob"), {
      ...member("bob"),
      inviteCode: "wrong-invite-code-12345",
    }),
  );
  await assertSucceeds(
    setDoc(doc(db, "ardyRooms/private/members/bob"), {
      ...member("bob"),
      inviteCode: group.inviteCode,
    }),
  );
  // A member document can carry the member's animated avatar finish.
  await assertSucceeds(
    setDoc(doc(db, "ardyRooms/private/members/bob"), {
      ...member("bob"),
      frame: "aurora",
    }),
  );
  await assertFails(
    setDoc(doc(db, "ardyRooms/private/members/bob"), {
      ...member("bob"),
      frame: "sparkles",
    }),
  );
  await assertSucceeds(getDoc(doc(db, "ardyRooms/private")));
  await assertSucceeds(
    setDoc(
      doc(db, "ardyRooms/private/channels/general/messages/private-bob"),
      message("bob"),
    ),
  );
  const outsider = env.authenticatedContext("eve").firestore();
  await assertFails(
    getDoc(
      doc(outsider, "ardyRooms/private/channels/general/messages/private-bob"),
    ),
  );
  await assertFails(
    setDoc(doc(outsider, "ardyUsers/eve/rooms/private"), {
      roomId: "private",
      name: "Private",
      type: "group",
    }),
  );
});
test("invite collection cannot be enumerated or changed by members", async () => {
  const db = env.authenticatedContext("bob").firestore();
  await assertFails(getDocs(collection(db, "ardyInvites")));
  await assertFails(
    updateDoc(doc(db, "ardyInvites", group.inviteCode), { active: false }),
  );
});
test("profiles and bookmarks are owner-writable; emails cannot leak", async () => {
  const db = env.authenticatedContext("bob").firestore();
  await assertFails(setDoc(doc(db, "ardyUsers/alice"), profile("alice")));
  await assertFails(
    setDoc(doc(db, "ardyUsers/bob"), {
      ...profile("bob"),
      email: "private@example.com",
    }),
  );
  await assertSucceeds(setDoc(doc(db, "ardyUsers/bob"), profile("bob")));
  await assertFails(getDocs(collection(db, "ardyUsers/alice/saved")));
});
test("custom profiles are additive, bounded, safe and owner-writable", async () => {
  const db = env.authenticatedContext("bob").firestore();
  const rich = {
    ...profile("bob"),
    pronouns: "he/him",
    status: "Working on a photo essay",
    availability: "busy",
    bio: "b".repeat(500),
    location: "Dublin",
    website: "https://example.com",
    interests: ["Music", "Photography"],
    accent: "#e8a17e",
    banner: "ocean",
    bannerURL: "",
    avatarShape: "squircle",
    frame: "glow",
    nameStyle: "serif",
    effect: "aurora",
  };
  await assertSucceeds(setDoc(doc(db, "ardyUsers/bob"), rich));
  await assertSucceeds(
    setDoc(doc(db, "ardyUsers/bob"), {
      ...rich,
      frame: "nebula",
    }),
  );
  await assertSucceeds(
    setDoc(doc(db, "ardyUsers/bob"), {
      ...rich,
      banner: "sunset",
      frame: "copper",
      nameStyle: "italic",
      effect: "embers",
      badge: "Night owl",
      cardStyle: "outline",
      nowPlaying: "Nils Frahm — Says",
      timeZone: "Europe/Dublin",
    }),
  );
  for (const invalid of [
    { role: "admin" },
    { email: "private@example.com" },
    { accent: "red;display:none" },
    { website: "javascript:alert(1)" },
    { availability: "admin" },
    { banner: "url(x)" },
    { bio: "b".repeat(501) },
    { interests: Array(7).fill("Music") },
    { interests: ["x".repeat(25)] },
    { interests: [42] },
    { badge: "b".repeat(21) },
    { cardStyle: "neon" },
    { frame: "laser" },
    { nowPlaying: "n".repeat(61) },
    { timeZone: "Europe/Dublin<script>" },
    { effect: "confetti" },
    { effect: "script" },
  ])
    await assertFails(
      setDoc(doc(db, "ardyUsers/bob"), { ...rich, ...invalid }),
    );
  await assertFails(
    setDoc(doc(db, "ardyUsers/alice"), { ...rich, uid: "alice" }),
  );
  // Old clients can still write their original contract.
  await assertSucceeds(setDoc(doc(db, "ardyUsers/bob"), profile("bob")));
  await assertSucceeds(
    setDoc(doc(db, "ardyRooms/lounge/members/bob"), {
      ...member("bob"),
      availability: "invisible",
      status: "Reading",
    }),
  );
});
test("DM discovery and calls are restricted to participants", async () => {
  const db = env.authenticatedContext("alice").firestore();
  const room = {
    ...group,
    name: "Direct message",
    type: "dm",
    memberIds: ["alice", "bob"],
    inviteCode: "",
    memberNames: { alice: "Alice", bob: "Bob" },
  };
  await assertSucceeds(setDoc(doc(db, "ardyRooms/dm_alice_bob"), room));
  await assertSucceeds(
    getDocs(
      query(
        collection(db, "ardyRooms"),
        where("memberIds", "array-contains", "alice"),
      ),
    ),
  );
  const call = {
    id: "test-call",
    roomId: "dm_alice_bob",
    toUid: "bob",
    fromUid: "alice",
    fromName: "Alice",
    video: false,
    createdAt: Date.now(),
    status: "ringing",
    offer: { type: "offer", sdp: "test offer" },
  };
  await assertSucceeds(setDoc(doc(db, "ardyCalls/test-call"), call));
  const bob = env.authenticatedContext("bob").firestore(),
    eve = env.authenticatedContext("eve").firestore();
  await assertSucceeds(
    getDocs(query(collection(bob, "ardyCalls"), where("toUid", "==", "bob"))),
  );
  await assertSucceeds(
    updateDoc(doc(bob, "ardyCalls/test-call"), {
      answer: { type: "answer", sdp: "test answer" },
      status: "accepted",
    }),
  );
  await assertFails(getDoc(doc(eve, "ardyCalls/test-call")));
  await assertFails(
    setDoc(doc(eve, "ardyCalls/test-call/candidates/eve"), {
      uid: "eve",
      candidate: "candidate",
    }),
  );
  await assertSucceeds(
    updateDoc(doc(db, "ardyCalls/test-call"), { status: "ended" }),
  );
});
test("reactions are scoped to the reacting user", async () => {
  const db = env.authenticatedContext("bob").firestore();
  await assertSucceeds(
    setDoc(
      doc(
        db,
        "ardyRooms/lounge/channels/general/messages/welcome/reactions/bob",
      ),
      { kind: "heart" },
    ),
  );
  const mine = doc(
    db,
    "ardyRooms/lounge/channels/general/messages/welcome/reactions/bob",
  );
  await assertSucceeds(setDoc(mine, { kind: "fire" }));
  await assertSucceeds(setDoc(mine, { kind: "coin" }));
  await assertFails(setDoc(mine, { kind: "poop" }));
  await assertFails(
    setDoc(
      doc(
        db,
        "ardyRooms/lounge/channels/general/messages/welcome/reactions/alice",
      ),
      { kind: "heart" },
    ),
  );
});
const MEDIA = "0123456789abcdef0123456789ABCDEF";
const mediaMeta = (uid, extra = {}) => ({
  ownerId: uid,
  type: "image/gif",
  name: "party.gif",
  size: 3,
  chunks: 1,
  createdAt: Date.now(),
  ...extra,
});
const chunk = (n = 3) => ({ data: Bytes.fromUint8Array(new Uint8Array(n)) });
test("free-plan media: owners create chunked files; safe types and sizes only", async () => {
  const bob = env.authenticatedContext("bob").firestore(),
    alice = env.authenticatedContext("alice").firestore(),
    guest = env.unauthenticatedContext().firestore();
  await assertSucceeds(
    setDoc(doc(bob, `ardyMedia/${MEDIA}`), mediaMeta("bob")),
  );
  await assertSucceeds(
    setDoc(doc(bob, `ardyMedia/${MEDIA}/chunks/0`), chunk()),
  );
  // Only declared chunk indexes, only the owner, never overwritten.
  await assertFails(setDoc(doc(bob, `ardyMedia/${MEDIA}/chunks/1`), chunk()));
  await assertFails(setDoc(doc(alice, `ardyMedia/${MEDIA}/chunks/0`), chunk()));
  await assertFails(setDoc(doc(bob, `ardyMedia/${MEDIA}/chunks/0`), chunk(4)));
  await assertFails(
    setDoc(doc(bob, `ardyMedia/${MEDIA}`), mediaMeta("bob", { size: 9 })),
  );
  await assertFails(
    setDoc(doc(bob, `ardyMedia/${MEDIA}/chunks/0x`), { data: "not-bytes" }),
  );
  // Anyone with the exact link can read; nobody can list.
  await assertSucceeds(getDoc(doc(guest, `ardyMedia/${MEDIA}`)));
  await assertSucceeds(getDoc(doc(guest, `ardyMedia/${MEDIA}/chunks/0`)));
  await assertFails(getDocs(collection(guest, "ardyMedia")));
  await assertFails(getDocs(collection(alice, `ardyMedia/${MEDIA}/chunks`)));
  const other = "x".repeat(32);
  await assertFails(setDoc(doc(guest, `ardyMedia/${other}`), mediaMeta("bob")));
  await assertFails(setDoc(doc(alice, `ardyMedia/${other}`), mediaMeta("bob")));
  await assertFails(
    setDoc(
      doc(bob, `ardyMedia/${other}`),
      mediaMeta("bob", { type: "text/html" }),
    ),
  );
  await assertFails(
    setDoc(
      doc(bob, `ardyMedia/${other}`),
      mediaMeta("bob", { type: "image/svg+xml" }),
    ),
  );
  // Documents and archives are welcome alongside photos, video and audio.
  const types = [
    "application/zip",
    "application/vnd.rar",
    "application/x-7z-compressed",
    "application/pdf",
    "application/json",
    "application/octet-stream",
    "text/markdown",
    "text/csv",
    "video/x-matroska",
    "audio/flac",
  ];
  for (const [i, type] of types.entries())
    await assertSucceeds(
      setDoc(
        doc(bob, `ardyMedia/${String(i).padStart(32, "0")}`),
        mediaMeta("bob", { type }),
      ),
    );
  // Hundreds of megabytes: up to 512 MB across up to 560 chunks.
  const big = "b".repeat(32);
  await assertSucceeds(
    setDoc(
      doc(bob, `ardyMedia/${big}`),
      mediaMeta("bob", {
        type: "video/mp4",
        name: "holiday-edit.mp4",
        size: 500 * 1024 * 1024,
        chunks: 530,
      }),
    ),
  );
  await assertSucceeds(
    setDoc(doc(bob, `ardyMedia/${big}/chunks/529`), chunk()),
  );
  await assertFails(
    setDoc(doc(bob, `ardyMedia/${big}/chunks/530`), chunk()),
  );
  await assertFails(
    setDoc(
      doc(bob, `ardyMedia/${other}`),
      mediaMeta("bob", { size: 512 * 1024 * 1024 + 1, chunks: 560 }),
    ),
  );
  await assertFails(
    setDoc(doc(bob, `ardyMedia/${other}`), mediaMeta("bob", { chunks: 561 })),
  );
  await assertFails(setDoc(doc(bob, "ardyMedia/short"), mediaMeta("bob")));
  // Owners can free their media; others cannot.
  await assertFails(deleteDoc(doc(alice, `ardyMedia/${MEDIA}/chunks/0`)));
  await assertFails(deleteDoc(doc(alice, `ardyMedia/${MEDIA}`)));
  await assertSucceeds(deleteDoc(doc(bob, `ardyMedia/${MEDIA}/chunks/0`)));
  await assertSucceeds(deleteDoc(doc(bob, `ardyMedia/${MEDIA}`)));
});
test("messages accept Ardy media links but not arbitrary hosts", async () => {
  const db = env.authenticatedContext("bob").firestore();
  const attachment = (url, overrides = {}) => ({
    path: "ardy/lounge/bob/m1/party.gif",
    url,
    name: "party.gif",
    type: "image/gif",
    size: 1200,
    ...overrides,
  });
  await assertSucceeds(
    setDoc(doc(db, "ardyRooms/lounge/channels/general/messages/media-ok"), {
      ...message("bob", ""),
      attachments: [
        attachment(
          `https://ardy03851-bit.github.io/ardy-chat-web/ardy-media/${MEDIA}`,
        ),
      ],
    }),
  );
  await assertFails(
    setDoc(doc(db, "ardyRooms/lounge/channels/general/messages/media-bad"), {
      ...message("bob", ""),
      attachments: [
        attachment(`https://evil.example/ardy-chat-web/ardy-media/${MEDIA}`),
      ],
    }),
  );
  // Eight attachments per message, each up to 512 MB.
  const many = Array.from({ length: 8 }, (_, i) =>
    attachment(
      `https://ardy03851-bit.github.io/ardy-chat-web/ardy-media/${MEDIA}`,
      { name: `part-${i + 1}.zip`, type: "application/zip", size: 100 * 1024 * 1024 },
    ),
  );
  await assertSucceeds(
    setDoc(doc(db, "ardyRooms/lounge/channels/general/messages/media-many"), {
      ...message("bob", ""),
      attachments: many,
    }),
  );
  await assertFails(
    setDoc(
      doc(db, "ardyRooms/lounge/channels/general/messages/media-too-many"),
      {
        ...message("bob", ""),
        attachments: [
          ...many,
          attachment(
            `https://ardy03851-bit.github.io/ardy-chat-web/ardy-media/${MEDIA}`,
          ),
        ],
      },
    ),
  );
});

test("role badges are readable by members but only assignable from the console", async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), "ardyRoles/alice"), {
      badges: ["owner"],
    });
    await setDoc(doc(ctx.firestore(), "ardyBadges/artist"), {
      label: "Artist",
    });
  });
  const bob = env.authenticatedContext("bob").firestore();
  await assertSucceeds(getDocs(collection(bob, "ardyRoles")));
  await assertSucceeds(getDoc(doc(bob, "ardyBadges/artist")));
  await assertFails(setDoc(doc(bob, "ardyRoles/bob"), { badges: ["owner"] }));
  await assertFails(updateDoc(doc(bob, "ardyRoles/alice"), { badges: [] }));
  await assertFails(deleteDoc(doc(bob, "ardyRoles/alice")));
  await assertFails(setDoc(doc(bob, "ardyBadges/owner"), { label: "Mine" }));
  const alice = env.authenticatedContext("alice").firestore();
  await assertFails(
    setDoc(doc(alice, "ardyRoles/alice"), { badges: ["owner", "developer"] }),
  );
  const guest = env.unauthenticatedContext().firestore();
  await assertFails(getDocs(collection(guest, "ardyRoles")));
});

const pollMsg = (uid, options = ["Pizza", "Tacos"], extra = {}) => ({
  ...message(uid, ""),
  poll: { question: "Dinner?", options, ...extra },
});
test("polls are validated and votes are one-per-person within range", async () => {
  const bob = env.authenticatedContext("bob").firestore();
  const base = "ardyRooms/lounge/channels/general/messages";
  await assertSucceeds(setDoc(doc(bob, `${base}/poll-1`), pollMsg("bob")));
  await assertFails(
    setDoc(doc(bob, `${base}/poll-2`), pollMsg("bob", ["Only one"])),
  );
  await assertFails(
    setDoc(
      doc(bob, `${base}/poll-3`),
      pollMsg("bob", ["1", "2", "3", "4", "5", "6", "7"]),
    ),
  );
  await assertFails(
    setDoc(
      doc(bob, `${base}/poll-4`),
      pollMsg("bob", ["a", "b"], { secret: true }),
    ),
  );
  await assertFails(
    setDoc(doc(bob, `${base}/poll-5`), pollMsg("bob", ["a", "x".repeat(81)])),
  );
  const carol = env.authenticatedContext("carol").firestore();
  await assertSucceeds(
    setDoc(doc(carol, `${base}/poll-1/votes/carol`), { option: 1 }),
  );
  await assertSucceeds(
    setDoc(doc(carol, `${base}/poll-1/votes/carol`), { option: 0 }),
  );
  await assertFails(
    setDoc(doc(carol, `${base}/poll-1/votes/carol`), { option: 2 }),
  );
  await assertFails(
    setDoc(doc(carol, `${base}/poll-1/votes/carol`), { option: "0" }),
  );
  await assertFails(
    setDoc(doc(carol, `${base}/poll-1/votes/bob`), { option: 0 }),
  );
  await assertFails(
    setDoc(doc(carol, `${base}/welcome/votes/carol`), { option: 0 }),
  );
  await assertSucceeds(getDocs(collection(carol, `${base}/poll-1/votes`)));
  await assertSucceeds(deleteDoc(doc(carol, `${base}/poll-1/votes/carol`)));
});
test("pins: owners, staff badges and DM participants only", async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), "ardyRoles/dave"), {
      badges: ["moderator"],
    });
    await setDoc(doc(ctx.firestore(), "ardyRoles/erin"), {
      badges: ["supporter"],
    });
  });
  const pin = (by, id = "welcome") => ({
    messageId: id,
    channel: "general",
    text: "Hello",
    senderName: "alice",
    senderId: "alice",
    pinnedBy: by,
    pinnedAt: Date.now(),
  });
  const path = "ardyRooms/lounge/pins/general_welcome";
  const bob = env.authenticatedContext("bob").firestore();
  const erin = env.authenticatedContext("erin").firestore();
  const dave = env.authenticatedContext("dave").firestore();
  const alice = env.authenticatedContext("alice").firestore();
  await assertFails(setDoc(doc(bob, path), pin("bob")));
  await assertFails(setDoc(doc(erin, path), pin("erin")));
  await assertFails(setDoc(doc(dave, path), pin("alice")));
  await assertFails(
    setDoc(doc(dave, "ardyRooms/lounge/pins/general_other"), pin("dave")),
  );
  await assertFails(
    setDoc(
      doc(dave, "ardyRooms/lounge/pins/general_missing"),
      pin("dave", "missing"),
    ),
  );
  await assertSucceeds(setDoc(doc(dave, path), pin("dave")));
  await assertSucceeds(getDocs(collection(bob, "ardyRooms/lounge/pins")));
  await assertFails(deleteDoc(doc(bob, path)));
  await assertSucceeds(deleteDoc(doc(alice, path)));
  await assertSucceeds(setDoc(doc(alice, path), pin("alice")));
});
test("moderators can remove others' messages only as a tombstone", async () => {
  const base = "ardyRooms/lounge/channels/general/messages";
  const bob = env.authenticatedContext("bob").firestore();
  await assertSucceeds(
    setDoc(doc(bob, `${base}/to-remove`), message("bob", "rude")),
  );
  const dave = env.authenticatedContext("dave").firestore();
  const erin = env.authenticatedContext("erin").firestore();
  const tomb = (by) => ({
    text: "",
    deleted: true,
    attachments: [],
    editedAt: Date.now(),
    removedBy: by,
  });
  await assertFails(updateDoc(doc(erin, `${base}/to-remove`), tomb("erin")));
  await assertFails(
    updateDoc(doc(dave, `${base}/to-remove`), {
      ...tomb("dave"),
      text: "edited by mod",
    }),
  );
  await assertFails(updateDoc(doc(dave, `${base}/to-remove`), tomb("bob")));
  await assertFails(
    updateDoc(doc(dave, `${base}/to-remove`), {
      ...tomb("dave"),
      senderName: "x",
    }),
  );
  await assertSucceeds(updateDoc(doc(dave, `${base}/to-remove`), tomb("dave")));
});

test("push topics: owner-only writes with a strict shape", async () => {
  const topic = "ardy-" + "a".repeat(24);
  const good = {
    topic,
    mode: "mentions",
    preview: true,
    updatedAt: Date.now(),
  };
  const alice = env.authenticatedContext("alice").firestore();
  const bob = env.authenticatedContext("bob").firestore();
  const guest = env.unauthenticatedContext().firestore();
  await assertSucceeds(setDoc(doc(alice, "ardyPush/alice"), good));
  await assertSucceeds(getDoc(doc(bob, "ardyPush/alice")));
  await assertFails(getDoc(doc(guest, "ardyPush/alice")));
  await assertFails(getDocs(collection(bob, "ardyPush")));
  await assertFails(setDoc(doc(bob, "ardyPush/alice"), good));
  await assertFails(deleteDoc(doc(bob, "ardyPush/alice")));
  await assertFails(
    setDoc(doc(alice, "ardyPush/alice"), { ...good, topic: "public" }),
  );
  await assertFails(
    setDoc(doc(alice, "ardyPush/alice"), { ...good, mode: "spam" }),
  );
  await assertFails(
    setDoc(doc(alice, "ardyPush/alice"), { ...good, extra: 1 }),
  );
  await assertSucceeds(deleteDoc(doc(alice, "ardyPush/alice")));
});
