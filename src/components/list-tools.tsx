import type { ReactNode } from "react";

import { FilterIcon, PlusIcon, SearchIcon } from "@/components/icons";
import { GlassButton } from "@/components/liquid-glass";
import { GlassInput } from "@/components/liquid-glass/glass-input";
import {
  GlassMenu,
  GlassMenuContent,
  GlassMenuTrigger,
} from "@/components/liquid-glass/glass-menu";

/** A list's 48 px toolbar row inside the hero: search, filter menu, and New action. */
export function ListTools({
  query,
  onQuery,
  searchPlaceholder = "Search…",
  filters,
  filtered,
  newLabel,
  onNew,
}: {
  query: string;
  onQuery: (q: string) => void;
  searchPlaceholder?: string;
  filters?: ReactNode;
  filtered?: boolean;
  newLabel: string;
  /** Omitted on the archive shelf so new records cannot be added there. */
  onNew: (() => void) | null;
}) {
  return (
    <div className="flex items-center gap-2">
      <GlassInput
        size="lg"
        type="search"
        aria-label={searchPlaceholder}
        placeholder={searchPlaceholder}
        clearLabel="Clear search"
        start={<SearchIcon />}
        value={query}
        onValueChange={onQuery}
        className="min-w-0 flex-1"
      />
      {filters && (
        <GlassMenu>
          <GlassMenuTrigger
            aria-label={filtered ? "Filters (active)" : "Filters"}
            className="w-12 px-0"
          >
            <span className="relative">
              <FilterIcon />
              {filtered && (
                <span className="absolute -top-1 -right-1.5 size-2 rounded-full bg-[#3291FF]" />
              )}
            </span>
          </GlassMenuTrigger>
          <GlassMenuContent align="end" className="min-w-56">
            {filters}
          </GlassMenuContent>
        </GlassMenu>
      )}
      {onNew && (
        <GlassButton
          size="lg"
          aria-label={newLabel}
          icon={<PlusIcon />}
          className="w-12 !px-0"
          onClick={onNew}
        />
      )}
    </div>
  );
}
