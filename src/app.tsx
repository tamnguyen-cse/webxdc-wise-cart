import { useCallback, useEffect, useRef, useState } from "react";

import { BasketEditSheet, BasketViewSheet } from "@/components/basket-sheets";
import { BasketsView } from "@/components/baskets-view";
import { EntryEditSheet, EntryViewSheet } from "@/components/entry-sheet";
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
  AskHost,
  BackMenu,
  GearIcon,
  GlassButton,
  GlassMenuContent,
  GlassMenuRadioGroup,
  GlassMenuRadioItem,
  GlassMenuTrigger,
  GlassTabBar,
  type GlassTabBarItem,
  GlassToaster,
  TINTED,
  TINTED_FILL,
  TitleBar,
  toast,
  useBackScreen,
  useGlassBar,
  usePageOpen,
  useTabKeys,
  useTabScroll,
  useTabSwipe,
  useWarmToasts,
} from "@/ui";

type MainTab = Exclude<Tab, "settings">;

const NAV_TABS: readonly GlassTabBarItem<MainTab>[] = [
  { value: "products", label: "Products", icon: <ProductsIcon /> },
  { value: "baskets", label: "Baskets", icon: <BasketsIcon /> },
  { value: "log", label: "Log", icon: <LogIcon /> },
  { value: "stats", label: "Stats", icon: <StatsIcon /> },
];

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
        title="Settings (,)"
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
  const pageOpen = usePageOpen();
  const sliding = useRef<HTMLDivElement>(null);
  const { leave: leaveTab, savedOf } = useTabScroll<Tab>(tab);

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

  const toTab = useCallback(
    (index: number) => {
      const target = NAV_TABS[index];
      if (target) switchTab(target.value);
    },
    [switchTab],
  );

  useTabKeys({
    tabs: NAV_TABS.length,
    onTab: toTab,
    onSettings: toggleSettings,
    onHelp: () => setNav({ kind: "help" }),
  });

  useTabSwipe(
    sliding,
    NAV_TABS.findIndex((t) => t.value === tab),
    NAV_TABS.length,
    tab !== "settings",
    toTab,
    (index) => savedOf(NAV_TABS[index]?.value ?? "products"),
  );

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
    <div className="app-shell mx-auto min-h-dvh max-w-2xl overflow-x-clip px-4 pt-[max(16px,env(safe-area-inset-top))] pb-[calc(112px+env(safe-area-inset-bottom))]">
      {/* Hidden while a full-screen record page is open so shell glass never melts into its bar. */}
      <div className={pageOpen ? "invisible" : ""}>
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

      <div ref={sliding}>
        {error && (
          <p
            role="alert"
            className="mb-4 rounded-2xl bg-red-100 p-4 text-sm text-red-800 dark:bg-red-950 dark:text-red-200"
          >
            Saved data could not be read, so nothing is saved until this is fixed: {error}
          </p>
        )}

        {/* Keep all views mounted so switching tabs never rebuilds WebGL glass mid-animation. */}
        <main className="relative">
          <section role="tabpanel" aria-label="Products" hidden={tab !== "products"}>
            <ProductsView ctx={ctx} />
          </section>
          <section role="tabpanel" aria-label="Baskets" hidden={tab !== "baskets"}>
            <BasketsView ctx={ctx} />
          </section>
          <section role="tabpanel" aria-label="Log" hidden={tab !== "log"}>
            <LogView ctx={ctx} />
          </section>
          <section role="tabpanel" aria-label="Stats" hidden={tab !== "stats"}>
            <StatsView ctx={ctx} />
          </section>
          <section role="tabpanel" aria-label="Settings" hidden={tab !== "settings"}>
            <SettingsView ctx={ctx} onBack={glassBar ? undefined : leaveSettings} />
          </section>
        </main>
      </div>

      <ProductViewSheet ctx={ctx} nav={nav} />
      <ProductEditSheet ctx={ctx} nav={nav} />
      <BasketViewSheet ctx={ctx} nav={nav} />
      <BasketEditSheet ctx={ctx} nav={nav} />
      <EntryViewSheet ctx={ctx} nav={nav} />
      <EntryEditSheet ctx={ctx} nav={nav} />
      <AboutSheet ctx={ctx} nav={nav} />
      <HelpSheet ctx={ctx} nav={nav} />

      <AskHost />

      {/* The dock: an icon over a word for each tab, and a selection that lifts into a lens under a
          finger and can be dragged along the bar. Its glass reaches past the bar, so
          `overflow-x-clip` cuts it at the screen's edge. */}
      <nav className="pointer-events-none fixed inset-x-0 bottom-[max(12px,env(safe-area-inset-bottom))] z-10 flex justify-center overflow-x-clip px-4">
        <GlassTabBar
          aria-label="Sections"
          className="pointer-events-auto"
          value={tab === "settings" ? null : tab}
          onValueChange={switchTab}
          items={NAV_TABS}
        />
      </nav>

      <GlassToaster />
    </div>
  );
}
