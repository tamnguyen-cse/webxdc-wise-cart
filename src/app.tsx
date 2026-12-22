import { type ReactNode, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

import { AskHost } from "@/components/ask";
import { BasketEditSheet, BasketViewSheet } from "@/components/basket-sheets";
import { BasketsView } from "@/components/baskets-view";
import { EntryEditSheet } from "@/components/entry-sheet";
import { BasketsIcon, LogIcon, ProductsIcon, StatsIcon } from "@/components/icons";
import { AboutSheet, HelpSheet } from "@/components/info-sheets";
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
import {
  AFTER_DIALOG_MS,
  BackMenu,
  GearIcon,
  GlassButton,
  GlassMenuContent,
  GlassMenuRadioGroup,
  GlassMenuRadioItem,
  GlassMenuTrigger,
  GlassTabs,
  GlassToaster,
  TAB_HIGHLIGHT,
  TINTED,
  TINTED_FILL,
  TitleBar,
  toast,
  useBackScreen,
  useGlassBar,
  useWarmToasts,
} from "@/ui";

type MainTab = Exclude<Tab, "settings">;

/* Icons alone, as Instagram's dock: four tabs fit the smallest phone, and each says its name
   to a screen reader. */
const NAV_TABS: readonly { value: MainTab; label: string; icon: ReactNode }[] = [
  { value: "products", label: "Products", icon: <ProductsIcon /> },
  { value: "baskets", label: "Baskets", icon: <BasketsIcon /> },
  { value: "log", label: "Log", icon: <LogIcon /> },
  { value: "stats", label: "Stats", icon: <StatsIcon /> },
];

const OVERLAY_SEL = "[role=alertdialog], [role=dialog], [role=menu], [role=listbox]";

function hasOpenOverlay(): boolean {
  for (const el of document.querySelectorAll(OVERLAY_SEL)) {
    if (el.closest("[hidden], [data-closed], [inert]")) continue;
    if (el.checkVisibility?.() ?? true) return true;
  }
  return false;
}

/**
 * Each tab keeps its own window scroll, since one window scroll serves every view: the tab
 * switched to is scrolled back to where it was left before it paints.
 */
function useTabScroll(tab: Tab): () => void {
  const shown = useRef(tab);
  const saved = useRef<Partial<Record<Tab, number>>>({});
  useLayoutEffect(() => {
    if (shown.current === tab) return;
    shown.current = tab;
    scrollTo(0, saved.current[tab] ?? 0);
  }, [tab]);
  return useCallback(() => {
    saved.current[shown.current] = scrollY;
  }, []);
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
  prevTab: MainTab;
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

      if (e.metaKey || e.ctrlKey || e.altKey || typing || hasOpenOverlay()) return;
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

function TopBar({
  glassBar,
  sym,
  shown,
  fx,
  curPick,
  onCurrency,
  onSettings,
}: {
  glassBar: boolean;
  sym: string;
  shown: CurCode;
  fx: FxCache | null;
  curPick: CurCode;
  onCurrency: (next: CurCode) => void;
  onSettings: () => void;
}) {
  const brand = (
    <span className="flex min-w-0 items-center gap-2">
      <img src="./icon.png" alt="" width={28} height={28} className="rounded-lg" />
      <span className="truncate text-[15px] font-semibold">Wise Cart</span>
    </span>
  );

  const controls = (
    <span className="flex shrink-0 items-center gap-2">
      <BackMenu>
        <GlassMenuTrigger
          aria-label={`Currency: ${CURRENCIES[shown].name} · ${fxLine(fx)}`}
          data-glass-fill=""
          className={`!h-10 w-10 !px-0 ${TINTED_FILL}`}
        >
          {sym}
        </GlassMenuTrigger>
        <GlassMenuContent align="end">
          <GlassMenuRadioGroup value={curPick} onValueChange={(v) => onCurrency(v as CurCode)}>
            <GlassMenuRadioItem value="EUR">€ Euro</GlassMenuRadioItem>
            <GlassMenuRadioItem value="USD">$ US dollar</GlassMenuRadioItem>
            <GlassMenuRadioItem value="VND">₫ Vietnamese dong</GlassMenuRadioItem>
          </GlassMenuRadioGroup>
        </GlassMenuContent>
      </BackMenu>
      <GlassButton
        aria-label="Settings"
        title="Settings"
        icon={<GearIcon />}
        material="tinted"
        className={`w-10 !px-0 ${TINTED}`}
        onClick={onSettings}
      />
    </span>
  );

  if (glassBar) {
    return (
      <TitleBar soft>
        <span className="min-w-0 flex-1">{brand}</span>
        {controls}
      </TitleBar>
    );
  }
  return (
    <header className="mb-2 flex h-14 items-center justify-between gap-2">
      {brand}
      {controls}
    </header>
  );
}

export function App() {
  const { data, error, change, replace, reload } = useAppData();
  const [tab, setTab] = useState<Tab>("products");
  const [prevTab, setPrevTab] = useState<MainTab>("products");
  const [nav, setNav] = useState<Nav>(null);
  const [curPick, setCurPick] = useState<CurCode>(() => loadCur());
  const [fx, setFx] = useState<FxCache | null>(() => loadFx());
  const [fxNote, setFxNote] = useState("");
  const glassBar = useGlassBar();
  const leaveTab = useTabScroll(tab);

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

  const switchTab = useCallback(
    (next: Tab) => {
      leaveTab();
      if (next !== "settings") setPrevTab(next);
      setTab(next);
    },
    [leaveTab],
  );

  const toggleSettings = useCallback(() => {
    if (tab !== "settings") {
      leaveTab();
      setPrevTab(tab);
      setTab("settings");
    } else {
      leaveTab();
      setTab(prevTab);
    }
  }, [leaveTab, prevTab, tab]);

  const leaveSettings = useCallback(() => {
    if (tab === "settings") {
      leaveTab();
      setTab(prevTab);
    }
  }, [leaveTab, prevTab, tab]);

  useBackScreen(tab === "settings", leaveSettings);
  useShortcuts({
    tab,
    prevTab,
    nav,
    onTab: switchTab,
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
  const pageOpen =
    nav?.kind === "product" ||
    nav?.kind === "basket" ||
    ((nav?.kind === "product-edit" || nav?.kind === "basket-edit") && nav.fromView);

  return (
    <div className="app-shell mx-auto min-h-dvh max-w-2xl overflow-x-clip px-4 pt-[max(16px,env(safe-area-inset-top))] pb-[calc(112px+env(safe-area-inset-bottom))]">
      {/* Hidden while a full-screen record page is open so shell glass never melts into its bar. */}
      <div hidden={pageOpen}>
        <TopBar
          glassBar={glassBar}
          sym={sym}
          shown={shown}
          fx={fx}
          curPick={curPick}
          onCurrency={setCurrency}
          onSettings={toggleSettings}
        />
      </div>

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
          <SettingsView ctx={ctx} onBack={glassBar ? undefined : leaveSettings} />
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

      {/* One wide frosted pill floating over the page, icons alone: plain CSS frost so scrolling
          stays smooth, opaque selected pill carried by the glass lens. */}
      <nav
        aria-label="Sections"
        className="fixed inset-x-0 bottom-[max(12px,env(safe-area-inset-bottom))] z-10 flex justify-center px-2"
      >
        <GlassTabs
          aria-label="Sections"
          size="lg"
          className="w-full max-w-md justify-between !bg-white/70 p-1.5 shadow-lg ring-1 shadow-black/10 ring-black/5 backdrop-blur-xl backdrop-saturate-150 dark:!bg-neutral-900/70 dark:shadow-black/40 dark:ring-white/10 [&_svg]:!size-6 [&>[role=radio]]:h-11 [&>[role=radio]]:flex-1"
          highlightClassName={TAB_HIGHLIGHT}
          value={tab === "settings" ? null : tab}
          onValueChange={(next) => switchTab(next as MainTab)}
          options={NAV_TABS.map((t) => ({
            value: t.value,
            label: "",
            icon: t.icon,
            "aria-label": t.label,
          }))}
        />
      </nav>

      <GlassToaster />
    </div>
  );
}
