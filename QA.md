# Ardy verification notes

Verified on 4 November 2026. Functional multi-user tests used Firebase emulators, separate browser accounts, and normal interface controls. Test conversations were not added to production.

## Verified locally

- **Accounts:** Google-provider popup flow in the Auth emulator; two isolated accounts; restored sessions; profile IDs.
- **Live conversations:** Two-way delivery, keyboard send, edits visible to the other account, deleted-message tombstones, replies, heart reactions, saved messages, and search/jump.
- **Private spaces:** Creation, invite generation, second-account joining, and real-time private conversation.
- **Direct messages:** Friend-ID lookup, deterministic private conversation, and discovery by the other participant.
- **Attachments:** File-picker input, PNG-to-WebP preview/compression, Storage upload, second-account image display, and image lightbox. Unsupported SVG and over-10-MB rejection were checked.
- **Calls:** Two-account WebRTC video connection with synthetic microphone/camera devices. Both remote media tracks were live. Microphone/camera toggles and synchronized hang-up passed. Voice ringing/decline was checked separately.
- **Offline:** Production-build service worker, visited-message reload, fresh-tab cold start, cached DM navigation, disabled composer/send, and no Firestore offline write queue. Sign-out cleared the archived account/history. Emulator-hosted images are not part of the production Storage image cache.
- **Layouts:** Desktop, phone, iPad-sized portrait/landscape, sidebar/details behavior, and composer visibility were inspected in Chromium.
- **Security rules:** Ten emulator test groups cover guest restrictions, private membership, spoofing/length/URL rejection, author-only editing, invite isolation, profile/bookmark access, DM/call participants, reactions, and Storage authorization.
- **Dependencies:** Production dependency audit reported zero vulnerabilities after updating the transitive gRPC package. Development tooling still has moderate transitive advisories; no high/critical advisories remained at this audit snapshot. This is not an independent security audit.

## Release gates and limitations

- **Production Firebase:** Actual Google OAuth, authorized domains, published rules, the connected Admin tool’s project association, and Storage availability require Console verification. Emulator tests do not certify those live settings.
- **Calling networks:** Testing used synthetic devices on the same test machine. No real-device microphone/camera or restrictive-network certification is claimed. STUN is configured; TURN is not.
- **iPadOS:** Responsive layouts, PWA metadata, Home Screen icons, and safe-area styling are included. A physical iPad and Safari installation have not been tested.
- **Not tested exhaustively:** Paste/drop combinations, every supported media MIME type, four simultaneous uploads, browser storage eviction, long-running offline retention, expired-call timing, and every permission-denial path.
- **Public-service readiness:** No server-side rate limiter, malware scanning, account blocking, background push, group calling, moderation dashboard, or end-to-end encryption. Review these before a large unrestricted launch.

See the [setup and privacy notes](README.md) before inviting users.
