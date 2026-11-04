# Ardy redesign coverage

## Existing critical flows

- Guest: browse channels, open sign-in, help, install and offline information. No fake conversations or members.
- Authentication: Google popup, setup errors, profile restoration, sign-out clears device history.
- Chat: two emulator accounts exchange text, multiline messages, replies, edits, deletions, reactions and bookmarks.
- Attachments: upload, preview, remove, shared media and lightbox; reject unsupported, empty and oversized files.
- Spaces: create private room, copy invite, second user joins, replace invite, reject outsiders.
- Direct messages: create by ID, reopen, participant-only access.
- Calls: synthetic-camera/microphone sessions connect, toggle devices, hang up and decline. No claim of production TURN or physical iPad testing.
- Search: find loaded messages, jump to a result, save, reopen and remove a bookmark.
- Offline/PWA: cache built shell, reload offline, read cached conversations, prevent sends/queued sends, reconnect.
- Responsive: desktop, short desktop, tablet portrait/landscape and phone; visible composer and closable drawers.

## Requested-change checks

- Reference: black frame, copper ambient light, metallic pill buttons, fine illuminated edges and serif welcome, not a pricing page.
- Profile studio: live preview, name, pronouns, bio, status, location, website, interests, accent, banner, avatar shape/frame and typography.
- Profile images: preview, persist local draft, authenticated upload, safe types, size limits and ownership.
- Publication: second account sees customization; old four-field profiles still work; guests see device-only draft labeling.
- Preferences: four palettes, density, message size, motion, Enter behavior and notices persist and restore.
- Search filters: text, author, image/file/link and date operators return real result counts.
- Drafts: isolate by user/room/channel, survive reload, retain newly typed text during an earlier send.
- Animation: dialog, drawer and button feedback, optional profile effect, reduced-motion fallback.
- Safety: profile HTML/CSS injection, unsafe websites, unauthorized writes and privilege-like fields rejected.
- Regression: rapid channel switching, navigation during upload, resize with open drawers, offline editor and console errors.

## Evidence

Record outcomes and limitations in QA.md. Emulator tests do not verify production Firebase activation. Google domain authorization and publication of the included rules remain separate setup gates until verified.
