import { z } from "zod";

export const CANVAS_WIDTH = 320;
export const CANVAS_HEIGHT = 240;
/** Drawing size limits. The server rejects a drawing past any of them. */
export const LIMITS = {
  maxPointsPerStroke: 2000,
  maxStrokes: 200,
  maxBytes: 131072,
  maxT: 600000,
  maxBatchPoints: 100,
} as const;

export type PaletteIndex = number;
export type PenSize = 2 | 5;
export type Point = readonly [x: number, y: number, t: number];
export type Stroke = { color: PaletteIndex; size: PenSize; points: Point[] };
export type Drawing = Stroke[];

const pointSchema = z.tuple([
  z
    .number()
    .int()
    .min(0)
    .max(CANVAS_WIDTH - 1),
  z
    .number()
    .int()
    .min(0)
    .max(CANVAS_HEIGHT - 1),
  z.number().int().min(0).max(LIMITS.maxT),
]);
const colorSchema = z.number().int().min(0).max(15);
const sizeSchema = z.union([z.literal(2), z.literal(5)]);
const seqSchema = z.number().int().min(0);

// JSON length of one point, e.g. "[319,239,600000]". Shared by the recorder and the receiver.
export const pointBytes = (p: Point): number => JSON.stringify(p).length;

// JSON length of a stroke with no points, e.g. {"color":1,"size":2,"points":[]}.
export const strokeBaseBytes = (color: PaletteIndex, size: PenSize): number =>
  JSON.stringify({ color, size, points: [] }).length;

export const drawingByteSize = (strokes: readonly Stroke[]): number =>
  new TextEncoder().encode(JSON.stringify(strokes)).length;

export const strokeSchema = z.strictObject({
  color: colorSchema,
  size: sizeSchema,
  points: z.array(pointSchema).min(1).max(LIMITS.maxPointsPerStroke),
});

export const drawingSchema = z
  .array(strokeSchema)
  .max(LIMITS.maxStrokes)
  .superRefine((strokes, ctx) => {
    let last = 0;
    for (const stroke of strokes) {
      for (const [, , t] of stroke.points) {
        if (t < last) {
          ctx.addIssue({ code: "custom", message: "t must not decrease across the drawing" });
          return;
        }
        last = t;
      }
    }
    if (drawingByteSize(strokes) > LIMITS.maxBytes) {
      ctx.addIssue({ code: "custom", message: `drawing exceeds ${LIMITS.maxBytes} bytes` });
    }
  });

export const canvasOpSchema = z.discriminatedUnion("op", [
  z.strictObject({
    op: z.literal("points"),
    seq: seqSchema,
    color: colorSchema,
    size: sizeSchema,
    points: z.array(pointSchema).min(1).max(LIMITS.maxBatchPoints),
  }),
  z.strictObject({ op: z.literal("end"), seq: seqSchema }),
  z.strictObject({ op: z.literal("undo"), seq: seqSchema }),
  z.strictObject({ op: z.literal("clear"), seq: seqSchema }),
]);

export const validateDrawing = (input: unknown) => drawingSchema.safeParse(input);
