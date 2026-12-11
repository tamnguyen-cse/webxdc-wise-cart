# Wise Cart

A [webxdc](https://webxdc.org) mini app for comparing grocery unit prices across stores, estimating shopping baskets, and tracking daily spending, built with React, Vite, Tailwind CSS v4, and [Liquid Glass UI](https://github.com/bilalgursen/liquid-glass).

## Features

- **Products**: Record pack variations, product versions, and dated store prices; automatically picks the cheapest €/kg, €/l, or €/pc (or pin a preferred pack).
- **Baskets**: Estimate any period in unit prices and whole packs, comparing the cheapest single store against mixing stores.
- **Log & Stats**: Record daily purchases, view spending by month, category, store, and product, and browse a month calendar.
- **Currency & Themes**: View amounts in EUR, USD, or VND with cached rates; supports OS, Light, and Dark themes.

## Data

All data is stored locally on your device in `localStorage` (`wise-cart-v1`). Starting seed data is loaded from `data/seed.js` on a fresh install. Use **Settings → Make a backup / Restore a backup** to export or import JSON backups.

## Development & Build

```bash
pnpm install
pnpm dev         # local dev server
pnpm check       # typecheck, lint, format:check, vitest
pnpm xdc         # production build + pack wise-cart.xdc
```

## License

MIT — see [LICENSE](LICENSE).
