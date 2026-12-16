# Ardy

A human-to-human chat app with a copper-and-ink interface. Built as a static `index.html` app with modular JavaScript and CSS, Firebase, WebRTC, and a service worker. Version 1.1 adds a reference-led redesign, live profile studio, richer search, and device preferences.

**Public app:** [Open Ardy](https://ardy03851-bit.github.io/ardy-chat-web/)  
**Source code:** [ardy-chat-web](https://github.com/ardy03851-bit/ardy-chat-web)

The interface is published independently of Firebase activation. Check the production setup below before inviting people: the client configuration alone does not activate Google OAuth, live messages, or uploads.

## What's new — the big update

- **Animated avatar finishes** — eight profile picture frames in Profile studio → Personal style now render live: an **aurora ring** of drifting light, **orbit lights** circling the photo, a **comet trail** sweeping the ring, a **stardust orbit** of fine gold and indigo particles, and — new here — a **cartoony fire** halo, **frost crystal** and **prism sweep**, all painted by a small WebGL shader engine (`src/fx-engine.js`) that also draws the **nebula halo**. Banner effects (Slow light, Embers) use the same engine on your profile card. Slow, muted and composed, capped at 30 fps on a small canvas, and automatically still with reduced motion. Your finish follows you: profile cards, member rows, and every message you send.
- **Big files, many files** — attachments grew from 10 MB to **512 MB each** (still stored as free-plan Firestore chunks — up to 560 per file), and from four to **eight per message**, with a live upload percentage while they send. New supported types include MKV/AVI video, FLAC audio, Word/Excel/PowerPoint, Office Open XML, EPUB, RAR/7z/gzip/tar archives, JSON, CSV and Markdown.
- **Radial quick actions** — a small copper button floating at the edge of the conversation opens a ring of eight actions (photo, file, voice, poll, emoji, formatting, search, invite). Adapted from [Uiverse.io](https://uiverse.io) (dexter-st, MIT) and re-themed for Ardy.
- **Unboxing room loader** — opening a room now shows a 3D box that shakes open and releases three cards while the first snapshot loads. Adapted from [Uiverse.io](https://uiverse.io) (andrew_5392, MIT).
- **Polls** — the vote button in the composer, or `/poll Question | Option A | Option B`. Votes are live, and tapping your vote again takes it back.
- **Pinned messages** — pin from a message's action bar. The pin icon in the channel header shows the count and opens the list. Room owners, DM participants and staff can pin.
- **Moderation** — owners, moderators and developers (via `ardyRoles` badges) and room owners can remove any message. It's replaced with a "removed by a moderator" note.
- **@mentions** — type `@` for suggestions. Mentions of you are highlighted, and `@everyone` / `@here` work.
- **Slash commands** — type `/` to see them: `/poll`, `/me`, `/shrug`, `/tableflip`, `/unflip`, `/lenny`, `/spoiler`, `/shout`, `/flip`, `/roll 2d6`.
- **Richer formatting** — `**bold**`, `_italic_`, `~~strike~~`, `` `code` ``, fenced code blocks, `||spoilers||` and `> quotes`.
- **YouTube previews** — links become a privacy-friendly player that only loads when you press play.
- **Unread dots** — channels with new messages get a dot, and an `@` dot if you were mentioned.
- **Notifications and sound** — optional desktop notifications (off, mentions, everything), soft chimes, and a "N new messages" jump button.
- **Celebrations** — "congrats", "happy birthday" or 🎉 sets off confetti (you can turn this off).
- **Cleaner conversations** — consecutive messages are grouped, there are date dividers, and a reply quote jumps to the original message.
- **More preferences** — a 24-hour clock, message grouping, sounds and celebrations, all in Profile studio → App preferences.
- **Keyboard shortcuts** — press `?` anywhere.
- **Edge-to-edge on iPad** — the app frame now fills the whole tablet screen: no inset border, no rounded chrome, just safe-area padding. Checked from 768×1024 to 1366×1024 in both orientations.
- **Small things, smoother** — recent emoji sit at the top of the picker, code blocks get a copy button, and the image lightbox can download, copy a link or open the original.
- **Phones** — tap a message to show its actions instead of seeing them under every message.

> Publish the updated `firestore.rules` before using polls, pins or moderation. Until then those actions are rejected.

## iPad and phone notifications

Real push notifications reach a locked iPad, iPhone, Android phone or computer, even when Ardy is closed, and still on the free Spark plan.

How to turn them on: **Profile studio → App preferences → iPad and phone notifications → Set up**.

1. Ardy creates a private code for you (stored in `ardyPush/{uid}`).
2. On your iPad, open [ntfy.sh/app](https://ntfy.sh/app) in Safari, tap Share → **Add to Home Screen**, and open it from the home screen (iOS 16.4+). You can also use the ntfy app from the App Store or Google Play.
3. In ntfy, tap **+**, paste your code and allow notifications. Then tap **Send a test notification** in Ardy.

Choose between "Mentions and DMs" and "Every message", and whether message text appears on the lock screen. Tapping a notification opens Ardy in the right channel.

Why ntfy: Apple and Google only accept push requests signed by a server, and the Spark plan has no server (Cloud Functions need Blaze). [ntfy.sh](https://ntfy.sh) is a free, open-source push relay that needs no account. When someone sends a message, their browser posts the notification to each recipient's private topic.

## Earlier updates

- **Role badges** (owner, developer, moderator, supporter, early member, or your own) assigned from the Firebase console; see "Role badges" below.
- **Copper coin tips:** a 3D coin reaction with a coin-burst animation.
- **Smoother app:** switching channels, reacting or receiving messages only updates what changed, so menus, playing voice notes and loaded images no longer reset.
- **Shortcuts:** Alt + ↑/↓ switches channels, ↑ in an empty composer edits your last message, double-click a message to heart it.
- **More profile customisation:** 10 banners (new: Dusk, Aurora, Noir, Sunset), Copper metal and Live pulse avatar frames, Copper italic and Metallic name styles, Spotlight / Shimmer / Embers / Film grain effects, Glass / Solid / Outline card finishes, a profile badge pill, Now playing, optional local time, and a Profile strength checklist.
- **Emoji reactions:** ❤️ 🔥 😂 😮 🥺 👏 (one per person, tap again to remove).
- **Voice messages:** tap the mic in the composer to record (up to 3 minutes).
- **Inline audio and video players** for attachments.
- **Emoji picker** in the composer and a **"here now" avatar stack** in the chat header.
- New look: animated ember glow, rim light, film grain, copper pill buttons and segmented controls (see DESIGN.md).

These need the updated `firestore.rules` published.

## Role badges

Give anyone a badge from the Firebase console. Nobody can grant badges from the app itself; the security rules only allow reads.

Built-in badges: `owner` (shiny animated seal with a metallic name in chat), `developer`, `moderator`, `supporter`, `early`.

Assign a badge:

1. Firebase console, Firestore Database, open `ardyUsers` and copy the document ID of the person (their Ardy ID; it is also shown under Profile studio, "Your Ardy ID").
2. Open (or start) the collection `ardyRoles`, add a document whose ID is that Ardy ID.
3. Add a field `badges`, type array, with string values such as `owner` and `developer`. Badges appear live, no reload needed.

Create a new badge:

1. Add the artwork as a square transparent PNG/WebP (about 128px) in `public/badges/`, for example `public/badges/artist.webp`, and push. (Any public `https://` image URL also works.)
2. In Firestore, add a document to `ardyBadges` with ID `artist` and fields: `label` (string, "Artist"), `image` (string, `badges/artist.webp` or an https URL), `color` (string, hex like `#7bd389`), optional `description` (string) and `order` (number; lower shows first; built-ins use 0-40).
3. Add `artist` to someone's `badges` array in `ardyRoles`.

A doc in `ardyBadges` with the ID of a built-in badge (for example `developer`) overrides its label, colour or image.

## New in version 1.1

- **Profile studio:** live previews, uploaded avatars and banners, six gradient banners, custom accent colors, circular or soft-square avatars, three frames, editorial or sans-serif names, and an optional slow-light effect.
- **Personal identity:** a 500-character bio, pronouns, status, availability, location, HTTPS website, six interests, public profile cards, and profile-to-DM links. Guest profiles are clearly labeled local previews; only authenticated users can publish.
- **Device preferences:** Copper, Obsidian, Sage, and Rose palettes; message text sizes; compact density; reduced motion; Enter-to-send behavior; and message notification toggles. System reduced-motion preferences are always respected.
- **Search and composition:** `from:me`, `from:"Display Name"`, `has:image`, `has:file`, `has:link`, `after:YYYY-MM-DD`, and `before:YYYY-MM-DD`; bold, inline-code, and strikethrough helpers; per-account, per-channel drafts; and jump to latest. Search covers the latest 100 loaded messages, not the whole server history.
- **Reliability:** guarded account/channel navigation, stable reaction listeners, drafts preserved while uploads finish, mutually exclusive tablet drawers, a mobile-safe publish bar, development SDK reuse, fingerprinted offline assets, and separately cached Firebase/icon bundles.

Profile drafts stay on the device until explicitly published. Invisible mode hides active presence and typing in this interface; it is a display preference, not a server-side privacy boundary. Do Not Disturb declines incoming calls.

### Upgrade the backend before publishing profiles

Deploy `firestore.rules` from this version before using the new publisher. New profile fields are optional and old four-field profiles remain valid, but the previous rules intentionally reject new fields Profile images are owner-created uploads to `ardyMedia` limited to 5 MB after browser-side optimization (GIFs stay animated); uploaded files cannot be overwritten.

The available Firebase connection exposes document operations, not Authentication domain/provider settings or rules deployment. In the final live Pages check, Google sign-in reached Google's real account sign-in page; the earlier `auth/unauthorized-domain` error no longer reproduced. No real account was signed in during this check, so completed OAuth, production profile writes, published rules, and Storage availability still require verification in the existing `ardy-chat` project. Do not enable paid billing automatically, and review/merge the rules if that project serves other applications.

See `FLOWS.md` for the regression inventory, `DESIGN.md` for the reference-led direction, and `QA.md` for verification scope. Browser tests used local Firebase emulators and synthetic media devices, not a production multi-user session.

## Features

- Google sign-in with actionable setup/cancellation errors.
- Signed-in public community with four text channels.
- Invite-only private spaces with replaceable invite links.
- Private one-to-one direct messages using Ardy friend IDs.
- Live messages, presence, typing indicators, replies, edits, deletion, heart reactions, and personal bookmarks.
- Up to eight attachments per message, 512 MB per file; image previews, compression, shared-media view, drag-and-drop and paste.
- Foreground one-to-one WebRTC voice/video calls with microphone/camera controls.
- Read-only offline access to the latest 100 messages in each visited conversation.
- iPad-friendly responsive layouts, touch controls, PWA manifest, Home Screen icons, standalone mode, and safe-area support.
- Firestore security rules (media included — no paid Storage bucket), emulator tests, and automated GitHub Pages deployment.

## Production Firebase setup

The Firebase client configuration is already included. It identifies the project; it does not enable Google sign-in, deploy security rules, or grant administrator access. Firebase web API keys are client identifiers, not service-account secrets. Never add service-account private keys to this repository.

1. Open https://console.firebase.google.com/project/ardy-chat/authentication/providers and enable **Google**. Choose the project’s support email.
2. In Authentication → Settings → Authorized domains, add **`ardy03851-bit.github.io`**. Do not include `https://` or `/ardy-chat-web/`. Firebase’s domain requirements are documented at https://firebase.google.com/docs/auth/faq-and-troubleshooting.
3. Ensure Cloud Firestore’s **`(default)`** database exists.
4. Publish `firestore.rules` in Firestore → Rules. This file exclusively grants access to Ardy-specific collections and denies unmatched paths. **If the same Firebase project serves other apps, merge the rules deliberately rather than replacing unrelated rules.**
5. **No Cloud Storage bucket or Blaze plan is needed.** Photos, GIFs and files are stored in Cloud Firestore as binary chunks (`ardyMedia/{id}` plus `ardyMedia/{id}/chunks/{index}`, each ≤ 960 KB, up to 560 chunks per file), which works on the free Spark plan. Links look like `https://ardy03851-bit.github.io/ardy-chat-web/ardy-media/<id>` and are served by the service worker (with an in-page fallback). GIFs are never re-encoded, so they stay animated. Limits: 512 MB per file and eight files per message; the Spark plan includes 1 GiB stored and 50,000 document reads per day, and the service worker caches media to keep reads low. Deleting your message also deletes its media.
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
8. Test with two real Google accounts: send text and an image, create/join a private space, start a DM, and make a call. Production Google OAuth cannot be certified by emulator tests alone.

If using Firebase CLI on your own computer:

```sh
npm ci
npx firebase login
npx firebase deploy --only firestore:rules,firestore:indexes --project ardy-chat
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
npx firebase emulators:start --only auth,firestore --project ardy-chat
```

Open `http://127.0.0.1:3000/?emulator=1` while the Vite development server is running. Public production hosts ignore the emulator flag. The loopback host `127.0.0.1` also permits emulator testing of the exact built PWA, including offline boot. Emulator data is local and does not prove production configuration.

### Security tests

```sh
npm run test:rules
```

The GitHub workflow tests guest restrictions, author-only changes, sender spoofing, private-space membership, invite isolation, DM discovery, call privacy, profile privacy, reactions, and upload constraints.

## Offline behavior

Visit once online to install the service worker and cache the app shell. The app archives visited conversation snapshots per account in IndexedDB, with a memory fallback where storage is blocked. A local archive identity allows immediate read-only cold starts without waiting for Firebase to refresh an offline session; it is never used as an authenticated user for writes. Firestore also maintains its persistent cache on the standalone site. The latest 100 loaded messages are retained per visited conversation. Media caching is best-effort and bounded to 80 Ardy media files.

When the device is offline, message sending, uploads, joining, and calls are disabled. Mutations use authenticated REST requests, not the Firestore offline write queue, so a message cannot silently queue to send later. A network failure can have an ambiguous server result if the server commits just before a connection breaks; check the conversation before manually retrying.

Clear offline history or sign out on shared devices. Close other Ardy tabs first so the Firebase database can be cleared. Browser storage limits, private browsing, eviction, and iPadOS behavior may limit retention. Offline storage is not application-level encrypted.

## Calls and privacy

- Calls are **one-to-one**, not group calls.
- Calls use WebRTC with public STUN servers. **No TURN relay is configured**, so calls may fail on restrictive networks. Production-grade universal calling requires a trusted TURN service with short-lived credentials from a secure backend, never a secret embedded in GitHub Pages.
- Calls and incoming-call notices require the app to remain open. There is no background push, background call handling, or native CallKit integration.
- Conversations are protected by Firebase membership rules, **not end-to-end encrypted**.
- Ardy media links (like Storage download URLs) are bearer links. Anyone with the exact URL can open that attachment. Do not share sensitive content.
- Presence means recent foreground activity, not a guarantee that someone is watching.
- Search and shared media cover the latest 100 loaded messages, not a server-side full-history index.
- This initial version has no server-side rate limiter, App Check enforcement, malware scanner, account-blocking system, or independent security audit. Add these before marketing the app as a large-scale unrestricted public service.
- Reports are recorded for review in `ardyRooms/{roomId}/reports`; room owners can read them through Firebase Console. The initial app does not include a moderation dashboard.
- No Analytics SDK or advertising trackers are initialized.

## Deployment

Pushing to `main` triggers `.github/workflows/pages.yml`, which builds and publishes `dist/` to GitHub Pages. Future edits can be made in the repository and redeployed automatically. Each build fingerprints its service-worker shell cache so updates are not pinned to the original offline version.

## Assets

The lounge cover is an AI-generated architectural image, optimized as WebP. It is decorative, not evidence of a real place. App icons are typographic and match the Ardy wordmark; interface icons come from Lucide. No generated people or fake conversation participants are used.
