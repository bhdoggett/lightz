# Design decisions

How Lightz is styled. The tokens live in `src/renderer/globals.css`.

## Rules

- **CSS modules only.** No inline styles, no Tailwind, no styled-components.
- **Use a token when one exists.** Colors, spacing, font sizes, radii and shadows come from `globals.css`. Add a token when a value repeats across components; a value used once can stay in its module.
- **rem for sizes.** Spacing, font sizes, radii and component sizes are in rem. px only for borders, box shadows and sentinel values such as `--radius-pill`.
- **American spelling** in UI text, code and comments: color, not colour.
- **Shared components.** Use `Modal` and `Slider` rather than copying their patterns.
- **Fixture faders are greyscale.** Group colors are the only color on fixture cards.

## Tokens

| Kind | Tokens |
|---|---|
| Backgrounds | `--bg-base`, `--bg-surface`, `--bg-raised`, `--bg-overlay` |
| Borders | `--border-subtle`, `--border-default`, `--border-error` |
| Text | `--text-primary`, `--text-secondary`, `--text-muted`, `--text-faint` |
| Plain colors | `--white`, `--black` |
| Accent | `--accent`, `--accent-hover`, `--accent-glow`. For a tint, use `color-mix(in srgb, var(--accent) N%, transparent)` |
| Status | `--status-connected`, `--status-disconnected`, `--status-error`, `--status-warning` |
| Spacing | `--space-1` (4px), `-2` (8px), `-3` (12px), `-4` (16px), `-6` (24px), `-8` (32px) |
| Font size | `--font-size-2xs` (9px), `-xs` (10px), `-sm` (11px), `-md` (12px), `-base` (13px), `-lg` (14px), `-xl` (16px), `-2xl` (18px) |
| Radius | `--radius-sm` (4px), `-md` (6px), `-lg` (8px), `-xl` (12px), `--radius-pill` |
| Shadows | `--shadow-button`, `--shadow-button-hover`, `--shadow-popover` |
| Faders | `--fader-width`, `--fader-gap`, `--fader-footer-height`, `--fader-fill-default`, `--fader-thumb-glow`, `--fader-track-radius`, `--fader-thumb-radius` |
| Fonts | `--font-sans`, `--font-display`, `--font-mono` |
