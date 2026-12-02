"use client";

import {
  type Cosmetic,
  type CosmeticKind,
  type CosmeticObtain,
  type CosmeticRarity,
  ITEM_ART_MAX_BYTES,
  ITEM_ART_MAX_SIDE_PX,
  type ItemInput,
  type PowerUpId,
} from "@repo/shared/contract";
import { Archive, Upload } from "lucide-react";
import { type ChangeEvent, type FormEvent, useId, useState } from "react";
import { ItemCard } from "~/features/shop";
import { CrayonButton } from "~/shared/components/crayon/crayon-button";
import { StickerCard } from "~/shared/components/crayon/sticker-card";
import { Button } from "~/shared/components/ui/button";
import { Input } from "~/shared/components/ui/input";
import { Label } from "~/shared/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/shared/components/ui/select";
import { ConfirmDialog } from "../../components/confirm-dialog";
import {
  buildItemInput,
  type ItemFieldErrors,
  type ItemFormValues,
  SHOP_KINDS,
  SHOP_OBTAIN,
  SHOP_POWER_UPS,
  SHOP_RARITIES,
  SHOP_SPONSOR_TIERS,
  validateItemArtDimensions,
  validateItemArtFile,
} from "./shop-helpers";

export interface ItemFormProps {
  mode: "create" | "edit";
  isSuperAdmin: boolean;
  initialValues: ItemFormValues;
  unitsSold?: number;
  retired?: boolean;
  pending?: boolean;
  uploadingArt?: boolean;
  retiring?: boolean;
  serverErrors?: ItemFieldErrors;
  onUploadArt?: (payload: { base64: string; alt: string }) => Promise<{ url: string }>;
  onSubmit: (payload: ItemInput) => void;
  onRetire?: (reason: string) => void;
  onCancel?: () => void;
}

/**
 * Create / Edit Shop Item form with live Light & Dark shop-card preview.
 * `sponsorTier` is rendered ONLY for Super_Admins (Requirement 7.11).
 */
export function ItemForm({
  mode,
  isSuperAdmin,
  initialValues,
  unitsSold = 0,
  retired = false,
  pending = false,
  uploadingArt = false,
  retiring = false,
  serverErrors = {},
  onUploadArt,
  onSubmit,
  onRetire,
  onCancel,
}: ItemFormProps) {
  const [values, setValues] = useState<ItemFormValues>(initialValues);
  const [localErrors, setLocalErrors] = useState<ItemFieldErrors>({});
  const [artAlt, setArtAlt] = useState(initialValues.name || "Shop item art");
  const [retireOpen, setRetireOpen] = useState(false);

  const idFieldId = useId();
  const nameId = useId();
  const kindId = useId();
  const rarityId = useId();
  const obtainId = useId();
  const priceId = useId();
  const sponsorTierId = useId();
  const stockId = useId();
  const endsAtId = useId();
  const powerUpId = useId();
  const descId = useId();
  const imageId = useId();
  const fileId = useId();
  const artAltId = useId();

  const errors: ItemFieldErrors = { ...serverErrors, ...localErrors };
  const lockedSponsorForStaff =
    mode === "edit" && !isSuperAdmin && initialValues.obtain === "sponsor";
  const obtainChoices =
    isSuperAdmin || lockedSponsorForStaff
      ? SHOP_OBTAIN
      : SHOP_OBTAIN.filter((o) => o !== "sponsor");

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const fileErr = validateItemArtFile(file);
    if (fileErr) {
      setLocalErrors((p) => ({ ...p, image: fileErr }));
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === "string" ? reader.result : "";
      const img = new Image();
      img.onload = () => {
        const dimErr = validateItemArtDimensions(img.naturalWidth, img.naturalHeight);
        if (dimErr) {
          setLocalErrors((p) => ({ ...p, image: dimErr }));
          return;
        }
        const base64 = dataUrl.split(",")[1] ?? "";
        setLocalErrors((p) => ({ ...p, image: undefined }));
        if (onUploadArt) {
          void onUploadArt({ base64, alt: artAlt.trim() || values.name.trim() || "Item art" })
            .then((res) => {
              setValues((prev) => ({ ...prev, image: res.url }));
            })
            .catch((err: unknown) => {
              const msg = err instanceof Error ? err.message : "Upload failed.";
              setLocalErrors((p) => ({ ...p, image: msg }));
            });
        } else {
          setValues((prev) => ({ ...prev, image: dataUrl }));
        }
      };
      img.onerror = () => {
        setLocalErrors((p) => ({ ...p, image: "Could not decode image file." }));
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const built = buildItemInput(
      values,
      isSuperAdmin,
      lockedSponsorForStaff
        ? { obtain: initialValues.obtain, sponsorTier: initialValues.sponsorTier || null }
        : undefined,
    );
    if (!built.ok) {
      setLocalErrors(built.errors);
      return;
    }
    setLocalErrors({});
    onSubmit(built.data);
  };

  const previewCosmetic: Cosmetic = {
    id: values.id.trim() || "preview-item",
    kind: values.kind,
    name: values.name.trim() || "Untitled item",
    description: values.description.trim() || "Item description preview.",
    image: values.image.trim() || "/cosmetics/big-spoon.svg",
    rarity: values.rarity,
    obtain: values.obtain,
    pricePoints:
      values.obtain === "points" &&
      Number.isInteger(Number(values.pricePoints)) &&
      Number(values.pricePoints) > 0
        ? Number(values.pricePoints)
        : null,
    sponsorTier: isSuperAdmin && values.obtain === "sponsor" ? values.sponsorTier || null : null,
    stock:
      values.rarity === "limited" &&
      values.stock.trim() !== "" &&
      Number.isInteger(Number(values.stock))
        ? Math.max(0, Number(values.stock))
        : null,
    endsAt:
      values.rarity === "limited" && /^\d{4}-\d{2}-\d{2}$/.test(values.endsAt)
        ? values.endsAt
        : null,
    grantsPowerUp: values.grantsPowerUp === "none" ? null : values.grantsPowerUp,
  };

  const previewState =
    previewCosmetic.obtain === "sponsor"
      ? "sponsor"
      : previewCosmetic.obtain === "request"
        ? "request"
        : previewCosmetic.obtain === "event"
          ? "event"
          : previewCosmetic.obtain === "starter"
            ? "owned"
            : "redeemable";

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-6" noValidate>
      {errors.form || (!isSuperAdmin && errors.sponsorTier) ? (
        <p
          role="alert"
          className="m-0 rounded-lg border-2 border-destructive bg-destructive/10 p-3 text-sm font-bold text-destructive"
        >
          {errors.form ?? errors.sponsorTier}
        </p>
      ) : null}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1fr_420px]">
        <StickerCard className="gap-4 py-5">
          {mode === "edit" ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/40 bg-secondary/50 px-3 py-2 text-xs">
              <span>
                Units sold: <strong className="font-mono">{unitsSold}</strong>
              </span>
              {retired ? (
                <span className="font-bold text-destructive">Retired (read-only)</span>
              ) : onRetire ? (
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  disabled={retiring}
                  onClick={() => setRetireOpen(true)}
                  className="min-h-8 border-2 border-border font-bold"
                >
                  <Archive aria-hidden="true" className="size-3.5" />
                  <span>Retire item</span>
                </Button>
              ) : null}
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={idFieldId} className="text-sm font-bold">
                Item ID (slug, set once)
              </Label>
              <Input
                id={idFieldId}
                value={values.id}
                disabled={mode === "edit" || retired}
                placeholder="golden-spade"
                aria-invalid={errors.id ? true : undefined}
                onChange={(e) => setValues((p) => ({ ...p, id: e.target.value }))}
                className="h-10 border-2 border-border bg-card font-mono"
              />
              {errors.id ? (
                <p role="alert" className="m-0 text-xs font-bold text-destructive">
                  {errors.id}
                </p>
              ) : null}
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor={nameId} className="text-sm font-bold">
                Display name
              </Label>
              <Input
                id={nameId}
                value={values.name}
                disabled={retired}
                maxLength={40}
                placeholder="Big Spoon"
                aria-invalid={errors.name ? true : undefined}
                onChange={(e) => setValues((p) => ({ ...p, name: e.target.value }))}
                className="h-10 border-2 border-border bg-card"
              />
              {errors.name ? (
                <p role="alert" className="m-0 text-xs font-bold text-destructive">
                  {errors.name}
                </p>
              ) : null}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={kindId} className="text-sm font-bold">
                Kind
              </Label>
              <Select
                value={values.kind}
                disabled={retired}
                onValueChange={(v) => {
                  if (v) setValues((p) => ({ ...p, kind: v as CosmeticKind }));
                }}
              >
                <SelectTrigger id={kindId} className="h-10 border-2 border-border bg-card">
                  <SelectValue>{values.kind}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {SHOP_KINDS.map((k) => (
                    <SelectItem key={k} value={k}>
                      {k}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors.kind ? (
                <p role="alert" className="m-0 text-xs font-bold text-destructive">
                  {errors.kind}
                </p>
              ) : null}
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor={rarityId} className="text-sm font-bold">
                Rarity
              </Label>
              <Select
                value={values.rarity}
                disabled={retired}
                onValueChange={(v) => {
                  if (v) setValues((p) => ({ ...p, rarity: v as CosmeticRarity }));
                }}
              >
                <SelectTrigger id={rarityId} className="h-10 border-2 border-border bg-card">
                  <SelectValue>{values.rarity}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {SHOP_RARITIES.map((r) => (
                    <SelectItem key={r} value={r}>
                      {r}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors.rarity ? (
                <p role="alert" className="m-0 text-xs font-bold text-destructive">
                  {errors.rarity}
                </p>
              ) : null}
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor={obtainId} className="text-sm font-bold">
                How obtained
              </Label>
              <Select
                value={values.obtain}
                disabled={retired || lockedSponsorForStaff}
                onValueChange={(v) => {
                  if (v) setValues((p) => ({ ...p, obtain: v as CosmeticObtain }));
                }}
              >
                <SelectTrigger id={obtainId} className="h-10 border-2 border-border bg-card">
                  <SelectValue>{values.obtain}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {obtainChoices.map((o) => (
                    <SelectItem key={o} value={o}>
                      {o}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors.obtain ? (
                <p role="alert" className="m-0 text-xs font-bold text-destructive">
                  {errors.obtain}
                </p>
              ) : null}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={priceId} className="text-sm font-bold">
                Price in points
              </Label>
              <Input
                id={priceId}
                type="number"
                min={1}
                disabled={retired || values.obtain !== "points"}
                value={values.pricePoints}
                placeholder={values.obtain === "points" ? "300" : "Only for points items"}
                aria-invalid={errors.pricePoints ? true : undefined}
                onChange={(e) => setValues((p) => ({ ...p, pricePoints: e.target.value }))}
                className="h-10 border-2 border-border bg-card"
              />
              {errors.pricePoints ? (
                <p role="alert" className="m-0 text-xs font-bold text-destructive">
                  {errors.pricePoints}
                </p>
              ) : null}
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor={powerUpId} className="text-sm font-bold">
                Daily free power-up
              </Label>
              <Select
                value={values.grantsPowerUp}
                disabled={retired}
                onValueChange={(v) => {
                  if (v) setValues((p) => ({ ...p, grantsPowerUp: v as PowerUpId | "none" }));
                }}
              >
                <SelectTrigger id={powerUpId} className="h-10 border-2 border-border bg-card">
                  <SelectValue>
                    {values.grantsPowerUp === "none" ? "None" : values.grantsPowerUp}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">None</SelectItem>
                  {SHOP_POWER_UPS.map((pu) => (
                    <SelectItem key={pu} value={pu}>
                      {pu}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {isSuperAdmin ? (
            <div className="flex flex-col gap-1.5 rounded-lg border-2 border-border bg-secondary p-3">
              <Label htmlFor={sponsorTierId} className="text-sm font-bold">
                Sponsor tier (Super admin only)
              </Label>
              <Select
                value={values.sponsorTier || "none"}
                disabled={retired || values.obtain !== "sponsor"}
                onValueChange={(v) =>
                  setValues((p) => ({ ...p, sponsorTier: !v || v === "none" ? "" : v }))
                }
              >
                <SelectTrigger id={sponsorTierId} className="h-10 border-2 border-border bg-card">
                  <SelectValue>{values.sponsorTier || "None"}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">None</SelectItem>
                  {SHOP_SPONSOR_TIERS.map((tier) => (
                    <SelectItem key={tier} value={tier}>
                      {tier}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors.sponsorTier ? (
                <p role="alert" className="m-0 text-xs font-bold text-destructive">
                  {errors.sponsorTier}
                </p>
              ) : null}
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={stockId} className="text-sm font-bold">
                Stock (limited items)
              </Label>
              <Input
                id={stockId}
                type="number"
                min={0}
                disabled={retired || values.rarity !== "limited"}
                value={values.stock}
                placeholder={values.rarity === "limited" ? "250" : "Only for limited rarity"}
                aria-invalid={errors.stock ? true : undefined}
                onChange={(e) => setValues((p) => ({ ...p, stock: e.target.value }))}
                className="h-10 border-2 border-border bg-card"
              />
              {errors.stock ? (
                <p role="alert" className="m-0 text-xs font-bold text-destructive">
                  {errors.stock}
                </p>
              ) : null}
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor={endsAtId} className="text-sm font-bold">
                End date UTC (limited items)
              </Label>
              <Input
                id={endsAtId}
                type="date"
                disabled={retired || values.rarity !== "limited"}
                value={values.endsAt}
                aria-invalid={errors.endsAt ? true : undefined}
                onChange={(e) => setValues((p) => ({ ...p, endsAt: e.target.value }))}
                className="h-10 border-2 border-border bg-card"
              />
              {errors.endsAt ? (
                <p role="alert" className="m-0 text-xs font-bold text-destructive">
                  {errors.endsAt}
                </p>
              ) : null}
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor={descId} className="text-sm font-bold">
              Description (max 80 characters)
            </Label>
            <Input
              id={descId}
              value={values.description}
              disabled={retired}
              maxLength={80}
              placeholder="Silver dinner spoon taped to a stick"
              aria-invalid={errors.description ? true : undefined}
              onChange={(e) => setValues((p) => ({ ...p, description: e.target.value }))}
              className="h-10 border-2 border-border bg-card"
            />
            {errors.description ? (
              <p role="alert" className="m-0 text-xs font-bold text-destructive">
                {errors.description}
              </p>
            ) : null}
          </div>

          <div className="flex flex-col gap-3 rounded-xl border-2 border-border bg-secondary p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-sm font-bold">
                <Upload aria-hidden="true" className="size-4" />
                Item art
              </span>
              <span className="text-xs text-muted-foreground">
                PNG or WebP · max {Math.round(ITEM_ART_MAX_BYTES / 1024)} KiB ·{" "}
                {ITEM_ART_MAX_SIDE_PX} px
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="flex flex-col gap-1">
                <Label htmlFor={artAltId} className="text-xs font-bold">
                  Upload alt text
                </Label>
                <Input
                  id={artAltId}
                  value={artAlt}
                  disabled={retired || uploadingArt}
                  onChange={(e) => setArtAlt(e.target.value)}
                  className="h-9 border-2 border-border bg-card"
                />
              </div>
              <div className="flex flex-col gap-1">
                <Label htmlFor={fileId} className="text-xs font-bold">
                  Upload PNG / WebP
                </Label>
                <Input
                  id={fileId}
                  type="file"
                  accept="image/png,image/webp"
                  disabled={retired || uploadingArt}
                  onChange={handleFileChange}
                  className="h-9 border-2 border-border bg-card"
                />
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <Label htmlFor={imageId} className="text-xs font-bold">
                Art URL
              </Label>
              <Input
                id={imageId}
                value={values.image}
                disabled={retired}
                aria-invalid={errors.image ? true : undefined}
                onChange={(e) => setValues((p) => ({ ...p, image: e.target.value }))}
                className="h-9 border-2 border-border bg-card font-mono text-xs"
              />
            </div>
            {errors.image ? (
              <p role="alert" className="m-0 text-xs font-bold text-destructive">
                {errors.image}
              </p>
            ) : null}
          </div>

          <div className="flex flex-wrap gap-3 pt-1">
            <CrayonButton type="submit" disabled={retired || pending || uploadingArt}>
              {pending ? "Saving..." : mode === "create" ? "Create item" : "Save item"}
            </CrayonButton>
            {onCancel ? (
              <Button
                type="button"
                variant="outline"
                disabled={pending}
                onClick={onCancel}
                className="min-h-12 border-2 border-border bg-card px-4 font-bold"
              >
                Cancel
              </Button>
            ) : null}
          </div>
        </StickerCard>

        {/* Shop-card preview in both Light & Dark */}
        <div className="flex flex-col gap-4">
          <h2 className="m-0 font-heading text-2xl">Shop card preview (Light &amp; Dark)</h2>
          <div className="light rounded-2xl border-2 border-border bg-background p-4 text-foreground">
            <p className="mt-0 mb-2 text-xs font-bold text-muted-foreground uppercase">
              Light theme
            </p>
            <div className="max-w-xs">
              <ItemCard
                item={previewCosmetic}
                state={previewState}
                balance={9999}
                onAct={() => {}}
              />
            </div>
          </div>
          <div className="dark rounded-2xl border-2 border-border bg-background p-4 text-foreground">
            <p className="mt-0 mb-2 text-xs font-bold text-muted-foreground uppercase">
              Dark theme
            </p>
            <div className="max-w-xs">
              <ItemCard
                item={previewCosmetic}
                state={previewState}
                balance={9999}
                onAct={() => {}}
              />
            </div>
          </div>
        </div>
      </div>

      {onRetire ? (
        <ConfirmDialog
          open={retireOpen}
          onOpenChange={setRetireOpen}
          title="Retire shop item"
          targetName={`${values.name || values.id} (${values.id})`}
          description="Removes this item from the shop permanently. Players who already own it keep it."
          confirmLabel="Retire item"
          requireReason
          pending={retiring}
          onConfirm={(reason) => {
            onRetire(reason);
            setRetireOpen(false);
          }}
        />
      ) : null}
    </form>
  );
}
