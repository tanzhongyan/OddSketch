"use client";

import type { AdminItem, CosmeticKind, CosmeticRarity, ItemState } from "@repo/shared/contract";
import { Plus, Zap } from "lucide-react";
import Link from "next/link";
import { ItemThumb } from "~/features/shop";
import { Badge } from "~/shared/components/ui/badge";
import { Input } from "~/shared/components/ui/input";
import { Label } from "~/shared/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/shared/components/ui/select";
import { DataTable, type DataTableColumn } from "../../components/data-table";
import { type ErrorInfo, formatPoints } from "../../lib/format";
import { itemStateLabel, SHOP_KINDS, SHOP_RARITIES, SHOP_STATES } from "./shop-helpers";

export interface ShopListViewProps {
  kindFilter: CosmeticKind | "all";
  rarityFilter: CosmeticRarity | "all";
  stateFilter: ItemState | "all";
  search: string;
  onKindChange: (val: CosmeticKind | "all") => void;
  onRarityChange: (val: CosmeticRarity | "all") => void;
  onStateChange: (val: ItemState | "all") => void;
  onSearchChange: (val: string) => void;
  rows: readonly AdminItem[];
  loading?: boolean;
  loadingMore?: boolean;
  hasMore?: boolean;
  onLoadMore?: () => void;
  error?: ErrorInfo | null;
  onRetry?: () => void;
}

/** Shop catalogue list with kind, rarity, state filters, search, and cursor paging. */
export function ShopListView({
  kindFilter,
  rarityFilter,
  stateFilter,
  search,
  onKindChange,
  onRarityChange,
  onStateChange,
  onSearchChange,
  rows,
  loading = false,
  loadingMore = false,
  hasMore = false,
  onLoadMore,
  error = null,
  onRetry,
}: ShopListViewProps) {
  const columns: DataTableColumn<AdminItem>[] = [
    {
      key: "item",
      header: "Item",
      cell: (row) => (
        <div className="flex items-center gap-3">
          <div className="flex size-11 shrink-0 items-center justify-center rounded-lg border-2 border-border bg-chip p-1">
            <ItemThumb item={row} className="size-full object-contain" />
          </div>
          <div className="flex min-w-0 flex-col">
            <Link
              href={`/admin/shop/${row.id}`}
              className="font-bold text-foreground underline decoration-border/60 underline-offset-2 hover:text-brand-purple-ink"
            >
              {row.name}
            </Link>
            <span className="font-mono text-xs text-muted-foreground">{row.id}</span>
          </div>
        </div>
      ),
    },
    {
      key: "kind",
      header: "Kind",
      cell: (row) => <span className="capitalize">{row.kind}</span>,
    },
    {
      key: "rarity",
      header: "Rarity",
      cell: (row) => (
        <Badge variant="secondary" className="border border-border font-bold capitalize">
          {row.rarity}
        </Badge>
      ),
    },
    {
      key: "price",
      header: "Price / Tier",
      align: "right",
      cell: (row) =>
        row.pricePoints !== null ? (
          <span className="font-mono font-bold">{formatPoints(row.pricePoints)} pts</span>
        ) : row.sponsorTier ? (
          <Badge variant="outline" className="border-border font-mono font-bold">
            {row.sponsorTier}
          </Badge>
        ) : (
          <span className="text-xs text-muted-foreground capitalize">{row.obtain}</span>
        ),
    },
    {
      key: "stock",
      header: "Stock / Sold",
      align: "right",
      cell: (row) => (
        <span className="font-mono text-sm">
          {row.stock === null ? "∞" : row.stock} left · <strong>{row.unitsSold}</strong> sold
        </span>
      ),
    },
    {
      key: "endsAt",
      header: "End date",
      cell: (row) => <span className="font-mono text-xs">{row.endsAt ?? "—"}</span>,
    },
    {
      key: "state",
      header: "State",
      cell: (row) => (
        <Badge
          variant={
            row.state === "on_sale"
              ? "default"
              : row.state === "retired"
                ? "destructive"
                : "secondary"
          }
          className="border border-border font-bold"
        >
          {itemStateLabel(row.state)}
        </Badge>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="m-0 font-heading text-4xl leading-tight">Shop items</h1>
          <p className="m-0 text-base text-muted-foreground">
            Manage cosmetics, limited stock, end dates, uploaded art, and retirement.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            href="/admin/shop/power-ups"
            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border-2 border-border bg-card px-4 text-sm font-bold text-foreground shadow-[2px_3px_0_var(--color-shadow)] hover:bg-secondary"
          >
            <Zap aria-hidden="true" className="size-4" />
            <span>Power-ups</span>
          </Link>
          <Link
            href="/admin/shop/new"
            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border-2 border-border bg-primary px-4 text-sm font-bold text-primary-foreground shadow-[2px_3px_0_var(--color-shadow)] hover:bg-primary/90"
          >
            <Plus aria-hidden="true" className="size-4" />
            <span>New item</span>
          </Link>
        </div>
      </header>

      <div className="flex flex-wrap items-end gap-3">
        <div className="flex min-w-52 flex-1 flex-col gap-1">
          <Label
            htmlFor="shop-search"
            className="text-xs font-bold text-muted-foreground uppercase"
          >
            Search
          </Label>
          <Input
            id="shop-search"
            type="search"
            value={search}
            placeholder="Search by item name or slug..."
            onChange={(e) => onSearchChange(e.target.value)}
            className="h-10 border-2 border-border bg-card"
          />
        </div>

        <div className="flex flex-col gap-1">
          <Label htmlFor="shop-kind" className="text-xs font-bold text-muted-foreground uppercase">
            Kind
          </Label>
          <Select
            value={kindFilter}
            onValueChange={(v) => {
              if (v) onKindChange(v as CosmeticKind | "all");
            }}
          >
            <SelectTrigger id="shop-kind" className="h-10 w-36 border-2 border-border bg-card">
              <SelectValue>{kindFilter === "all" ? "All kinds" : kindFilter}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All kinds</SelectItem>
              {SHOP_KINDS.map((k) => (
                <SelectItem key={k} value={k}>
                  {k}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex flex-col gap-1">
          <Label
            htmlFor="shop-rarity"
            className="text-xs font-bold text-muted-foreground uppercase"
          >
            Rarity
          </Label>
          <Select
            value={rarityFilter}
            onValueChange={(v) => {
              if (v) onRarityChange(v as CosmeticRarity | "all");
            }}
          >
            <SelectTrigger id="shop-rarity" className="h-10 w-40 border-2 border-border bg-card">
              <SelectValue>{rarityFilter === "all" ? "All rarities" : rarityFilter}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All rarities</SelectItem>
              {SHOP_RARITIES.map((r) => (
                <SelectItem key={r} value={r}>
                  {r}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex flex-col gap-1">
          <Label htmlFor="shop-state" className="text-xs font-bold text-muted-foreground uppercase">
            State
          </Label>
          <Select
            value={stateFilter}
            onValueChange={(v) => {
              if (v) onStateChange(v as ItemState | "all");
            }}
          >
            <SelectTrigger id="shop-state" className="h-10 w-40 border-2 border-border bg-card">
              <SelectValue>
                {stateFilter === "all" ? "All states" : itemStateLabel(stateFilter)}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All states</SelectItem>
              {SHOP_STATES.map((s) => (
                <SelectItem key={s} value={s}>
                  {itemStateLabel(s)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <DataTable
        caption="Shop cosmetics catalogue"
        columns={columns}
        rows={rows}
        rowKey={(row) => row.id}
        loading={loading}
        loadingMore={loadingMore}
        hasMore={hasMore}
        onLoadMore={onLoadMore}
        error={error}
        onRetry={onRetry}
        emptyTitle="No matching items"
        emptyDescription="Create a cosmetic item or clear one of your filters."
      />
    </div>
  );
}
