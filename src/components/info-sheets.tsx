import { Sheet } from "@/components/sheet";
import { BlockTitle, Pill, Row, Rows } from "@/components/ui";
import { APP_KEYS, STORAGE_KEY } from "@/lib/model";
import { type AppCtx, type Nav, useLatest } from "@/lib/nav";
import { plural } from "@/lib/units";
import { inMessenger } from "@/lib/webxdc";
import { GlassDialogClose } from "@/ui";

const CHANGES = [
  {
    v: "2.1.0",
    date: "2026-12-20",
    what:
      "Products and baskets open on a full-screen page of their own, with Edit and a ⋯ menu for " +
      "Archive and Delete. Each tab opens with its colour band holding its title and summary; " +
      "the dock is a frosted bar of icons; each tab keeps its scroll; panes stay clear of the " +
      "messenger’s bar; a category’s colour is picked as its own pill; erasing asks once more " +
      "after the slide; Stats opens on the range holding your latest purchase; and the " +
      "messenger’s Back closes menus, panes, pages and Settings.",
  },
  {
    v: "2.0.0",
    date: "2026-12-09",
    what:
      "A new look: Liquid Glass. Glass tab dock, vibrant colour heroes with glass cards and " +
      "toolbars on each tab, search and filters in one glass menu, frosted glass panes for " +
      "every record, category colour sheets, and slide-to-erase. Your data carries over unchanged.",
  },
  {
    v: "1.0.0",
    date: "2026-12-05",
    what:
      "Initial public release: products with variations, versions and dated store prices, " +
      "unit-price comparison, basket cost estimates, purchase log and stats, currency " +
      "conversion, and backup/restore in Settings.",
  },
];

export const APP_VERSION = CHANGES[0]?.v ?? "2.0.0";

const FEATURES = [
  "Products: record variations (packs), product versions and dated store prices; the cheapest €/kg, €/l or €/pc is picked automatically, or you can pin your preferred pack.",
  "Baskets: estimate any period in unit prices and in whole packs, and compare the cheapest single store against buying each product where it is cheapest.",
  "Log: record real purchases day by day, optionally linked to a product in your library.",
  "Stats: see spending by category, store, product and month, compare baskets against real spend, and browse purchases on a month calendar.",
  "Currency: keep all prices in euro and view amounts in EUR, USD or VND with cached rates.",
  "Archive products and baskets you no longer buy without losing your spending history.",
];

const HELP_STEPS: [string, string][] = [
  [
    "Add a product and its prices",
    "Products → +: enter the name, base unit, variations (packs) and store prices. The cheapest €/kg, €/l or €/pc wins automatically.",
  ],
  [
    "Check history or pin a pack",
    "Tap any product to inspect ranked variations and receipt history. Press Edit to add new prices, versions, or pin a preferred variation.",
  ],
  [
    "Estimate a basket",
    "Baskets → +: pick products, amounts and period days to compare unit worth, whole-pack cost and single-store totals.",
  ],
  [
    "Log what you spent",
    "Log → +: record date, store, euro amount and an optional linked product, then inspect Stats and the purchase calendar.",
  ],
  [
    "Customise and back up",
    "A record’s ⋯ menu archives or deletes it; Settings (top-right gear) lets you change theme or currency, tap a category to pick its colour, and export or restore a JSON backup.",
  ],
];

function appBytes(): string {
  try {
    const mine = new Set<string>(APP_KEYS);
    let total = 0;
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i) || "";
      if (mine.has(k)) total += k.length + (localStorage.getItem(k) || "").length;
    }
    if (total < 1024) return `${total} B`;
    if (total < 1024 * 1024) return `${(total / 1024).toFixed(1)} KB`;
    return `${(total / 1024 / 1024).toFixed(1)} MB`;
  } catch {
    return "unavailable";
  }
}

export function AboutSheet({ ctx, nav }: { ctx: AppCtx; nav: Nav }) {
  const { open } = useLatest(nav, (n) => (n?.kind === "about" ? n : null));
  const latest = CHANGES[0];

  return (
    <Sheet
      open={open}
      title="About"
      onClose={() => ctx.go(null)}
      footer={<GlassDialogClose variant="solid">Done</GlassDialogClose>}
    >
      <div className="flex flex-col items-center gap-1 text-center">
        <img src="./icon.png" alt="" className="size-16 rounded-2xl shadow-xs" />
        <p className="text-sm opacity-70">
          Version {APP_VERSION} · updated {latest?.date}
        </p>
        <p>
          Compare grocery unit prices across stores, estimate shopping baskets, and track what you
          spend.
        </p>
      </div>

      <BlockTitle>What it does</BlockTitle>
      <ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm">
        {FEATURES.map((f) => (
          <li key={f}>{f}</li>
        ))}
      </ul>

      <BlockTitle>Your data</BlockTitle>
      <ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm">
        <li>Stays on this device. Nothing is uploaded; erasing app storage deletes it.</li>
        <li>
          Works offline. In a browser it only fetches public EUR exchange rates when online; in
          Delta Chat everything works offline in euro.
        </li>
        <li>Settings → Make a backup saves everything in one JSON file you can restore later.</li>
      </ul>

      <BlockTitle>What’s new</BlockTitle>
      <ul className="flex flex-col gap-3">
        {CHANGES.map((c) => (
          <li key={c.v} className="text-sm">
            <span className="flex items-center gap-2">
              <Pill text={c.v} colour="purple" />
              <span className="opacity-60">{c.date}</span>
            </span>
            <span className="mt-1 block">{c.what}</span>
          </li>
        ))}
      </ul>

      <BlockTitle>Details</BlockTitle>
      <Rows>
        <Row label="Version">{APP_VERSION}</Row>
        <Row label="Runs in">{inMessenger() ? "Delta Chat (mini app)" : "Web browser"}</Row>
        <Row label="Saved data">
          {appBytes()} · {plural(ctx.data.products.length, "product")} ·{" "}
          {plural(ctx.data.prices.length, "price")} · {plural(ctx.data.entries.length, "purchase")}
        </Row>
        <Row label="Storage key">
          <code className="text-sm">{STORAGE_KEY}</code>
        </Row>
      </Rows>
    </Sheet>
  );
}

export function HelpSheet({ ctx, nav }: { ctx: AppCtx; nav: Nav }) {
  const { open } = useLatest(nav, (n) => (n?.kind === "help" ? n : null));
  const touch = typeof window !== "undefined" && matchMedia("(hover: none)").matches;

  return (
    <Sheet
      open={open}
      title="Help"
      onClose={() => ctx.go(null)}
      footer={<GlassDialogClose variant="solid">Done</GlassDialogClose>}
    >
      <ol className="flex flex-col gap-3">
        {HELP_STEPS.map(([title, text], i) => (
          <li key={title} className="flex gap-3">
            <span className="grid size-7 shrink-0 place-items-center rounded-full bg-current/8 text-sm font-semibold">
              {i + 1}
            </span>
            <span>
              <b className="block">{title}</b>
              <span className="text-sm opacity-80">{text}</span>
            </span>
          </li>
        ))}
      </ol>

      {touch ? (
        <>
          <BlockTitle>On a phone or tablet</BlockTitle>
          <ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm">
            <li>Switch tabs from the glass dock at the bottom.</li>
            <li>The messenger’s Back button closes menus, panes, record pages, and Settings.</li>
          </ul>
        </>
      ) : (
        <>
          <BlockTitle>Keyboard shortcuts</BlockTitle>
          <Rows>
            <Row label="Switch tabs">1 – 4</Row>
            <Row label="Settings">,</Row>
            <Row label="New record">N</Row>
            <Row label="Focus search">/</Row>
            <Row label="Edit open view">E</Row>
            <Row label="Help">?</Row>
          </Rows>
        </>
      )}
    </Sheet>
  );
}
