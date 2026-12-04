"use client";

import { type RoomSettings, SETTING_LIMITS } from "@repo/shared/contract";
import { ChevronDown } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { Chip } from "~/shared/components/crayon/chip";
import { Button } from "~/shared/components/ui/button";
import { Input } from "~/shared/components/ui/input";
import { Label } from "~/shared/components/ui/label";
import { cn } from "~/shared/lib/utils";
import type { RoomCategory } from "../lib/categories";

type NumericKey = {
  [K in keyof RoomSettings]: RoomSettings[K] extends number | null ? K : never;
}[keyof RoomSettings];

export interface RoomSettingsFormProps {
  settings: RoomSettings;
  /** True for the host in the lobby. Others see the values read-only. */
  editable: boolean;
  categories: readonly RoomCategory[];
  /** The least `maxPlayers` allowed: the players already in the room. */
  minPlayers?: number;
  /** Shown next to the visibility control when switching to public fails at the cap. */
  visibilityError?: string | null;
  /** Bounds categories inside an inner scroll region when embedded in a modal dialog. */
  compactCategories?: boolean;
  onChange: (settings: RoomSettings) => void;
  className?: string;
}

function NumberSetting({
  label,
  value,
  min,
  max,
  disabled,
  onCommit,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  disabled: boolean;
  onCommit: (value: number) => void;
}) {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);
  const id = `setting-${label.replaceAll(" ", "-").toLowerCase()}`;
  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        value={draft}
        disabled={disabled}
        onChange={(event) => {
          setDraft(event.target.value);
          const next = Number(event.target.value);
          if (Number.isInteger(next) && next >= min && next <= max) onCommit(next);
        }}
        className="h-11 text-base"
      />
      <span className="text-xs text-muted-foreground">
        {min} to {max}
      </span>
    </div>
  );
}

function OptionalNumber({
  label,
  value,
  fallback,
  min,
  max,
  disabled,
  onCommit,
}: {
  label: string;
  value: number | null;
  fallback: number;
  min: number;
  max: number;
  disabled: boolean;
  onCommit: (value: number | null) => void;
}) {
  return (
    <div className="flex flex-col gap-2">
      <Chip
        selected={value !== null}
        disabled={disabled}
        onSelectedChange={(on) => onCommit(on ? fallback : null)}
      >
        {label}: {value === null ? "off" : "on"}
      </Chip>
      {value !== null ? (
        <NumberSetting
          label={`${label} at`}
          value={value}
          min={min}
          max={max}
          disabled={disabled}
          onCommit={onCommit}
        />
      ) : null}
    </div>
  );
}

/** The category pool for players who are not the host: a one-line count that opens the list. */
function PoolSummary({
  pool,
  categories,
}: {
  pool: readonly string[];
  categories: readonly RoomCategory[];
}) {
  const [open, setOpen] = useState(false);
  const listId = useId();
  const names = categories.filter((c) => pool.includes(c.id)).map((c) => c.prompt);
  const count = `${pool.length} ${pool.length === 1 ? "category" : "categories"}`;
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <h4 className="m-0 font-heading text-xl">Categories</h4>
        <span className="text-base text-muted-foreground min-[700px]:text-sm">
          {count}
          <span aria-hidden="true"> ·</span>
        </span>
        <Button
          variant="ghost"
          aria-expanded={open}
          aria-controls={open ? listId : undefined}
          onClick={() => setOpen((v) => !v)}
          className="h-11 gap-1 px-2 font-bold text-brand-purple-ink"
        >
          {open ? "Hide" : "View"}
          <span className="sr-only"> categories</span>
          <ChevronDown
            aria-hidden="true"
            className={cn(
              "size-4 transition-transform motion-reduce:transition-none",
              open && "rotate-180",
            )}
          />
        </Button>
      </div>
      {open ? (
        <ul id={listId} className="m-0 flex list-none flex-wrap gap-1.5 p-0">
          {names.map((name) => (
            <li
              key={name}
              className="rounded-[10px_6px_10px_6px] border-2 border-border/50 bg-secondary px-2 py-0.5 text-sm"
            >
              {name}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

/** Room settings built from `SETTING_LIMITS`. Editable for the host; a read-only list for everyone else. */
export function RoomSettingsForm({
  settings,
  editable,
  categories,
  minPlayers = 2,
  visibilityError,
  compactCategories = false,
  onChange,
  className,
}: RoomSettingsFormProps) {
  const disabled = !editable;
  const set = (patch: Partial<RoomSettings>) => {
    const next = { ...settings, ...patch };
    // Keep the cross-field rule true: the heart cap is never below the starting hearts.
    if (next.maxLives < next.startingLives) {
      if ("startingLives" in patch) next.maxLives = next.startingLives;
      else next.startingLives = next.maxLives;
    }
    onChange(next);
  };
  const num = (key: NumericKey) => (value: number | null) => set({ [key]: value });
  const L = SETTING_LIMITS;

  return (
    <div className={cn("flex min-w-0 flex-col gap-4", className)}>
      <fieldset disabled={disabled} className="m-0 flex min-w-0 flex-col gap-4 border-0 p-0">
        <legend className="sr-only">
          Room settings{editable ? "" : " (only the host can change them)"}
        </legend>
        <fieldset className="m-0 flex min-w-0 flex-wrap gap-2 border-0 p-0">
          <legend className="sr-only">Who can join</legend>
          {(["public", "private"] as const).map((v) => (
            <Chip
              key={v}
              selected={settings.visibility === v}
              disabled={disabled}
              onSelectedChange={() => set({ visibility: v })}
            >
              {v === "public" ? "Public room" : "Private room"}
            </Chip>
          ))}
          <Chip
            selected={settings.chatEnabled}
            disabled={disabled}
            onSelectedChange={(on) => set({ chatEnabled: on })}
          >
            Chat {settings.chatEnabled ? "on" : "off"}
          </Chip>
        </fieldset>
        {visibilityError ? (
          <p role="alert" className="m-0 text-base font-bold text-destructive min-[700px]:text-sm">
            {visibilityError}
          </p>
        ) : null}
        <div className="grid grid-cols-2 gap-3 min-[700px]:grid-cols-3">
          <NumberSetting
            label="Max players"
            value={settings.maxPlayers}
            min={Math.max(L.maxPlayers.min, minPlayers)}
            max={L.maxPlayers.max}
            disabled={disabled}
            onCommit={num("maxPlayers")}
          />
          <NumberSetting
            label="Starting hearts"
            value={settings.startingLives}
            min={L.startingLives.min}
            max={L.startingLives.max}
            disabled={disabled}
            onCommit={num("startingLives")}
          />
          <NumberSetting
            label="Most hearts"
            value={settings.maxLives}
            min={L.maxLives.min}
            max={L.maxLives.max}
            disabled={disabled}
            onCommit={num("maxLives")}
          />
          <NumberSetting
            label="Fuse seconds"
            value={settings.fuseSeconds}
            min={L.fuseSeconds.min}
            max={L.fuseSeconds.max}
            disabled={disabled}
            onCommit={num("fuseSeconds")}
          />
          <NumberSetting
            label="Fuse shrinks by"
            value={settings.fuseShrinkSeconds}
            min={L.fuseShrinkSeconds.min}
            max={L.fuseShrinkSeconds.max}
            disabled={disabled}
            onCommit={num("fuseShrinkSeconds")}
          />
        </div>
        <div className="grid gap-3 min-[700px]:grid-cols-2">
          <OptionalNumber
            label="Win back a heart"
            value={settings.healPoints}
            fallback={L.healPoints.default}
            min={L.healPoints.min}
            max={L.healPoints.max}
            disabled={disabled}
            onCommit={num("healPoints")}
          />
          <OptionalNumber
            label="Points cap"
            value={settings.maxPoints}
            fallback={L.maxPoints.min}
            min={L.maxPoints.min}
            max={L.maxPoints.max}
            disabled={disabled}
            onCommit={num("maxPoints")}
          />
        </div>
        {editable ? (
          <fieldset className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0">
            <legend className="font-heading text-xl">Categories</legend>
            <div
              className={cn(
                "flex flex-wrap gap-2",
                compactCategories &&
                  !disabled &&
                  "max-h-44 overflow-y-auto rounded-lg border-2 border-border/40 bg-secondary/40 p-2",
              )}
            >
              {categories.map((category) => {
                const on = settings.categoryPool.includes(category.id);
                return (
                  <Chip
                    key={category.id}
                    selected={on}
                    disabled={disabled}
                    onSelectedChange={(next) => {
                      const pool = next
                        ? [...settings.categoryPool, category.id]
                        : settings.categoryPool.filter((id) => id !== category.id);
                      if (pool.length > 0) set({ categoryPool: pool });
                    }}
                  >
                    {category.prompt}
                  </Chip>
                );
              })}
            </div>
            <span className="text-xs text-muted-foreground">Keep at least one category.</span>
          </fieldset>
        ) : null}
      </fieldset>
      {editable ? null : <PoolSummary pool={settings.categoryPool} categories={categories} />}
    </div>
  );
}
