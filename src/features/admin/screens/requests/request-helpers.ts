import {
  PRIZE_PLACES_MAX,
  REFERENCE_IMAGE_MAX_BYTES,
  REFERENCE_IMAGE_MAX_SIDE_PX,
  REFERENCE_IMAGE_TYPES,
  REQUEST_DESCRIPTION_MAX_CHARS,
  REQUEST_ENTRY_POINTS_DEFAULT,
  type RequestRow,
  type SeedCampaignInput,
} from "@repo/shared/contract";

export type RequestStatus = RequestRow["status"];

/** Single next-step lifecycle button label, or null when already pinned. */
export function nextStepLabel(status: RequestStatus): string | null {
  switch (status) {
    case "draft":
      return "Publish";
    case "live":
      return "Start voting";
    case "voting":
      return "Close voting";
    case "closed":
      return "Pin winners";
    case "pinned":
      return null;
  }
}

/** Counts Unicode code points (matching server `requestDescriptionSchema`). */
export function countCodePoints(text: string): number {
  return [...text.trim()].length;
}

export interface RequestFormValues {
  description: string;
  requesterName: string;
  link: string;
  entryPoints: string;
  places: Array<{ cosmeticId: string; points: string }>;
  startsAt: string;
  endsAt: string;
  votingEndsAt: string;
  slots: string;
  imageBase64: string | null;
  imagePreviewUrl: string | null;
  imageAlt: string;
}

/** Converts an ISO timestamp to `YYYY-MM-DDTHH:mm` for datetime-local inputs (UTC). */
function isoToDatetimeLocal(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toISOString().slice(0, 16);
}

/** Converts a `YYYY-MM-DDTHH:mm` input string to an ISO UTC timestamp. */
function datetimeLocalToIso(local: string): string {
  if (!local) return "";
  const candidate = local.endsWith("Z") ? local : `${local}:00.000Z`;
  const ms = Date.parse(candidate);
  return Number.isNaN(ms) ? local : new Date(ms).toISOString();
}

export function defaultRequestFormValues(now = new Date()): RequestFormValues {
  const start = new Date(now.getTime() + 3_600_000);
  const end = new Date(start.getTime() + 48 * 3_600_000);
  const voteEnd = new Date(end.getTime() + 48 * 3_600_000);
  return {
    description: "",
    requesterName: "",
    link: "",
    entryPoints: String(REQUEST_ENTRY_POINTS_DEFAULT),
    places: [
      { cosmeticId: "espresso-auger", points: "300" },
      { cosmeticId: "espresso-auger", points: "150" },
      { cosmeticId: "espresso-auger", points: "" },
    ],
    startsAt: isoToDatetimeLocal(start.toISOString()),
    endsAt: isoToDatetimeLocal(end.toISOString()),
    votingEndsAt: isoToDatetimeLocal(voteEnd.toISOString()),
    slots: "6",
    imageBase64: null,
    imagePreviewUrl: null,
    imageAlt: "",
  };
}

/** Values a new Request starts from, such as a partner application's brand, website and idea. */
export interface RequestPrefill {
  brand?: string;
  website?: string;
  idea?: string;
}

/**
 * The default form with the prefill applied. The idea becomes one line; nothing is cut, so the
 * form's own checks show staff what to shorten.
 */
export function prefilledRequestFormValues(
  prefill: RequestPrefill,
  now = new Date(),
): RequestFormValues {
  const values = defaultRequestFormValues(now);
  return {
    ...values,
    description: prefill.idea?.replace(/\s+/g, " ").trim() ?? values.description,
    requesterName: prefill.brand?.trim() ?? values.requesterName,
    link: prefill.website?.trim() ?? values.link,
  };
}

/** Reads `brand`, `website` and `idea` from a page's search params, ignoring repeats and blanks. */
export function requestPrefillFrom(
  query: Record<string, string | string[] | undefined>,
): RequestPrefill {
  const read = (key: keyof RequestPrefill) => {
    const value = query[key];
    const text = Array.isArray(value) ? value[0] : value;
    return text?.trim() ? text.slice(0, 1000) : undefined;
  };
  const prefill: RequestPrefill = {};
  for (const key of ["brand", "website", "idea"] as const) {
    const value = read(key);
    if (value !== undefined) prefill[key] = value;
  }
  return prefill;
}

export function requestRowToFormValues(row: RequestRow): RequestFormValues {
  return {
    description: row.description,
    requesterName: row.requesterName ?? "",
    link: row.link ?? "",
    entryPoints: String(row.prizes.entryPoints),
    places: row.prizes.places.map((p) => ({
      cosmeticId: p.cosmeticId,
      points: p.points === null ? "" : String(p.points),
    })),
    startsAt: isoToDatetimeLocal(row.startsAt),
    endsAt: isoToDatetimeLocal(row.endsAt),
    votingEndsAt: isoToDatetimeLocal(row.votingEndsAt),
    slots: String(row.slots),
    imageBase64: null,
    imagePreviewUrl: row.referenceImage?.url ?? null,
    imageAlt: row.referenceImage?.alt ?? "",
  };
}

export type RequestFieldErrors = Partial<
  Record<
    | "description"
    | "requesterName"
    | "link"
    | "referenceImage"
    | "imageAlt"
    | "entryPoints"
    | "places"
    | "startsAt"
    | "endsAt"
    | "votingEndsAt"
    | "slots"
    | "form",
    string
  >
>;

/** Pure: builds a `SeedCampaignInput` payload from form strings, or returns field errors. */
export function buildSeedCampaignPayload(
  values: RequestFormValues,
): { ok: true; data: SeedCampaignInput } | { ok: false; errors: RequestFieldErrors } {
  const errors: RequestFieldErrors = {};
  const desc = values.description.trim();
  if (!desc) {
    errors.description = "Description is required.";
  } else if (countCodePoints(desc) > REQUEST_DESCRIPTION_MAX_CHARS) {
    errors.description = `At most ${REQUEST_DESCRIPTION_MAX_CHARS} characters.`;
  } else if (/[\r\n]/.test(desc)) {
    errors.description = "Use one line with no line breaks.";
  }

  const requesterName = values.requesterName.trim() || null;
  const link = requesterName ? values.link.trim() || null : null;
  if (link && !link.startsWith("https://")) {
    errors.link = "Requester link must start with https://";
  }

  const entryPoints = Number(values.entryPoints);
  if (!Number.isInteger(entryPoints) || entryPoints < 0 || entryPoints > 200) {
    errors.entryPoints = "Entry points must be a whole number from 0 to 200.";
  }

  const slots = Number(values.slots);
  if (!Number.isInteger(slots) || slots < 1 || slots > 12) {
    errors.slots = "Slots must be a whole number from 1 to 12.";
  }

  if (values.places.length < 1 || values.places.length > PRIZE_PLACES_MAX) {
    errors.places = `Provide 1 to ${PRIZE_PLACES_MAX} prize places.`;
  } else if (Number.isInteger(slots) && values.places.length > slots) {
    errors.places = "No more prize places than slots.";
  }

  const places = values.places.map((p, index) => {
    const pts = p.points.trim() === "" ? null : Number(p.points);
    if (!p.cosmeticId.trim()) {
      errors.places = "Every prize place needs a cosmetic id.";
    }
    if (pts !== null && (!Number.isInteger(pts) || pts < 1 || pts > 500)) {
      errors.places = "Place bonus points must be a whole number from 1 to 500.";
    }
    return {
      place: index + 1,
      cosmeticId: p.cosmeticId.trim(),
      points: pts,
    };
  });

  if ((values.imageBase64 || values.imagePreviewUrl) && !values.imageAlt.trim()) {
    errors.imageAlt = "Alt text is required when a reference picture is attached.";
  }

  const startsAt = datetimeLocalToIso(values.startsAt);
  const endsAt = datetimeLocalToIso(values.endsAt);
  const votingEndsAt = datetimeLocalToIso(values.votingEndsAt);
  if (!startsAt || Number.isNaN(Date.parse(startsAt))) {
    errors.startsAt = "Enter a valid draw start date and time.";
  }
  if (!endsAt || Number.isNaN(Date.parse(endsAt))) {
    errors.endsAt = "Enter a valid draw end date and time.";
  } else if (Date.parse(endsAt) <= Date.parse(startsAt)) {
    errors.endsAt = "Draw end must be after draw start.";
  }
  if (!votingEndsAt || Number.isNaN(Date.parse(votingEndsAt))) {
    errors.votingEndsAt = "Enter a valid voting end date and time.";
  } else if (Date.parse(votingEndsAt) <= Date.parse(endsAt)) {
    errors.votingEndsAt = "Voting end must be after draw end.";
  }

  if (Object.keys(errors).length > 0) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    data: {
      description: desc,
      requesterName,
      link,
      prizes: { entryPoints, places },
      referenceImage: values.imageBase64
        ? { base64: values.imageBase64, alt: values.imageAlt.trim() }
        : null,
      startsAt,
      endsAt,
      votingEndsAt,
      slots,
    },
  };
}

/** Maps a server error message to the field it names (preserving entered values). */
export function mapServerRequestError(message: string): RequestFieldErrors {
  const lower = message.toLowerCase();
  if (lower.includes("picture") || lower.includes("image") || lower.includes("moderation")) {
    return { referenceImage: message };
  }
  if (lower.includes("alt")) return { imageAlt: message };
  if (lower.includes("description")) return { description: message };
  if (lower.includes("link")) return { link: message };
  if (lower.includes("votingendsat") || lower.includes("voting")) return { votingEndsAt: message };
  if (lower.includes("endsat")) return { endsAt: message };
  if (lower.includes("startsat")) return { startsAt: message };
  if (lower.includes("slot")) return { slots: message };
  if (lower.includes("prize") || lower.includes("place") || lower.includes("cosmetic")) {
    return { places: message };
  }
  return { form: message };
}

/** Validates image MIME type and byte size before reading dimensions. */
export function validateReferenceImageFile(file: { type: string; size: number }): string | null {
  if (!(REFERENCE_IMAGE_TYPES as readonly string[]).includes(file.type)) {
    return "Choose a PNG, JPEG, or WebP picture.";
  }
  if (file.size > REFERENCE_IMAGE_MAX_BYTES) {
    return `Picture is too large (max ${Math.round(REFERENCE_IMAGE_MAX_BYTES / 1024)} KiB).`;
  }
  return null;
}

export function validateReferenceImageDimensions(width: number, height: number): string | null {
  if (width > REFERENCE_IMAGE_MAX_SIDE_PX || height > REFERENCE_IMAGE_MAX_SIDE_PX) {
    return `Picture must be at most ${REFERENCE_IMAGE_MAX_SIDE_PX} px on each side (got ${width}×${height}).`;
  }
  return null;
}

/** Pure: the wording of the "are you sure?" dialog shown before a drawing is rejected. */
export function rejectConfirmCopy(adId: string) {
  return {
    title: "Reject drawing?",
    confirmLabel: "Reject drawing",
    targetName: `Drawing ${adId.slice(0, 8)}`,
    description:
      "Removes this drawing from the queue and from voting. It cannot be restored from the queue.",
  };
}
