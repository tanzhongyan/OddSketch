import { drawingSchema, type Stroke } from "@repo/shared/contract";
import { z } from "zod";
import { MODEL_LABELS } from "../model-labels";

/** One bench doodle: the class the team member meant and the strokes they drew. */
export interface BenchEntry {
  label: string;
  strokes: Stroke[];
}

export type ParsedBenchSet =
  | { ok: true; entries: BenchEntry[] }
  | { ok: false; error: string; index?: number };

const labels = new Set<string>(MODEL_LABELS);
const entrySchema = z.strictObject({ label: z.string(), strokes: drawingSchema });

/**
 * Reads a bench set file: a JSON array of `{label, strokes}`. Rejects the whole file at the
 * first entry whose strokes fail the drawing schema or whose label is not a model class, and
 * names that entry (`index` counts from 0).
 */
export function parseBenchSet(text: string): ParsedBenchSet {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, error: "The file is not JSON." };
  }
  if (!Array.isArray(data)) return { ok: false, error: "The file must hold a list of entries." };
  const entries: BenchEntry[] = [];
  for (const [index, raw] of data.entries()) {
    const parsed = entrySchema.safeParse(raw);
    if (!parsed.success) {
      return { ok: false, index, error: `Entry ${index + 1} is not a label and a drawing.` };
    }
    if (!labels.has(parsed.data.label)) {
      return {
        ok: false,
        index,
        error: `Entry ${index + 1} names "${parsed.data.label}", which is not a model class.`,
      };
    }
    entries.push({ label: parsed.data.label, strokes: parsed.data.strokes as Stroke[] });
  }
  return { ok: true, entries };
}

/** The bench set as the JSON file `parseBenchSet` reads back. */
export function serialiseBenchSet(entries: readonly BenchEntry[]): string {
  return JSON.stringify(entries.map(({ label, strokes }) => ({ label, strokes })));
}
