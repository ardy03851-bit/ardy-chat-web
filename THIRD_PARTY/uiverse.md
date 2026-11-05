# Uiverse.io components (MIT license)

Two interface components in this app are adapted from
[Uiverse.io](https://uiverse.io) (MIT license). Both were re-themed for Ardy's
copper-on-slate palette, re-marked-up for this codebase and wired into the app.

## Radial quick actions

- Original: "radial menu" by [dexter-st](https://uiverse.io/dexter-st)
  (https://uiverse.io/dexter-st/radial-menu-6dCrK1)
- Used in: `index.html` (`.radial-hub`) and `src/styles.css`
- Changes: lucide icons instead of inline stroke paths, a rotating plus that
  folds into a close mark, Ardy's color tokens, and option actions dispatched
  through the app's existing `data-action` click handling.

## Unboxing room loader

- Original: "unboxing loader" by [andrew_5392](https://uiverse.io/andrew_5392)
  (https://uiverse.io/andrew_5392/unboxing-loader-O3O1K6)
- Used in: `index.html` (`#room-loader`) and `src/styles.css`
- Changes: the external card images became CSS-gradient cards with a copper
  chip, the cardboard became dark slate to match the app, and the scene now
  covers the wait while a room's first message snapshot loads.
