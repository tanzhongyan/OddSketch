"use client";

import {
  MAX_SLOTS,
  PRIZE_PLACES_MAX,
  REFERENCE_IMAGE_MAX_BYTES,
  REFERENCE_IMAGE_MAX_SIDE_PX,
  REQUEST_DESCRIPTION_MAX_CHARS,
  type SeedCampaignInput,
} from "@repo/shared/contract";
import { Plus, Trash2, Upload } from "lucide-react";
import { type ChangeEvent, type FormEvent, useId, useState } from "react";
import { CrayonButton } from "~/shared/components/crayon/crayon-button";
import { StickerCard } from "~/shared/components/crayon/sticker-card";
import { Button } from "~/shared/components/ui/button";
import { Input } from "~/shared/components/ui/input";
import { Label } from "~/shared/components/ui/label";
import { Textarea } from "~/shared/components/ui/textarea";
import {
  buildSeedCampaignPayload,
  countCodePoints,
  type RequestFieldErrors,
  type RequestFormValues,
  validateReferenceImageDimensions,
  validateReferenceImageFile,
} from "./request-helpers";

export interface RequestFormProps {
  mode: "create" | "edit";
  initialValues: RequestFormValues;
  pending?: boolean;
  serverErrors?: RequestFieldErrors;
  onSubmit: (payload: SeedCampaignInput) => void;
  onCancel?: () => void;
}

async function fetchImageUrlAsBase64(url: string): Promise<string> {
  const response = await fetch(url, { credentials: "same-origin" });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  const blob = await response.blob();
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === "string" ? reader.result : "";
      const base64 = dataUrl.split(",")[1];
      if (!base64) {
        reject(new Error("Empty image data"));
        return;
      }
      resolve(base64);
    };
    reader.onerror = () => reject(new Error("FileReader failed"));
    reader.readAsDataURL(blob);
  });
}

/**
 * Create / Edit Draft form for Doodle Requests.
 * Enforces live 140-char count, link enabled by requester name, reference picture check & alt text,
 * beside-canvas preview, and preserves all values on server errors.
 */
export function RequestForm({
  mode,
  initialValues,
  pending = false,
  serverErrors = {},
  onSubmit,
  onCancel,
}: RequestFormProps) {
  const [values, setValues] = useState<RequestFormValues>(initialValues);
  const [localErrors, setLocalErrors] = useState<RequestFieldErrors>({});
  const [preparing, setPreparing] = useState(false);

  const descId = useId();
  const reqNameId = useId();
  const linkId = useId();
  const picId = useId();
  const altId = useId();
  const entryPtsId = useId();
  const slotsId = useId();
  const startsId = useId();
  const endsId = useId();
  const voteEndsId = useId();

  const errors: RequestFieldErrors = { ...serverErrors, ...localErrors };
  const charCount = countCodePoints(values.description);
  const hasRequesterName = values.requesterName.trim().length > 0;
  const busy = pending || preparing;

  const handleImageFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const fileErr = validateReferenceImageFile(file);
    if (fileErr) {
      setLocalErrors((prev) => ({ ...prev, referenceImage: fileErr }));
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === "string" ? reader.result : "";
      const img = new Image();
      img.onload = () => {
        const dimErr = validateReferenceImageDimensions(img.naturalWidth, img.naturalHeight);
        if (dimErr) {
          setLocalErrors((prev) => ({ ...prev, referenceImage: dimErr }));
          return;
        }
        const base64 = dataUrl.split(",")[1] ?? "";
        setLocalErrors((prev) => ({ ...prev, referenceImage: undefined }));
        setValues((prev) => ({
          ...prev,
          imageBase64: base64,
          imagePreviewUrl: dataUrl,
        }));
      };
      img.onerror = () => {
        setLocalErrors((prev) => ({
          ...prev,
          referenceImage: "Could not read that picture file.",
        }));
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;

    const initialBuilt = buildSeedCampaignPayload(values);
    if (!initialBuilt.ok) {
      setLocalErrors(initialBuilt.errors);
      return;
    }

    if (values.imagePreviewUrl && !values.imageBase64) {
      const previewUrl = values.imagePreviewUrl;
      setPreparing(true);
      void (async () => {
        try {
          const fetchedBase64 = await fetchImageUrlAsBase64(previewUrl);
          const rebuilt = buildSeedCampaignPayload({ ...values, imageBase64: fetchedBase64 });
          if (!rebuilt.ok) {
            setLocalErrors(rebuilt.errors);
            return;
          }
          setValues((prev) => ({ ...prev, imageBase64: fetchedBase64 }));
          setLocalErrors({});
          onSubmit(rebuilt.data);
        } catch {
          setLocalErrors({
            referenceImage:
              "Could not load the existing reference picture. Re-upload or remove it.",
          });
        } finally {
          setPreparing(false);
        }
      })();
      return;
    }

    setLocalErrors({});
    onSubmit(initialBuilt.data);
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-6" noValidate>
      {errors.form ? (
        <p
          role="alert"
          className="m-0 rounded-lg border-2 border-destructive bg-destructive/10 p-3 text-sm font-bold text-destructive"
        >
          {errors.form}
        </p>
      ) : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_380px]">
        <StickerCard className="gap-4 py-5">
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor={descId} className="text-sm font-bold">
                Prompt description
              </Label>
              <span
                className={
                  charCount > REQUEST_DESCRIPTION_MAX_CHARS
                    ? "text-xs font-bold text-destructive"
                    : "text-xs text-muted-foreground"
                }
              >
                {charCount} / {REQUEST_DESCRIPTION_MAX_CHARS}
              </span>
            </div>
            <Textarea
              id={descId}
              value={values.description}
              onChange={(e) => setValues((p) => ({ ...p, description: e.target.value }))}
              placeholder="Draw a ghost enjoying a very large cup of cocoa."
              aria-invalid={errors.description ? true : undefined}
              className="min-h-20 border-2 border-border bg-card"
            />
            {errors.description ? (
              <p role="alert" className="m-0 text-xs font-bold text-destructive">
                {errors.description}
              </p>
            ) : null}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={reqNameId} className="text-sm font-bold">
                Requester name (optional)
              </Label>
              <Input
                id={reqNameId}
                value={values.requesterName}
                maxLength={60}
                placeholder="Grave Grounds Coffee"
                onChange={(e) => {
                  const next = e.target.value;
                  setValues((p) => ({
                    ...p,
                    requesterName: next,
                    link: next.trim().length === 0 ? "" : p.link,
                  }));
                }}
                className="h-10 border-2 border-border bg-card"
              />
              {errors.requesterName ? (
                <p role="alert" className="m-0 text-xs font-bold text-destructive">
                  {errors.requesterName}
                </p>
              ) : null}
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor={linkId} className="text-sm font-bold">
                Requester link (optional)
              </Label>
              <Input
                id={linkId}
                type="url"
                value={values.link}
                disabled={!hasRequesterName}
                placeholder={
                  hasRequesterName ? "https://example.com" : "Enter a requester name first"
                }
                aria-invalid={errors.link ? true : undefined}
                onChange={(e) => setValues((p) => ({ ...p, link: e.target.value }))}
                className="h-10 border-2 border-border bg-card"
              />
              {errors.link ? (
                <p role="alert" className="m-0 text-xs font-bold text-destructive">
                  {errors.link}
                </p>
              ) : null}
            </div>
          </div>

          <div className="flex flex-col gap-3 rounded-xl border-2 border-border bg-secondary p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label htmlFor={picId} className="text-sm font-bold">
                Reference picture (optional)
              </Label>
              <span className="text-xs text-muted-foreground">
                PNG, JPEG, or WebP · max {Math.round(REFERENCE_IMAGE_MAX_BYTES / 1024)} KiB ·{" "}
                {REFERENCE_IMAGE_MAX_SIDE_PX} px
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Input
                id={picId}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleImageFile}
                aria-invalid={errors.referenceImage ? true : undefined}
                className="h-10 flex-1 border-2 border-border bg-card"
              />
              {values.imagePreviewUrl ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setValues((p) => ({
                      ...p,
                      imageBase64: null,
                      imagePreviewUrl: null,
                      imageAlt: "",
                    }))
                  }
                  className="min-h-10 border-2 border-border bg-card font-bold"
                >
                  <Trash2 aria-hidden="true" className="size-4" />
                  <span>Remove</span>
                </Button>
              ) : null}
            </div>
            {errors.referenceImage ? (
              <p role="alert" className="m-0 text-xs font-bold text-destructive">
                {errors.referenceImage}
              </p>
            ) : null}

            <div className="flex flex-col gap-1.5">
              <Label htmlFor={altId} className="text-sm font-bold">
                Picture alt text {values.imagePreviewUrl ? "(required)" : "(optional)"}
              </Label>
              <Input
                id={altId}
                value={values.imageAlt}
                maxLength={140}
                disabled={!values.imagePreviewUrl}
                placeholder="Describe what appears in the reference picture"
                aria-invalid={errors.imageAlt ? true : undefined}
                onChange={(e) => setValues((p) => ({ ...p, imageAlt: e.target.value }))}
                className="h-10 border-2 border-border bg-card"
              />
              {errors.imageAlt ? (
                <p role="alert" className="m-0 text-xs font-bold text-destructive">
                  {errors.imageAlt}
                </p>
              ) : null}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={entryPtsId} className="text-sm font-bold">
                Entry points (0–200)
              </Label>
              <Input
                id={entryPtsId}
                type="number"
                min={0}
                max={200}
                value={values.entryPoints}
                onChange={(e) => setValues((p) => ({ ...p, entryPoints: e.target.value }))}
                aria-invalid={errors.entryPoints ? true : undefined}
                className="h-10 border-2 border-border bg-card"
              />
              {errors.entryPoints ? (
                <p role="alert" className="m-0 text-xs font-bold text-destructive">
                  {errors.entryPoints}
                </p>
              ) : null}
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor={slotsId} className="text-sm font-bold">
                Billboard slots (1–{MAX_SLOTS})
              </Label>
              <Input
                id={slotsId}
                type="number"
                min={1}
                max={MAX_SLOTS}
                value={values.slots}
                onChange={(e) => setValues((p) => ({ ...p, slots: e.target.value }))}
                aria-invalid={errors.slots ? true : undefined}
                className="h-10 border-2 border-border bg-card"
              />
              {errors.slots ? (
                <p role="alert" className="m-0 text-xs font-bold text-destructive">
                  {errors.slots}
                </p>
              ) : null}
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-bold">Prize places (1–{PRIZE_PLACES_MAX})</span>
              {values.places.length < PRIZE_PLACES_MAX ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setValues((p) => ({
                      ...p,
                      places: [...p.places, { cosmeticId: "espresso-auger", points: "" }],
                    }))
                  }
                  className="min-h-8 border-2 border-border bg-card font-bold"
                >
                  <Plus aria-hidden="true" className="size-3.5" />
                  <span>Add place</span>
                </Button>
              ) : null}
            </div>

            {values.places.map((place, index) => {
              const placeNum = index + 1;
              return (
                <div
                  key={`place-${placeNum}`}
                  className="grid grid-cols-1 gap-2 rounded-lg border border-border/50 bg-secondary/50 p-3 sm:grid-cols-[72px_1fr_120px_auto]"
                >
                  <span className="self-center text-sm font-bold">Place #{placeNum}</span>
                  <div className="flex flex-col gap-1">
                    <Label htmlFor={`place-cosmetic-${placeNum}`} className="text-xs font-bold">
                      Cosmetic ID
                    </Label>
                    <Input
                      id={`place-cosmetic-${placeNum}`}
                      value={place.cosmeticId}
                      onChange={(e) =>
                        setValues((p) => ({
                          ...p,
                          places: p.places.map((item, i) =>
                            i === index ? { ...item, cosmeticId: e.target.value } : item,
                          ),
                        }))
                      }
                      className="h-9 border-2 border-border bg-card"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <Label htmlFor={`place-points-${placeNum}`} className="text-xs font-bold">
                      Bonus pts
                    </Label>
                    <Input
                      id={`place-points-${placeNum}`}
                      type="number"
                      min={1}
                      max={500}
                      placeholder="Optional"
                      value={place.points}
                      onChange={(e) =>
                        setValues((p) => ({
                          ...p,
                          places: p.places.map((item, i) =>
                            i === index ? { ...item, points: e.target.value } : item,
                          ),
                        }))
                      }
                      className="h-9 border-2 border-border bg-card"
                    />
                  </div>
                  {values.places.length > 1 ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Remove place ${placeNum}`}
                      onClick={() =>
                        setValues((p) => ({
                          ...p,
                          places: p.places.filter((_, i) => i !== index),
                        }))
                      }
                      className="self-end text-destructive"
                    >
                      <Trash2 aria-hidden="true" className="size-4" />
                    </Button>
                  ) : null}
                </div>
              );
            })}
            {errors.places ? (
              <p role="alert" className="m-0 text-xs font-bold text-destructive">
                {errors.places}
              </p>
            ) : null}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={startsId} className="text-xs font-bold uppercase">
                Draw start (UTC)
              </Label>
              <Input
                id={startsId}
                type="datetime-local"
                value={values.startsAt}
                onChange={(e) => setValues((p) => ({ ...p, startsAt: e.target.value }))}
                aria-invalid={errors.startsAt ? true : undefined}
                className="h-10 border-2 border-border bg-card"
              />
              {errors.startsAt ? (
                <p role="alert" className="m-0 text-xs font-bold text-destructive">
                  {errors.startsAt}
                </p>
              ) : null}
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor={endsId} className="text-xs font-bold uppercase">
                Draw end (UTC)
              </Label>
              <Input
                id={endsId}
                type="datetime-local"
                value={values.endsAt}
                onChange={(e) => setValues((p) => ({ ...p, endsAt: e.target.value }))}
                aria-invalid={errors.endsAt ? true : undefined}
                className="h-10 border-2 border-border bg-card"
              />
              {errors.endsAt ? (
                <p role="alert" className="m-0 text-xs font-bold text-destructive">
                  {errors.endsAt}
                </p>
              ) : null}
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor={voteEndsId} className="text-xs font-bold uppercase">
                Voting end (UTC)
              </Label>
              <Input
                id={voteEndsId}
                type="datetime-local"
                value={values.votingEndsAt}
                onChange={(e) => setValues((p) => ({ ...p, votingEndsAt: e.target.value }))}
                aria-invalid={errors.votingEndsAt ? true : undefined}
                className="h-10 border-2 border-border bg-card"
              />
              {errors.votingEndsAt ? (
                <p role="alert" className="m-0 text-xs font-bold text-destructive">
                  {errors.votingEndsAt}
                </p>
              ) : null}
            </div>
          </div>

          <div className="flex flex-wrap gap-3 pt-2">
            <CrayonButton type="submit" disabled={busy}>
              {busy ? "Saving..." : mode === "create" ? "Create draft request" : "Save draft"}
            </CrayonButton>
            {onCancel ? (
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={onCancel}
                className="min-h-12 border-2 border-border bg-card px-4 font-bold"
              >
                Cancel
              </Button>
            ) : null}
          </div>
        </StickerCard>

        {/* Beside-canvas preview */}
        <StickerCard className="h-fit gap-3 py-5">
          <h2 className="m-0 font-heading text-2xl">Beside-canvas preview</h2>
          <p className="m-0 text-xs text-muted-foreground">
            How the reference picture and prompt appear next to the player&apos;s 4:3 drawing
            canvas.
          </p>
          <div className="grid grid-cols-2 gap-2.5">
            <div className="flex flex-col gap-1">
              <span className="text-[11px] font-bold text-muted-foreground uppercase">
                Reference
              </span>
              <div className="flex aspect-[4/3] items-center justify-center overflow-hidden rounded-lg border-2 border-border bg-secondary">
                {values.imagePreviewUrl ? (
                  // biome-ignore lint/performance/noImgElement: live data-url or first-party reference preview
                  <img
                    src={values.imagePreviewUrl}
                    alt={values.imageAlt || "Reference preview"}
                    className="size-full object-cover"
                  />
                ) : (
                  <div className="flex flex-col items-center gap-1 p-2 text-center text-xs text-muted-foreground">
                    <Upload aria-hidden="true" className="size-4" />
                    <span>No picture</span>
                  </div>
                )}
              </div>
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-[11px] font-bold text-muted-foreground uppercase">
                Player canvas
              </span>
              <div className="flex aspect-[4/3] items-center justify-center rounded-lg border-2 border-dashed border-border bg-card text-xs font-bold text-muted-foreground">
                320 × 240
              </div>
            </div>
          </div>
          <div className="rounded-lg border-2 border-border bg-secondary p-3 text-sm">
            <p className="m-0 font-bold text-foreground">
              {values.description.trim() || "Prompt description appears here."}
            </p>
            {values.requesterName.trim() ? (
              <p className="mt-1 mb-0 text-xs text-muted-foreground">
                Requested by {values.requesterName.trim()}
              </p>
            ) : null}
          </div>
        </StickerCard>
      </div>
    </form>
  );
}
