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
import { ref, uploadBytes } from "firebase/storage";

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
    storage: {
      host: "127.0.0.1",
      port: 9199,
      rules: readFileSync("storage.rules", "utf8"),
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
test("attachments require membership, ownership, safe types and size", async () => {
  const bob = env.authenticatedContext("bob").storage(),
    eve = env.authenticatedContext("eve").storage();
  await assertSucceeds(
    uploadBytes(
      ref(bob, "ardy/lounge/bob/test/photo.png"),
      new Uint8Array([1, 2, 3]),
      { contentType: "image/png" },
    ),
  );
  await assertFails(
    uploadBytes(
      ref(bob, "ardy/lounge/alice/test/photo.png"),
      new Uint8Array([1, 2, 3]),
      { contentType: "image/png" },
    ),
  );
  await assertFails(
    uploadBytes(
      ref(bob, "ardy/lounge/bob/test/script.html"),
      new Uint8Array([1, 2, 3]),
      { contentType: "text/html" },
    ),
  );
  await assertFails(
    uploadBytes(
      ref(eve, "ardy/private/eve/test/photo.png"),
      new Uint8Array([1, 2, 3]),
      { contentType: "image/png" },
    ),
  );
});
test("profile images require authentication, ownership, image MIME and size limits", async () => {
  const bob = env.authenticatedContext("bob").storage(),
    alice = env.authenticatedContext("alice").storage(),
    guest = env.unauthenticatedContext().storage();
  const bytes = new Uint8Array([1, 2, 3]);
  await assertSucceeds(
    uploadBytes(ref(bob, "ardy-profiles/bob/avatar/photo.webp"), bytes, {
      contentType: "image/webp",
    }),
  );
  await assertSucceeds(
    uploadBytes(ref(bob, "ardy-profiles/bob/banner/photo.webp"), bytes, {
      contentType: "image/webp",
    }),
  );
  await assertFails(
    uploadBytes(ref(alice, "ardy-profiles/bob/avatar/other.webp"), bytes, {
      contentType: "image/webp",
    }),
  );
  await assertFails(
    uploadBytes(ref(guest, "ardy-profiles/bob/avatar/guest.webp"), bytes, {
      contentType: "image/webp",
    }),
  );
  await assertFails(
    uploadBytes(ref(bob, "ardy-profiles/bob/avatar/script.svg"), bytes, {
      contentType: "image/svg+xml",
    }),
  );
  await assertFails(
    uploadBytes(ref(bob, "ardy-profiles/bob/admin/photo.webp"), bytes, {
      contentType: "image/webp",
    }),
  );
  await assertFails(
    uploadBytes(
      ref(bob, "ardy-profiles/bob/banner/huge.webp"),
      new Uint8Array(5 * 1024 * 1024 + 1),
      { contentType: "image/webp" },
    ),
  );
});
