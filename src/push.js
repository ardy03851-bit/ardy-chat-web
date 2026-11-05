// Real push notifications on the free Spark plan.
//
// Apple and Google only accept Web Push requests from a server that holds a
// signing key, and the Spark plan has no server. ntfy.sh is a free, open
// source push relay that needs no account: Ardy posts to a private topic,
// and ntfy delivers it through APNs / FCM / Web Push to the ntfy app (or the
// ntfy home screen web app on iPad and iPhone, iOS 16.4+), even when the
// device is locked.
import { doc, getDoc } from "firebase/firestore";
import { auth, db, write } from "./firebase.js";

export const PUSH_SERVER = "https://ntfy.sh";
const TOPIC = /^ardy-[A-Za-z0-9]{24}$/;
const cache = new Map(); // uid -> { at, value }
const TTL = 5 * 60 * 1000;

export function newTopic() {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  const abc = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  return "ardy-" + [...bytes].map((b) => abc[b % abc.length]).join("");
}

export function validPush(value) {
  return Boolean(
    value &&
    TOPIC.test(value.topic || "") &&
    ["mentions", "all"].includes(value.mode),
  );
}

export async function getPush(userId, { fresh = false } = {}) {
  const hit = cache.get(userId);
  if (!fresh && hit && Date.now() - hit.at < TTL) return hit.value;
  let value = null;
  try {
    const snap = await getDoc(doc(db, "ardyPush", userId));
    value = snap.exists() ? snap.data() : null;
  } catch {}
  cache.set(userId, { at: Date.now(), value });
  return value;
}

export async function savePush(value) {
  const userId = auth.currentUser?.uid;
  if (!userId) throw new Error("Sign in first.");
  if (!value) {
    await write(`ardyPush/${userId}`, null, { remove: true });
    cache.set(userId, { at: Date.now(), value: null });
    return null;
  }
  const data = {
    topic: value.topic,
    mode: value.mode,
    preview: Boolean(value.preview),
    updatedAt: Date.now(),
  };
  await write(`ardyPush/${userId}`, data);
  cache.set(userId, { at: Date.now(), value: data });
  return data;
}

export function appLink(roomId, channel) {
  const url = new URL(import.meta.env.BASE_URL || "./", location.href);
  if (roomId) url.searchParams.set("room", roomId);
  if (channel) url.searchParams.set("channel", channel);
  return url.href;
}

export async function publish(topic, { title, message, click, tags }) {
  if (!TOPIC.test(topic)) return false;
  const response = await fetch(PUSH_SERVER + "/", {
    method: "POST",
    body: JSON.stringify({
      topic,
      title: String(title).slice(0, 120),
      message: String(message).slice(0, 400),
      click,
      tags: tags || ["speech_balloon"],
      icon: new URL(
        `${import.meta.env.BASE_URL || "./"}icons/icon-192.png`,
        location.href,
      ).href,
    }),
  });
  return response.ok;
}

export function sendTest(topic) {
  return publish(topic, {
    title: "Ardy is connected",
    message:
      "This device will now get Ardy notifications, even when it's locked.",
    click: appLink(),
    tags: ["tada"],
  });
}

// Called by the sender after a message is written. Fire and forget.
export async function fanOut({
  room,
  roomId,
  channel,
  members,
  senderId,
  senderName,
  text,
  poll,
  hasAttachments,
  mentioned,
}) {
  try {
    const everyone = /(^|\s)@(everyone|here)\b/i.test(text || "");
    let ids;
    if (room?.type === "dm") ids = (room.memberIds || []).slice(0, 2);
    else ids = members.map((m) => m.id || m.uid);
    ids = [...new Set(ids)].filter((id) => id && id !== senderId).slice(0, 60);
    const busy = new Set(
      members
        .filter((m) => m.availability === "busy")
        .map((m) => m.id || m.uid),
    );
    const where = room?.type === "dm" ? "" : ` in #${channel}`;
    const body = poll
      ? `📊 ${poll.question}`
      : (text || (hasAttachments ? "Sent an attachment" : ""))
          .replace(/^\/me /, senderName + " ")
          .replace(/\|\|[^|]+\|\|/g, "▒▒▒▒")
          .slice(0, 300);
    await Promise.all(
      ids.map(async (id) => {
        if (busy.has(id)) return;
        const push = await getPush(id);
        if (!validPush(push)) return;
        const direct =
          room?.type === "dm" || everyone || mentioned.includes(id);
        if (!direct && push.mode !== "all") return;
        const title =
          room?.type === "dm"
            ? senderName
            : mentioned.includes(id)
              ? `${senderName} mentioned you${where}`
              : `${senderName}${where}`;
        await publish(push.topic, {
          title: push.preview ? title : "Ardy",
          message: push.preview
            ? body || "New message"
            : "You have a new message.",
          click: appLink(roomId, channel),
        }).catch(() => {});
      }),
    );
  } catch {}
}
