import { useState } from "react";

import type { CurCode, FxCache } from "@/lib/currency";
import type { AppState } from "@/lib/model";

export type Tab = "products" | "baskets" | "log" | "stats" | "settings";

export type Nav =
  | { kind: "product"; id: string }
  | { kind: "product-edit"; id: string | null; fromView: boolean }
  | { kind: "basket"; id: string }
  | { kind: "basket-edit"; id: string | null; fromView: boolean }
  | { kind: "entry"; id: string }
  | { kind: "entry-edit"; id: string | null; fromView: boolean }
  | { kind: "about" }
  | { kind: "help" }
  | null;

export type AppCtx = {
  data: AppState;
  change: (edit: (draft: AppState) => void) => void;
  replace: (next: AppState) => void;
  reload: () => void;
  curPick: CurCode;
  setCurrency: (next: CurCode) => void;
  fx: FxCache | null;
  fxNote: string;
  refreshRates: (force: boolean) => Promise<void>;
  go: (next: Nav) => void;
  notify: (text: string) => void;
};

/**
 * Keep the last value `pick` matched in `nav` while its dialog animates closed, reporting
 * `open` for whether it is currently active.
 */
export function useLatest<T>(
  nav: Nav,
  pick: (nav: Nav) => T | null,
): { open: boolean; value: T | null } {
  const now = pick(nav);
  const [last, setLast] = useState<T | null>(now);
  if (now !== null && now !== last) setLast(now);
  return { open: now !== null, value: now ?? last };
}
