import { cacheGet, cacheSet } from "./firebase.js";
import { normalizePreferences } from "./utils.js";

let preferences = normalizePreferences();
const listeners = new Set();

export const getPreferences = () => ({ ...preferences });
export const onPreferences = (callback) => {
  listeners.add(callback);
  callback(getPreferences());
  return () => listeners.delete(callback);
};

function apply() {
  const root = document.documentElement;
  root.dataset.palette = preferences.palette;
  root.dataset.motion = preferences.motion ? "full" : "reduced";
  root.style.setProperty("--message-size", `${preferences.fontSize}px`);
  document.body.classList.toggle("compact", preferences.compact);
  const hint = document.querySelector("#send-key-hint");
  if (hint)
    hint.textContent = preferences.enterSend
      ? "Enter to send · Shift + Enter for a new line"
      : "Enter for a new line · use the send button";
  for (const listener of listeners) listener(getPreferences());
}

export async function setPreferences(next) {
  preferences = normalizePreferences({ ...preferences, ...next });
  apply();
  await cacheSet("device-preferences", preferences);
}

export async function loadPreferences() {
  const cached = await cacheGet("device-preferences");
  preferences = normalizePreferences(
    cached || { enterSend: !matchMedia("(pointer: coarse)").matches },
  );
  apply();
}
