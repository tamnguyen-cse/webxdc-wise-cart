import { useCallback, useEffect, useState } from "react";

import { AskHost, cancelQuestion } from "@/components/ask";
import { BasketEditSheet, BasketViewSheet } from "@/components/basket-sheets";
import { BasketsView } from "@/components/baskets-view";
import { EntryEditSheet } from "@/components/entry-sheet";
import { ChevronLeftIcon, GearIcon } from "@/components/icons";
import { AboutSheet, HelpSheet } from "@/components/info-sheets";
import {
  GlassButtonGroup,
  GlassButtonGroupItem,
  GlassButtonGroupSeparator,
  GlassTabs,
} from "@/components/liquid-glass";
import { warmLean } from "@/components/liquid-glass/glass-gather";
import {
  GlassMenu,
  GlassMenuContent,
  GlassMenuRadioGroup,
  GlassMenuRadioItem,
  GlassMenuTrigger,
} from "@/components/liquid-glass/glass-menu";
import { GlassToaster, toast } from "@/components/liquid-glass/glass-toast";
import { LogView } from "@/components/log-view";
import { ProductEditSheet, ProductViewSheet } from "@/components/product-sheets";
import { ProductsView } from "@/components/products-view";
import { SettingsView } from "@/components/settings-view";
import { StatsView } from "@/components/stats-view";
import {
  CURRENCIES,
  type CurCode,
  type FxCache,
  curSym,
  fetchLatestFx,
  fxLine,
  loadCur,
  loadFx,
  saveCur,
  shownCur,
} from "@/lib/currency";
import { type AppCtx, type Nav, type Tab } from "@/lib/nav";
import { useAppData } from "@/lib/use-app-data";
import { bindTitleBar, showBackButton } from "@/lib/webxdc";

/* Words only on the 4-tab dock so every label fits comfortably at 48 px (lg) on a 375–393 px phone. */
const NAV_TABS = [
  { value: "products", label: "Products" },
  { value: "baskets", label: "Baskets" },
  { value: "log", label: "Log" },
  { value: "stats", label: "Stats" },
] as const;

const TITLES: Record<Tab, string> = {
  products: "Products",
  baskets: "Baskets",
  log: "Log",
  stats: "Stats",
  settings: "Settings",
};

const AFTER_DIALOG_MS = 200;

function useWarmToasts() {
  useEffect(() => {
    const warm = () => warmLean({ x: innerWidth - 120, y: 48 });
    if ("requestIdleCallback" in window) {
      const id = requestIdleCallback(warm, { timeout: 2000 });
      return () => cancelIdleCallback(id);
    }
    const id = setTimeout(warm, 800);
    return () => clearTimeout(id);
  }, []);
}

function useMessengerBar(hasOverlay: boolean, onLeaveSettings: () => void) {
  useEffect(() => {
    void bindTitleBar();
  }, []);

  useEffect(() => {
    void showBackButton(hasOverlay);
  }, [hasOverlay]);

  useEffect(() => {
    const onBack = () => {
      if (cancelQuestion()) return;
      const openDialog = document.querySelector("[role='dialog'], [role='alertdialog']");
      if (openDialog) {
        const target = document.activeElement ?? openDialog;
        target.dispatchEvent(
          new KeyboardEvent("keydown", {
            key: "Escape",
            code: "Escape",
            bubbles: true,
            cancelable: true,
          }),
        );
        return;
      }
      onLeaveSettings();
    };
    window.addEventListener("webxdc-back", onBack);
    return () => window.removeEventListener("webxdc-back", onBack);
  }, [onLeaveSettings]);
}

function useShortcuts({
  tab,
  prevTab,
  nav,
  onTab,
  onOpenSettings,
  onNav,
}: {
  tab: Tab;
  prevTab: Tab;
  nav: Nav;
  onTab: (next: Tab) => void;
  onOpenSettings: () => void;
  onNav: (next: Nav) => void;
}) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing) return;
      const target = e.target as HTMLElement | null;
      const typing =
        !!target && (/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || target.isContentEditable);

      if (nav !== null) {
        if (!e.metaKey && !e.ctrlKey && !e.altKey && !typing && (e.key === "e" || e.key === "E")) {
          if (nav.kind === "product") {
            e.preventDefault();
            onNav({ kind: "product-edit", id: nav.id, fromView: true });
          } else if (nav.kind === "basket") {
            e.preventDefault();
            onNav({ kind: "basket-edit", id: nav.id, fromView: true });
          }
        }
        return;
      }

      if (e.metaKey || e.ctrlKey || e.altKey || typing) return;
      if (e.key === "Escape" && tab === "settings") onTab(prevTab);
      else if (e.key === "1") onTab("products");
      else if (e.key === "2") onTab("baskets");
      else if (e.key === "3") onTab("log");
      else if (e.key === "4") onTab("stats");
      else if (e.key === ",") onOpenSettings();
      else if (e.key === "?") onNav({ kind: "help" });
      else if (e.key === "n" || e.key === "N") {
        if (tab === "products") onNav({ kind: "product-edit", id: null, fromView: false });
        else if (tab === "baskets") onNav({ kind: "basket-edit", id: null, fromView: false });
        else if (tab === "log") onNav({ kind: "entry-edit", id: null });
        else return;
      } else if (e.key === "/") {
        const search = document.querySelector<HTMLInputElement>(
          `section:not([hidden]) input[type="search"]`,
        );
        if (!search) return;
        e.preventDefault();
        search.focus();
        return;
      } else {
        return;
      }
      e.preventDefault();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [nav, onNav, onOpenSettings, onTab, prevTab, tab]);
}

export function App() {
  const { data, error, change, replace, reload } = useAppData();
  const [tab, setTab] = useState<Tab>("products");
  const [prevTab, setPrevTab] = useState<Tab>("products");
  const [nav, setNav] = useState<Nav>(null);
  const [curPick, setCurPick] = useState<CurCode>(() => loadCur());
  const [fx, setFx] = useState<FxCache | null>(() => loadFx());
  const [fxNote, setFxNote] = useState("");

  useWarmToasts();

  const refreshRates = useCallback(
    async (force: boolean) => {
      const res = await fetchLatestFx(fx, force);
      setFx(res.fx);
      setFxNote(res.note);
      if (force && !res.updated && res.note) throw new Error(res.note);
    },
    [fx],
  );

  useEffect(() => {
    const sync = () => {
      void fetchLatestFx(loadFx(), false).then((res) => {
        if (res.fx) setFx(res.fx);
        if (res.note) setFxNote(res.note);
      });
    };
    sync();
    window.addEventListener("online", sync);
    return () => window.removeEventListener("online", sync);
  }, []);

  const setCurrency = useCallback(
    (next: CurCode) => {
      setCurPick(next);
      saveCur(next);
      if (next !== "EUR") void refreshRates(false).catch(() => undefined);
    },
    [refreshRates],
  );

  const toggleSettings = useCallback(() => {
    if (tab !== "settings") {
      setPrevTab(tab);
      setTab("settings");
    } else {
      setTab(prevTab);
    }
    scrollTo({ top: 0 });
  }, [prevTab, tab]);

  const leaveSettings = useCallback(() => {
    if (tab === "settings") setTab(prevTab);
  }, [prevTab, tab]);

  useMessengerBar(nav !== null || tab === "settings", leaveSettings);
  useShortcuts({
    tab,
    prevTab,
    nav,
    onTab: (next) => {
      setTab(next);
      scrollTo({ top: 0 });
    },
    onOpenSettings: toggleSettings,
    onNav: setNav,
  });

  const notify = useCallback((text: string) => {
    setTimeout(() => toast.success(text), AFTER_DIALOG_MS);
  }, []);

  const ctx: AppCtx = {
    data,
    change,
    replace,
    reload: () => {
      reload();
      setCurPick(loadCur());
      setFx(loadFx());
      setFxNote("");
    },
    curPick,
    setCurrency,
    fx,
    fxNote,
    refreshRates,
    go: setNav,
    notify,
  };

  const sym = curSym(curPick, fx);
  const shown = shownCur(curPick, fx);

  return (
    <div className="app-shell mx-auto min-h-dvh max-w-2xl px-4 pt-[max(16px,env(safe-area-inset-top))] pb-[calc(96px+env(safe-area-inset-bottom))]">
      <header className="app-header mb-3 flex h-14 items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <img src="./icon.png" alt="" className="size-8 shrink-0 rounded-xl shadow-xs" />
          <h1 className="truncate text-2xl font-bold tracking-tight">{TITLES[tab]}</h1>
        </div>

        <GlassMenu>
          <GlassButtonGroup
            aria-label="Currency and settings"
            size="md"
            className="bg-white text-neutral-900 dark:bg-neutral-800 dark:text-neutral-100"
          >
            <GlassMenuTrigger asChild>
              <GlassButtonGroupItem
                aria-label={`Currency: ${CURRENCIES[shown].name} · ${fxLine(fx)}`}
              >
                {sym}
              </GlassButtonGroupItem>
            </GlassMenuTrigger>
            <GlassButtonGroupSeparator />
            <GlassButtonGroupItem
              aria-label={tab === "settings" ? "Leave Settings" : "Settings"}
              onClick={toggleSettings}
            >
              {tab === "settings" ? <ChevronLeftIcon /> : <GearIcon />}
            </GlassButtonGroupItem>
          </GlassButtonGroup>
          <GlassMenuContent align="end">
            <GlassMenuRadioGroup value={curPick} onValueChange={(v) => setCurrency(v as CurCode)}>
              <GlassMenuRadioItem value="EUR">€ Euro</GlassMenuRadioItem>
              <GlassMenuRadioItem value="USD">$ US dollar</GlassMenuRadioItem>
              <GlassMenuRadioItem value="VND">₫ Vietnamese dong</GlassMenuRadioItem>
            </GlassMenuRadioGroup>
          </GlassMenuContent>
        </GlassMenu>
      </header>

      {error && (
        <p
          role="alert"
          className="mb-4 rounded-2xl bg-red-100 p-4 text-sm text-red-800 dark:bg-red-950 dark:text-red-200"
        >
          Saved data could not be read, so nothing is saved until this is fixed: {error}
        </p>
      )}

      {/* Keep all views mounted so switching tabs never rebuilds WebGL glass mid-animation. */}
      <main>
        <section hidden={tab !== "products"}>
          <ProductsView ctx={ctx} />
        </section>
        <section hidden={tab !== "baskets"}>
          <BasketsView ctx={ctx} />
        </section>
        <section hidden={tab !== "log"}>
          <LogView ctx={ctx} />
        </section>
        <section hidden={tab !== "stats"}>
          <StatsView ctx={ctx} />
        </section>
        <section hidden={tab !== "settings"}>
          <SettingsView ctx={ctx} />
        </section>
      </main>

      <ProductViewSheet ctx={ctx} nav={nav} />
      <ProductEditSheet ctx={ctx} nav={nav} />
      <BasketViewSheet ctx={ctx} nav={nav} />
      <BasketEditSheet ctx={ctx} nav={nav} />
      <EntryEditSheet ctx={ctx} nav={nav} />
      <AboutSheet ctx={ctx} nav={nav} />
      <HelpSheet ctx={ctx} nav={nav} />

      <AskHost />

      <nav
        hidden={tab === "settings"}
        className="fixed inset-x-0 bottom-[max(12px,env(safe-area-inset-bottom))] z-20 flex justify-center px-3"
      >
        <GlassTabs
          aria-label="Sections"
          size="lg"
          value={tab === "settings" ? null : tab}
          onValueChange={(next) => {
            setTab(next);
            scrollTo({ top: 0 });
          }}
          options={NAV_TABS}
          className="bg-white/80 shadow-lg shadow-black/8 backdrop-blur-xl dark:bg-neutral-900/85 dark:shadow-black/40"
        />
      </nav>

      <GlassToaster />
    </div>
  );
}
