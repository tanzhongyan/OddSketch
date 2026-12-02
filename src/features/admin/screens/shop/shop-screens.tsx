"use client";

import type {
  AdminItem,
  CosmeticKind,
  CosmeticRarity,
  ItemState,
  PowerUpId,
} from "@repo/shared/contract";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { StickerCard } from "~/shared/components/crayon/sticker-card";
import { Skeleton } from "~/shared/components/ui/skeleton";
import { useTRPC } from "~/trpc/react";
import { useAdminViewer } from "../../components/admin-shell";
import { showAuditToast } from "../../components/audit-toast";
import { defaultDateRange, extractErrorInfo, utcToday, validateDateRange } from "../../lib/format";
import { ItemForm } from "./item-form";
import { PowerUpsView } from "./powerups-view";
import {
  adminItemToFormValues,
  defaultItemFormValues,
  type ItemFieldErrors,
  parseItemServerErrors,
} from "./shop-helpers";
import { ShopListView } from "./shop-list-view";

/** Connected Shop Items list (`/admin/shop`). */
export function ShopListScreen() {
  const trpc = useTRPC();
  const [kindFilter, setKindFilter] = useState<CosmeticKind | "all">("all");
  const [rarityFilter, setRarityFilter] = useState<CosmeticRarity | "all">("all");
  const [stateFilter, setStateFilter] = useState<ItemState | "all">("all");
  const [search, setSearch] = useState("");
  const [cursor, setCursor] = useState<string | undefined>(undefined);
  const [rows, setRows] = useState<AdminItem[]>([]);

  const input = {
    ...(kindFilter !== "all" ? { kind: kindFilter } : {}),
    ...(rarityFilter !== "all" ? { rarity: rarityFilter } : {}),
    ...(stateFilter !== "all" ? { state: stateFilter } : {}),
    ...(search.trim() ? { q: search.trim() } : {}),
    ...(cursor ? { cursor } : {}),
  };

  const query = useQuery(trpc.admin.catalog.list.queryOptions(input, { retry: false }));

  useEffect(() => {
    if (!query.data) return;
    if (!cursor) {
      setRows(query.data.items);
    } else {
      setRows((prev) => {
        const seen = new Set(prev.map((i) => i.id));
        return [...prev, ...query.data.items.filter((i) => !seen.has(i.id))];
      });
    }
  }, [query.data, cursor]);

  const resetPaging = () => {
    setCursor(undefined);
    setRows([]);
  };

  return (
    <ShopListView
      kindFilter={kindFilter}
      rarityFilter={rarityFilter}
      stateFilter={stateFilter}
      search={search}
      onKindChange={(v) => {
        setKindFilter(v);
        resetPaging();
      }}
      onRarityChange={(v) => {
        setRarityFilter(v);
        resetPaging();
      }}
      onStateChange={(v) => {
        setStateFilter(v);
        resetPaging();
      }}
      onSearchChange={(v) => {
        setSearch(v);
        resetPaging();
      }}
      rows={rows}
      loading={query.isLoading && rows.length === 0}
      loadingMore={query.isFetching && cursor !== undefined}
      hasMore={Boolean(query.data?.nextCursor)}
      onLoadMore={() => {
        if (query.data?.nextCursor) setCursor(query.data.nextCursor);
      }}
      error={query.error ? extractErrorInfo(query.error) : null}
      onRetry={() => void query.refetch()}
    />
  );
}

/** Connected New Shop Item screen (`/admin/shop/new`). */
export function ShopNewScreen() {
  const trpc = useTRPC();
  const router = useRouter();
  const { isSuperAdmin } = useAdminViewer();
  const [serverErrors, setServerErrors] = useState<ItemFieldErrors>({});

  const uploadArtMutation = useMutation(trpc.admin.catalog.uploadArt.mutationOptions());
  const createMutation = useMutation(
    trpc.admin.catalog.create.mutationOptions({
      onSuccess: (created) => {
        setServerErrors({});
        showAuditToast({ title: `Created item ${created.name}` });
        router.push(`/admin/shop/${created.id}`);
      },
      onError: (err) => {
        setServerErrors(parseItemServerErrors(extractErrorInfo(err).message));
      },
    }),
  );

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <Link
          href="/admin/shop"
          className="w-fit text-sm font-bold text-brand-purple-ink underline underline-offset-2"
        >
          ← Shop items
        </Link>
        <h1 className="m-0 font-heading text-4xl leading-tight">New shop item</h1>
      </header>

      <ItemForm
        mode="create"
        isSuperAdmin={isSuperAdmin}
        initialValues={defaultItemFormValues()}
        pending={createMutation.isPending}
        uploadingArt={uploadArtMutation.isPending}
        serverErrors={serverErrors}
        onUploadArt={(payload) => uploadArtMutation.mutateAsync(payload)}
        onSubmit={(payload) => createMutation.mutate(payload)}
        onCancel={() => router.push("/admin/shop")}
      />
    </div>
  );
}

/** Connected Edit Shop Item screen (`/admin/shop/[id]`). */
export function ShopEditScreen({ itemId }: { itemId: string }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const router = useRouter();
  const { isSuperAdmin } = useAdminViewer();
  const [serverErrors, setServerErrors] = useState<ItemFieldErrors>({});

  const listQuery = useQuery(trpc.admin.catalog.list.queryOptions({ q: itemId }, { retry: false }));
  const item = listQuery.data?.items.find((i) => i.id === itemId) ?? null;

  const uploadArtMutation = useMutation(trpc.admin.catalog.uploadArt.mutationOptions());
  const updateMutation = useMutation(
    trpc.admin.catalog.update.mutationOptions({
      onSuccess: (updated) => {
        setServerErrors({});
        showAuditToast({ title: `Saved ${updated.name}` });
        void queryClient.invalidateQueries({ queryKey: trpc.admin.catalog.list.queryKey() });
      },
      onError: (err) => {
        setServerErrors(parseItemServerErrors(extractErrorInfo(err).message));
      },
    }),
  );

  const retireMutation = useMutation(
    trpc.admin.catalog.retire.mutationOptions({
      onSuccess: (retiredItem) => {
        setServerErrors({});
        showAuditToast({ title: `Retired ${retiredItem.name}` });
        void queryClient.invalidateQueries({ queryKey: trpc.admin.catalog.list.queryKey() });
      },
      onError: (err) => {
        setServerErrors(parseItemServerErrors(extractErrorInfo(err).message));
      },
    }),
  );

  if (listQuery.isLoading) {
    return (
      <output className="flex flex-col gap-4" aria-busy="true" aria-label="Loading item">
        <Skeleton className="h-10 w-64 rounded-lg" />
        <Skeleton className="h-96 rounded-xl" />
      </output>
    );
  }

  if (!item) {
    return (
      <StickerCard variant="dashed" role="status" className="gap-2 py-6">
        <h1 className="m-0 font-heading text-3xl">Item not found</h1>
        <p className="m-0 text-muted-foreground">No shop item has id &ldquo;{itemId}&rdquo;.</p>
        <Link href="/admin/shop" className="font-bold text-brand-purple-ink underline">
          Back to shop items
        </Link>
      </StickerCard>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <Link
          href="/admin/shop"
          className="w-fit text-sm font-bold text-brand-purple-ink underline underline-offset-2"
        >
          ← Shop items
        </Link>
        <h1 className="m-0 font-heading text-4xl leading-tight">{item.name}</h1>
      </header>

      <ItemForm
        key={`${item.id}-${item.retiredAt ?? "active"}`}
        mode="edit"
        isSuperAdmin={isSuperAdmin}
        initialValues={adminItemToFormValues(item)}
        unitsSold={item.unitsSold}
        retired={item.retiredAt !== null}
        pending={updateMutation.isPending}
        uploadingArt={uploadArtMutation.isPending}
        retiring={retireMutation.isPending}
        serverErrors={serverErrors}
        onUploadArt={(payload) => uploadArtMutation.mutateAsync(payload)}
        onSubmit={(payload) => updateMutation.mutate(payload)}
        onRetire={(reason) => retireMutation.mutate({ id: item.id, reason })}
        onCancel={() => router.push("/admin/shop")}
      />
    </div>
  );
}

/** Connected Power-ups screen (`/admin/shop/power-ups`). */
export function PowerUpsScreen() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const today = utcToday();
  const [range, setRange] = useState(() => defaultDateRange(today, 30));
  const [rowErrors, setRowErrors] = useState<Partial<Record<PowerUpId, string>>>({});
  const valid = validateDateRange(range.from, range.to) === null;

  const listQuery = useQuery(
    trpc.admin.powerups.list.queryOptions(range, { enabled: valid, retry: false }),
  );

  const updateMutation = useMutation(
    trpc.admin.powerups.update.mutationOptions({
      onSuccess: (updated) => {
        setRowErrors((prev) => ({ ...prev, [updated.id]: undefined }));
        showAuditToast({ title: `Updated ${updated.name}` });
        void queryClient.invalidateQueries({
          queryKey: trpc.admin.powerups.list.queryKey(range),
        });
      },
      onError: (err, vars) => {
        setRowErrors((prev) => ({ ...prev, [vars.id]: extractErrorInfo(err).message }));
      },
    }),
  );

  return (
    <PowerUpsView
      from={range.from}
      to={range.to}
      today={today}
      onRangeChange={setRange}
      powerUps={listQuery.data ?? []}
      loading={listQuery.isLoading}
      error={listQuery.error ? extractErrorInfo(listQuery.error) : null}
      onRetry={() => void listQuery.refetch()}
      savingId={updateMutation.isPending ? (updateMutation.variables?.id ?? null) : null}
      rowErrors={rowErrors}
      onSave={(payload) => updateMutation.mutate(payload)}
    />
  );
}
