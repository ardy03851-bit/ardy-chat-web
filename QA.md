# Ardy verification notes

Verified on 4 November 2026. Functional multi-user tests used Firebase emulators, separate browser accounts, and normal interface controls. Test conversations were not added to production.

## Verified locally

### Version 1.1 redesign regression

- **Automated:** five unit-test groups cover URL/HTML safety, profile defaults, preferences, formatting, and compound search. Twelve emulator rule-test groups pass, including backward-compatible profiles, rejected forged/oversized fields, owner-only writes, and image MIME/path/size checks.
- **Profile studio:** guest identity/style drafts, avatar rasterization, live previews, saved palettes/font size/reduced motion, persistence across reloads, rich-profile/photo publishing, another member viewing the profile, and profile-to-DM navigation were checked.
- **Chat:** two-account delivery, replies, hearts, edits, saved-message removal, deletion tombstones, formatting-button insertion, image/text-file uploads, image lightbox, filtered link search, and result navigation were checked.
- **Races/navigation:** an intentionally delayed send did not erase newer composer text. The draft survived a reload and reopening the DM. Private-space creation, invite joining, message delivery, invite rotation, and tablet drawer dismissal were checked.
- **Calls:** two local accounts completed a video call with live remote audio/video tracks. Mute/camera toggles, synchronized hangup, and voice-call decline were checked with synthetic devices.
- **Offline:** the production build installed its service worker with all split JavaScript chunks. Offline reload and a new offline tab restored cached identity/conversations; composer/send were disabled, calls were guarded, and reconnection produced zero queued message writes. Sign-out left no archived active profile.
- **Visual:** desktop, tablet, and phone screenshots were reviewed. Copper gradients, glow, serif headlines, and metallic borders are intentional reference requirements, not exemptions from overflow, contrast, or console checks. The initially clipped mobile save bar and tablet drawer covering Send were found and fixed.
- **Live release:** the public Pages build served the expected final CSS, allowed guest profile customization and saved drafts across desktop/mobile layouts, and produced no page errors. Google login reached Google's real account sign-in page; the earlier unauthorized-domain error did not reproduce. No real-account login or production profile publication was completed. Both Pages and security-test workflows passed for the released application code.

No physical iPad, Safari, background calling, TURN relay, or production multi-user session was tested in this pass. The baseline checks below record the original feature suite.

### Baseline feature suite

- **Accounts:** Google-provider popup flow in the Auth emulator; two isolated accounts; restored sessions; profile IDs.
- **Live conversations:** Two-way delivery, keyboard send, edits visible to the other account, deleted-message tombstones, replies, heart reactions, saved messages, and search/jump.
- **Private spaces:** Creation, invite generation, second-account joining, and real-time private conversation.
- **Direct messages:** Friend-ID lookup, deterministic private conversation, and discovery by the other participant.
- **Attachments:** File-picker input, PNG-to-WebP preview/compression, Firestore-chunk media upload (free Spark plan), second-account image display, and image lightbox. Unsupported SVG and over-10-MB rejection were checked.
- **Calls:** Two-account WebRTC video connection with synthetic microphone/camera devices. Both remote media tracks were live. Microphone/camera toggles and synchronized hang-up passed. Voice ringing/decline was checked separately.
- **Offline:** Production-build service worker, visited-message reload, fresh-tab cold start, cached DM navigation, disabled composer/send, and no Firestore offline write queue. Sign-out cleared the archived account/history. Emulator-hosted images are not part of the production Storage image cache.
- **Layouts:** Desktop, phone, iPad-sized portrait/landscape, sidebar/details behavior, and composer visibility were inspected in Chromium.
- **Security rules:** Twelve emulator test groups cover guest restrictions, private membership, spoofing/length/URL rejection, author-only editing, invite isolation, profile/bookmark access, DM/call participants, reactions, and free-plan media (ardyMedia) authorization.
- **Dependencies:** Production dependency audit reported zero vulnerabilities after updating the transitive gRPC package. Development tooling still has moderate transitive advisories; no high/critical advisories remained at this audit snapshot. This is not an independent security audit.

## Release gates and limitations

- **Production Firebase:** The Google OAuth entry point is reachable, but completed OAuth, published rules, the connected Admin tool’s project associationstill require verification. Emulator tests do not certify those live settings.
- **Calling networks:** Testing used synthetic devices on the same test machine. No real-device microphone/camera or restrictive-network certification is claimed. STUN is configured; TURN is not.
- **iPadOS:** Responsive layouts, PWA metadata, Home Screen icons, and safe-area styling are included. A physical iPad and Safari installation have not been tested.
- **Not tested exhaustively:** Paste/drop combinations, every supported media MIME type, four simultaneous uploads, browser storage eviction, long-running offline retention, expired-call timing, and every permission-denial path.
- **Public-service readiness:** No server-side rate limiter, malware scanning, account blocking, background push, group calling, moderation dashboard, or end-to-end encryption. Review these before a large unrestricted launch.

See the [setup and privacy notes](README.md) before inviting users.
