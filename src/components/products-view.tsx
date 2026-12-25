import { useMemo, useState } from "react";

import { ProductsIcon } from "@/components/icons";
import { runDeleteProduct } from "@/components/product-sheets";
import { bestPickOf, bestUnitPrice } from "@/lib/comparison";
import { unitText } from "@/lib/currency";
import {
  type Product,
  catColour,
  categories,
  live,
  poolOf,
  pricesOf,
  productHay,
  variationsOf,
} from "@/lib/model";
import type { AppCtx } from "@/lib/nav";
import { packText, plural, toNum } from "@/lib/units";
import {
  EmptyPanel,
  GlassMenuGroup,
  GlassMenuItem,
  GlassMenuLabel,
  GlassMenuRadioGroup,
  GlassMenuRadioItem,
  GlassMenuSeparator,
  GlassMenuSub,
  GlassMenuSubContent,
  GlassMenuSubTrigger,
  GrowingList,
  ListTools,
  Pill,
  RowCard,
  TabHero,
} from "@/ui";

type SortKey = "name" | "price" | "price-desc" | "category" | "updated";

const SORTS: { value: SortKey; label: string }[] = [
  { value: "name", label: "Name" },
  { value: "price", label: "Cheapest unit price" },
  { value: "price-desc", label: "Dearest unit price" },
  { value: "category", label: "Category" },
  { value: "updated", label: "Recently updated" },
];

const STEP = 20;

function emptyText(query: string, archivedShelf: boolean, hasFilter: boolean): string {
  const q = query.trim();
  if (q) return `No products match “${q}”.`;
  if (hasFilter) return "No products match these filters.";
  return archivedShelf ? "Nothing archived." : "No products yet. Add one with +.";
}

function ProductRow({
  p,
  ctx,
  onOpen,
  onDelete,
}: {
  p: Product;
  ctx: AppCtx;
  onOpen: () => void;
  onDelete: () => void;
}) {
  const pool = poolOf(ctx.data, p);
  const pick = bestPickOf(pool);
  const varCount = variationsOf(ctx.data, p.id).length;
  const priceCount = pricesOf(ctx.data, p.id).length;
  const metaBits = [plural(varCount, "variation"), plural(priceCount, "price")];
  if (toNum(p.amount) > 0) metaBits.push(`usually ${packText(p.amount, p.unit)}`);

  const hasPills = !!p.category || !!p.archived || !!(pick && (pick.pinned || !pick.onNewest));

  return (
    <RowCard name={p.name || "product"} onOpen={onOpen} onDelete={onDelete}>
      <span className="flex w-full items-baseline justify-between gap-3">
        <span className="min-w-0 truncate text-[16px] font-semibold tracking-tight">
          {p.name || "Untitled"}
        </span>
        {pick ? (
          <span className="shrink-0 font-semibold text-emerald-700 tabular-nums dark:text-emerald-400">
            {unitText(pick.unitPrice, pick.offer.row.unit, ctx.curPick, ctx.fx)}
          </span>
        ) : (
          <span className="shrink-0 text-xs text-neutral-400">No price</span>
        )}
      </span>

      {hasPills && (
        <span className="flex flex-wrap gap-1.5">
          {p.category && <Pill colour={catColour(ctx.data, p.category)}>{p.category}</Pill>}
          {pick?.pinned && pick.isCheapest && <Pill colour="blue">pinned</Pill>}
          {pick?.pinned && !pick.isCheapest && <Pill colour="orange">pinned · not cheapest</Pill>}
          {pick && !pick.onNewest && <Pill colour="gray">older version</Pill>}
          {p.archived && <Pill colour="gray">{`archived ${p.archived}`}</Pill>}
        </span>
      )}

      <span className="text-sm text-neutral-600 dark:text-neutral-400">
        {pick
          ? `${pick.variation.name} (${packText(pick.offer.row.pack, pick.offer.row.unit)}) at ${pick.offer.row.market || "—"}`
          : "No comparable price recorded yet"}
      </span>

      <span className="text-xs text-neutral-500">{metaBits.join(" · ")}</span>

      {p.notes && (
        <span className="line-clamp-2 text-sm whitespace-pre-line text-neutral-500">{p.notes}</span>
      )}
    </RowCard>
  );
}

export function ProductsView({ ctx }: { ctx: AppCtx }) {
  const [query, setQuery] = useState("");
  const [cat, setCat] = useState("");
  const [sort, setSort] = useState<SortKey>("name");
  const [archivedShelf, setArchivedShelf] = useState(false);

  const cats = useMemo(() => categories(ctx.data), [ctx.data]);
  const liveCount = useMemo(() => live(ctx.data.products).length, [ctx.data.products]);
  const archivedCount = ctx.data.products.length - liveCount;
  const storeCount = useMemo(
    () => new Set(ctx.data.prices.map((x) => String(x.market || "").trim()).filter(Boolean)).size,
    [ctx.data.prices],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = ctx.data.products.filter((x) => !!x.archived === archivedShelf);
    if (cat) list = list.filter((p) => (p.category || "") === cat);
    if (q) list = list.filter((p) => productHay(ctx.data, p).includes(q));
    const byName = (a: Product, b: Product) =>
      String(a.name || "").localeCompare(String(b.name || ""));
    const copy = list.slice();
    if (sort === "price") {
      copy.sort((a, b) => {
        const pa = bestUnitPrice(ctx.data, a) ?? Infinity;
        const pb = bestUnitPrice(ctx.data, b) ?? Infinity;
        return pa - pb || byName(a, b);
      });
    } else if (sort === "price-desc") {
      copy.sort((a, b) => {
        const pa = bestUnitPrice(ctx.data, a) ?? -1;
        const pb = bestUnitPrice(ctx.data, b) ?? -1;
        return pb - pa || byName(a, b);
      });
    } else if (sort === "category") {
      copy.sort(
        (a, b) => String(a.category || "").localeCompare(String(b.category || "")) || byName(a, b),
      );
    } else if (sort === "updated") {
      copy.sort(
        (a, b) => String(b.updated || "").localeCompare(String(a.updated || "")) || byName(a, b),
      );
    } else {
      copy.sort(byName);
    }
    return copy;
  }, [ctx.data, archivedShelf, cat, query, sort]);

  const hasFilters = !!(cat || sort !== "name" || archivedShelf);
  const sortLabel = SORTS.find((s) => s.value === sort)?.label ?? "Name";

  const filterMenu = (
    <>
      <GlassMenuGroup>
        <GlassMenuLabel>Show</GlassMenuLabel>
        <GlassMenuRadioGroup
          value={archivedShelf ? "archive" : "active"}
          onValueChange={(v) => setArchivedShelf(v === "archive")}
        >
          <GlassMenuRadioItem value="active">Active ({liveCount})</GlassMenuRadioItem>
          <GlassMenuRadioItem value="archive">Archive ({archivedCount})</GlassMenuRadioItem>
        </GlassMenuRadioGroup>
      </GlassMenuGroup>
      <GlassMenuSeparator />
      <GlassMenuSub>
        <GlassMenuSubTrigger>Sort: {sortLabel}</GlassMenuSubTrigger>
        <GlassMenuSubContent>
          <GlassMenuRadioGroup value={sort} onValueChange={(v) => setSort(v as SortKey)}>
            {SORTS.map((s) => (
              <GlassMenuRadioItem key={s.value} value={s.value}>
                {s.label}
              </GlassMenuRadioItem>
            ))}
          </GlassMenuRadioGroup>
        </GlassMenuSubContent>
      </GlassMenuSub>
      {cats.length > 0 && (
        <GlassMenuSub>
          <GlassMenuSubTrigger>Category{cat ? `: ${cat}` : ""}</GlassMenuSubTrigger>
          <GlassMenuSubContent>
            <GlassMenuRadioGroup
              className="max-h-72 overflow-y-auto"
              value={cat || "*"}
              onValueChange={(v) => setCat(v === "*" ? "" : v)}
            >
              <GlassMenuRadioItem value="*">All categories</GlassMenuRadioItem>
              {cats.map((c) => (
                <GlassMenuRadioItem key={c} value={c}>
                  {c}
                </GlassMenuRadioItem>
              ))}
            </GlassMenuRadioGroup>
          </GlassMenuSubContent>
        </GlassMenuSub>
      )}
      {hasFilters && (
        <>
          <GlassMenuSeparator />
          <GlassMenuItem
            onSelect={() => {
              setCat("");
              setSort("name");
              setArchivedShelf(false);
            }}
          >
            Reset filters
          </GlassMenuItem>
        </>
      )}
    </>
  );

  return (
    <div>
      <TabHero
        tone="indigo"
        icon={<ProductsIcon />}
        title="Products"
        summary={`${plural(liveCount, "product")}${archivedCount ? ` · ${archivedCount} archived` : ""}`}
        kicker={archivedShelf ? "Archive" : "Price coverage"}
        stats={
          archivedShelf
            ? [
                { value: archivedCount ? String(archivedCount) : "—", label: "archived" },
                {
                  value: ctx.data.prices.length ? String(ctx.data.prices.length) : "—",
                  label: ctx.data.prices.length === 1 ? "recorded price" : "recorded prices",
                },
              ]
            : [
                {
                  value: ctx.data.prices.length ? String(ctx.data.prices.length) : "—",
                  label: ctx.data.prices.length === 1 ? "recorded price" : "recorded prices",
                },
                {
                  value: storeCount ? String(storeCount) : "—",
                  label: storeCount === 1 ? "store" : "stores",
                },
              ]
        }
      >
        <ListTools
          query={query}
          onQuery={setQuery}
          searchLabel="Search products"
          menu={filterMenu}
          menuChanged={hasFilters}
          newLabel="New product"
          onNew={
            archivedShelf ? null : () => ctx.go({ kind: "product-edit", id: null, fromView: false })
          }
        />
      </TabHero>

      {(archivedShelf || cat || sort !== "name") && (
        <p className="mb-2 px-1 text-sm text-neutral-500">
          {[
            archivedShelf ? "Archive" : "",
            cat ? `Category: ${cat}` : "",
            sort !== "name" ? `Sorted by ${sortLabel.toLowerCase()}` : "",
            plural(filtered.length, "product"),
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      )}

      {filtered.length === 0 ? (
        <EmptyPanel>{emptyText(query, archivedShelf, !!cat)}</EmptyPanel>
      ) : (
        <GrowingList
          items={filtered}
          step={STEP}
          resetKey={`${query}|${cat}|${sort}|${archivedShelf}`}
          keyOf={(p) => p.id}
        >
          {(p) => (
            <ProductRow
              p={p}
              ctx={ctx}
              onOpen={() => ctx.go({ kind: "product", id: p.id })}
              onDelete={() => void runDeleteProduct(ctx, p.id)}
            />
          )}
        </GrowingList>
      )}
    </div>
  );
}
