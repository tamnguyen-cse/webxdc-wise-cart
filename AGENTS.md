# Wise Cart

A webxdc mini app built with React 19, Vite 8 and Tailwind CSS v4, wearing
[Liquid Glass UI](https://github.com/bilalgursen/liquid-glass) components. It runs offline
inside the messenger and keeps its data on the device.

Template: sync-app-style liquid-glass 2026-12-09 (the `sync-app-style` skill's liquid-glass
look; `references/liquid-glass.md` in that skill lists what the template holds).

Global standards live in `~/.claude/CLAUDE.md`; under another harness, adopt the shared tier in
`~/Workspace/ai-harness` with its `init-harness` skill. This file overrides only where needed.
The vault's rules are `../../CLAUDE.md`; mini app platform docs are `../_docs/platform/`.
Before writing UI with the kit, read the `liquid-glass` skill (its `SKILL.md`,
`references/layout.md` and `references/components.md`), or https://liquidglass.onemorethink.dev/llms-full.txt
where that skill is not installed.

## Stack

React 19, Vite 8 (Rolldown), Tailwind CSS v4 (`@tailwindcss/vite`), TypeScript 7, Vitest,
oxlint, oxfmt, pnpm 11 on Node 22. The kit takes behaviour from UI SDK
(`@ui-sdk/core`, `@ui-sdk/react`), pinned at `0.1.0-beta.13`, the version the kit was built on.

## Commands

```bash
pnpm install     # after cloning; then `prek install`
pnpm dev         # local dev server; `pnpm dev --host` to open it on a phone on the same Wi-Fi
pnpm check       # typecheck, lint, format:check, test: the pre-commit gate
pnpm build       # build into dist/ and copy index.html, script.js, style.css to app root
pnpm xdc         # build, then pack root files + LICENSE into wise-cart.xdc (build.sh)
```

## Layout

| Path | What |
|---|---|
| `src/app.tsx` | Shell: header, all views (kept mounted), glass tab dock, toaster, ask host |
| `src/components/*.tsx` | Views, dialogs, shared UI building blocks, and SVG icons |
| `src/components/liquid-glass/` | The kit, copied verbatim from bilalgursen/liquid-glass at `f938e12` |
| `src/lib/*.ts` | Domain model, unit comparison, basket estimation, currency FX, stats, webxdc helpers (tested) |
| `src/index.html` | Page source; `pnpm build` writes built `index.html`, `script.js`, `style.css` to root |
| `data/seed.js` | Synthetic starting seed (`window.MM_SEED`), linked into `public/data` for dev |
| `manifest.toml`, `icon.png` | The `.xdc`'s name and icon at the app root |

## Domain invariants — do not violate

- **Never edit `src/components/liquid-glass/`.** Customise the glass only through props,
  `className` and `--glass-tint`, as the kit's skill requires. To update it, copy the kit's
  folder again whole and record the new commit above. An edit is lost on the next copy and
  breaks the kit's promise that a copy matches its demo.
- **The kit is why three TypeScript flags are off** (`noUncheckedIndexedAccess`,
  `exactOptionalPropertyTypes`, `noPropertyAccessFromIndexSignature`): its source does not
  compile with them. Turn them back on only if the kit does. oxlint, oxfmt and prek skip the
  kit's folder for the same reason.
- **Every view stays mounted; switching tabs only hides the others.** Mounting a view builds
  its glass again (WebGL views, and a context of their own for the switch, checkbox and slider)
  while the tab lens is still travelling, which stutters on a phone.
- **A toast waits for the dialog it follows to close** (`AFTER_DIALOG_MS`), and the toast's
  page lean is warmed while idle (`useWarmToasts`). Two glass motions in the same frames, or a
  first toast that builds its WebGL context mid-motion, stutter on a phone.
- **`base: ""` and single-bundle output in `vite.config.ts` stay.** Snaptic's packer accepts only
  plain relative paths (`script.js`, `style.css`, `data/seed.js`, `webxdc.js`) at the app root,
  and `scripts/check-build-fresh.sh` verifies the committed build matches `src/`.
- **The app is offline-first.** webxdc blocks the network: no CDN, no web fonts, no remote images.
  (Browser currency FX fetches fail gracefully offline and keep cached EUR rates.)
- **Stored data that fails to parse is never overwritten.** `useAppData` shows the error and
  keeps changes in memory, so a newer or damaged copy survives until it is handled. A data
  model change bumps `version` / migration flags and adds a migration; never change `STORAGE_KEY` (`wise-cart-v1`) to reset.
- **Clear glass needs something to bend.** Over a flat panel use `material="tinted"` with a
  `bg-*` class. `GlassCard` is a small card over colour, never a layout box.

## Conventions

- Files are kebab-case. Imports use the `@/` alias, never `../`.
- The kit's layout rules hold: rows of 40 or 48 px set by `size`, 8 px or more between glass
  buttons, icons (with `aria-label`) for actions and words for choices, one
  `GlassActionButton` per screen, `GlassSlideToConfirm` and `GlassActionButton` handed the
  promise of the real work, dialog copy written the way Apple writes an alert (Cancel first,
  verbs on the buttons, `alert` for a question that must be answered).
- No `window.confirm` / `alert` / `prompt`: they show nothing in Delta Chat on iOS. Ask with
  `GlassDialog alert` and `createConfirm()` via `AskHost`.
- Dependencies are pinned exactly; `.npmrc` holds a 24-hour minimum release age and blocks
  install scripts.
- The app's research (`README.local.md`, `notes.md`, `sources.md`) is gitignored; real data
  lives in `../_data/wise-cart/`, never in this public repo.
- Never `rm -rf`; use `trash`. Never `git push --force`.
