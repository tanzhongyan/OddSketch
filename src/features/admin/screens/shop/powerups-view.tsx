"use client";

import { type AdminPowerUp, POWER_UP_PRICE_FLOOR, type PowerUpId } from "@repo/shared/contract";
import { RefreshCw, Save } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { StickerCard } from "~/shared/components/crayon/sticker-card";
import { Badge } from "~/shared/components/ui/badge";
import { Button } from "~/shared/components/ui/button";
import { Checkbox } from "~/shared/components/ui/checkbox";
import { Input } from "~/shared/components/ui/input";
import { Label } from "~/shared/components/ui/label";
import { Skeleton } from "~/shared/components/ui/skeleton";
import { DateRangeField } from "../../components/date-range-field";
import { type ErrorInfo, formatPoints } from "../../lib/format";
import { validatePowerUpPrice } from "./shop-helpers";

export interface PowerUpsViewProps {
  from: string;
  to: string;
  today?: string;
  onRangeChange: (next: { from: string; to: string }) => void;
  powerUps: readonly AdminPowerUp[];
  loading?: boolean;
  error?: ErrorInfo | null;
  onRetry?: () => void;
  savingId?: PowerUpId | null;
  rowErrors?: Partial<Record<PowerUpId, string>>;
  onSave: (payload: { id: PowerUpId; pricePoints: number; enabled: boolean }) => void;
}

function PowerUpEditorCard({
  item,
  saving,
  serverError,
  onSave,
}: {
  item: AdminPowerUp;
  saving: boolean;
  serverError?: string;
  onSave: (payload: { id: PowerUpId; pricePoints: number; enabled: boolean }) => void;
}) {
  const [price, setPrice] = useState(String(item.pricePoints));
  const [enabled, setEnabled] = useState(item.enabled);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    setPrice(String(item.pricePoints));
    setEnabled(item.enabled);
  }, [item.pricePoints, item.enabled]);

  const error = localError ?? serverError ?? null;
  const dirty = Number(price) !== item.pricePoints || enabled !== item.enabled;
  const hasFloor = item.id === "peek" || item.id === "hint";

  const handleSave = () => {
    const err = validatePowerUpPrice(item.id, price);
    if (err) {
      setLocalError(err);
      return;
    }
    setLocalError(null);
    onSave({ id: item.id, pricePoints: Number(price), enabled });
  };

  return (
    <StickerCard className="gap-4 py-5">
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-border/30 pb-3">
        <div>
          <h2 className="m-0 font-heading text-3xl">{item.name}</h2>
          <p className="m-0 text-sm text-muted-foreground">{item.effect}</p>
        </div>
        <Badge
          variant={enabled ? "default" : "secondary"}
          className="border border-border font-bold"
        >
          {enabled ? "Enabled" : "Disabled"}
        </Badge>
      </div>

      <dl className="m-0 grid grid-cols-2 gap-3 rounded-lg border border-border/40 bg-secondary/50 p-3 text-sm">
        <div>
          <dt className="text-xs font-bold text-muted-foreground uppercase">Bought in range</dt>
          <dd className="m-0 font-mono text-lg font-bold">{formatPoints(item.bought)}</dd>
        </div>
        <div>
          <dt className="text-xs font-bold text-muted-foreground uppercase">Used in range</dt>
          <dd className="m-0 font-mono text-lg font-bold">{formatPoints(item.used)}</dd>
        </div>
      </dl>

      <div className="flex flex-wrap items-end gap-4">
        <div className="flex flex-col gap-1">
          <Label htmlFor={`pu-price-${item.id}`} className="text-xs font-bold uppercase">
            Price (points)
          </Label>
          <Input
            id={`pu-price-${item.id}`}
            type="number"
            min={hasFloor ? POWER_UP_PRICE_FLOOR + 1 : 1}
            max={10000}
            value={price}
            aria-invalid={error ? true : undefined}
            onChange={(e) => {
              setPrice(e.target.value);
              setLocalError(null);
            }}
            className="h-10 w-36 border-2 border-border bg-card font-mono font-bold"
          />
        </div>

        <div className="flex min-h-10 items-center gap-2.5">
          <Checkbox
            id={`pu-enabled-${item.id}`}
            checked={enabled}
            onCheckedChange={(checked) => setEnabled(Boolean(checked))}
          />
          <Label htmlFor={`pu-enabled-${item.id}`} className="cursor-pointer text-sm font-bold">
            Available for purchase &amp; use
          </Label>
        </div>

        <Button
          type="button"
          disabled={saving || !dirty}
          onClick={handleSave}
          className="ml-auto min-h-10 border-2 border-border px-4 font-bold"
        >
          <Save aria-hidden="true" className="size-4" />
          <span>{saving ? "Saving..." : "Save"}</span>
        </Button>
      </div>

      {hasFloor ? (
        <p className="m-0 text-xs text-muted-foreground">
          Minimum price for {item.name}: above {POWER_UP_PRICE_FLOOR} points.
        </p>
      ) : null}

      {error ? (
        <p role="alert" className="m-0 text-xs font-bold text-destructive">
          {error}
        </p>
      ) : null}
    </StickerCard>
  );
}

/** Inline-edit Power-ups screen (`/admin/shop/power-ups`). No create/name-edit by design (8.3). */
export function PowerUpsView({
  from,
  to,
  today,
  onRangeChange,
  powerUps,
  loading = false,
  error = null,
  onRetry,
  savingId = null,
  rowErrors = {},
  onSave,
}: PowerUpsViewProps) {
  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h1 className="m-0 font-heading text-4xl leading-tight">Power-ups</h1>
            <p className="m-0 text-base text-muted-foreground">
              Tune power-up prices or switch a power-up off. Names, effects, and art live in code.
            </p>
          </div>
          <Link
            href="/admin/shop"
            className="inline-flex min-h-10 items-center rounded-lg border-2 border-border bg-card px-4 text-sm font-bold text-foreground shadow-[2px_3px_0_var(--color-shadow)] hover:bg-secondary"
          >
            Back to shop items
          </Link>
        </div>

        <DateRangeField from={from} to={to} today={today} onChange={onRangeChange} />
      </header>

      {error ? (
        <StickerCard variant="dashed" role="alert" className="gap-3 py-5">
          <p className="m-0 font-bold text-destructive">{error.message}</p>
          {error.requestId ? (
            <p className="m-0 font-mono text-xs text-muted-foreground">
              Request ID: {error.requestId}
            </p>
          ) : null}
          {onRetry ? (
            <div>
              <Button
                type="button"
                variant="outline"
                onClick={onRetry}
                className="min-h-10 border-2 border-border bg-card font-bold"
              >
                <RefreshCw aria-hidden="true" className="size-4" />
                <span>Try again</span>
              </Button>
            </div>
          ) : null}
        </StickerCard>
      ) : loading ? (
        <output className="flex flex-col gap-4" aria-busy="true" aria-label="Loading power-ups">
          <Skeleton className="h-44 rounded-xl" />
          <Skeleton className="h-44 rounded-xl" />
        </output>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {powerUps.map((pu) => (
            <PowerUpEditorCard
              key={pu.id}
              item={pu}
              saving={savingId === pu.id}
              serverError={rowErrors[pu.id]}
              onSave={onSave}
            />
          ))}
        </div>
      )}
    </div>
  );
}
