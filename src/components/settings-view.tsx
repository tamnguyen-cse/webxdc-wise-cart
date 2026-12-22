import { type ReactNode, useState } from "react";

import { ask, tell } from "@/components/ask";
import { BackupIcon, BoxIcon, HelpIcon, RestoreIcon } from "@/components/icons";
import { APP_VERSION } from "@/components/info-sheets";
import { Hint, Panel, Pill, SectionTitle, SheetBody, fieldClass } from "@/components/ui";
import { type CurCode, fxStatus } from "@/lib/currency";
import { APP_KEYS, COLOURS, type Colour, THEME_KEY, isData, upgrade } from "@/lib/model";
import type { AppCtx } from "@/lib/nav";
import { plural, today } from "@/lib/units";
import { pickJsonFile, shareFile } from "@/lib/webxdc";
import {
  BackIcon,
  ChevronIcon,
  GlassActionButton,
  GlassButton,
  GlassDialog,
  GlassDialogClose,
  GlassDialogContent,
  GlassDialogFooter,
  GlassDialogTitle,
  GlassSlideToConfirm,
  GlassTabs,
  PANE_GLASS,
  PANE_PLACE,
  THEMES,
  TINTED,
  type Theme,
  chooseTheme,
  currentTheme,
  useBackScreen,
} from "@/ui";

const STORAGE_QUOTA = 5 * 1024 * 1024;

const CUR_TABS: readonly { value: CurCode; label: string }[] = [
  { value: "EUR", label: "€ EUR" },
  { value: "USD", label: "$ USD" },
  { value: "VND", label: "₫ VND" },
];

function fmtSize(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

function storageSummary(ctx: AppCtx): { text: string; warn: boolean } {
  try {
    const mine = new Set<string>(APP_KEYS);
    let app = 0;
    let all = 0;
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i) || "";
      const n = k.length + (localStorage.getItem(k) || "").length;
      all += n;
      if (mine.has(k)) app += n;
    }
    const free = Math.max(0, STORAGE_QUOTA - all);
    return {
      text:
        `${plural(ctx.data.products.length, "product")} · ` +
        `${plural(ctx.data.prices.length, "price")} · ` +
        `${plural(ctx.data.baskets.length, "basket")} · ` +
        `${plural(ctx.data.entries.length, "purchase")} · ` +
        `${fmtSize(app)} used · ${fmtSize(free)} free`,
      warn: all / STORAGE_QUOTA >= 0.7,
    };
  } catch (err) {
    return {
      text: `Storage size unavailable: ${err instanceof Error ? err.message : String(err)}`,
      warn: false,
    };
  }
}

function categoryUsage(ctx: AppCtx, name: string): number {
  return (
    ctx.data.products.filter((x) => x.category === name).length +
    ctx.data.entries.filter((x) => x.category === name).length
  );
}

function CategoryValueSheet({
  ctx,
  targetName,
  onClose,
}: {
  ctx: AppCtx;
  targetName: string | null;
  onClose: () => void;
}) {
  const [last, setLast] = useState(targetName);
  if (targetName && targetName !== last) setLast(targetName);
  const shown = targetName ?? last;
  const cat = shown ? ctx.data.settings.categories.find((x) => x.name === shown) : undefined;
  useBackScreen(!!targetName && !!cat, onClose);

  const setColor = (color: Colour) => {
    if (!shown) return;
    ctx.change((draft) => {
      const item = draft.settings.categories.find((x) => x.name === shown);
      if (item) item.color = color;
    });
  };

  const remove = async () => {
    if (!shown || !cat) return;
    const used = categoryUsage(ctx, cat.name);
    if (
      used > 0 &&
      !(await ask(
        `Remove “${cat.name}”?`,
        `${plural(used, "record")} use it and will keep it.`,
        "Remove",
      ))
    ) {
      return;
    }
    ctx.change((draft) => {
      draft.settings.categories = draft.settings.categories.filter((x) => x.name !== shown);
    });
    onClose();
  };

  return (
    <GlassDialog open={!!targetName && !!cat} onOpenChange={(open) => !open && onClose()}>
      <GlassDialogContent {...PANE_GLASS} className={PANE_PLACE}>
        <GlassDialogTitle>{cat?.name ?? ""}</GlassDialogTitle>
        {cat && (
          <SheetBody>
            {/* Each choice is the category's own pill in that colour, the current one ringed. */}
            <div role="radiogroup" aria-label="Colour" className="flex flex-wrap gap-2 pt-1">
              {COLOURS.map((c) => (
                <button
                  key={c}
                  type="button"
                  role="radio"
                  aria-checked={cat.color === c}
                  aria-label={c}
                  onClick={() => setColor(c)}
                  className="grid h-11 max-w-full place-items-center rounded-full px-1.5 ring-current/60 aria-checked:ring-2"
                >
                  <Pill text={cat.name} colour={c} />
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => void remove()}
              className="h-11 rounded-2xl bg-current/5 text-[15px] font-medium text-red-600 dark:text-red-400"
            >
              Remove category
            </button>
            <Hint>Removing it keeps it on products and purchases that already carry it.</Hint>
          </SheetBody>
        )}
        <GlassDialogFooter>
          <GlassDialogClose variant="solid">Done</GlassDialogClose>
        </GlassDialogFooter>
      </GlassDialogContent>
    </GlassDialog>
  );
}

function CategoriesPanel({ ctx, onPick }: { ctx: AppCtx; onPick: (name: string) => void }) {
  const list = ctx.data.settings.categories;
  const [name, setName] = useState("");
  const [note, setNote] = useState("");

  const add = () => {
    const n = name.trim();
    if (!n) return;
    if (list.some((t) => t.name.toLowerCase() === n.toLowerCase())) {
      setNote(`“${n}” is already in the list.`);
      return;
    }
    const color = COLOURS.find((c) => c !== "gray" && !list.some((t) => t.color === c)) ?? "gray";
    ctx.change((draft) => {
      draft.settings.categories.push({ name: n, color });
    });
    setName("");
    setNote("");
  };

  return (
    <Panel>
      <SectionTitle>Categories · {list.length}</SectionTitle>
      <Hint>
        Category pills on products and purchases, filter menus, and editor suggestions. Tap a
        category to change its colour or remove it.
      </Hint>
      {list.length > 0 && (
        <ul className="my-3 flex flex-col">
          {list.map((cat) => {
            const used = categoryUsage(ctx, cat.name);
            return (
              <li key={cat.name}>
                <button
                  type="button"
                  onClick={() => onPick(cat.name)}
                  className="flex min-h-11 w-full items-center justify-between gap-2 border-b border-black/5 py-1.5 text-left last:border-b-0 dark:border-white/10"
                >
                  <Pill text={cat.name} colour={cat.color} />
                  <span className="flex items-center gap-2 text-xs text-neutral-500 [&>svg]:size-4">
                    {used > 0 && <span>{used}</span>}
                    <ChevronIcon />
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <form
        className="mt-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <input
          aria-label="New category"
          placeholder="New category"
          maxLength={40}
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            if (note) setNote("");
          }}
          className={`${fieldClass} flex-1`}
        />
        <button type="submit" className="h-10 rounded-xl bg-current/8 px-4 text-sm font-medium">
          Add
        </button>
      </form>
      {note && (
        <div className="mt-2">
          <Hint warn>{note}</Hint>
        </div>
      )}
    </Panel>
  );
}

function SetRow({
  icon,
  title,
  sub,
  onClick,
}: {
  icon: ReactNode;
  title: string;
  sub: ReactNode;
  onClick?: () => void;
}) {
  const body = (
    <>
      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-current/5 [&>img]:size-9 [&>img]:rounded-xl [&>svg]:size-5">
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-medium">{title}</span>
        <span className="block text-sm text-neutral-500">{sub}</span>
      </span>
      {onClick && (
        <span className="text-neutral-400 [&>svg]:size-4">
          <ChevronIcon />
        </span>
      )}
    </>
  );
  const cls =
    "flex w-full items-center gap-3 border-b border-black/5 py-2.5 text-left last:border-b-0 dark:border-white/10";
  return onClick ? (
    <button type="button" onClick={onClick} className={cls}>
      {body}
    </button>
  ) : (
    <div className={cls}>{body}</div>
  );
}

export function SettingsView({ ctx, onBack }: { ctx: AppCtx; onBack?: () => void }) {
  const [theme, setTheme] = useState<Theme>(currentTheme);
  const [editingCat, setEditingCat] = useState<string | null>(null);
  const storage = storageSummary(ctx);

  const handleBackup = async () => {
    try {
      await shareFile(
        `wise-cart-backup-${today()}.json`,
        JSON.stringify(ctx.data, null, 2),
        `Wise Cart backup · ${today()}`,
      );
      ctx.notify("Backup exported");
    } catch (err) {
      await tell("The backup failed.", err instanceof Error ? err.message : String(err));
    }
  };

  const handleRestore = async () => {
    let parsed: unknown;
    try {
      const text = await pickJsonFile();
      if (text === null) return;
      parsed = JSON.parse(text);
    } catch (err) {
      const why = err instanceof Error ? err.message : String(err);
      await tell("The file is not a backup.", `It could not be read as JSON (${why}).`);
      return;
    }
    if (!isData(parsed)) {
      await tell("The file is not a Wise Cart backup.", "It has no list of products.");
      return;
    }
    const next = upgrade(parsed);
    const ok = await ask(
      "Replace everything on this device with this backup?",
      `${plural(next.products.length, "product")} · ${plural(next.prices.length, "price")} · ${plural(next.baskets.length, "basket")} · ${plural(next.entries.length, "purchase")}. You can’t undo this.`,
      "Replace",
    );
    if (!ok) return;
    ctx.replace(next);
    ctx.notify("Backup restored");
  };

  const handleErase = async () => {
    // The slide alone is one gesture from losing everything: ask once more. A throw springs the
    // thumb back.
    const yes = await ask(
      "Erase everything?",
      "Every product, price, basket, purchase and setting on this device goes. You can’t undo this.",
      "Erase",
    );
    if (!yes) throw new Error("Erase cancelled");
    for (const k of APP_KEYS) localStorage.removeItem(k);
    chooseTheme("os", THEME_KEY);
    setTheme("os");
    ctx.reload();
    ctx.notify("Everything erased");
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Settings has no band: a plain heading, with Back only outside Snaptic's minimal bar. */}
      <div className="mt-1 flex items-center gap-3 px-1">
        {onBack && (
          <GlassButton
            aria-label="Back"
            material="tinted"
            icon={<BackIcon />}
            className={`w-10 shrink-0 !px-0 ${TINTED}`}
            onClick={onBack}
          />
        )}
        <h1 className="text-[28px] leading-tight font-extrabold tracking-tight">Settings</h1>
      </div>

      <Panel>
        <SectionTitle>Appearance</SectionTitle>
        <div className="flex items-center justify-between gap-3">
          <span>Theme</span>
          <GlassTabs
            aria-label="Theme"
            value={theme}
            onValueChange={(mode) => {
              chooseTheme(mode as Theme, THEME_KEY);
              setTheme(mode as Theme);
            }}
            options={THEMES}
          />
        </div>
      </Panel>

      <Panel>
        <SectionTitle>Display currency</SectionTitle>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <span>Show amounts in</span>
          <GlassTabs
            aria-label="Display currency"
            value={ctx.curPick}
            onValueChange={(c) => ctx.setCurrency(c)}
            options={CUR_TABS}
          />
        </div>
        <Hint>
          Prices and purchases are stored in euro and converted on screen at the latest EUR rate
          (cached for 12 h).
        </Hint>
        <div className="mt-1">
          <Hint>{fxStatus(ctx.fx, ctx.fxNote)}</Hint>
        </div>
        <div className="mt-3">
          <GlassActionButton
            material="tinted"
            className="bg-[#0088ff] text-white"
            pendingLabel="Refreshing"
            successLabel="Rates updated"
            errorLabel="Offline — using cache"
            resetAfter={2500}
            onAction={() => ctx.refreshRates(true)}
          >
            Refresh Rates
          </GlassActionButton>
        </div>
      </Panel>

      <CategoriesPanel ctx={ctx} onPick={setEditingCat} />
      <CategoryValueSheet ctx={ctx} targetName={editingCat} onClose={() => setEditingCat(null)} />

      <Panel>
        <SectionTitle>Data</SectionTitle>
        <SetRow
          icon={<BoxIcon />}
          title="Safely saved on this device"
          sub={
            <>
              {storage.text}
              {storage.warn && (
                <span className="block text-orange-600 dark:text-orange-400">
                  Storage is filling up — make a backup first.
                </span>
              )}
            </>
          }
        />
        <SetRow
          icon={<BackupIcon />}
          title="Make a backup"
          sub="All your products, prices, baskets, purchases and settings in one file."
          onClick={() => void handleBackup()}
        />
        <SetRow
          icon={<RestoreIcon />}
          title="Restore a backup"
          sub="Replace local records from a saved Wise Cart backup file."
          onClick={() => void handleRestore()}
        />
        <div className="mt-4 flex flex-col gap-2">
          <GlassSlideToConfirm
            size="md"
            fillClassName="bg-red-600 text-white"
            pendingLabel="Confirm to erase"
            successLabel="Erased"
            resetAfter={2000}
            onConfirm={handleErase}
          >
            Slide to erase everything
          </GlassSlideToConfirm>
          <Hint>
            Deletes every product, price, basket, purchase and setting on this device, then starts
            fresh.
          </Hint>
        </div>
      </Panel>

      <Panel>
        <SectionTitle>About</SectionTitle>
        <SetRow
          icon={<img src="./icon.png" alt="" />}
          title="Wise Cart"
          sub={`Version ${APP_VERSION} · what it does, your data, what’s new`}
          onClick={() => ctx.go({ kind: "about" })}
        />
        <SetRow
          icon={<HelpIcon />}
          title="Help"
          sub="A quick guide to using the app."
          onClick={() => ctx.go({ kind: "help" })}
        />
      </Panel>
    </div>
  );
}
