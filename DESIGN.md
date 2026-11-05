# Ardy, copper edition

## Inventory

- Objects are conversations, messages, members, spaces, files and public profiles.
- A new account has zero messages and zero private rooms; do not simulate activity.
- The frequent job is reading and replying to another person.
- The next jobs are inviting someone, sharing a photo, calling and expressing an identity.
- Ardy's name, Lounge channels and the user's own profile make the interface specific.
- The conversation screen asks: “Where can I start a real conversation?”
- The profile studio asks: “How will other people see me?”
- Search asks: “Where is the message I remember?”
- Desktop and iPad support long sessions; phones support quick visits.
- Keep the composer available while history scrolls independently.
- Firebase is shared persistence; guest profile drafts are device-only.
- Cached conversation history is read-only offline and cleared on sign-out.

## Direction

The actual style draw selected `true-black-flat`, seed `248425651`. Its near-black application structure is the base. The user's reference explicitly overrides the default bans on copper gradients, glows, metallic outlines and serif display type. These effects are intentional, not reasons to ignore readability or responsive failures.

The face is warm copper light over an ink-black conversation space. The signature element is the personal profile card carrying the user's banner, color, initials or photo, and custom status. No fake users, metrics, pricing controls or AI conversation.

Desktop arithmetic: viewport minus two equal 24px margins, then 64px rail + 232px sidebar + 280px details + remaining chat width. Under 1100px the sidebar folds into a drawer; under 700px the frame becomes edge-to-edge.

Motion is interaction feedback, not an entrance sequence. Optional profile effects respect reduced motion. Baseline and final inspector reports stay in `.taste-skill/`, excluded from deployment and source control.

## Browser critique and corrections

- **Legibility:** the first pass retained too many 12px labels. The copper layer now uses at least 13px for those labels, with contrast checked in the default palette.
- **Desktop density:** the first 900px-high desktop capture clipped the conversation cards. A height-aware headline and tighter vertical rhythm preserve the editorial direction without sacrificing the composer.
- **Editor and drawers:** phone testing exposed a publish footer constrained by its form box; the flattened mobile layout keeps the control visible. Opening a DM from the tablet profile drawer now dismisses that drawer instead of leaving it over Send.

The central question is still “where can I have a conversation?” rather than “which plan can I buy?” The three reference-inspired cards navigate to real channels, while the right rail emphasizes the current person's profile instead of invented activity or member counts.

## Ember edition (layered in `src/ember.css`)

- Frame: drifting peach ambient light behind the app plus a bright rim light on the lower-right edge.
- Glass cards: film grain, a soft cursor-following light, and a top spotlight on featured cards.
- Copper pill buttons with white text, a dark arrow disc and a hover sheen.
- Outlined segmented controls and dark knob switches; thin check/cross lists with a glowing-dot rule.
- Display type is Gambetta (wide editorial serif); emphasis uses a slowly sweeping copper metallic italic.
- All motion is disabled by the existing reduced-motion preference.

## Badges and coins

- Badge art lives in `public/badges/*.webp` (128px, transparent, generated to match the copper 3D coin style). Icons render at 18-22px beside names; profile cards show labelled chips tinted with each badge's `color`.
- The owner seal gets a glint masked to its own silhouette, a breathing glow, a copper chip and a metallic name sweep on messages. Other badges stay static so the owner always stands out.
- The 3D coin floats in the Lounge hero, marks Profile strength, and is the "tip a coin" reaction (with a coin-burst animation). All motion respects `prefers-reduced-motion`.
- Rendering rule: lists use `setHTML` (skip identical markup) or `patchList` (keyed reconcile). Entrance animations run only before `html.booted`.
