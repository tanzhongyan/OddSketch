import { PEEK_DOODLES_PER_CLASS } from "@repo/shared/contract";
import { z } from "zod";

const coordSchema = z.number().int().min(0).max(255);
const coordListSchema = z.array(coordSchema).min(1);

const peekStrokeSchema = z
  .tuple([coordListSchema, coordListSchema])
  .refine(([xs, ys]) => xs.length === ys.length, {
    message: "Stroke x and y coordinate arrays must have the same length",
  });

const peekDoodleSchema = z.strictObject({
  key: z.string().min(1),
  strokes: z.array(peekStrokeSchema).min(1),
});

/**
 * Schema of `public/peek/<class-slug>.json`.
 * @public
 */
export const peekFileSchema = z.strictObject({
  class: z.string().min(1),
  credit: z.string().min(1).optional(),
  doodles: z.array(peekDoodleSchema).length(PEEK_DOODLES_PER_CLASS),
});

export type PeekStroke = z.infer<typeof peekStrokeSchema>;
export type PeekDoodle = z.infer<typeof peekDoodleSchema>;
export type PeekFile = z.infer<typeof peekFileSchema>;

/**
 * Lowercase class slug with spaces and underscores turned into hyphens.
 * @public
 */
export function peekSlug(className: string): string {
  return className
    .trim()
    .toLowerCase()
    .replace(/[\s_]+/g, "-");
}

/**
 * Public URL of the peek JSON file for a QuickDraw class label.
 * @public
 */
export function peekUrl(className: string): string {
  return `/peek/${encodeURIComponent(peekSlug(className))}.json`;
}

/**
 * Fetches and validates the peek doodle file for `className`.
 * Any non-OK response or schema failure rejects.
 * @public
 */
export async function fetchPeek(
  className: string,
  fetcher: typeof fetch = fetch,
): Promise<PeekFile> {
  const response = await fetcher(peekUrl(className));
  if (!response.ok) {
    throw new Error(`Failed to load peek file (${response.status})`);
  }
  const raw: unknown = await response.json();
  const parsed = peekFileSchema.safeParse(raw);
  if (!parsed.success) {
    throw new Error("Invalid peek file");
  }
  return parsed.data;
}
