# Ardy

A human-to-human chat app with a charcoal, copper, and blue-glass interface. Built as a static `index.html` app with modular JavaScript and CSS, Firebase, WebRTC, and a service worker.

**Public app:** [Open Ardy](https://ardy03851-bit.github.io/ardy-chat-web/)  
**Source code:** [ardy-chat-web](https://github.com/ardy03851-bit/ardy-chat-web)

The interface is published independently of Firebase activation. Check the production setup below before inviting people: the client configuration alone does not activate Google OAuth, live messages, or uploads.

## Features

- Google sign-in with actionable setup/cancellation errors.
- Signed-in public community with four text channels.
- Invite-only private spaces with replaceable invite links.
- Private one-to-one direct messages using Ardy friend IDs.
- Live messages, presence, typing indicators, replies, edits, deletion, heart reactions, and personal bookmarks.
- Up to four attachments per message, 10 MB per file; image previews, compression, shared-media view, drag-and-drop and paste.
- Foreground one-to-one WebRTC voice/video calls with microphone/camera controls.
- Read-only offline access to the latest 100 messages in each visited conversation.
- iPad-friendly responsive layouts, touch controls, PWA manifest, Home Screen icons, standalone mode, and safe-area support.
- Firestore/Storage security rules, emulator tests, and automated GitHub Pages deployment.

## Production Firebase setup

The Firebase client configuration is already included. It identifies the project; it does not enable Google sign-in, deploy security rules, or grant administrator access. Firebase web API keys are client identifiers, not service-account secrets. Never add service-account private keys to this repository.

1. Open https://console.firebase.google.com/project/ardy-chat/authentication/providers and enable **Google**. Choose the project’s support email.
2. In Authentication → Settings → Authorized domains, add **`ardy03851-bit.github.io`**. Do not include `https://` or `/ardy-chat-web/`. Firebase’s domain requirements are documented at https://firebase.google.com/docs/auth/faq-and-troubleshooting.
3. Ensure Cloud Firestore’s **`(default)`** database exists.
4. Publish `firestore.rules` in Firestore → Rules. This file exclusively grants access to Ardy-specific collections and denies unmatched paths. **If the same Firebase project serves other apps, merge the rules deliberately rather than replacing unrelated rules.**
5. Enable the Storage bucket **`ardy-chat.firebasestorage.app`**, then publish `storage.rules`. Storage’s cross-service Firestore rule checks may ask for permission. Firebase Storage requires the pay-as-you-go Blaze plan; do not upgrade or incur charges without the account owner’s approval. See [Firebase’s Storage setup guide](https://firebase.google.com/docs/storage/web/start).
6. Verify that `ardyRooms/lounge` exists in **ardy-chat** with the fields below. A document was created through the connected Admin tool, but its project association still needs verification in the Console:

```json
{
  "name": "The Lounge",
  "description": "For the long conversations, the quick hellos, and all the moments in between.",
  "ownerId": "__owner_pending__",
  "public": true,
  "type": "community",
  "memberIds": [],
  "inviteCode": ""
}
```

7. Sign in to Ardy, copy **your Ardy ID** from Settings, and replace the Lounge’s `ownerId` with that UID in Firestore. This assigns ownership and access to reports; it is not automatically awarded to the first visitor.
8. Test with two real Google accounts: send text and an image, create/join a private space, start a DM, and make a call. Production Google OAuth and billing-dependent Storage cannot be certified by emulator tests alone.

If using Firebase CLI on your own computer:

```sh
npm ci
npx firebase login
npx firebase deploy --only firestore:rules,firestore:indexes,storage --project ardy-chat
```

Publish Google sign-in settings separately in the Console. Do not deploy rules before checking for other apps sharing this project.

## Development

```sh
npm ci
npm run dev
npm run build
```

The source entry is `index.html`. Vite emits a completely static `dist/` directory with relative paths, suitable for GitHub Pages subdirectories. Production does not require a sandbox server or connector.

### Emulator development

Install Java 21, then run:

```sh
npx firebase emulators:start --only auth,firestore,storage --project ardy-chat
```

Open `http://127.0.0.1:3000/?emulator=1` while the Vite development server is running. Public production hosts ignore the emulator flag. The loopback host `127.0.0.1` also permits emulator testing of the exact built PWA, including offline boot. Emulator data is local and does not prove production configuration.

### Security tests

```sh
npm run test:rules
```

The GitHub workflow tests guest restrictions, author-only changes, sender spoofing, private-space membership, invite isolation, DM discovery, call privacy, profile privacy, reactions, and upload constraints.

## Offline behavior

Visit once online to install the service worker and cache the app shell. The app archives visited conversation snapshots per account in IndexedDB, with a memory fallback where storage is blocked. A local archive identity allows immediate read-only cold starts without waiting for Firebase to refresh an offline session; it is never used as an authenticated user for writes. Firestore also maintains its persistent cache on the standalone site. The latest 100 loaded messages are retained per visited conversation. Media caching is best-effort and bounded to 60 images, each below 3 MB when its content length is known.

When the device is offline, message sending, uploads, joining, and calls are disabled. Mutations use authenticated REST requests, not the Firestore offline write queue, so a message cannot silently queue to send later. A network failure can have an ambiguous server result if the server commits just before a connection breaks; check the conversation before manually retrying.

Clear offline history or sign out on shared devices. Close other Ardy tabs first so the Firebase database can be cleared. Browser storage limits, private browsing, eviction, and iPadOS behavior may limit retention. Offline storage is not application-level encrypted.

## Calls and privacy

- Calls are **one-to-one**, not group calls.
- Calls use WebRTC with public STUN servers. **No TURN relay is configured**, so calls may fail on restrictive networks. Production-grade universal calling requires a trusted TURN service with short-lived credentials from a secure backend, never a secret embedded in GitHub Pages.
- Calls and incoming-call notices require the app to remain open. There is no background push, background call handling, or native CallKit integration.
- Conversations are protected by Firebase membership rules, **not end-to-end encrypted**.
- Storage download URLs are bearer links. Anyone with the exact URL can open that attachment. Do not share sensitive content.
- Presence means recent foreground activity, not a guarantee that someone is watching.
- Search and shared media cover the latest 100 loaded messages, not a server-side full-history index.
- This initial version has no server-side rate limiter, App Check enforcement, malware scanner, account-blocking system, or independent security audit. Add these before marketing the app as a large-scale unrestricted public service.
- Reports are recorded for review in `ardyRooms/{roomId}/reports`; room owners can read them through Firebase Console. The initial app does not include a moderation dashboard.
- No Analytics SDK or advertising trackers are initialized.

## Deployment

Pushing to `main` triggers `.github/workflows/pages.yml`, which builds and publishes `dist/` to GitHub Pages. Future edits can be made in the repository and redeployed automatically. Each build fingerprints its service-worker shell cache so updates are not pinned to the original offline version.

## Assets

The lounge cover is an AI-generated architectural image, optimized as WebP. It is decorative, not evidence of a real place. App icons are typographic and match the Ardy wordmark; interface icons come from Lucide. No generated people or fake conversation participants are used.
